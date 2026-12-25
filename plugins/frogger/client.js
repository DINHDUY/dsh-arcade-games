// Frogger — a client panel plugin: the road/river crossing classic
// rendered on an HTML5 canvas as a native Harness Web UI panel.
// Everything (game loop, rendering, input) runs in the browser; the host
// side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 36) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/frogger',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'frogger.panel';
    const PANEL_ID = 'frogger';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share one key set.
    const DICTS = {
      en: {
        'panel.label': 'Frogger',
        title: 'Frogger',
        controls: 'Move: arrows / WASD · Start: Enter',
        controlsTouch: 'Tap ◀ ▲ ▼ ▶ to hop · Tap START to begin',
        score: 'SCORE',
        lives: 'LIVES',
        level: 'LEVEL',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP START TO BEGIN',
        startBtn: 'START',
      },

      zh: {
        'panel.label': '青蛙过河',
        title: '青蛙过河',
        controls: '移动：方向键 / WASD · 开始：回车键',
        controlsTouch: '点击 ◀ ▲ ▼ ▶ 移动 · 点击「开始」开始游戏',
        score: '分数',
        lives: '生命',
        level: '关卡',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击「开始」开始游戏',
        startBtn: '开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect tablets/phones and show an on-screen
    // control bar (◀ ▲ ▼ ▶ hop taps calling the same tryMove the
    // keyboard uses + a START tap), make the canvas tappable to start
    // from the menu / game-over screens, and switch hint wording.
    // Keyboard input is never gated. Re-checks on resize / orientation
    // / pointer changes.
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
    // Geometry constants (logical canvas coordinates).
    // ------------------------------------------------------------------
    const CELL = 40; // one grid cell in px
    const COLS = 14; // 14 columns
    const ROWS = 14; // 14 rows
    const HUD_H = 30; // top HUD strip height
    const W = COLS * CELL; // 560
    const H = HUD_H + ROWS * CELL; // 590

    // Playfield rows in canvas order (0 = top). The spec numbers rows
    // from the bottom: spec row r == canvas row 13 - r.
    //   canvas row 0      -> goal zone (5 nest slots)
    //   canvas rows 1-5   -> river (5 lanes of logs / lily pads)
    //   canvas row 6      -> median safe zone
    //   canvas rows 7-12  -> road (6 car lanes)
    //   canvas row 13     -> start safe zone
    const GOAL_ROW = 0;
    const RIVER_TOP = 1;
    const RIVER_BOT = 5;
    const MEDIAN_ROW = 6;
    const ROAD_TOP = 7;
    const ROAD_BOT = 12;
    const START_ROW = 13;

    const NEST_COLS = [1, 4, 7, 10, 13];
    const MAX_LIVES = 3;
    const LEVEL_TIME = 40 * 60; // ~40 s per level, in 60 Hz ticks
    const STEP = 1000 / 60; // fixed-timestep accumulator step (ms)

    // Road lane configs (canvas rows 7..12): direction alternates and
    // speeds vary; `items` are car rects in cell units.
    const ROAD_CFG = [
      { row: ROAD_TOP, dir: 1, v: 0.05 },
      { row: ROAD_TOP + 1, dir: -1, v: 0.065 },
      { row: ROAD_TOP + 2, dir: 1, v: 0.04 },
      { row: ROAD_TOP + 3, dir: -1, v: 0.075 },
      { row: ROAD_TOP + 4, dir: 1, v: 0.055 },
      { row: ROAD_BOT, dir: -1, v: 0.045 },
    ];

    // River lane configs (canvas rows 1..5): logs and lily pads drift.
    // kind 'log' = brown plank, 'pad' = single-cell lily pad.
    const RIVER_CFG = [
      { row: RIVER_TOP, dir: 1, v: 0.035, kind: 'log', len: 3, n: 2, period: 7 },
      { row: RIVER_TOP + 1, dir: -1, v: 0.045, kind: 'log', len: 2, n: 3, period: 5 },
      { row: RIVER_TOP + 2, dir: 1, v: 0.03, kind: 'pad', len: 1, n: 4, period: 3.5 },
      { row: RIVER_TOP + 3, dir: -1, v: 0.05, kind: 'log', len: 3, n: 2, period: 7.5 },
      { row: RIVER_BOT, dir: 1, v: 0.04, kind: 'log', len: 2, n: 3, period: 5.5 },
    ];

    const CAR_COLORS = ['#e74c3c', '#f39c12', '#9b59b6', '#1abc9c', '#3498db', '#e67e22'];

    // ------------------------------------------------------------------
    // Game state helpers.
    // ------------------------------------------------------------------
    function buildLanes() {
      const lanes = [];
      for (let i = 0; i < ROAD_CFG.length; i++) {
        const cfg = ROAD_CFG[i];
        const items = [];
        for (let k = 0; k < 3; k++) items.push({ x: k * 5.5 - 2, len: 2 });
        lanes.push({
          row: cfg.row,
          kind: 'road',
          dir: cfg.dir,
          v: cfg.v,
          period: 5.5 * 3,
          color: CAR_COLORS[i % CAR_COLORS.length],
          items,
        });
      }
      for (let i = 0; i < RIVER_CFG.length; i++) {
        const cfg = RIVER_CFG[i];
        const items = [];
        for (let k = 0; k < cfg.n; k++) items.push({ x: k * cfg.period - 2, len: cfg.len });
        lanes.push({
          row: cfg.row,
          kind: cfg.kind === 'pad' ? 'pad' : 'log',
          dir: cfg.dir,
          v: cfg.v,
          period: cfg.period * cfg.n,
          items,
        });
      }
      return lanes;
    }

    function createGame() {
      const g = {
        state: 'menu', // 'menu' | 'playing' | 'dying' | 'gameover'
        frame: 0,
        score: 0,
        lives: MAX_LIVES,
        level: 1,
        time: LEVEL_TIME,
        nests: NEST_COLS.map(() => false),
        lanes: buildLanes(),
        frog: { x: 7.5, row: START_ROW, riding: null },
        hop: null, // { fx, fy, tx, ty, t, dur } — visual hop only
        deadT: 0,
        deathCause: '', // 'splash' | 'crash' | 'time' | 'drift'
      };
      return g;
    }

    function spawnFrog(g) {
      g.frog = { x: 7.5, row: START_ROW, riding: null };
      g.hop = null;
      g.time = LEVEL_TIME;
    }

    function startGame(g) {
      g.score = 0;
      g.lives = MAX_LIVES;
      g.level = 1;
      g.nests = NEST_COLS.map(() => false);
      g.lanes = buildLanes();
      spawnFrog(g);
      g.state = 'playing';
    }

    function speedFactor(g) {
      return Math.pow(1.1, g.level - 1); // +10% per level
    }

    function laneAt(g, row) {
      for (let i = 0; i < g.lanes.length; i++) {
        if (g.lanes[i].row === row) return g.lanes[i];
      }
      return null;
    }

    function die(g, cause) {
      if (g.state !== 'playing') return;
      g.state = 'dying';
      g.deadT = 55;
      g.deathCause = cause;
      g.frog.riding = null;
      g.hop = null;
    }

    function levelUp(g) {
      g.score += 1500;
      g.level += 1;
      g.nests = NEST_COLS.map(() => false);
      spawnFrog(g);
    }

    // One-shot hop: move the frog one cell and evaluate the landing.
    function tryMove(g, dx, dy) {
      if (g.state !== 'playing' || g.hop) return;
      const f = g.frog;
      const col = Math.min(COLS - 1, Math.max(0, Math.floor(f.x) + dx));
      const row = f.row + dy;
      if (row < 0 || row > ROWS - 1) return; // cannot leave the field
      if (row === f.row && col === Math.floor(f.x)) return; // no-op at edges

      const prevX = f.x;
      const prevRow = f.row;
      f.x = col + 0.5;
      f.row = row;
      f.riding = null;
      g.hop = { fx: prevX, fy: prevRow, tx: f.x, ty: row, t: 0, dur: 8 };

      if (row === GOAL_ROW) {
        const slot = NEST_COLS.indexOf(col);
        if (slot >= 0 && !g.nests[slot]) {
          g.nests[slot] = true;
          g.score += 50;
          if (g.nests.every(Boolean)) levelUp(g);
        } else {
          die(g, 'crash'); // filled nest or wall between nests
        }
        return;
      }

      if (row >= RIVER_TOP && row <= RIVER_BOT) {
        const lane = laneAt(g, row);
        for (let i = 0; i < lane.items.length; i++) {
          const it = lane.items[i];
          if (f.x >= it.x + 0.2 && f.x <= it.x + it.len - 0.2) {
            f.riding = it;
            return;
          }
        }
        die(g, 'splash'); // water without a log
        return;
      }

      // Road / safe rows: cars are checked every tick in update().
    }

    function update(g) {
      g.frame++;

      // Drift cars / logs / pads in every state (animated backdrop).
      const f = speedFactor(g);
      for (let i = 0; i < g.lanes.length; i++) {
        const lane = g.lanes[i];
        const span = lane.period;
        for (let k = 0; k < lane.items.length; k++) {
          const it = lane.items[k];
          it.x += lane.dir * lane.v * f;
          if (lane.dir > 0 && it.x > COLS + 1) it.x -= span;
          if (lane.dir < 0 && it.x + it.len < -1) it.x += span;
        }
      }

      if (g.state === 'playing') {
        if (g.hop) {
          g.hop.t++;
          if (g.hop.t >= g.hop.dur) g.hop = null;
        }

        const frog = g.frog;

        // Ride the log / pad: drift with it each frame.
        if (frog.riding) {
          const lane = laneAt(g, frog.row);
          frog.x += lane.dir * lane.v * f;
          if (frog.x < 0.25 || frog.x > COLS - 0.25) {
            die(g, 'drift'); // carried off-screen
            return;
          }
        }

        // Car collision on road rows.
        if (frog.row >= ROAD_TOP && frog.row <= ROAD_BOT) {
          const lane = laneAt(g, frog.row);
          for (let k = 0; k < lane.items.length; k++) {
            const it = lane.items[k];
            if (frog.x + 0.35 > it.x && frog.x - 0.35 < it.x + it.len) {
              die(g, 'crash');
              return;
            }
          }
        }

        // Per-level countdown.
        g.time--;
        if (g.time <= 0) {
          die(g, 'time');
        }
      } else if (g.state === 'dying') {
        g.deadT--;
        if (g.deadT <= 0) {
          g.lives--;
          if (g.lives <= 0) {
            g.state = 'gameover';
          } else {
            spawnFrog(g);
            g.state = 'playing';
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // Canvas drawing helpers.
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, hh, r) {
      const rad = Math.min(r, w / 2, hh / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + hh, rad);
      ctx.arcTo(x + w, y + hh, x, y + hh, rad);
      ctx.arcTo(x, y + hh, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function drawFrog(ctx, cx, cy, scale) {
      const s = 30 * scale;
      const x = cx - s / 2;
      const y = cy - s / 2;
      ctx.fillStyle = '#3ddc68';
      rr(ctx, x, y, s, s, 8 * scale);
      ctx.fill();
      ctx.strokeStyle = '#1e8f43';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Eye dots.
      const eo = 8 * scale;
      const er = 4.5 * scale;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - eo, y + 6 * scale, er, 0, Math.PI * 2);
      ctx.arc(cx + eo, y + 6 * scale, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b1020';
      ctx.beginPath();
      ctx.arc(cx - eo, y + 6 * scale, er * 0.45, 0, Math.PI * 2);
      ctx.arc(cx + eo, y + 6 * scale, er * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBoard(ctx, g) {
      const y0 = (row) => HUD_H + row * CELL;

      // Goal zone.
      ctx.fillStyle = '#0f3d22';
      ctx.fillRect(0, y0(GOAL_ROW), W, CELL);
      for (let i = 0; i < NEST_COLS.length; i++) {
        const nx = NEST_COLS[i] * CELL;
        if (g.nests[i]) {
          // Filled slot: a happy frog head.
          ctx.fillStyle = '#1e8f43';
          rr(ctx, nx + 4, y0(GOAL_ROW) + 6, CELL - 8, CELL - 12, 8);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(nx + CELL / 2 - 7, y0(GOAL_ROW) + 14, 3.5, 0, Math.PI * 2);
          ctx.arc(nx + CELL / 2 + 7, y0(GOAL_ROW) + 14, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Empty slot: dashed target.
          ctx.strokeStyle = 'rgba(139, 255, 94, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          rr(ctx, nx + 5, y0(GOAL_ROW) + 6, CELL - 10, CELL - 12, 8);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // River lanes.
      for (let row = RIVER_TOP; row <= RIVER_BOT; row++) {
        ctx.fillStyle = row % 2 === RIVER_TOP % 2 ? '#123f7a' : '#0f3768';
        ctx.fillRect(0, y0(row), W, CELL);
      }
      for (let i = 0; i < g.lanes.length; i++) {
        const lane = g.lanes[i];
        if (lane.kind !== 'log' && lane.kind !== 'pad') continue;
        const y = y0(lane.row);
        for (let k = 0; k < lane.items.length; k++) {
          const it = lane.items[k];
          const px = it.x * CELL;
          const pw = it.len * CELL;
          if (lane.kind === 'log') {
            ctx.fillStyle = '#7a4a24';
            rr(ctx, px + 2, y + 6, pw - 4, CELL - 12, 10);
            ctx.fill();
            ctx.strokeStyle = '#5b3416';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (let s = 1; s < it.len; s++) {
              ctx.moveTo(px + s * CELL, y + 9);
              ctx.lineTo(px + s * CELL, y + CELL - 9);
            }
            ctx.stroke();
          } else {
            ctx.fillStyle = '#2e8b4f';
            ctx.beginPath();
            ctx.arc(px + CELL / 2, y + CELL / 2, CELL / 2 - 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.beginPath();
            ctx.arc(px + CELL / 2 - 4, y + CELL / 2 - 4, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Median safe zone.
      ctx.fillStyle = '#1f7a3d';
      ctx.fillRect(0, y0(MEDIAN_ROW), W, CELL);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let c = 0; c < COLS; c += 2) {
        ctx.fillRect(c * CELL, y0(MEDIAN_ROW), CELL, CELL);
      }

      // Road lanes with alternating asphalt and dashed lane lines.
      for (let row = ROAD_TOP; row <= ROAD_BOT; row++) {
        ctx.fillStyle = (row - ROAD_TOP) % 2 === 0 ? '#2b2b33' : '#24242c';
        ctx.fillRect(0, y0(row), W, CELL);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 12]);
      ctx.beginPath();
      for (let row = ROAD_TOP; row < ROAD_BOT; row++) {
        const y = y0(row) + CELL;
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Cars.
      for (let i = 0; i < g.lanes.length; i++) {
        const lane = g.lanes[i];
        if (lane.kind !== 'road') continue;
        const y = y0(lane.row);
        for (let k = 0; k < lane.items.length; k++) {
          const it = lane.items[k];
          const px = it.x * CELL;
          const pw = it.len * CELL;
          ctx.fillStyle = lane.color;
          rr(ctx, px + 2, y + 5, pw - 4, CELL - 10, 7);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
          rr(ctx, px + 6, y + 9, pw - 12, 7, 3);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.lineWidth = 1.5;
          rr(ctx, px + 2, y + 5, pw - 4, CELL - 10, 7);
          ctx.stroke();
        }
      }

      // Start safe zone.
      ctx.fillStyle = '#1f7a3d';
      ctx.fillRect(0, y0(START_ROW), W, CELL);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let c = 0; c < COLS; c += 2) {
        ctx.fillRect(c * CELL, y0(START_ROW), CELL, CELL);
      }

      // Thin separators between zones.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const row of [GOAL_ROW + 1, RIVER_BOT + 1, ROAD_TOP - 1, ROAD_BOT + 1]) {
        const y = y0(row);
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
    }

    function drawHud(ctx, g) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(90, 220, 130, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      const midY = HUD_H / 2;

      // Score.
      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = '#e8f6ff';
      ctx.textAlign = 'left';
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(6, '0'), 10, midY);

      // Lives: label + one dot per remaining life.
      ctx.fillStyle = '#9fb3c8';
      ctx.font = '11px monospace';
      ctx.fillText(tk('lives'), 170, midY);
      for (let i = 0; i < g.lives; i++) {
        ctx.fillStyle = '#3ddc68';
        rr(ctx, 212 + i * 16, midY - 5, 10, 10, 3);
        ctx.fill();
      }

      // Level.
      ctx.fillStyle = '#9fb3c8';
      ctx.font = '11px monospace';
      ctx.fillText(tk('level') + ' ' + g.level, 280, midY);

      // Time: plain countdown number, flashing red under 10 s.
      const secs = Math.max(0, Math.ceil(g.time / 60));
      const urgent = secs <= 10 && g.state === 'playing';
      if (!urgent || g.frame % 30 < 18) {
        ctx.fillStyle = urgent ? '#ff5555' : '#ffd23e';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(String(secs).padStart(2, '0'), W - 10, midY);
      }
      ctx.textAlign = 'left';
    }

    function drawOverlay(ctx, g) {
      if (g.state !== 'menu' && g.state !== 'gameover') return;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(tk('title'), W / 2, H / 2 - 90);

      if (g.state === 'gameover') {
        ctx.fillStyle = '#ff5555';
        ctx.font = 'bold 24px monospace';
        ctx.fillText(tk('gameOver'), W / 2, H / 2 - 40);
        ctx.fillStyle = '#e8f6ff';
        ctx.font = '15px monospace';
        ctx.fillText(tk('score') + ' ' + g.score, W / 2, H / 2);
      }

      ctx.fillStyle = '#9fb3c8';
      ctx.font = '14px monospace';
      ctx.fillText(tk('controls'), W / 2, H / 2 + (g.state === 'gameover' ? 34 : -30));

      if (g.frame % 60 < 40) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H / 2 + 70,
        );
      }
      ctx.textAlign = 'left';
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, H);

      drawBoard(ctx, g);

      // Frog: interpolate the visual hop; squash on death.
      const f = g.frog;
      let fx = f.x;
      let fy = f.row;
      let scale = 1;
      if (g.hop) {
        const p = Math.min(1, g.hop.t / g.hop.dur);
        fx = g.hop.fx + (g.hop.tx - g.hop.fx) * p;
        fy = g.hop.fy + (g.hop.ty - g.hop.fy) * p;
        scale = 1 + 0.22 * Math.sin(Math.PI * p);
      }
      const cx = fx * CELL;
      const cy = HUD_H + fy * CELL + CELL / 2;

      if (g.state === 'dying') {
        // Splash / crash flash at the death spot.
        const t = 1 - g.deadT / 55;
        ctx.globalAlpha = 1 - t * 0.7;
        ctx.fillStyle = g.deathCause === 'crash' ? '#ff5555' : '#6fc3ff';
        ctx.beginPath();
        ctx.arc(cx, cy, 10 + t * 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (g.deathCause === 'crash') {
          drawFrog(ctx, cx, cy, Math.max(0.3, 1 - t));
        }
      } else if (g.state === 'playing' || g.state === 'menu') {
        drawFrog(ctx, cx, cy, scale);
      }

      drawHud(ctx, g);
      drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile, lane stripes, green frog square.
    // ------------------------------------------------------------------
    function FroggerIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: props && props.size ? props.size : 20,
          height: props && props.size ? props.size : 20,
          'aria-hidden': true,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(90, 220, 130, 0.45)',
          'stroke-width': 2,
        }),
        // Lane stripes: river band, median, road band.
        h('rect', { x: 8, y: 10, width: 48, height: 12, fill: '#123f7a' }),
        h('rect', { x: 12, y: 13, width: 14, height: 6, rx: 3, fill: '#7a4a24' }),
        h('rect', { x: 36, y: 13, width: 10, height: 6, rx: 3, fill: '#7a4a24' }),
        h('rect', { x: 8, y: 24, width: 48, height: 5, fill: '#1f7a3d' }),
        h('rect', { x: 8, y: 31, width: 48, height: 12, fill: '#2b2b33' }),
        h('rect', { x: 12, y: 34, width: 14, height: 6, rx: 2, fill: '#e74c3c' }),
        h('rect', { x: 38, y: 34, width: 12, height: 6, rx: 2, fill: '#f39c12' }),
        // Frog square with eye dots.
        h('rect', { x: 24, y: 46, width: 16, height: 12, rx: 4, fill: '#3ddc68' }),
        h('circle', { cx: 29, cy: 49, r: 2, fill: '#ffffff' }),
        h('circle', { cx: 35, cy: 49, r: 2, fill: '#ffffff' }),
        h('circle', { cx: 29, cy: 49, r: 1, fill: '#0b1020' }),
        h('circle', { cx: 35, cy: 49, r: 1, fill: '#0b1020' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component: fixed-timestep canvas game with letterboxing.
    // ------------------------------------------------------------------
    function FroggerGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Bridge from the on-screen touch controls into the game state.
      const gameRef = useRef(null);
      // Touch device auto-detection: control bar + hint wording.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();
        gameRef.current = g;
        let raf = 0;
        let last = 0;
        let acc = 0;
        let scale = 1;
        let dpr = 1;
        let cssW = 680; // fallback when the wrapper rect is 0
        let cssH = 560;

        function resize() {
          const rect = wrap.getBoundingClientRect();
          cssW = rect.width > 0 ? rect.width : 680;
          cssH = rect.height > 0 ? rect.height : 560;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(cssW * dpr));
          canvas.height = Math.max(1, Math.round(cssH * dpr));
          canvas.style.width = cssW + 'px';
          canvas.style.height = cssH + 'px';
          // Letterbox: fit the logical canvas inside the wrapper.
          scale = Math.min(cssW / W, cssH / H);
        }

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();

        function frame(now) {
          raf = requestAnimationFrame(frame);
          if (!last) last = now;
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0; // drop the backlog on slow frames

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#0b1020';
          ctx.fillRect(0, 0, cssW, cssH);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          const ox = (cssW / scale - W) / 2;
          const oy = (cssH / scale - H) / 2;
          ctx.translate(ox, oy);
          draw(ctx, g);
        }
        raf = requestAnimationFrame(frame);

        const KEYS = {
          ArrowUp: [0, -1],
          KeyW: [0, -1],
          ArrowDown: [0, 1],
          KeyS: [0, 1],
          ArrowLeft: [-1, 0],
          KeyA: [-1, 0],
          ArrowRight: [1, 0],
          KeyD: [1, 0],
        };

        function onKeyDown(e) {
          const move = KEYS[e.code];
          if (move) {
            e.preventDefault();
            if (!e.repeat) tryMove(g, move[0], move[1]);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            if (g.state === 'menu' || g.state === 'gameover') startGame(g);
          }
        }
        window.addEventListener('keydown', onKeyDown);
        // Touch: tapping the canvas starts from the menu / game-over
        // screens (same as Enter / Space). During play the on-screen
        // D-pad handles hops, so canvas taps are ignored then.
        const onCanvasPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'gameover') {
            e.preventDefault();
            startGame(g);
          }
        };
        canvas.addEventListener('pointerdown', onCanvasPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        };
      }, []);

      // ◀ ▲ ▼ ▶ are tap buttons calling the same tryMove the arrow keys
      // call (frogger moves one hop per press); START taps do what
      // Enter / Space do. Keyboard input is never gated.
      const hopProps = (dx, dy) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (g) tryMove(g, dx, dy);
        },
      });
      const startProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (g && (g.state === 'menu' || g.state === 'gameover')) {
            startGame(g);
          }
        },
      };
      const ctlBtnStyle = {
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'transparent',
        color: 'inherit',
        borderRadius: 8,
        minWidth: 44,
        minHeight: 44,
        fontSize: 15,
        cursor: 'pointer',
        touchAction: 'manipulation',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        padding: '0 10px',
      };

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
        // Header bar.
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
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
            props.t ? props.t('panel.label') : 'Frogger',
          ),
          h(
            'span',
            {
              style: {
                color: 'var(--dsw-alias-label-secondary)',
                fontSize: 12,
                textAlign: 'right',
              },
            },
            touchUIFlag
              ? props.t
                ? props.t('controlsTouch')
                : 'Tap ◀ ▲ ▼ ▶ to hop · Tap START to begin'
              : props.t
                ? props.t('controls')
                : 'Move: arrows / WASD · Start: Enter',
          ),
        ),
        // Canvas wrapper: flex-grow area, centered, letterboxed canvas.
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: '1 1 auto',
              minHeight: 0,
              overflow: 'hidden',
              padding: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': props.t ? props.t('panel.label') : 'Frogger',
            style: {
              display: 'block',
              // Touch-only: tap-to-start on the menu / game-over
              // screens; keep page gestures from double-tap-zooming.
              touchAction: 'manipulation',
            },
          }),
        ),
        // Touch-only control bar: ◀ ▲ ▼ ▶ hop taps + START. Hidden on
        // desktop (arrows / WASD / Enter / Space remain the only
        // inputs there).
        dev.touchUI
          ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 16px',
                  paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))',
                  borderTop: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  flexShrink: 0,
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                },
              },
              h(
                'div',
                { style: { display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '◀',
                    ...hopProps(-1, 0),
                    style: ctlBtnStyle,
                  },
                  '◀',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▲',
                    ...hopProps(0, -1),
                    style: ctlBtnStyle,
                  },
                  '▲',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▼',
                    ...hopProps(0, 1),
                    style: ctlBtnStyle,
                  },
                  '▼',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▶',
                    ...hopProps(1, 0),
                    style: ctlBtnStyle,
                  },
                  '▶',
                ),
              ),
              h(
                'div',
                { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': props.t ? props.t('startBtn') : 'START',
                    ...startProps,
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  props.t ? props.t('startBtn') : 'START',
                ),
              ),
            )
          : null,
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'frogger: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 36,
              locale: NS,
              label: () => t('panel.label'),
            },
            FroggerIcon,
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
            FroggerGame,
          ),
        );
      },
    };
  },
});