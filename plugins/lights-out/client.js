// Lights Out — a client panel plugin: the classic toggle puzzle rendered
// on canvas as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 55) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/lights-out',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'lights-out.panel';
    const PANEL_ID = 'lights-out';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Key sets are identical across locales.
    const DICTS = {
      en: {
        'panel.label': 'Lights Out',
        title: 'Lights Out',
        controls: 'Click: toggle · Cursor: arrows · Toggle: Space · Restart: R',
        controlsTouch: 'Tap: toggle · Cursor: arrows · Restart: R',
        level: 'LEVEL',
        moves: 'MOVES',
        best: 'BEST',
        par: 'PAR',
        solved: 'PUZZLE SOLVED',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO PLAY',
        pressStartTouch: 'TAP TO CONTINUE',
        perfect: 'PERFECT!',
      },

      zh: {
        'panel.label': '熄灯',
        title: '熄灯',
        controls: '点击：翻转 · 光标：方向键 · 翻转：空格 · 重新开始：R',
        controlsTouch: '点击：翻转 · 光标：方向键 · 重新开始：R',
        level: '关卡',
        moves: '步数',
        best: '最佳',
        par: '标准',
        solved: '解谜完成',
        gameOver: '游戏结束',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
        perfect: '完美！',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: taps already toggle cells and advance menus
    // (pointer events + touchAction none pre-existing; no drag
    // state, so multi-touch taps work natively). The wave adds
    // wording variants for touch devices. Auto-detected via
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

    // Logical canvas space; the real surface is letterbox-scaled to fit.
    const W = 640;
    const H = 640;
    const HUD_H = 40;

    // Grid geometry per level: 1-2 -> 3x3, 3-5 -> 4x4, 6+ -> 5x5.
    function gridConfig(level) {
      if (level <= 2) return { n: 3, cell: 120 };
      if (level <= 5) return { n: 4, cell: 95 };
      return { n: 5, cell: 80 };
    }

    // Minimum-move estimate by light chasing: Gaussian elimination
    // (row walking) over GF(2) of the toggle system, then enumeration
    // of the small kernel to find the lightest press set. Returns null
    // when the board is unsolvable; callers fall back to scramble count.
    function computePar(cells, n) {
      const N = n * n;
      const rows = [];
      for (let i = 0; i < N; i++) {
        const row = new Uint8Array(N + 1);
        const xi = i % n;
        const yi = (i / n) | 0;
        row[i] = 1; // pressing cell i toggles itself
        if (yi > 0) row[i - n] = 1;
        if (yi < n - 1) row[i + n] = 1;
        if (xi > 0) row[i - 1] = 1;
        if (xi < n - 1) row[i + 1] = 1;
        row[N] = cells[i]; // rhs: turn every lit cell off
        rows.push(row);
      }
      const pivotOf = new Array(N).fill(-1);
      let r = 0;
      for (let c = 0; c < N && r < N; c++) {
        let p = -1;
        for (let k = r; k < N; k++) {
          if (rows[k][c]) {
            p = k;
            break;
          }
        }
        if (p < 0) continue;
        const tmp = rows[r];
        rows[r] = rows[p];
        rows[p] = tmp;
        for (let k = 0; k < N; k++) {
          if (k !== r && rows[k][c]) {
            const src = rows[r];
            const dst = rows[k];
            for (let m = c; m <= N; m++) dst[m] ^= src[m];
          }
        }
        pivotOf[c] = r;
        r++;
      }
      // Inconsistent rows mean an unsolvable board.
      for (let k = r; k < N; k++) if (rows[k][N]) return null;
      // Particular solution with all free variables zero.
      const x = new Uint8Array(N);
      for (let c = 0; c < N; c++) {
        if (pivotOf[c] >= 0) x[c] = rows[pivotOf[c]][N];
      }
      let bestCount = 0;
      for (let i = 0; i < N; i++) bestCount += x[i];
      // Kernel basis: one vector per free column; enumerate combinations
      // (the kernel is at most 2-dimensional for these grids).
      const freeCols = [];
      for (let c = 0; c < N; c++) if (pivotOf[c] < 0) freeCols.push(c);
      if (freeCols.length <= 6) {
        const basis = freeCols.map((f) => {
          const v = new Uint8Array(N);
          v[f] = 1;
          for (let c = 0; c < N; c++) {
            if (pivotOf[c] >= 0) v[c] = rows[pivotOf[c]][f];
          }
          return v;
        });
        for (let mask = 1; mask < 1 << basis.length; mask++) {
          const v = new Uint8Array(N);
          for (let i = 0; i < N; i++) v[i] = x[i];
          for (let b = 0; b < basis.length; b++) {
            if (mask & (1 << b)) {
              const bv = basis[b];
              for (let i = 0; i < N; i++) v[i] ^= bv[i];
            }
          }
          let cnt = 0;
          for (let i = 0; i < N; i++) cnt += v[i];
          if (cnt < bestCount) bestCount = cnt;
        }
      }
      return bestCount;
    }

    // ------------------------------------------------------------------
    // Game state and rules
    // ------------------------------------------------------------------

    function createGame() {
      const g = {
        state: 'menu', // 'menu' | 'playing' | 'solved'
        frame: 0,
        level: 1,
        n: 3,
        cell: 120,
        gx: 0,
        gy: 0,
        cells: new Uint8Array(9),
        scramble: [],
        moves: 0,
        par: 0,
        best: {}, // level -> best moves, in memory only
        cursor: { x: 1, y: 1 },
        pulse: new Array(9).fill(-999), // frame each cell last toggled
        solveFrame: -999,
        perfect: false,
      };
      layout(g);
      return g;
    }

    function layout(g) {
      const cfg = gridConfig(g.level);
      g.n = cfg.n;
      g.cell = cfg.cell;
      g.cells = new Uint8Array(cfg.n * cfg.n);
      g.pulse = new Array(cfg.n * cfg.n).fill(-999);
      const gw = cfg.n * cfg.cell;
      g.gx = (W - gw) / 2;
      g.gy = HUD_H + (H - HUD_H - gw) / 2;
      const mid = (cfg.n / 2) | 0;
      g.cursor = { x: mid, y: mid };
    }

    function isAllOff(g) {
      for (let i = 0; i < g.cells.length; i++) if (g.cells[i]) return false;
      return true;
    }

    // Toggle a cell and its orthogonal neighbours; mark pulses.
    function applyPress(g, idx) {
      const n = g.n;
      const x = idx % n;
      const y = (idx / n) | 0;
      const flip = (i) => {
        g.cells[i] ^= 1;
        g.pulse[i] = g.frame;
      };
      flip(idx);
      if (y > 0) flip(idx - n);
      if (y < n - 1) flip(idx + n);
      if (x > 0) flip(idx - 1);
      if (x < n - 1) flip(idx + 1);
    }

    // Solvable scramble: N random legal clicks, never the same cell twice
    // in a row. N grows with level, capped at 20.
    function scramble(g) {
      const count = Math.min(3 + g.level * 2, 20);
      let tries = 0;
      do {
        g.cells.fill(0);
        g.pulse.fill(-999);
        g.scramble = [];
        let prev = -1;
        for (let i = 0; i < count; i++) {
          let idx;
          do {
            idx = Math.floor(Math.random() * g.cells.length);
          } while (idx === prev);
          prev = idx;
          g.scramble.push(idx);
          applyPress(g, idx);
        }
        tries++;
      } while (isAllOff(g) && tries < 5);
      g.moves = 0;
      const par = computePar(g.cells, g.n);
      g.par = par === null ? g.scramble.length : par;
    }

    function startLevel(g, level) {
      g.level = level;
      layout(g);
      scramble(g);
      g.state = 'playing';
    }

    // Restart the same scramble (R key).
    function restart(g) {
      g.cells.fill(0);
      g.pulse.fill(-999);
      for (let i = 0; i < g.scramble.length; i++) {
        applyPress(g, g.scramble[i]);
      }
      g.moves = 0;
      g.state = 'playing';
    }

    function toggleAt(g, idx) {
      applyPress(g, idx);
      g.moves++;
      if (isAllOff(g)) {
        g.state = 'solved';
        g.solveFrame = g.frame;
        const b = g.best[g.level];
        if (b === undefined || g.moves < b) g.best[g.level] = g.moves;
        g.perfect = g.moves <= g.par;
      }
    }

    function advance(g) {
      startLevel(g, g.level + 1);
    }

    // Fixed-step update; input is handled directly in event handlers.
    function update(_g) {
      _g.frame++;
    }

    // ------------------------------------------------------------------
    // Canvas rendering
    // ------------------------------------------------------------------

    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    const MONO = '"Courier New", Courier, monospace';

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 190, 90, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      const cy = HUD_H / 2 + 1;
      ctx.font = 'bold 12px ' + MONO;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd27a';
      ctx.fillText(tk('level') + ' ' + g.level, 14, cy);

      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('moves') + ' ' + g.moves, 170, cy);

      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('par') + ' ' + g.par, 340, cy);

      const b = g.best[g.level];
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('best') + ' ' + (b === undefined ? '-' : b), W - 14, cy);
    }

    function drawBoard(ctx, g) {
      const n = g.n;
      const cell = g.cell;
      const gw = n * cell;
      const pad = 16;

      // Subtle panel frame around the grid.
      ctx.fillStyle = '#0b1020';
      rr(ctx, g.gx - pad, g.gy - pad, gw + pad * 2, gw + pad * 2, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 190, 90, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Solved: a wave of glow sweeps diagonally across the grid.
      let wave = -1;
      if (g.state === 'solved') {
        wave = ((g.frame - g.solveFrame) / 40) * (2 * n);
      }

      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const idx = y * n + x;
          const cx = g.gx + x * cell;
          const cy = g.gy + y * cell;
          const inset = 7;
          const rx = cx + inset;
          const ry = cy + inset;
          const rw = cell - inset * 2;
          const on = g.cells[idx] === 1;

          // 0.25s brightness pulse on freshly toggled cells.
          const age = g.frame - g.pulse[idx];
          const pulse = age >= 0 && age < 15 ? 1 - age / 15 : 0;

          let waveGlow = 0;
          if (wave >= 0) {
            const d = wave - (x + y);
            if (d >= 0 && d < 2.5) waveGlow = 1 - d / 2.5;
          }

          if (on) {
            // Warm amber radial glow with a bright core.
            const mx = cx + cell / 2;
            const my = cy + cell / 2;
            const grad = ctx.createRadialGradient(mx, my, 2, mx, my, cell * 0.62);
            grad.addColorStop(0, '#fff3d0');
            grad.addColorStop(0.25, '#ffc860');
            grad.addColorStop(0.6, 'rgba(255, 140, 30, 0.55)');
            grad.addColorStop(1, 'rgba(255, 120, 20, 0)');
            ctx.fillStyle = grad;
            rr(ctx, rx, ry, rw, rw, 10);
            ctx.fill();
            ctx.fillStyle = '#fff8e8';
            ctx.beginPath();
            ctx.arc(mx, my, cell * 0.13, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Dark slate with a faint rim.
            ctx.fillStyle = '#151d30';
            rr(ctx, rx, ry, rw, rw, 10);
            ctx.fill();
            ctx.strokeStyle = 'rgba(140, 165, 210, 0.18)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          if (pulse > 0) {
            ctx.fillStyle = 'rgba(255, 220, 150, ' + (0.45 * pulse).toFixed(3) + ')';
            rr(ctx, rx, ry, rw, rw, 10);
            ctx.fill();
          }
          if (waveGlow > 0) {
            ctx.fillStyle = 'rgba(255, 200, 110, ' + (0.5 * waveGlow).toFixed(3) + ')';
            rr(ctx, rx, ry, rw, rw, 10);
            ctx.fill();
          }
        }
      }

      // Keyboard cursor: amber outline on the selected cell.
      if (g.state === 'playing') {
        const cx = g.gx + g.cursor.x * cell;
        const cy = g.gy + g.cursor.y * cell;
        const a = 0.65 + 0.35 * Math.sin(g.frame * 0.15);
        ctx.strokeStyle = 'rgba(255, 190, 80, ' + a.toFixed(3) + ')';
        ctx.lineWidth = 3;
        rr(ctx, cx + 3, cy + 3, cell - 6, cell - 6, 12);
        ctx.stroke();
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 34px ' + MONO;
      ctx.fillText(tk('title'), W / 2, 220);

      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px ' + MONO;
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        280,
      );

      if (blinkOn(g)) {
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 15px ' + MONO;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          380,
        );
      }
    }

    function drawSolved(ctx, g) {
      const t = g.frame - g.solveFrame;
      if (t < 55) return; // glow wave still sweeping the board

      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 30px ' + MONO;
      ctx.fillText(tk('solved'), W / 2, 200);

      ctx.fillStyle = '#e8eefc';
      ctx.font = '14px ' + MONO;
      ctx.fillText(
        tk('moves') + ' ' + g.moves + '   ·   ' + tk('level') + ' ' + g.level,
        W / 2,
        255,
      );

      const b = g.best[g.level];
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px ' + MONO;
      ctx.fillText(tk('best') + ' ' + (b === undefined ? g.moves : b), W / 2, 290);

      if (g.perfect) {
        const s = 1 + 0.08 * Math.sin(g.frame * 0.2);
        ctx.save();
        ctx.translate(W / 2, 345);
        ctx.scale(s, s);
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 20px ' + MONO;
        ctx.fillText(tk('perfect'), 0, 0);
        ctx.restore();
      }

      if (blinkOn(g)) {
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 15px ' + MONO;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          430,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'solved') drawSolved(ctx, g);
    }

    // ------------------------------------------------------------------
    // React panel components
    // ------------------------------------------------------------------

    // Left-nav icon: a dark tile with a 3x3 grid of glowing dots.
    function LightsOutIcon() {
      const on = [
        [32, 16],
        [16, 32],
        [32, 32],
        [48, 48],
      ];
      const off = [
        [16, 16],
        [48, 16],
        [48, 32],
        [16, 48],
        [32, 48],
      ];
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: '1em',
          height: '1em',
          'aria-hidden': 'true',
          style: { display: 'block' },
        },
        h('defs', null,
          h('radialGradient', { id: 'lo-glow', cx: '50%', cy: '50%', r: '50%' },
            h('stop', { offset: '0%', stopColor: '#fff3d0' }),
            h('stop', { offset: '45%', stopColor: '#ffc860' }),
            h('stop', { offset: '100%', stopColor: 'rgba(255,140,30,0)' }),
          ),
        ),
        h('rect', {
          x: 2, y: 2, width: 60, height: 60, rx: 10,
          fill: '#0b1020', stroke: 'rgba(255, 190, 90, 0.4)', 'stroke-width': 2,
        }),
        ...on.map(([x, y]) =>
          h('g', { key: 'on' + x + '-' + y },
            h('circle', { cx: x, cy: y, r: 10, fill: 'url(#lo-glow)' }),
            h('circle', { cx: x, cy: y, r: 4, fill: '#fff8e8' }),
          ),
        ),
        ...off.map(([x, y]) =>
          h('circle', {
            key: 'off' + x + '-' + y,
            cx: x, cy: y, r: 5,
            fill: '#1c2438', stroke: 'rgba(140, 165, 210, 0.25)', 'stroke-width': 1,
          }),
        ),
      );
    }

    function LightsOutGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const gameRef = useRef(null);
      // Touch device auto-detection: wording variants only
      // (tap input model unchanged, multi-touch works natively).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();
        gameRef.current = g;

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          const vw = rect.width > 0 ? rect.width - 16 : W;
          const vh = rect.height > 0 ? rect.height - 16 : H;
          const scale = Math.min(
            Math.max(10, vw) / W,
            Math.max(10, vh) / H,
          );
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(W * scale * dpr);
          canvas.height = Math.round(H * scale * dpr);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        const loop = (now) => {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0;
          draw(ctx, g);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        // Pointer: click/tap toggles a cell; menus advance on click.
        const onPointerDown = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = ((e.clientX - rect.left) / rect.width) * W;
          const y = ((e.clientY - rect.top) / rect.height) * H;
          if (g.state === 'menu') {
            startLevel(g, 1);
            return;
          }
          if (g.state === 'solved') {
            advance(g);
            return;
          }
          const cx = Math.floor((x - g.gx) / g.cell);
          const cy = Math.floor((y - g.gy) / g.cell);
          if (cx < 0 || cy < 0 || cx >= g.n || cy >= g.n) return;
          g.cursor.x = cx;
          g.cursor.y = cy;
          toggleAt(g, cy * g.n + cx);
        };
        canvas.addEventListener('pointerdown', onPointerDown);

        // Keyboard: arrows move the cursor, Space/Enter toggles (and
        // starts/advances on menus), R restarts the same scramble.
        const GAME_KEYS = new Set([
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'Enter',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (
            e.code === 'ArrowUp' ||
            e.code === 'ArrowDown' ||
            e.code === 'ArrowLeft' ||
            e.code === 'ArrowRight'
          ) {
            if (g.state !== 'playing') return;
            if (e.code === 'ArrowUp' && g.cursor.y > 0) g.cursor.y--;
            else if (e.code === 'ArrowDown' && g.cursor.y < g.n - 1) g.cursor.y++;
            else if (e.code === 'ArrowLeft' && g.cursor.x > 0) g.cursor.x--;
            else if (e.code === 'ArrowRight' && g.cursor.x < g.n - 1) g.cursor.x++;
            return;
          }
          if (e.code === 'KeyR') {
            if (g.state === 'playing' || g.state === 'solved') restart(g);
            return;
          }
          // Enter / Space.
          if (g.state === 'playing') {
            toggleAt(g, g.cursor.y * g.n + g.cursor.x);
          } else if (g.state === 'menu') {
            startLevel(g, 1);
          } else {
            advance(g);
          }
        };
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
          gameRef.current = null;
        };
      }, []);

      const t = props.t || ((key) => DICTS.en[key] || key);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            background: 'var(--dsw-alias-bg-layer-1, #0d1117)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, #21262d)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 14,
                fontWeight: 600,
                color: 'var(--dsw-alias-label-secondary, #8b949e)',
              },
            },
            t('title'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary, #8b949e)',
                opacity: 0.8,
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
              flex: '1 1 auto',
              minWidth: 0,
              minHeight: 0,
              position: 'relative',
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
              background: '#05080f',
              borderRadius: 4,
              touchAction: 'none',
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
          'lights-out: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 55,
              locale: NS,
              label: () => t('panel.label'),
            },
            LightsOutIcon,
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
            LightsOutGame,
          ),
        );
      },
    };
  },
});