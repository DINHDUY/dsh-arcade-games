// Sudoku — a client panel plugin: the classic 9×9 number-placement puzzle
// rendered as a native Harness Web UI panel. Everything (generation, game
// loop, rendering, input) runs in the browser; the host side of this bundle
// is a stub. Left-nav entry (sidebar.panellist, order 53) plus a main-area
// panel page.
window.__ModuleLoader__.load({
  id: '@local/sudoku',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'sudoku.panel';
    const PANEL_ID = 'sudoku';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Sudoku',
        title: 'Sudoku',
        controls:
          'Click a cell or use arrows · Type 1–9 to fill · Backspace clears · N: new game',
        controlsTouch: 'Tap a cell or use arrows · Tap 1–9 to fill · 0 clears · NEW GAME restarts',
        time: 'TIME',
        mistakes: 'MISTAKES',
        difficulty: 'DIFFICULTY',
        newGame: 'NEW GAME',
        easy: 'Easy',
        medium: 'Medium',
        hard: 'Hard',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '数独',
        title: '数独',
        controls:
          '点击单元格或用方向键 · 按 1–9 填数 · 退格键清除 · N：新游戏',
        controlsTouch: '点击单元格或用方向键 · 点击 1–9 填数 · 0 清除 · NEW GAME 重新开始',
        time: '时间',
        mistakes: '错误',
        difficulty: '难度',
        newGame: '新游戏',
        easy: '简单',
        medium: '中等',
        hard: '困难',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: the input model is already complete (tap to
    // pick difficulty / select cells / use the on-screen digit
    // pad; win/gameover tap-to-continue; touchAction none
    // pre-existing). The wave only adds touch wording variants.
    // Keyboard input (arrows, digits, Backspace, N, Enter/Space)
    // is never gated. Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
    // orientation / pointer changes.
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

    // ---- Layout (logical canvas coordinates) ---------------------------
    const GRID_N = 9;
    const CELL = 56;
    const GRID = GRID_N * CELL; // 504
    const HUD_H = 40;
    const PAD_H = 72;
    const W = 640;
    const H = 700;
    const GX = Math.floor((W - GRID) / 2); // 68
    const GY = HUD_H; // 40
    const PAD_Y = GY + GRID + 14; // 558

    // HUD "new game" button
    const NG_W = 112;
    const NG_H = 26;
    const NG_X = W - NG_W - 12;
    const NG_Y = (HUD_H - NG_H) / 2;

    // Menu difficulty buttons
    const DB_W = 150;
    const DB_H = 44;
    const DB_GAP = 18;
    const DB_Y = 292;
    const DB_X0 = (W - (3 * DB_W + 2 * DB_GAP)) / 2;
    const DIFF_KEYS = ['easy', 'medium', 'hard'];
    const CLUES = { easy: 45, medium: 36, hard: 28 };

    // Number pad: 9 digit buttons + eraser
    const PB_W = 54;
    const PB_H = 56;
    const PB_GAP = 8;
    const PB_X0 = (W - (10 * PB_W + 9 * PB_GAP)) / 2; // 14
    const PB_Y = PAD_Y + (PAD_H - PB_H) / 2;

    // Key codes we swallow while the panel is active.
    const GAME_KEYS = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Enter',
      'Space',
      'Backspace',
      'Delete',
      'KeyN',
      'Digit0',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
      'Digit6',
      'Digit7',
      'Digit8',
      'Digit9',
      'Numpad0',
      'Numpad1',
      'Numpad2',
      'Numpad3',
      'Numpad4',
      'Numpad5',
      'Numpad6',
      'Numpad7',
      'Numpad8',
      'Numpad9',
    ]);

    // ---- Geometry helpers ------------------------------------------------
    function cellIdx(r, c) {
      return r * GRID_N + c;
    }

    function dbRect(i) {
      return { x: DB_X0 + i * (DB_W + DB_GAP), y: DB_Y, w: DB_W, h: DB_H };
    }

    function padRect(i) {
      return { x: PB_X0 + i * (PB_W + PB_GAP), y: PB_Y, w: PB_W, h: PB_H };
    }

    function inRect(x, y, r) {
      return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function fmtTime(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return m + ':' + String(s).padStart(2, '0');
    }

    // ---- Board generation ------------------------------------------------
    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
      return arr;
    }

    function canPlace(board, r, c, v) {
      for (let i = 0; i < GRID_N; i++) {
        if (board[cellIdx(r, i)] === v) return false;
        if (board[cellIdx(i, c)] === v) return false;
      }
      const br = Math.floor(r / 3) * 3;
      const bc = Math.floor(c / 3) * 3;
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          if (board[cellIdx(br + dr, bc + dc)] === v) return false;
        }
      }
      return true;
    }

    // Fill a full solved board via backtracking with randomized candidates.
    function fillBoard(board, pos) {
      if (pos >= 81) return true;
      const r = Math.floor(pos / GRID_N);
      const c = pos % GRID_N;
      if (board[pos] !== 0) return fillBoard(board, pos + 1);
      const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (const v of nums) {
        if (canPlace(board, r, c, v)) {
          board[pos] = v;
          if (fillBoard(board, pos + 1)) return true;
          board[pos] = 0;
        }
      }
      return false;
    }

    // Count solutions with early exit at `limit` (2 ⇒ not unique).
    function countSolutions(board, limit) {
      let count = 0;
      function rec(p) {
        if (count >= limit) return;
        while (p < 81 && board[p] !== 0) p++;
        if (p >= 81) {
          count++;
          return;
        }
        const r = Math.floor(p / GRID_N);
        const c = p % GRID_N;
        for (let v = 1; v <= 9 && count < limit; v++) {
          if (canPlace(board, r, c, v)) {
            board[p] = v;
            rec(p + 1);
            board[p] = 0;
          }
        }
      }
      rec(0);
      return count;
    }

    // Dig holes toward the clue target; skip a removal if it would make the
    // puzzle non-unique (bounded uniqueness check, early exit at 2 solutions).
    function generatePuzzle(diffKey) {
      const solution = new Array(81).fill(0);
      fillBoard(solution, 0);
      const board = solution.slice();
      const target = CLUES[diffKey] || 45;
      const order = shuffle(Array.from({ length: 81 }, (_, i) => i));
      let clues = 81;
      for (const p of order) {
        if (clues <= target) break;
        const keep = board[p];
        board[p] = 0;
        if (countSolutions(board, 2) >= 2) board[p] = keep;
        else clues--;
      }
      return { board, solution };
    }

    // ---- Game state --------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // menu | playing | win | gameover
        diff: 'easy',
        frame: 0,
        time: 0, // ticks at 60Hz while playing
        board: new Array(81).fill(0),
        solution: new Array(81).fill(0),
        clues: new Array(81).fill(false),
        sel: -1,
        mistakes: 0,
        flash: null, // { pos, t } red flash on a contradicting entry
        pressed: { start: false },
      };
    }

    function startGame(g, diffKey) {
      const diff = diffKey || g.diff;
      const { board, solution } = generatePuzzle(diff);
      g.diff = diff;
      g.solution = solution;
      g.board = board.slice();
      g.clues = board.map((v) => v !== 0);
      g.state = 'playing';
      g.time = 0;
      g.sel = -1;
      g.mistakes = 0;
      g.flash = null;
    }

    function placeDigit(g, v) {
      if (g.state !== 'playing' || g.sel < 0) return;
      const p = g.sel;
      if (g.clues[p] || g.board[p] === v) return; // clue locked / no change
      g.board[p] = v;
      if (v === 0) return;
      if (v !== g.solution[p]) {
        g.mistakes++;
        g.flash = { pos: p, t: 30 };
        if (g.mistakes >= 3) {
          g.state = 'gameover';
          return;
        }
      }
      let done = true;
      for (let i = 0; i < 81; i++) {
        if (g.board[i] !== g.solution[i]) {
          done = false;
          break;
        }
      }
      if (done) g.state = 'win';
    }

    function moveSel(g, dc, dr) {
      if (g.sel < 0) {
        g.sel = cellIdx(4, 4);
        return;
      }
      const r = Math.min(8, Math.max(0, Math.floor(g.sel / 9) + dr));
      const c = Math.min(8, Math.max(0, (g.sel % 9) + dc));
      g.sel = cellIdx(r, c);
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        g.time++;
        if (g.flash && --g.flash.t <= 0) g.flash = null;
      }
      if (g.pressed.start) {
        g.pressed.start = false;
        if (g.state === 'menu') startGame(g);
        else if (g.state === 'win' || g.state === 'gameover') g.state = 'menu';
      }
    }

    function handleTap(g, x, y) {
      if (g.state === 'menu') {
        for (let i = 0; i < 3; i++) {
          if (inRect(x, y, dbRect(i))) {
            g.diff = DIFF_KEYS[i];
            return;
          }
        }
        // Touch: the menu prompt says tap to continue, but there
        // is no Enter key on a tablet/phone — tap anywhere else
        // to start with the selected difficulty. Desktop mouse
        // behaviour is unchanged (buttons select, Enter starts).
        if (touchUIFlag) g.pressed.start = true;
        return;
      }
      if (g.state === 'win' || g.state === 'gameover') {
        g.state = 'menu';
        return;
      }
      // playing
      if (inRect(x, y, { x: NG_X, y: NG_Y, w: NG_W, h: NG_H })) {
        g.state = 'menu';
        return;
      }
      if (x >= GX && x < GX + GRID && y >= GY && y < GY + GRID) {
        g.sel =
          cellIdx(
            Math.floor((y - GY) / CELL),
            Math.floor((x - GX) / CELL),
          );
        return;
      }
      for (let i = 0; i < 10; i++) {
        if (inRect(x, y, padRect(i))) {
          placeDigit(g, i < 9 ? i + 1 : 0);
          return;
        }
      }
    }

    // ---- Rendering ---------------------------------------------------------
    const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

    function drawBoard(ctx, g) {
      ctx.fillStyle = '#fdfbf3';
      ctx.fillRect(GX, GY, GRID, GRID);

      const sel = g.sel;
      const sr = sel >= 0 ? Math.floor(sel / 9) : -1;
      const sc = sel >= 0 ? sel % 9 : -1;
      const selVal = sel >= 0 ? g.board[sel] : 0;

      // tints: row/col/box subtle, same value stronger, selection amber
      for (let r = 0; r < GRID_N; r++) {
        for (let c = 0; c < GRID_N; c++) {
          const p = cellIdx(r, c);
          const x = GX + c * CELL;
          const y = GY + r * CELL;
          if (sel >= 0) {
            const sameBox =
              Math.floor(r / 3) === Math.floor(sr / 3) &&
              Math.floor(c / 3) === Math.floor(sc / 3);
            if (r === sr || c === sc || sameBox) {
              ctx.fillStyle = 'rgba(255, 214, 120, 0.18)';
              ctx.fillRect(x, y, CELL, CELL);
            }
            if (selVal !== 0 && p !== sel && g.board[p] === selVal) {
              ctx.fillStyle = 'rgba(96, 165, 250, 0.35)';
              ctx.fillRect(x, y, CELL, CELL);
            }
            if (p === sel) {
              ctx.fillStyle = 'rgba(255, 193, 64, 0.55)';
              ctx.fillRect(x, y, CELL, CELL);
            }
          }
        }
      }

      // red flash on a contradicting entry
      if (g.flash) {
        const fr = Math.floor(g.flash.pos / 9);
        const fc = g.flash.pos % 9;
        ctx.fillStyle =
          'rgba(255, 80, 80, ' + (0.6 * (g.flash.t / 30)).toFixed(3) + ')';
        ctx.fillRect(GX + fc * CELL, GY + fr * CELL, CELL, CELL);
      }

      // grid lines: thin gray, thick dark every 3
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#cfc9b8';
      ctx.beginPath();
      for (let i = 1; i < GRID_N; i++) {
        if (i % 3 === 0) continue;
        ctx.moveTo(GX + i * CELL + 0.5, GY);
        ctx.lineTo(GX + i * CELL + 0.5, GY + GRID);
        ctx.moveTo(GX, GY + i * CELL + 0.5);
        ctx.lineTo(GX + GRID, GY + i * CELL + 0.5);
      }
      ctx.stroke();

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2a2f3d';
      ctx.beginPath();
      for (let i = 3; i < GRID_N; i += 3) {
        ctx.moveTo(GX + i * CELL, GY);
        ctx.lineTo(GX + i * CELL, GY + GRID);
        ctx.moveTo(GX, GY + i * CELL);
        ctx.lineTo(GX + GRID, GY + i * CELL);
      }
      ctx.stroke();

      ctx.lineWidth = 3;
      ctx.strokeRect(GX - 1.5, GY - 1.5, GRID + 3, GRID + 3);

      // digits: clues dark bold, user entries blue, conflicts red
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 27px ' + FONT;
      for (let r = 0; r < GRID_N; r++) {
        for (let c = 0; c < GRID_N; c++) {
          const p = cellIdx(r, c);
          const v = g.board[p];
          if (v === 0) continue;
          if (g.clues[p]) ctx.fillStyle = '#1c2333';
          else if (v === g.solution[p]) ctx.fillStyle = '#2563eb';
          else ctx.fillStyle = '#dc2626';
          ctx.fillText(
            String(v),
            GX + c * CELL + CELL / 2,
            GY + r * CELL + CELL / 2 + 1,
          );
        }
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#12182b';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 193, 64, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px ' + FONT;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('time') + ' ' + fmtTime(Math.floor(g.time / 60)), 12, cy);

      ctx.textAlign = 'center';
      ctx.fillText(tk('mistakes'), W / 2 - 36, cy);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(W / 2 + 6 + i * 16, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = i < g.mistakes ? '#ff5560' : 'rgba(255,255,255,0.22)';
        ctx.fill();
      }

      ctx.textAlign = 'right';
      ctx.font = '12px ' + FONT;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk(g.diff), NG_X - 10, cy);

      roundRect(ctx, NG_X, NG_Y, NG_W, NG_H, 6);
      ctx.fillStyle = '#ffd23e';
      ctx.fill();
      ctx.fillStyle = '#1c2333';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(tk('newGame'), NG_X + NG_W / 2, NG_Y + NG_H / 2 + 1);
    }

    function drawPad(ctx, g) {
      for (let i = 0; i < 10; i++) {
        const r = padRect(i);
        roundRect(ctx, r.x, r.y, r.w, r.h, 8);
        ctx.fillStyle = '#1e2740';
        ctx.fill();
        ctx.strokeStyle = 'rgba(125, 150, 190, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const cx = r.x + r.w / 2;
        const cyy = r.y + r.h / 2;
        if (i < 9) {
          ctx.fillStyle = '#e8eefc';
          ctx.font = 'bold 24px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(i + 1), cx, cyy + 1);
        } else {
          // eraser glyph
          ctx.save();
          ctx.translate(cx, cyy);
          ctx.rotate(-0.5);
          ctx.fillStyle = '#ff8fa3';
          ctx.fillRect(-14, -8, 28, 8);
          ctx.fillStyle = '#e8eefc';
          ctx.fillRect(-14, 0, 28, 8);
          ctx.restore();
        }
      }
    }

    function blink(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(10, 14, 26, 0.92)';
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 36px ' + FONT;
      ctx.fillText(tk('title'), W / 2, 140);

      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px ' + FONT;
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        192,
      );

      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText(tk('difficulty'), W / 2, 252);

      for (let i = 0; i < 3; i++) {
        const r = dbRect(i);
        const active = DIFF_KEYS[i] === g.diff;
        roundRect(ctx, r.x, r.y, r.w, r.h, 8);
        ctx.fillStyle = active ? '#ffd23e' : '#1e2740';
        ctx.fill();
        ctx.strokeStyle = active
          ? 'rgba(255, 210, 62, 0.9)'
          : 'rgba(125, 150, 190, 0.45)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = active ? '#1c2333' : '#e8eefc';
        ctx.font = 'bold 16px ' + FONT;
        ctx.fillText(
          tk(DIFF_KEYS[i]),
          r.x + r.w / 2,
          r.y + r.h / 2 + 1,
        );
      }

      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px ' + FONT;
      ctx.fillText('1 / 2 / 3', W / 2, DB_Y + DB_H + 24);

      if (blink(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 15px ' + FONT;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          440,
        );
      }
    }

    function drawEndOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(10, 14, 26, 0.85)';
      ctx.fillRect(GX - 4, GY - 4, GRID + 8, GRID + PAD_H + 22);

      const cx = W / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (g.state === 'win') {
        ctx.fillStyle = '#3ddc68';
        ctx.font = 'bold 32px ' + FONT;
        ctx.fillText(tk('youWin'), cx, GY + 150);
      } else {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 32px ' + FONT;
        ctx.fillText(tk('gameOver'), cx, GY + 150);
      }

      ctx.fillStyle = '#e8eefc';
      ctx.font = '15px ' + FONT;
      ctx.fillText(
        tk('time') + '  ' + fmtTime(Math.floor(g.time / 60)) +
          '    ' + tk('mistakes') + '  ' + g.mistakes + '/3',
        cx,
        GY + 200,
      );

      if (blink(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          cx,
          GY + 250,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#f7f4ea';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawPad(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win' || g.state === 'gameover')
        drawEndOverlay(ctx, g);
    }

    // ---- Sidebar icon (inline SVG, no external assets) ---------------------
    function SudokuIcon() {
      const digit = (x, y, ch, fill) =>
        h('text', {
          x,
          y,
          'text-anchor': 'middle',
          'font-family': 'Arial, Helvetica, sans-serif',
          'font-size': '12',
          'font-weight': 'bold',
          fill,
        }, ch);
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: '100%',
          height: '100%',
          'aria-hidden': true,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 193, 64, 0.45)',
          'stroke-width': 2,
        }),
        h('line', {
          x1: 26, y1: 14, x2: 26, y2: 50,
          stroke: 'rgba(160, 178, 210, 0.45)', 'stroke-width': 1.5,
        }),
        h('line', {
          x1: 38, y1: 14, x2: 38, y2: 50,
          stroke: 'rgba(160, 178, 210, 0.45)', 'stroke-width': 1.5,
        }),
        h('line', {
          x1: 14, y1: 26, x2: 50, y2: 26,
          stroke: 'rgba(160, 178, 210, 0.45)', 'stroke-width': 1.5,
        }),
        h('line', {
          x1: 14, y1: 38, x2: 50, y2: 38,
          stroke: 'rgba(160, 178, 210, 0.45)', 'stroke-width': 1.5,
        }),
        h('rect', {
          x: 14,
          y: 14,
          width: 36,
          height: 36,
          fill: 'none',
          stroke: 'rgba(160, 178, 210, 0.7)',
          'stroke-width': 2,
        }),
        digit(20, 24, '8', '#7ec8ff'),
        digit(32, 36, '3', '#ffd23e'),
        digit(44, 48, '5', '#7ec8ff'),
      );
    }

    // ---- Panel component ---------------------------------------------------
    function SudokuGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const t = (props && props.t) || ((key) => key);
      // Touch device auto-detection: wording variants only (the
      // input model is already complete).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let scale = 1;
        let dpr = 1;

        const fit = () => {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          let aw = wrap.clientWidth;
          let ah = wrap.clientHeight;
          if (!aw || !ah) {
            aw = window.innerWidth || 640;
            ah = window.innerHeight || 700;
          }
          scale = Math.min(aw / W, ah / H);
          canvas.style.width = Math.round(W * scale) + 'px';
          canvas.style.height = Math.round(H * scale) + 'px';
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
        };

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'menu') {
            if (e.code === 'Digit1' || e.code === 'Numpad1') g.diff = 'easy';
            else if (e.code === 'Digit2' || e.code === 'Numpad2')
              g.diff = 'medium';
            else if (e.code === 'Digit3' || e.code === 'Numpad3')
              g.diff = 'hard';
            else if (e.code === 'Enter' || e.code === 'Space')
              g.pressed.start = true;
          } else if (g.state === 'playing') {
            if (e.code === 'ArrowUp') moveSel(g, 0, -1);
            else if (e.code === 'ArrowDown') moveSel(g, 0, 1);
            else if (e.code === 'ArrowLeft') moveSel(g, -1, 0);
            else if (e.code === 'ArrowRight') moveSel(g, 1, 0);
            else if (
              e.code === 'Backspace' ||
              e.code === 'Delete' ||
              e.code === 'Digit0' ||
              e.code === 'Numpad0'
            )
              placeDigit(g, 0);
            else if (/^(Digit|Numpad)[1-9]$/.test(e.code))
              placeDigit(g, Number(e.code.slice(-1)));
            else if (e.code === 'KeyN') g.state = 'menu';
            else if (e.code === 'Enter' || e.code === 'Space')
              g.pressed.start = true;
          } else if (e.code === 'Enter' || e.code === 'Space') {
            g.pressed.start = true;
          }
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = ((e.clientX - rect.left) / rect.width) * W;
          const y = ((e.clientY - rect.top) / rect.height) * H;
          handleTap(g, x, y);
        };

        const STEP = 1000 / 60;
        const frame = (now) => {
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
        };

        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(wrap);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        raf = requestAnimationFrame(frame);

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
          ref: dev.rootRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h('span', {
            style: {
              fontWeight: 700,
              fontSize: 15,
              color: 'var(--dsw-alias-label-primary)',
            },
          }, t('panel.label')),
          h('span', {
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary)',
              textAlign: 'right',
            },
          }, t('controls')),
        ),
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: '1 1 auto',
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
            style: { touchAction: 'none', display: 'block' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'sudoku: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 53,
              locale: NS,
              label: () => t('panel.label'),
            },
            SudokuIcon,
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
            SudokuGame,
          ),
        );
      },
    };
  },
});