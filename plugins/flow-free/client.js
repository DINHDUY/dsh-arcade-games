// Flow Free — a client panel plugin: connect matching color pairs with
// pipes and fill the whole board. Everything (puzzle generation, game
// loop, rendering, pointer + keyboard input) runs in the browser; the
// host side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 59) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/flow-free',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'flow-free.panel';
    const PANEL_ID = 'flow-free';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both dictionaries carry the same
    // key set.
    const DICTS = {
      en: {
        'panel.label': 'Flow Free',
        title: 'Flow Free',
        controls: 'Drag between dots · Arrows + Space · R restart · N next',
        controlsTouch: 'Drag between dots · Tap menus to continue · R restart · N next',
        level: 'LEVEL',
        moves: 'MOVES',
        connected: 'CONNECTED',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER FOR NEXT LEVEL',
        pressStartTouch: 'TAP FOR NEXT LEVEL',
      },

      zh: {
        'panel.label': '连通管道',
        title: '连通管道',
        controls: '拖动连接同色圆点 · 方向键 + 空格 · R 重开 · N 下一关',
        controlsTouch: '拖动连接同色圆点 · 点击菜单继续 · R 重开 · N 下一关',
        level: '关卡',
        moves: '步数',
        connected: '已连接',
        youWin: '通关成功！',
        gameOver: '游戏结束',
        pressStart: '按回车键进入下一关',
        pressStartTouch: '点击进入下一关',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: drag-to-draw pipes and tap-anywhere menu/win
    // overlays are pointer-native. The wave adds one multi-touch
    // guard: only the finger that started a drag steers it (later
    // fingers are ignored until it lifts), plus wording variants.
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
    // Board geometry. Logical canvas is 640x700; a 46px HUD strip sits
    // on top and the grid is centered in the remaining space. Cell size
    // scales with the board: 5x5 -> 88, 6x6 -> 74, 7x7 -> 64.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const HUD_H = 46;

    // Seven distinct, high-contrast hues. Each entry carries the main
    // pipe color, a brighter variant for completed pipes, and a light
    // variant for the inner core stripe / highlights.
    const PALETTE = [
      { main: '#ff4d5a', bright: '#ff7b84', light: '#ffb9be' }, // red
      { main: '#ff9838', bright: '#ffad60', light: '#ffd2a6' }, // orange
      { main: '#ffd93e', bright: '#ffe173', light: '#ffedb0' }, // yellow
      { main: '#3ddc68', bright: '#6ae485', light: '#b0f2c1' }, // green
      { main: '#38d6e0', bright: '#63dfe8', light: '#adf0f4' }, // cyan
      { main: '#4d8dff', bright: '#79a9ff', light: '#bcd4ff' }, // blue
      { main: '#e05df0', bright: '#e884f4', light: '#f5c6fa' }, // magenta
    ];

    function cellSizeFor(rows) {
      if (rows <= 5) return 88;
      if (rows === 6) return 74;
      return 64;
    }

    // Level table: L1 5x5 with 3 pairs, L2 6x6 with 4, L3 7x7 with 5,
    // L4+ 7x7 with 6-7 pairs (capped at 7 colors).
    function levelConfig(level) {
      const rows = level <= 1 ? 5 : level === 2 ? 6 : 7;
      const pairs =
        level <= 1 ? 3 : level === 2 ? 4 : Math.min(7, level + 2);
      return { rows, cols: rows, pairs };
    }

    function cellKey(x, y) {
      return x + ',' + y;
    }

    function neighborsOf(x, y, rows, cols) {
      const out = [];
      if (x > 0) out.push({ x: x - 1, y });
      if (x < cols - 1) out.push({ x: x + 1, y });
      if (y > 0) out.push({ x, y: y - 1 });
      if (y < rows - 1) out.push({ x, y: y + 1 });
      return out;
    }

    // ------------------------------------------------------------------
    // Puzzle generation. A random Hamiltonian walk covers every cell of
    // the board; splitting that walk into K segments (each >= 2 cells)
    // yields K color pairs whose endpoint dots are the segment ends.
    // Because the walk is a full cover, a solution always exists that
    // also fills the board.
    // ------------------------------------------------------------------

    // Number of unvisited neighbors of a cell — Warnsdorff-style
    // ordering keeps the randomized DFS from backtracking deeply.
    function onwardDegree(n, visited, rows, cols) {
      let d = 0;
      for (const m of neighborsOf(n.x, n.y, rows, cols)) {
        if (!visited.has(cellKey(m.x, m.y))) d++;
      }
      return d;
    }

    function hamiltonianPath(rows, cols) {
      const total = rows * cols;
      for (let attempt = 0; attempt < 30; attempt++) {
        const visited = new Set();
        const path = [];
        let budget = 20000; // safety valve against pathological runs
        const dfs = (x, y) => {
          if (budget-- <= 0) return false;
          visited.add(cellKey(x, y));
          path.push({ x, y });
          if (path.length === total) return true;
          const nbs = [];
          for (const n of neighborsOf(x, y, rows, cols)) {
            if (!visited.has(cellKey(n.x, n.y))) nbs.push(n);
          }
          nbs.sort(
            (a, b) =>
              onwardDegree(a, visited, rows, cols) -
                onwardDegree(b, visited, rows, cols) ||
              Math.random() - 0.5,
          );
          for (const n of nbs) {
            if (dfs(n.x, n.y)) return true;
          }
          visited.delete(cellKey(x, y));
          path.pop();
          return false;
        };
        const sx = Math.floor(Math.random() * cols);
        const sy = Math.floor(Math.random() * rows);
        if (dfs(sx, sy)) return path;
      }
      // Deterministic fallback: a boustrophedon (zigzag) walk, which is
      // Hamiltonian by construction. Practically unreachable.
      const p = [];
      for (let y = 0; y < rows; y++) {
        for (let i = 0; i < cols; i++) {
          p.push({ x: y % 2 === 0 ? i : cols - 1 - i, y });
        }
      }
      return p;
    }

    // Split a walk into K contiguous segments, each at least 2 cells.
    function splitIntoSegments(path, K) {
      const N = path.length;
      const bounds = [0];
      for (let i = 1; i < K; i++) {
        const lo = bounds[i - 1] + 2;
        const hi = N - 2 * (K - i);
        if (lo > hi) return null;
        bounds.push(lo + Math.floor(Math.random() * (hi - lo + 1)));
      }
      bounds.push(N);
      const segs = [];
      for (let i = 0; i < K; i++) {
        segs.push(path.slice(bounds[i], bounds[i + 1]));
      }
      return segs;
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | win
        frame: 0,
        level: 1,
        moves: 0,
        rows: 5,
        cols: 5,
        cell: 88,
        ox: 0,
        oy: 0,
        pairs: [], // [{ a: {x,y}, b: {x,y} }, ...] endpoint dots per color
        epColor: new Map(), // cellKey -> color index of the endpoint dot
        pipes: [], // per color: [{x,y}, ...] drawn path
        locked: [], // per color: bool, both endpoints connected
        pulse: [], // per color: frame of the completion pulse, -1 none
        drawing: null, // { color, anchor: {x,y}, mode: 'pointer'|'key' }
        drawingPid: null, // pointerId steering the active pointer drag
        cursor: { x: 0, y: 0 },
      };
      loadLevel(g, 1);
      return g;
    }

    function loadLevel(g, level) {
      const cfg = levelConfig(level);
      g.level = level;
      g.rows = cfg.rows;
      g.cols = cfg.cols;
      g.cell = cellSizeFor(cfg.rows);
      g.ox = Math.round((W - cfg.cols * g.cell) / 2);
      g.oy = Math.round(HUD_H + (H - HUD_H - cfg.rows * g.cell) / 2);
      const path = hamiltonianPath(cfg.rows, cfg.cols);
      let segs = null;
      for (let i = 0; i < 50 && !segs; i++) {
        segs = splitIntoSegments(path, cfg.pairs);
      }
      if (!segs) {
        // Belt-and-braces fallback: even split (never triggers for the
        // level table, but keeps the generator total).
        segs = [];
        const base = Math.floor(path.length / cfg.pairs);
        let idx = 0;
        for (let i = 0; i < cfg.pairs; i++) {
          const len =
            i === cfg.pairs - 1 ? path.length - idx : base;
          segs.push(path.slice(idx, idx + len));
          idx += len;
        }
      }
      g.pairs = segs.map((s) => ({ a: s[0], b: s[s.length - 1] }));
      g.epColor = new Map();
      g.pairs.forEach((p, c) => {
        g.epColor.set(cellKey(p.a.x, p.a.y), c);
        g.epColor.set(cellKey(p.b.x, p.b.y), c);
      });
      resetPipes(g);
    }

    function resetPipes(g) {
      g.moves = 0;
      g.pipes = g.pairs.map(() => []);
      g.locked = g.pairs.map(() => false);
      g.pulse = g.pairs.map(() => -1);
      g.drawing = null;
      g.cursor = { x: 0, y: 0 };
    }

    function startGame(g) {
      g.state = 'playing';
    }

    function nextLevel(g) {
      loadLevel(g, g.level + 1);
      g.state = 'playing';
    }

    function restartLevel(g) {
      resetPipes(g);
      g.state = 'playing';
    }

    function connectedCount(g) {
      let n = 0;
      for (const l of g.locked) if (l) n++;
      return n;
    }

    function indexOfCell(path, x, y) {
      for (let i = 0; i < path.length; i++) {
        if (path[i].x === x && path[i].y === y) return i;
      }
      return -1;
    }

    function pipeColorAt(g, x, y) {
      for (let c = 0; c < g.pipes.length; c++) {
        if (indexOfCell(g.pipes[c], x, y) >= 0) return c;
      }
      return -1;
    }

    function endpointColorAt(g, x, y) {
      const c = g.epColor.get(cellKey(x, y));
      return c === undefined ? -1 : c;
    }

    // ------------------------------------------------------------------
    // Drawing mechanics. A drag starts on an endpoint dot (fresh pipe)
    // or on a cell of an existing pipe (truncate the tail and continue).
    // Steps are strictly orthogonal; dragging back over the path
    // truncates it; stepping onto another color's pipe cuts that pipe
    // at the intersection; stepping onto the matching endpoint locks
    // the connection.
    // ------------------------------------------------------------------
    function beginDraw(g, c, cell, mode) {
      g.locked[c] = false;
      g.pipes[c] = [{ x: cell.x, y: cell.y }];
      g.drawing = { color: c, anchor: { x: cell.x, y: cell.y }, mode };
      g.cursor = { x: cell.x, y: cell.y };
    }

    function grabPipeCell(g, c, cell, mode) {
      const idx = indexOfCell(g.pipes[c], cell.x, cell.y);
      if (idx < 0) return false;
      g.locked[c] = false;
      g.pipes[c] = g.pipes[c].slice(0, idx + 1);
      g.drawing = {
        color: c,
        anchor: { x: g.pipes[c][0].x, y: g.pipes[c][0].y },
        mode,
      };
      g.cursor = { x: cell.x, y: cell.y };
      return true;
    }

    function completeConnection(g, c) {
      g.locked[c] = true;
      g.pulse[c] = g.frame;
      g.moves++;
      g.drawing = null;
      checkWin(g);
    }

    // Try to move the active drawing head onto cell n. Returns:
    //   'done' — the connection completed; the drag should end
    //   true   — the head moved (or the path was truncated)
    //   false  — the move is illegal
    function stepTo(g, n) {
      const d = g.drawing;
      if (!d) return false;
      const path = g.pipes[d.color];
      const head = path[path.length - 1];
      if (n.x === head.x && n.y === head.y) return true;
      // Dragging back over the previous cell truncates the path.
      if (path.length >= 2) {
        const prev = path[path.length - 2];
        if (n.x === prev.x && n.y === prev.y) {
          path.pop();
          return true;
        }
      }
      // Endpoint dots.
      const ep = endpointColorAt(g, n.x, n.y);
      if (ep >= 0) {
        if (ep !== d.color) return false; // another color's dot: illegal
        const pr = g.pairs[d.color];
        const isAnchor =
          n.x === d.anchor.x && n.y === d.anchor.y;
        const isTarget =
          (n.x === pr.a.x && n.y === pr.a.y) ||
          (n.x === pr.b.x && n.y === pr.b.y);
        if (isTarget && !isAnchor) {
          path.push({ x: n.x, y: n.y });
          completeConnection(g, d.color);
          return 'done';
        }
        return false; // looping back onto the start dot is illegal
      }
      // Own pipe elsewhere: blocked (no self-crossing).
      if (indexOfCell(path, n.x, n.y) >= 0) return false;
      // Another color's pipe: cut it at the intersection.
      for (let c = 0; c < g.pipes.length; c++) {
        if (c === d.color) continue;
        const i = indexOfCell(g.pipes[c], n.x, n.y);
        if (i >= 0) {
          g.pipes[c] = g.pipes[c].slice(0, i);
          if (g.locked[c]) g.locked[c] = false;
          g.moves++; // a truncation event counts as a move
          break;
        }
      }
      path.push({ x: n.x, y: n.y });
      return true;
    }

    // Move the pointer-drawing head toward a target cell. Diagonal
    // pointer motion snaps to the dominant axis, one cell at a time.
    function dragTo(g, tx, ty) {
      let guard = 0;
      while (g.drawing && guard++ < 16) {
        const path = g.pipes[g.drawing.color];
        const head = path[path.length - 1];
        if (head.x === tx && head.y === ty) return;
        const dx = tx - head.x;
        const dy = ty - head.y;
        let sx = 0;
        let sy = 0;
        if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) sx = Math.sign(dx);
        else if (dy !== 0) sy = Math.sign(dy);
        else return;
        const n = { x: head.x + sx, y: head.y + sy };
        if (n.x < 0 || n.y < 0 || n.x >= g.cols || n.y >= g.rows) return;
        const r = stepTo(g, n);
        if (r === 'done') return;
        if (!r) return;
      }
    }

    // Win: every pair connected AND every cell covered by a pipe.
    function checkWin(g) {
      if (g.state !== 'playing') return;
      for (const l of g.locked) if (!l) return;
      const covered = new Set();
      for (const p of g.pipes) {
        for (const c of p) covered.add(cellKey(c.x, c.y));
      }
      if (covered.size === g.rows * g.cols) {
        g.state = 'win';
        g.drawing = null;
      }
    }

    // ------------------------------------------------------------------
    // Keyboard input handlers (shared by the component's key listener).
    // ------------------------------------------------------------------
    const DIR_CODES = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
    };

    function onArrow(g, dir) {
      if (g.drawing && g.drawing.mode === 'key') {
        // While keyboard-drawing, arrows extend the path from the head.
        const path = g.pipes[g.drawing.color];
        const head = path[path.length - 1];
        const n = { x: head.x + dir.x, y: head.y + dir.y };
        if (n.x >= 0 && n.y >= 0 && n.x < g.cols && n.y < g.rows) {
          stepTo(g, n);
        }
        const p2 = g.pipes[g.drawing.color];
        const h2 = p2[p2.length - 1];
        g.cursor = { x: h2.x, y: h2.y };
        return;
      }
      g.cursor.x = Math.max(0, Math.min(g.cols - 1, g.cursor.x + dir.x));
      g.cursor.y = Math.max(0, Math.min(g.rows - 1, g.cursor.y + dir.y));
    }

    function onSpace(g) {
      if (g.drawing) {
        // Space on the matching endpoint completes the connection.
        if (g.drawing.mode !== 'key') return;
        const path = g.pipes[g.drawing.color];
        const head = path[path.length - 1];
        const ep = endpointColorAt(g, head.x, head.y);
        if (ep === g.drawing.color) {
          const pr = g.pairs[ep];
          const isAnchor =
            head.x === g.drawing.anchor.x && head.y === g.drawing.anchor.y;
          const isTarget =
            (head.x === pr.a.x && head.y === pr.a.y) ||
            (head.x === pr.b.x && head.y === pr.b.y);
          if (isTarget && !isAnchor) completeConnection(g, ep);
        }
        return;
      }
      // Start drawing from the cursor cell: an endpoint dot, or a cell
      // of an existing pipe (truncating its tail).
      const c = endpointColorAt(g, g.cursor.x, g.cursor.y);
      if (c >= 0) {
        beginDraw(g, c, g.cursor, 'key');
        return;
      }
      const pc = pipeColorAt(g, g.cursor.x, g.cursor.y);
      if (pc >= 0) grabPipeCell(g, pc, g.cursor, 'key');
    }

    function update(g) {
      g.frame++;
    }

    // ------------------------------------------------------------------
    // Rendering.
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

    function withAlpha(hex, a) {
      const r = parseInt(hex.slice(1, 3), 16);
      const gg = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return 'rgba(' + r + ', ' + gg + ', ' + b + ', ' + a + ')';
    }

    function cellCenter(g, x, y) {
      return {
        cx: g.ox + x * g.cell + g.cell / 2,
        cy: g.oy + y * g.cell + g.cell / 2,
      };
    }

    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawBoard(ctx, g) {
      const bw = g.cols * g.cell;
      const bh = g.rows * g.cell;
      // Board backdrop.
      ctx.fillStyle = '#101830';
      rr(ctx, g.ox - 6, g.oy - 6, bw + 12, bh + 12, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.25)';
      ctx.lineWidth = 1;
      rr(ctx, g.ox - 6.5, g.oy - 6.5, bw + 13, bh + 13, 10);
      ctx.stroke();
      // Faint grid lines.
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.10)';
      ctx.beginPath();
      for (let i = 1; i < g.cols; i++) {
        const x = g.ox + i * g.cell + 0.5;
        ctx.moveTo(x, g.oy);
        ctx.lineTo(x, g.oy + bh);
      }
      for (let j = 1; j < g.rows; j++) {
        const y = g.oy + j * g.cell + 0.5;
        ctx.moveTo(g.ox, y);
        ctx.lineTo(g.ox + bw, y);
      }
      ctx.stroke();
    }

    function drawPipes(ctx, g) {
      const lw = g.cell * 0.58;
      for (let c = 0; c < g.pipes.length; c++) {
        const path = g.pipes[c];
        if (!path.length) continue;
        const col = PALETTE[c % PALETTE.length];
        const done = g.locked[c];
        // Completion pulse: an expanding ring at both endpoint dots.
        if (g.pulse[c] >= 0) {
          const t = (g.frame - g.pulse[c]) / 45;
          if (t < 1) {
            const pr = g.pairs[c];
            for (const p of [pr.a, pr.b]) {
              const { cx, cy } = cellCenter(g, p.x, p.y);
              ctx.strokeStyle = withAlpha(col.light, 0.6 * (1 - t));
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(cx, cy, g.cell * (0.32 + 0.25 * t), 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
        if (path.length === 1) {
          const { cx, cy } = cellCenter(g, path[0].x, path[0].y);
          ctx.fillStyle = col.main;
          ctx.beginPath();
          ctx.arc(cx, cy, lw / 2, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = done ? col.bright : col.main;
        ctx.lineWidth = lw;
        ctx.beginPath();
        for (let i = 0; i < path.length; i++) {
          const { cx, cy } = cellCenter(g, path[i].x, path[i].y);
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
        ctx.stroke();
        // Lighter core stripe down the middle of the pipe.
        ctx.strokeStyle = col.light;
        ctx.lineWidth = lw * 0.38;
        ctx.globalAlpha = 0.55;
        ctx.stroke(); // re-strokes the same path
        ctx.globalAlpha = 1;
      }
    }

    function drawEndpoints(ctx, g) {
      const s = g.cell * 0.6;
      for (let c = 0; c < g.pairs.length; c++) {
        const col = PALETTE[c % PALETTE.length];
        const pr = g.pairs[c];
        const done = g.locked[c];
        for (const p of [pr.a, pr.b]) {
          const { cx, cy } = cellCenter(g, p.x, p.y);
          // Rounded-square dot.
          ctx.fillStyle = done ? col.bright : col.main;
          rr(ctx, cx - s / 2, cy - s / 2, s, s, s * 0.3);
          ctx.fill();
          // Inner highlight.
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.arc(cx - s * 0.18, cy - s * 0.18, s * 0.14, 0, Math.PI * 2);
          ctx.fill();
          if (done) {
            // Completed connections get a soft glow ring.
            ctx.strokeStyle = withAlpha(col.light, 0.8);
            ctx.lineWidth = 2;
            rr(ctx, cx - s / 2 - 2.5, cy - s / 2 - 2.5, s + 5, s + 5, s * 0.32);
            ctx.stroke();
          }
        }
      }
    }

    function drawCursor(ctx, g) {
      if (g.state !== 'playing') return;
      const { cx, cy } = cellCenter(g, g.cursor.x, g.cursor.y);
      const s = g.cell * 0.82;
      ctx.strokeStyle = 'rgba(232, 238, 252, 0.75)';
      ctx.lineWidth = 2;
      rr(ctx, cx - s / 2, cy - s / 2, s, s, 6);
      ctx.stroke();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + g.level, 14, cy);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(
        tk('connected') + ' ' + connectedCount(g) + '/' + g.pairs.length,
        W - 14,
        cy,
      );
    }

    function drawOverlay(ctx, g, title, titleColor, lines) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = titleColor;
      ctx.font = 'bold 34px "Courier New", Courier, monospace';
      ctx.fillText(title, W / 2, H / 2 - 70);
      ctx.font = '13px "Courier New", Courier, monospace';
      let y = H / 2 - 10;
      for (const line of lines) {
        ctx.fillStyle = '#9fb3d1';
        ctx.fillText(line, W / 2, y);
        y += 30;
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 15px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          y + 24,
        );
      }
    }

    function drawMenu(ctx, g) {
      drawOverlay(ctx, g, tk('title').toUpperCase(), '#63dfe8', [
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
      ]);
    }

    function drawWin(ctx, g) {
      drawOverlay(
        ctx,
        g,
        tk('youWin'),
        '#8bff5e',
        [tk('level') + ' ' + g.level + '  ·  ' + tk('moves') + ' ' + g.moves],
      );
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0d1322';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawPipes(ctx, g);
      drawEndpoints(ctx, g);
      drawCursor(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win') drawWin(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile, faint grid, two colored dots
    // joined by a curved pipe.
    // ------------------------------------------------------------------
    function FlowFreeIcon(props) {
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
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(125, 155, 255, 0.35)',
          strokeWidth: 2,
        }),
        // Faint grid.
        h('path', {
          d: 'M14 8 V56 M26 8 V56 M38 8 V56 M50 8 V56 M8 14 H56 M8 26 H56 M8 38 H56 M8 50 H56',
          stroke: 'rgba(125, 150, 190, 0.18)',
          strokeWidth: 1,
          fill: 'none',
        }),
        // Curved pipe (outer + lighter core).
        h('path', {
          d: 'M16 44 C 16 24, 32 20, 44 20',
          fill: 'none',
          stroke: '#38d6e0',
          strokeWidth: 7,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M16 44 C 16 24, 32 20, 44 20',
          fill: 'none',
          stroke: 'rgba(255, 255, 255, 0.35)',
          strokeWidth: 2.5,
          strokeLinecap: 'round',
        }),
        // Endpoint dots with inner highlights.
        h('rect', { x: 10, y: 38, width: 12, height: 12, rx: 4, fill: '#38d6e0' }),
        h('circle', { cx: 13.5, cy: 41.5, r: 2, fill: 'rgba(255, 255, 255, 0.7)' }),
        h('rect', { x: 38, y: 14, width: 12, height: 12, rx: 4, fill: '#e05df0' }),
        h('circle', { cx: 41.5, cy: 17.5, r: 2, fill: 'rgba(255, 255, 255, 0.7)' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas with pointer and
    // keyboard input.
    // ------------------------------------------------------------------
    function FlowFreeGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + the
      // one-finger-at-a-time drag guard (input model unchanged).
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

        // Map a pointer event to a board cell (or null when outside).
        function eventCell(e) {
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          const lx = (e.clientX - rect.left) * (W / rect.width);
          const ly = (e.clientY - rect.top) * (H / rect.height);
          const x = Math.floor((lx - g.ox) / g.cell);
          const y = Math.floor((ly - g.oy) / g.cell);
          if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) return null;
          return { x, y };
        }

        // Pointer input: drag from an endpoint dot or an existing pipe
        // cell of that color. All pointer events are preventDefault'ed
        // and touch-action is disabled so the page never scrolls.
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state === 'menu') {
            startGame(g);
            return;
          }
          if (g.state === 'win') {
            nextLevel(g);
            return;
          }
          const cell = eventCell(e);
          if (!cell) return;
          // One pointer draws at a time: while a pointer drag is
          // active, additional fingers are ignored (multi-touch
          // safe — the steering finger keeps its drag).
          if (g.drawing && g.drawing.mode === 'pointer') return;
          let started = false;
          const ep = endpointColorAt(g, cell.x, cell.y);
          if (ep >= 0) {
            beginDraw(g, ep, cell, 'pointer');
            started = true;
          } else {
            const pc = pipeColorAt(g, cell.x, cell.y);
            if (pc >= 0) {
              grabPipeCell(g, pc, cell, 'pointer');
              started = true;
            }
          }
          if (started) {
            g.drawingPid = e.pointerId;
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch {
              // Capture unsupported; drag still works via move events.
            }
          }
        };

        const onPointerMove = (e) => {
          if (
            !g.drawing ||
            g.drawing.mode !== 'pointer' ||
            e.pointerId !== g.drawingPid
          ) {
            return;
          }
          e.preventDefault();
          const cell = eventCell(e);
          if (!cell) return;
          dragTo(g, cell.x, cell.y);
        };

        const onPointerUp = (e) => {
          if (
            !g.drawing ||
            g.drawing.mode !== 'pointer' ||
            e.pointerId !== g.drawingPid
          ) {
            return;
          }
          e.preventDefault();
          g.drawing = null;
          g.drawingPid = null;
          try {
            canvas.releasePointerCapture(e.pointerId);
          } catch {
            // Already released or unsupported.
          }
        };

        // Keyboard input: arrows move the cursor (and extend the path
        // while keyboard-drawing), Space starts/completes drawing, R
        // restarts the level, N advances after a win, Enter/Space start
        // and advance on the menus. Game keys are preventDefault'ed so
        // the page never scrolls while playing.
        const GAME_KEYS = new Set([
          ...Object.keys(DIR_CODES),
          'Space',
          'Enter',
          'KeyR',
          'KeyN',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && !DIR_CODES[e.code]) return;
          const dir = DIR_CODES[e.code];
          if (g.state === 'menu') {
            if (e.code === 'Enter' || e.code === 'Space') startGame(g);
            return;
          }
          if (g.state === 'win') {
            if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyN') {
              nextLevel(g);
            } else if (e.code === 'KeyR') {
              restartLevel(g);
            }
            return;
          }
          // playing
          if (e.code === 'KeyR') {
            restartLevel(g);
            return;
          }
          if (dir) onArrow(g, dir);
          else if (e.code === 'Space') onSpace(g);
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
          vw = 640;
          vh = 700;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerUp);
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
            touchUIFlag ? t('controlsTouch') : t('controls'),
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
              background: '#0d1322',
              borderRadius: 4,
              touchAction: 'none',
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
          'flow-free: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 59,
              locale: NS,
              label: () => t('panel.label'),
            },
            FlowFreeIcon,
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
            FlowFreeGame,
          ),
        );
      },
    };
  },
});