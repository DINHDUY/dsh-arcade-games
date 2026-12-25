// Battle City — a client panel plugin: a canvas tank-arcade classic
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle
// is a stub. Left-nav entry (sidebar.panellist, order 41) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/battle-city',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'battle-city.panel';
    const PANEL_ID = 'battle-city';

    // Locale dictionaries. The browser locale package falls back to
    // `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Battle City',
        title: 'Battle City',
        controls: 'Move: arrows / WASD · Fire: Space · Start: Enter',
        controlsTouch: 'Tap ◀ ▲ ▼ ▶ to move · Tap FIRE to shoot / start',
        score: 'SCORE',
        lives: 'LIVES',
        level: 'STAGE',
        enemies: 'ENEMIES',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP FIRE TO START',
        fireBtn: 'FIRE',
      },

      zh: {
        'panel.label': '坦克大战',
        title: '坦克大战',
        controls: '移动：方向键 / WASD · 开火：空格 · 开始：回车键',
        controlsTouch: '点击 ◀ ▲ ▼ ▶ 移动 · 点击「开火」开火或开始',
        score: '分数',
        lives: '生命',
        level: '关卡',
        enemies: '敌军',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击「开火」开始',
        fireBtn: '开火',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect tablets/phones and show an on-screen
    // control bar (◀ ▲ ▼ ▶ movement taps writing the same g.dirOrder
    // codes the keyboard pushes + a FIRE tap doing what Space does),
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

    // ----------------------------------------------------------- geometry
    const TILE = 32;
    const COLS = 13;
    const ROWS = 13;
    const FIELD = COLS * TILE; // 416 px playfield, square
    const W = FIELD + 16 + 64; // 496 px logical canvas
    const H = FIELD + 32; // 448 px logical canvas
    const FX = 8; // playfield x offset
    const FY = 16; // playfield y offset
    const HX = FX + FIELD + 8; // HUD column x (width 64)
    const TS = 26; // tank size
    const PLAYER_SPEED = 1.6;
    const PB_SPEED = 4.2; // player bullet
    const EB_SPEED = 2.6; // enemy bullet
    const SHELL_SPEED = 1.6; // mortar shell
    const STEP = 1000 / 60; // fixed simulation step

    // Terrain tile values.
    const EMPTY = 0;
    const BRICK = 1;
    const STEEL = 2;
    const WATER = 3;
    const TREE = 4;
    const BASE = 5;

    const BASE_TX = 6;
    const BASE_TY = 12;
    const PLAYER_TX = 4;
    const PLAYER_TY = 12;
    const SPAWN_TX = [0, 6, 12];

    const DIRS = [
      { x: 0, y: -1 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
    ];

    const DIR_CODES = {
      ArrowUp: DIRS[0],
      ArrowDown: DIRS[1],
      ArrowLeft: DIRS[2],
      ArrowRight: DIRS[3],
      KeyW: DIRS[0],
      KeyS: DIRS[1],
      KeyA: DIRS[2],
      KeyD: DIRS[3],
    };

    const GAME_KEYS = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'Space',
      'Enter',
    ]);

    const ENEMY_STATS = {
      basic: { speed: 0.8, hp: 1, points: 100 },
      fast: { speed: 2.4, hp: 1, points: 200 },
      armor: { speed: 1.0, hp: 2, points: 300 },
      mortar: { speed: 0, hp: 1, points: 100 },
    };

    // ------------------------------------------------------------- helpers
    function mulberry32(a) {
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    // Calls cb(tx, ty, tileValue) for every tile overlapping a box.
    function forEachTile(g, x, y, size, cb) {
      const t0x = Math.max(0, Math.floor((x - FX) / TILE));
      const t1x = Math.min(COLS - 1, Math.floor((x + size - 1 - FX) / TILE));
      const t0y = Math.max(0, Math.floor((y - FY) / TILE));
      const t1y = Math.min(ROWS - 1, Math.floor((y + size - 1 - FY) / TILE));
      for (let ty = t0y; ty <= t1y; ty++) {
        for (let tx = t0x; tx <= t1x; tx++) cb(tx, ty, g.grid[ty][tx]);
      }
    }

    function tileAt(g, x, y) {
      const tx = Math.floor((x - FX) / TILE);
      const ty = Math.floor((y - FY) / TILE);
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return null;
      return g.grid[ty][tx];
    }

    // Tank collision: field bounds, terrain, and other tanks. Bricks are
    // passable for enemies (they demolish them by contact); the player
    // is blocked by bricks.
    function rectBlocked(g, x, y, size, forPlayer, self) {
      if (x < FX || y < FY || x + size > FX + FIELD || y + size > FY + FIELD)
        return true;
      let blocked = false;
      forEachTile(g, x, y, size, (tx, ty, v) => {
        if (v === STEEL || v === WATER || v === BASE) blocked = true;
        else if (v === BRICK && forPlayer) blocked = true;
      });
      if (blocked) return true;
      if (forPlayer) {
        for (const e of g.enemies) {
          if (rectOverlap(x, y, size, size, e.x, e.y, TS)) return true;
        }
      } else {
        const p = g.player;
        if (p && rectOverlap(x, y, size, size, p.x, p.y, TS)) return true;
        for (const e of g.enemies) {
          if (e === self) continue;
          if (rectOverlap(x, y, size, size, e.x, e.y, TS)) return true;
        }
      }
      return false;
    }

    function tileToPixel(tx, ty) {
      return {
        x: FX + tx * TILE + (TILE - TS) / 2,
        y: FY + ty * TILE + (TILE - TS) / 2,
      };
    }

    // ---------------------------------------------------------- terrain gen
    function genTerrain(level) {
      const rnd = mulberry32(level * 1013904223 + 12345);
      const grid = [];
      for (let y = 0; y < ROWS; y++) {
        grid.push(new Array(COLS).fill(EMPTY));
      }
      // Random clusters in the left half, mirrored to the right half.
      for (let y = 2; y <= 12; y++) {
        for (let x = 0; x <= 5; x++) {
          const v = rnd();
          let type = EMPTY;
          if (v < 0.16) type = BRICK;
          else if (v < 0.24) type = STEEL;
          else if (v < 0.29) type = WATER;
          else if (v < 0.36) type = TREE;
          grid[y][x] = type;
          grid[y][COLS - 1 - x] = type;
        }
      }
      // Keep enemy spawn columns and the row below them clear.
      for (const tx of SPAWN_TX) {
        grid[0][tx] = EMPTY;
        grid[1][tx] = EMPTY;
      }
      // Clear the player spawn area.
      grid[12][3] = EMPTY;
      grid[12][4] = EMPTY;
      grid[11][3] = EMPTY;
      grid[11][4] = EMPTY;
      // Base: eagle at bottom-center, brick ring around it.
      grid[BASE_TY][BASE_TX] = BASE;
      grid[11][5] = BRICK;
      grid[11][6] = BRICK;
      grid[11][7] = BRICK;
      grid[12][5] = BRICK;
      grid[12][7] = BRICK;
      return grid;
    }

    function makeQueue(level) {
      const rnd = mulberry32(level * 7919 + 104729);
      const q = ['basic', 'basic'];
      for (let i = 2; i < 10; i++) {
        const r = rnd();
        if (r < 0.45) q.push('basic');
        else if (r < 0.7) q.push('fast');
        else if (r < 0.88) q.push('armor');
        else q.push('mortar');
      }
      return q;
    }

    // ------------------------------------------------------------ game flow
    function createGame() {
      return {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        score: 0,
        level: 1,
        lives: 3,
        grid: null,
        player: null,
        enemies: [],
        pBullets: [],
        eBullets: [],
        stars: [],
        spawned: 0,
        killed: 0,
        spawnTimer: 90,
        enemyQueue: [],
        transition: 0,
        dirOrder: [],
        fireQueued: false,
        pressedEnter: false,
      };
    }

    function startLevel(g, level) {
      g.level = level;
      g.grid = genTerrain(level);
      g.enemies = [];
      g.pBullets = [];
      g.eBullets = [];
      g.stars = [];
      g.spawned = 0;
      g.killed = 0;
      g.spawnTimer = 90;
      g.enemyQueue = makeQueue(level);
      g.transition = 0;
      spawnPlayer(g);
    }

    function spawnPlayer(g) {
      const pos = tileToPixel(PLAYER_TX, PLAYER_TY);
      g.player = {
        x: pos.x,
        y: pos.y,
        dir: DIRS[0],
        invuln: 120, // ~2 s of invulnerability
        shield: 0,
        cooldown: 0,
      };
    }

    function spawnEnemy(g) {
      if (g.enemyQueue.length === 0) return;
      const type = g.enemyQueue.shift();
      const stats = ENEMY_STATS[type];
      const bonus = Math.min(0.75, (g.level - 1) * 0.15);
      // Try each spawn point until one is free of tanks.
      for (const tx of SPAWN_TX) {
        const pos = tileToPixel(tx, 0);
        if (rectBlocked(g, pos.x, pos.y, TS, false, null)) continue;
        g.enemies.push({
          x: pos.x,
          y: pos.y,
          dir: DIRS[1],
          type,
          speed: stats.speed + bonus,
          hp: stats.hp,
          aiT: 30 + ((Math.random() * 60) | 0),
          fireT: 50 + ((Math.random() * 80) | 0),
          brickT: 0,
          spawnGrace: 30,
        });
        return;
      }
      // All blocked: retry shortly.
      g.spawnTimer = 30;
    }

    function startNewGame(g) {
      g.score = 0;
      g.lives = 3;
      startLevel(g, 1);
      g.state = 'playing';
    }

    function desiredDir(g) {
      for (let i = g.dirOrder.length - 1; i >= 0; i--) {
        const d = DIR_CODES[g.dirOrder[i]];
        if (d) return d;
      }
      return null;
    }

    function firePlayer(g) {
      const p = g.player;
      const cx = p.x + TS / 2;
      const cy = p.y + TS / 2;
      g.pBullets.push({
        x: cx + p.dir.x * (TS / 2 + 4) - 2,
        y: cy + p.dir.y * (TS / 2 + 4) - 2,
        dir: { x: p.dir.x, y: p.dir.y },
        speed: PB_SPEED,
      });
    }

    function fireEnemy(g, e, dir, speed) {
      const cx = e.x + TS / 2;
      const cy = e.y + TS / 2;
      g.eBullets.push({
        x: cx + dir.x * (TS / 2 + 4) - 2,
        y: cy + dir.y * (TS / 2 + 4) - 2,
        dir: { x: dir.x, y: dir.y },
        speed,
        shell: speed === SHELL_SPEED,
      });
    }

    function killEnemy(g, e) {
      const idx = g.enemies.indexOf(e);
      if (idx >= 0) g.enemies.splice(idx, 1);
      g.killed++;
      g.score += ENEMY_STATS[e.type].points;
      // Every third destroyed enemy drops a star power-up (shield).
      if (g.killed % 3 === 0) {
        const sx = Math.max(
          FX,
          Math.min(FX + FIELD - TS, e.x),
        );
        const sy = Math.max(
          FY,
          Math.min(FY + FIELD - TS, e.y),
        );
        g.stars.push({ x: sx, y: sy, t: 900 });
      }
    }

    function loseLife(g) {
      g.lives--;
      if (g.lives <= 0) {
        g.state = 'gameover';
        return;
      }
      spawnPlayer(g);
    }

    function baseDestroyed(g) {
      g.state = 'gameover';
    }

    // -------------------------------------------------------------- updates
    function updatePlayer(g) {
      const p = g.player;
      if (!p) return;
      if (p.invuln > 0) p.invuln--;
      if (p.shield > 0) p.shield--;
      if (p.cooldown > 0) p.cooldown--;
      const d = desiredDir(g);
      if (d) {
        p.dir = d;
        const nx = p.x + d.x * PLAYER_SPEED;
        const ny = p.y + d.y * PLAYER_SPEED;
        if (!rectBlocked(g, nx, ny, TS, true)) {
          p.x = nx;
          p.y = ny;
        }
      }
      if (g.fireQueued && p.cooldown <= 0 && g.pBullets.length === 0) {
        firePlayer(g);
        p.cooldown = 20;
      }
    }

    function updateSpawning(g) {
      if (g.spawned >= 10) return;
      g.spawnTimer--;
      if (g.spawnTimer <= 0 && g.enemies.length < 4) {
        spawnEnemy(g);
        g.spawned++;
        g.spawnTimer = 120; // ~2 s between spawns
      }
    }

    function updateEnemies(g) {
      for (const e of g.enemies) {
        if (e.spawnGrace > 0) {
          e.spawnGrace--;
          continue;
        }
        // Demolish bricks by contact (slow).
        let touchingBrick = false;
        forEachTile(g, e.x, e.y, TS, (tx, ty, v) => {
          if (v === BRICK) touchingBrick = true;
        });
        if (touchingBrick) {
          e.brickT++;
          if (e.brickT >= 30) {
            forEachTile(g, e.x, e.y, TS, (tx, ty, v) => {
              if (v === BRICK) g.grid[ty][tx] = EMPTY;
            });
            e.brickT = 0;
          }
        } else {
          e.brickT = 0;
        }
        // Touching the base destroys it.
        const basePx = { x: FX + BASE_TX * TILE, y: FY + BASE_TY * TILE };
        if (rectOverlap(e.x, e.y, TS, TS, basePx.x, basePx.y, TILE, TILE)) {
          baseDestroyed(g);
          return;
        }
        // Mortars stay put and shell toward the base.
        if (e.type === 'mortar') {
          e.fireT--;
          if (e.fireT <= 0) {
            const bcx = basePx.x + TILE / 2;
            const bcy = basePx.y + TILE / 2;
            const dx = bcx - (e.x + TS / 2);
            const dy = bcy - (e.y + TS / 2);
            const dir =
              Math.abs(dx) > Math.abs(dy)
                ? { x: dx > 0 ? 1 : -1, y: 0 }
                : { x: 0, y: dy > 0 ? 1 : -1 };
            fireEnemy(g, e, dir, SHELL_SPEED);
            e.fireT = 140;
          }
          continue;
        }
        // AI: change direction periodically or when blocked.
        e.aiT--;
        let nx = e.x + e.dir.x * e.speed;
        let ny = e.y + e.dir.y * e.speed;
        if (e.aiT <= 0) {
          e.dir = DIRS[(Math.random() * 4) | 0];
          e.aiT = 45 + ((Math.random() * 75) | 0);
        }
        if (rectBlocked(g, nx, ny, TS, false, e)) {
          e.dir = DIRS[(Math.random() * 4) | 0];
          e.aiT = 30 + ((Math.random() * 50) | 0);
          nx = e.x + e.dir.x * e.speed;
          ny = e.y + e.dir.y * e.speed;
          if (rectBlocked(g, nx, ny, TS, false, e)) {
            nx = e.x;
            ny = e.y;
          }
        }
        e.x = nx;
        e.y = ny;
        // Random fire.
        e.fireT--;
        if (e.fireT <= 0) {
          if (Math.random() < 0.65) {
            fireEnemy(g, e, e.dir, EB_SPEED);
          }
          e.fireT = 60 + ((Math.random() * 80) | 0);
        }
      }
    }

    function updateBullets(g) {
      // Player bullets.
      for (let i = g.pBullets.length - 1; i >= 0; i--) {
        const b = g.pBullets[i];
        b.x += b.dir.x * b.speed;
        b.y += b.dir.y * b.speed;
        let dead = false;
        if (
          b.x < FX ||
          b.y < FY ||
          b.x + 4 > FX + FIELD ||
          b.y + 4 > FY + FIELD
        ) {
          dead = true;
        } else {
          const v = tileAt(g, b.x + 2, b.y + 2);
          if (v === BRICK) {
            const tx = Math.floor((b.x + 2 - FX) / TILE);
            const ty = Math.floor((b.y + 2 - FY) / TILE);
            g.grid[ty][tx] = EMPTY;
            dead = true;
          } else if (v === STEEL) {
            dead = true;
          }
        }
        if (!dead) {
          for (const e of g.enemies) {
            if (rectOverlap(b.x, b.y, 4, 4, e.x, e.y, TS)) {
              e.hp--;
              if (e.hp <= 0) killEnemy(g, e);
              dead = true;
              break;
            }
          }
        }
        if (!dead) {
          // Cancel an enemy bullet on contact.
          for (let j = g.eBullets.length - 1; j >= 0; j--) {
            const eb = g.eBullets[j];
            if (rectOverlap(b.x, b.y, 4, 4, eb.x, eb.y, 4, 4)) {
              g.eBullets.splice(j, 1);
              dead = true;
              break;
            }
          }
        }
        if (dead) g.pBullets.splice(i, 1);
      }
      // Enemy bullets.
      for (let i = g.eBullets.length - 1; i >= 0; i--) {
        const b = g.eBullets[i];
        b.x += b.dir.x * b.speed;
        b.y += b.dir.y * b.speed;
        let dead = false;
        if (
          b.x < FX ||
          b.y < FY ||
          b.x + 4 > FX + FIELD ||
          b.y + 4 > FY + FIELD
        ) {
          dead = true;
        } else {
          const v = tileAt(g, b.x + 2, b.y + 2);
          if (v === BRICK) {
            const tx = Math.floor((b.x + 2 - FX) / TILE);
            const ty = Math.floor((b.y + 2 - FY) / TILE);
            g.grid[ty][tx] = EMPTY;
            dead = true;
          } else if (v === STEEL) {
            dead = true;
          } else if (v === BASE) {
            baseDestroyed(g);
            dead = true;
          }
        }
        const p = g.player;
        if (!dead && p && rectOverlap(b.x, b.y, 4, 4, p.x, p.y, TS)) {
          if (p.shield > 0) {
            dead = true; // shield absorbs the hit
          } else if (p.invuln <= 0) {
            dead = true;
            loseLife(g);
          }
        }
        if (dead) g.eBullets.splice(i, 1);
      }
    }

    function updateStars(g) {
      const p = g.player;
      for (let i = g.stars.length - 1; i >= 0; i--) {
        const s = g.stars[i];
        s.t--;
        if (s.t <= 0) {
          g.stars.splice(i, 1);
          continue;
        }
        if (p && rectOverlap(s.x, s.y, TS, TS, p.x, p.y, TS)) {
          p.shield = 300; // ~5 s shield
          g.stars.splice(i, 1);
        }
      }
    }

    function update(g) {
      g.frame++;
      if (g.state === 'menu' || g.state === 'gameover') {
        if (g.pressedEnter) startNewGame(g);
      } else if (g.state === 'playing') {
        if (g.transition > 0) {
          g.transition--;
          if (g.transition <= 0) startLevel(g, g.level + 1);
        } else {
          updatePlayer(g);
          updateSpawning(g);
          updateEnemies(g);
          if (g.state === 'playing') updateBullets(g);
          if (g.state === 'playing') updateStars(g);
          if (
            g.state === 'playing' &&
            g.spawned >= 10 &&
            g.enemies.length === 0
          ) {
            g.transition = 100;
          }
        }
      }
      g.fireQueued = false;
      g.pressedEnter = false;
    }

    // ------------------------------------------------------------- drawing
    function drawTank(ctx, x, y, dir, body, trim) {
      const s = TS;
      const horiz = dir.x !== 0;
      // Treads.
      ctx.fillStyle = '#1c1c1c';
      if (horiz) {
        ctx.fillRect(x, y + 2, s, 5);
        ctx.fillRect(x, y + s - 7, s, 5);
      } else {
        ctx.fillRect(x + 2, y, 5, s);
        ctx.fillRect(x + s - 7, y, 5, s);
      }
      // Tread notches.
      ctx.fillStyle = '#3a3a3a';
      if (horiz) {
        for (let i = 3; i < s - 3; i += 6) {
          ctx.fillRect(x + i, y + 3, 2, 3);
          ctx.fillRect(x + i, y + s - 6, 2, 3);
        }
      } else {
        for (let i = 3; i < s - 3; i += 6) {
          ctx.fillRect(x + 3, y + i, 3, 2);
          ctx.fillRect(x + s - 6, y + i, 3, 2);
        }
      }
      // Body.
      ctx.fillStyle = body;
      ctx.fillRect(x + 5, y + 5, s - 10, s - 10);
      // Barrel.
      const cx = x + s / 2;
      const cy = y + s / 2;
      ctx.fillStyle = trim;
      if (horiz) {
        ctx.fillRect(dir.x > 0 ? cx : x + 3, cy - 1.5, s / 2 - 3, 3);
      } else {
        ctx.fillRect(cx - 1.5, dir.y > 0 ? cy : y + 3, 3, s / 2 - 3);
      }
      // Turret.
      ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);
    }

    function drawEnemyGlyph(ctx, x, y, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y + 3, 12, 7);
      ctx.fillRect(x + 5, y, 2, 5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x, y + 3, 2, 7);
      ctx.fillRect(x + 10, y + 3, 2, 7);
    }

    function drawBaseTile(ctx, x, y) {
      // Pedestal.
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(x + 4, y + 24, 24, 6);
      // Eagle silhouette.
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 24);
      ctx.lineTo(x + 24, y + 24);
      ctx.lineTo(x + 16, y + 10);
      ctx.closePath();
      ctx.fill();
      // Flag pole and flag.
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(x + 15, y + 2, 2, 12);
      ctx.fillStyle = '#e04040';
      ctx.beginPath();
      ctx.moveTo(x + 17, y + 2);
      ctx.lineTo(x + 27, y + 6);
      ctx.lineTo(x + 17, y + 10);
      ctx.closePath();
      ctx.fill();
    }

    function drawTerrain(ctx, g) {
      for (let ty = 0; ty < ROWS; ty++) {
        for (let tx = 0; tx < COLS; tx++) {
          const v = g.grid[ty][tx];
          if (v === EMPTY || v === TREE) continue;
          const x = FX + tx * TILE;
          const y = FY + ty * TILE;
          if (v === BRICK) {
            ctx.fillStyle = '#b0512b';
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = '#7c3416';
            ctx.fillRect(x, y + 10, TILE, 2);
            ctx.fillRect(x, y + 21, TILE, 2);
            ctx.fillRect(x + 10, y, 2, 10);
            ctx.fillRect(x + 22, y + 12, 2, 9);
            ctx.fillRect(x + 10, y + 23, 2, 9);
          } else if (v === STEEL) {
            ctx.fillStyle = '#8f98a3';
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = '#c6cdd6';
            ctx.fillRect(x + 2, y + 2, TILE - 4, 4);
            ctx.fillRect(x + 2, y + 2, 4, TILE - 4);
            ctx.fillStyle = '#5c646e';
            ctx.fillRect(x + 2, y + TILE - 6, TILE - 4, 4);
            ctx.fillRect(x + TILE - 6, y + 2, 4, TILE - 4);
            ctx.fillStyle = '#aab2bc';
            ctx.fillRect(x + 10, y + 10, 12, 12);
          } else if (v === WATER) {
            ctx.fillStyle = '#123f7a';
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = '#4d86d8';
            const dx = ((g.frame / 12 + tx * 5) % 20) | 0;
            ctx.fillRect(x + 3 + dx, y + 9, 4, 2);
            ctx.fillRect(x + 3 + ((dx + 11) % 20), y + 21, 4, 2);
          } else if (v === BASE) {
            ctx.fillStyle = '#101418';
            ctx.fillRect(x, y, TILE, TILE);
            drawBaseTile(ctx, x, y);
          }
        }
      }
    }

    function drawTrees(ctx, g) {
      for (let ty = 0; ty < ROWS; ty++) {
        for (let tx = 0; tx < COLS; tx++) {
          if (g.grid[ty][tx] !== TREE) continue;
          const x = FX + tx * TILE;
          const y = FY + ty * TILE;
          ctx.fillStyle = '#1e7a34';
          ctx.beginPath();
          ctx.arc(x + 9, y + 9, 8, 0, Math.PI * 2);
          ctx.arc(x + 23, y + 9, 8, 0, Math.PI * 2);
          ctx.arc(x + 9, y + 23, 8, 0, Math.PI * 2);
          ctx.arc(x + 23, y + 23, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2fa04a';
          ctx.beginPath();
          ctx.arc(x + 12, y + 12, 4, 0, Math.PI * 2);
          ctx.arc(x + 22, y + 20, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawStar(ctx, s, frame) {
      if (s.t < 120 && (frame >> 2) % 2 === 0) return; // blink near expiry
      const cx = s.x + TS / 2;
      const cy = s.y + TS / 2;
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 10 : 4.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      // Column backdrop and separator.
      ctx.fillStyle = '#05070d';
      ctx.fillRect(HX - 4, 0, W - HX + 4, H);
      ctx.strokeStyle = 'rgba(120, 140, 170, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(HX - 4.5, 8);
      ctx.lineTo(HX - 4.5, H - 8);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.fillStyle = '#9fb3d1';

      // Remaining enemies: two glyphs per row.
      ctx.fillText(tk('enemies'), HX + 2, 20);
      const remain = Math.max(0, 10 - g.killed);
      for (let i = 0; i < remain; i++) {
        const col = i % 2;
        const row = (i / 2) | 0;
        drawEnemyGlyph(ctx, HX + 6 + col * 26, 30 + row * 17, '#c0c0c0');
      }

      // Lives.
      const ly = 30 + 5 * 17 + 12;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('lives'), HX + 2, ly);
      drawEnemyGlyph(ctx, HX + 4, ly + 8, '#3fae4e');
      ctx.fillStyle = '#e8eefc';
      ctx.fillText('×' + g.lives, HX + 20, ly + 14);

      // Stage.
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('level'), HX + 2, ly + 34);
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 12px "Courier New", monospace';
      ctx.fillText(String(g.level), HX + 2, ly + 48);

      // Score.
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('score'), HX + 2, ly + 70);
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(g.score).padStart(6, '0'), HX + 2, ly + 82);
    }

    function drawOverlayText(ctx, lines) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(FX, FY, FIELD, FIELD);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cx = FX + FIELD / 2;
      const cy = FY + FIELD / 2;
      for (const line of lines) {
        ctx.font = line.font;
        ctx.fillStyle = line.color;
        ctx.fillText(line.text, cx, line.y);
      }
      ctx.restore();
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);

      if (g.grid) {
        drawTerrain(ctx, g);
        for (const s of g.stars) drawStar(ctx, s, g.frame);
        // Player (blink while invulnerable).
        const p = g.player;
        if (p && g.state !== 'menu') {
          const blink = p.invuln > 0 && (g.frame >> 2) % 2 === 0;
          if (!blink) {
            drawTank(ctx, p.x, p.y, p.dir, '#3fae4e', '#2c7a36');
          }
          if (p.shield > 0) {
            ctx.strokeStyle = 'rgba(126, 200, 255, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.x + TS / 2, p.y + TS / 2, TS / 2 + 4, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        // Enemies (blink during spawn grace).
        for (const e of g.enemies) {
          if (e.spawnGrace > 0 && (g.frame >> 1) % 2 === 0) continue;
          let body = '#c0c0c0';
          let trim = '#8a8a8a';
          if (e.type === 'fast') {
            body = '#e0c040';
            trim = '#a08820';
          } else if (e.type === 'armor') {
            body = e.hp === 2 ? '#d07040' : '#70b0e0';
            trim = '#8a4a28';
          } else if (e.type === 'mortar') {
            body = '#7aa05a';
            trim = '#54703c';
          }
          drawTank(ctx, e.x, e.y, e.dir, body, trim);
        }
        // Bullets.
        ctx.fillStyle = '#ffffff';
        for (const b of g.pBullets) ctx.fillRect(b.x, b.y, 4, 4);
        for (const b of g.eBullets) {
          ctx.fillStyle = b.shell ? '#ffd23e' : '#ff8c42';
          const s = b.shell ? 6 : 4;
          ctx.fillRect(b.x - (b.shell ? 1 : 0), b.y - (b.shell ? 1 : 0), s, s);
        }
        // Trees hide tanks.
        drawTrees(ctx, g);
        drawHUD(ctx, g);
      }

      if (g.state === 'menu') {
        drawOverlayText(ctx, [
          {
            text: tk('title'),
            font: 'bold 34px "Courier New", monospace',
            color: '#8bff5e',
            y: FY + FIELD / 2 - 48,
          },
          {
            text: tk('controls'),
            font: '13px "Courier New", monospace',
            color: '#9fb3d1',
            y: FY + FIELD / 2 + 4,
          },
          {
            text: touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            font: 'bold 15px "Courier New", monospace',
            color: (g.frame >> 4) % 2 === 0 ? '#ffd23e' : '#8a6d1a',
            y: FY + FIELD / 2 + 48,
          },
        ]);
      } else if (g.state === 'gameover') {
        drawOverlayText(ctx, [
          {
            text: tk('gameOver'),
            font: 'bold 32px "Courier New", monospace',
            color: '#ff5555',
            y: FY + FIELD / 2 - 40,
          },
          {
            text: tk('score') + ' ' + g.score,
            font: 'bold 16px "Courier New", monospace',
            color: '#e8eefc',
            y: FY + FIELD / 2 + 4,
          },
          {
            text: touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            font: 'bold 14px "Courier New", monospace',
            color: (g.frame >> 4) % 2 === 0 ? '#ffd23e' : '#8a6d1a',
            y: FY + FIELD / 2 + 44,
          },
        ]);
      } else if (g.state === 'playing' && g.transition > 0) {
        drawOverlayText(ctx, [
          {
            text: tk('level') + ' ' + (g.level + 1),
            font: 'bold 30px "Courier New", monospace',
            color: '#8bff5e',
            y: FY + FIELD / 2,
          },
        ]);
      }
    }

    // ------------------------------------------------------------- component
    function BattleCityGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Bridge from the on-screen touch controls into the game state.
      const gameRef = useRef(null);
      // Touch device auto-detection: control bar + hint wording.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();
        gameRef.current = g;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let vw = 680;
        let vh = 480;

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          vw = rect.width > 0 ? Math.max(10, rect.width - 16) : 680;
          vh = rect.height > 0 ? Math.max(10, rect.height - 16) : 480;
          const scale = Math.min(vw / W, vh / H);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = `${Math.round(W * scale)}px`;
          canvas.style.height = `${Math.round(H * scale)}px`;
        };
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'Space') {
            g.fireQueued = true;
            return;
          }
          if (e.code === 'Enter') {
            g.pressedEnter = true;
            return;
          }
          const code = e.code;
          const i = g.dirOrder.indexOf(code);
          if (i >= 0) g.dirOrder.splice(i, 1);
          g.dirOrder.push(code);
        };
        const onKeyUp = (e) => {
          const i = g.dirOrder.indexOf(e.code);
          if (i >= 0) g.dirOrder.splice(i, 1);
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        // Touch: tapping the canvas starts from the menu / game-over
        // screens (same as Enter). During play the on-screen FIRE
        // button shoots, so canvas taps are ignored then.
        const onCanvasPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'gameover') {
            e.preventDefault();
            g.pressedEnter = true;
          }
        };
        canvas.addEventListener('pointerdown', onCanvasPointerDown);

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
          const scale = canvas.width / dpr / W;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        };
      }, []);

      // ◀ ▲ ▼ ▶ are tap buttons writing the same g.dirOrder codes the
      // keyboard pushes (Battle City steers by most-recent direction;
      // pointer capture keeps multi-finger presses independent). FIRE
      // taps do what Space does while playing and what Enter does on
      // the menu / game-over screens. Keyboard input is never gated.
      const dirProps = (keyCode) => ({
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
          const i = g.dirOrder.indexOf(keyCode);
          if (i >= 0) g.dirOrder.splice(i, 1);
          g.dirOrder.push(keyCode);
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (!g) return;
          const i = g.dirOrder.indexOf(keyCode);
          if (i >= 0) g.dirOrder.splice(i, 1);
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (!g) return;
          const i = g.dirOrder.indexOf(keyCode);
          if (i >= 0) g.dirOrder.splice(i, 1);
        },
      });
      const fireProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (!g) return;
          if (g.state === 'playing') g.fireQueued = true;
          else g.pressedEnter = true;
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
              padding: '10px 16px 6px',
              fontSize: 13,
              color: 'var(--text-secondary, #9aa4b2)',
              flex: '0 0 auto',
            },
          },
          touchUIFlag ? tk('controlsTouch') : tk('controls'),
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
            'aria-label': tk('title'),
            style: {
              display: 'block',
              background: '#000',
              borderRadius: 4,
              imageRendering: 'pixelated',
              // Touch-only: tap-to-start on the menu / game-over
              // screens; keep page gestures from double-tap-zooming.
              touchAction: 'manipulation',
            },
          }),
        ),
        // Touch-only control bar: ◀ ▲ ▼ ▶ movement taps + FIRE tap.
        // Hidden on desktop (arrows / WASD / Space / Enter remain the
        // only inputs there). Keyboard input is never gated.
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
                    ...dirProps('ArrowLeft'),
                    style: ctlBtnStyle,
                  },
                  '◀',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▲',
                    ...dirProps('ArrowUp'),
                    style: ctlBtnStyle,
                  },
                  '▲',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▼',
                    ...dirProps('ArrowDown'),
                    style: ctlBtnStyle,
                  },
                  '▼',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▶',
                    ...dirProps('ArrowRight'),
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
                    'aria-label': tk('fireBtn'),
                    ...fireProps,
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  tk('fireBtn'),
                ),
              ),
            )
          : null,
      );
    }

    function BattleCityIcon(props) {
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
          stroke: 'rgba(90, 220, 130, 0.45)',
          strokeWidth: 2,
        }),
        // Brick wall block.
        h('rect', { x: 38, y: 38, width: 20, height: 20, fill: '#b0512b' }),
        h('rect', { x: 38, y: 47, width: 20, height: 2, fill: '#7c3416' }),
        h('rect', { x: 47, y: 38, width: 2, height: 9, fill: '#7c3416' }),
        h('rect', { x: 43, y: 49, width: 2, height: 9, fill: '#7c3416' }),
        // Tank.
        h('rect', { x: 10, y: 16, width: 6, height: 26, fill: '#1d5c2e' }),
        h('rect', { x: 30, y: 16, width: 6, height: 26, fill: '#1d5c2e' }),
        h('rect', { x: 16, y: 20, width: 14, height: 18, fill: '#3fae4e' }),
        h('rect', { x: 21, y: 8, width: 4, height: 14, fill: '#8bff5e' }),
        h('rect', { x: 19, y: 24, width: 8, height: 8, fill: '#2c7a36' }),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'battle-city: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 41,
              locale: NS,
              label: () => t('panel.label'),
            },
            BattleCityIcon,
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
            BattleCityGame,
          ),
        );
      },
    };
  },
});