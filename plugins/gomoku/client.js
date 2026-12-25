// Gomoku — a client panel plugin: the five-in-a-row classic presented as a
// native Harness Web UI panel. Everything (game loop, AI, rendering, input)
// runs in the browser on a single canvas; the host side of this bundle is a
// stub. Left-nav entry (sidebar.panellist, order 73) plus a main-area panel
// page. Player is BLACK and moves first; the AI is WHITE.
window.__ModuleLoader__.load({
  id: '@local/gomoku',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'gomoku.panel';
    const PANEL_ID = 'gomoku';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Gomoku',
        title: 'Gomoku',
        controls:
          'Move: arrows / mouse · Place: Space / Enter / click · Restart: R',
        controlsTouch: 'Place: tap the board · Start: tap',
        yourTurn: 'YOUR TURN',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        draw: 'DRAW',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '五子棋',
        title: '五子棋',
        controls: '移动：方向键 / 鼠标 · 落子：空格 / 回车 / 点击 · 重开：R',
        controlsTouch: '落子：点按棋盘 · 开始：点击',
        yourTurn: '轮到你了',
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
    // Touch support: board placement already took pointer taps and is
    // turn-gated (first tap places, later taps in the same tick hit
    // the AI-turn guard — natively multi-touch safe). The wave adds
    // tap-to-start on menu / tap-to-restart on game-over (all pointer
    // types — wave convention; keyboard-only before) plus wording
    // variants. Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation changes.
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

    // ------------------------------------------------------------------
    // Game constants
    // ------------------------------------------------------------------
    const N = 15; // board size (15x15)
    const CELL = 40; // logical pixels per cell
    const HUD_H = 40; // top HUD strip height
    const W = 640; // logical canvas width
    const H = 700; // logical canvas height
    const SPAN = (N - 1) * CELL; // grid span: 560
    const BX = (W - SPAN) / 2; // grid origin x: 40
    const BY = HUD_H + (H - HUD_H - SPAN) / 2; // grid origin y: 90
    const STONE_R = CELL * 0.44;
    const BLACK = 1; // player
    const WHITE = 2; // AI
    const STEP = 1000 / 60; // fixed 60Hz update step (ms)
    const AI_THINK_TICKS = 21; // ~350ms think delay
    const DIRS = [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ];
    const STAR_POINTS = [
      [3, 3],
      [11, 3],
      [3, 11],
      [11, 11],
      [7, 7],
    ];
    const FONT = 'system-ui, sans-serif';

    // ------------------------------------------------------------------
    // Game logic
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // menu | playing | over
        frame: 0,
        board: Array.from({ length: N }, () => new Array(N).fill(0)),
        turn: BLACK,
        thinking: false,
        thinkTimer: 0,
        cursor: { x: 7, y: 7 },
        lastMove: null,
        winLine: null,
        winner: 0,
        pressed: { enter: false, restart: false },
      };
    }

    function startGame(g) {
      g.board = Array.from({ length: N }, () => new Array(N).fill(0));
      g.state = 'playing';
      g.turn = BLACK;
      g.thinking = false;
      g.thinkTimer = 0;
      g.cursor = { x: 7, y: 7 };
      g.lastMove = null;
      g.winLine = null;
      g.winner = 0;
    }

    function inBoard(x, y) {
      return x >= 0 && y >= 0 && x < N && y < N;
    }

    function isFull(board) {
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) if (board[y][x] === 0) return false;
      return true;
    }

    // Check for five-or-more in a row through (x, y). Returns the winning
    // cells when the move wins, otherwise null.
    function findWin(board, x, y, color) {
      for (const [dx, dy] of DIRS) {
        const cells = [{ x, y }];
        for (let s = 1; s <= 4; s++) {
          const nx = x + dx * s;
          const ny = y + dy * s;
          if (!inBoard(nx, ny) || board[ny][nx] !== color) break;
          cells.push({ x: nx, y: ny });
        }
        for (let s = 1; s <= 4; s++) {
          const nx = x - dx * s;
          const ny = y - dy * s;
          if (!inBoard(nx, ny) || board[ny][nx] !== color) break;
          cells.unshift({ x: nx, y: ny });
        }
        if (cells.length >= 5) return cells;
      }
      return null;
    }

    // Heuristic score for placing `color` at (x, y): sum of the pattern
    // values of the four lines through that point.
    function evalPoint(board, x, y, color) {
      let total = 0;
      for (const [dx, dy] of DIRS) {
        let count = 1;
        let open = 0;
        let i = 1;
        while (
          inBoard(x + dx * i, y + dy * i) &&
          board[y + dy * i][x + dx * i] === color
        ) {
          count++;
          i++;
        }
        if (inBoard(x + dx * i, y + dy * i) && board[y + dy * i][x + dx * i] === 0)
          open++;
        i = 1;
        while (
          inBoard(x - dx * i, y - dy * i) &&
          board[y - dy * i][x - dx * i] === color
        ) {
          count++;
          i++;
        }
        if (inBoard(x - dx * i, y - dy * i) && board[y - dy * i][x - dx * i] === 0)
          open++;
        if (count >= 5) total += 1e7;
        else if (count === 4)
          total += open === 2 ? 1e6 : open === 1 ? 1e5 : 0;
        else if (count === 3)
          total += open === 2 ? 1e4 : open === 1 ? 1e3 : 0;
        else if (count === 2)
          total += open === 2 ? 100 : open === 1 ? 10 : 0;
      }
      return total;
    }

    // AI move: heuristic scan of empty cells near existing stones.
    function aiMove(g) {
      const board = g.board;
      const myWins = [];
      const oppWins = [];
      const candidates = [];
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (board[y][x] !== 0) continue;
          let near = false;
          for (let dy = -2; dy <= 2 && !near; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              if (inBoard(nx, ny) && board[ny][nx] !== 0) {
                near = true;
                break;
              }
            }
          }
          if (!near) continue;
          const atk = evalPoint(board, x, y, WHITE);
          const blk = evalPoint(board, x, y, BLACK);
          if (atk >= 1e7) {
            myWins.push({ x, y });
            continue;
          }
          if (blk >= 1e7) {
            oppWins.push({ x, y });
            continue;
          }
          const bias =
            (7 - Math.max(Math.abs(x - 7), Math.abs(y - 7))) * 0.01;
          candidates.push({
            x,
            y,
            score: atk * 1.0 + blk * 0.9 + bias + Math.random() * 0.005,
          });
        }
      }
      // Take an immediate win; otherwise block the player's immediate five.
      if (myWins.length) return myWins[0];
      if (oppWins.length) return oppWins[0];
      if (!candidates.length) return { x: 7, y: 7 };
      let best = candidates[0];
      for (const c of candidates) if (c.score > best.score) best = c;
      return best;
    }

    function placeStone(g, x, y, color) {
      g.board[y][x] = color;
      g.lastMove = { x, y };
      const line = findWin(g.board, x, y, color);
      if (line) {
        g.state = 'over';
        g.winner = color;
        g.winLine = line;
        return;
      }
      if (isFull(g.board)) {
        g.state = 'over';
        g.winner = 0;
        g.winLine = null;
        return;
      }
      g.turn = color === BLACK ? WHITE : BLACK;
      if (g.turn === WHITE) {
        g.thinking = true;
        g.thinkTimer = AI_THINK_TICKS;
      }
    }

    function playerMove(g, x, y) {
      if (g.state !== 'playing' || g.turn !== BLACK || g.thinking) return;
      if (!inBoard(x, y) || g.board[y][x] !== 0) return;
      placeStone(g, x, y, BLACK);
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        if (g.pressed.restart) {
          startGame(g);
          g.pressed.enter = false;
          g.pressed.restart = false;
          return;
        }
        if (g.thinking) {
          g.thinkTimer--;
          if (g.thinkTimer <= 0) {
            g.thinking = false;
            const mv = aiMove(g);
            if (mv) placeStone(g, mv.x, mv.y, WHITE);
          }
        }
      } else {
        if (g.pressed.enter || g.pressed.restart) startGame(g);
      }
      g.pressed.enter = false;
      g.pressed.restart = false;
    }

    // ------------------------------------------------------------------
    // Canvas helpers
    // ------------------------------------------------------------------
    function cellCenter(x, y) {
      return { cx: BX + x * CELL, cy: BY + y * CELL };
    }

    function rr(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawStone(ctx, cx, cy, r, color, alpha) {
      ctx.save();
      if (alpha !== undefined) ctx.globalAlpha = alpha;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      const grad = ctx.createRadialGradient(
        cx - r * 0.35,
        cy - r * 0.35,
        r * 0.15,
        cx,
        cy,
        r,
      );
      if (color === BLACK) {
        grad.addColorStop(0, '#62626c');
        grad.addColorStop(1, '#15151b');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#c6c6cf');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBoard(ctx, g) {
      // Whole canvas backdrop.
      ctx.fillStyle = '#0a0c12';
      ctx.fillRect(0, 0, W, H);

      // Board slab: dark slate-amber, warm wood-tone variant.
      const pad = CELL / 2;
      const grad = ctx.createLinearGradient(0, BY - pad, 0, BY + SPAN + pad);
      grad.addColorStop(0, '#3a2d1c');
      grad.addColorStop(1, '#2b2013');
      ctx.fillStyle = grad;
      rr(ctx, BX - pad, BY - pad, SPAN + CELL, SPAN + CELL, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 170, 110, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Grid lines.
      ctx.strokeStyle = 'rgba(224, 184, 120, 0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i < N; i++) {
        const p = BX + i * CELL;
        ctx.beginPath();
        ctx.moveTo(p, BY);
        ctx.lineTo(p, BY + SPAN);
        ctx.stroke();
        const q = BY + i * CELL;
        ctx.beginPath();
        ctx.moveTo(BX, q);
        ctx.lineTo(BX + SPAN, q);
        ctx.stroke();
      }

      // Star points (hoshi): four corners plus center.
      ctx.fillStyle = 'rgba(224, 184, 120, 0.6)';
      for (const [sx, sy] of STAR_POINTS) {
        const { cx, cy } = cellCenter(sx, sy);
        ctx.beginPath();
        ctx.arc(cx, cy, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stones.
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const v = g.board[y][x];
          if (v === 0) continue;
          const { cx, cy } = cellCenter(x, y);
          drawStone(ctx, cx, cy, STONE_R, v);
        }
      }

      // Winning line: pulsing glow rings.
      if (g.state === 'over' && g.winLine) {
        const a = 0.5 + 0.4 * Math.sin(g.frame * 0.15);
        ctx.save();
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#ffd23e';
        ctx.shadowBlur = 12;
        ctx.globalAlpha = a;
        for (const c of g.winLine) {
          const { cx, cy } = cellCenter(c.x, c.y);
          ctx.beginPath();
          ctx.arc(cx, cy, STONE_R + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Hover crosshair + ghost stone (player turn, playing).
      if (g.state === 'playing' && g.turn === BLACK && !g.thinking) {
        const { cx, cy } = cellCenter(g.cursor.x, g.cursor.y);
        ctx.save();
        ctx.strokeStyle = 'rgba(126, 200, 255, 0.30)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(BX, cy);
        ctx.lineTo(BX + SPAN, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, BY);
        ctx.lineTo(cx, BY + SPAN);
        ctx.stroke();
        if (g.board[g.cursor.y][g.cursor.x] === 0) {
          drawStone(ctx, cx, cy, STONE_R, BLACK, 0.35);
        }
        ctx.restore();
      }

      // Last-move marker: small red dot; pulses while the AI is thinking.
      if (g.lastMove) {
        const { cx, cy } = cellCenter(g.lastMove.x, g.lastMove.y);
        const pulse = g.thinking ? 1 + 0.35 * Math.sin(g.frame * 0.3) : 1;
        const alpha = g.thinking ? 0.65 + 0.35 * Math.sin(g.frame * 0.3) : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0.2, alpha);
        ctx.fillStyle = '#ff5555';
        ctx.beginPath();
        ctx.arc(cx, cy, 3.5 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // HUD strip.
      ctx.fillStyle = '#0d1017';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(214, 170, 110, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#e8e2d4';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const label = tk('yourTurn');
      ctx.fillText(label, 14, HUD_H / 2 + 1);
      const tw = ctx.measureText(label).width;
      drawStone(ctx, 14 + tw + 18, HUD_H / 2, 7, g.turn);
    }

    function drawOverlay(ctx, g) {
      const blink = Math.floor(g.frame / 30) % 2 === 0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (g.state === 'menu') {
        ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
        ctx.fillRect(0, HUD_H, W, H - HUD_H);
        ctx.fillStyle = '#ffd23e';
        ctx.font = `bold 36px ${FONT}`;
        ctx.fillText(tk('title'), W / 2, 240);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = `12px ${FONT}`;
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 300);
        if (blink) {
          ctx.fillStyle = '#7ee08a';
          ctx.font = `bold 14px ${FONT}`;
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 380);
        }
      } else if (g.state === 'over') {
        ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
        ctx.fillRect(0, HUD_H, W, H - HUD_H);
        let text;
        let color;
        if (g.winner === BLACK) {
          text = tk('youWin');
          color = '#7ee08a';
        } else if (g.winner === WHITE) {
          text = tk('gameOver');
          color = '#ff5560';
        } else {
          text = tk('draw');
          color = '#9fb3d1';
        }
        ctx.fillStyle = color;
        ctx.font = `bold 32px ${FONT}`;
        ctx.fillText(text, W / 2, 300);
        if (blink) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = `bold 14px ${FONT}`;
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 380);
        }
      }
      ctx.restore();
    }

    function draw(ctx, g) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon
    // ------------------------------------------------------------------
    function GomokuIcon() {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: 20,
          height: 20,
          'aria-hidden': true,
          fill: 'none',
        },
        [
          h('rect', {
            key: 'tile',
            x: 4,
            y: 4,
            width: 56,
            height: 56,
            rx: 9,
            fill: '#0b1020',
            stroke: 'rgba(214, 170, 110, 0.45)',
            strokeWidth: 2,
          }),
          h('g', {
            key: 'grid',
            stroke: 'rgba(214, 170, 110, 0.35)',
            strokeWidth: 1,
          }, [
            h('line', { key: 'v1', x1: 18, y1: 18, x2: 18, y2: 46 }),
            h('line', { key: 'v2', x1: 26, y1: 18, x2: 26, y2: 46 }),
            h('line', { key: 'v3', x1: 34, y1: 18, x2: 34, y2: 46 }),
            h('line', { key: 'v4', x1: 42, y1: 18, x2: 42, y2: 46 }),
            h('line', { key: 'h1', x1: 18, y1: 18, x2: 46, y2: 18 }),
            h('line', { key: 'h2', x1: 18, y1: 26, x2: 46, y2: 26 }),
            h('line', { key: 'h3', x1: 18, y1: 34, x2: 46, y2: 34 }),
            h('line', { key: 'h4', x1: 18, y1: 42, x2: 46, y2: 42 }),
          ]),
          h('g', { key: 'diag', fill: 'rgba(255, 210, 62, 0.85)' }, [
            h('circle', { key: 'd1', cx: 18, cy: 18, r: 2.4 }),
            h('circle', { key: 'd2', cx: 26, cy: 26, r: 2.4 }),
            h('circle', { key: 'd3', cx: 34, cy: 34, r: 2.4 }),
            h('circle', { key: 'd4', cx: 42, cy: 42, r: 2.4 }),
          ]),
          h('circle', {
            key: 'black',
            cx: 26,
            cy: 42,
            r: 5.5,
            fill: '#1a1a22',
            stroke: 'rgba(255, 255, 255, 0.25)',
            strokeWidth: 1,
          }),
          h('circle', {
            key: 'white',
            cx: 42,
            cy: 22,
            r: 5.5,
            fill: '#f2f2f5',
          }),
        ],
      );
    }

    // ------------------------------------------------------------------
    // Main panel
    // ------------------------------------------------------------------
    function GomokuGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-to-start wording.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let scale = 1;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        function resize() {
          const rect = wrap.getBoundingClientRect();
          const aw = rect.width > 0 ? rect.width : W;
          const ah = rect.height > 0 ? rect.height : H;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(aw / W, ah / H);
          canvas.width = Math.round(W * scale * dpr);
          canvas.height = Math.round(H * scale * dpr);
          canvas.style.width = `${W * scale}px`;
          canvas.style.height = `${H * scale}px`;
        }

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();

        function toLogical(e) {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - rect.left) / rect.width) * W,
            y: ((e.clientY - rect.top) / rect.height) * H,
          };
        }

        function nearestCell(p) {
          const gx = Math.round((p.x - BX) / CELL);
          const gy = Math.round((p.y - BY) / CELL);
          if (!inBoard(gx, gy)) return null;
          // Ignore pointer positions far outside the board.
          if (p.x < BX - CELL || p.x > BX + SPAN + CELL) return null;
          if (p.y < BY - CELL || p.y > BY + SPAN + CELL) return null;
          return { x: gx, y: gy };
        }

        function onPointerMove(e) {
          const cell = nearestCell(toLogical(e));
          if (cell) g.cursor = cell;
        }

        function onPointerDown(e) {
          e.preventDefault();
          // Tap-to-start (menu) / tap-to-restart (game over) — all
          // pointer types, wave convention (keyboard-only before).
          // Reuses the keyboard confirm path (pressed.enter).
          if (g.state === 'menu' || g.state === 'over') {
            g.pressed.enter = true;
            return;
          }
          const cell = nearestCell(toLogical(e));
          if (cell) playerMove(g, cell.x, cell.y);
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

        function onKeyDown(e) {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'ArrowUp') {
            g.cursor = { x: g.cursor.x, y: Math.max(0, g.cursor.y - 1) };
          } else if (e.code === 'ArrowDown') {
            g.cursor = { x: g.cursor.x, y: Math.min(N - 1, g.cursor.y + 1) };
          } else if (e.code === 'ArrowLeft') {
            g.cursor = { x: Math.max(0, g.cursor.x - 1), y: g.cursor.y };
          } else if (e.code === 'ArrowRight') {
            g.cursor = { x: Math.min(N - 1, g.cursor.x + 1), y: g.cursor.y };
          } else if (e.code === 'Space' || e.code === 'Enter') {
            if (g.state === 'playing') playerMove(g, g.cursor.x, g.cursor.y);
            else g.pressed.enter = true;
          } else if (e.code === 'KeyR') {
            g.pressed.restart = true;
          }
        }

        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);

        function frame(now) {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps >= 5) acc = 0;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        }
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
        };
      }, []);

      const { t } = props;

      return h('div', {
        style: {
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          background: 'var(--dsw-alias-bg-layer-1)',
          borderRadius: 8,
          overflow: 'hidden',
        },
      }, [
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
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
            },
          },
          [
            h(
              'span',
              {
                key: 'label',
                style: {
                  fontSize: 15,
                  fontWeight: 700,
                  color: 'var(--dsw-alias-fg-primary)',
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
            ref: wrapRef,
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
              display: 'block',
              background: '#0a0c12',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'crosshair',
            },
          }),
        ),
      ]);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'gomoku: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 73,
              locale: NS,
              label: () => t('panel.label'),
            },
            GomokuIcon,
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
            GomokuGame,
          ),
        );
      },
    };
  },
});