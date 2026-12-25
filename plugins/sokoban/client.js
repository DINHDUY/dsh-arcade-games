// Sokoban — a client panel plugin: a canvas crate-pushing puzzle presented
// as a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 71) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/sokoban',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'sokoban.panel';
    const PANEL_ID = 'sokoban';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Sokoban',
        title: 'Sokoban',
        controls: 'Move: arrows / WASD · Undo: Z · Restart: R · Start: Enter',
        controlsTouch: 'Swipe to move · Tap to start or continue',
        level: 'LEVEL',
        moves: 'MOVES',
        pushes: 'PUSHES',
        youWin: 'LEVEL COMPLETE',
        gameOver: 'ALL LEVELS COMPLETE',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '推箱子',
        title: '推箱子',
        controls: '移动：方向键 / WASD · 撤销：Z · 重玩：R · 开始：回车键',
        controlsTouch: '滑动移动 · 点击开始或继续',
        level: '关卡',
        moves: '步数',
        pushes: '推动',
        youWin: '本关完成',
        gameOver: '全部通关',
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
    // start/continue on menu / win / complete screens (all pointer
    // types — wave convention), plus wording variants. Multi-touch:
    // the swipe slot is single, so a second finger's pointerdown is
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
    // Board geometry. The logical canvas is 640x700 CSS px; a 36px HUD
    // strip sits above the playfield. The board is letterboxed to fit
    // whatever space the panel gives it.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const HUD_H = 36;
    const STEP = 1000 / 60;
    const GLOW_FRAMES = 30; // ~500 ms of target glow before the win overlay

    // ------------------------------------------------------------------
    // Levels. Notation:
    //   '#' wall        '.' floor        ' ' void (outside the room)
    //   '@' player      '+' player on target
    //   '$' crate       '*' crate on target
    //   ',' bare target (a floor cell marked as a goal)
    // Missing trailing characters on a row count as void. Every level is
    // rectangular, at most 10x9, and verified solvable with a breadth-
    // first search over player+crate states.
    // ------------------------------------------------------------------
    const LEVELS = [
      // 1 — the very first push.
      ['#######', '#.....#', '#.@$,.#', '#.....#', '#######'],
      // 2 — two crates, two targets.
      [
        '########',
        '#......#',
        '#.$..,.#',
        '#..@...#',
        '#.$..,.#',
        '#......#',
        '########',
      ],
      // 3 — walk the crate around a pillar.
      [
        '########',
        '#......#',
        '#..$...#',
        '#..#...#',
        '#.@..,.#',
        '#......#',
        '########',
      ],
      // 4 — three crates in a row.
      [
        '#########',
        '#.......#',
        '#.$.$.$.#',
        '#...@...#',
        '#.,.,.,.#',
        '#.......#',
        '#########',
      ],
      // 5 — two crates, two targets, vertical room.
      [
        '#########',
        '#.......#',
        '#..$..,.#',
        '#...@...#',
        '#..$..,.#',
        '#.......#',
        '#########',
      ],
      // 6 — corner maneuver around a wall stub.
      [
        '########',
        '#......#',
        '#.$....#',
        '#..#...#',
        '#.@.,..#',
        '#......#',
        '########',
      ],
      // 7 — two lanes split by a wall run.
      [
        '##########',
        '#........#',
        '#.$....,.#',
        '#..###...#',
        '#.@.$..,.#',
        '#........#',
        '##########',
      ],
      // 8 — one crate already placed; finish the second.
      [
        '########',
        '#......#',
        '#.*..,.#',
        '#..@...#',
        '#..$...#',
        '#......#',
        '########',
      ],
      // 9 — two crates through the gap.
      [
        '#########',
        '#...#...#',
        '#.$..$,.#',
        '#...#...#',
        '#.@....,#',
        '#.......#',
        '#########',
      ],
      // 10 — finale: three crates, three targets.
      [
        '##########',
        '#........#',
        '#.$....,.#',
        '#..$...,.#',
        '#...@....#',
        '#.$....,.#',
        '#........#',
        '##########',
      ],
    ];

    // ------------------------------------------------------------------
    // Level parsing and game state.
    // ------------------------------------------------------------------
    function parseLevel(lines) {
      const rows = lines.length;
      let cols = 0;
      for (let i = 0; i < rows; i++) cols = Math.max(cols, lines[i].length);
      const grid = [];
      const targets = new Set();
      const crates = [];
      const player = { x: 1, y: 1 };
      for (let y = 0; y < rows; y++) {
        grid[y] = [];
        for (let x = 0; x < cols; x++) {
          const ch = x < lines[y].length ? lines[y][x] : ' ';
          let cell = 'void';
          if (ch === '#') cell = 'wall';
          else if (ch !== ' ') cell = 'floor';
          // Cells holding a target: bare ',', crate-on-target '*', or
          // player-on-target '+'.
          if (ch === ',' || ch === '*' || ch === '+') targets.add(x + ',' + y);
          if (ch === '@' || ch === '+') {
            player.x = x;
            player.y = y;
          }
          if (ch === '$' || ch === '*') crates.push({ x, y });
          grid[y][x] = cell;
        }
      }
      return { rows, cols, grid, targets, crates, player };
    }

    function createGame() {
      const g = {
        state: 'menu', // menu | playing | glow | win | complete
        levelIndex: 0,
        frame: 0,
        board: null,
        player: { x: 1, y: 1, dx: 0, dy: 1 },
        crates: [],
        moves: 0,
        pushes: 0,
        history: [],
        winTimer: 0,
        cell: 32,
        ox: 0,
        oy: 0,
      };
      loadLevel(g, 0);
      return g;
    }

    function loadLevel(g, index) {
      const board = parseLevel(LEVELS[index]);
      g.levelIndex = index;
      g.board = board;
      g.player = { x: board.player.x, y: board.player.y, dx: 0, dy: 1 };
      g.crates = board.crates.map((c) => ({ x: c.x, y: c.y }));
      g.moves = 0;
      g.pushes = 0;
      g.history = [];
      g.winTimer = 0;
      layout(g);
    }

    // Cell size and board offset: fit the grid inside the logical canvas
    // minus the HUD strip and a margin, centered in the remaining area.
    function layout(g) {
      const b = g.board;
      const cell = Math.max(
        8,
        Math.floor(Math.min((W - 48) / b.cols, (H - HUD_H - 48) / b.rows)),
      );
      g.cell = cell;
      g.ox = Math.floor((W - b.cols * cell) / 2);
      g.oy = HUD_H + Math.floor((H - HUD_H - b.rows * cell) / 2);
    }

    function isFloor(g, x, y) {
      const b = g.board;
      if (x < 0 || y < 0 || y >= b.rows || x >= b.cols) return false;
      return b.grid[y][x] === 'floor';
    }

    function crateIndexAt(g, x, y) {
      for (let i = 0; i < g.crates.length; i++) {
        if (g.crates[i].x === x && g.crates[i].y === y) return i;
      }
      return -1;
    }

    function isOnTarget(g, c) {
      return g.board.targets.has(c.x + ',' + c.y);
    }

    function pushHistory(g) {
      g.history.push({
        player: { x: g.player.x, y: g.player.y },
        crates: g.crates.map((c) => ({ x: c.x, y: c.y })),
        moves: g.moves,
        pushes: g.pushes,
      });
      if (g.history.length > 400) g.history.shift();
    }

    // Try to step (dx, dy). Facing always updates; movement only happens
    // while playing. A crate one cell ahead is pushed if the cell beyond
    // it is plain floor or target and free of other crates.
    function tryMove(g, dx, dy) {
      g.player.dx = dx;
      g.player.dy = dy;
      if (g.state !== 'playing') return;
      const nx = g.player.x + dx;
      const ny = g.player.y + dy;
      if (!isFloor(g, nx, ny)) return;
      const ci = crateIndexAt(g, nx, ny);
      if (ci >= 0) {
        const bx = nx + dx;
        const by = ny + dy;
        if (!isFloor(g, bx, by)) return;
        if (crateIndexAt(g, bx, by) >= 0) return;
        pushHistory(g);
        g.crates[ci] = { x: bx, y: by };
        g.player.x = nx;
        g.player.y = ny;
        g.moves++;
        g.pushes++;
      } else {
        pushHistory(g);
        g.player.x = nx;
        g.player.y = ny;
        g.moves++;
      }
      // Win check: every crate resting on a target.
      let done = true;
      for (let i = 0; i < g.crates.length; i++) {
        if (!isOnTarget(g, g.crates[i])) {
          done = false;
          break;
        }
      }
      if (done) {
        g.state = 'glow';
        g.winTimer = GLOW_FRAMES;
      }
    }

    function undo(g) {
      if (g.state !== 'playing' || !g.history.length) return;
      const snap = g.history.pop();
      g.player.x = snap.player.x;
      g.player.y = snap.player.y;
      g.crates = snap.crates.map((c) => ({ x: c.x, y: c.y }));
      g.moves = snap.moves;
      g.pushes = snap.pushes;
    }

    function restart(g) {
      if (g.state === 'playing') loadLevel(g, g.levelIndex);
    }

    // Enter / Space: menu starts level 1, win advances, complete loops.
    function advance(g) {
      if (g.state === 'menu') {
        loadLevel(g, 0);
        g.state = 'playing';
      } else if (g.state === 'win') {
        loadLevel(g, g.levelIndex + 1);
        g.state = 'playing';
      } else if (g.state === 'complete') {
        loadLevel(g, 0);
        g.state = 'playing';
      }
    }

    function update(g) {
      g.frame++;
      if (g.state === 'glow') {
        g.winTimer--;
        if (g.winTimer <= 0) {
          g.state = g.levelIndex >= LEVELS.length - 1 ? 'complete' : 'win';
        }
      }
    }

    // ------------------------------------------------------------------
    // Canvas rendering. Pure 2D drawing, no assets.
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

    function drawWall(ctx, x, y, s) {
      const r = s * 0.16;
      roundRectPath(ctx, x + 0.5, y + 0.5, s - 1, s - 1, r);
      ctx.fillStyle = '#6e584a';
      ctx.fill();
      // Brick mortar: a horizontal course split with staggered verticals.
      ctx.save();
      roundRectPath(ctx, x + 0.5, y + 0.5, s - 1, s - 1, r);
      ctx.clip();
      ctx.strokeStyle = 'rgba(24, 14, 8, 0.5)';
      ctx.lineWidth = Math.max(1, s * 0.045);
      ctx.beginPath();
      ctx.moveTo(x, y + s / 2);
      ctx.lineTo(x + s, y + s / 2);
      ctx.moveTo(x + s / 2, y);
      ctx.lineTo(x + s / 2, y + s / 2);
      ctx.moveTo(x + s * 0.25, y + s / 2);
      ctx.lineTo(x + s * 0.25, y + s);
      ctx.moveTo(x + s * 0.75, y + s / 2);
      ctx.lineTo(x + s * 0.75, y + s);
      ctx.stroke();
      // Slight raised highlight along the top edge.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.beginPath();
      ctx.moveTo(x + r, y + 1.5);
      ctx.lineTo(x + s - r, y + 1.5);
      ctx.stroke();
      ctx.restore();
    }

    function drawFloor(ctx, x, y, s, checker) {
      ctx.fillStyle = checker ? '#1e2739' : '#1b2334';
      ctx.fillRect(x, y, s, s);
    }

    function drawTarget(ctx, cx, cy, s, frame, glow) {
      const pulse = 1 + 0.1 * Math.sin(frame * 0.07);
      const r = s * 0.17 * pulse * (1 + glow * 0.6);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = 'rgba(240, 168, 50, 0.8)';
      ctx.shadowBlur = s * 0.25 + glow * s * 0.5;
      ctx.fillStyle = glow > 0 ? '#ffd23e' : '#f0a832';
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }

    function drawCrate(ctx, x, y, s, onTarget, glow) {
      const m = s * 0.09;
      const bx = x + m;
      const by = y + m;
      const bs = s - m * 2;
      const r = s * 0.12;
      if (onTarget) {
        ctx.save();
        ctx.shadowColor = 'rgba(111, 156, 74, ' + (0.55 + glow * 0.45) + ')';
        ctx.shadowBlur = s * 0.3 + glow * s * 0.6;
        roundRectPath(ctx, bx, by, bs, bs, r);
        ctx.fillStyle = '#6f9c4a';
        ctx.fill();
        ctx.restore();
      } else {
        roundRectPath(ctx, bx, by, bs, bs, r);
        ctx.fillStyle = '#a97b45';
        ctx.fill();
      }
      // Cross planks, frame, and a subtle top highlight.
      ctx.save();
      roundRectPath(ctx, bx, by, bs, bs, r);
      ctx.clip();
      ctx.strokeStyle = onTarget ? 'rgba(38, 66, 24, 0.8)' : 'rgba(94, 62, 28, 0.9)';
      ctx.lineWidth = Math.max(1.2, s * 0.06);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + bs, by + bs);
      ctx.moveTo(bx + bs, by);
      ctx.lineTo(bx, by + bs);
      ctx.stroke();
      ctx.strokeStyle = onTarget ? '#41682c' : '#6f4d28';
      ctx.lineWidth = Math.max(1.5, s * 0.05);
      roundRectPath(ctx, bx, by, bs, bs, r);
      ctx.stroke();
      ctx.restore();
    }

    function drawPlayer(ctx, cx, cy, s, dx, dy) {
      // Body: a rounded capsule.
      const bw = s * 0.4;
      const bh = s * 0.46;
      roundRectPath(ctx, cx - bw / 2, cy - bh / 2 + s * 0.04, bw, bh, bw * 0.45);
      ctx.fillStyle = '#4fb3e8';
      ctx.fill();
      ctx.strokeStyle = 'rgba(12, 24, 48, 0.65)';
      ctx.lineWidth = Math.max(1, s * 0.035);
      ctx.stroke();
      // Head.
      const hr = s * 0.17;
      const hy = cy - s * 0.16;
      ctx.beginPath();
      ctx.arc(cx, hy, hr, 0, Math.PI * 2);
      ctx.fillStyle = '#6cc7f5';
      ctx.fill();
      ctx.stroke();
      // Eyes offset toward the facing direction.
      const px = -dy;
      const py = dx;
      const eo = s * 0.055;
      const fo = s * 0.07;
      const er = Math.max(1, s * 0.035);
      ctx.fillStyle = '#0b1020';
      ctx.beginPath();
      ctx.arc(cx + dx * fo + px * eo, hy + dy * fo + py * eo, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + dx * fo - px * eo, hy + dy * fo - py * eo, er, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBoard(ctx, g, glow) {
      const b = g.board;
      const s = g.cell;
      for (let y = 0; y < b.rows; y++) {
        for (let x = 0; x < b.cols; x++) {
          const cellType = b.grid[y][x];
          if (cellType === 'void') continue;
          const px = g.ox + x * s;
          const py = g.oy + y * s;
          if (cellType === 'wall') {
            drawWall(ctx, px, py, s);
          } else {
            drawFloor(ctx, px, py, s, (x + y) % 2 === 0);
            if (b.targets.has(x + ',' + y)) {
              drawTarget(ctx, px + s / 2, py + s / 2, s, g.frame, glow);
            }
          }
        }
      }
      // Crates above floors and targets.
      for (let i = 0; i < g.crates.length; i++) {
        const c = g.crates[i];
        drawCrate(
          ctx,
          g.ox + c.x * s,
          g.oy + c.y * s,
          s,
          isOnTarget(g, c),
          glow,
        );
      }
      // Player on top.
      drawPlayer(
        ctx,
        g.ox + g.player.x * s + s / 2,
        g.oy + g.player.y * s + s / 2,
        s,
        g.player.dx,
        g.player.dy,
      );
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1c';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(240, 168, 50, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();
      const midY = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(
        tk('level') + ' ' + (g.levelIndex + 1) + '/' + LEVELS.length,
        12,
        midY,
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, midY);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fe870';
      ctx.fillText(tk('pushes') + ' ' + g.pushes, W - 12, midY);
    }

    function blink(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function dimBoard(ctx) {
      ctx.fillStyle = 'rgba(7, 11, 22, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
    }

    function drawMenu(ctx, g) {
      dimBoard(ctx);
      const cx = W / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 40px monospace';
      ctx.fillText(tk('title'), cx, H * 0.34);
      ctx.fillStyle = '#cdd6ea';
      ctx.font = '15px monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), cx, H * 0.46);
      if (blink(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 17px monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), cx, H * 0.58);
      }
    }

    function drawWin(ctx, g) {
      dimBoard(ctx);
      const cx = W / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(tk('youWin'), cx, H * 0.32);
      ctx.fillStyle = '#cdd6ea';
      ctx.font = '16px monospace';
      ctx.fillText(
        tk('level') + ' ' + (g.levelIndex + 1) + ' / ' + LEVELS.length,
        cx,
        H * 0.44,
      );
      ctx.fillText(
        tk('moves') + ' ' + g.moves + '   ' + tk('pushes') + ' ' + g.pushes,
        cx,
        H * 0.5,
      );
      if (blink(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 17px monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), cx, H * 0.62);
      }
    }

    function drawComplete(ctx, g) {
      dimBoard(ctx);
      const cx = W / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 32px monospace';
      ctx.fillText(tk('gameOver'), cx, H * 0.36);
      ctx.fillStyle = '#cdd6ea';
      ctx.font = '16px monospace';
      ctx.fillText(
        tk('moves') + ' ' + g.moves + '   ' + tk('pushes') + ' ' + g.pushes,
        cx,
        H * 0.47,
      );
      if (blink(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 17px monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), cx, H * 0.59);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0e1424';
      ctx.fillRect(0, 0, W, H);
      if (g.board) {
        const glow = g.state === 'glow' ? 1 - g.winTimer / GLOW_FRAMES : 0;
        drawBoard(ctx, g, glow);
      }
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win') drawWin(ctx, g);
      else if (g.state === 'complete') drawComplete(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with brick walls, an amber target
    // diamond, a wooden crate, and the blue pusher.
    // ------------------------------------------------------------------
    function SokobanIcon(props) {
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
          stroke: 'rgba(240, 168, 50, 0.45)',
          strokeWidth: 2,
        }),
        // Brick walls, top-left corner.
        h('rect', { x: 10, y: 10, width: 14, height: 10, rx: 2, fill: '#6e584a' }),
        h('rect', { x: 10, y: 22, width: 14, height: 10, rx: 2, fill: '#6e584a' }),
        // Amber target diamond, top-right.
        h('path', { d: 'M46 10 L54 18 L46 26 L38 18 Z', fill: '#f0a832' }),
        // Wooden crate with cross planks, bottom-right.
        h('rect', {
          x: 34,
          y: 32,
          width: 18,
          height: 18,
          rx: 3,
          fill: '#a97b45',
          stroke: '#6f4d28',
          strokeWidth: 2,
        }),
        h('path', {
          d: 'M36 34 L50 48 M50 34 L36 48',
          stroke: '#6f4d28',
          strokeWidth: 2,
        }),
        // Blue pusher, bottom-left.
        h('circle', { cx: 17, cy: 42, r: 4.5, fill: '#6cc7f5' }),
        h('rect', { x: 11, y: 47, width: 12, height: 11, rx: 5, fill: '#4fb3e8' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function SokobanGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: swipe wording + tap-to-continue.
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

        // Keyboard input: arrows / WASD move (arrows may auto-repeat),
        // Z undoes, R restarts the level, Enter / Space starts and
        // advances. All game keys are preventDefault'ed so the page never
        // scrolls while playing.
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
          'Enter',
          'Space',
          'KeyZ',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && e.code.indexOf('Arrow') !== 0) return;
          const dir = DIR_CODES[e.code];
          if (dir) {
            tryMove(g, dir.x, dir.y);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') {
            advance(g);
            return;
          }
          if (e.code === 'KeyZ') {
            undo(g);
            return;
          }
          if (e.code === 'KeyR') restart(g);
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
          vw = 640;
          vh = 700;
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
          // Tap-to-start/continue on menu / win / complete screens
          // (all pointer types — wave convention; keyboard-only before).
          if (g.state === 'menu' || g.state === 'win' || g.state === 'complete') {
            advance(g);
            return;
          }
          if (g.state !== 'playing') return; // glow animation: ignore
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
            tryMove(g, dx > 0 ? 1 : -1, 0);
          } else {
            tryMove(g, 0, dy > 0 ? 1 : -1);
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
              background: '#0e1424',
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
          'sokoban: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 71,
              locale: NS,
              label: () => t('panel.label'),
            },
            SokobanIcon,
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
            SokobanGame,
          ),
        );
      },
    };
  },
});