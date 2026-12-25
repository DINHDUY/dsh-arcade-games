window.__ModuleLoader__.load({
  id: '@local/dig-dug',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'dig-dug.panel';
    const PANEL_ID = 'dig-dug';

    const DICTS = {
      en: {
        'panel.label': 'Dig Dug',
        title: 'Dig Dug',
        controls: 'Move: arrows / WASD · Attack: Space · Start: Enter',
        controlsTouch: 'Hold ◀ ▲ ▼ ▶ to move · Tap POP to attack / start',
        score: 'SCORE',
        lives: 'LIVES',
        level: 'LV',
        time: 'TIME',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP POP TO START',
        actionBtn: 'POP',
      },
      zh: {
        'panel.label': '挖金子',
        title: '挖金子',
        controls: '移动：方向键 / WASD · 攻击：空格 · 开始：回车键',
        controlsTouch: '按住 ◀ ▲ ▼ ▶ 移动 · 点击「攻击」攻击或开始',
        score: '分数',
        lives: '生命',
        level: '关卡',
        time: '时间',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击「攻击」开始',
        actionBtn: '攻击',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: auto-detect tablets/phones and show an on-screen
    // control bar (◀ ▲ ▼ ▶ movement holds writing the same g.held
    // codes the keyboard pushes + a POP tap doing what Space does),
    // make the canvas tappable to start from the menu / game-over
    // screens, and switch hint wording. Keyboard input is never gated.
    // Re-checks on resize / orientation / pointer changes.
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
    const TILE = 24;
    const COLS = 26;
    const ROWS = 15;
    const HUD_H = 32;
    const W = COLS * TILE; // 624
    const H = HUD_H + ROWS * TILE; // 392

    const DIRTY = 0;
    const OPEN = 1;
    const STONE = 2;
    const ROCK_BLOCK = 3;

    const MOVE_FRAMES = 8;
    const DIG_FRAMES = 10;
    const LEVEL_TIME = 60 * 60; // 60s at 60Hz
    const INVULN_FRAMES = 120; // 2s blinking invulnerability
    const INFLATE_FRAMES = 30;
    const DEATH_FRAMES = 70;
    const PUFF_SPEED = 0.25; // tiles per frame
    const PUFF_RANGE = 2.2; // tiles
    const ROCK_FALL_SPEED = 3.5; // pixels per frame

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
    const GAME_KEYS = new Set([...Object.keys(DIR_CODES), 'Enter', 'Space']);

    const idx = (x, y) => y * COLS + x;

    // ------------------------------------------------------------------
    // Level generation
    // ------------------------------------------------------------------
    function genLevel(g) {
      const grid = new Uint8Array(ROWS * COLS); // 0 = dirt everywhere
      for (let x = 0; x < COLS; x++) grid[idx(x, 0)] = OPEN; // sky row

      // A few stone rows with gaps so the player can always dig down.
      const stoneRows = [
        4 + Math.floor(Math.random() * 5), // 4..8
        9 + Math.floor(Math.random() * 4), // 9..12
      ];
      for (const row of stoneRows) {
        for (let x = 0; x < COLS; x++) grid[idx(x, row)] = STONE;
        const gaps = 2 + Math.floor(Math.random() * 2);
        for (let k = 0; k < gaps; k++) {
          const gx = 1 + Math.floor(Math.random() * (COLS - 2));
          grid[idx(gx, row)] = OPEN;
          if (Math.random() < 0.5 && gx + 1 < COLS - 1) grid[idx(gx + 1, row)] = OPEN;
        }
      }
      g.grid = grid;

      // Buried prize in the bottom-right area.
      g.exit = { x: COLS - 3, y: ROWS - 2 };

      // Rock piles embedded in dirt; digging the tile below one drops it.
      const rockCount = Math.min(4, 3 + Math.floor((g.level - 1) / 2));
      const rocks = [];
      let guard = 0;
      while (rocks.length < rockCount && guard++ < 500) {
        const x = 2 + Math.floor(Math.random() * (COLS - 5));
        const y = 2 + Math.floor(Math.random() * (ROWS - 5));
        if (grid[idx(x, y)] !== DIRTY) continue;
        if (grid[idx(x, y + 1)] !== DIRTY) continue;
        if (x === g.exit.x && y >= g.exit.y - 1) continue;
        if (rocks.some((r) => Math.abs(r.x - x) < 2 && Math.abs(r.y - y) < 2)) continue;
        rocks.push({ x, y, state: 'idle', fy: 0, lastBelow: y, landY: y });
      }
      g.rocks = rocks;

      // Enemies: Pookas wander/bounce through dirt, one fast Fwy flies straight.
      const enemies = [];
      const pookaCount = Math.min(5, 3 + Math.floor((g.level - 1) / 2));
      for (let i = 0; i < pookaCount; i++) {
        let px = 4;
        let py = 3;
        let tries = 0;
        do {
          px = 4 + Math.random() * (COLS - 8);
          py = 2 + Math.random() * (ROWS - 5);
          tries++;
        } while (
          tries < 100 &&
          (grid[idx(Math.floor(px), Math.floor(py))] === STONE ||
            grid[idx(Math.floor(px), Math.floor(py))] === ROCK_BLOCK)
        );
        enemies.push({
          kind: 'pooka',
          px,
          py,
          dx: Math.random() < 0.5 ? -1 : 1,
          dy: 0,
          speed: 0.02 + 0.004 * (g.level - 1) + Math.random() * 0.006,
          inflate: 0,
          dead: false,
        });
      }
      const fwyHorizontal = Math.random() < 0.7;
      enemies.push({
        kind: 'fwy',
        px: fwyHorizontal ? Math.random() * COLS : 2 + Math.random() * (COLS - 4),
        py: fwyHorizontal ? 1 + Math.random() * 4 : Math.random() * ROWS,
        dx: fwyHorizontal ? (Math.random() < 0.5 ? -1 : 1) : 0,
        dy: fwyHorizontal ? 0 : Math.random() < 0.5 ? -1 : 1,
        speed: 0.045 + 0.004 * (g.level - 1),
        inflate: 0,
        dead: false,
      });
      g.enemies = enemies;

      g.puffs = [];
      g.treasures = [];
      g.pops = [];
      g.timeLeft = LEVEL_TIME;
    }

    function createGame() {
      const g = {
        state: 'menu', // menu | playing | dead | gameover
        frame: 0,
        score: 0,
        lives: 3,
        level: 1,
        timeLeft: LEVEL_TIME,
        grid: null,
        rocks: [],
        enemies: [],
        puffs: [],
        treasures: [],
        pops: [],
        exit: { x: COLS - 3, y: ROWS - 2 },
        player: {
          tx: 1,
          ty: 0,
          dir: { x: 1, y: 0 },
          move: null,
          dig: null,
          invuln: 0,
        },
        held: [],
        pressed: { start: false },
        deathTimer: 0,
        pendingOver: false,
        deathPos: null,
        flash: 0,
      };
      genLevel(g);
      return g;
    }

    function startGame(g) {
      g.score = 0;
      g.lives = 3;
      g.level = 1;
      genLevel(g);
      respawnPlayer(g);
      g.state = 'playing';
    }

    function respawnPlayer(g) {
      const p = g.player;
      p.tx = 1;
      p.ty = 0;
      p.dir = { x: 1, y: 0 };
      p.move = null;
      p.dig = null;
      p.invuln = INVULN_FRAMES;
    }

    function loseLife(g) {
      g.lives--;
      g.state = 'dead';
      g.deathTimer = DEATH_FRAMES;
      g.pendingOver = g.lives <= 0;
      g.deathPos = playerCenter(g);
    }

    function levelClear(g) {
      g.score += 1000 + Math.ceil(g.timeLeft / 60) * 10;
      g.level++;
      g.flash = 40;
      genLevel(g);
      respawnPlayer(g);
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------
    function playerCenter(g) {
      const p = g.player;
      let fx = p.tx;
      let fy = p.ty;
      if (p.move) {
        const t = 1 - p.move.frames / p.move.total;
        fx = p.move.fx + (p.move.tx - p.move.fx) * t;
        fy = p.move.fy + (p.move.ty - p.move.fy) * t;
      }
      return { x: fx + 0.5, y: fy + 0.5 };
    }

    function rockAt(g, x, y) {
      for (const r of g.rocks) {
        if (r.state === 'idle' && r.x === x && r.y === y) return r;
      }
      return null;
    }

    function blockedTile(g, x, y) {
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return true;
      const v = g.grid[ty * COLS + tx];
      if (v === STONE || v === ROCK_BLOCK) return true;
      return !!rockAt(g, tx, ty);
    }

    function heldDirection(g) {
      for (let i = g.held.length - 1; i >= 0; i--) {
        const d = DIR_CODES[g.held[i]];
        if (d) return d;
      }
      return null;
    }

    function startMove(g, nx, ny) {
      const p = g.player;
      p.move = {
        fx: p.tx,
        fy: p.ty,
        tx: nx,
        ty: ny,
        frames: MOVE_FRAMES,
        total: MOVE_FRAMES,
      };
    }

    function tryMove(g, d) {
      const p = g.player;
      p.dir = d;
      const nx = p.tx + d.x;
      const ny = p.ty + d.y;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return;
      if (rockAt(g, nx, ny)) return;
      const v = g.grid[idx(nx, ny)];
      if (v === STONE || v === ROCK_BLOCK) return;
      if (v === DIRTY) {
        p.dig = { x: nx, y: ny, frames: DIG_FRAMES };
        return;
      }
      startMove(g, nx, ny);
    }

    function firePuff(g) {
      if (g.state !== 'playing') return;
      const p = g.player;
      const c = playerCenter(g);
      g.puffs.push({
        x: c.x + p.dir.x * 0.55,
        y: c.y + p.dir.y * 0.55,
        dx: p.dir.x,
        dy: p.dir.y,
        dist: 0,
        dead: false,
      });
    }

    function killEnemy(g, e, dropTreasure) {
      e.dead = true;
      g.score += 300;
      g.pops.push({ x: e.px + 0.5, y: e.py + 0.5, f: 0 });
      if (dropTreasure && Math.random() < 0.5) {
        const tx = Math.max(0, Math.min(COLS - 1, Math.round(e.px)));
        const ty = Math.max(0, Math.min(ROWS - 1, Math.round(e.py)));
        g.treasures.push({ x: tx, y: ty });
      }
    }

    // ------------------------------------------------------------------
    // Update
    // ------------------------------------------------------------------
    function update(g) {
      g.frame++;
      if (g.flash > 0) g.flash--;

      if (g.state === 'menu' || g.state === 'gameover') {
        if (g.pressed.start) startGame(g);
        g.pressed.start = false;
        return;
      }

      if (g.state === 'dead') {
        g.deathTimer--;
        if (g.deathTimer <= 0) {
          if (g.pendingOver) {
            g.state = 'gameover';
          } else {
            respawnPlayer(g);
            g.state = 'playing';
          }
        }
        return;
      }

      // playing
      g.timeLeft--;
      if (g.timeLeft <= 0) {
        g.timeLeft = LEVEL_TIME; // restart the level timer
        loseLife(g);
        return;
      }

      updatePlayer(g);
      if (g.state !== 'playing') return;
      updateRocks(g);
      if (g.state !== 'playing') return;
      updateEnemies(g);
      if (g.state !== 'playing') return;
      updatePuffs(g);
      updateTreasures(g);
      updatePops(g);
      checkExit(g);
    }

    function updatePlayer(g) {
      const p = g.player;
      if (p.invuln > 0) p.invuln--;

      if (p.dig) {
        p.dig.frames--;
        if (p.dig.frames <= 0) {
          const dx = p.dig.x;
          const dy = p.dig.y;
          g.grid[idx(dx, dy)] = OPEN;
          p.dig = null;
          // A rock sitting on top of the freshly dug tile now falls.
          for (const r of g.rocks) {
            if (r.state === 'idle' && r.x === dx && r.y === dy - 1) {
              r.state = 'fall';
              r.fy = 0;
              r.lastBelow = r.y;
            }
          }
          startMove(g, dx, dy);
        }
        return;
      }

      if (p.move) {
        p.move.frames--;
        if (p.move.frames <= 0) {
          p.tx = p.move.tx;
          p.ty = p.move.ty;
          p.move = null;
        }
        return;
      }

      const dir = heldDirection(g);
      if (dir) tryMove(g, dir);
    }

    function rockHits(g, r, topRow) {
      const bottomRow = topRow + 1;
      if (g.player.invuln <= 0 && g.state === 'playing') {
        const pc = playerCenter(g);
        if (
          Math.abs(pc.x - (r.x + 0.5)) < 0.55 &&
          pc.y + 0.3 > topRow &&
          pc.y - 0.3 < bottomRow
        ) {
          loseLife(g);
          return;
        }
      }
      for (const e of g.enemies) {
        if (e.dead || e.inflate > 0) continue;
        const ex = e.px + 0.5;
        const ey = e.py + 0.5;
        if (
          Math.abs(ex - (r.x + 0.5)) < 0.55 &&
          ey + 0.3 > topRow &&
          ey - 0.3 < bottomRow
        ) {
          killEnemy(g, e, false);
        }
      }
    }

    function updateRocks(g) {
      for (const r of g.rocks) {
        if (r.state !== 'fall') continue;
        r.fy += ROCK_FALL_SPEED;
        const below = r.y + Math.floor((r.fy + TILE) / TILE);
        let landRow = -1;
        if (below >= ROWS) {
          landRow = ROWS - 1;
        } else {
          const v = g.grid[below * COLS + r.x];
          if (v === STONE || v === ROCK_BLOCK) landRow = below - 1;
        }
        if (landRow >= 0) {
          r.state = 'done';
          r.landY = landRow;
          g.grid[landRow * COLS + r.x] = ROCK_BLOCK;
          rockHits(g, r, landRow);
        } else {
          if (below !== r.lastBelow) {
            r.lastBelow = below;
            if (g.grid[below * COLS + r.x] === DIRTY) {
              g.grid[below * COLS + r.x] = OPEN;
            }
          }
          rockHits(g, r, r.y + r.fy / TILE);
        }
      }
    }

    function moveEnemy(g, e) {
      if (e.kind === 'fwy') {
        // Fast straight lines; wraps around the screen edges.
        let nx = e.px + e.dx * e.speed;
        let ny = e.py + e.dy * e.speed;
        if (nx < -1) nx = COLS;
        else if (nx > COLS) nx = -1;
        if (ny < -1) ny = ROWS;
        else if (ny > ROWS) ny = -1;
        e.px = nx;
        e.py = ny;
        return;
      }
      // Pooka: bounces off walls and stone, drifts slowly through dirt.
      const cx = e.px + 0.5 + e.dx * 0.45;
      const cy = e.py + 0.5 + e.dy * 0.45;
      if (blockedTile(g, cx, cy)) {
        if (Math.random() < 0.25) {
          const options = [
            { x: 1, y: 0 },
            { x: -1, y: 0 },
            { x: 0, y: 1 },
            { x: 0, y: -1 },
          ];
          const pick = options[Math.floor(Math.random() * options.length)];
          e.dx = pick.x;
          e.dy = pick.y;
        } else {
          e.dx = -e.dx;
          e.dy = -e.dy;
        }
        return;
      }
      e.px += e.dx * e.speed;
      e.py += e.dy * e.speed;
    }

    function updateEnemies(g) {
      const pc = playerCenter(g);
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (e.inflate > 0) {
          e.inflate--;
          if (e.inflate <= 0) killEnemy(g, e, true);
          continue;
        }
        moveEnemy(g, e);
        if (
          g.player.invuln <= 0 &&
          Math.hypot(e.px + 0.5 - pc.x, e.py + 0.5 - pc.y) < 0.62
        ) {
          loseLife(g);
          return;
        }
      }
      g.enemies = g.enemies.filter((e) => !e.dead);
    }

    function updatePuffs(g) {
      for (const f of g.puffs) {
        f.x += f.dx * PUFF_SPEED;
        f.y += f.dy * PUFF_SPEED;
        f.dist += PUFF_SPEED;
        if (f.dist > PUFF_RANGE) {
          f.dead = true;
          continue;
        }
        const tx = Math.floor(f.x);
        const ty = Math.floor(f.y);
        if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) {
          f.dead = true;
          continue;
        }
        const v = g.grid[ty * COLS + tx];
        if (v === STONE || v === ROCK_BLOCK || rockAt(g, tx, ty)) {
          f.dead = true;
          continue;
        }
        for (const e of g.enemies) {
          if (e.dead || e.inflate > 0) continue;
          if (Math.hypot(e.px + 0.5 - f.x, e.py + 0.5 - f.y) < 0.55) {
            e.inflate = INFLATE_FRAMES;
            f.dead = true;
            break;
          }
        }
      }
      g.puffs = g.puffs.filter((f) => !f.dead);
    }

    function updateTreasures(g) {
      const pc = playerCenter(g);
      g.treasures = g.treasures.filter((t) => {
        if (
          Math.abs(pc.x - (t.x + 0.5)) < 0.6 &&
          Math.abs(pc.y - (t.y + 0.5)) < 0.6
        ) {
          g.score += 500;
          return false;
        }
        return true;
      });
    }

    function updatePops(g) {
      for (const p of g.pops) p.f++;
      g.pops = g.pops.filter((p) => p.f < 14);
    }

    function checkExit(g) {
      const p = g.player;
      if (!p.move && !p.dig && p.tx === g.exit.x && p.ty === g.exit.y) {
        levelClear(g);
      }
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------
    const DIRT_BANDS = ['#a5713a', '#8f5c2e', '#7a4c26', '#633d1f', '#4d2f18'];

    function dirtColor(row) {
      const t = (row - 1) / (ROWS - 2);
      const i = Math.min(
        DIRT_BANDS.length - 1,
        Math.max(0, Math.floor(t * DIRT_BANDS.length)),
      );
      return DIRT_BANDS[i];
    }

    function drawBoulder(ctx, px, py) {
      const cx = px + TILE / 2;
      const cy = py + TILE / 2;
      ctx.fillStyle = '#7d838d';
      ctx.beginPath();
      ctx.arc(cx, cy, TILE / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9aa0aa';
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#565c66';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE / 2 - 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawWorld(ctx, g) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const px = x * TILE;
          const py = HUD_H + y * TILE;
          if (y === 0) {
            // Surface sky.
            ctx.fillStyle = '#16244d';
            ctx.fillRect(px, py, TILE, TILE);
            if ((x * 7) % 11 === 0) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
              ctx.fillRect(px + ((x * 5) % 18) + 3, py + ((x * 3) % 14) + 3, 2, 2);
            }
            continue;
          }
          const v = g.grid[idx(x, y)];
          if (v === OPEN) {
            ctx.fillStyle = '#05070d';
            ctx.fillRect(px, py, TILE, TILE);
          } else if (v === STONE) {
            ctx.fillStyle = '#5a6270';
            ctx.fillRect(px, py, TILE, TILE);
            ctx.fillStyle = '#6b7482';
            ctx.fillRect(px + 3, py + 3, TILE - 6, 5);
            ctx.fillStyle = '#454c58';
            if ((x * 13 + y * 7) % 3 === 0) {
              ctx.fillRect(px + 5, py + 13, 4, 4);
            }
            if ((x * 11 + y * 5) % 4 === 1) {
              ctx.fillRect(px + 14, py + 15, 3, 3);
            }
          } else if (v === ROCK_BLOCK) {
            ctx.fillStyle = '#05070d';
            ctx.fillRect(px, py, TILE, TILE);
          } else {
            // Dirt.
            ctx.fillStyle = dirtColor(y);
            ctx.fillRect(px, py, TILE, TILE);
            if ((x * 13 + y * 7) % 5 === 0) {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
              ctx.fillRect(px + ((x * 3 + y) % 12) + 4, py + ((x + y * 3) % 12) + 4, 3, 3);
            }
          }
          // Digging pulse on the tile being dug.
          const dig = g.player.dig;
          if (dig && dig.x === x && dig.y === y) {
            const a = 0.15 + 0.15 * Math.sin(g.frame * 0.6);
            ctx.fillStyle = 'rgba(255, 235, 150, ' + a.toFixed(3) + ')';
            ctx.fillRect(px, py, TILE, TILE);
          }
        }
      }
      // Horizon line under the sky row.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, HUD_H + TILE - 1, W, 1);
    }

    function drawExit(ctx, g) {
      if (g.grid[idx(g.exit.x, g.exit.y)] !== OPEN) return; // still buried
      const px = g.exit.x * TILE;
      const py = HUD_H + g.exit.y * TILE;
      const pulse = 0.75 + 0.25 * Math.sin(g.frame * 0.1);
      ctx.fillStyle = 'rgba(255, 210, 62, ' + (0.18 * pulse).toFixed(3) + ')';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(px + 3, py + 8, TILE - 6, 9);
      ctx.fillStyle = '#c9971b';
      ctx.fillRect(px + 3, py + 15, TILE - 6, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(px + 5, py + 9, 5, 2);
    }

    function drawRocks(ctx, g) {
      for (const r of g.rocks) {
        let py = HUD_H + r.y * TILE;
        if (r.state === 'fall') py = HUD_H + r.y * TILE + r.fy;
        else if (r.state === 'done') py = HUD_H + r.landY * TILE;
        drawBoulder(ctx, r.x * TILE, py);
      }
    }

    function drawTreasures(ctx, g) {
      for (const t of g.treasures) {
        const px = t.x * TILE;
        const py = HUD_H + t.y * TILE;
        // Pouch.
        ctx.fillStyle = '#b0722d';
        ctx.beginPath();
        ctx.arc(px + TILE / 2, py + TILE / 2 + 2, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a5620';
        ctx.fillRect(px + TILE / 2 - 4, py + 5, 8, 4);
        ctx.fillStyle = '#ffd23e';
        ctx.fillRect(px + TILE / 2 - 2, py + 8, 4, 3);
      }
    }

    function drawPops(ctx, g) {
      for (const p of g.pops) {
        const t = p.f / 14;
        const cx = p.x * TILE;
        const cy = HUD_H + p.y * TILE;
        ctx.strokeStyle = 'rgba(255, 240, 160, ' + (1 - t).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 4 + t * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawPuffs(ctx, g) {
      for (const f of g.puffs) {
        const cx = f.x * TILE;
        const cy = HUD_H + f.y * TILE;
        const r = 3 + f.dist * 2;
        ctx.fillStyle = 'rgba(200, 230, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.arc(cx - f.dy * 4, cy + f.dx * 4, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawEnemies(ctx, g) {
      for (const e of g.enemies) {
        const cx = (e.px + 0.5) * TILE;
        const cy = HUD_H + (e.py + 0.5) * TILE;
        if (e.kind === 'pooka') {
          let r = 8;
          if (e.inflate > 0) {
            r =
              8 +
              ((INFLATE_FRAMES - e.inflate) / INFLATE_FRAMES) * 6 +
              Math.sin(g.frame * 0.5);
          }
          ctx.fillStyle = e.inflate > 0 ? '#ff6b5e' : '#e84040';
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          // Goggle eyes.
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx - 3, cy - 2, 2.5, 0, Math.PI * 2);
          ctx.arc(cx + 3, cy - 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1a1a1a';
          ctx.beginPath();
          ctx.arc(cx - 3 + e.dx, cy - 2 + e.dy, 1.2, 0, Math.PI * 2);
          ctx.arc(cx + 3 + e.dx, cy - 2 + e.dy, 1.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Fwy: blue flyer with flapping wings.
          ctx.fillStyle = '#4da6ff';
          ctx.beginPath();
          ctx.arc(cx, cy, 6, 0, Math.PI * 2);
          ctx.fill();
          const flap = Math.sin(g.frame * 0.6) * 3;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.ellipse(cx - 7, cy + flap, 4, 2, -0.5, 0, Math.PI * 2);
          ctx.ellipse(cx + 7, cy - flap, 4, 2, 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx + e.dx * 2, cy + e.dy * 2 - 1, 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1a1a1a';
          ctx.beginPath();
          ctx.arc(cx + e.dx * 2.5, cy + e.dy * 2.5 - 1, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawPlayer(ctx, g) {
      if (g.state === 'dead') {
        if (g.deathPos) {
          const t = 1 - g.deathTimer / DEATH_FRAMES;
          ctx.strokeStyle = 'rgba(255, 210, 62, ' + (1 - t).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(
            g.deathPos.x * TILE,
            HUD_H + g.deathPos.y * TILE,
            4 + t * 14,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
        return;
      }
      const p = g.player;
      // Blink while invulnerable.
      if (p.invuln > 0 && (g.frame >> 2) % 2 === 0) return;
      const c = playerCenter(g);
      const cx = c.x * TILE;
      const cy = HUD_H + c.y * TILE;
      const d = p.dir;
      // Air pump on the back.
      ctx.fillStyle = '#8a8f98';
      ctx.fillRect(cx - d.x * 9 - 3, cy - d.y * 9 - 3, 6, 6);
      ctx.strokeStyle = '#6b7078';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - d.x * 6, cy - d.y * 6);
      ctx.lineTo(cx - d.x * 12, cy - d.y * 12);
      ctx.stroke();
      // Body.
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      // Helmet.
      ctx.fillStyle = '#ff8c1a';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 7, Math.PI, 0);
      ctx.fill();
      // Eyes looking where we face.
      const ex = d.x;
      const ey = d.y;
      const sx = -ey;
      const sy = ex;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx + ex * 3 + sx * 3 - 1.5, cy + ey * 3 + sy * 3 - 1, 3, 3);
      ctx.fillRect(cx + ex * 3 - sx * 3 - 1.5, cy + ey * 3 - sy * 3 - 1, 3, 3);
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(cx + ex * 4 + sx * 3 - 0.75, cy + ey * 4 + sy * 3 - 0.5, 1.5, 1.5);
      ctx.fillRect(cx + ex * 4 - sx * 3 - 0.75, cy + ey * 4 - sy * 3 - 0.5, 1.5, 1.5);
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 210, 62, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 12px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(6, '0'), 10, cy);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillText(tk('lives') + ' ' + g.lives, 150, cy);
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('level') + ' ' + g.level, 250, cy);
      ctx.textAlign = 'right';
      const secs = Math.ceil(g.timeLeft / 60);
      ctx.fillStyle = secs <= 10 ? '#ff5560' : '#7ec8ff';
      ctx.fillText(tk('time') + ' ' + String(secs).padStart(2, '0'), W - 10, cy);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, H / 2 - 60);
      ctx.fillStyle = '#cfd6e4';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(tk('controls'), W / 2, H / 2 - 10);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H / 2 + 40,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 28px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, H / 2 - 40);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(6, '0'), W / 2, H / 2);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H / 2 + 44,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      drawWorld(ctx, g);
      drawExit(ctx, g);
      drawTreasures(ctx, g);
      drawRocks(ctx, g);
      drawPops(ctx, g);
      drawPuffs(ctx, g);
      drawEnemies(ctx, g);
      drawPlayer(ctx, g);
      drawHUD(ctx, g);
      if (g.flash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 210, ' + ((g.flash / 40) * 0.5).toFixed(3) + ')';
        ctx.fillRect(0, HUD_H, W, H - HUD_H);
      }
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // UI components
    // ------------------------------------------------------------------
    function DigDugIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: props && props.size ? props.size : 16,
          height: props && props.size ? props.size : 16,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 210, 62, 0.4)',
          strokeWidth: 2,
        }),
        h('rect', { x: 8, y: 10, width: 48, height: 6, fill: '#16244d' }),
        h('rect', { x: 8, y: 16, width: 48, height: 10, fill: '#8f5c2e' }),
        h('rect', { x: 8, y: 26, width: 48, height: 10, fill: '#7a4c26' }),
        h('rect', { x: 8, y: 36, width: 48, height: 10, fill: '#633d1f' }),
        h('rect', { x: 8, y: 46, width: 48, height: 8, fill: '#4d2f18' }),
        h('rect', { x: 20, y: 26, width: 10, height: 20, fill: '#05070d' }),
        h('circle', { cx: 32, cy: 22, r: 7, fill: '#ffd23e' }),
        h('path', { d: 'M 25 21 A 7 7 0 0 1 39 21 Z', fill: '#ff8c1a' }),
        h('rect', { x: 33, y: 21, width: 3, height: 3, fill: '#1a1a1a' }),
        h('circle', { cx: 46, cy: 42, r: 5, fill: '#e84040' }),
        h('circle', { cx: 44.5, cy: 41, r: 1.5, fill: '#ffffff' }),
        h('circle', { cx: 47.5, cy: 41, r: 1.5, fill: '#ffffff' }),
        h('rect', { x: 44, y: 49, width: 8, height: 4, fill: '#ffd23e' }),
      );
    }

    function DigDugGame(props) {
      const t =
        typeof (props && props.t) === 'function' ? props.t : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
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

        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;

        function applySize() {
          const cssW = Math.max(1, Math.floor(vw));
          const cssH = Math.max(1, Math.floor(vh));
          canvas.style.width = cssW + 'px';
          canvas.style.height = cssH + 'px';
          canvas.width = Math.max(1, Math.floor(cssW * dpr));
          canvas.height = Math.max(1, Math.floor(cssH * dpr));
        }

        function resize() {
          const rect = wrap.getBoundingClientRect();
          vw = rect.width;
          vh = rect.height;
          dpr = Math.min(2, window.devicePixelRatio || 1);
          const aw = Math.max(1, vw - 16);
          const ah = Math.max(1, vh - 16);
          scale = Math.min(aw / W, ah / H);
          applySize();
        }

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (DIR_CODES[e.code]) {
            if (!g.held.includes(e.code)) g.held.push(e.code);
            g.player.dir = DIR_CODES[e.code]; // face immediately
            return;
          }
          if (e.repeat) return;
          if (e.code === 'Enter' || (e.code === 'Space' && g.state !== 'playing')) {
            g.pressed.start = true;
          } else if (e.code === 'Space') {
            firePuff(g);
          }
        };
        const onKeyUp = (e) => {
          const i = g.held.indexOf(e.code);
          if (i >= 0) g.held.splice(i, 1);
        };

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
          if (steps === 5) acc = 0;

          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          vw = 680;
          vh = 480;
          scale = Math.min((vw - 16) / W, (vh - 16) / H);
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        // Touch: tapping the canvas starts from the menu / game-over
        // screens (same as Enter). During play the on-screen POP
        // button attacks, so canvas taps are ignored then.
        const onCanvasPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'gameover') {
            e.preventDefault();
            g.pressed.start = true;
          }
        };
        canvas.addEventListener('pointerdown', onCanvasPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        };
      }, []);

      // ◀ ▲ ▼ ▶ are hold buttons pushing the same g.held DIR_CODES the
      // keyboard pushes (pointer capture keeps the hold alive when a
      // finger slides off). POP taps do what Space does: attack while
      // playing, start from the menu / game-over screens. Keyboard
      // input is never gated.
      const holdProps = (keyCode) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          if (el.setPointerCapture) {
            try {
              el.setPointerCapture(e.pointerId);
            } catch (err) {
              // capture unsupported; pointerup/cancel still release
            }
          }
          const g = gameRef.current;
          if (!g) return;
          if (!g.held.includes(keyCode)) g.held.push(keyCode);
          g.player.dir = DIR_CODES[keyCode];
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (!g) return;
          const i = g.held.indexOf(keyCode);
          if (i >= 0) g.held.splice(i, 1);
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (!g) return;
          const i = g.held.indexOf(keyCode);
          if (i >= 0) g.held.splice(i, 1);
        },
      });
      const actionProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (!g) return;
          if (g.state === 'playing') firePuff(g);
          else g.pressed.start = true;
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
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 12px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontWeight: 700,
                fontSize: 15,
                color: 'var(--dsw-alias-label-primary)',
              },
            },
            t('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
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
              flex: '1 1 auto',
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
            style: {
              display: 'block',
              imageRendering: 'pixelated',
              // Touch-only: tap-to-start on the menu / game-over
              // screens; keep page gestures from double-tap-zooming.
              touchAction: 'manipulation',
            },
          }),
        ),
        // Touch-only control bar: ◀ ▲ ▼ ▶ movement holds + POP tap.
        // Hidden on desktop (arrows / WASD / Space / Enter remain the
        // only inputs there). Hold buttons push the same g.held codes
        // the keyboard pushes; POP does what Space does. Keyboard
        // input is never gated.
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
                    ...holdProps('ArrowLeft'),
                    style: ctlBtnStyle,
                  },
                  '◀',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▲',
                    ...holdProps('ArrowUp'),
                    style: ctlBtnStyle,
                  },
                  '▲',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▼',
                    ...holdProps('ArrowDown'),
                    style: ctlBtnStyle,
                  },
                  '▼',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▶',
                    ...holdProps('ArrowRight'),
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
                    'aria-label': t('actionBtn'),
                    ...actionProps,
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  t('actionBtn'),
                ),
              ),
            )
          : null,
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry
    // ------------------------------------------------------------------
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'dig-dug: dictionaries');
        const t = ctx.locale.bind(NS);
        T = t;

        ctx.slots.inject(
          'sidebar.panellist',
          () =>
            ctx.slots.register(
              {
                name: 'sidebar.panellist',
                id: PANEL_ID,
                order: 37,
                locale: NS,
                label: () => t('panel.label'),
              },
              DigDugIcon,
            ),
        );

        ctx.slots.inject(
          'main',
          () =>
            ctx.slots.register(
              {
                name: 'main',
                key: PANEL_ID,
                locale: NS,
                inject: () => ({ t }),
              },
              DigDugGame,
            ),
        );
      },
    };
  },
});