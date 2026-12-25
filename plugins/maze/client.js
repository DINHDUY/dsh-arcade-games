// Maze — a client panel plugin: a canvas corridor-maze exploration game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle is
// a stub. Left-nav entry (sidebar.panellist, order 72) plus a main-area
// panel page.
window.__ModuleLoader__.load({
  id: '@local/maze',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'maze.panel';
    const PANEL_ID = 'maze';

    // Locale dictionaries for the shipped locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Maze',
        title: 'Maze',
        controls: 'Move: arrows / WASD · Restart: R · Skip: N',
        controlsTouch: 'Swipe to move · Tap to continue',
        level: 'LEVEL',
        time: 'TIME',
        youWin: 'YOU WIN',
        gameOver: 'ALL MAZES COMPLETE',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '迷宫',
        title: '迷宫',
        controls: '移动：方向键 / WASD · 重玩：R · 下一关：N',
        controlsTouch: '滑动移动 · 点击继续',
        level: '关卡',
        time: '时间',
        youWin: '你赢了',
        gameOver: '全部迷宫完成',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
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
    // Touch support: the game was keyboard-only; the wave adds swipe
    // gestures to step (dominant axis, min distance) and tap-to-
    // confirm on menu / won / complete screens (all pointer types —
    // wave convention), plus wording variants. Multi-touch: the
    // swipe slot is single, so a second finger's pointerdown is
    // ignored while a swipe is pending (ownership gating) and the
    // release is matched by pointerId. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse), re-checked
    // on resize / orientation changes.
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
    // Maze layouts. '#' wall, '.' floor, 'P' start, 'E' exit. Level L
    // plays MAZES[L - 1]; the eight handcrafted layouts grow from 9x9
    // to 19x15. PAR[L - 1] is a soft par time (seconds) for that maze:
    // finishing under it tints the win screen. All layouts are verified
    // solvable (start and exit connected through floor cells).
    // ------------------------------------------------------------------
    const MAZES = [
      [
        '#########',
        '#P......#',
        '#.#####.#',
        '#.#...#.#',
        '#.#.#.#.#',
        '#.#.#.#.#',
        '#...#.#.#',
        '#####.#E#',
        '#########',
      ],
      [
        '###########',
        '#P..#.....#',
        '#.#.#.###.#',
        '#.#...#...#',
        '#.#####.#.#',
        '#.....#.#.#',
        '#####.#.#.#',
        '#...#.#.#.#',
        '#.#.#...#.#',
        '#.#.....#E#',
        '###########',
      ],
      [
        '############',
        '#P...#.....#',
        '##.#.#.###.#',
        '#..#.#...#.#',
        '#.##.#####.#',
        '#.#........#',
        '#.#.####.#.#',
        '#...#..#.#.#',
        '###.#...#E.#',
        '#...#.#...##',
        '#.#####..###',
        '############',
      ],
      [
        '#############',
        '#P....#...#.#',
        '#####...#.#.#',
        '#...#.#.#.#.#',
        '#.#.#.#.#.#.#',
        '#.#...#.#...#',
        '#.#####.#####',
        '#.#.#.......#',
        '#.#.#.###.#.#',
        '#.#.....#...#',
        '#.#######.#.#',
        '#..........E#',
        '#############',
      ],
      [
        '###############',
        '#P#...#.......#',
        '#.#.#.###.###.#',
        '#...#.....#.#.#',
        '###########.#.#',
        '#...........#.#',
        '#.#########.#.#',
        '#.#...#.....#.#',
        '#.#.#.#.##.##.#',
        '#.#.#.#.......#',
        '#.#...#.#######',
        '#...#........E#',
        '###############',
      ],
      [
        '###############',
        '#P....#.......#',
        '#####.#.#####.#',
        '#...#.#.#...#.#',
        '#.###.#.#.#.#.#',
        '#.#...#...#.#.#',
        '#.#.###.###.#.#',
        '#.#.#.......#.#',
        '#.#.######.##.#',
        '#.#.#.........#',
        '#.#.#.#.#.###.#',
        '#...#.#...#.#.#',
        '#.###.#####.#.#',
        '#............E#',
        '###############',
      ],
      [
        '#################',
        '#P..#.....#.....#',
        '###.#.###.#.###.#',
        '#.#.#...#.....#.#',
        '#.#.##..#####.#.#',
        '#.#.........#.#.#',
        '#.######.##.###.#',
        '#...#.....#.....#',
        '#.#.#.#.#######.#',
        '#.#...#.......#.#',
        '#.#.#######.###.#',
        '#.#.#.#.....#...#',
        '#.#.#.#.#####.###',
        '#.....#........E#',
        '#################',
      ],
      [
        '###################',
        '#P....#...........#',
        '##.##.#.#.#####.#.#',
        '#.....#...#.....#.#',
        '#.#####.###.#####.#',
        '#.....#.#...#.....#',
        '#####.#.#.###.##.##',
        '#.....#.#.#.#.#...#',
        '#.#######...#.#.#.#',
        '#...#.....#...#.#.#',
        '###.#.#####.#####.#',
        '#.#.....#.#.......#',
        '#.#.###.#.#######.#',
        '#.......#........E#',
        '###################',
      ],
    ];
    // Par times (seconds), one per maze.
    const PAR = [24, 40, 34, 40, 84, 64, 60, 88];

    // ------------------------------------------------------------------
    // Canvas geometry. The logical canvas is 640x700 with a 44px HUD
    // strip on top; the board is letterboxed and centered in the area
    // below, with the cell size scaled to fit the current maze.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const HUD_H = 44;
    const STEP = 1000 / 60; // fixed 60 Hz simulation step
    const PORTAL_MS = 500; // win portal-glow animation duration

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | portal | won | complete
        frame: 0,
        level: 1,
        grid: [], // MAZES[level - 1], read-only
        cols: 0,
        rows: 0,
        px: 1, // player cell
        py: 1,
        ex: 0, // exit cell
        ey: 0,
        trail: [], // recently visited cells, oldest first
        started: false, // timer runs from the first move
        timerMs: 0,
        portalT: 0, // elapsed portal-animation ms
        lastTime: 0, // seconds shown on the win overlay
        fast: false, // beat the par time
      };
      loadLevel(g, 1);
      return g;
    }

    function loadLevel(g, level) {
      const rows = MAZES[level - 1];
      g.level = level;
      g.grid = rows;
      g.rows = rows.length;
      g.cols = rows[0].length;
      for (let y = 0; y < g.rows; y++) {
        for (let x = 0; x < g.cols; x++) {
          const c = rows[y][x];
          if (c === 'P') {
            g.px = x;
            g.py = y;
          } else if (c === 'E') {
            g.ex = x;
            g.ey = y;
          }
        }
      }
      g.trail = [];
      g.started = false;
      g.timerMs = 0;
      g.portalT = 0;
      g.lastTime = 0;
      g.fast = false;
    }

    function restartLevel(g) {
      loadLevel(g, g.level);
      g.state = 'playing';
    }

    function nextLevel(g) {
      if (g.level >= MAZES.length) {
        g.state = 'complete';
        return;
      }
      loadLevel(g, g.level + 1);
      g.state = 'playing';
    }

    // One cell per keypress: walls block, everything else is walkable.
    // Stepping onto the exit triggers the portal animation.
    function movePlayer(g, dx, dy) {
      const nx = g.px + dx;
      const ny = g.py + dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) return;
      if (g.grid[ny][nx] === '#') return;
      if (!g.started) g.started = true;
      g.trail.push({ x: g.px, y: g.py });
      if (g.trail.length > 12) g.trail.shift();
      g.px = nx;
      g.py = ny;
      if (nx === g.ex && ny === g.ey) {
        g.state = 'portal';
        g.portalT = 0;
        g.lastTime = Math.floor(g.timerMs / 1000);
        g.fast = g.lastTime < PAR[g.level - 1];
      }
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        if (g.started) g.timerMs += STEP;
      } else if (g.state === 'portal') {
        g.portalT += STEP;
        if (g.portalT >= PORTAL_MS) g.state = 'won';
      }
    }

    // ------------------------------------------------------------------
    // Rendering. Pure Canvas 2D: dark slate background, rounded
    // slate-blue wall blocks, checkerboard floor, pulsing green exit
    // portal, amber player dot with glow and a fading trail.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    // Rounded-rectangle path helper (no dependency on ctx.roundRect).
    function rr(ctx, x, y, w, hh, rad) {
      const q = Math.min(rad, w / 2, hh / 2);
      ctx.beginPath();
      ctx.moveTo(x + q, y);
      ctx.arcTo(x + w, y, x + w, y + hh, q);
      ctx.arcTo(x + w, y + hh, x, y + hh, q);
      ctx.arcTo(x, y + hh, x, y, q);
      ctx.arcTo(x, y, x + w, y, q);
      ctx.closePath();
    }

    function boardMetrics(g) {
      const areaH = H - HUD_H;
      const cell = Math.max(
        6,
        Math.floor(Math.min((W - 36) / g.cols, (areaH - 36) / g.rows)),
      );
      const ox = Math.floor((W - cell * g.cols) / 2);
      const oy = HUD_H + Math.floor((areaH - cell * g.rows) / 2);
      return { cell, ox, oy };
    }

    function drawExit(ctx, g, cell, ox, oy) {
      const cx = ox + g.ex * cell + cell / 2;
      const cy = oy + g.ey * cell + cell / 2;
      const pulse = 0.75 + 0.25 * Math.sin(g.frame * 0.09);
      // Soft green glow.
      const glowR = cell * 0.85 * pulse;
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, glowR);
      grad.addColorStop(0, 'rgba(96, 235, 138, 0.75)');
      grad.addColorStop(0.55, 'rgba(61, 220, 104, 0.28)');
      grad.addColorStop(1, 'rgba(61, 220, 104, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();
      // Pulsing ring.
      ctx.strokeStyle = '#5ce884';
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.3 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      // Bright core.
      ctx.fillStyle = '#c8ffd9';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.12 * pulse + 1, 0, Math.PI * 2);
      ctx.fill();
      // Portal-glow burst while the win animation plays.
      if (g.state === 'portal') {
        const p = Math.min(1, g.portalT / PORTAL_MS);
        ctx.strokeStyle = 'rgba(92, 232, 132, ' + (0.9 * (1 - p)).toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * (0.25 + p * 1.05), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(200, 255, 217, ' + (0.7 * (1 - p)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(cx, cy, cell * (0.12 + p * 0.65), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawTrail(ctx, g, cell, ox, oy) {
      const n = g.trail.length;
      for (let i = 0; i < n; i++) {
        const t = g.trail[i];
        const f = (i + 1) / (n + 1);
        ctx.fillStyle = 'rgba(255, 179, 64, ' + (0.32 * f).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(
          ox + t.x * cell + cell / 2,
          oy + t.y * cell + cell / 2,
          Math.max(1.5, cell * 0.13 * f + 1),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    function drawPlayer(ctx, g, cell, ox, oy) {
      if (g.state === 'won' || g.state === 'complete') return;
      const cx = ox + g.px * cell + cell / 2;
      const cy = oy + g.py * cell + cell / 2;
      let pr = cell * 0.32;
      let alpha = 1;
      if (g.state === 'portal') {
        // Shrink and fade into the portal as the animation plays.
        const p = Math.min(1, g.portalT / PORTAL_MS);
        pr = cell * 0.32 * (1 - p * 0.85);
        alpha = 1 - p * 0.65;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      // Warm glow.
      const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, pr * 2.4);
      glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
      glow.addColorStop(1, 'rgba(255, 179, 64, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, pr * 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Amber rounded dot.
      ctx.fillStyle = '#ffb340';
      rr(ctx, cx - pr, cy - pr, pr * 2, pr * 2, pr * 0.65);
      ctx.fill();
      // Specular highlight.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(cx - pr * 0.35, cy - pr * 0.35, pr * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBoard(ctx, g) {
      const { cell, ox, oy } = boardMetrics(g);
      // Checkerboard floor.
      for (let y = 0; y < g.rows; y++) {
        for (let x = 0; x < g.cols; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#1a2334' : '#1d2839';
          ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
        }
      }
      // Walls: rounded slate-blue blocks with a top highlight.
      const inset = Math.max(1, cell * 0.05);
      const r = Math.max(2, cell * 0.22);
      for (let y = 0; y < g.rows; y++) {
        for (let x = 0; x < g.cols; x++) {
          if (g.grid[y][x] !== '#') continue;
          const wx = ox + x * cell;
          const wy = oy + y * cell;
          ctx.fillStyle = '#3e5170';
          rr(ctx, wx + inset, wy + inset, cell - inset * 2, cell - inset * 2, r);
          ctx.fill();
          const hh = Math.max(2, cell * 0.14);
          ctx.fillStyle = 'rgba(170, 198, 240, 0.3)';
          rr(ctx, wx + inset, wy + inset, cell - inset * 2, hh, Math.min(r, hh / 2));
          ctx.fill();
        }
      }
      drawExit(ctx, g, cell, ox, oy);
      drawTrail(ctx, g, cell, ox, oy);
      drawPlayer(ctx, g, cell, ox, oy);
    }

    function drawHud(ctx, g) {
      ctx.fillStyle = '#0a0f1c';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = 'rgba(120, 150, 200, 0.3)';
      ctx.fillRect(0, HUD_H - 1, W, 1);
      const mid = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + g.level + '/' + MAZES.length, 14, mid);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      const sec = Math.floor(g.timerMs / 1000);
      ctx.fillText(tk('time') + ' ' + String(sec), W - 14, mid);
      ctx.textAlign = 'left';
    }

    function overlay(ctx, alpha) {
      ctx.fillStyle = 'rgba(6, 10, 22, ' + alpha + ')';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
    }

    function drawMenu(ctx, g) {
      overlay(ctx, 0.84);
      const cy = HUD_H + (H - HUD_H) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffcf5e';
      ctx.font = 'bold 36px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, cy - 70);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, cy - 10);
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, cy + 60);
      }
      ctx.textAlign = 'left';
    }

    function drawWon(ctx, g) {
      overlay(ctx, 0.82);
      const cy = HUD_H + (H - HUD_H) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Fast tint: gold when the par time was beaten, green otherwise.
      ctx.fillStyle = g.fast ? '#ffd23e' : '#8bff5e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('youWin'), W / 2, cy - 80);
      if (g.fast) {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.35)';
        ctx.fillRect(W / 2 - 110, cy - 58, 220, 2);
      }
      ctx.fillStyle = '#e8eefc';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(
        tk('level') + ' ' + g.level + '/' + MAZES.length + '   ' +
          tk('time') + ' ' + g.lastTime + 's',
        W / 2,
        cy - 20,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, cy + 50);
      }
      ctx.textAlign = 'left';
    }

    function drawComplete(ctx, g) {
      overlay(ctx, 0.84);
      const cy = HUD_H + (H - HUD_H) / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffcf5e';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, cy - 40);
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, cy + 40);
      }
      ctx.textAlign = 'left';
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0d1424';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      drawHud(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'won') drawWon(ctx, g);
      else if (g.state === 'complete') drawComplete(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: a mini maze tile in the same style as the panel.
    // ------------------------------------------------------------------
    function MazeIcon(props) {
      const size = (props && props.size) || 18;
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
          stroke: 'rgba(126, 168, 240, 0.45)',
          'stroke-width': 2,
        }),
        // Slate-blue wall blocks.
        h('rect', { x: 12, y: 12, width: 20, height: 6, rx: 2, fill: '#5a7099' }),
        h('rect', { x: 38, y: 12, width: 14, height: 6, rx: 2, fill: '#5a7099' }),
        h('rect', { x: 26, y: 24, width: 6, height: 14, rx: 2, fill: '#5a7099' }),
        h('rect', { x: 12, y: 32, width: 8, height: 6, rx: 2, fill: '#5a7099' }),
        h('rect', { x: 38, y: 24, width: 6, height: 14, rx: 2, fill: '#5a7099' }),
        h('rect', { x: 12, y: 46, width: 20, height: 6, rx: 2, fill: '#5a7099' }),
        // Amber player dot.
        h('circle', { cx: 18, cy: 24, r: 5, fill: '#ffb340' }),
        h('circle', { cx: 16.5, cy: 22.5, r: 1.5, fill: 'rgba(255, 255, 255, 0.8)' }),
        // Green exit portal.
        h('circle', {
          cx: 46,
          cy: 48,
          r: 6,
          fill: 'none',
          stroke: '#3ddc68',
          'stroke-width': 2.5,
        }),
        h('circle', { cx: 46, cy: 48, r: 2, fill: '#c8ffd9' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component.
    // ------------------------------------------------------------------
    function MazeGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: swipe wording + tap-to-confirm.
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

        // Keyboard input: arrows / WASD step one cell per press, R
        // restarts the current maze, Enter (or Space) confirms menus and
        // win screens. All game keys are preventDefault'ed so the page
        // never scrolls while playing.
        const DIR_CODES = {
          ArrowUp: { x: 0, y: -1 },
          KeyW: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 },
          KeyS: { x: 0, y: 1 },
          ArrowLeft: { x: -1, y: 0 },
          KeyA: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 },
          KeyD: { x: 1, y: 0 },
        };
        const GAME_KEYS = new Set([
          ...Object.keys(DIR_CODES),
          'KeyR',
          'KeyN',
          'Enter',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          const dir = DIR_CODES[e.code];
          if (dir) {
            if (g.state === 'playing') movePlayer(g, dir.x, dir.y);
            return;
          }
          if (e.code === 'KeyR') {
            if (g.state === 'playing' || g.state === 'won') restartLevel(g);
            return;
          }
          if (e.code === 'KeyN') {
            // Skip ahead — only from the win overlay.
            if (g.state === 'won') nextLevel(g);
            return;
          }
          // Enter / Space — context-sensitive confirm.
          if (g.state === 'menu') {
            g.state = 'playing';
          } else if (g.state === 'won') {
            nextLevel(g);
          } else if (g.state === 'complete') {
            loadLevel(g, 1);
            g.state = 'playing';
          }
        };

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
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
          vh = 716;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        // Map a pointer event to logical canvas coordinates.
        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        };

        // Swipe-to-step: press records a start point, release steps in
        // the dominant axis direction when the distance is >= SWIPE_MIN
        // (a shorter gesture is a tap — ignored while playing). The
        // slot is single and ownership-gated: extra fingers' pointerdown
        // are ignored and releases are matched by pointerId.
        const SWIPE_MIN = 24;
        let swipe = null; // { x, y, pid }

        const onPointerDown = (e) => {
          e.preventDefault();
          // Tap-to-confirm on menu / won / complete screens (all
          // pointer types — wave convention; keyboard-only before),
          // mirroring Enter / Space semantics.
          if (g.state === 'menu') {
            g.state = 'playing';
            return;
          }
          if (g.state === 'won') {
            nextLevel(g);
            return;
          }
          if (g.state === 'complete') {
            loadLevel(g, 1);
            g.state = 'playing';
            return;
          }
          if (g.state !== 'playing') return; // portal animation: ignore
          if (swipe) return; // one swipe at a time
          const p = toLogical(e);
          swipe = { x: p.x, y: p.y, pid: e.pointerId };
        };

        const onPointerUp = (e) => {
          if (!swipe || e.pointerId !== swipe.pid) return;
          const p = toLogical(e);
          const dx = p.x - swipe.x;
          const dy = p.y - swipe.y;
          swipe = null;
          if (g.state !== 'playing') return;
          if (Math.abs(dx) < SWIPE_MIN && Math.abs(dy) < SWIPE_MIN) return; // tap
          if (Math.abs(dx) >= Math.abs(dy)) {
            movePlayer(g, dx > 0 ? 1 : -1, 0);
          } else {
            movePlayer(g, 0, dy > 0 ? 1 : -1);
          }
        };

        const onPointerCancel = (e) => {
          if (!swipe || e.pointerId !== swipe.pid) return;
          swipe = null;
        };

        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerCancel);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerCancel);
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
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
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
              background: '#000',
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
          'maze: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 72,
              locale: NS,
              label: () => t('panel.label'),
            },
            MazeIcon,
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
            MazeGame,
          ),
        );
      },
    };
  },
});