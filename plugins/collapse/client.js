// Collapse — a client panel plugin: a SameGame-style block-clearing puzzle
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle is a
// stub. Left-nav entry (sidebar.panellist, order 62) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/collapse',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'collapse.panel';
    const PANEL_ID = 'collapse';

    // Locale dictionaries for the built-in locales we ship. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Collapse',
        title: 'Collapse',
        controls:
          'Click: clear group · Arrows: move · Space/Enter: clear · R: new board',
        controlsTouch: 'Tap: clear group · Arrows: move · Space/Enter: clear · R: new board',
        score: 'SCORE',
        best: 'BEST',
        groups: 'GROUPS',
        youWin: 'YOU WIN',
        cleared: 'BOARD CLEARED +2000',
        gameOver: 'NO MOVES LEFT',
        pressStart: 'PRESS ENTER FOR A NEW BOARD',
        pressStartTouch: 'TAP FOR A NEW BOARD',
      },

      zh: {
        'panel.label': '爆破方块',
        title: '爆破方块',
        controls: '点击：消除同色组 · 方向键：移动 · 空格/回车：消除 · R：新棋盘',
        controlsTouch: '点按：消除同色组 · 方向键：移动 · 空格/回车：消除 · R：新棋盘',
        score: '分数',
        best: '最高分',
        groups: '组数',
        youWin: '通关！',
        cleared: '清空棋盘 +2000',
        gameOver: '无可消除',
        pressStart: '按回车键开始新棋盘',
        pressStartTouch: '点击开始新棋盘',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: tap-to-clear groups and tap-anywhere restart
    // are pointer-native, and each tap is an independent action
    // (phase-gated), so multi-touch needs no ownership changes.
    // The wave adds wording variants only. Auto-detected via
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
    // Board geometry / palette constants.
    // ------------------------------------------------------------------
    const COLS = 12;
    const ROWS = 10;
    const CELL = 52;
    const W = 640;
    const H = 700;
    const HUD_H = 100;
    const BOARD_W = COLS * CELL; // 624
    const BOARD_H = ROWS * CELL; // 520
    const BOARD_X = Math.round((W - BOARD_W) / 2); // 8
    const BOARD_Y = HUD_H + Math.round((H - HUD_H - BOARD_H) / 2); // 140
    const PHASE_FRAMES = 10; // gravity / compact animation length
    const WIN_BONUS = 2000;
    const POP_FRAMES = 45;

    // Five block colors, each with a distinct inner glyph for colorblind
    // clarity: dot, bar, ring, cross, triangle.
    const COLORS = [
      { fill: '#ff4d5a', light: '#ff8890', glyph: 'dot' },
      { fill: '#ffb020', light: '#ffd070', glyph: 'bar' },
      { fill: '#3ddc68', light: '#8bf5a8', glyph: 'ring' },
      { fill: '#38c8ff', light: '#8fe4ff', glyph: 'cross' },
      { fill: '#b06cff', light: '#d3a8ff', glyph: 'triangle' },
    ];

    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
    const ease = (p) => p * p * (3 - 2 * p); // smoothstep

    // One constant scoring function: max(0, size-2)^2 * 10 + size * 5.
    function groupScore(size) {
      const s = Math.max(0, size - 2);
      return s * s * 10 + size * 5;
    }

    const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

    function countBlocks(grid) {
      let n = 0;
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (grid[y][x] >= 0) n++;
        }
      }
      return n;
    }

    // A group of size >= 2 exists iff two orthogonally adjacent cells share
    // a color — cheap and exact.
    function hasAdjacentPair(grid) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const c = grid[y][x];
          if (c < 0) continue;
          if (x + 1 < COLS && grid[y][x + 1] === c) return true;
          if (y + 1 < ROWS && grid[y + 1][x] === c) return true;
        }
      }
      return false;
    }

    function floodGroup(grid, sx, sy) {
      const color = grid[sy][sx];
      if (color < 0) return [];
      const seen = new Set([sx + ',' + sy]);
      const stack = [[sx, sy]];
      const out = [];
      while (stack.length) {
        const cell = stack.pop();
        const x = cell[0];
        const y = cell[1];
        out.push({ x, y });
        const nbs = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ];
        for (let i = 0; i < nbs.length; i++) {
          const nx = nbs[i][0];
          const ny = nbs[i][1];
          if (!inBoard(nx, ny)) continue;
          const k = nx + ',' + ny;
          if (seen.has(k)) continue;
          if (grid[ny][nx] !== color) continue;
          seen.add(k);
          stack.push([nx, ny]);
        }
      }
      return out;
    }

    // Random fill; reshuffle until at least one group of size >= 2 exists.
    function makeBoard() {
      let grid = null;
      for (let attempt = 0; attempt < 50; attempt++) {
        grid = Array.from({ length: ROWS }, () =>
          Array.from({ length: COLS }, () =>
            Math.floor(Math.random() * COLORS.length),
          ),
        );
        if (hasAdjacentPair(grid)) return grid;
      }
      // Deterministic fallback: force a horizontal pair in the top-left.
      grid[0][1] = grid[0][0];
      return grid;
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function newGame(g) {
      g.grid = makeBoard();
      g.score = 0;
      g.groupsRemoved = 0;
      g.state = 'playing'; // menu | playing | win | lose
      g.phase = 'idle'; // idle | gravity | compact
      g.phaseFrame = 0;
      g.anims = [];
      g.pops = [];
      g.shake = null;
      g.hoverGroup = [];
      g.hoverPts = 0;
      g.winBonus = false;
      g.cursor.x = Math.floor(COLS / 2);
      g.cursor.y = Math.floor(ROWS / 2);
    }

    function createGame() {
      const g = {
        grid: makeBoard(),
        score: 0,
        best: 0, // kept in memory only
        groupsRemoved: 0,
        state: 'menu',
        phase: 'idle',
        phaseFrame: 0,
        frame: 0,
        anims: [],
        pops: [],
        shake: null,
        hoverGroup: [],
        hoverPts: 0,
        winBonus: false,
        cursor: { x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) },
        mouse: { x: 0, y: 0, inside: false },
        pressedStart: false,
      };
      return g;
    }

    function updateHover(g, cell) {
      if (
        g.state !== 'playing' ||
        g.phase !== 'idle' ||
        !cell ||
        !inBoard(cell.x, cell.y) ||
        g.grid[cell.y][cell.x] < 0
      ) {
        g.hoverGroup = [];
        g.hoverPts = 0;
        return;
      }
      const grp = floodGroup(g.grid, cell.x, cell.y);
      if (grp.length >= 2) {
        g.hoverGroup = grp;
        g.hoverPts = groupScore(grp.length);
      } else {
        g.hoverGroup = [];
        g.hoverPts = 0;
      }
    }

    function collapseAt(g, x, y) {
      if (g.state !== 'playing' || g.phase !== 'idle') return;
      if (!inBoard(x, y)) return;
      const color = g.grid[y][x];
      if (color < 0) return;
      const group = floodGroup(g.grid, x, y);
      if (group.length < 2) {
        // Lone block: brief red shake, no score.
        g.shake = { x, y, frame: 12 };
        return;
      }
      const pts = groupScore(group.length);
      let cx = 0;
      let cy = 0;
      for (let i = 0; i < group.length; i++) {
        g.grid[group[i].y][group[i].x] = -1;
        cx += group[i].x;
        cy += group[i].y;
      }
      g.pops.push({
        x: cx / group.length,
        y: cy / group.length,
        pts,
        frame: 0,
      });
      g.score += pts;
      if (g.score > g.best) g.best = g.score;
      g.groupsRemoved++;
      g.hoverGroup = [];
      g.hoverPts = 0;
      startGravity(g);
    }

    // Blocks above the holes fall down; grid ends in its final layout and
    // g.anims records how each moved block gets there.
    function startGravity(g) {
      g.anims = [];
      for (let x = 0; x < COLS; x++) {
        let write = ROWS - 1;
        for (let y = ROWS - 1; y >= 0; y--) {
          const c = g.grid[y][x];
          if (c < 0) continue;
          if (write !== y) {
            g.grid[write][x] = c;
            g.grid[y][x] = -1;
            g.anims.push({ kind: 'fall', x, fromY: y, toY: write, color: c });
          }
          write--;
        }
        for (let y = write; y >= 0; y--) g.grid[y][x] = -1;
      }
      g.phase = 'gravity';
      g.phaseFrame = 0;
    }

    // Empty columns slide left; grid ends compacted.
    function startCompact(g) {
      const nonEmpty = [];
      for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
          if (g.grid[y][x] >= 0) {
            nonEmpty.push(x);
            break;
          }
        }
      }
      if (nonEmpty.length === COLS) {
        settle(g);
        return;
      }
      const newGrid = Array.from({ length: ROWS }, () =>
        new Array(COLS).fill(-1),
      );
      g.anims = [];
      for (let i = 0; i < nonEmpty.length; i++) {
        const oldX = nonEmpty[i];
        const newX = i;
        for (let y = 0; y < ROWS; y++) {
          const c = g.grid[y][oldX];
          newGrid[y][newX] = c;
          if (c >= 0 && newX !== oldX) {
            g.anims.push({
              kind: 'slide',
              fromX: oldX,
              toX: newX,
              y,
              color: c,
            });
          }
        }
      }
      g.grid = newGrid;
      g.phase = 'compact';
      g.phaseFrame = 0;
    }

    function settle(g) {
      g.phase = 'idle';
      g.anims = [];
      const left = countBlocks(g.grid);
      if (left === 0) {
        g.score += WIN_BONUS;
        if (g.score > g.best) g.best = g.score;
        g.winBonus = true;
        g.state = 'win';
      } else if (!hasAdjacentPair(g.grid)) {
        g.state = 'lose';
      }
    }

    function update(g) {
      g.frame++;
      if (g.shake) {
        g.shake.frame--;
        if (g.shake.frame <= 0) g.shake = null;
      }
      for (let i = 0; i < g.pops.length; i++) g.pops[i].frame++;
      g.pops = g.pops.filter((p) => p.frame < POP_FRAMES);
      if (g.state === 'playing') {
        if (g.phase === 'gravity' || g.phase === 'compact') {
          g.phaseFrame++;
          if (g.phaseFrame >= PHASE_FRAMES) {
            if (g.phase === 'gravity') startCompact(g);
            else settle(g);
          }
        }
      } else if (g.pressedStart) {
        newGame(g);
      }
      g.pressedStart = false;
    }

    // ------------------------------------------------------------------
    // Canvas drawing helpers.
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, hgt, r) {
      const rad = Math.min(r, w / 2, hgt / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + hgt, rad);
      ctx.arcTo(x + w, y + hgt, x, y + hgt, rad);
      ctx.arcTo(x, y + hgt, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function drawGlyph(ctx, cx, cy, kind) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
      ctx.strokeStyle = 'rgba(8, 12, 24, 0.55)';
      if (kind === 'dot') {
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'bar') {
        rr(ctx, cx - 10, cy - 3.5, 20, 7, 3);
        ctx.fill();
      } else if (kind === 'ring') {
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind === 'cross') {
        rr(ctx, cx - 10, cy - 3, 20, 6, 2);
        ctx.fill();
        rr(ctx, cx - 3, cy - 10, 6, 20, 2);
        ctx.fill();
      } else if (kind === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx + 8.5, cy + 7);
        ctx.lineTo(cx - 8.5, cy + 7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // cx / cy are cell-space coordinates (may be fractional during anims).
    function drawBlock(ctx, g, colorIdx, cx, cy, scale, bright) {
      const col = COLORS[colorIdx];
      const inset = 3;
      const px = BOARD_X + cx * CELL;
      const py = BOARD_Y + cy * CELL;
      const centerX = px + CELL / 2;
      const centerY = py + CELL / 2;
      let x = px + inset;
      let y = py + inset;
      let w = CELL - inset * 2;
      let hgt = CELL - inset * 2;
      if (scale !== 1) {
        w *= scale;
        hgt *= scale;
        x = centerX - w / 2;
        y = centerY - hgt / 2;
      }
      // Drop shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      rr(ctx, x + 1.5, y + 2.5, w, hgt, 8);
      ctx.fill();
      // Body.
      ctx.fillStyle = bright ? col.light : col.fill;
      rr(ctx, x, y, w, hgt, 8);
      ctx.fill();
      // Subtle top highlight.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      rr(ctx, x + 2.5, y + 2.5, w - 5, (hgt - 5) * 0.34, 6);
      ctx.fill();
      // Colorblind glyph.
      drawGlyph(ctx, centerX, centerY, col.glyph);
    }

    function shakeOffsetFor(g, x, y) {
      if (g.shake && g.shake.x === x && g.shake.y === y) {
        return Math.sin(g.shake.frame * 1.3) * 3;
      }
      return 0;
    }

    function drawBlocks(ctx, g) {
      const animated = g.state === 'playing' && g.anims.length > 0;
      const p = ease(clamp(g.phaseFrame / PHASE_FRAMES, 0, 1));
      const moving = new Set();
      if (animated) {
        for (let i = 0; i < g.anims.length; i++) {
          const a = g.anims[i];
          if (a.kind === 'fall') moving.add(a.x + ',' + a.toY);
          else moving.add(a.toX + ',' + a.y);
        }
      }
      const hoverSet = new Set();
      for (let i = 0; i < g.hoverGroup.length; i++) {
        hoverSet.add(g.hoverGroup[i].x + ',' + g.hoverGroup[i].y);
      }
      const pulse = 1 + 0.06 * Math.sin(g.frame * 0.25);
      // Static blocks from the grid.
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const c = g.grid[y][x];
          if (c < 0) continue;
          if (animated && moving.has(x + ',' + y)) continue;
          const k = x + ',' + y;
          const hov = hoverSet.has(k);
          const ox = shakeOffsetFor(g, x, y);
          if (ox !== 0) {
            ctx.save();
            ctx.translate(ox, 0);
          }
          drawBlock(
            ctx,
            g,
            c,
            x,
            y,
            hov ? pulse : 1,
            hov,
          );
          if (g.shake && g.shake.x === x && g.shake.y === y) {
            const px = BOARD_X + x * CELL;
            const py = BOARD_Y + y * CELL;
            ctx.fillStyle = 'rgba(255, 60, 60, 0.35)';
            rr(ctx, px + 3, py + 3, CELL - 6, CELL - 6, 8);
            ctx.fill();
          }
          if (ox !== 0) ctx.restore();
        }
      }
      // Animated blocks.
      if (animated) {
        for (let i = 0; i < g.anims.length; i++) {
          const a = g.anims[i];
          if (a.kind === 'fall') {
            const yy = a.fromY + (a.toY - a.fromY) * p;
            drawBlock(ctx, g, a.color, a.x, yy, 1, false);
          } else {
            const xx = a.fromX + (a.toX - a.fromX) * p;
            drawBlock(ctx, g, a.color, xx, a.y, 1, false);
          }
        }
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(10, 15, 28, 0.92)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const labelY = 36;
      const valueY = 66;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.font = 'bold 10px "Courier New", Courier, monospace';
      ctx.fillStyle = '#8ea3c4';
      ctx.fillText(String(tk('score')).toUpperCase(), 24, labelY);
      ctx.fillText(String(tk('best')).toUpperCase(), 180, labelY);
      ctx.fillText(String(tk('groups')).toUpperCase(), 336, labelY);
      ctx.font = 'bold 20px "Courier New", Courier, monospace';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(g.score), 24, valueY);
      ctx.fillText(String(g.best), 180, valueY);
      ctx.fillText(String(g.groupsRemoved), 336, valueY);
      // Blocks left: mini block icon + count (no dictionary key needed).
      const left = countBlocks(g.grid);
      ctx.fillStyle = '#38c8ff';
      rr(ctx, 492, valueY - 15, 15, 15, 3);
      ctx.fill();
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(left), 516, valueY);
    }

    function drawCursor(ctx, g) {
      const px = BOARD_X + g.cursor.x * CELL;
      const py = BOARD_Y + g.cursor.y * CELL;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      rr(ctx, px + 1.5, py + 1.5, CELL - 3, CELL - 3, 9);
      ctx.stroke();
      ctx.restore();
    }

    function drawPops(ctx, g) {
      ctx.save();
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < g.pops.length; i++) {
        const p = g.pops[i];
        const t = p.frame / POP_FRAMES;
        const cx = BOARD_X + (p.x + 0.5) * CELL;
        const cy = BOARD_Y + (p.y + 0.5) * CELL - p.frame * 0.9;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillText('+' + p.pts, cx + 1, cy + 1);
        ctx.fillStyle = '#ffd23e';
        ctx.fillText('+' + p.pts, cx, cy);
      }
      ctx.restore();
    }

    function drawHoverValue(ctx, g) {
      if (
        g.state !== 'playing' ||
        g.phase !== 'idle' ||
        g.hoverGroup.length < 2 ||
        !g.mouse.inside
      ) {
        return;
      }
      const txt = '+' + g.hoverPts;
      ctx.save();
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const tx = clamp(g.mouse.x, 34, W - 34);
      const ty = clamp(g.mouse.y - 14, 26, H - 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillText(txt, tx + 1, ty + 1);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(txt, tx, ty);
      ctx.restore();
    }

    function drawOverlay(ctx, g) {
      if (g.state === 'playing') return;
      ctx.save();
      ctx.fillStyle = 'rgba(4, 8, 18, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cx = W / 2;
      if (g.state === 'menu') {
        ctx.font = 'bold 32px "Courier New", Courier, monospace';
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(tk('title'), cx, H / 2 - 70);
        ctx.font = '12px "Courier New", Courier, monospace';
        ctx.fillStyle = '#9fb3d1';
        ctx.fillText(
          touchUIFlag ? tk('controlsTouch') : tk('controls'),
          cx,
          H / 2 - 20,
        );
      } else if (g.state === 'win') {
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillStyle = '#3ddc68';
        ctx.fillText(tk('youWin'), cx, H / 2 - 90);
        ctx.font = 'bold 18px "Courier New", Courier, monospace';
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(tk('cleared'), cx, H / 2 - 44);
        ctx.font = '16px "Courier New", Courier, monospace';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(
          tk('score') + ' ' + g.score + '   ' + tk('best') + ' ' + g.best,
          cx,
          H / 2 + 4,
        );
      } else {
        ctx.font = 'bold 28px "Courier New", Courier, monospace';
        ctx.fillStyle = '#ff5560';
        ctx.fillText(tk('gameOver'), cx, H / 2 - 80);
        ctx.font = '16px "Courier New", Courier, monospace';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(
          tk('score') + ' ' + g.score + '   ' + tk('best') + ' ' + g.best,
          cx,
          H / 2 - 24,
        );
        // Blocks left: mini block icon + count.
        const left = countBlocks(g.grid);
        const tw = ctx.measureText(String(left)).width;
        ctx.fillStyle = '#38c8ff';
        rr(ctx, cx - 14, H / 2 + 4, 15, 15, 3);
        ctx.fill();
        ctx.fillStyle = '#e8eefc';
        ctx.textAlign = 'left';
        ctx.fillText(String(left), cx + 8, H / 2 + 12);
      }
      // Blinking press-start prompt on every menu-like state.
      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#8bff5e';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          cx,
          H / 2 + 72,
        );
      }
      ctx.restore();
    }

    function draw(ctx, g) {
      // Dark slate background.
      ctx.fillStyle = '#0d1220';
      ctx.fillRect(0, 0, W, H);
      // Subtle board plate.
      rr(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W + 16, BOARD_H + 16, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Faint cell grid.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.beginPath();
      for (let x = 1; x < COLS; x++) {
        ctx.moveTo(BOARD_X + x * CELL + 0.5, BOARD_Y);
        ctx.lineTo(BOARD_X + x * CELL + 0.5, BOARD_Y + BOARD_H);
      }
      for (let y = 1; y < ROWS; y++) {
        ctx.moveTo(BOARD_X, BOARD_Y + y * CELL + 0.5);
        ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + y * CELL + 0.5);
      }
      ctx.stroke();
      drawBlocks(ctx, g);
      if (g.state === 'playing') drawCursor(ctx, g);
      drawPops(ctx, g);
      drawHUD(ctx, g);
      drawHoverValue(ctx, g);
      drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: inline SVG, dark rounded tile with colored blocks and
    // one glowing group. No external file references.
    // ------------------------------------------------------------------
    function CollapseIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: 20,
          height: 20,
          style: { display: 'block', flex: '0 0 auto' },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(126, 200, 255, 0.4)',
          'stroke-width': 2,
        }),
        // Glow behind the 2x2 group.
        h('rect', {
          x: 10,
          y: 10,
          width: 28,
          height: 28,
          rx: 6,
          fill: 'rgba(56, 200, 255, 0.28)',
        }),
        h('rect', { x: 13, y: 13, width: 11, height: 11, rx: 2, fill: '#38c8ff' }),
        h('rect', { x: 26, y: 13, width: 11, height: 11, rx: 2, fill: '#38c8ff' }),
        h('rect', { x: 13, y: 26, width: 11, height: 11, rx: 2, fill: '#38c8ff' }),
        h('rect', { x: 26, y: 26, width: 11, height: 11, rx: 2, fill: '#7ee0ff' }),
        // Scattered single blocks.
        h('rect', { x: 44, y: 14, width: 9, height: 9, rx: 2, fill: '#ff4d5a' }),
        h('rect', { x: 44, y: 30, width: 9, height: 9, rx: 2, fill: '#3ddc68' }),
        h('rect', { x: 14, y: 44, width: 9, height: 9, rx: 2, fill: '#ffb020' }),
        h('rect', { x: 30, y: 44, width: 9, height: 9, rx: 2, fill: '#b06cff' }),
        h('rect', { x: 46, y: 46, width: 9, height: 9, rx: 2, fill: '#ff4d5a' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component.
    // ------------------------------------------------------------------
    const GAME_KEYS = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'Enter',
      'KeyR',
    ]);

    function CollapseGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const gameRef = useRef(null);
      // Touch device auto-detection: wording variants only (input
      // model is already tap-native and phase-gated).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;
      if (!gameRef.current) gameRef.current = createGame();

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = gameRef.current;

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        let scale = 1;

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (!aw || !ah) {
            aw = window.innerWidth * 0.9;
            ah = window.innerHeight * 0.8;
          }
          scale = Math.min(aw / W, ah / H);
          if (!(scale > 0)) scale = 1;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        const toLogical = (e) => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - rect.left) * W) / Math.max(1, rect.width),
            y: ((e.clientY - rect.top) * H) / Math.max(1, rect.height),
          };
        };
        const toCell = (p) => ({
          x: Math.floor((p.x - BOARD_X) / CELL),
          y: Math.floor((p.y - BOARD_Y) / CELL),
        });

        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          g.mouse.x = p.x;
          g.mouse.y = p.y;
          g.mouse.inside = true;
          if (g.state !== 'playing') {
            newGame(g);
            return;
          }
          const cell = toCell(p);
          if (inBoard(cell.x, cell.y)) {
            g.cursor.x = cell.x;
            g.cursor.y = cell.y;
            updateHover(g, cell);
            collapseAt(g, cell.x, cell.y);
          }
        };
        const onPointerMove = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          g.mouse.x = p.x;
          g.mouse.y = p.y;
          g.mouse.inside = true;
          const cell = toCell(p);
          if (inBoard(cell.x, cell.y)) updateHover(g, cell);
          else {
            g.hoverGroup = [];
            g.hoverPts = 0;
          }
        };
        const onPointerLeave = () => {
          g.mouse.inside = false;
          g.hoverGroup = [];
          g.hoverPts = 0;
        };
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && e.code.indexOf('Arrow') !== 0) return;
          if (e.code === 'ArrowUp') {
            g.cursor.y = Math.max(0, g.cursor.y - 1);
          } else if (e.code === 'ArrowDown') {
            g.cursor.y = Math.min(ROWS - 1, g.cursor.y + 1);
          } else if (e.code === 'ArrowLeft') {
            g.cursor.x = Math.max(0, g.cursor.x - 1);
          } else if (e.code === 'ArrowRight') {
            g.cursor.x = Math.min(COLS - 1, g.cursor.x + 1);
          } else if (e.code === 'Space' || e.code === 'Enter') {
            if (g.state !== 'playing') newGame(g);
            else if (g.phase === 'idle')
              collapseAt(g, g.cursor.x, g.cursor.y);
          } else if (e.code === 'KeyR') {
            newGame(g);
          }
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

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
          if (steps === 5) acc = 0;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(loop);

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
          },
        },
        // Header bar.
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15 } },
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 11,
                color: 'var(--dsw-alias-label-secondary)',
                textAlign: 'right',
              },
            },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        // Canvas area.
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: 1,
              minHeight: 0,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 8,
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': tk('title'),
            style: { touchAction: 'none', cursor: 'pointer', display: 'block' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'collapse: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 62,
              locale: NS,
              label: () => t('panel.label'),
            },
            CollapseIcon,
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
            CollapseGame,
          ),
        );
      },
    };
  },
});