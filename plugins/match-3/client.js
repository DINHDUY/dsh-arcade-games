// Match 3 — a client panel plugin: a canvas match-3 puzzle presented as a
// native Harness Web UI panel. Everything (board logic, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 61) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/match-3',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'match-3.panel';
    const PANEL_ID = 'match-3';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share one key set.
    const DICTS = {
      en: {
        'panel.label': 'Match 3',
        title: 'Match 3',
        controls:
          'Drag or click two adjacent gems to swap · match 3 or more',
        controlsTouch: 'Drag or tap two adjacent gems to swap · match 3 or more',
        level: 'LEVEL',
        score: 'SCORE',
        target: 'TARGET',
        moves: 'MOVES',
        combo: 'COMBO',
        youWin: 'YOU WIN!',
        gameOver: 'OUT OF MOVES',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '开心消消乐',
        title: '开心消消乐',
        controls: '拖动或点击相邻宝石交换 · 三个及以上同色即可消除',
        controlsTouch: '拖动或点按相邻宝石交换 · 三个及以上同色即可消除',
        level: '关卡',
        score: '分数',
        target: '目标',
        moves: '步数',
        combo: '连击',
        youWin: '过关啦！',
        gameOver: '步数用尽',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: drag-or-tap gem swapping and tap-anywhere
    // overlays are pointer-native. The wave adds one multi-touch
    // guard: only the finger that pressed a gem first steers the
    // pending drag/tap (later fingers are ignored until it lifts),
    // plus wording variants. Auto-detected via ontouchstart /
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

    // Translation helper: T is bound to the locale service at plugin
    // entry; until then (and on any failure) keys render as-is.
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
    // Board / animation constants.
    // ------------------------------------------------------------------
    const COLS = 8;
    const ROWS = 8;
    const CELL = 68;
    const W = 640;
    const H = 740;
    const BOARD_W = COLS * CELL; // 544
    const BOARD_H = ROWS * CELL; // 544
    const BOARD_X = (W - BOARD_W) / 2; // 48
    const BOARD_Y = 140;
    const HUD_H = 120;

    const MOVES_PER_LEVEL = 25;
    const SWAP_FRAMES = 10; // slide animation for a swap
    const SWAPBACK_FRAMES = 12; // ~200 ms shake for an invalid swap
    const POP_FRAMES = 14; // gem pop while clearing
    const FALL_FRAMES_PER_CELL = 8; // gravity speed
    const SHUFFLE_FRAMES = 30; // auto-reshuffle flash

    // Six gem kinds: distinct colors and shapes so the board stays
    // readable for color-blind players.
    const GEM_COLORS = [
      '#ff4d5a', // red
      '#ff9838', // orange
      '#ffd23e', // yellow
      '#3ddc68', // green
      '#38c8ff', // cyan
      '#b06cff', // violet
    ];
    const GEM_LIGHT = [
      '#ffc2c6',
      '#ffd9b0',
      '#fff3c0',
      '#c0ffd6',
      '#c0efff',
      '#e6ccff',
    ];

    const FONT = '"Segoe UI", system-ui, sans-serif';

    function targetFor(level) {
      return 1500 + (level - 1) * 800;
    }

    function idx(x, y) {
      return x + ',' + y;
    }

    function randType() {
      return Math.floor(Math.random() * 6);
    }

    function newGem(t) {
      return { t: t == null ? randType() : t, sp: null };
    }

    function swapCells(grid, ax, ay, bx, by) {
      const tmp = grid[ay][ax];
      grid[ay][ax] = grid[by][bx];
      grid[by][bx] = tmp;
    }

    // ------------------------------------------------------------------
    // Board generation: no pre-existing matches, and at least one legal
    // move is guaranteed (whole-board retry).
    // ------------------------------------------------------------------
    function fillBoard(grid) {
      for (let attempt = 0; attempt < 50; attempt++) {
        for (let y = 0; y < ROWS; y++) {
          grid[y] = grid[y] || [];
          for (let x = 0; x < COLS; x++) {
            let t;
            do {
              t = randType();
            } while (
              (x >= 2 &&
                grid[y][x - 1] &&
                grid[y][x - 1].t === t &&
                grid[y][x - 2] &&
                grid[y][x - 2].t === t) ||
              (y >= 2 &&
                grid[y - 1][x] &&
                grid[y - 1][x].t === t &&
                grid[y - 2][x] &&
                grid[y - 2][x].t === t)
            );
            grid[y][x] = newGem(t);
          }
        }
        if (hasMove(grid)) return;
      }
    }

    function createsMatchAt(grid, x, y) {
      const cell = grid[y][x];
      if (!cell) return false;
      const t = cell.t;
      let n = 1;
      for (let i = x - 1; i >= 0 && grid[y][i] && grid[y][i].t === t; i--) n++;
      for (let i = x + 1; i < COLS && grid[y][i] && grid[y][i].t === t; i++)
        n++;
      if (n >= 3) return true;
      n = 1;
      for (let i = y - 1; i >= 0 && grid[i][x] && grid[i][x].t === t; i--) n++;
      for (let i = y + 1; i < ROWS && grid[i][x] && grid[i][x].t === t; i++)
        n++;
      return n >= 3;
    }

    function hasMove(grid) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (x + 1 < COLS) {
            swapCells(grid, x, y, x + 1, y);
            const ok =
              createsMatchAt(grid, x, y) || createsMatchAt(grid, x + 1, y);
            swapCells(grid, x, y, x + 1, y);
            if (ok) return true;
          }
          if (y + 1 < ROWS) {
            swapCells(grid, x, y, x, y + 1);
            const ok =
              createsMatchAt(grid, x, y) || createsMatchAt(grid, x, y + 1);
            swapCells(grid, x, y, x, y + 1);
            if (ok) return true;
          }
        }
      }
      return false;
    }

    // ------------------------------------------------------------------
    // Match detection: maximal horizontal / vertical runs of 3+.
    // ------------------------------------------------------------------
    function findRuns(grid) {
      const runs = [];
      for (let y = 0; y < ROWS; y++) {
        let x = 0;
        while (x < COLS) {
          const c = grid[y][x];
          if (!c) {
            x++;
            continue;
          }
          let x2 = x + 1;
          while (x2 < COLS && grid[y][x2] && grid[y][x2].t === c.t) x2++;
          if (x2 - x >= 3)
            runs.push({ dir: 'h', x0: x, y0: y, len: x2 - x, t: c.t });
          x = x2;
        }
      }
      for (let x = 0; x < COLS; x++) {
        let y = 0;
        while (y < ROWS) {
          const c = grid[y][x];
          if (!c) {
            y++;
            continue;
          }
          let y2 = y + 1;
          while (y2 < ROWS && grid[y2][x] && grid[y2][x].t === c.t) y2++;
          if (y2 - y >= 3)
            runs.push({ dir: 'v', x0: x, y0: y, len: y2 - y, t: c.t });
          y = y2;
        }
      }
      return runs;
    }

    // Turn a set of runs into: the cells to clear, the special gems to
    // spawn (match-4 → striped, match-5 or L/T → bomb), and the list of
    // special-gem triggers with how many extra cells each blast added.
    function analyzeRuns(grid, runs, lastSwap) {
      const clear = new Set();
      const hRuns = [];
      const vRuns = [];
      for (const r of runs) {
        r.keys = new Set();
        for (let i = 0; i < r.len; i++) {
          const x = r.dir === 'h' ? r.x0 + i : r.x0;
          const y = r.dir === 'h' ? r.y0 : r.y0 + i;
          const k = idx(x, y);
          r.keys.add(k);
          clear.add(k);
        }
        (r.dir === 'h' ? hRuns : vRuns).push(r);
      }
      const inH = new Set();
      const inV = new Set();
      for (const r of hRuns) for (const k of r.keys) inH.add(k);
      for (const r of vRuns) for (const k of r.keys) inV.add(k);

      const plans = [];
      const usedSpawn = new Set();
      const consumed = new Set();

      // L / T shapes: a cell shared by a horizontal and a vertical run.
      for (const k of inH) {
        if (!inV.has(k)) continue;
        const hr = hRuns.find((r) => r.keys.has(k));
        const vr = vRuns.find((r) => r.keys.has(k));
        if (!hr || !vr || consumed.has(hr) || consumed.has(vr)) continue;
        consumed.add(hr);
        consumed.add(vr);
        const parts = k.split(',');
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        if (!usedSpawn.has(k)) {
          usedSpawn.add(k);
          plans.push({ x, y, t: grid[y][x].t, sp: 'bomb' });
        }
      }

      // Straight runs: 4 → striped (orientation from match direction),
      // 5+ → bomb. Prefer the gem the player just swapped into place.
      for (const r of runs) {
        if (consumed.has(r) || r.len < 4) continue;
        let pick = null;
        if (lastSwap) {
          for (const c of lastSwap) {
            if (r.keys.has(idx(c.x, c.y))) {
              pick = c;
              break;
            }
          }
        }
        let sx;
        let sy;
        if (pick) {
          sx = pick.x;
          sy = pick.y;
        } else {
          const mid = Math.floor(r.len / 2);
          sx = r.dir === 'h' ? r.x0 + mid : r.x0;
          sy = r.dir === 'h' ? r.y0 : r.y0 + mid;
        }
        const k = idx(sx, sy);
        if (usedSpawn.has(k)) continue;
        usedSpawn.add(k);
        plans.push({
          x: sx,
          y: sy,
          t: r.t,
          sp: r.len >= 5 ? 'bomb' : r.dir === 'h' ? 'row' : 'col',
        });
      }

      // Spawn cells survive the clear and become specials.
      for (const p of plans) clear.delete(idx(p.x, p.y));

      // Expand special-gem triggers (a cleared striped/bomb gem blasts
      // its row/column/3×3 area; blasts chain through other specials).
      const protectedSet = new Set(plans.map((p) => idx(p.x, p.y)));
      const triggers = [];
      const queue = Array.from(clear);
      const seen = new Set(clear);
      while (queue.length) {
        const k = queue.shift();
        const parts = k.split(',');
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        const cell = grid[y][x];
        if (!cell || !cell.sp || protectedSet.has(k)) continue;
        const blast = [];
        if (cell.sp === 'row') {
          for (let bx = 0; bx < COLS; bx++) blast.push(idx(bx, y));
        } else if (cell.sp === 'col') {
          for (let by = 0; by < ROWS; by++) blast.push(idx(x, by));
        } else {
          for (let by = y - 1; by <= y + 1; by++) {
            for (let bx = x - 1; bx <= x + 1; bx++) {
              if (bx >= 0 && by >= 0 && bx < COLS && by < ROWS)
                blast.push(idx(bx, by));
            }
          }
        }
        let added = 0;
        for (const k2 of blast) {
          if (protectedSet.has(k2) || seen.has(k2)) continue;
          seen.add(k2);
          clear.add(k2);
          queue.push(k2);
          added++;
        }
        if (added > 0) triggers.push({ x, y, added });
      }

      return { clear, plans, triggers };
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | win | gameover
        phase: 'idle', // idle | swapping | swapback | clearing | falling | shuffle
        frame: 0,
        phaseT: 0,
        level: 1,
        score: 0,
        moves: MOVES_PER_LEVEL,
        target: targetFor(1),
        grid: [],
        sel: null, // gem picked with the mouse
        hold: null, // gem picked with the keyboard
        cursor: { x: 0, y: 0 },
        swapA: null,
        swapB: null,
        swapAxis: 'x',
        lastSwap: null,
        clearSet: new Set(),
        plans: [],
        fallMap: new Map(),
        fallDuration: 0,
        floaters: [],
        comboFx: null,
        combo: 0,
        pressed: { start: false },
      };
      fillBoard(g.grid);
      return g;
    }

    function startLevel(g, level) {
      g.level = level;
      g.target = targetFor(level);
      g.score = 0;
      g.moves = MOVES_PER_LEVEL;
      g.combo = 0;
      g.sel = null;
      g.hold = null;
      g.cursor = { x: 0, y: 0 };
      g.swapA = null;
      g.swapB = null;
      g.lastSwap = null;
      g.clearSet = new Set();
      g.plans = [];
      g.fallMap = new Map();
      g.floaters = [];
      g.comboFx = null;
      fillBoard(g.grid);
      g.state = 'playing';
      g.phase = 'idle';
      g.phaseT = 0;
    }

    function attemptSwap(g, a, b) {
      if (g.state !== 'playing' || g.phase !== 'idle') return;
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) return;
      g.sel = null;
      g.hold = null;
      g.swapA = { x: a.x, y: a.y };
      g.swapB = { x: b.x, y: b.y };
      g.swapAxis = a.y === b.y ? 'x' : 'y';
      g.phase = 'swapping';
      g.phaseT = 0;
    }

    function startClear(g, runs) {
      const res = analyzeRuns(g.grid, runs, g.lastSwap);
      let pts = 0;
      for (const r of runs) {
        const base = r.len >= 5 ? 200 : r.len === 4 ? 120 : 60;
        const p = base * g.combo;
        pts += p;
        const mid = Math.floor(r.len / 2);
        const mx = r.dir === 'h' ? r.x0 + mid : r.x0;
        const my = r.dir === 'h' ? r.y0 : r.y0 + mid;
        g.floaters.push({
          x: BOARD_X + (mx + 0.5) * CELL,
          y: BOARD_Y + (my + 0.5) * CELL,
          text: '+' + p,
          age: 0,
        });
      }
      for (const tr of res.triggers) {
        const p = 20 * g.combo * tr.added;
        pts += p;
        g.floaters.push({
          x: BOARD_X + (tr.x + 0.5) * CELL,
          y: BOARD_Y + (tr.y + 0.5) * CELL,
          text: '+' + p,
          age: 0,
        });
      }
      g.score += pts;
      if (g.combo >= 2) g.comboFx = { combo: g.combo, age: 0 };
      g.clearSet = res.clear;
      g.plans = res.plans;
      g.phase = 'clearing';
      g.phaseT = 0;
    }

    function finishSwap(g) {
      const a = g.swapA;
      const b = g.swapB;
      swapCells(g.grid, a.x, a.y, b.x, b.y);
      const runs = findRuns(g.grid);
      if (runs.length) {
        g.moves--;
        g.combo = 1;
        g.lastSwap = [
          { x: a.x, y: a.y },
          { x: b.x, y: b.y },
        ];
        g.swapA = null;
        g.swapB = null;
        startClear(g, runs);
      } else {
        // Invalid swap: put the gems back with a short shake. No move
        // is spent.
        swapCells(g.grid, a.x, a.y, b.x, b.y);
        g.phase = 'swapback';
        g.phaseT = 0;
      }
    }

    function finishClear(g) {
      for (const k of g.clearSet) {
        const parts = k.split(',');
        g.grid[Number(parts[1])][Number(parts[0])] = null;
      }
      for (const p of g.plans) {
        const c = g.grid[p.y][p.x];
        if (c) c.sp = p.sp;
      }
      g.clearSet = new Set();
      g.plans = [];
      startFall(g);
    }

    function startFall(g) {
      g.fallMap = new Map();
      let maxFrames = 0;
      for (let x = 0; x < COLS; x++) {
        const stack = [];
        for (let y = ROWS - 1; y >= 0; y--) {
          if (g.grid[y][x]) stack.push({ cell: g.grid[y][x], fromY: y });
        }
        let write = ROWS - 1;
        for (const s of stack) {
          g.grid[write][x] = s.cell;
          if (s.fromY !== write) {
            g.fallMap.set(idx(x, write), s.fromY);
            maxFrames = Math.max(
              maxFrames,
              (write - s.fromY) * FALL_FRAMES_PER_CELL,
            );
          }
          write--;
        }
        let sy = -1;
        while (write >= 0) {
          g.grid[write][x] = newGem();
          g.fallMap.set(idx(x, write), sy);
          maxFrames = Math.max(maxFrames, (write - sy) * FALL_FRAMES_PER_CELL);
          sy--;
          write--;
        }
      }
      g.fallDuration = Math.max(1, maxFrames);
      g.phase = 'falling';
      g.phaseT = 0;
    }

    function finishFall(g) {
      g.fallMap = new Map();
      const runs = findRuns(g.grid);
      if (runs.length) {
        // Cascade: the combo multiplier grows with every wave.
        g.combo++;
        startClear(g, runs);
        return;
      }
      g.combo = 0;
      g.lastSwap = null;
      if (g.score >= g.target) {
        g.state = 'win';
        g.phase = 'idle';
      } else if (g.moves <= 0) {
        g.state = 'gameover';
        g.phase = 'idle';
      } else if (!hasMove(g.grid)) {
        // Idle safety: no legal move left → auto-reshuffle with a flash.
        fillBoard(g.grid);
        g.phase = 'shuffle';
        g.phaseT = 0;
      } else {
        g.phase = 'idle';
        g.phaseT = 0;
      }
    }

    function update(g) {
      g.frame++;
      for (const f of g.floaters) f.age++;
      g.floaters = g.floaters.filter((f) => f.age < 50);
      if (g.comboFx) {
        g.comboFx.age++;
        if (g.comboFx.age > 55) g.comboFx = null;
      }

      if (g.state !== 'playing') {
        if (g.pressed.start) {
          g.pressed.start = false;
          if (g.state === 'menu') startLevel(g, 1);
          else if (g.state === 'win') startLevel(g, g.level + 1);
          else startLevel(g, g.level); // retry the same level
        }
        return;
      }
      g.pressed.start = false;
      g.phaseT++;

      switch (g.phase) {
        case 'swapping':
          if (g.phaseT >= SWAP_FRAMES) finishSwap(g);
          break;
        case 'swapback':
          if (g.phaseT >= SWAPBACK_FRAMES) {
            g.swapA = null;
            g.swapB = null;
            g.phase = 'idle';
            g.phaseT = 0;
          }
          break;
        case 'clearing':
          if (g.phaseT >= POP_FRAMES) finishClear(g);
          break;
        case 'falling':
          if (g.phaseT >= g.fallDuration) finishFall(g);
          break;
        case 'shuffle':
          if (g.phaseT >= SHUFFLE_FRAMES) {
            g.phase = 'idle';
            g.phaseT = 0;
          }
          break;
        default:
          break;
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function roundRectPath(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function gemPath(ctx, shape, cx, cy, r) {
      ctx.beginPath();
      if (shape === 0) {
        // circle
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      } else if (shape === 1) {
        // diamond
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.9, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.9, cy);
        ctx.closePath();
      } else if (shape === 2) {
        // square
        const s = r * 0.82;
        ctx.rect(cx - s, cy - s, s * 2, s * 2);
      } else if (shape === 3) {
        // triangle
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.95, cy + r * 0.75);
        ctx.lineTo(cx - r * 0.95, cy + r * 0.75);
        ctx.closePath();
      } else if (shape === 4) {
        // hexagon
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * Math.PI) / 3;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        // five-pointed star
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 === 0 ? r : r * 0.45;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = cx + Math.cos(a) * rr;
          const py = cy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
    }

    function drawGem(ctx, cx, cy, cell, frame, scale, alpha) {
      const r = CELL * 0.38 * scale;
      if (r <= 0.5) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      // soft shadow under the gem
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      gemPath(ctx, cell.t, cx, cy, r);
      const grad = ctx.createRadialGradient(
        cx - r * 0.4,
        cy - r * 0.4,
        r * 0.1,
        cx,
        cy,
        r * 1.05,
      );
      grad.addColorStop(0, GEM_LIGHT[cell.t]);
      grad.addColorStop(1, GEM_COLORS[cell.t]);
      ctx.fillStyle = grad;
      ctx.fill();
      // gloss highlight
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.35, cy - r * 0.45, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2);
      ctx.fill();
      // special overlays
      if (cell.sp === 'row' || cell.sp === 'col') {
        ctx.save();
        gemPath(ctx, cell.t, cx, cy, r);
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        for (let i = -1; i <= 1; i++) {
          if (cell.sp === 'row')
            ctx.fillRect(cx - r, cy + i * r * 0.5 - 2, r * 2, 4);
          else ctx.fillRect(cx + i * r * 0.5 - 2, cy - r, 4, r * 2);
        }
        ctx.restore();
      } else if (cell.sp === 'bomb') {
        const pulse = 0.5 + 0.5 * Math.sin(frame * 0.15);
        const cr = r * (0.45 + 0.15 * pulse);
        const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        bg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBoardPlate(ctx) {
      roundRectPath(
        ctx,
        BOARD_X - 10,
        BOARD_Y - 10,
        BOARD_W + 20,
        BOARD_H + 20,
        12,
      );
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          roundRectPath(
            ctx,
            BOARD_X + x * CELL + 2,
            BOARD_Y + y * CELL + 2,
            CELL - 4,
            CELL - 4,
            8,
          );
          ctx.fillStyle =
            (x + y) % 2 === 0
              ? 'rgba(255, 255, 255, 0.055)'
              : 'rgba(255, 255, 255, 0.028)';
          ctx.fill();
        }
      }
    }

    function drawGems(ctx, g) {
      const swapping = g.phase === 'swapping' && g.swapA && g.swapB;
      const skipA = swapping ? idx(g.swapA.x, g.swapA.y) : null;
      const skipB = swapping ? idx(g.swapB.x, g.swapB.y) : null;
      const shakeA =
        g.phase === 'swapback' && g.swapA ? idx(g.swapA.x, g.swapA.y) : null;
      const shakeB =
        g.phase === 'swapback' && g.swapB ? idx(g.swapB.x, g.swapB.y) : null;

      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const cell = g.grid[y][x];
          if (!cell) continue;
          const k = idx(x, y);
          if (k === skipA || k === skipB) continue;
          let cx = BOARD_X + (x + 0.5) * CELL;
          let cy = BOARD_Y + (y + 0.5) * CELL;
          let scale = 1;
          let alpha = 1;

          if ((k === shakeA || k === shakeB) && g.swapA && g.swapB) {
            const tt = g.phaseT / SWAPBACK_FRAMES;
            const off = Math.sin(g.phaseT * 1.4) * 5 * (1 - tt);
            if (g.swapAxis === 'x') cx += off;
            else cy += off;
          }
          if (g.phase === 'falling' && g.fallMap.has(k)) {
            const startY = g.fallMap.get(k);
            const dist = y - startY;
            const prog = Math.min(1, g.phaseT / (FALL_FRAMES_PER_CELL * dist));
            cy = BOARD_Y + (startY + dist * prog + 0.5) * CELL;
          }
          if (g.phase === 'clearing' && g.clearSet.has(k)) {
            const t = Math.min(1, g.phaseT / POP_FRAMES);
            scale =
              t < 0.35 ? 1 + 0.9 * t : Math.max(0, 1.315 * (1 - (t - 0.35) / 0.65));
            alpha = 1 - t;
          }
          drawGem(ctx, cx, cy, cell, g.frame, scale, alpha);
        }
      }

      // The two gems sliding over each other during a swap.
      if (swapping) {
        const t = Math.min(1, g.phaseT / SWAP_FRAMES);
        const e = t * t * (3 - 2 * t);
        const a = g.swapA;
        const b = g.swapB;
        const ax = BOARD_X + (a.x + 0.5) * CELL;
        const ay = BOARD_Y + (a.y + 0.5) * CELL;
        const bx = BOARD_X + (b.x + 0.5) * CELL;
        const by = BOARD_Y + (b.y + 0.5) * CELL;
        const ca = g.grid[a.y][a.x];
        const cb = g.grid[b.y][b.x];
        if (ca) drawGem(ctx, ax + (bx - ax) * e, ay + (by - ay) * e, ca, g.frame, 1, 1);
        if (cb) drawGem(ctx, bx + (ax - bx) * e, by + (ay - by) * e, cb, g.frame, 1, 1);
      }
    }

    function drawSelection(ctx, g) {
      if (g.state !== 'playing') return;
      // Keyboard cursor.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2;
      roundRectPath(
        ctx,
        BOARD_X + g.cursor.x * CELL + 3,
        BOARD_Y + g.cursor.y * CELL + 3,
        CELL - 6,
        CELL - 6,
        8,
      );
      ctx.stroke();
      // Picked-up gems: amber rim with a pulse.
      const picks = [];
      if (g.sel) picks.push(g.sel);
      if (g.hold) picks.push(g.hold);
      for (const p of picks) {
        ctx.save();
        ctx.strokeStyle = '#ffb845';
        ctx.lineWidth = 2.5 + Math.sin(g.frame * 0.15) * 1.2;
        ctx.shadowColor = 'rgba(255, 184, 69, 0.8)';
        ctx.shadowBlur = 8;
        roundRectPath(
          ctx,
          BOARD_X + p.x * CELL + 2,
          BOARD_Y + p.y * CELL + 2,
          CELL - 4,
          CELL - 4,
          9,
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      // Level (left) and score (right).
      ctx.font = 'bold 17px ' + FONT;
      ctx.fillStyle = '#7ec8ff';
      ctx.textAlign = 'left';
      ctx.fillText(tk('level') + ' ' + g.level, 16, 26);
      ctx.fillStyle = '#ffd23e';
      ctx.textAlign = 'right';
      ctx.fillText(tk('score') + ' ' + g.score, W - 16, 26);

      // Target progress bar.
      ctx.font = '11px ' + FONT;
      ctx.fillStyle = 'rgba(230, 238, 250, 0.75)';
      ctx.textAlign = 'left';
      ctx.fillText(
        tk('target') + '  ' + g.score + ' / ' + g.target,
        16,
        50,
      );
      const frac = Math.max(0, Math.min(1, g.score / Math.max(1, g.target)));
      roundRectPath(ctx, 16, 58, W - 32, 10, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.fill();
      if (frac > 0) {
        roundRectPath(ctx, 16, 58, Math.max(10, (W - 32) * frac), 10, 5);
        const grad = ctx.createLinearGradient(16, 0, W - 16, 0);
        grad.addColorStop(0, '#3ddc68');
        grad.addColorStop(1, '#ffd23e');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // Moves left.
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = g.moves <= 5 ? '#ff5560' : '#9fe8ff';
      ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, 92);
    }

    function drawFloaters(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 16px ' + FONT;
      for (const f of g.floaters) {
        const a = Math.max(0, 1 - f.age / 50);
        ctx.globalAlpha = a;
        const y = f.y - f.age * 0.8;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.strokeText(f.text, f.x, y);
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(f.text, f.x, y);
      }
      ctx.globalAlpha = 1;
    }

    function drawComboFx(ctx, g) {
      if (!g.comboFx) return;
      const a =
        g.comboFx.age < 35 ? 1 : Math.max(0, 1 - (g.comboFx.age - 35) / 20);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(W / 2, BOARD_Y + BOARD_H / 2);
      const s = 1 + Math.min(0.25, g.comboFx.age * 0.02);
      ctx.scale(s, s);
      ctx.font = 'bold 26px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = tk('combo') + ' ×' + g.comboFx.combo;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = '#ff9838';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }

    function drawShuffleFlash(ctx, g) {
      const t = Math.min(1, g.phaseT / SHUFFLE_FRAMES);
      const a = Math.sin(t * Math.PI) * 0.45;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + a.toFixed(3) + ')';
      roundRectPath(
        ctx,
        BOARD_X - 10,
        BOARD_Y - 10,
        BOARD_W + 20,
        BOARD_H + 20,
        12,
      );
      ctx.fill();
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const cx = W / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 34px ' + FONT;
        ctx.fillText(tk('title'), cx, 300);
        ctx.fillStyle = 'rgba(230, 238, 250, 0.8)';
        ctx.font = '13px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), cx, 345);
      } else if (g.state === 'win') {
        ctx.fillStyle = '#3ddc68';
        ctx.font = 'bold 30px ' + FONT;
        ctx.fillText(tk('youWin'), cx, 300);
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 18px ' + FONT;
        ctx.fillText(tk('score') + ' ' + g.score, cx, 342);
      } else {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 30px ' + FONT;
        ctx.fillText(tk('gameOver'), cx, 300);
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 18px ' + FONT;
        ctx.fillText(tk('score') + ' ' + g.score + ' / ' + g.target, cx, 342);
      }
      // Blinking prompt.
      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.fillStyle = 'rgba(230, 238, 250, 0.9)';
        ctx.font = '13px ' + FONT;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          cx,
          400,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#161c2b';
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);
      drawBoardPlate(ctx);
      drawGems(ctx, g);
      drawSelection(ctx, g);
      drawFloaters(ctx, g);
      drawComboFx(ctx, g);
      if (g.phase === 'shuffle') drawShuffleFlash(ctx, g);
      if (g.state !== 'playing') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with colorful gems and one pair of
    // glowing matched gems.
    // ------------------------------------------------------------------
    function Match3Icon(props) {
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
          stroke: 'rgba(255, 184, 69, 0.45)',
          strokeWidth: 2,
        }),
        // Scattered gems.
        h('circle', { cx: 15, cy: 15, r: 6, fill: '#ff4d5a' }),
        h('circle', {
          cx: 13.5,
          cy: 13.5,
          r: 1.5,
          fill: 'rgba(255, 255, 255, 0.8)',
        }),
        h('rect', { x: 29, y: 9, width: 12, height: 12, rx: 2, fill: '#ffd23e' }),
        h('polygon', { points: '49,9 55,15 49,21 43,15', fill: '#38c8ff' }),
        h('polygon', { points: '15,27 21,39 9,39', fill: '#3ddc68' }),
        h('polygon', {
          points: '48,27 53.2,30 53.2,36 48,39 42.8,36 42.8,30',
          fill: '#b06cff',
        }),
        // A glowing matched pair.
        h('circle', { cx: 22, cy: 50, r: 9, fill: 'rgba(255, 152, 56, 0.3)' }),
        h('circle', { cx: 42, cy: 50, r: 9, fill: 'rgba(255, 152, 56, 0.3)' }),
        h('circle', { cx: 22, cy: 50, r: 6, fill: '#ff9838' }),
        h('circle', { cx: 42, cy: 50, r: 6, fill: '#ff9838' }),
        h('circle', {
          cx: 20.5,
          cy: 48.5,
          r: 1.5,
          fill: 'rgba(255, 255, 255, 0.8)',
        }),
        h('circle', {
          cx: 40.5,
          cy: 48.5,
          r: 1.5,
          fill: 'rgba(255, 255, 255, 0.8)',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function Match3Game(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + the
      // one-finger-at-a-time press guard (input model unchanged).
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

        // Pointer input: drag a gem toward a neighbor to swap, or click
        // one gem then an adjacent one. All events are preventDefault'ed
        // and the canvas opts out of touch scrolling.
        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        }
        function cellAt(lx, ly) {
          const x = Math.floor((lx - BOARD_X) / CELL);
          const y = Math.floor((ly - BOARD_Y) / CELL);
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
          return { x, y };
        }

        let pDown = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          if (g.phase !== 'idle') return;
          // One pointer acts at a time: while a press is pending
          // (drag or tap), additional fingers are ignored so they
          // cannot hijack or cancel it (multi-touch safe).
          if (pDown) return;
          const l = toLogical(e);
          const c = cellAt(l.x, l.y);
          if (!c) return;
          pDown = { cell: c, lx: l.x, ly: l.y, dragged: false, pid: e.pointerId };
        };
        const onPointerMove = (e) => {
          if (!pDown || pDown.dragged || e.pointerId !== pDown.pid) return;
          e.preventDefault();
          const l = toLogical(e);
          const dx = l.x - pDown.lx;
          const dy = l.y - pDown.ly;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < CELL * 0.35) return;
          pDown.dragged = true;
          let tx = pDown.cell.x;
          let ty = pDown.cell.y;
          if (Math.abs(dx) > Math.abs(dy)) tx += dx > 0 ? 1 : -1;
          else ty += dy > 0 ? 1 : -1;
          if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return;
          attemptSwap(g, pDown.cell, { x: tx, y: ty });
        };
        const onPointerUp = (e) => {
          if (!pDown || e.pointerId !== pDown.pid) return;
          e.preventDefault();
          if (!pDown.dragged && g.state === 'playing' && g.phase === 'idle') {
            const c = pDown.cell;
            if (g.sel) {
              if (g.sel.x === c.x && g.sel.y === c.y) g.sel = null;
              else if (
                Math.abs(g.sel.x - c.x) + Math.abs(g.sel.y - c.y) === 1
              )
                attemptSwap(g, g.sel, c);
              else g.sel = c;
            } else {
              g.sel = c;
            }
          }
          pDown = null;
        };
        const onPointerCancel = (e) => {
          if (pDown && e && e.pointerId !== undefined && e.pointerId !== pDown.pid) {
            return;
          }
          pDown = null;
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);

        // Keyboard input: arrows / WASD move the cursor, Space picks a
        // gem up and drops it (swapping with the cursor direction on the
        // next arrow press, or with an adjacent gem on Space), Enter or
        // Space starts and restarts on the menu screens.
        const CURSOR_CODES = {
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
          ...Object.keys(CURSOR_CODES),
          'Enter',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          const dir = CURSOR_CODES[e.code];
          if (dir) {
            if (g.hold && g.phase === 'idle') {
              const tx = g.hold.x + dir.x;
              const ty = g.hold.y + dir.y;
              if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS)
                attemptSwap(g, g.hold, { x: tx, y: ty });
              g.hold = null;
              return;
            }
            g.cursor.x = Math.max(0, Math.min(COLS - 1, g.cursor.x + dir.x));
            g.cursor.y = Math.max(0, Math.min(ROWS - 1, g.cursor.y + dir.y));
            return;
          }
          if (e.code === 'Space') {
            if (g.hold) {
              const d =
                Math.abs(g.hold.x - g.cursor.x) +
                Math.abs(g.hold.y - g.cursor.y);
              if (d === 1 && g.phase === 'idle')
                attemptSwap(g, g.hold, g.cursor);
              g.hold = null;
            } else {
              g.hold = { x: g.cursor.x, y: g.cursor.y };
            }
          }
        };
        window.addEventListener('keydown', onKeyDown);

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
          vw = 680;
          vh = 780;
          applySize();
        }
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerCancel);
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
            Match3Icon,
            { size: 22 },
          ),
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
              background: '#161c2b',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'pointer',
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
          'match-3: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 61,
              locale: NS,
              label: () => t('panel.label'),
            },
            Match3Icon,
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
            Match3Game,
          ),
        );
      },
    };
  },
});