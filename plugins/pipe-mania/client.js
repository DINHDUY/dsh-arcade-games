// Pipe Mania — a client panel plugin: a relaxed canvas pipe puzzle
// presented as a native Harness Web UI panel. Everything (puzzle
// generation, water flow, rendering, input) runs in the browser; the
// host side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 60) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/pipe-mania',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'pipe-mania.panel';
    const PANEL_ID = 'pipe-mania';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Pipe Mania',
        title: 'Pipe Mania',
        controls:
          'Click / Space: rotate · Right-click / Z: counter-clockwise · Arrows: move cursor · R: restart · N: next level',
        controlsTouch: 'Rotate: tap · Counter-clockwise: hold · Cursor: arrows · Overlays: tap to continue',
        level: 'LEVEL',
        moves: 'MOVES',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '管道工',
        title: '管道工',
        controls:
          '点击 / 空格：旋转 · 右键 / Z：逆时针 · 方向键：移动光标 · R：重启 · N：下一关',
        controlsTouch: '旋转：点击 · 逆时针：按住 · 光标：方向键 · 覆盖层：点击继续',
        level: '关卡',
        moves: '步数',
        youWin: '通水成功！',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击继续',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: tap-to-rotate and tap-to-advance overlays
    // already follow pointer events (touchAction none
    // pre-existing). The wave adds (a) hold-to-rotate-
    // counter-clockwise (touch replacement for right-click / Z),
    // using deferred taps so quick-release still rotates
    // clockwise, and (b) touch wording variants. Mouse input and
    // keyboard are never gated. Auto-detected via ontouchstart /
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

    // ------------------------------------------------------------------
    // Canvas geometry. A 640x680 logical canvas with a 40px HUD strip on
    // top; the grid is centered below it and letterboxed to fit.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 680;
    const HUD_H = 40;

    // Relaxation rules: no timers at all. A lose condition only fires
    // when the player burns through the move cap; winning happens
    // whenever the routed water reaches the faucet.
    const MOVE_CAP = 400;
    const WATER_TICK = 6; // frames per water-front cell (~10 cells/s)
    const ANIM_FRAMES = 7; // rotation animation length (~120ms at 60Hz)

    // Direction bit layout: 0=N, 1=E, 2=S, 3=W.
    const DX = [0, 1, 0, -1];
    const DY = [-1, 0, 1, 0];
    const OPP = [2, 3, 0, 1];

    // Base masks before rotation. Straight/elbow/tee/cross.
    const SHAPE_BASE = {
      straight: 0b0101, // N + S
      elbow: 0b0011, // N + E
      tee: 0b0111, // N + E + S
      cross: 0b1111,
    };

    function gridSizeFor(level) {
      if (level <= 1) return 5;
      if (level === 2) return 6;
      if (level === 3) return 7;
      return 8; // levels 4+ stay at 8x8
    }

    function cellSizeFor(n) {
      if (n === 5) return 96;
      if (n === 6) return 80;
      if (n === 7) return 70;
      return 62;
    }

    // ------------------------------------------------------------------
    // Mask helpers.
    // ------------------------------------------------------------------
    function rotateMask(m, r) {
      r &= 3;
      let out = 0;
      for (let i = 0; i < 4; i++) {
        if (m & (1 << i)) out |= 1 << ((i + r) & 3);
      }
      return out;
    }

    function popcount(m) {
      let c = 0;
      while (m) {
        m &= m - 1;
        c++;
      }
      return c;
    }

    function lowbit(m) {
      for (let i = 0; i < 4; i++) {
        if (m & (1 << i)) return i;
      }
      return 0;
    }

    // The openings of a tile given its current rotation.
    function openingsOf(t) {
      if (!t || t.type === 'empty') return 0;
      if (t.type === 'source' || t.type === 'target') return 1 << t.rot;
      return rotateMask(SHAPE_BASE[t.type], t.rot);
    }

    // Find which pipe shape (if any) matches a mask exactly.
    function shapeForMask(m) {
      const bits = popcount(m);
      if (bits === 4) return { type: 'cross', solRot: 0 };
      if (bits === 3) {
        for (let r = 0; r < 4; r++) {
          if (rotateMask(SHAPE_BASE.tee, r) === m) {
            return { type: 'tee', solRot: r };
          }
        }
        return null;
      }
      if (bits === 2) {
        if (m === 0b0101 || m === 0b1010) {
          return { type: 'straight', solRot: m === 0b0101 ? 0 : 1 };
        }
        for (let r = 0; r < 4; r++) {
          if (rotateMask(SHAPE_BASE.elbow, r) === m) {
            return { type: 'elbow', solRot: r };
          }
        }
        return null;
      }
      return null;
    }

    function dirBetween(a, b, n) {
      const ax = a % n;
      const ay = (a / n) | 0;
      const bx = b % n;
      const by = (b / n) | 0;
      if (bx === ax + 1) return 1;
      if (bx === ax - 1) return 3;
      if (by === ay + 1) return 2;
      return 0;
    }

    function shuffleDirs() {
      const a = [0, 1, 2, 3];
      for (let i = 3; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    }

    function isBorder(n, i) {
      const x = i % n;
      const y = (i / n) | 0;
      return x === 0 || y === 0 || x === n - 1 || y === n - 1;
    }

    // Grid neighbors of `cell` that are inside the board and unvisited.
    function freeNeighbors(n, cell, visited) {
      const cx = cell % n;
      const cy = (cell / n) | 0;
      const out = [];
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const ni = ny * n + nx;
        if (visited[ni]) continue;
        out.push({ d, ni });
      }
      return out;
    }

    // ------------------------------------------------------------------
    // Puzzle generation. A walk (spanning tree first, self-avoiding path
    // as fallback) covers 55-75% of the grid; every walk cell becomes a
    // pipe tile carved from its edges. The pump and faucet sit on free
    // cells at the two ends of the walk, preferring border positions.
    // ------------------------------------------------------------------

    // Scatter the initial rotations: at least 60% of the rotatable tiles
    // start misaligned, so the player always has real work to do.
    function shuffleRotations(tiles) {
      const rotatables = tiles.filter(
        (t) => !t.fixed && t.type !== 'empty' && t.type !== 'cross',
      );
      if (!rotatables.length) return;
      for (const r of rotatables) r.rot = (Math.random() * 4) | 0;
      // Deterministically force the ratio: flipping a correct tile by
      // one quarter-turn always lands on a wrong rotation.
      let correct = 0;
      for (const r of rotatables) {
        if (rotateMask(SHAPE_BASE[r.type], r.rot) === r.mask) correct++;
      }
      let guard = 0;
      while (correct * 5 > rotatables.length * 2) {
        if (++guard > rotatables.length * 8 + 32) break;
        const r = rotatables[(Math.random() * rotatables.length) | 0];
        if (rotateMask(SHAPE_BASE[r.type], r.rot) !== r.mask) continue;
        r.rot = (r.rot + 1) & 3;
        correct--;
      }
    }

    // Turn a walk (list of cells in traversal order, plus the edge
    // bitmask and visited set) into a full tile board.
    function assemble(n, order, edges, visited) {
      const total = n * n;
      const root = order[0];
      const leaf = order[order.length - 1];

      // Pump: a free cell next to the walk start, preferring the border.
      // The start tile gets a stub edge toward it so the pump can feed
      // the walk; the start cell itself only works as a fallback when it
      // has a single edge.
      let sourceIndex = -1;
      let sourceRot = 0;
      const srcCands = freeNeighbors(n, root, visited);
      const srcGood = srcCands.filter((c) => isBorder(n, c.ni));
      const srcPool = srcGood.length ? srcGood : srcCands;
      if (srcPool.length) {
        const pick = srcPool[(Math.random() * srcPool.length) | 0];
        sourceIndex = pick.ni;
        sourceRot = OPP[pick.d];
        edges[root] |= 1 << pick.d;
      } else {
        const m = edges[root];
        if (!m || (m & (m - 1)) !== 0) return null;
        sourceIndex = root;
        sourceRot = lowbit(m);
      }

      // Faucet: the same idea at the other end of the walk.
      let targetIndex = -1;
      let targetRot = 0;
      const tgtCands = freeNeighbors(n, leaf, visited);
      const tgtGood = tgtCands.filter((c) => isBorder(n, c.ni));
      const tgtPool = tgtGood.length ? tgtGood : tgtCands;
      if (tgtPool.length) {
        const pick = tgtPool[(Math.random() * tgtPool.length) | 0];
        targetIndex = pick.ni;
        targetRot = OPP[pick.d];
        edges[leaf] |= 1 << pick.d;
      } else {
        const m = edges[leaf];
        if (!m || (m & (m - 1)) !== 0) return null;
        targetIndex = leaf;
        targetRot = lowbit(m);
      }
      if (targetIndex === sourceIndex) return null;

      // Carve the walk into pipe tiles.
      const tiles = new Array(total);
      for (let i = 0; i < total; i++) {
        tiles[i] = {
          type: 'empty',
          rot: 0,
          fixed: true,
          mask: 0,
          animFrom: null,
          animDir: 0,
        };
      }
      for (const i of order) {
        if (i === sourceIndex || i === targetIndex) continue;
        let m = edges[i];
        if (popcount(m) === 1) {
          // Dead end: give it a decoy opening so every walk cell is a
          // real pipe shape (straight / elbow / tee / cross).
          const d = lowbit(m);
          let d2 = (Math.random() * 4) | 0;
          while (d2 === d) d2 = (Math.random() * 4) | 0;
          m |= 1 << d2;
        }
        const shape = shapeForMask(m);
        if (!shape) return null;
        tiles[i] = {
          type: shape.type,
          rot: shape.solRot,
          fixed: false,
          mask: m,
          animFrom: null,
          animDir: 0,
        };
      }
      tiles[sourceIndex] = {
        type: 'source',
        rot: sourceRot,
        fixed: true,
        mask: 1 << sourceRot,
        animFrom: null,
        animDir: 0,
      };
      tiles[targetIndex] = {
        type: 'target',
        rot: targetRot,
        fixed: true,
        mask: 1 << targetRot,
        animFrom: null,
        animDir: 0,
      };
      shuffleRotations(tiles);
      return { tiles, sourceIndex, targetIndex };
    }

    // Randomized DFS spanning tree stopped at `target` cells.
    function treePuzzle(n, target) {
      const total = n * n;
      const visited = new Uint8Array(total);
      const parent = new Int32Array(total).fill(-1);
      const order = [];
      // Start on a border cell so the pump/faucet can hug an edge.
      const border = [];
      for (let i = 0; i < n; i++) {
        border.push(i);
        border.push((n - 1) * n + i);
        if (i > 0 && i < n - 1) {
          border.push(i * n);
          border.push(i * n + n - 1);
        }
      }
      const start = border[(Math.random() * border.length) | 0];
      visited[start] = 1;
      order.push(start);
      const stack = [start];
      while (stack.length && order.length < target) {
        const cur = stack[stack.length - 1];
        const cx = cur % n;
        const cy = (cur / n) | 0;
        let pushed = false;
        for (const d of shuffleDirs()) {
          const nx = cx + DX[d];
          const ny = cy + DY[d];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const ni = ny * n + nx;
          if (visited[ni]) continue;
          visited[ni] = 1;
          parent[ni] = cur;
          order.push(ni);
          stack.push(ni);
          pushed = true;
          break;
        }
        if (!pushed) stack.pop();
      }
      if (order.length < 2) return null;
      const edges = new Array(total).fill(0);
      for (let i = 1; i < order.length; i++) {
        const c = order[i];
        const p = parent[c];
        const d = dirBetween(p, c, n);
        edges[p] |= 1 << d;
        edges[c] |= 1 << OPP[d];
      }
      return assemble(n, order, edges, visited);
    }

    // Self-avoiding walk (DFS stack is the path itself) — a guaranteed
    // fallback when tree attempts keep failing.
    function pathPuzzle(n, target) {
      const total = n * n;
      const visited = new Uint8Array(total);
      const start = (Math.random() * total) | 0;
      visited[start] = 1;
      const stack = [start];
      while (stack.length && stack.length < target) {
        const cur = stack[stack.length - 1];
        const cx = cur % n;
        const cy = (cur / n) | 0;
        let pushed = false;
        for (const d of shuffleDirs()) {
          const nx = cx + DX[d];
          const ny = cy + DY[d];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const ni = ny * n + nx;
          if (visited[ni]) continue;
          visited[ni] = 1;
          stack.push(ni);
          pushed = true;
          break;
        }
        if (!pushed) stack.pop();
      }
      if (stack.length < 2) return null;
      const edges = new Array(total).fill(0);
      for (let i = 1; i < stack.length; i++) {
        const d = dirBetween(stack[i - 1], stack[i], n);
        edges[stack[i - 1]] |= 1 << d;
        edges[stack[i]] |= 1 << OPP[d];
      }
      return assemble(n, stack, edges, visited);
    }

    // Boustrophedon last resort: covers every cell, always assembles.
    function serpentinePuzzle(n) {
      const total = n * n;
      const order = [];
      for (let y = 0; y < n; y++) {
        for (let i = 0; i < n; i++) {
          const x = y % 2 === 0 ? i : n - 1 - i;
          order.push(y * n + x);
        }
      }
      const edges = new Array(total).fill(0);
      const visited = new Uint8Array(total).fill(1);
      for (let i = 1; i < order.length; i++) {
        const d = dirBetween(order[i - 1], order[i], n);
        edges[order[i - 1]] |= 1 << d;
        edges[order[i]] |= 1 << OPP[d];
      }
      return assemble(n, order, edges, visited);
    }

    function generatePuzzle(n) {
      const total = n * n;
      const target = Math.max(4, Math.round(total * (0.55 + Math.random() * 0.2)));
      for (let attempt = 0; attempt < 80; attempt++) {
        const p = treePuzzle(n, target);
        if (p) return p;
      }
      for (let attempt = 0; attempt < 20; attempt++) {
        const p = pathPuzzle(n, target);
        if (p) return p;
      }
      return serpentinePuzzle(n);
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | won | gameover
        frame: 0,
        level: 1,
        moves: 0,
        n: 0,
        cell: 0,
        gx: 0,
        gy: 0,
        tiles: [],
        sourceIndex: 0,
        targetIndex: 0,
        water: [], // BFS distance from the source, -1 = dry
        maxDist: 0,
        front: 0, // current animated water-front distance
        waterTick: 0,
        cursor: { x: 0, y: 0 },
        hover: null,
      };
      buildPuzzle(g);
      return g;
    }

    function buildPuzzle(g) {
      const n = gridSizeFor(g.level);
      g.n = n;
      g.cell = cellSizeFor(n);
      const puzzle = generatePuzzle(n);
      g.tiles = puzzle.tiles;
      g.sourceIndex = puzzle.sourceIndex;
      g.targetIndex = puzzle.targetIndex;
      g.gx = Math.round((W - n * g.cell) / 2);
      g.gy = HUD_H + Math.round((H - HUD_H - n * g.cell) / 2);
      g.cursor = { x: n >> 1, y: n >> 1 };
      g.moves = 0;
      g.front = 0;
      g.waterTick = 0;
      computeWater(g);
    }

    function startGame(g) {
      g.state = 'playing';
    }

    // Reshuffle the current puzzle's rotations (used by game over).
    function restartLevel(g) {
      shuffleRotations(g.tiles);
      for (const t of g.tiles) t.animFrom = null;
      g.moves = 0;
      g.front = 0;
      g.waterTick = 0;
      computeWater(g);
      g.state = 'playing';
    }

    function nextLevel(g) {
      g.level++;
      buildPuzzle(g);
      g.state = 'playing';
    }

    // Flood the water from the pump through matching openings.
    function computeWater(g) {
      const n = g.n;
      const tiles = g.tiles;
      const dist = new Int32Array(n * n).fill(-1);
      const queue = [g.sourceIndex];
      dist[g.sourceIndex] = 0;
      let max = 0;
      for (let qi = 0; qi < queue.length; qi++) {
        const ci = queue[qi];
        const om = openingsOf(tiles[ci]);
        const cx = ci % n;
        const cy = (ci / n) | 0;
        for (let d = 0; d < 4; d++) {
          if (!(om & (1 << d))) continue;
          const nx = cx + DX[d];
          const ny = cy + DY[d];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const ni = ny * n + nx;
          if (dist[ni] !== -1) continue;
          const nt = tiles[ni];
          if (!nt || nt.type === 'empty') continue;
          if (!(openingsOf(nt) & (1 << OPP[d]))) continue;
          dist[ni] = dist[ci] + 1;
          if (dist[ni] > max) max = dist[ni];
          queue.push(ni);
        }
      }
      g.water = dist;
      g.maxDist = max;
      if (g.front > max) g.front = max;
    }

    function rotateTile(g, x, y, sign) {
      if (g.state !== 'playing') return;
      if (x < 0 || y < 0 || x >= g.n || y >= g.n) return;
      const i = y * g.n + x;
      const t = g.tiles[i];
      if (!t || t.fixed || t.type === 'empty') return;
      t.rot = (t.rot + sign + 4) & 3;
      t.animFrom = g.frame;
      t.animDir = sign;
      g.cursor = { x, y };
      g.moves++;
      computeWater(g);
      if (g.moves > MOVE_CAP) g.state = 'gameover';
    }

    function moveCursor(g, dx, dy) {
      g.cursor.x = Math.max(0, Math.min(g.n - 1, g.cursor.x + dx));
      g.cursor.y = Math.max(0, Math.min(g.n - 1, g.cursor.y + dy));
    }

    // Fixed 60Hz step: advance the water front, check for a win.
    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;
      g.waterTick++;
      if (g.waterTick >= WATER_TICK) {
        g.waterTick = 0;
        if (g.front < g.maxDist) g.front++;
      }
      const td = g.water[g.targetIndex];
      if (td >= 0 && g.front >= td) {
        g.state = 'won';
        g.front = Math.max(g.front, g.maxDist);
      }
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function rrPath(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    // One arm rectangle (north/east/south/west) for the current path.
    function armRect(ctx, d, width, len) {
      const hw = width / 2;
      if (d === 0) ctx.rect(-hw, -len, width, len);
      else if (d === 1) ctx.rect(0, -hw, len, width);
      else if (d === 2) ctx.rect(-hw, 0, width, len);
      else ctx.rect(-len, -hw, width, len);
    }

    function drawPlate(ctx, g, x, y, hovered) {
      const cell = g.cell;
      ctx.fillStyle = hovered ? '#26334b' : '#1b2434';
      rrPath(ctx, x + 2, y + 2, cell - 4, cell - 4, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 170, 220, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Metal pipe with an inner channel; water recolors the channel.
    function drawPipeTile(ctx, g, tile, x, y, watered) {
      const cell = g.cell;
      const w = cell * 0.45;
      const half = cell / 2;
      ctx.save();
      ctx.translate(x + half, y + half);
      let ang = tile.rot * (Math.PI / 2);
      if (tile.animFrom !== null) {
        const p = Math.min(1, (g.frame - tile.animFrom) / ANIM_FRAMES);
        const s = p * p * (3 - 2 * p); // smoothstep
        ang -= tile.animDir * (1 - s) * (Math.PI / 2);
      }
      ctx.rotate(ang);
      const base = SHAPE_BASE[tile.type];
      // Metal body: arms + hub.
      ctx.fillStyle = '#8b95aa';
      ctx.beginPath();
      for (let d = 0; d < 4; d++) {
        if (base & (1 << d)) armRect(ctx, d, w, half);
      }
      ctx.fill();
      rrPath(ctx, -w / 2, -w / 2, w, w, w * 0.28);
      ctx.fill();
      // Inner channel.
      const cw = w * 0.52;
      ctx.fillStyle = watered ? '#2ea8ff' : '#4a5364';
      ctx.beginPath();
      for (let d = 0; d < 4; d++) {
        if (base & (1 << d)) armRect(ctx, d, cw, half);
      }
      ctx.fill();
      rrPath(ctx, -cw / 2, -cw / 2, cw, cw, cw * 0.3);
      ctx.fill();
      // Animated highlight sweeping the watered arms.
      if (watered) {
        const a = 0.3 + 0.15 * Math.sin(g.frame * 0.13);
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + a.toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, cw * 0.16);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let d = 0; d < 4; d++) {
          if (!(base & (1 << d))) continue;
          ctx.moveTo(0, 0);
          ctx.lineTo(DX[d] * (half - 2), DY[d] * (half - 2));
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pump (source) and faucet (target): housing + stub toward opening.
    function drawEndpoint(ctx, g, tile, x, y, watered) {
      const cell = g.cell;
      const isSource = tile.type === 'source';
      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.rotate(tile.rot * (Math.PI / 2));
      // Stub pipe toward the opening (north at rot 0).
      const w = cell * 0.4;
      ctx.fillStyle = '#8b95aa';
      ctx.fillRect(-w / 2, -cell / 2, w, cell / 2);
      ctx.fillStyle = watered ? '#2ea8ff' : '#4a5364';
      ctx.fillRect(-w * 0.26, -cell / 2, w * 0.52, cell / 2);
      // Housing.
      const hs = cell * 0.62;
      ctx.fillStyle = isSource ? '#2e6bd8' : '#2fa05f';
      rrPath(ctx, -hs / 2, -hs / 2, hs, hs, hs * 0.24);
      ctx.fill();
      ctx.strokeStyle = isSource ? '#16408a' : '#1c6b3d';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (isSource) {
        // Pump: light core + bar.
        ctx.fillStyle = '#bcd7ff';
        ctx.beginPath();
        ctx.arc(0, hs * 0.06, hs * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#16408a';
        ctx.fillRect(-hs * 0.28, -hs * 0.32, hs * 0.56, hs * 0.12);
      } else {
        // Faucet: knob + spout handle.
        ctx.fillStyle = '#d9ffe8';
        ctx.beginPath();
        ctx.arc(0, hs * 0.05, hs * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1c6b3d';
        ctx.fillRect(-hs * 0.06, -hs * 0.36, hs * 0.12, hs * 0.26);
      }
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0e16';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(88, 166, 255, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + g.level, 12, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('moves') + ' ' + g.moves, W - 12, cy);
    }

    function drawCursor(ctx, g) {
      const x = g.gx + g.cursor.x * g.cell;
      const y = g.gy + g.cursor.y * g.cell;
      ctx.strokeStyle = 'rgba(255, 210, 62, 0.9)';
      ctx.lineWidth = 2;
      rrPath(ctx, x + 1, y + 1, g.cell - 2, g.cell - 2, 7);
      ctx.stroke();
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5ab0ff';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title').toUpperCase(), W / 2, HUD_H + 150);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        HUD_H + 200,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 260,
        );
      }
    }

    function drawWin(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#4be08a';
      ctx.font = 'bold 28px "Courier New", Courier, monospace';
      ctx.fillText(tk('youWin'), W / 2, HUD_H + 150);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(
        tk('level') + ' ' + g.level + '  ·  ' + tk('moves') + ' ' + g.moves,
        W / 2,
        HUD_H + 200,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 260,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 140);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, HUD_H + 185);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 240,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0f141d';
      ctx.fillRect(0, 0, W, H);
      // Plates and pipes.
      for (let y = 0; y < g.n; y++) {
        for (let x = 0; x < g.n; x++) {
          const i = y * g.n + x;
          const px = g.gx + x * g.cell;
          const py = g.gy + y * g.cell;
          const hovered = g.hover !== null && g.hover.x === x && g.hover.y === y;
          drawPlate(ctx, g, px, py, hovered);
          const t = g.tiles[i];
          if (!t || t.type === 'empty') continue;
          const watered = g.water[i] >= 0 && g.water[i] <= g.front;
          if (t.type === 'source' || t.type === 'target') {
            drawEndpoint(ctx, g, t, px, py, watered);
          } else {
            drawPipeTile(ctx, g, t, px, py, watered);
          }
        }
      }
      if (g.state === 'playing') drawCursor(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'won') drawWin(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with two pipe segments, a water
    // drop and a blue stroke (mirrors icon.svg).
    // ------------------------------------------------------------------
    function PipeManiaIcon(props) {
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
          stroke: 'rgba(88, 166, 255, 0.45)',
          strokeWidth: 2,
        }),
        h('g', {
          transform: 'rotate(-38 26 28)',
        }, [
          h('rect', {
            key: 'a1',
            x: 6,
            y: 22,
            width: 40,
            height: 12,
            rx: 5,
            fill: '#8b95aa',
          }),
          h('rect', {
            key: 'a2',
            x: 9,
            y: 25,
            width: 34,
            height: 6,
            rx: 3,
            fill: '#2ea8ff',
          }),
        ]),
        h('g', {
          transform: 'rotate(28 45 42)',
        }, [
          h('rect', {
            key: 'b1',
            x: 39,
            y: 20,
            width: 12,
            height: 36,
            rx: 5,
            fill: '#77839a',
          }),
          h('rect', {
            key: 'b2',
            x: 42,
            y: 23,
            width: 6,
            height: 30,
            rx: 3,
            fill: '#525b6e',
          }),
        ]),
        h('path', {
          d: 'M46 42 C46 42 40 49.5 40 53 a6 6 0 0 0 12 0 C52 49.5 46 42 46 42 Z',
          fill: '#38b6ff',
        }),
        h('circle', {
          cx: 43.8,
          cy: 52,
          r: 1.6,
          fill: 'rgba(255, 255, 255, 0.85)',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function PipeManiaGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: hold-to-rotate-ccw gesture and
      // wording variants (input model otherwise unchanged).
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
          if (!vw) vw = W;
          if (!vh) vh = H;
          applySize();
        }

        // Map a pointer event to a grid cell (null when off-grid).
        function cellFromEvent(e) {
          const r = canvas.getBoundingClientRect();
          if (!r.width || !r.height) return null;
          const lx = (e.clientX - r.left) * (W / r.width);
          const ly = (e.clientY - r.top) * (H / r.height);
          const x = Math.floor((lx - g.gx) / g.cell);
          const y = Math.floor((ly - g.gy) / g.cell);
          if (x < 0 || y < 0 || x >= g.n || y >= g.n) return null;
          return { x, y };
        }

        // Touch: deferred taps — a quick release rotates clockwise,
        // a hold rotates counter-clockwise (the touch replacement
        // for right-click / Z). Overlays advance on tap for every
        // pointer type; mouse behavior is unchanged.
        const HOLD_MS = 450;
        const MOVE_TOL = 12;
        const touchPresses = new Map();
        const onPointerDown = (e) => {
          e.preventDefault();
          const st = g.state;
          if (st === 'playing') {
            if (e.pointerType === 'touch' && touchUIFlag) {
              const c = cellFromEvent(e);
              if (!c) return;
              const entry = {
                x: c.x,
                y: c.y,
                px: e.clientX,
                py: e.clientY,
                timer: 0,
              };
              entry.timer = setTimeout(() => {
                touchPresses.delete(e.pointerId);
                if (g.state === 'playing') rotateTile(g, entry.x, entry.y, -1);
              }, HOLD_MS);
              touchPresses.set(e.pointerId, entry);
              return;
            }
            const c = cellFromEvent(e);
            if (c) rotateTile(g, c.x, c.y, e.button === 2 || e.shiftKey ? -1 : 1);
          } else if (st === 'menu') {
            startGame(g);
          } else if (st === 'won') {
            nextLevel(g);
          } else if (st === 'gameover') {
            restartLevel(g);
          }
        };
        const onPointerUp = (e) => {
          const entry = touchPresses.get(e.pointerId);
          if (!entry) return;
          clearTimeout(entry.timer);
          touchPresses.delete(e.pointerId);
          const dx = Math.abs(e.clientX - entry.px);
          const dy = Math.abs(e.clientY - entry.py);
          if (dx <= MOVE_TOL && dy <= MOVE_TOL && g.state === 'playing') {
            rotateTile(g, entry.x, entry.y, 1); // quick release rotates
          }
        };
        const onPointerCancel = (e) => {
          const entry = touchPresses.get(e.pointerId);
          if (!entry) return;
          clearTimeout(entry.timer);
          touchPresses.delete(e.pointerId);
        };
        const onPointerMove = (e) => {
          g.hover = cellFromEvent(e);
        };
        const onPointerLeave = () => {
          g.hover = null;
        };
        const onContextMenu = (e) => e.preventDefault();
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        canvas.addEventListener('contextmenu', onContextMenu);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);

        // Keyboard input: arrows move the cursor, Space/Enter rotate
        // (or advance overlays), Z rotates counter-clockwise, R restarts
        // the level, N skips to the next level after a win. All game
        // keys are preventDefault'ed so the page never scrolls.
        const GAME_KEYS = new Set([
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'Enter',
          'KeyZ',
          'KeyR',
          'KeyN',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          const st = g.state;
          switch (e.code) {
            case 'ArrowUp':
              moveCursor(g, 0, -1);
              break;
            case 'ArrowDown':
              moveCursor(g, 0, 1);
              break;
            case 'ArrowLeft':
              moveCursor(g, -1, 0);
              break;
            case 'ArrowRight':
              moveCursor(g, 1, 0);
              break;
            case 'Space':
            case 'Enter':
              if (st === 'playing') {
                rotateTile(g, g.cursor.x, g.cursor.y, 1);
              } else if (st === 'menu') {
                startGame(g);
              } else if (st === 'won') {
                nextLevel(g);
              } else {
                restartLevel(g);
              }
              break;
            case 'KeyZ':
              if (st === 'playing') {
                rotateTile(g, g.cursor.x, g.cursor.y, -1);
              }
              break;
            case 'KeyR':
              if (st !== 'menu') restartLevel(g);
              break;
            case 'KeyN':
              if (st === 'won') nextLevel(g);
              break;
          }
        };
        window.addEventListener('keydown', onKeyDown);

        // Fixed 60Hz timestep with an accumulator; max 5 steps per frame.
        const STEP = 1 / 60;
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        function loop(now) {
          acc += Math.min((now - last) / 1000, 0.25);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0;
          ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(loop);
        }

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          canvas.removeEventListener('contextmenu', onContextMenu);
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
            height: '100%',
            gap: 8,
            padding: 8,
            boxSizing: 'border-box',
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
              padding: '8px 12px',
              borderRadius: 8,
              background: 'var(--dsw-alias-bg-layer-1)',
              border: '1px solid var(--dsw-alias-border)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            { style: { fontWeight: 600, fontSize: 13 } },
            t('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                opacity: 0.72,
                textAlign: 'right',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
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
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 0,
              minWidth: 0,
            },
          },
          h('canvas', {
            ref: canvasRef,
            style: {
              background: '#0f141d',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'pointer',
              display: 'block',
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
          'pipe-mania: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 60,
              locale: NS,
              label: () => t('panel.label'),
            },
            PipeManiaIcon,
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
            PipeManiaGame,
          ),
        );
      },
    };
  },
});