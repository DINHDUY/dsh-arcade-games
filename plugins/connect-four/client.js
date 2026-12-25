// Connect Four — a client panel plugin: the classic vertical drop disc
// game (player vs a simple heuristic AI) rendered on canvas inside a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 69) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/connect-four',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'connect-four.panel';
    const PANEL_ID = 'connect-four';

    // Locale dictionaries (en + zh) with identical key sets. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Connect Four',
        title: 'Connect Four',
        controls: 'Drop: click a column · Move: Left/Right · Drop: Space / Down · Start: Enter',
        controlsTouch: 'Drop: tap a column · Start: tap',
        turn: 'Turn',
        wins: 'Wins',
        youWin: 'You win!',
        gameOver: 'Game over',
        draw: 'Draw',
        pressStart: 'Press Enter to start',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '四子棋',
        title: '四子棋',
        controls: '落子：点击列 · 移动：左右键 · 落子：空格 / 下键 · 开始：回车键',
        controlsTouch: '落子：点按列 · 开始：点击',
        turn: '回合',
        wins: '胜场',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        draw: '平局',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: column drops already respond to pointer taps
    // and are phase-gated (turn + fall animation), so simultaneous
    // multi-touch taps are natively safe — only the first registers.
    // The wave adds tap-to-start on the menu / game-over screens
    // (previously keyboard-only) and wording variants. Auto-detected
    // via ontouchstart / maxTouchPoints / (pointer: coarse),
    // re-checked on resize / orientation changes.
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

    // ---------------------------------------------------------------
    // Board geometry and tuning constants (logical canvas coordinates).
    // ---------------------------------------------------------------
    const COLS = 7;
    const ROWS = 6;
    const CELL = 84; // cell size in logical px
    const HUD_H = 80; // top HUD strip height
    const W = 640; // logical canvas width
    const H = 700; // logical canvas height
    const BOARD_W = COLS * CELL; // 588
    const BOARD_H = ROWS * CELL; // 504
    const BX = Math.round((W - BOARD_W) / 2); // board left edge
    const BY = HUD_H + Math.floor((H - HUD_H - BOARD_H) / 2); // board top edge
    const DISC_R = 32; // disc radius (fits inside a cell with margin)
    const GRAV = 2.7; // fall acceleration px/tick²; a full drop ≈ 350 ms
    const AI_DELAY = 27; // AI think time in ticks (~450 ms at 60 Hz)
    const EMPTY = 0;
    const PLAYER = 1;
    const AI = 2;

    const COL_PLAYER = '#ff4d5a'; // red discs (player)
    const COL_AI = '#ffb020'; // amber discs (AI)

    const DIRS = [
      [0, 1], // horizontal
      [1, 0], // vertical
      [1, 1], // diagonal ↘
      [1, -1], // diagonal ↙
    ];

    function emptyBoard() {
      const b = [];
      for (let r = 0; r < ROWS; r++) b.push(new Array(COLS).fill(EMPTY));
      return b;
    }

    function createGame() {
      return {
        state: 'menu', // menu | playing | over
        frame: 0,
        wins: 0, // in-memory tally, kept across restarts
        board: emptyBoard(),
        turn: PLAYER,
        cursor: 3, // keyboard column cursor
        hover: -1, // pointer-hovered column (-1 = none)
        fall: null, // { col, row, y, vy } while a disc is dropping
        aiTimer: 0,
        winner: 0, // 0 none, 1 player, 2 AI, 3 draw
        winCells: null, // winning line cells [[row, col], ...]
        pressed: { start: false },
      };
    }

    function startGame(g) {
      g.board = emptyBoard();
      g.turn = PLAYER;
      g.cursor = 3;
      g.hover = -1;
      g.fall = null;
      g.aiTimer = 0;
      g.winner = 0;
      g.winCells = null;
      g.state = 'playing';
    }

    function dropRow(board, col) {
      for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r][col] === EMPTY) return r;
      }
      return -1;
    }

    function boardFull(board) {
      for (let c = 0; c < COLS; c++) {
        if (board[0][c] === EMPTY) return false;
      }
      return true;
    }

    // Returns the winning line (array of [row, col] cells) through
    // (r, c) for `who`, or null when there is no four-in-a-row.
    function winLineAt(board, r, c, who) {
      for (let d = 0; d < DIRS.length; d++) {
        const dr = DIRS[d][0];
        const dc = DIRS[d][1];
        const cells = [[r, c]];
        for (let s = 1; s >= -1; s -= 2) {
          let rr = r + dr * s;
          let cc = c + dc * s;
          while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && board[rr][cc] === who) {
            cells.push([rr, cc]);
            rr += dr * s;
            cc += dc * s;
          }
        }
        if (cells.length >= 4) return cells;
      }
      return null;
    }

    // ---------------------------------------------------------------
    // AI: minimax-lite heuristic.
    //   1. take an immediate win,
    //   2. block the player's immediate win,
    //   3. otherwise score each column by the resulting threat values
    //      (own pairs 2, open threes 8, ...) plus a center preference,
    //      with a deterministic-random tie-break among the best columns.
    // ---------------------------------------------------------------
    function scoreWindow(a, p) {
      if (a > 0 && p > 0) return 0; // mixed window is dead
      if (a > 0) return [0, 0.5, 2, 8, 1000][a];
      if (p > 0) return [0, 0.4, 1.6, 6, 900][p];
      return 0;
    }

    function scoreBoard(board) {
      let s = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          for (let d = 0; d < DIRS.length; d++) {
            const dr = DIRS[d][0];
            const dc = DIRS[d][1];
            const er = r + dr * 3;
            const ec = c + dc * 3;
            if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
            let a = 0;
            let p = 0;
            for (let k = 0; k < 4; k++) {
              const v = board[r + dr * k][c + dc * k];
              if (v === AI) a++;
              else if (v === PLAYER) p++;
            }
            s += scoreWindow(a, p);
          }
        }
      }
      return s;
    }

    function aiPickCol(g) {
      const cols = [];
      for (let c = 0; c < COLS; c++) {
        if (dropRow(g.board, c) >= 0) cols.push(c);
      }
      if (!cols.length) return -1;
      const b = g.board;
      // 1) immediate win.
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        const r = dropRow(b, c);
        b[r][c] = AI;
        const w = winLineAt(b, r, c, AI);
        b[r][c] = EMPTY;
        if (w) return c;
      }
      // 2) block the player's immediate win.
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        const r = dropRow(b, c);
        b[r][c] = PLAYER;
        const w = winLineAt(b, r, c, PLAYER);
        b[r][c] = EMPTY;
        if (w) return c;
      }
      // 3) heuristic scoring + center preference, random tie-break.
      let best = -Infinity;
      const bestCols = [];
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        const r = dropRow(b, c);
        b[r][c] = AI;
        const s = scoreBoard(b) + (3 - Math.abs(c - 3)) * 0.5;
        b[r][c] = EMPTY;
        if (s > best + 1e-9) {
          best = s;
          bestCols.length = 0;
          bestCols.push(c);
        } else if (Math.abs(s - best) <= 1e-9) {
          bestCols.push(c);
        }
      }
      return bestCols[Math.floor(Math.random() * bestCols.length)];
    }

    // ---------------------------------------------------------------
    // Turn flow.
    // ---------------------------------------------------------------
    function startFall(g, col) {
      const row = dropRow(g.board, col);
      if (row < 0) return;
      g.fall = { col: col, row: row, y: BY - CELL / 2, vy: 0 };
    }

    function resolveLanding(g) {
      const f = g.fall;
      g.fall = null;
      const who = g.turn;
      g.board[f.row][f.col] = who;
      g.cursor = f.col;
      const line = winLineAt(g.board, f.row, f.col, who);
      if (line) {
        g.winner = who;
        g.winCells = line;
        if (who === PLAYER) g.wins++;
        g.state = 'over';
        return;
      }
      if (boardFull(g.board)) {
        g.winner = 3;
        g.state = 'over';
        return;
      }
      g.turn = who === PLAYER ? AI : PLAYER;
      if (g.turn === AI) g.aiTimer = AI_DELAY;
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        if (g.fall) {
          // gravity-accelerated fall (~350 ms for a full-height drop)
          g.fall.vy += GRAV;
          g.fall.y += g.fall.vy;
          const target = BY + g.fall.row * CELL + CELL / 2;
          if (g.fall.y >= target) {
            g.fall.y = target;
            resolveLanding(g);
          }
        } else if (g.turn === AI) {
          g.aiTimer--;
          if (g.aiTimer <= 0) {
            const c = aiPickCol(g);
            if (c >= 0) startFall(g, c);
          }
        }
      } else if (g.pressed.start) {
        startGame(g);
      }
      g.pressed.start = false;
    }

    // ---------------------------------------------------------------
    // Rendering (pure Canvas 2D, logical coordinates W × H).
    // ---------------------------------------------------------------
    function cellX(col) {
      return BX + col * CELL;
    }
    function cellCX(col) {
      return BX + col * CELL + CELL / 2;
    }
    function cellCY(row) {
      return BY + row * CELL + CELL / 2;
    }

    function roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawDisc(ctx, x, y, who, r) {
      ctx.fillStyle = who === PLAYER ? COL_PLAYER : COL_AI;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.stroke();
      // soft highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBoard(ctx, g) {
      const pad = 14;
      // classic blue board frame with a subtle vertical gradient
      const grad = ctx.createLinearGradient(0, BY - pad, 0, BY + BOARD_H + pad);
      grad.addColorStop(0, '#2b5fd9');
      grad.addColorStop(1, '#173a94');
      ctx.fillStyle = grad;
      roundRectPath(ctx, BX - pad, BY - pad, BOARD_W + pad * 2, BOARD_H + pad * 2, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 180, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // circular holes (empty ones darker)
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = cellCX(c);
          const y = cellCY(r);
          ctx.fillStyle = '#0a1226';
          ctx.beginPath();
          ctx.arc(x, y, DISC_R, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // placed discs
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = g.board[r][c];
          if (v !== EMPTY) drawDisc(ctx, cellCX(c), cellCY(r), v, DISC_R - 2);
        }
      }
    }

    function drawCursor(ctx, g) {
      if (g.state !== 'playing' || g.turn !== PLAYER || g.fall) return;
      const col = g.hover >= 0 ? g.hover : g.cursor;
      if (col < 0 || col >= COLS) return;
      const x = cellX(col);
      // amber column tint + outline
      ctx.fillStyle = 'rgba(255, 176, 32, 0.10)';
      ctx.fillRect(x, BY - 6, CELL, BOARD_H + 6);
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.85)';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, x + 3, BY - 6, CELL - 6, BOARD_H + 2, 10);
      ctx.stroke();
      // amber pointer triangle above the board
      const cx = x + CELL / 2;
      ctx.fillStyle = COL_AI;
      ctx.beginPath();
      ctx.moveTo(cx - 9, BY - 28);
      ctx.lineTo(cx + 9, BY - 28);
      ctx.lineTo(cx, BY - 14);
      ctx.closePath();
      ctx.fill();
    }

    function drawWinGlow(ctx, g) {
      if (!g.winCells) return;
      const pulse = 0.5 + 0.5 * Math.sin(g.frame * 0.15);
      const col = g.winner === PLAYER ? COL_PLAYER : COL_AI;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.35 + 0.5 * pulse;
      ctx.lineWidth = 4;
      for (let i = 0; i < g.winCells.length; i++) {
        const r = g.winCells[i][0];
        const c = g.winCells[i][1];
        ctx.beginPath();
        ctx.arc(cellCX(c), cellCY(r), DISC_R + 3 + 3 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 160, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2;
      ctx.textBaseline = 'middle';
      ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
      // whose turn: localized label + a red/amber disc glyph
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cdd9f2';
      const turnText = tk('turn');
      ctx.fillText(turnText, 18, cy);
      if (g.state === 'playing') {
        const tw = ctx.measureText(turnText).width;
        drawDisc(ctx, 18 + tw + 20, cy, g.turn, 10);
      }
      // wins tally
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8fb3ff';
      ctx.fillText(tk('wins') + ' ' + g.wins, W - 18, cy);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(tk('title'), W / 2, HUD_H + 150);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, HUD_H + 200);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#7ec8ff';
        ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, HUD_H + 260);
      }
    }

    function drawOver(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const midY = HUD_H + 160;
      if (g.winner === PLAYER) {
        ctx.fillStyle = COL_PLAYER;
        ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(tk('youWin'), W / 2, midY);
      } else if (g.winner === AI) {
        // AI wins: localized "game over" text + an amber disc glyph
        ctx.fillStyle = '#cdd9f2';
        ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
        const txt = tk('gameOver');
        const tw = ctx.measureText(txt).width;
        ctx.fillText(txt, W / 2 + 14, midY);
        drawDisc(ctx, W / 2 + 14 - tw / 2 - 18, midY, AI, 11);
      } else {
        ctx.fillStyle = '#8fb3ff';
        ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(tk('draw'), W / 2, midY);
      }
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(tk('wins') + ' ' + g.wins, W / 2, midY + 48);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#7ec8ff';
        ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, midY + 104);
      }
    }

    function draw(ctx, g) {
      // dark slate background
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawCursor(ctx, g);
      // falling disc (drawn before the HUD so it slides in from above)
      if (g.fall) {
        drawDisc(ctx, cellCX(g.fall.col), g.fall.y, g.turn, DISC_R - 2);
      }
      drawWinGlow(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'over') drawOver(ctx, g);
    }

    // ---------------------------------------------------------------
    // Panel icon: inline SVG (no external asset references).
    // ---------------------------------------------------------------
    function ConnectFourIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: '1em',
          height: '1em',
          'aria-hidden': true,
          style: { display: 'block' },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(120, 160, 255, 0.45)',
          'stroke-width': 2,
        }),
        // 7×6 grid of holes
        h(
          'g',
          { fill: '#04070f' },
          [0, 1, 2, 3, 4, 5].map((row) =>
            [0, 1, 2, 3, 4, 5, 6].map((col) =>
              h('circle', {
                key: row + '-' + col,
                cx: 10.5 + col * 7,
                cy: 12 + row * 7,
                r: 2.5,
              }),
            ),
          ),
        ),
        // scattered discs
        h('circle', { cx: 38.5, cy: 12, r: 2.5, fill: COL_PLAYER }),
        h('circle', { cx: 17.5, cy: 19, r: 2.5, fill: COL_AI }),
        h('circle', { cx: 45.5, cy: 26, r: 2.5, fill: COL_PLAYER }),
        h('circle', { cx: 24.5, cy: 40, r: 2.5, fill: COL_AI }),
        // vertical connect (column 3, rows 2–5) highlighted
        h(
          'g',
          { fill: COL_PLAYER },
          [2, 3, 4, 5].map((row) =>
            h('circle', { key: 'd' + row, cx: 31.5, cy: 12 + row * 7, r: 2.5 }),
          ),
        ),
        h(
          'g',
          { fill: 'none', stroke: 'rgba(147, 197, 253, 0.85)', 'stroke-width': 1 },
          [2, 3, 4, 5].map((row) =>
            h('circle', { key: 'h' + row, cx: 31.5, cy: 12 + row * 7, r: 3.4 }),
          ),
        ),
      );
    }

    // ---------------------------------------------------------------
    // Main panel component.
    // ---------------------------------------------------------------
    function ConnectFourGame(props) {
      const canvasRef = useRef(null);
      const t = (props && props.t) || ((key) => key);
      // Touch device auto-detection: wording variants + tap-to-start.
      const dev = useDeviceInfo(canvasRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        const wrapper = canvas.parentElement;
        const g = createGame();
        let scale = 1;
        let dpr = 1;
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60; // fixed 60 Hz simulation step

        const resize = () => {
          const rect = wrapper.getBoundingClientRect();
          // Fallback viewport when the wrapper has no layout yet.
          const vw = rect.width > 0 ? rect.width - 16 : W;
          const vh = rect.height > 0 ? rect.height - 16 : H;
          scale = Math.max(0.1, Math.min(vw / W, vh / H));
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(W * scale * dpr);
          canvas.height = Math.round(H * scale * dpr);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrapper);

        // Map a pointer event to a board column (-1 when outside).
        const eventToCol = (e) => {
          const rect = canvas.getBoundingClientRect();
          if (!rect.width) return -1;
          const lx = ((e.clientX - rect.left) / rect.width) * W;
          if (lx < BX - 14 || lx > BX + BOARD_W + 14) return -1;
          const c = Math.floor((lx - BX) / CELL);
          return Math.max(0, Math.min(COLS - 1, c));
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          // Tap-to-start on menu / game-over screens (all pointer
          // types — wave convention; previously keyboard-only).
          if (g.state === 'menu' || g.state === 'over') {
            g.pressed.start = true;
            return;
          }
          if (g.state !== 'playing' || g.turn !== PLAYER || g.fall) return;
          const c = eventToCol(e);
          if (c >= 0 && dropRow(g.board, c) >= 0) {
            g.cursor = c;
            startFall(g, c);
          }
        };
        const onPointerMove = (e) => {
          g.hover = eventToCol(e);
        };
        const onPointerLeave = () => {
          g.hover = -1;
        };

        const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Space', 'Enter']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (g.state === 'menu' || g.state === 'over') {
            if (!e.repeat) g.pressed.start = true;
            return;
          }
          if (g.state !== 'playing' || g.turn !== PLAYER || g.fall) return;
          if (e.code === 'ArrowLeft') {
            g.cursor = Math.max(0, g.cursor - 1);
            g.hover = -1;
          } else if (e.code === 'ArrowRight') {
            g.cursor = Math.min(COLS - 1, g.cursor + 1);
            g.hover = -1;
          } else if ((e.code === 'Space' || e.code === 'ArrowDown') && !e.repeat) {
            startFall(g, g.cursor);
          }
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

        const frame = (now) => {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0; // drop the backlog after a long stall
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            background: 'var(--dsw-alias-bg-layer-1, #0f172a)',
            color: 'var(--dsw-alias-label-primary, #e6edf7)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(120, 160, 255, 0.25))',
            },
          },
          h('span', { style: { fontWeight: 700, fontSize: 15 } }, t('panel.label')),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary, #8fb3ff)',
                textAlign: 'right',
              },
            },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        h(
          'div',
          {
            style: {
              flex: 1,
              minHeight: 0,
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
            style: { touchAction: 'none', cursor: 'pointer', background: '#0f172a' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'connect-four: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 69,
              locale: NS,
              label: () => t('panel.label'),
            },
            ConnectFourIcon,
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
            ConnectFourGame,
          ),
        );
      },
    };
  },
});