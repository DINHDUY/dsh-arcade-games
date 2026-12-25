// Reversi — a client panel plugin: the classic 8x8 flip-disc duel
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input, AI) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 74) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/reversi',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'reversi.panel';
    const PANEL_ID = 'reversi';

    // Locale dictionaries. The browser locale package falls back to
    // `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Reversi',
        title: 'Reversi',
        controls: 'Click: place a disc · R: restart',
        controlsTouch: 'Tap: place a disc · Tap to restart',
        yourTurn: 'YOUR TURN',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        draw: 'DRAW',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '黑白棋',
        title: '黑白棋',
        controls: '点击：落子 · R 键：重新开始',
        controlsTouch: '点按：落子 · 点击重新开始',
        yourTurn: '轮到你',
        youWin: '你赢了',
        gameOver: '游戏结束',
        draw: '平局',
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
    // Touch support: disc placement already took pointer taps and is
    // busy/turn-gated (first tap starts the move animation, later
    // taps in the same tick hit the guard — natively multi-touch
    // safe). The wave adds tap-to-start on menu / tap-to-restart on
    // game-over (all pointer types — wave convention; keyboard-only
    // before) plus wording variants. Auto-detected via ontouchstart
    // / maxTouchPoints / (pointer: coarse), re-checked on resize /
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

    // ----- Geometry ---------------------------------------------------
    const CELL = 56; // logical pixels per board cell
    const N = 8;
    const HUD_H = 44; // score row above the board
    const W = N * CELL; // 448
    const H = HUD_H + N * CELL; // 492

    // ----- Rules constants --------------------------------------------
    const EMPTY = 0;
    const BLACK = 1; // the player
    const WHITE = 2; // the AI
    const DIRS = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
    const AI_DELAY = 24; // ticks (~400ms think delay)
    const PLACE_DUR = 12; // ticks for a freshly placed disc to grow in
    const FLIP_DUR = 13; // ticks per flipping disc
    const FLIP_STAGGER = 2; // ticks of delay per step of distance
    const SHAKE_TICKS = 18; // invalid-click cell shake length

    const idx = (x, y) => y * N + x;
    const isCorner = (x, y) => (x === 0 || x === N - 1) && (y === 0 || y === N - 1);
    const isEdge = (x, y) => x === 0 || x === N - 1 || y === 0 || y === N - 1;

    // Cells that would be flipped by `side` playing (x, y); [] if illegal.
    function flipsFor(board, x, y, side) {
      if (x < 0 || x >= N || y < 0 || y >= N || board[idx(x, y)] !== EMPTY) return [];
      const opp = 3 - side;
      const out = [];
      for (let d = 0; d < 8; d++) {
        const dx = DIRS[d][0];
        const dy = DIRS[d][1];
        let cx = x + dx;
        let cy = y + dy;
        const line = [];
        while (cx >= 0 && cx < N && cy >= 0 && cy < N && board[idx(cx, cy)] === opp) {
          line.push([cx, cy]);
          cx += dx;
          cy += dy;
        }
        if (line.length && cx >= 0 && cx < N && cy >= 0 && cy < N && board[idx(cx, cy)] === side) {
          for (const c of line) out.push(c);
        }
      }
      return out;
    }

    function legalMoves(board, side) {
      const out = [];
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (flipsFor(board, x, y, side).length) out.push({ x, y });
        }
      }
      return out;
    }

    // Returns { board, flipped } for a move applied to a copy.
    function applyMove(board, x, y, side) {
      const flipped = flipsFor(board, x, y, side);
      const nb = board.slice();
      nb[idx(x, y)] = side;
      for (const [fx, fy] of flipped) nb[idx(fx, fy)] = side;
      return { board: nb, flipped };
    }

    function countDiscs(board) {
      let black = 0;
      let white = 0;
      for (let i = 0; i < N * N; i++) {
        if (board[i] === BLACK) black++;
        else if (board[i] === WHITE) white++;
      }
      return { black, white };
    }

    // ----- Game state --------------------------------------------------
    function createGame() {
      const board = new Array(N * N).fill(EMPTY);
      board[idx(3, 3)] = WHITE;
      board[idx(4, 4)] = WHITE;
      board[idx(3, 4)] = BLACK;
      board[idx(4, 3)] = BLACK;
      return {
        state: 'menu', // 'menu' | 'playing' | 'over'
        frame: 0,
        board,
        turn: BLACK, // Black moves first
        lastMove: null, // { x, y } of the most recent placement
        busy: false, // true while flip animations run
        anims: [], // { x, y, kind, from, to, start, delay, dur }
        shake: null, // { x, y, start } invalid-click feedback
        passFlash: 0, // ticks the turn indicator flashes after a pass
        thinkTimer: 0, // ticks left until the AI commits
        result: null, // 'win' | 'lose' | 'draw'
        pressedStart: false,
      };
    }

    function startGame(g) {
      const fresh = createGame();
      fresh.frame = g.frame;
      Object.assign(g, fresh);
      g.state = 'playing';
    }

    function animsDone(g) {
      for (const a of g.anims) {
        if (g.frame - a.start < a.delay + a.dur) return false;
      }
      return true;
    }

    // Commit a move: update the board, queue animations, mark busy.
    function beginMove(g, x, y, side) {
      const res = applyMove(g.board, x, y, side);
      g.board = res.board;
      g.lastMove = { x, y };
      g.anims = [{ x, y, kind: 'place', start: g.frame, delay: 0, dur: PLACE_DUR }];
      for (const [fx, fy] of res.flipped) {
        const dist = Math.max(Math.abs(fx - x), Math.abs(fy - y));
        g.anims.push({
          x: fx, y: fy, kind: 'flip',
          from: 3 - side, to: side,
          start: g.frame, delay: dist * FLIP_STAGGER, dur: FLIP_DUR,
        });
      }
      g.busy = true;
      g.thinkTimer = 0;
      g.shake = null;
    }

    // Hand over the turn, handling passes and game end.
    function nextTurn(g) {
      g.turn = 3 - g.turn;
      if (legalMoves(g.board, g.turn).length === 0) {
        if (legalMoves(g.board, 3 - g.turn).length === 0) {
          finish(g);
          return;
        }
        // The new side must pass: flash the indicator, hand back.
        g.passFlash = 60;
        g.turn = 3 - g.turn;
      }
      if (g.turn === WHITE) g.thinkTimer = AI_DELAY;
    }

    function finish(g) {
      const { black, white } = countDiscs(g.board);
      g.result = black > white ? 'win' : black < white ? 'lose' : 'draw';
      g.state = 'over';
      g.anims = [];
      g.busy = false;
    }

    // ----- AI ----------------------------------------------------------
    // Score every legal move: discs gained x1 + corner x50 + edge bonus
    // + mobility, with a 2-ply reply estimate that punishes moves which
    // gift the AI's opponent (the player) a corner.
    function aiPickMove(g) {
      const moves = legalMoves(g.board, WHITE);
      if (!moves.length) return null;
      let best = moves[0];
      let bestScore = -Infinity;
      for (const m of moves) {
        const res = applyMove(g.board, m.x, m.y, WHITE);
        let s = res.flipped.length;
        if (isCorner(m.x, m.y)) s += 50;
        else if (isEdge(m.x, m.y)) s += 6;
        const oppMoves = legalMoves(res.board, BLACK);
        if (!oppMoves.length) {
          // Player must pass: great tempo.
          s += legalMoves(res.board, WHITE).length * 2;
        } else {
          let oppBest = 0;
          let cornerGift = false;
          for (const om of oppMoves) {
            let sc = flipsFor(res.board, om.x, om.y, BLACK).length;
            if (isCorner(om.x, om.y)) {
              sc += 50;
              cornerGift = true;
            } else if (isEdge(om.x, om.y)) sc += 6;
            if (sc > oppBest) oppBest = sc;
          }
          s -= oppBest * 0.6;
          if (cornerGift) s -= 40;
          s += legalMoves(res.board, WHITE).length - oppMoves.length;
        }
        if (s > bestScore) {
          bestScore = s;
          best = m;
        }
      }
      return best;
    }

    // ----- Fixed-step update (60Hz) -------------------------------------
    function update(g) {
      g.frame++;
      if (g.passFlash > 0) g.passFlash--;
      if (g.shake && g.frame - g.shake.start >= SHAKE_TICKS) g.shake = null;

      if (g.state === 'playing') {
        if (g.busy) {
          if (animsDone(g)) {
            g.busy = false;
            g.anims = [];
            nextTurn(g);
          }
        } else if (g.turn === WHITE) {
          g.thinkTimer--;
          if (g.thinkTimer <= 0) {
            const m = aiPickMove(g);
            if (m) beginMove(g, m.x, m.y, WHITE);
            else nextTurn(g);
          }
        }
      } else if (g.pressedStart) {
        startGame(g);
      }
      g.pressedStart = false;
    }

    // ----- Drawing helpers ----------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const cellCX = (x) => x * CELL + CELL / 2;
    const cellCY = (y) => HUD_H + y * CELL + CELL / 2;

    function drawDisc(ctx, cx, cy, r, side, sx) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.02, sx), 1);
      // soft drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 3, r, r, 0, 0, Math.PI * 2);
      ctx.fill();
      // disc body with a radial highlight
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.15, 0, 0, r);
      if (side === BLACK) {
        grad.addColorStop(0, '#5a5a5a');
        grad.addColorStop(1, '#101010');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#b9bec7');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function animFor(g, x, y) {
      for (const a of g.anims) {
        if (a.x === x && a.y === y) return a;
      }
      return null;
    }

    function drawBoard(ctx, g) {
      // dark slate-green felt
      ctx.fillStyle = '#1d3a2f';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      // per-cell subtle bevels / checker tint
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          ctx.fillStyle = (x + y) % 2 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.07)';
          ctx.fillRect(x * CELL, HUD_H + y * CELL, CELL, CELL);
        }
      }
      // grid lines
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < N; i++) {
        ctx.moveTo(i * CELL + 0.5, HUD_H);
        ctx.lineTo(i * CELL + 0.5, H);
        ctx.moveTo(0, HUD_H + i * CELL + 0.5);
        ctx.lineTo(W, HUD_H + i * CELL + 0.5);
      }
      ctx.stroke();
      // traditional star points
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      for (const [sx, sy] of [[2, 2], [2, 6], [6, 2], [6, 6]]) {
        ctx.beginPath();
        ctx.arc(sx * CELL, HUD_H + sy * CELL, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // invalid-click cell shake (translucent marker on the empty cell)
      if (g.shake) {
        const t = g.frame - g.shake.start;
        const dx = Math.sin(t * 1.1) * 4 * (1 - t / SHAKE_TICKS);
        ctx.fillStyle = 'rgba(255, 90, 90, 0.25)';
        ctx.fillRect(g.shake.x * CELL + dx, HUD_H + g.shake.y * CELL, CELL, CELL);
      }
    }

    function drawPieces(ctx, g) {
      const r = CELL / 2 - 6;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const side = g.board[idx(x, y)];
          if (!side) continue;
          let cx = cellCX(x);
          const cy = cellCY(y);
          let sx = 1;
          let drawSide = side;
          const a = animFor(g, x, y);
          if (a) {
            const t = g.frame - a.start - a.delay;
            if (t < 0) {
              // staggered: not started yet — show the pre-flip color
              if (a.kind === 'flip') drawSide = a.from;
            } else {
              const p = Math.min(1, t / a.dur);
              if (a.kind === 'place') {
                sx = p;
              } else if (p < 0.5) {
                // squash horizontally into a line, still the old color
                sx = 1 - p * 2;
                drawSide = a.from;
              } else {
                // expand back out in the new color
                sx = (p - 0.5) * 2;
                drawSide = a.to;
              }
            }
          }
          if (g.shake && g.shake.x === x && g.shake.y === y) {
            const st = g.frame - g.shake.start;
            cx += Math.sin(st * 1.1) * 4 * (1 - st / SHAKE_TICKS);
          }
          drawDisc(ctx, cx, cy, r, drawSide, sx);
        }
      }
      // subtle ring on the last placed disc
      if (g.lastMove) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cellCX(g.lastMove.x), cellCY(g.lastMove.y), r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawHints(ctx, g) {
      // legal-move hints only on the player's turn
      if (g.state !== 'playing' || g.turn !== BLACK || g.busy) return;
      const pulse = 0.3 + 0.15 * Math.sin(g.frame * 0.1);
      ctx.fillStyle = 'rgba(255, 190, 80, ' + pulse.toFixed(3) + ')';
      for (const m of legalMoves(g.board, BLACK)) {
        ctx.beginPath();
        ctx.arc(cellCX(m.x), cellCY(m.y), 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0d1420';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2;
      const { black, white } = countDiscs(g.board);
      ctx.textBaseline = 'middle';
      // black glyph + count
      drawDisc(ctx, 26, cy, 11, BLACK, 1);
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(black), 44, cy + 1);
      // white glyph + count
      drawDisc(ctx, 96, cy, 11, WHITE, 1);
      ctx.fillText(String(white), 114, cy + 1);

      if (g.state === 'playing') {
        const glyphX = W - 24;
        // current-side glyph
        drawDisc(ctx, glyphX, cy, 10, g.turn, 1);
        if (g.turn === BLACK) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(tk('yourTurn'), glyphX - 18, cy + 1);
        }
        // pass: flash the turn indicator (no new dict keys)
        if (g.passFlash > 0) {
          ctx.strokeStyle =
            'rgba(255, 190, 80, ' + (0.3 + 0.5 * Math.abs(Math.sin(g.frame * 0.3))).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(glyphX, cy, 16, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(tk('title').toUpperCase(), W / 2, HUD_H + 150);
      ctx.fillStyle = '#9aa7bd';
      ctx.font = '13px sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, HUD_H + 195);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, HUD_H + 250);
      }
    }

    function drawOver(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const key = g.result === 'win' ? 'youWin' : g.result === 'lose' ? 'gameOver' : 'draw';
      ctx.fillStyle = g.result === 'win' ? '#4dd07e' : g.result === 'lose' ? '#ff5560' : '#ffd23e';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(tk(key), W / 2, HUD_H + 150);
      // final score as disc glyphs + numbers (no literal text needed)
      const { black, white } = countDiscs(g.board);
      const scY = HUD_H + 200;
      drawDisc(ctx, W / 2 - 44, scY, 10, BLACK, 1);
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(black), W / 2 - 28, scY + 1);
      drawDisc(ctx, W / 2 + 20, scY, 10, WHITE, 1);
      ctx.fillText(String(white), W / 2 + 36, scY + 1);
      ctx.textAlign = 'center';
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, HUD_H + 250);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0a0f1a';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawHints(ctx, g);
      drawPieces(ctx, g);
      drawHUD(ctx, g);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'over') drawOver(ctx, g);
    }

    // ----- Panel icon ----------------------------------------------------
    function ReversiIcon(props) {
      const size = props && props.size ? props.size : 24;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        // Dark rounded tile.
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(110, 190, 150, 0.4)', strokeWidth: 2 }),
        // Small 4x4 checker grid.
        h('rect', { x: 16, y: 16, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 32, y: 16, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 24, y: 24, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 40, y: 24, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 16, y: 32, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 32, y: 32, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 24, y: 40, width: 8, height: 8, fill: '#1d3a2f' }),
        h('rect', { x: 40, y: 40, width: 8, height: 8, fill: '#1d3a2f' }),
        // Black disc, white disc, and a flip arc between them.
        h('circle', { cx: 20, cy: 44, r: 8, fill: '#0d0d0d', stroke: 'rgba(255, 255, 255, 0.3)', strokeWidth: 1.5 }),
        h('circle', { cx: 44, cy: 20, r: 8, fill: '#f2f2f2', stroke: 'rgba(0, 0, 0, 0.35)', strokeWidth: 1.5 }),
        h('path', { d: 'M 27 38 Q 32 26 37 26', fill: 'none', stroke: '#ffd23e', strokeWidth: 2, strokeLinecap: 'round' }),
        h('polygon', { points: '36,22 41,26 36,29', fill: '#ffd23e' }),
      );
    }

    // ----- Main panel component -------------------------------------------
    function ReversiGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const gRef = useRef(null);
      // Touch device auto-detection: tap-to-start wording.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();
        gRef.current = g;

        let raf = 0;
        let last = 0;
        let acc = 0;
        const STEP = 1000 / 60;
        let scale = 1;
        let dpr = 1;

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          const vw = rect.width || 640;
          const vh = rect.height || 700;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(vw / W, vh / H);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        const onPointer = (e) => {
          e.preventDefault();
          // Tap-to-start (menu) / tap-to-restart (game over) — all
          // pointer types, wave convention (keyboard-only before).
          // Reuses the keyboard confirm path (pressedStart).
          if (g.state !== 'playing') {
            g.pressedStart = true;
            return;
          }
          if (g.busy || g.turn !== BLACK) return;
          const rect = canvas.getBoundingClientRect();
          const px = (e.clientX - rect.left) / scale;
          const py = (e.clientY - rect.top) / scale;
          const bx = Math.floor(px / CELL);
          const by = Math.floor((py - HUD_H) / CELL);
          if (bx < 0 || bx >= N || by < 0 || by >= N) return;
          if (flipsFor(g.board, bx, by, BLACK).length) {
            beginMove(g, bx, by, BLACK);
          } else {
            g.shake = { x: bx, y: by, start: g.frame };
          }
        };
        canvas.addEventListener('pointerdown', onPointer);

        const GAME_KEYS = new Set(['Enter', 'Space', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g); // restart anytime
            return;
          }
          if (g.state !== 'playing') g.pressedStart = true;
        };
        window.addEventListener('keydown', onKeyDown);

        const frameFn = (now) => {
          raf = requestAnimationFrame(frameFn);
          if (!last) last = now;
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0;

          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(frameFn);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointer);
          window.removeEventListener('keydown', onKeyDown);
          gRef.current = null;
        };
      }, []);

      return h(
        'div',
        {
          ref: wrapRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            background: 'var(--dsw-alias-bg-layer-0, #0a0f1a)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              width: '100%',
              padding: '10px 16px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(255, 255, 255, 0.08))',
              background: 'var(--dsw-alias-bg-layer-1, #101826)',
              color: 'var(--dsw-alias-label-secondary, #9aa7bd)',
              fontSize: 13,
              boxSizing: 'border-box',
              flexShrink: 0,
            },
          },
          h('span', { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-label-primary, #e8eefc)' } }, tk('panel.label')),
          h('span', null, touchUIFlag ? tk('controlsTouch') : tk('controls')),
          
        ),
        h('div', { style: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 0 } },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': tk('title'),
            style: { touchAction: 'none', cursor: 'pointer', borderRadius: 4, display: 'block' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'reversi: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 74,
              locale: NS,
              label: () => t('panel.label'),
            },
            ReversiIcon,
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
            ReversiGame,
          ),
        );
      },
    };
  },
});