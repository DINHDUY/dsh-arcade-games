// Checkers — a client panel plugin: an American-checkers classic presented as
// a native Harness Web UI panel. Everything (rules, AI, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 75) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/checkers',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'checkers.panel';
    const PANEL_ID = 'checkers';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Checkers',
        title: 'Checkers',
        controls: 'Select: click or arrows + Space · Restart: R',
        controlsTouch: 'Select: tap a piece, then a target · Restart: tap',
        yourTurn: 'Your turn',
        youWin: 'You win!',
        gameOver: 'Game over',
        pressStart: 'Press Enter to start',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '跳棋',
        title: '跳棋',
        controls: '选择：点击 / 方向键 + 空格 · 重开：R',
        controlsTouch: '选择：点按棋子，再点落点 · 重开：点击',
        yourTurn: '轮到你了',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    let T = (key) => key;
    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }

    // ------------------------------------------------------------------
    // Touch support: cell taps already select pieces and commit moves
    // (and handleCell starts/restarts from menu/won/lost natively),
    // gated by turn + animation so same-tick extra taps are ignored
    // (natively multi-touch safe). The wave adds wording variants
    // (tap-based controls hint). Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
    // orientation changes.
    // ------------------------------------------------------------------
    function touchCapable() {
      if (typeof window === 'undefined') return false;
      if ('ontouchstart' in window) return true;
      return (
        typeof navigator !== 'undefined' &&
        (navigator.maxTouchPoints || 0) > 0
      );
    }

    function readDeviceInfo(el) {
      if (typeof window === 'undefined') {
        return {
          touch: false,
          coarse: false,
          phone: false,
          tablet: false,
          touchUI: false,
          panelW: 1280,
        };
      }
      const touch = touchCapable();
      const coarse = window.matchMedia
        ? window.matchMedia('(pointer: coarse)').matches
        : false;
      const panelW = (el && el.clientWidth) || window.innerWidth || 1280;
      const touchUI = touch || coarse;
      return {
        touch,
        coarse,
        panelW,
        touchUI,
        phone: touchUI && panelW < 600,
        tablet: touchUI && panelW >= 600,
      };
    }

    function useDeviceInfo(externalRef) {
      const ownRef = useRef(null);
      const rootRef = externalRef || ownRef;
      const [info, setInfo] = useState(() => readDeviceInfo(null));
      useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const update = () => setInfo(readDeviceInfo(rootRef.current));
        const mqs = [];
        if (window.matchMedia) {
          const mq = window.matchMedia('(pointer: coarse)');
          mqs.push(mq);
          if (mq.addEventListener) mq.addEventListener('change', update);
          else if (mq.addListener) mq.addListener(update);
        }
        window.addEventListener('resize', update);
        window.addEventListener('orientationchange', update);
        let ro = null;
        if (typeof ResizeObserver !== 'undefined' && rootRef.current) {
          ro = new ResizeObserver(update);
          ro.observe(rootRef.current);
        }
        return () => {
          for (const mq of mqs) {
            if (mq.removeEventListener) {
              mq.removeEventListener('change', update);
            } else if (mq.removeListener) {
              mq.removeListener(update);
            }
          }
          window.removeEventListener('resize', update);
          window.removeEventListener('orientationchange', update);
          if (ro) ro.disconnect();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return { ...info, rootRef };
    }

    // Set by the component render when touch UI is active.
    let touchUIFlag = false;

    // ---------------------------------------------------------------- rules

    const N = 8;
    const CELL = 48;
    const HUD_H = 44;
    const W = N * CELL; // 384
    const H = HUD_H + N * CELL; // 428
    const MOVE_TICKS = 15; // ~250ms slide at 60Hz
    const AI_DELAY = 24; // ~400ms think
    const CHAIN_DELAY = 12; // ~200ms between chained jumps

    const DIRS4 = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];

    function dirsFor(p) {
      return p.king ? DIRS4 : p.red ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
    }

    function createGame() {
      const bd = [];
      for (let r = 0; r < N; r++) {
        const row = [];
        for (let c = 0; c < N; c++) {
          let p = null;
          if ((r + c) % 2 === 1) {
            if (r < 3) p = { red: false, king: false }; // AI, top
            else if (r > 4) p = { red: true, king: false }; // player, bottom
          }
          row.push(p);
        }
        bd.push(row);
      }
      return {
        state: 'menu', // menu | playing | won | lost
        frame: 0,
        board: bd,
        turn: 'red',
        selected: null,
        dests: [],
        chain: false,
        anim: null,
        ghost: null,
        pendingChain: null,
        aiTimer: AI_DELAY,
        lastMove: null,
        captured: { red: 0, black: 0 },
        cursor: { r: 5, c: 0 },
      };
    }

    function startGame(g) {
      Object.assign(g, createGame());
      g.state = 'playing';
    }

    function cloneBoard(bd) {
      return bd.map((row) => row.map((p) => (p ? { red: p.red, king: p.king } : null)));
    }

    // Quiet and capture moves for the piece at (r, c).
    function pieceMoves(bd, r, c) {
      const p = bd[r][c];
      const quiet = [];
      const caps = [];
      if (!p) return { quiet, caps };
      for (const [dr, dc] of dirsFor(p)) {
        const r1 = r + dr;
        const c1 = c + dc;
        if (r1 < 0 || r1 >= N || c1 < 0 || c1 >= N) continue;
        const q = bd[r1][c1];
        if (!q) {
          quiet.push({ r: r1, c: c1 });
          continue;
        }
        if (q.red === p.red) continue;
        const r2 = r + 2 * dr;
        const c2 = c + 2 * dc;
        if (r2 < 0 || r2 >= N || c2 < 0 || c2 >= N) continue;
        if (!bd[r2][c2]) caps.push({ r: r2, c: c2, cap: { r: r1, c: c1 } });
      }
      return { quiet, caps };
    }

    // All legal moves for a side; captures are mandatory (American rules).
    function allMoves(bd, side) {
      const quiet = [];
      const caps = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const p = bd[r][c];
          if (!p || p.red !== (side === 'red')) continue;
          const m = pieceMoves(bd, r, c);
          for (const q of m.quiet) quiet.push({ fr: r, fc: c, tr: q.r, tc: q.c, cap: null });
          for (const k of m.caps) caps.push({ fr: r, fc: c, tr: k.r, tc: k.c, cap: k.cap });
        }
      }
      return caps.length ? caps : quiet;
    }

    function anyCapture(bd, side) {
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const p = bd[r][c];
          if (p && p.red === (side === 'red') && pieceMoves(bd, r, c).caps.length) return true;
        }
      }
      return false;
    }

    // Max number of further captures reachable from (r, c), loop-safe.
    function captureDepth(bd, r, c, visited) {
      const p = bd[r][c];
      if (!p) return 0;
      const { caps } = pieceMoves(bd, r, c);
      let best = 0;
      for (const m of caps) {
        const key = m.r + ',' + m.c;
        if (visited.has(key)) continue;
        const save = bd[r][c];
        const capPiece = bd[m.cap.r][m.cap.c];
        bd[r][c] = null;
        bd[m.cap.r][m.cap.c] = null;
        bd[m.r][m.c] = save;
        const crowned =
          !p.king && ((p.red && m.r === 0) || (!p.red && m.r === N - 1));
        const v2 = new Set(visited);
        v2.add(key);
        const d = crowned ? 1 : 1 + captureDepth(bd, m.r, m.c, v2);
        bd[m.r][m.c] = null;
        bd[m.cap.r][m.cap.c] = capPiece;
        bd[r][c] = save;
        if (d > best) best = d;
      }
      return best;
    }

    // --------------------------------------------------------------- AI

    // Heuristic evaluation of one candidate move for the side to move.
    function evalMove(g, mv) {
      const bd = cloneBoard(g.board);
      const p = bd[mv.fr][mv.fc];
      bd[mv.fr][mv.fc] = null;
      const crowned =
        !p.king && ((p.red && mv.tr === 0) || (!p.red && mv.tr === N - 1));
      let depth = 0;
      let score = 0;
      if (mv.cap) {
        const cp = bd[mv.cap.r][mv.cap.c];
        bd[mv.cap.r][mv.cap.c] = null;
        bd[mv.tr][mv.tc] = p;
        score += cp.king ? 16 : 10;
        if (!crowned) {
          depth =
            1 +
            captureDepth(
              bd,
              mv.tr,
              mv.tc,
              new Set([mv.fr + ',' + mv.fc, mv.tr + ',' + mv.tc]),
            );
        } else {
          depth = 1;
        }
        score += 5 * (depth - 1); // multi-jumps are gold
      } else {
        bd[mv.tr][mv.tc] = p;
      }
      if (crowned) score += 12;
      if (!p.king) score += mv.tr * 0.35; // advance toward crowning
      score += 0.3 * (3.5 - Math.abs(mv.tc - 3.5)); // keep pieces central
      // Protect back-row men: leaving row 0 while red is close to crowning
      // is risky.
      if (!p.king && mv.fr === 0 && mv.tr > 0) {
        let redClose = false;
        for (let r = 0; r <= 2 && !redClose; r++) {
          for (let c = 0; c < N; c++) {
            const q = bd[r][c];
            if (q && q.red && Math.abs(c - mv.fc) <= 2) {
              redClose = true;
              break;
            }
          }
        }
        if (redClose) score -= 4;
      }
      // One-ply lookahead: subtract the opponent's best reply capture.
      let opp = 0;
      for (const m of allMoves(bd, 'red')) {
        if (m.cap) {
          const cp = bd[m.cap.r][m.cap.c];
          opp = Math.max(opp, cp.king ? 16 : 10);
        }
      }
      score -= 0.85 * opp; // avoid hanging pieces
      score += Math.random() * 0.2; // tie-break jitter
      return { depth, score };
    }

    function aiTakeTurn(g) {
      const bd = g.board;
      let cands = [];
      if (g.pendingChain) {
        const { r, c } = g.pendingChain;
        const { caps } = pieceMoves(bd, r, c);
        cands = caps.map((m) => ({ fr: r, fc: c, tr: m.r, tc: m.c, cap: m.cap }));
      } else {
        cands = allMoves(bd, 'black');
      }
      g.pendingChain = null;
      if (!cands.length) return;
      // Maximum-capture rule first, heuristic score second.
      let best = null;
      let bestKey = null;
      for (const mv of cands) {
        const ev = evalMove(g, mv);
        if (
          !bestKey ||
          ev.depth > bestKey[0] ||
          (ev.depth === bestKey[0] && ev.score > bestKey[1])
        ) {
          best = mv;
          bestKey = [ev.depth, ev.score];
        }
      }
      startMove(g, best);
    }

    // ---------------------------------------------------------- game flow

    function startMove(g, mv) {
      const bd = g.board;
      const p = bd[mv.fr][mv.fc];
      bd[mv.fr][mv.fc] = null;
      g.ghost = null;
      if (mv.cap) {
        g.ghost = { r: mv.cap.r, c: mv.cap.c, piece: bd[mv.cap.r][mv.cap.c] };
        bd[mv.cap.r][mv.cap.c] = null;
      }
      g.anim = {
        fr: mv.fr,
        fc: mv.fc,
        tr: mv.tr,
        tc: mv.tc,
        cap: mv.cap || null,
        piece: p,
        t: 0,
        dur: MOVE_TICKS,
      };
      g.selected = null;
      g.dests = [];
      g.lastMove = { from: { r: mv.fr, c: mv.fc }, to: { r: mv.tr, c: mv.tc } };
    }

    function finishMove(g) {
      const a = g.anim;
      const bd = g.board;
      const p = a.piece;
      bd[a.tr][a.tc] = p;
      if (a.cap) {
        if (p.red) g.captured.red++;
        else g.captured.black++;
      }
      let crowned = false;
      if (!p.king && ((p.red && a.tr === 0) || (!p.red && a.tr === N - 1))) {
        p.king = true;
        crowned = true;
      }
      g.anim = null;
      g.ghost = null;
      // Forced multi-jump: the same piece must keep capturing.
      if (a.cap && !crowned) {
        const { caps } = pieceMoves(bd, a.tr, a.tc);
        if (caps.length) {
          if (p.red) {
            g.selected = { r: a.tr, c: a.tc };
            g.dests = caps;
            g.chain = true;
            return;
          }
          g.pendingChain = { r: a.tr, c: a.tc };
          g.aiTimer = CHAIN_DELAY;
          return;
        }
      }
      g.chain = false;
      g.selected = null;
      g.dests = [];
      g.turn = p.red ? 'black' : 'red';
      const opp = g.turn;
      if (!allMoves(bd, opp).length) {
        // Opponent has no pieces or no legal moves.
        g.state = opp === 'black' ? 'won' : 'lost';
      } else if (opp === 'black') {
        g.aiTimer = AI_DELAY;
      }
    }

    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;
      if (g.anim) {
        g.anim.t++;
        if (g.anim.t >= g.anim.dur) finishMove(g);
        return;
      }
      if (g.turn === 'black') {
        g.aiTimer--;
        if (g.aiTimer <= 0) aiTakeTurn(g);
      }
    }

    // Click (or keyboard-confirm) on board cell (r, c).
    function handleCell(g, r, c) {
      if (g.state !== 'playing') {
        startGame(g);
        return;
      }
      if (g.turn !== 'red' || g.anim) return;
      const bd = g.board;
      g.cursor = { r, c };
      if (g.selected) {
        const d = g.dests.find((x) => x.r === r && x.c === c);
        if (d) {
          startMove(g, {
            fr: g.selected.r,
            fc: g.selected.c,
            tr: r,
            tc: c,
            cap: d.cap || null,
          });
          return;
        }
      }
      const p = bd[r][c];
      if (p && p.red) {
        if (g.chain) return; // mid-jump: only the chain piece may move
        const must = anyCapture(bd, 'red');
        const m = pieceMoves(bd, r, c);
        const ds = must ? m.caps : m.quiet;
        if (!ds.length) return;
        g.selected = { r, c };
        g.dests = ds;
        return;
      }
      if (!g.chain) {
        g.selected = null;
        g.dests = [];
      }
    }

    // ---------------------------------------------------------- rendering

    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const cellX = (c) => c * CELL;
    const cellY = (r) => HUD_H + r * CELL;

    function drawBoard(ctx, g) {
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const dark = (r + c) % 2 === 1;
          ctx.fillStyle = dark ? '#222b3d' : '#3b4861';
          ctx.fillRect(cellX(c), cellY(r), CELL, CELL);
          if (r >= 5) {
            // Subtle warm tint on the red (player) side.
            ctx.fillStyle = 'rgba(255, 118, 80, 0.055)';
            ctx.fillRect(cellX(c), cellY(r), CELL, CELL);
          }
        }
      }
      // Subtle last-move trail.
      if (g.lastMove) {
        ctx.fillStyle = 'rgba(255, 214, 90, 0.10)';
        for (const s of [g.lastMove.from, g.lastMove.to]) {
          ctx.fillRect(cellX(s.c), cellY(s.r), CELL, CELL);
        }
      }
      ctx.strokeStyle = 'rgba(140, 160, 200, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);
    }

    function drawCrown(ctx, cx, cy, s) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.5, cy + s * 0.28);
      ctx.lineTo(cx - s * 0.5, cy - s * 0.22);
      ctx.lineTo(cx - s * 0.22, cy + s * 0.02);
      ctx.lineTo(cx, cy - s * 0.34);
      ctx.lineTo(cx + s * 0.22, cy + s * 0.02);
      ctx.lineTo(cx + s * 0.5, cy - s * 0.22);
      ctx.lineTo(cx + s * 0.5, cy + s * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - s * 0.5, cy + s * 0.34, s, s * 0.16);
    }

    function drawPiece(ctx, cx, cy, p, opts) {
      const r = CELL / 2 - 5;
      ctx.save();
      if (opts && opts.glow) {
        ctx.shadowColor = p.red
          ? 'rgba(255, 90, 80, 0.9)'
          : 'rgba(160, 190, 255, 0.9)';
        ctx.shadowBlur = 14;
      }
      const grad = ctx.createRadialGradient(
        cx - r * 0.35,
        cy - r * 0.4,
        r * 0.15,
        cx,
        cy,
        r,
      );
      if (p.red) {
        grad.addColorStop(0, '#ff9a7d');
        grad.addColorStop(0.55, '#e04a44');
        grad.addColorStop(1, '#8c1d22');
      } else {
        grad.addColorStop(0, '#8b97ad');
        grad.addColorStop(0.55, '#3a4356');
        grad.addColorStop(1, '#10141d');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // Rim highlight.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      if (p.king) drawCrown(ctx, cx, cy, r * 0.9);
      ctx.restore();
    }

    function drawMarkers(ctx, g) {
      // Legal destination dots (+ capture markers).
      for (const d of g.dests) {
        const cx = cellX(d.c) + CELL / 2;
        const cy = cellY(d.r) + CELL / 2;
        ctx.fillStyle = 'rgba(122, 240, 148, 0.85)';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        if (d.cap) {
          ctx.strokeStyle = 'rgba(255, 96, 88, 0.9)';
          ctx.lineWidth = 2;
          ctx.strokeRect(
            cellX(d.cap.c) + 3,
            cellY(d.cap.r) + 3,
            CELL - 6,
            CELL - 6,
          );
        }
      }
      // Mid-jump chain marker: pulsing ring around the chain piece.
      if (g.chain && g.selected) {
        const cx = cellX(g.selected.c) + CELL / 2;
        const cy = cellY(g.selected.r) + CELL / 2;
        const pr = CELL / 2 + 2 + 2 * Math.sin(g.frame * 0.25);
        ctx.strokeStyle = 'rgba(255, 210, 62, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, pr, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Keyboard cursor.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        cellX(g.cursor.c) + 2,
        cellY(g.cursor.r) + 2,
        CELL - 4,
        CELL - 4,
      );
    }

    function drawDiscGlyph(ctx, cx, cy, r, red) {
      const grad = ctx.createRadialGradient(
        cx - r * 0.3,
        cy - r * 0.35,
        r * 0.2,
        cx,
        cy,
        r,
      );
      if (red) {
        grad.addColorStop(0, '#ff9a7d');
        grad.addColorStop(1, '#8c1d22');
      } else {
        grad.addColorStop(0, '#8b97ad');
        grad.addColorStop(1, '#10141d');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function drawPieces(ctx, g) {
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const p = g.board[r][c];
          if (!p) continue;
          if (g.anim && g.anim.fr === r && g.anim.fc === c) continue; // in flight
          const sel =
            g.selected && g.selected.r === r && g.selected.c === c;
          drawPiece(ctx, cellX(c) + CELL / 2, cellY(r) + CELL / 2, p, {
            glow: sel,
          });
        }
      }
      // Captured piece fading out during a jump.
      if (g.anim && g.ghost) {
        const prog = g.anim.t / g.anim.dur;
        const cx = cellX(g.ghost.c) + CELL / 2;
        const cy = cellY(g.ghost.r) + CELL / 2;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - prog * 1.6);
        drawPiece(ctx, cx, cy, g.ghost.piece, null);
        ctx.restore();
      }
      // The moving piece: eased slide with a slight jump arc on captures.
      if (g.anim) {
        const a = g.anim;
        const prog = Math.min(1, a.t / a.dur);
        const ease = prog * prog * (3 - 2 * prog);
        const x0 = cellX(a.fc) + CELL / 2;
        const y0 = cellY(a.fr) + CELL / 2;
        const x1 = cellX(a.tc) + CELL / 2;
        const y1 = cellY(a.tr) + CELL / 2;
        const cx = x0 + (x1 - x0) * ease;
        const arc = a.cap ? Math.sin(Math.PI * prog) * 12 : 0;
        const cy = y0 + (y1 - y0) * ease - arc;
        const pop = a.cap ? 1 + 0.12 * Math.sin(Math.PI * prog) : 1;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(pop, pop);
        drawPiece(ctx, 0, 0, a.piece, { glow: true });
        ctx.restore();
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0c1220';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(140, 160, 200, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2;
      ctx.textBaseline = 'middle';
      // Player side: red disc + captured count.
      drawDiscGlyph(ctx, 18, cy, 8, true);
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.fillStyle = '#ffd9cf';
      ctx.textAlign = 'left';
      ctx.fillText(String(g.captured.red), 32, cy + 1);
      // Your-turn indicator with a red glyph.
      if (g.state === 'playing' && g.turn === 'red') {
        const tx = 58;
        ctx.font = '12px "Courier New", Courier, monospace';
        ctx.fillStyle = '#ff8a70';
        ctx.fillText(tk('yourTurn'), tx, cy + 1);
        drawDiscGlyph(
          ctx,
          tx + ctx.measureText(tk('yourTurn')).width + 14,
          cy,
          5,
          true,
        );
      }
      // AI side: black disc + captured count (right-aligned).
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.fillStyle = '#c7d2e8';
      ctx.textAlign = 'right';
      ctx.fillText(String(g.captured.black), W - 32, cy + 1);
      drawDiscGlyph(ctx, W - 18, cy, 8, false);
    }

    function drawOverlay(ctx, g, kind) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.8)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (kind === 'menu') {
        ctx.fillStyle = '#ff8a70';
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillText(tk('title'), W / 2, HUD_H + 130);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '11px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, HUD_H + 175);
      } else {
        const win = kind === 'won';
        ctx.fillStyle = win ? '#7af094' : '#ff5560';
        ctx.font = 'bold 26px "Courier New", Courier, monospace';
        ctx.fillText(tk(win ? 'youWin' : 'gameOver'), W / 2, HUD_H + 140);
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, HUD_H + 230);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawMarkers(ctx, g);
      drawPieces(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawOverlay(ctx, g, 'menu');
      else if (g.state === 'won') drawOverlay(ctx, g, 'won');
      else if (g.state === 'lost') drawOverlay(ctx, g, 'lost');
    }

    // ---------------------------------------------------------- components

    // Left-nav entry icon, mirroring the bundled icon.svg (no external files).
    function CheckersIcon() {
      return h('svg', {
        viewBox: '0 0 64 64',
        'aria-hidden': true,
        width: 20,
        height: 20,
      }, [
        h('rect', {
          key: 'bg',
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 110, 90, 0.45)',
          strokeWidth: 2,
        }),
        h('rect', { key: 'c1', x: 10, y: 10, width: 8, height: 8, fill: '#3c4a63' }),
        h('rect', { key: 'c2', x: 18, y: 10, width: 8, height: 8, fill: '#242e42' }),
        h('rect', { key: 'c3', x: 10, y: 18, width: 8, height: 8, fill: '#242e42' }),
        h('rect', { key: 'c4', x: 18, y: 18, width: 8, height: 8, fill: '#3c4a63' }),
        h('circle', {
          key: 'red',
          cx: 42,
          cy: 24,
          r: 10,
          fill: '#c22a30',
          stroke: 'rgba(255, 255, 255, 0.35)',
          strokeWidth: 1.5,
        }),
        h('path', {
          key: 'crown',
          d: 'M 36 27 L 36 20 L 39.5 23.5 L 42 19 L 44.5 23.5 L 48 20 L 48 27 Z',
          fill: '#ffd23e',
        }),
        h('circle', {
          key: 'dark',
          cx: 24,
          cy: 44,
          r: 10,
          fill: '#2a3346',
          stroke: 'rgba(255, 255, 255, 0.2)',
          strokeWidth: 1.5,
        }),
      ]);
    }

    const GAME_KEYS = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'Enter',
      'KeyR',
    ]);

    function CheckersGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();

        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;
        function applySize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / W, ah / H);
          const cw = Math.max(1, Math.round(W * scale));
          const ch = Math.max(1, Math.round(H * scale));
          canvas.width = Math.round(cw * dpr);
          canvas.height = Math.round(ch * dpr);
          canvas.style.width = cw + 'px';
          canvas.style.height = ch + 'px';
        }
        function resize() {
          const r = wrap.getBoundingClientRect();
          vw = r.width;
          vh = r.height;
          if (vw === 0) {
            // Wrapper not laid out yet: fall back to a sane default size.
            vw = 640;
            vh = 700;
          }
          applySize();
        }
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        function frame(now) {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);

        const onPointer = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / scale;
          const y = (e.clientY - rect.top) / scale;
          const c = Math.floor(x / CELL);
          const r = Math.floor((y - HUD_H) / CELL);
          if (r < 0 || r >= N || c < 0 || c >= N) return;
          handleCell(g, r, c);
        };
        canvas.addEventListener('pointerdown', onPointer);

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state !== 'playing') {
            if (
              e.code === 'Enter' ||
              e.code === 'Space' ||
              e.code === 'KeyR'
            ) {
              startGame(g);
            }
            return;
          }
          if (e.code === 'KeyR') {
            startGame(g);
            return;
          }
          if (e.code === 'ArrowUp') g.cursor.r = Math.max(0, g.cursor.r - 1);
          else if (e.code === 'ArrowDown')
            g.cursor.r = Math.min(N - 1, g.cursor.r + 1);
          else if (e.code === 'ArrowLeft')
            g.cursor.c = Math.max(0, g.cursor.c - 1);
          else if (e.code === 'ArrowRight')
            g.cursor.c = Math.min(N - 1, g.cursor.c + 1);
          else if (e.code === 'Space' || e.code === 'Enter')
            handleCell(g, g.cursor.r, g.cursor.c);
        };
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointer);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h(
        'div',
        {
          ref: wrapRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
          },
        },
        [
          h(
            'div',
            {
              key: 'header',
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 14px',
                borderBottom:
                  '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-1)',
                flex: 'none',
              },
            },
            [
              h(
                'span',
                {
                  key: 'title',
                  style: {
                    fontWeight: 700,
                    fontSize: 15,
                    color: 'var(--dsw-alias-fg-default)',
                  },
                },
                t('panel.label'),
              ),
              h(
                'span',
                {
                  key: 'controls',
                  style: {
                    fontSize: 12,
                    color: 'var(--dsw-alias-label-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  },
                },
                touchUIFlag ? tk('controlsTouch') : tk('controls'),
              ),
            ],
          ),
          h(
            'div',
            {
              key: 'wrap',
              style: {
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                padding: 8,
                minHeight: 0,
              },
            },
            h('canvas', {
              ref: canvasRef,
              role: 'img',
              'aria-label': t('title'),
              style: {
                touchAction: 'none',
                cursor: 'pointer',
                borderRadius: 4,
              },
            }),
          ),
        ],
      );
    }

    // ------------------------------------------------------------ wiring

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'checkers: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 75,
              locale: NS,
              label: () => t('panel.label'),
            },
            CheckersIcon,
          ),
        );
        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
              inject: () => ({ t }),
            },
            CheckersGame,
          ),
        );
      },
    };
  },
});