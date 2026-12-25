// Peg Solitaire — a client panel plugin: the classic English 33-hole
// cross board presented as a native Harness Web UI panel. Everything
// (game logic, canvas rendering, input) runs in the browser; the host
// side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 58) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/peg-solitaire',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'peg-solitaire.panel';
    const PANEL_ID = 'peg-solitaire';

    // Locale dictionaries for the bundled locales. The browser locale
    // package falls back to `en` when a translation is missing. The key
    // sets of `en` and `zh` are identical.
    const DICTS = {
      en: {
        'panel.label': 'Peg Solitaire',
        title: 'Peg Solitaire',
        controls:
          'Move: arrows · Select/Jump: Enter/Space · Undo: U · Restart: R',
        controlsTouch: 'Tap peg, then landing hole · Tap selected peg: end turn · Undo: UNDO / U · Restart: R',
        pegs: 'PEGS',
        moves: 'MOVES',
        best: 'BEST',
        undo: 'UNDO (U)',
        youWin: 'YOU WIN!',
        center: 'CENTER!',
        gameOver: 'NO MOVES LEFT',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '独立钻石',
        title: '独立钻石',
        controls:
          '移动：方向键 · 选择/跳跃：回车/空格 · 撤销：U · 重开：R',
        controlsTouch: '点击棋子，再点击落点孔 · 再次点击已选棋子：结束回合 · 撤销：UNDO/U · 重开：R',
        pegs: '棋子',
        moves: '步数',
        best: '最佳',
        undo: '撤销 (U)',
        youWin: '胜利！',
        center: '中心！',
        gameOver: '无步可走',
        pressStart: '按回车键开始',
        pressStartTouch: '点击继续',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: tap-to-select / tap-to-jump, tap-anywhere to
    // start overlays, and the on-screen UNDO button are all
    // pointer-native; the 180ms jump animation guard drops
    // overlapping taps, so multi-touch needs no ownership gating.
    // The wave adds wording variants. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse), re-checked
    // on resize / orientation / pointer changes.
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

    // Locale translate; bound in apply(). Falls back to the key itself.
    let T = (key) => key;
    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }
    // Set by the component render when touch UI is active.
    let touchUIFlag = false;

    // ------------------------------------------------------------------
    // Board geometry. A 7x7 grid of 72px cells gives a 504px cross
    // board, centered on a 640x680 logical canvas with a 44px HUD
    // strip on top. The four corner quadrants are removed, leaving the
    // classic English 33-hole cross.
    // ------------------------------------------------------------------
    const N = 7;
    const CELL = 72;
    const BOARD = N * CELL; // 504
    const HUD_H = 44;
    const W = 640;
    const H = 680;
    const BOARD_X = (W - BOARD) / 2; // 68
    const BOARD_Y = HUD_H + (H - HUD_H - BOARD) / 2; // 110
    const PEG_R = 20;
    const HOLE_R = 13;
    const ANIM_MS = 180; // jump arc duration
    const PULSE_MS = 320; // landing pulse duration
    const STEP_MS = 1000 / 60;
    const UNDO_RECT = { x: W - 170, y: 0, w: 170, h: HUD_H };

    // A cell is playable when it lies in the middle column band or the
    // middle row band; the four 2x2 corner quadrants are off-board.
    function isValid(x, y) {
      return (
        x >= 0 &&
        x < N &&
        y >= 0 &&
        y < N &&
        ((x >= 2 && x <= 4) || (y >= 2 && y <= 4))
      );
    }
    function idx(x, y) {
      return y * N + x;
    }
    const CELLS = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (isValid(x, y)) CELLS.push({ x, y });
      }
    }

    // Classic English start: a peg in every hole except the center.
    function createBoard() {
      const b = new Array(N * N).fill(0);
      for (const c of CELLS) b[idx(c.x, c.y)] = 1;
      b[idx(3, 3)] = 0;
      return b;
    }
    function countPegs(board) {
      let n = 0;
      for (let i = 0; i < board.length; i++) n += board[i];
      return n;
    }
    function cellAt(board, x, y) {
      return isValid(x, y) ? board[idx(x, y)] : 0;
    }

    const DIRS = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    // Orthogonal jumps only: over an adjacent peg into the empty hole
    // two cells away. No diagonals.
    function legalJumpsFrom(board, x, y) {
      const out = [];
      if (cellAt(board, x, y) !== 1) return out;
      for (const [dx, dy] of DIRS) {
        const mx = x + dx;
        const my = y + dy;
        const lx = x + 2 * dx;
        const ly = y + 2 * dy;
        if (cellAt(board, mx, my) === 1 && cellAt(board, lx, ly) === 0) {
          out.push({ x: lx, y: ly });
        }
      }
      return out;
    }
    function isLegalJump(board, from, to) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (Math.abs(dx) + Math.abs(dy) !== 2) return false;
      return legalJumpsFrom(board, from.x, from.y).some(
        (t) => t.x === to.x && t.y === to.y,
      );
    }
    function anyLegalMove(board) {
      for (const c of CELLS) {
        if (
          cellAt(board, c.x, c.y) === 1 &&
          legalJumpsFrom(board, c.x, c.y).length > 0
        ) {
          return true;
        }
      }
      return false;
    }

    // ------------------------------------------------------------------
    // Game state and rules.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | win | lose
        frame: 0,
        board: createBoard(),
        moves: 0,
        best: 0, // fewest moves to a win; memory only
        wonCenter: false,
        selected: null, // {x, y} of the selected peg, or null
        chain: false, // true while a multi-jump chain is pending
        cursor: { x: 3, y: 3 },
        history: [], // explicit state stack: one snapshot per turn
        anim: null, // {from, over, to, t} jump animation
        jumpTo: null, // landing cell of the current animation
        pulse: null, // {x, y, t} landing pulse
      };
      return g;
    }

    function startGame(g) {
      g.board = createBoard();
      g.moves = 0;
      g.state = 'playing';
      g.selected = null;
      g.chain = false;
      g.cursor = { x: 3, y: 3 };
      g.history = [];
      g.anim = null;
      g.jumpTo = null;
      g.pulse = null;
      g.wonCenter = false;
    }

    function endTurn(g) {
      g.selected = null;
      g.chain = false;
    }

    // Apply a jump to the board immediately; the visuals (arc, fade)
    // are replayed by the animation state until it finishes. The first
    // jump of a turn pushes the pre-turn snapshot so a whole chain
    // undoes as a single step.
    function doJump(g, from, to) {
      const dx = Math.sign(to.x - from.x);
      const dy = Math.sign(to.y - from.y);
      const over = { x: from.x + dx, y: from.y + dy };
      if (!g.chain) g.history.push({ board: g.board.slice(), moves: g.moves });
      g.board[idx(from.x, from.y)] = 0;
      g.board[idx(over.x, over.y)] = 0;
      g.board[idx(to.x, to.y)] = 1;
      g.moves++;
      g.jumpTo = { x: to.x, y: to.y };
      g.selected = { x: to.x, y: to.y };
      g.anim = {
        from: { x: from.x, y: from.y },
        over: over,
        to: { x: to.x, y: to.y },
        t: 0,
      };
    }

    function finishAnim(g) {
      const to = g.jumpTo;
      g.anim = null;
      g.pulse = { x: to.x, y: to.y, t: 0 };
      if (legalJumpsFrom(g.board, to.x, to.y).length > 0) {
        // Multi-jump chain: the landing peg stays selected.
        g.chain = true;
      } else {
        endTurn(g);
      }
      const pegs = countPegs(g.board);
      if (pegs === 1) {
        g.state = 'win';
        let only = null;
        for (const c of CELLS) {
          if (g.board[idx(c.x, c.y)] === 1) only = c;
        }
        g.wonCenter = !!only && only.x === 3 && only.y === 3;
        if (!g.best || g.moves < g.best) g.best = g.moves;
      } else if (!anyLegalMove(g.board)) {
        g.state = 'lose';
      }
    }

    function undo(g) {
      if (g.state !== 'playing' || g.anim || g.history.length === 0) return;
      const s = g.history.pop();
      g.board = s.board.slice();
      g.moves = s.moves;
      endTurn(g);
      g.pulse = null;
    }

    // Click / keyboard action on a cell:
    //  - clicking the selected peg ends the chain / turn;
    //  - clicking another peg during a chain cancels the chain (the
    //    pre-chain snapshot is restored) and selects the new peg;
    //  - clicking a legal landing hole jumps.
    function actOnCell(g, x, y) {
      if (g.state !== 'playing' || g.anim || !isValid(x, y)) return;
      const sel = g.selected;
      const hasPeg = g.board[idx(x, y)] === 1;
      if (sel && sel.x === x && sel.y === y) {
        endTurn(g);
        return;
      }
      if (hasPeg) {
        if (sel && g.chain && g.history.length > 0) {
          const s = g.history.pop();
          g.board = s.board.slice();
          g.moves = s.moves;
        }
        g.selected = { x: x, y: y };
        g.chain = false;
        return;
      }
      if (sel && isLegalJump(g.board, sel, { x: x, y: y })) {
        doJump(g, sel, { x: x, y: y });
      }
    }

    function moveCursor(g, dx, dy) {
      const nx = g.cursor.x + dx;
      const ny = g.cursor.y + dy;
      // The cursor may rest on empty holes but never on a removed
      // corner quadrant.
      if (isValid(nx, ny)) g.cursor = { x: nx, y: ny };
    }

    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;
      if (g.anim) {
        g.anim.t += STEP_MS;
        if (g.anim.t >= ANIM_MS) finishAnim(g);
      } else if (g.pulse) {
        g.pulse.t += STEP_MS;
        if (g.pulse.t > PULSE_MS) g.pulse = null;
      }
    }

    // ------------------------------------------------------------------
    // Pointer input.
    // ------------------------------------------------------------------
    function handlePointer(g, px, py) {
      if (g.state === 'menu' || g.state === 'win' || g.state === 'lose') {
        startGame(g);
        return;
      }
      if (
        px >= UNDO_RECT.x &&
        px <= UNDO_RECT.x + UNDO_RECT.w &&
        py >= UNDO_RECT.y &&
        py <= UNDO_RECT.h
      ) {
        undo(g);
        return;
      }
      const cx = Math.floor((px - BOARD_X) / CELL);
      const cy = Math.floor((py - BOARD_Y) / CELL);
      if (isValid(cx, cy)) {
        g.cursor = { x: cx, y: cy };
        actOnCell(g, cx, cy);
      }
    }

    // ------------------------------------------------------------------
    // Rendering: dark slate backdrop, wooden cross board, recessed
    // holes, glossy pegs, amber selection rim, green target glow.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function cellCenter(x, y) {
      return {
        x: BOARD_X + x * CELL + CELL / 2,
        y: BOARD_Y + y * CELL + CELL / 2,
      };
    }

    function roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
        return;
      }
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawBoardPanel(ctx) {
      const bx = BOARD_X;
      const by = BOARD_Y;
      const grad = ctx.createLinearGradient(0, by, 0, by + BOARD);
      grad.addColorStop(0, '#8f5e2c');
      grad.addColorStop(0.5, '#7a4d20');
      grad.addColorStop(1, '#5c3913');
      // One union outline for the whole cross: no seams at the junction.
      ctx.beginPath();
      ctx.moveTo(bx + 2 * CELL, by);
      ctx.lineTo(bx + 5 * CELL, by);
      ctx.lineTo(bx + 5 * CELL, by + 2 * CELL);
      ctx.lineTo(bx + 7 * CELL, by + 2 * CELL);
      ctx.lineTo(bx + 7 * CELL, by + 5 * CELL);
      ctx.lineTo(bx + 5 * CELL, by + 5 * CELL);
      ctx.lineTo(bx + 5 * CELL, by + 7 * CELL);
      ctx.lineTo(bx + 2 * CELL, by + 7 * CELL);
      ctx.lineTo(bx + 2 * CELL, by + 5 * CELL);
      ctx.lineTo(bx, by + 5 * CELL);
      ctx.lineTo(bx, by + 2 * CELL);
      ctx.lineTo(bx + 2 * CELL, by + 2 * CELL);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(30, 16, 4, 0.8)';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    function drawHole(ctx, cx, cy) {
      const hg = ctx.createRadialGradient(cx, cy - 2, 1, cx, cy, HOLE_R + 2);
      hg.addColorStop(0, '#080502');
      hg.addColorStop(0.75, '#150d04');
      hg.addColorStop(1, '#2a1a08');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(cx, cy, HOLE_R + 2, 0, Math.PI * 2);
      ctx.fill();
      // Bottom rim catch-light for the recessed look.
      ctx.strokeStyle = 'rgba(255, 220, 160, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, HOLE_R + 2, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    function drawPeg(ctx, cx, cy, r, alpha) {
      ctx.save();
      if (alpha !== undefined && alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
      // Contact shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.55, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy ivory/wood sphere.
      const pg = ctx.createRadialGradient(
        cx - r * 0.35,
        cy - r * 0.45,
        r * 0.1,
        cx,
        cy,
        r * 1.05,
      );
      pg.addColorStop(0, '#fff8e6');
      pg.addColorStop(0.45, '#eed9a8');
      pg.addColorStop(0.8, '#cfa055');
      pg.addColorStop(1, '#8f6224');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      // Specular highlight.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.ellipse(
        cx - r * 0.35,
        cy - r * 0.45,
        r * 0.22,
        r * 0.14,
        -0.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1c';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(232, 201, 138, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#eed9a8';
      ctx.fillText(tk('pegs') + ' ' + countPegs(g.board), 16, cy);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('moves') + ' ' + g.moves, 170, cy);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('best') + ' ' + (g.best || '–'), 320, cy);
      ctx.textAlign = 'right';
      const canUndo =
        g.state === 'playing' && g.history.length > 0 && !g.anim;
      ctx.fillStyle = canUndo ? '#8bff5e' : 'rgba(139, 255, 94, 0.35)';
      ctx.fillText(tk('undo'), W - 16, cy);
    }

    function drawOverlay(ctx) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.8)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
    }

    function drawMenu(ctx, g) {
      drawOverlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#eed9a8';
      ctx.font = 'bold 32px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, HUD_H + 180);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        HUD_H + 230,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 290,
        );
      }
    }

    function drawWin(ctx, g) {
      drawOverlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('youWin'), W / 2, HUD_H + 170);
      if (g.wonCenter) {
        // Bonus flourish for finishing on the center hole.
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 18px "Courier New", Courier, monospace';
        ctx.fillText(tk('center') + ' ✦', W / 2, HUD_H + 210);
      }
      ctx.fillStyle = '#eed9a8';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(
        tk('moves') + ' ' + g.moves + '   ' + tk('best') + ' ' + g.best,
        W / 2,
        HUD_H + 245,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8fb0d8';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 290,
        );
      }
    }

    function drawLose(ctx, g) {
      drawOverlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 170);
      ctx.fillStyle = '#eed9a8';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(tk('pegs') + ' ' + countPegs(g.board), W / 2, HUD_H + 210);
      if (blinkOn(g)) {
        ctx.fillStyle = '#8fb0d8';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 260,
        );
      }
    }

    function draw(ctx, g) {
      // Dark slate backdrop with a soft center glow.
      ctx.fillStyle = '#0d1424';
      ctx.fillRect(0, 0, W, H);
      const bg = ctx.createRadialGradient(W / 2, H / 2 + 40, 80, W / 2, H / 2 + 40, 520);
      bg.addColorStop(0, '#131c33');
      bg.addColorStop(1, '#0a0f1d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      drawBoardPanel(ctx);

      const playing = g.state === 'playing';
      const anim = g.anim;

      // Legal landing holes glow green under the pegs.
      if (playing && g.selected && !anim) {
        const targets = legalJumpsFrom(g.board, g.selected.x, g.selected.y);
        for (const t of targets) {
          const c = cellCenter(t.x, t.y);
          ctx.save();
          ctx.shadowColor = '#3ddc68';
          ctx.shadowBlur = 16;
          ctx.fillStyle = 'rgba(61, 220, 104, 0.28)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, HOLE_R + 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Recessed holes.
      for (const c of CELLS) {
        const p = cellCenter(c.x, c.y);
        drawHole(ctx, p.x, p.y);
      }

      // Pegs; the landing peg of an in-flight jump is skipped (it is
      // drawn on its arc below).
      for (const c of CELLS) {
        if (g.board[idx(c.x, c.y)] !== 1) continue;
        if (anim && anim.to.x === c.x && anim.to.y === c.y) continue;
        const p = cellCenter(c.x, c.y);
        drawPeg(ctx, p.x, p.y, PEG_R);
        if (playing && !anim && g.selected && g.selected.x === c.x && g.selected.y === c.y) {
          // Amber rim on the selected peg.
          ctx.strokeStyle = '#ffb84d';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, PEG_R + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Jump animation: the captured peg fades and shrinks out while
      // the jumped peg arcs over it.
      if (anim) {
        const pr = Math.min(1, anim.t / ANIM_MS);
        const oc = cellCenter(anim.over.x, anim.over.y);
        drawPeg(ctx, oc.x, oc.y, PEG_R * (1 - 0.55 * pr), 1 - pr);
        const fc = cellCenter(anim.from.x, anim.from.y);
        const tc = cellCenter(anim.to.x, anim.to.y);
        const ax = fc.x + (tc.x - fc.x) * pr;
        const ay = fc.y + (tc.y - fc.y) * pr - Math.sin(pr * Math.PI) * 46;
        drawPeg(ctx, ax, ay, PEG_R * (1 + 0.15 * Math.sin(pr * Math.PI)));
      }

      // Landing pulse.
      if (g.pulse) {
        const pr = Math.min(1, g.pulse.t / PULSE_MS);
        const c = cellCenter(g.pulse.x, g.pulse.y);
        ctx.strokeStyle =
          'rgba(61, 220, 104, ' + (0.7 * (1 - pr)).toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(c.x, c.y, PEG_R + 4 + pr * 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Keyboard cursor outline.
      if (playing) {
        const x = BOARD_X + g.cursor.x * CELL;
        const y = BOARD_Y + g.cursor.y * CELL;
        ctx.strokeStyle = 'rgba(126, 200, 255, 0.9)';
        ctx.lineWidth = 2;
        roundRectPath(ctx, x + 4, y + 4, CELL - 8, CELL - 8, 8);
        ctx.stroke();
      }

      drawHUD(ctx, g);

      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win') drawWin(ctx, g);
      else if (g.state === 'lose') drawLose(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a cross-shaped board of
    // holes and a few pegs (inline SVG, no external assets).
    // ------------------------------------------------------------------
    function PegSolitaireIcon(props) {
      const size = props && props.size ? props.size : 24;
      const hole = (cx, cy) =>
        h('circle', { cx: cx, cy: cy, r: 2.6, fill: '#140d04' });
      const peg = (cx, cy) =>
        h('g', { key: cx + '-' + cy }, [
          h('circle', { cx: cx, cy: cy, r: 3.6, fill: '#f3e3c0' }),
          h('circle', {
            cx: cx - 1.2,
            cy: cy - 1.2,
            r: 1.1,
            fill: 'rgba(255, 255, 255, 0.85)',
          }),
        ]);
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(238, 217, 168, 0.45)',
          strokeWidth: 2,
        }),
        // Wooden cross board.
        h('rect', { x: 26, y: 10, width: 12, height: 44, rx: 3, fill: '#7a4d20' }),
        h('rect', { x: 10, y: 26, width: 44, height: 12, rx: 3, fill: '#7a4d20' }),
        // Holes around the classic empty center.
        hole(32, 32),
        hole(32, 24),
        hole(24, 32),
        hole(40, 32),
        hole(32, 40),
        // Pegs at the four arm tips.
        peg(32, 15),
        peg(15, 32),
        peg(49, 32),
        peg(32, 49),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function PegSolitaireGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants only (the
      // tap/UNDO-button input model is unchanged).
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
          applySize();
        }

        // Pointer input: click a peg to select it, click a glowing
        // landing hole to jump, click the selected peg again to end
        // the turn; the HUD undo region undoes one step.
        const onPointerDown = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const px = (e.clientX - rect.left) * (W / rect.width);
          const py = (e.clientY - rect.top) * (H / rect.height);
          handlePointer(g, px, py);
        };

        // Keyboard input: arrows move the cursor, Enter/Space selects,
        // continues chains, jumps and starts/restarts; Escape ends a
        // turn; R/N restart; U undoes. All game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const DIR_CODES = {
          ArrowUp: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 },
          ArrowLeft: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 },
        };
        const GAME_KEYS = new Set([
          ...Object.keys(DIR_CODES),
          'Enter',
          'Space',
          'KeyR',
          'KeyU',
          'KeyN',
          'Escape',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          const dir = DIR_CODES[e.code];
          if (dir) {
            moveCursor(g, dir.x, dir.y);
            return;
          }
          switch (e.code) {
            case 'KeyR':
            case 'KeyN':
              startGame(g);
              break;
            case 'KeyU':
              undo(g);
              break;
            case 'Escape':
              if (g.state === 'playing') endTurn(g);
              break;
            case 'Enter':
            case 'Space':
              if (g.state === 'menu' || g.state === 'win' || g.state === 'lose') {
                startGame(g);
              } else if (g.state === 'playing') {
                actOnCell(g, g.cursor.x, g.cursor.y);
              }
              break;
          }
        };

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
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
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 656;
          vh = 696;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
            background: 'var(--dsw-alias-bg-base)',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 16px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flexShrink: 0,
            },
          },
          h(
            'div',
            { style: { fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap' } },
            t('panel.label'),
          ),
          h(
            'div',
            {
              style: {
                marginLeft: 'auto',
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                textAlign: 'right',
              },
            },
            t('controls'),
          ),
        ),
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: 1,
              minHeight: 0,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              padding: 8,
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              display: 'block',
              background: '#0d1424',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'pointer',
            },
          }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry: locale dictionaries, sidebar entry, main panel.
    // ------------------------------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'peg-solitaire: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 58,
              locale: NS,
              label: () => t('panel.label'),
            },
            PegSolitaireIcon,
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
            PegSolitaireGame,
          ),
        );
      },
    };
  },
});