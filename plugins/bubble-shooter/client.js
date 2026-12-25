// Bubble Shooter — a client panel plugin: a hex-grid color-matching
// arcade game rendered on HTML5 canvas and presented as a native Harness
// Web UI panel. Everything (game loop, rendering, input) runs in the
// browser; the host side of this bundle is a stub. Left-nav entry
// (sidebar.panellist, order 42) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/bubble-shooter',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'bubble-shooter.panel';
    const PANEL_ID = 'bubble-shooter';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Bubble Shooter',
        title: 'Bubble Shooter',
        controls: 'Aim: move pointer · Fire: click / tap',
        score: 'SCORE',
        shots: 'SHOTS',
        level: 'LEVEL',
        gameOver: 'GAME OVER',
        pressStart: 'CLICK TO START',
        pressStartTouch: 'TAP TO START',
        youWin: 'LEVEL CLEAR!',
      },

      zh: {
        'panel.label': '泡泡龙',
        title: '泡泡龙',
        controls: '瞄准：移动指针 · 发射：点击 / 触摸',
        score: '分数',
        shots: '发射数',
        level: '关卡',
        gameOver: '游戏结束',
        pressStart: '点击开始',
        pressStartTouch: '点按开始',
        youWin: '过关！',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: this game is pointer-native already (aim follows
    // pointermove, fire/start follow pointerdown, touchAction: none),
    // so the only touch-specific piece is the menu / game-over
    // wording: "TAP TO START" instead of "CLICK TO START" on
    // touch-capable devices. Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
    // orientation / pointer changes. Mouse behavior is unchanged.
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

    function useDeviceInfo() {
      const rootRef = useRef(null);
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

    // ------------------------------------------------------------------
    // Game constants
    // ------------------------------------------------------------------
    const R = 16; // bubble radius
    const ROW_H = R * Math.sqrt(3); // hex row height ≈ 27.71
    const COLS = 14;
    const W = 464; // 14 columns of 2R plus the odd-row offset
    const H = 560;
    const MAX_ROWS = 18;
    const SHOOTER_X = W / 2;
    const SHOOTER_Y = H - 40;
    const DANGER_Y = SHOOTER_Y - 80; // dashed red line, ~80px above shooter
    const FLY_SPEED = 10; // px per 60Hz step
    const SHOTS_PER_PUSH = 6;
    const LEVEL_CLEAR_FRAMES = 120;

    // Five-color palette (kept at 5 per spec; levels add rows instead).
    const COLORS = [
      { base: '#ff4d5a', light: '#ffb9bf' }, // red
      { base: '#ffd23e', light: '#ffedb3' }, // yellow
      { base: '#4da3ff', light: '#c2dfff' }, // blue
      { base: '#3ddc68', light: '#bdf7cd' }, // green
      { base: '#b06cff', light: '#dfc6ff' }, // purple
    ];
    const NUM_COLORS = COLORS.length;

    // ------------------------------------------------------------------
    // Grid helpers. Rows are arrays of color indices (-1 = empty). Odd
    // rows (relative to the running parity) are offset right by R.
    // ------------------------------------------------------------------
    function isOddRow(row, parity) {
      return ((row + parity) & 1) === 1;
    }

    function cellX(row, col, parity) {
      return R + col * 2 * R + (isOddRow(row, parity) ? R : 0);
    }

    function cellY(row) {
      return R + row * ROW_H;
    }

    function emptyRow() {
      const row = [];
      for (let c = 0; c < COLS; c++) row.push(-1);
      return row;
    }

    function randColor() {
      return (Math.random() * NUM_COLORS) | 0;
    }

    function inGrid(g, r, c) {
      return r >= 0 && r < g.grid.length && c >= 0 && c < COLS;
    }

    // Hex neighbor offsets depend on whether the row is offset.
    function neighborCells(g, r, c) {
      const odd = isOddRow(r, g.parity);
      const deltas = odd
        ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]
        : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
      const out = [];
      for (let i = 0; i < deltas.length; i++) {
        out.push([r + deltas[i][0], c + deltas[i][1]]);
      }
      return out;
    }

    function hasOccupiedNeighbor(g, r, c) {
      const n = neighborCells(g, r, c);
      for (let i = 0; i < n.length; i++) {
        if (inGrid(g, n[i][0], n[i][1]) && g.grid[n[i][0]][n[i][1]] >= 0) {
          return true;
        }
      }
      return false;
    }

    function gridEmpty(g) {
      for (let r = 0; r < g.grid.length; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g.grid[r][c] >= 0) return false;
        }
      }
      return true;
    }

    function buildBoard(g) {
      const rows = Math.min(6 + (g.level - 1), 12);
      g.parity = 0;
      g.grid = [];
      for (let r = 0; r < rows; r++) {
        const row = [];
        for (let c = 0; c < COLS; c++) row.push(randColor());
        g.grid.push(row);
      }
      // Guarantee every palette color is present on the board.
      for (let ci = 0; ci < NUM_COLORS; ci++) {
        let present = false;
        for (let r = 0; r < rows && !present; r++) {
          for (let c = 0; c < COLS; c++) {
            if (g.grid[r][c] === ci) {
              present = true;
              break;
            }
          }
        }
        if (!present) {
          const r = (Math.random() * rows) | 0;
          const c = (Math.random() * COLS) | 0;
          g.grid[r][c] = ci;
        }
      }
    }

    function growGrid(g, neededRows) {
      while (g.grid.length <= neededRows) g.grid.push(emptyRow());
    }

    // ------------------------------------------------------------------
    // Game state
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | levelclear | gameover
        frame: 0,
        score: 0,
        level: 1,
        grid: [],
        parity: 0,
        cur: randColor(),
        next: randColor(),
        aimAngle: -Math.PI / 2,
        flying: null,
        shotsNoPop: 0,
        clearTimer: 0,
      };
      buildBoard(g);
      return g;
    }

    function startGame(g) {
      g.score = 0;
      g.level = 1;
      g.cur = randColor();
      g.next = randColor();
      g.flying = null;
      g.shotsNoPop = 0;
      buildBoard(g);
      g.state = 'playing';
    }

    function gameOver(g) {
      g.flying = null;
      g.state = 'gameover';
    }

    function fire(g) {
      if (g.state !== 'playing' || g.flying) return;
      g.flying = {
        x: SHOOTER_X,
        y: SHOOTER_Y,
        vx: Math.cos(g.aimAngle) * FLY_SPEED,
        vy: Math.sin(g.aimAngle) * FLY_SPEED,
        color: g.cur,
      };
      g.cur = g.next;
      g.next = randColor();
    }

    const AIM_MIN = 0.18; // radians away from horizontal
    const AIM_MAX = Math.PI - 0.18;

    function aimAt(g, px, py) {
      const dx = px - SHOOTER_X;
      const dy = py - SHOOTER_Y;
      let ang = Math.atan2(dy, dx);
      if (ang > -AIM_MIN) {
        ang = dx >= 0 ? -AIM_MIN : -AIM_MAX;
      } else if (ang < -AIM_MAX) {
        ang = -AIM_MAX;
      }
      g.aimAngle = ang;
    }

    function hitsBubble(g, x, y) {
      const limit = 2 * R - 2;
      const limit2 = limit * limit;
      for (let r = 0; r < g.grid.length; r++) {
        const cy = cellY(r);
        if (Math.abs(cy - y) > limit) continue;
        for (let c = 0; c < COLS; c++) {
          if (g.grid[r][c] < 0) continue;
          const dx = cellX(r, c, g.parity) - x;
          const dy = cy - y;
          if (dx * dx + dy * dy < limit2) return true;
        }
      }
      return false;
    }

    // Closest empty, anchored cell to (x, y): anchored means row 0
    // (ceiling) or adjacent to an existing bubble.
    function snapCell(g, x, y) {
      let best = null;
      let bestD = Infinity;
      for (let r = 0; r < g.grid.length; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g.grid[r][c] >= 0) continue;
          if (r !== 0 && !hasOccupiedNeighbor(g, r, c)) continue;
          const dx = x - cellX(r, c, g.parity);
          const dy = y - cellY(r);
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = { r: r, c: c };
          }
        }
      }
      if (!best) {
        // Fallback: first row, nearest column.
        const c = Math.max(
          0,
          Math.min(COLS - 1, Math.round((x - R) / (2 * R))),
        );
        best = { r: 0, c: c };
      }
      return best;
    }

    function floodSameColor(g, r, c) {
      const color = g.grid[r][c];
      const seen = g.grid.map((row) => row.map(() => false));
      const stack = [[r, c]];
      seen[r][c] = true;
      const group = [];
      while (stack.length) {
        const cur = stack.pop();
        group.push(cur);
        const n = neighborCells(g, cur[0], cur[1]);
        for (let i = 0; i < n.length; i++) {
          const nr = n[i][0];
          const nc = n[i][1];
          if (!inGrid(g, nr, nc)) continue;
          if (seen[nr][nc]) continue;
          if (g.grid[nr][nc] !== color) continue;
          seen[nr][nc] = true;
          stack.push([nr, nc]);
        }
      }
      return group;
    }

    // Bubbles no longer connected (through same-or-any color) to row 0.
    function findFloating(g) {
      if (g.grid.length === 0) return [];
      const seen = g.grid.map((row) => row.map(() => false));
      const stack = [];
      for (let c = 0; c < COLS; c++) {
        if (g.grid[0][c] >= 0) {
          seen[0][c] = true;
          stack.push([0, c]);
        }
      }
      while (stack.length) {
        const cur = stack.pop();
        const n = neighborCells(g, cur[0], cur[1]);
        for (let i = 0; i < n.length; i++) {
          const nr = n[i][0];
          const nc = n[i][1];
          if (!inGrid(g, nr, nc)) continue;
          if (seen[nr][nc]) continue;
          if (g.grid[nr][nc] < 0) continue;
          seen[nr][nc] = true;
          stack.push([nr, nc]);
        }
      }
      const floating = [];
      for (let r = 0; r < g.grid.length; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g.grid[r][c] >= 0 && !seen[r][c]) floating.push([r, c]);
        }
      }
      return floating;
    }

    function pushRow(g) {
      const row = [];
      for (let c = 0; c < COLS; c++) row.push(randColor());
      g.grid.unshift(row);
      g.parity ^= 1; // keep existing bubbles' horizontal offsets
      growGrid(g, MAX_ROWS - 1);
    }

    function dangerCrossed(g) {
      for (let r = 0; r < g.grid.length; r++) {
        if (cellY(r) + R <= DANGER_Y) continue;
        for (let c = 0; c < COLS; c++) {
          if (g.grid[r][c] >= 0) return true;
        }
      }
      return false;
    }

    function stickFlying(g) {
      const f = g.flying;
      g.flying = null;
      const cell = snapCell(g, f.x, f.y);
      growGrid(g, Math.min(cell.r, MAX_ROWS - 1));
      const r = Math.min(cell.r, g.grid.length - 1);
      g.grid[r][cell.c] = f.color;

      const group = floodSameColor(g, r, cell.c);
      if (group.length >= 3) {
        for (let i = 0; i < group.length; i++) {
          g.grid[group[i][0]][group[i][1]] = -1;
        }
        g.score += group.length * 10;
        g.shotsNoPop = 0;
        const floating = findFloating(g);
        for (let i = 0; i < floating.length; i++) {
          g.grid[floating[i][0]][floating[i][1]] = -1;
        }
        g.score += floating.length * 20;
        if (gridEmpty(g)) {
          g.state = 'levelclear';
          g.clearTimer = LEVEL_CLEAR_FRAMES;
          return;
        }
      } else {
        g.shotsNoPop++;
        if (g.shotsNoPop >= SHOTS_PER_PUSH) {
          g.shotsNoPop = 0;
          pushRow(g);
        }
      }
      if (dangerCrossed(g)) gameOver(g);
    }

    // ------------------------------------------------------------------
    // Simulation step (fixed 60Hz)
    // ------------------------------------------------------------------
    function update(g) {
      g.frame++;

      if (g.state === 'levelclear') {
        g.clearTimer--;
        if (g.clearTimer <= 0) {
          g.level++;
          g.flying = null;
          g.shotsNoPop = 0;
          g.cur = randColor();
          g.next = randColor();
          buildBoard(g);
          g.state = 'playing';
        }
        return;
      }

      if (g.state !== 'playing') return;

      if (g.flying) {
        const f = g.flying;
        f.x += f.vx;
        f.y += f.vy;
        if (f.x < R) {
          f.x = R;
          f.vx = Math.abs(f.vx);
        } else if (f.x > W - R) {
          f.x = W - R;
          f.vx = -Math.abs(f.vx);
        }
        if (f.y - R <= 0) {
          f.y = R;
          stickFlying(g);
        } else if (hitsBubble(g, f.x, f.y)) {
          stickFlying(g);
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------
    function drawBubble(ctx, x, y, ci, r) {
      const col = COLORS[ci];
      const grad = ctx.createRadialGradient(
        x - r * 0.35,
        y - r * 0.4,
        r * 0.15,
        x,
        y,
        r,
      );
      grad.addColorStop(0, col.light);
      grad.addColorStop(1, col.base);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(
        x - r * 0.35,
        y - r * 0.45,
        Math.max(1.5, r * 0.16),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    function drawAim(ctx, g) {
      if (g.state !== 'playing' || g.flying) return;
      let x = SHOOTER_X;
      let y = SHOOTER_Y;
      let vx = Math.cos(g.aimAngle);
      let vy = Math.sin(g.aimAngle);
      const step = 6;
      ctx.fillStyle = 'rgba(230, 240, 255, 0.5)';
      for (let i = 0; i < 240; i++) {
        x += vx * step;
        y += vy * step;
        if (x < R) {
          x = R;
          vx = Math.abs(vx);
        } else if (x > W - R) {
          x = W - R;
          vx = -Math.abs(vx);
        }
        if (i % 2 === 0) {
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (y - R <= 0 || hitsBubble(g, x, y)) break;
      }
    }

    function drawDanger(ctx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 80, 95, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(0, DANGER_Y);
      ctx.lineTo(W, DANGER_Y);
      ctx.stroke();
      ctx.restore();
    }

    function drawShooter(ctx, g) {
      // Barrel along the aim direction.
      ctx.save();
      ctx.translate(SHOOTER_X, SHOOTER_Y);
      ctx.rotate(g.aimAngle);
      ctx.fillStyle = 'rgba(150, 180, 235, 0.85)';
      ctx.fillRect(0, -4, 30, 8);
      ctx.restore();
      // Base.
      ctx.fillStyle = '#1c2740';
      ctx.beginPath();
      ctx.arc(SHOOTER_X, SHOOTER_Y, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 180, 235, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Current bubble.
      drawBubble(ctx, SHOOTER_X, SHOOTER_Y, g.cur, R);
      // Next-bubble preview near the shooter.
      drawBubble(ctx, SHOOTER_X + 46, SHOOTER_Y + 6, g.next, 10);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(SHOOTER_X + 46, SHOOTER_Y + 6, 13, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawHud(ctx, g) {
      ctx.textBaseline = 'top';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = '#e8eefc';
      ctx.textAlign = 'left';
      ctx.fillText(tk('score') + ' ' + g.score, 10, 8);
      ctx.textAlign = 'right';
      ctx.fillText(tk('level') + ' ' + g.level, W - 10, 8);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(232, 238, 252, 0.6)';
      ctx.fillText(
        tk('shots') + ' ' + g.shotsNoPop + '/' + SHOTS_PER_PUSH,
        W / 2,
        8,
      );
    }

    function drawOverlay(ctx, g) {
      if (g.state === 'playing') return;
      ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillText(tk('title'), W / 2, H / 2 - 60);
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(232, 238, 252, 0.75)';
        ctx.fillText(tk('controls'), W / 2, H / 2 - 16);
        if ((g.frame >> 4) % 2 === 0) {
          ctx.fillStyle = '#7fd4ff';
          ctx.font = 'bold 16px system-ui, sans-serif';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 30,
          );
        }
      } else if (g.state === 'gameover') {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillText(tk('gameOver'), W / 2, H / 2 - 40);
        ctx.fillStyle = '#e8eefc';
        ctx.font = '16px system-ui, sans-serif';
        ctx.fillText(tk('score') + ' ' + g.score, W / 2, H / 2 + 4);
        if ((g.frame >> 4) % 2 === 0) {
          ctx.fillStyle = '#7fd4ff';
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 44,
          );
        }
      } else if (g.state === 'levelclear') {
        ctx.fillStyle = '#7dffa5';
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillText(tk('youWin'), W / 2, H / 2 - 20);
        ctx.fillStyle = '#e8eefc';
        ctx.font = '16px system-ui, sans-serif';
        ctx.fillText(tk('score') + ' ' + g.score, W / 2, H / 2 + 24);
      }
    }

    function draw(ctx, g) {
      // Background.
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, H);

      // Grid bubbles.
      for (let r = 0; r < g.grid.length; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g.grid[r][c] < 0) continue;
          drawBubble(ctx, cellX(r, c, g.parity), cellY(r), g.grid[r][c], R);
        }
      }

      drawDanger(ctx);
      drawAim(ctx, g);

      // Flying bubble.
      if (g.flying) {
        drawBubble(ctx, g.flying.x, g.flying.y, g.flying.color, R);
      }

      drawShooter(ctx, g);
      drawHud(ctx, g);
      drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // React components
    // ------------------------------------------------------------------
    function BubbleShooterIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: props && props.style,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(120, 160, 255, 0.35)',
          'stroke-width': 2,
        }),
        h('circle', { cx: 20, cy: 18, r: 7, fill: '#ff4d5a' }),
        h('circle', { cx: 35, cy: 14, r: 6, fill: '#ffd23e' }),
        h('circle', { cx: 46, cy: 25, r: 7, fill: '#4da3ff' }),
        h('circle', { cx: 24, cy: 32, r: 6, fill: '#3ddc68' }),
        h('circle', { cx: 39, cy: 36, r: 7, fill: '#b06cff' }),
        h('circle', { cx: 17.8, cy: 15.8, r: 1.6, fill: 'rgba(255,255,255,0.8)' }),
        h('circle', { cx: 43.8, cy: 22.8, r: 1.6, fill: 'rgba(255,255,255,0.8)' }),
        h('circle', { cx: 36.8, cy: 33.8, r: 1.6, fill: 'rgba(255,255,255,0.8)' }),
        h('rect', { x: 30, y: 44, width: 4, height: 10, fill: '#96b4eb' }),
        h('circle', { cx: 32, cy: 56, r: 6, fill: '#1c2740', stroke: '#96b4eb', 'stroke-width': 1.5 }),
      );
    }

    function BubbleShooterGame(props) {
      const t = (props && props.t) || ((key) => key);
      const canvasRef = useRef(null);
      // Touch device auto-detection: touch-friendly start wording.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const game = createGame();
        let scale = 1;
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;

        const applySize = () => {
          const parent = canvas.parentElement;
          let aw = parent ? parent.clientWidth : 0;
          let ah = parent ? parent.clientHeight : 0;
          if (!aw || !ah) {
            aw = window.innerWidth || 680;
            ah = window.innerHeight || 480;
          }
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(aw / W, ah / H);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
        };

        const ro = new ResizeObserver(applySize);
        if (canvas.parentElement) ro.observe(canvas.parentElement);
        applySize();

        const toLocal = (e) => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - rect.left) / scale,
            y: (e.clientY - rect.top) / scale,
          };
        };

        const onPointerMove = (e) => {
          e.preventDefault();
          const p = toLocal(e);
          aimAt(game, p.x, p.y);
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLocal(e);
          aimAt(game, p.x, p.y);
          if (game.state === 'menu') startGame(game);
          else if (game.state === 'gameover') startGame(game);
          else if (game.state === 'playing') fire(game);
        };

        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);

        const loop = (now) => {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(game);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0;
          draw(ctx, game);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointermove', onPointerMove);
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
              borderBottom:
                '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.08))',
              background:
                'var(--dsw-alias-bg-layer-1, rgba(255,255,255,0.02))',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--dsw-alias-label, inherit)',
              },
            },
            t('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color:
                  'var(--dsw-alias-label-secondary, rgba(255,255,255,0.55))',
              },
            },
            t('controls'),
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
            style: { touchAction: 'none', cursor: 'crosshair' },
          }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Bundle interface
    // ------------------------------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'bubble-shooter: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 42,
              locale: NS,
              label: () => t('panel.label'),
            },
            BubbleShooterIcon,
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
            BubbleShooterGame,
          ),
        );
      },
    };
  },
});
