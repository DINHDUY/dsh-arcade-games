// Nonogram — a client panel plugin: a canvas Picross-style logic puzzle
// presented as a native Harness Web UI panel. Everything (puzzle
// generation, rendering, input) runs in the browser; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 54) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/nonogram',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'nonogram.panel';
    const PANEL_ID = 'nonogram';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Nonogram',
        title: 'Nonogram',
        controls:
          'Paint: left-click / drag · Mark: right-click or Shift · Mode: F/M · Cursor: arrows · Toggle: Space · Restart: R · Next: N',
        controlsTouch: 'Paint: tap / drag · Mark: mode button · Start / next: tap',
        level: 'LV',
        moves: 'MOVES',
        marks: 'MARK',
        fill: 'FILL',
        youWin: 'PUZZLE SOLVED!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '数织',
        title: '数织',
        controls:
          '涂色：左键 / 拖动 · 标记：右键或 Shift · 模式：F/M · 光标：方向键 · 切换：空格 · 重开：R · 下一关：N',
        controlsTouch: '涂色：点击 / 拖动 · 标记：模式按钮 · 开始 / 下一关：点击',
        level: '关卡',
        moves: '步数',
        marks: '标记',
        fill: '涂色',
        youWin: '解谜成功！',
        gameOver: '游戏结束',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: tap-to-start, tap/drag painting and the
    // on-canvas FILL/MARK mode button already follow pointer
    // events (touchAction none pre-existing). The wave adds
    // (a) per-pointerId paint tracking so a second finger can't
    // steal or abort the painting finger's drag, and (b) touch
    // wording variants (the mode button replaces right-click /
    // Shift for marking). Keyboard input is never gated.
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation /
    // pointer changes.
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

    // ---- Canvas layout constants (logical pixels) --------------------
    const W = 680;
    const H = 640;
    const HUD_H = 36; // top HUD strip height
    const TOP_M = 90; // top margin for column hints
    const LEFT_M = 110; // left margin for row hints
    const STEP = 1000 / 60; // fixed 60 Hz simulation step
    const BTN = { x: W - 150, y: 6, w: 138, h: 24 }; // mode toggle button

    // Cell size per grid size.
    function cellFor(n) {
      return n <= 5 ? 64 : n <= 10 ? 40 : 28;
    }

    // Geometry of the board for the current puzzle size.
    function geom(n) {
      const cell = cellFor(n);
      const boardW = LEFT_M + n * cell;
      const boardH = TOP_M + n * cell;
      const gx = Math.round(Math.max(0, (W - boardW) / 2)) + LEFT_M;
      const gy = HUD_H + Math.round(Math.max(0, (H - HUD_H - boardH) / 2)) + TOP_M;
      return { cell, gx, gy };
    }

    // ---- Puzzle generation -------------------------------------------
    // Consecutive filled-cell counts ("runs") of one 0/1 line; an empty
    // line gets the hint [0].
    function runsOf(line) {
      const out = [];
      let run = 0;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === 1) run++;
        else if (run > 0) {
          out.push(run);
          run = 0;
        }
      }
      if (run > 0) out.push(run);
      return out.length > 0 ? out : [0];
    }

    function genPuzzle(level) {
      let n, density;
      if (level <= 1) {
        n = 5;
        density = 0.35;
      } else if (level === 2) {
        n = 10;
        density = 0.4;
      } else {
        n = 15;
        density = level % 2 === 1 ? 0.35 : 0.45;
      }
      const minFills = Math.max(3, Math.floor(n * n * 0.12));
      let solution = null;
      for (let attempt = 0; attempt < 50; attempt++) {
        const grid = new Uint8Array(n * n);
        let fills = 0;
        for (let i = 0; i < grid.length; i++) {
          if (Math.random() < density) {
            grid[i] = 1;
            fills++;
          }
        }
        if (fills >= minFills) {
          solution = grid;
          break;
        }
      }
      if (!solution) {
        solution = new Uint8Array(n * n);
        for (let i = 0; i < minFills; i++) solution[Math.floor(Math.random() * solution.length)] = 1;
      }
      const rowHints = [];
      const colHints = [];
      for (let r = 0; r < n; r++) {
        const line = [];
        for (let c = 0; c < n; c++) line.push(solution[r * n + c]);
        rowHints.push(runsOf(line));
      }
      for (let c = 0; c < n; c++) {
        const line = [];
        for (let r = 0; r < n; r++) line.push(solution[r * n + c]);
        colHints.push(runsOf(line));
      }
      return { n, solution, rowHints, colHints };
    }

    // ---- Game state ----------------------------------------------------
    function newPuzzle(g) {
      const p = genPuzzle(g.level);
      g.n = p.n;
      g.solution = p.solution;
      g.rowHints = p.rowHints;
      g.colHints = p.colHints;
      g.cells = new Uint8Array(p.n * p.n); // 0 empty, 1 filled, 2 marked X
      g.cursor = { x: 0, y: 0 };
      g.moves = 0;
      g.elapsed = 0;
      g.hover = null;
      g.painting = null;
    }

    function createGame() {
      const g = {
        level: 1,
        state: 'menu', // 'menu' | 'playing' | 'won'
        mode: 'fill', // 'fill' | 'mark'
        frame: 0,
        winTime: 0,
      };
      newPuzzle(g);
      return g;
    }

    function startGame(g) {
      g.state = 'playing';
      g.moves = 0;
      g.elapsed = 0;
    }

    function restartPuzzle(g) {
      g.cells.fill(0);
      g.moves = 0;
      g.elapsed = 0;
      g.cursor = { x: 0, y: 0 };
      g.hover = null;
      g.painting = null;
      g.state = 'playing';
    }

    function nextLevel(g) {
      g.level++;
      newPuzzle(g);
      g.state = 'playing';
    }

    // Win check after every fill change: filled set must exactly equal the
    // solution (X marks are notes and do not matter).
    function checkWin(g) {
      if (g.state !== 'playing') return;
      const sol = g.solution;
      const cells = g.cells;
      for (let i = 0; i < sol.length; i++) {
        if ((sol[i] === 1) !== (cells[i] === 1)) return;
      }
      g.state = 'won';
      g.winTime = g.elapsed;
    }

    // Pointer action: fill paints (no un-paint while dragging), mark
    // toggles. Every effective change counts as one move.
    function applyAction(g, idx, action) {
      if (g.state !== 'playing') return;
      if (action === 'fill') {
        if (g.cells[idx] === 1) return;
        g.cells[idx] = 1;
      } else {
        g.cells[idx] = g.cells[idx] === 2 ? 0 : 2;
      }
      g.moves++;
      checkWin(g);
    }

    // Keyboard toggle on the cursor cell in the current mode.
    function toggleCell(g, idx) {
      if (g.state !== 'playing') return;
      if (g.mode === 'fill') {
        g.cells[idx] = g.cells[idx] === 1 ? 0 : 1;
      } else {
        g.cells[idx] = g.cells[idx] === 2 ? 0 : 2;
      }
      g.moves++;
      checkWin(g);
    }

    // A hint line is satisfied when the runs of currently filled cells in
    // that row/column match its hint array exactly.
    function rowSolved(g, r) {
      const line = [];
      for (let c = 0; c < g.n; c++) line.push(g.cells[r * g.n + c] === 1 ? 1 : 0);
      const runs = runsOf(line);
      const want = g.rowHints[r];
      if (runs.length !== want.length) return false;
      for (let i = 0; i < runs.length; i++) if (runs[i] !== want[i]) return false;
      return true;
    }

    function colSolved(g, c) {
      const line = [];
      for (let r = 0; r < g.n; r++) line.push(g.cells[r * g.n + c] === 1 ? 1 : 0);
      const runs = runsOf(line);
      const want = g.colHints[c];
      if (runs.length !== want.length) return false;
      for (let i = 0; i < runs.length; i++) if (runs[i] !== want[i]) return false;
      return true;
    }

    function fmtTime(ms) {
      const s = Math.floor(ms / 1000);
      const m = Math.floor(s / 60);
      return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }

    // ---- Drawing helpers ----------------------------------------------
    function roundedRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.arcTo(x + w, y, x + w, y + rr, rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
      ctx.lineTo(x + rr, y + h);
      ctx.arcTo(x, y + h, x, y + h - rr, rr);
      ctx.lineTo(x, y + rr);
      ctx.arcTo(x, y, x + rr, y, rr);
      ctx.closePath();
    }

    function drawHintText(ctx, text, x, y, align, satisfied) {
      ctx.save();
      ctx.globalAlpha = satisfied ? 0.35 : 1;
      ctx.fillStyle = '#3c4254';
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
      if (satisfied) {
        const w = ctx.measureText(text).width;
        const x0 = align === 'right' ? x - w : x;
        ctx.strokeStyle = '#3c4254';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x0 - 1, y);
        ctx.lineTo(x0 + w + 1, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function draw(ctx, g) {
      // Background
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, H);

      const { cell, gx, gy } = geom(g.n);
      const n = g.n;
      const gridW = n * cell;
      const gridH = n * cell;
      const fs = Math.max(11, Math.min(15, Math.floor(cell * 0.42)));
      const lineH = fs + 2;
      const mono = '"Courier New", Courier, monospace';

      // Ivory board
      ctx.fillStyle = '#f3edda';
      ctx.fillRect(gx, gy, gridW, gridH);
      ctx.strokeStyle = 'rgba(60, 66, 84, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx - 1, gy - 1, gridW + 2, gridH + 2);

      // Hover highlight (subtle)
      if (g.state === 'playing' && g.hover) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
        ctx.fillRect(gx + g.hover.x * cell, gy + g.hover.y * cell, cell, cell);
      }

      // Thin grid lines, thicker every 5 cells
      ctx.lineWidth = 1;
      for (let i = 1; i < n; i++) {
        if (i % 5 === 0) continue;
        ctx.strokeStyle = 'rgba(60, 66, 84, 0.22)';
        ctx.beginPath();
        ctx.moveTo(gx + i * cell + 0.5, gy);
        ctx.lineTo(gx + i * cell + 0.5, gy + gridH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, gy + i * cell + 0.5);
        ctx.lineTo(gx + gridW, gy + i * cell + 0.5);
        ctx.stroke();
      }
      ctx.lineWidth = 2;
      for (let i = 5; i < n; i += 5) {
        ctx.strokeStyle = 'rgba(60, 66, 84, 0.55)';
        ctx.beginPath();
        ctx.moveTo(gx + i * cell, gy);
        ctx.lineTo(gx + i * cell, gy + gridH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, gy + i * cell);
        ctx.lineTo(gx + gridW, gy + i * cell);
        ctx.stroke();
      }

      // Cells
      const inset = Math.max(1.5, cell * 0.08);
      const cr = Math.min(5, Math.round(cell * 0.16));
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const v = g.cells[r * n + c];
          const x = gx + c * cell;
          const y = gy + r * cell;
          if (v === 1) {
            ctx.fillStyle = '#20242e';
            roundedRect(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, cr);
            ctx.fill();
          } else if (v === 2) {
            const m = cell * 0.3;
            ctx.strokeStyle = '#a7adbd';
            ctx.lineWidth = Math.max(1.5, cell * 0.07);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x + m, y + m);
            ctx.lineTo(x + cell - m, y + cell - m);
            ctx.moveTo(x + cell - m, y + m);
            ctx.lineTo(x + m, y + cell - m);
            ctx.stroke();
          }
        }
      }
      ctx.lineCap = 'butt';

      // Cursor cell outlined amber
      if (g.state === 'playing') {
        ctx.strokeStyle = '#ffb020';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(
          gx + g.cursor.x * cell + 1.5,
          gy + g.cursor.y * cell + 1.5,
          cell - 3,
          cell - 3,
        );
      }

      // Column hints: stacked vertically above each column, right-aligned
      ctx.font = 'bold ' + fs + 'px ' + mono;
      for (let c = 0; c < n; c++) {
        const hints = g.colHints[c];
        const sat = colSolved(g, c);
        const x = gx + (c + 1) * cell - 3;
        for (let i = 0; i < hints.length; i++) {
          const y = gy - 8 - (hints.length - 1 - i) * lineH;
          drawHintText(ctx, String(hints[i]), x, y, 'right', sat);
        }
      }

      // Row hints: horizontally left of each row, right-aligned
      for (let r = 0; r < n; r++) {
        const hints = g.rowHints[r];
        const sat = rowSolved(g, r);
        const y = gy + r * cell + cell / 2;
        const joined = hints.join(' ');
        drawHintText(ctx, joined, gx - 8, y, 'right', sat);
      }

      // HUD strip
      ctx.fillStyle = '#05070f';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.font = 'bold 12px ' + mono;
      ctx.textBaseline = 'middle';
      const hcy = HUD_H / 2 + 1;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + g.level, 12, hcy);
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('moves') + ' ' + g.moves, 110, hcy);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk(g.mode === 'fill' ? 'fill' : 'marks'), 250, hcy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(fmtTime(g.state === 'won' ? g.winTime : g.elapsed), W - 168, hcy);

      // Mode toggle button (on-canvas, clickable; doubles as indicator)
      roundedRect(ctx, BTN.x, BTN.y, BTN.w, BTN.h, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk(g.mode === 'fill' ? 'fill' : 'marks'), BTN.x + BTN.w / 2, BTN.y + BTN.h / 2 + 1);

      // Overlays
      const blink = Math.floor(g.frame / 30) % 2 === 0;
      if (g.state === 'menu' || g.state === 'won') {
        ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        if (g.state === 'menu') {
          ctx.fillStyle = '#ffb020';
          ctx.font = 'bold 30px ' + mono;
          ctx.fillText(tk('title'), W / 2, H / 2 - 70);
          ctx.fillStyle = '#9fb3d1';
          ctx.font = '13px ' + mono;
          ctx.fillText(
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
            W / 2,
            H / 2 - 20,
          );
        } else {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 28px ' + mono;
          ctx.fillText(tk('youWin'), W / 2, H / 2 - 70);
          ctx.fillStyle = '#e8eefc';
          ctx.font = 'bold 16px ' + mono;
          ctx.fillText(
            tk('moves') + ' ' + g.moves + '  ·  ' + fmtTime(g.winTime),
            W / 2,
            H / 2 - 24,
          );
          ctx.fillStyle = '#9fb3d1';
          ctx.font = '13px ' + mono;
          ctx.fillText(
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
            W / 2,
            H / 2 + 12,
          );
        }
        if (blink) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 15px ' + mono;
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 64,
          );
        }
      }
    }

    // Fixed-timestep simulation step.
    function update(g) {
      g.frame++;
      if (g.state === 'playing') g.elapsed += STEP;
    }

    // ---- React components ----------------------------------------------
    function NonogramIcon(props) {
      const heart = [
        [23, 14, 12, 6],
        [35, 14, 12, 6],
        [11, 20, 42, 6],
        [11, 26, 42, 6],
        [17, 32, 30, 6],
        [23, 38, 18, 6],
        [29, 44, 6, 6],
      ];
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: (props && props.size) || 20,
          height: (props && props.size) || 20,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 176, 32, 0.4)',
          'stroke-width': 2,
        }),
        ...heart.map((r, i) =>
          h('rect', { x: r[0], y: r[1], width: r[2], height: r[3], fill: '#ff5566', key: i }),
        ),
        h('rect', { x: 17, y: 20, width: 6, height: 6, fill: 'rgba(255, 255, 255, 0.35)' }),
      );
    }

    function NonogramGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: wording variants +
      // per-pointerId paint tracking (input model unchanged).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let scale = 1;
        let dpr = 1;

        // ---- Sizing (letterbox scale, dpr capped at 2) ----
        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          const vw = rect.width > 0 ? rect.width : 680;
          const vh = rect.height > 0 ? rect.height : 640;
          scale = Math.min(vw / W, vh / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        // ---- Coordinate helpers ----
        const localPos = (e) => {
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return null;
          return {
            lx: (e.clientX - rect.left) * (W / rect.width),
            ly: (e.clientY - rect.top) * (H / rect.height),
          };
        };
        const cellAt = (lx, ly) => {
          const { cell, gx, gy } = geom(g.n);
          const cx = Math.floor((lx - gx) / cell);
          const cy = Math.floor((ly - gy) / cell);
          if (cx < 0 || cy < 0 || cx >= g.n || cy >= g.n) return null;
          return { x: cx, y: cy };
        };
        const inButton = (p) =>
          p.lx >= BTN.x && p.lx <= BTN.x + BTN.w && p.ly >= BTN.y && p.ly <= BTN.y + BTN.h;

        // ---- Pointer input ----
        // Per-pointerId paint tracking: the finger that started
        // the drag owns it; extra fingers can't steal the action
        // or abort the drag early.
        let paintPointerId = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          const p = localPos(e);
          if (!p) return;
          if (g.state === 'playing' && inButton(p)) {
            g.mode = g.mode === 'fill' ? 'mark' : 'fill';
            return;
          }
          if (g.state === 'menu') {
            startGame(g);
            return;
          }
          if (g.state === 'won') {
            nextLevel(g);
            return;
          }
          const cell = cellAt(p.lx, p.ly);
          if (!cell) return;
          if (paintPointerId !== null) return; // drag owned by another finger
          const action = e.button === 2 || e.shiftKey || g.mode === 'mark' ? 'mark' : 'fill';
          g.painting = action;
          paintPointerId = e.pointerId;
          applyAction(g, cell.y * g.n + cell.x, action);
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (err) {
            // capture is best-effort
          }
        };
        const onPointerMove = (e) => {
          const p = localPos(e);
          g.hover = p ? cellAt(p.lx, p.ly) : null;
          if (!p || !g.painting || g.state !== 'playing') return;
          if (paintPointerId === null || e.pointerId !== paintPointerId) {
            return; // only the painting finger drags
          }
          const cell = cellAt(p.lx, p.ly);
          if (!cell) return;
          applyAction(g, cell.y * g.n + cell.x, g.painting);
        };
        const onPointerUp = (e) => {
          if (paintPointerId === null || (e && e.pointerId !== paintPointerId)) {
            return;
          }
          paintPointerId = null;
          g.painting = null;
        };
        const onContextMenu = (e) => e.preventDefault();

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerUp);
        canvas.addEventListener('contextmenu', onContextMenu);

        // ---- Keyboard input ----
        const GAME_KEYS = new Set([
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'Enter',
          'KeyF',
          'KeyM',
          'KeyR',
          'KeyN',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'menu') {
            if (e.code === 'Enter' || e.code === 'Space') startGame(g);
            return;
          }
          if (g.state === 'won') {
            if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyN') nextLevel(g);
            return;
          }
          // playing
          switch (e.code) {
            case 'ArrowUp':
              g.cursor.y = Math.max(0, g.cursor.y - 1);
              break;
            case 'ArrowDown':
              g.cursor.y = Math.min(g.n - 1, g.cursor.y + 1);
              break;
            case 'ArrowLeft':
              g.cursor.x = Math.max(0, g.cursor.x - 1);
              break;
            case 'ArrowRight':
              g.cursor.x = Math.min(g.n - 1, g.cursor.x + 1);
              break;
            case 'Space':
            case 'Enter':
              toggleCell(g, g.cursor.y * g.n + g.cursor.x);
              break;
            case 'KeyF':
              g.mode = 'fill';
              break;
            case 'KeyM':
              g.mode = 'mark';
              break;
            case 'KeyR':
              restartPuzzle(g);
              break;
            default:
              break; // KeyN only advances after a win (handled above)
          }
        };
        window.addEventListener('keydown', onKeyDown);

        // ---- Fixed 60 Hz loop ----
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
          if (steps === 5) acc = 0;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerUp);
          canvas.removeEventListener('contextmenu', onContextMenu);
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
            background: 'var(--dsw-alias-bg-layer-0, #0a0f1e)',
          },
        },
        // Header bar
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.08))',
              background: 'var(--dsw-alias-bg-layer-1, rgba(255,255,255,0.03))',
            },
          },
          h('span', {
            style: {
              fontWeight: 700,
              fontSize: 15,
              color: 'var(--dsw-alias-label-primary, #e8eefc)',
            },
          }, (props && props.t ? props.t : tk)('panel.label')),
          h('span', {
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary, #9fb3d1)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            },
          }, touchUIFlag
            ? (props && props.t ? props.t : tk)('controlsTouch')
            : (props && props.t ? props.t : tk)('controls')),
        ),
        // Canvas wrapper
        h(
          'div',
          {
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
            'aria-label': (props && props.t ? props.t : tk)('title'),
            style: {
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              background: '#0a0f1e',
              borderRadius: 4,
              cursor: 'crosshair',
            },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'nonogram: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 54,
              locale: NS,
              label: () => t('panel.label'),
            },
            NonogramIcon,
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
            NonogramGame,
          ),
        );
      },
    };
  },
});