// Centipede — a client panel plugin: a canvas arcade classic presented as
// a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 39) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/centipede',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'centipede.panel';
    const PANEL_ID = 'centipede';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing; every key below exists in both dicts.
    const DICTS = {
      en: {
        'panel.label': 'Centipede',
        title: 'Centipede',
        controls: 'Move: arrows / WASD · Fire: Space · Start: Enter',
        controlsTouch: 'Hold ◀ ▲ ▼ ▶ to move · Tap FIRE to shoot / start',
        score: 'SCORE',
        lives: 'LIVES',
        level: 'LV',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP FIRE TO START',
        fireBtn: 'FIRE',
        gameOver: 'GAME OVER',
      },

      zh: {
        'panel.label': '蜈蚣',
        title: '蜈蚣',
        controls: '移动：方向键 / WASD · 射击：空格 · 开始：回车键',
        controlsTouch: '按住 ◀ ▲ ▼ ▶ 移动 · 点击「射击」射击或开始',
        score: '分数',
        lives: '生命',
        level: '关卡',
        pressStart: '按回车键开始',
        pressStartTouch: '点击「射击」开始',
        fireBtn: '射击',
        gameOver: '游戏结束',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect tablets/phones and show an on-screen
    // control bar (◀ ▲ ▼ ▶ movement holds writing the same g.held
    // codes the keyboard adds + a FIRE tap doing what Space/Enter do),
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
    // Board geometry. A 24x22 grid of 24px cells gives a 576x528
    // playfield; a 32px HUD strip sits above it on the same canvas.
    // ------------------------------------------------------------------
    const CELL = 24;
    const COLS = 24;
    const ROWS = 22;
    const HUD_H = 32;
    const W = COLS * CELL; // 576
    const H = HUD_H + ROWS * CELL; // 560

    // Tuning constants (px per 60 Hz simulation tick unless noted).
    const PLAYER_SPEED = 3.2;
    const PLAYER_R = 8;
    const BULLET_SPEED = 7.5;
    const BASE_SPEED = 1.6; // centipede speed at level 1
    const SPEEDUP = 1.15; // multiplicative speed-up per level
    const MAX_SPEED = 3.6;
    const SEGMENTS = 12;
    const SEG_R = 9;
    const SPIDER_R = 10;
    const FLEA_R = 6;
    const FLEA_SPEED = 2.6;
    const SPIDER_SPEED = 2.6;
    const START_LIVES = 3;
    const INVULN_TICKS = 120; // 2 s of blink invulnerability after a hit
    const BASE_MUSHROOMS = 30;
    const EXTRA_MUSHROOMS = 6; // regrown per level cleared

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }
    function rand(n) {
      return Math.floor(Math.random() * n);
    }

    // ------------------------------------------------------------------
    // Mushroom field. A boolean grid; mushrooms keep clear of the top two
    // rows (centipede entry lane) and the bottom two rows (player area).
    // ------------------------------------------------------------------
    function makeMushGrid() {
      const m = [];
      for (let r = 0; r < ROWS; r++) m.push(new Array(COLS).fill(false));
      return m;
    }

    function placeMushrooms(g, count) {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < 3000) {
        guard++;
        const c = rand(COLS);
        const r = 2 + rand(ROWS - 4);
        if (g.mush[r][c]) continue;
        g.mush[r][c] = true;
        placed++;
      }
    }

    // ------------------------------------------------------------------
    // Centipede chains. Each chain is a head plus body segments that
    // follow the head's exact path through a per-tick history buffer.
    // Segment spacing is `gap` ticks so the body sits ~CELL px apart.
    // The chain walks horizontally, dropping one cell at field edges and
    // at mushrooms (when the cell below is free, otherwise it reverses).
    // ------------------------------------------------------------------
    function gapFor(speed) {
      return Math.max(6, Math.round(CELL / speed));
    }

    function speedForLevel(level) {
      return Math.min(MAX_SPEED, BASE_SPEED * Math.pow(SPEEDUP, level - 1));
    }

    function syncSegments(ch) {
      const L = ch.history.length;
      for (let i = 0; i < ch.segments.length; i++) {
        const idx = L - 1 - i * ch.gap;
        const p = ch.history[idx >= 0 ? idx : 0];
        ch.segments[i].x = p.x;
        ch.segments[i].y = p.y;
      }
    }

    function spawnChain(g) {
      const gap = gapFor(g.speed);
      const headY = HUD_H + CELL / 2;
      const headX = -CELL * 0.6;
      // Pre-fill history so the whole body trails off-screen to the left.
      const need = (SEGMENTS - 1) * gap + 4;
      const history = [];
      for (let j = need; j >= 0; j--) {
        history.push({ x: headX - j * g.speed, y: headY });
      }
      const segments = [];
      for (let i = 0; i < SEGMENTS; i++) segments.push({ x: 0, y: 0 });
      const ch = {
        segments,
        dirX: 1,
        row: 0,
        dropping: false,
        dropRem: 0,
        history,
        gap,
      };
      syncSegments(ch);
      g.chains.push(ch);
    }

    function updateChain(g, ch) {
      const head = ch.segments[0];
      if (ch.dropping) {
        const step = Math.min(g.speed * 1.5, ch.dropRem);
        head.y += step;
        ch.dropRem -= step;
        if (ch.dropRem <= 0.001) {
          ch.dropping = false;
          head.y = HUD_H + ch.row * CELL + CELL / 2;
          ch.dirX = -ch.dirX;
        }
      } else {
        const nx = head.x + ch.dirX * g.speed;
        const lead = nx + ch.dirX * SEG_R;
        let blocked = false;
        if (ch.dirX > 0 ? lead > W - 2 : lead < 2) {
          blocked = true;
        } else {
          const col = Math.floor(lead / CELL);
          if (col >= 0 && col < COLS && g.mush[ch.row][col]) blocked = true;
        }
        if (blocked) {
          // Drop one row when possible, else reverse along the row.
          const headCol = clamp(Math.floor(head.x / CELL), 0, COLS - 1);
          const below = ch.row + 1;
          if (below < ROWS && !g.mush[below][headCol]) {
            ch.dropping = true;
            ch.dropRem = CELL;
            ch.row = below;
          } else {
            ch.dirX = -ch.dirX;
          }
        } else {
          head.x = nx;
        }
      }
      ch.history.push({ x: head.x, y: head.y });
      if (ch.history.length > 900) ch.history.splice(0, 450);
      syncSegments(ch);
    }

    // Shot segment k: score, leave a mushroom at its cell (body hits),
    // then split the chain — the front keeps the head, the tail becomes
    // a new chain whose head direction is derived from the path history.
    function hitSegment(g, ch, k) {
      const isHead = k === 0;
      g.score += isHead ? 300 : 100;
      if (!isHead) {
        const s = ch.segments[k];
        const c = clamp(Math.floor(s.x / CELL), 0, COLS - 1);
        const r = clamp(Math.floor((s.y - HUD_H) / CELL), 0, ROWS - 1);
        if (!g.mush[r][c]) g.mush[r][c] = true;
      }
      const front = ch.segments.slice(0, k);
      const back = ch.segments.slice(k + 1);
      const at = g.chains.indexOf(ch);
      if (at >= 0) g.chains.splice(at, 1);
      if (front.length) {
        g.chains.push({
          segments: front,
          dirX: ch.dirX,
          row: ch.row,
          dropping: ch.dropping,
          dropRem: ch.dropRem,
          history: ch.history,
          gap: ch.gap,
        });
      }
      if (back.length) {
        const keep = Math.max(
          2,
          ch.history.length - (k + 1) * ch.gap,
        );
        const Hp = ch.history.slice(0, keep);
        const last = Hp[Hp.length - 1];
        let dirX = 0;
        for (let j = Hp.length - 1; j >= 1; j--) {
          const dx = Hp[j].x - Hp[j - 1].x;
          if (Math.abs(dx) >= 0.05) {
            dirX = dx > 0 ? 1 : -1;
            break;
          }
        }
        if (!dirX) dirX = ch.dirX;
        g.chains.push({
          segments: back,
          dirX,
          row: clamp(Math.floor((last.y - HUD_H) / CELL), 0, ROWS - 1),
          dropping: false,
          dropRem: 0,
          history: Hp,
          gap: ch.gap,
        });
      }
    }

    // ------------------------------------------------------------------
    // Player: 8-way smooth movement with per-axis mushroom collision.
    // ------------------------------------------------------------------
    function hitsMushroom(g, x, y, r) {
      const c0 = clamp(Math.floor((x - r) / CELL), 0, COLS - 1);
      const c1 = clamp(Math.floor((x + r) / CELL), 0, COLS - 1);
      const r0 = clamp(Math.floor((y - r - HUD_H) / CELL), 0, ROWS - 1);
      const r1 = clamp(Math.floor((y + r - HUD_H) / CELL), 0, ROWS - 1);
      for (let rr = r0; rr <= r1; rr++) {
        for (let cc = c0; cc <= c1; cc++) {
          if (!g.mush[rr][cc]) continue;
          const rx = cc * CELL;
          const ry = HUD_H + rr * CELL;
          const nx = clamp(x, rx, rx + CELL);
          const ny = clamp(y, ry, ry + CELL);
          const dx = x - nx;
          const dy = y - ny;
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
      return false;
    }

    function updatePlayer(g) {
      const p = g.player;
      if (p.invuln > 0) p.invuln--;
      let dx = 0;
      let dy = 0;
      if (g.held.has('ArrowLeft') || g.held.has('KeyA')) dx -= 1;
      if (g.held.has('ArrowRight') || g.held.has('KeyD')) dx += 1;
      if (g.held.has('ArrowUp') || g.held.has('KeyW')) dy -= 1;
      if (g.held.has('ArrowDown') || g.held.has('KeyS')) dy += 1;
      if (dx !== 0 && dy !== 0) {
        dx *= 0.7071;
        dy *= 0.7071;
      }
      if (dx === 0 && dy === 0) return;
      const nx = clamp(
        p.x + dx * PLAYER_SPEED,
        PLAYER_R + 1,
        W - PLAYER_R - 1,
      );
      const ny = clamp(
        p.y + dy * PLAYER_SPEED,
        HUD_H + PLAYER_R + 1,
        H - PLAYER_R - 1,
      );
      if (!hitsMushroom(g, nx, p.y, PLAYER_R)) p.x = nx;
      if (!hitsMushroom(g, p.x, ny, PLAYER_R)) p.y = ny;
    }

    // ------------------------------------------------------------------
    // Bullet: one at a time, straight up. Mushroom 10, head 300, body
    // 100, spider 600, flea 5.
    // ------------------------------------------------------------------
    function updateBullet(g) {
      const b = g.bullet;
      if (!b) return;
      b.y -= BULLET_SPEED;
      if (b.y < HUD_H - 6) {
        g.bullet = null;
        return;
      }
      const col = Math.floor(b.x / CELL);
      const row = Math.floor((b.y - HUD_H) / CELL);
      if (
        row >= 0 &&
        row < ROWS &&
        col >= 0 &&
        col < COLS &&
        g.mush[row][col]
      ) {
        g.mush[row][col] = false;
        g.score += 10;
        g.bullet = null;
        return;
      }
      const hitR = SEG_R + 3;
      for (const ch of g.chains) {
        for (let i = 0; i < ch.segments.length; i++) {
          const s = ch.segments[i];
          const dx = s.x - b.x;
          const dy = s.y - b.y;
          if (dx * dx + dy * dy < hitR * hitR) {
            hitSegment(g, ch, i);
            g.bullet = null;
            return;
          }
        }
      }
      if (g.spider) {
        const dx = g.spider.x - b.x;
        const dy = g.spider.y - b.y;
        const r = SPIDER_R + 3;
        if (dx * dx + dy * dy < r * r) {
          g.score += 600;
          g.spider = null;
          g.bullet = null;
          return;
        }
      }
      if (g.flea) {
        const dx = g.flea.x - b.x;
        const dy = g.flea.y - b.y;
        const r = FLEA_R + 4;
        if (dx * dx + dy * dy < r * r) {
          g.score += 5;
          g.flea = null;
          g.bullet = null;
        }
      }
    }

    // ------------------------------------------------------------------
    // Spider: hops around the lower ninth of the field for ~10 s.
    // Flea: drops straight down one column, eating the first mushroom
    // cell it passes through.
    // ------------------------------------------------------------------
    function spiderTop() {
      return HUD_H + (ROWS - 9) * CELL;
    }

    function updateSpider(g) {
      if (!g.spider) {
        g.spiderTimer--;
        if (g.spiderTimer <= 0) {
          const top = spiderTop();
          g.spider = {
            x: Math.random() < 0.5 ? -14 : W + 14,
            y: top + Math.random() * (H - 12 - top),
            tx: 0,
            ty: 0,
            hopIn: 0,
            life: 600,
          };
          g.spiderTimer = 480 + rand(360);
        }
        return;
      }
      const sp = g.spider;
      sp.life--;
      if (sp.life <= 0) {
        g.spider = null;
        return;
      }
      sp.hopIn--;
      if (sp.hopIn <= 0) {
        const top = spiderTop();
        sp.tx = 16 + Math.random() * (W - 32);
        sp.ty = top + Math.random() * (H - 12 - top);
        sp.hopIn = 40 + rand(40);
      }
      const dx = sp.tx - sp.x;
      const dy = sp.ty - sp.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 3) {
        const v = Math.min(SPIDER_SPEED, d);
        sp.x += (dx / d) * v;
        sp.y += (dy / d) * v;
      }
    }

    function updateFlea(g) {
      if (!g.flea) {
        g.fleaTimer--;
        if (g.fleaTimer <= 0) {
          const col = rand(COLS);
          g.flea = { x: col * CELL + CELL / 2, y: HUD_H - 6, col };
          g.fleaTimer = 540 + rand(420);
        }
        return;
      }
      const f = g.flea;
      f.y += FLEA_SPEED;
      const row = Math.floor((f.y - HUD_H) / CELL);
      if (row >= 0 && row < ROWS && g.mush[row][f.col]) {
        g.mush[row][f.col] = false;
      }
      if (f.y > H + 8) g.flea = null;
    }

    // ------------------------------------------------------------------
    // Lives, level progression and the per-tick update.
    // ------------------------------------------------------------------
    function loseLife(g) {
      g.lives--;
      g.bullet = null;
      if (g.lives <= 0) {
        g.state = 'gameover';
        return;
      }
      g.player.x = W / 2;
      g.player.y = H - CELL / 2 - 2;
      g.player.invuln = INVULN_TICKS;
    }

    function checkPlayerHits(g) {
      const p = g.player;
      if (p.invuln > 0) return;
      const segR = SEG_R + PLAYER_R - 2;
      for (const ch of g.chains) {
        let hit = false;
        for (const s of ch.segments) {
          const dx = s.x - p.x;
          const dy = s.y - p.y;
          if (dx * dx + dy * dy < segR * segR) {
            hit = true;
            break;
          }
        }
        if (hit) {
          loseLife(g);
          return;
        }
      }
      if (g.spider) {
        const dx = g.spider.x - p.x;
        const dy = g.spider.y - p.y;
        const r = SPIDER_R + PLAYER_R - 2;
        if (dx * dx + dy * dy < r * r) loseLife(g);
      }
    }

    function levelUp(g) {
      g.level++;
      g.speed = speedForLevel(g.level);
      placeMushrooms(g, EXTRA_MUSHROOMS);
      g.spider = null;
      g.spiderTimer = 300 + rand(300);
      g.flea = null;
      g.fleaTimer = 420 + rand(360);
      spawnChain(g);
    }

    function createGame() {
      const g = {
        state: 'menu',
        frame: 0,
        score: 0,
        level: 1,
        lives: START_LIVES,
        speed: BASE_SPEED,
        mush: makeMushGrid(),
        player: { x: W / 2, y: H - CELL / 2 - 2, invuln: 0 },
        held: new Set(),
        pressed: { enter: false, fire: false },
        bullet: null,
        chains: [],
        spider: null,
        spiderTimer: 480,
        flea: null,
        fleaTimer: 600,
      };
      placeMushrooms(g, BASE_MUSHROOMS);
      return g;
    }

    function startGame(g) {
      g.state = 'playing';
      g.frame = 0;
      g.score = 0;
      g.level = 1;
      g.lives = START_LIVES;
      g.speed = BASE_SPEED;
      g.mush = makeMushGrid();
      placeMushrooms(g, BASE_MUSHROOMS);
      g.player.x = W / 2;
      g.player.y = H - CELL / 2 - 2;
      g.player.invuln = 0;
      g.held.clear();
      g.pressed.enter = false;
      g.pressed.fire = false;
      g.bullet = null;
      g.chains = [];
      spawnChain(g);
      g.spider = null;
      g.spiderTimer = 480 + rand(360);
      g.flea = null;
      g.fleaTimer = 540 + rand(420);
    }

    function update(g) {
      g.frame++;
      if (g.state === 'menu') {
        if (g.pressed.enter) startGame(g);
      } else if (g.state === 'playing') {
        updatePlayer(g);
        if (g.pressed.fire && !g.bullet) {
          g.bullet = { x: g.player.x, y: g.player.y - PLAYER_R - 3 };
        }
        updateBullet(g);
        for (const ch of g.chains) updateChain(g, ch);
        updateSpider(g);
        updateFlea(g);
        checkPlayerHits(g);
        if (g.state === 'playing' && g.chains.length === 0) levelUp(g);
      } else if (g.state === 'gameover') {
        if (g.pressed.enter) startGame(g);
      }
      g.pressed.enter = false;
      g.pressed.fire = false;
    }

    // ------------------------------------------------------------------
    // Rendering: neon-on-dark retro canvas 2D.
    // ------------------------------------------------------------------
    function drawMushroom(ctx, cx, cy) {
      ctx.fillStyle = '#2dd4a7';
      ctx.fillRect(cx - 3, cy - 1, 6, 11);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy - 1,
        CELL / 2 - 3,
        CELL / 2 - 6,
        0,
        Math.PI,
        Math.PI * 2,
      );
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 4, cy - 4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawField(ctx, g) {
      ctx.fillStyle = '#0d0716';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.strokeStyle = 'rgba(150, 120, 200, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < COLS; c++) {
        ctx.moveTo(c * CELL + 0.5, HUD_H);
        ctx.lineTo(c * CELL + 0.5, H);
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.moveTo(0, HUD_H + r * CELL + 0.5);
        ctx.lineTo(W, HUD_H + r * CELL + 0.5);
      }
      ctx.stroke();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g.mush[r][c]) {
            drawMushroom(
              ctx,
              c * CELL + CELL / 2,
              HUD_H + r * CELL + CELL / 2,
            );
          }
        }
      }
      ctx.strokeStyle = 'rgba(120, 230, 150, 0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);
    }

    function drawChains(ctx, g) {
      for (const ch of g.chains) {
        for (let i = ch.segments.length - 1; i >= 1; i--) {
          const s = ch.segments[i];
          ctx.fillStyle = i % 2 === 1 ? '#2ee06a' : '#1fa855';
          ctx.beginPath();
          ctx.arc(s.x, s.y, SEG_R - 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        const head = ch.segments[0];
        ctx.fillStyle = '#8bff5e';
        ctx.beginPath();
        ctx.arc(head.x, head.y, SEG_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#08210f';
        const ex = head.x + ch.dirX * 3;
        ctx.beginPath();
        ctx.arc(ex - 3.5, head.y - 3, 1.8, 0, Math.PI * 2);
        ctx.arc(ex + 3.5, head.y - 3, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawPlayer(ctx, g) {
      const p = g.player;
      if (p.invuln > 0 && (g.frame >> 3) % 2 === 1) return;
      ctx.fillStyle = '#4de8ff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_R - 2);
      ctx.lineTo(p.x + PLAYER_R, p.y);
      ctx.lineTo(p.x, p.y + PLAYER_R + 2);
      ctx.lineTo(p.x - PLAYER_R, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 4);
      ctx.lineTo(p.x + 3, p.y);
      ctx.lineTo(p.x, p.y + 4);
      ctx.lineTo(p.x - 3, p.y);
      ctx.closePath();
      ctx.fill();
    }

    function drawBullet(ctx, g) {
      if (!g.bullet) return;
      const b = g.bullet;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(b.x - 2.5, b.y - 6, 5, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(b.x - 1.5, b.y - 5, 3, 10);
    }

    function drawSpider(ctx, g) {
      const sp = g.spider;
      if (!sp) return;
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(sp.x - 5, sp.y + i * 4);
        ctx.lineTo(sp.x - 12, sp.y + i * 6 - 3);
        ctx.moveTo(sp.x + 5, sp.y + i * 4);
        ctx.lineTo(sp.x + 12, sp.y + i * 6 - 3);
      }
      ctx.stroke();
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5555';
      ctx.beginPath();
      ctx.arc(sp.x - 3, sp.y - 2, 1.5, 0, Math.PI * 2);
      ctx.arc(sp.x + 3, sp.y - 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawFlea(ctx, g) {
      const f = g.flea;
      if (!f) return;
      ctx.fillStyle = 'rgba(255, 210, 62, 0.35)';
      ctx.fillRect(f.x - 1.5, f.y - 16, 3, 8);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 7);
      ctx.lineTo(f.x + 5, f.y);
      ctx.lineTo(f.x, f.y + 7);
      ctx.lineTo(f.x - 5, f.y);
      ctx.closePath();
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#050308';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 230, 150, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(
        tk('score') + ' ' + String(g.score).padStart(6, '0'),
        10,
        cy,
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('level') + ' ' + g.level, W / 2, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#4de8ff';
      ctx.fillText(tk('lives'), W - 64, cy);
      for (let i = 0; i < g.lives; i++) {
        const x = W - 50 + i * 15;
        ctx.beginPath();
        ctx.moveTo(x, cy - 5);
        ctx.lineTo(x + 5, cy);
        ctx.lineTo(x, cy + 5);
        ctx.lineTo(x - 5, cy);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(6, 3, 12, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, HUD_H + 150);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillText(tk('controls'), W / 2, HUD_H + 195);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 250,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(6, 3, 12, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 130);
      ctx.fillStyle = '#e8ecf4';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + g.score, W / 2, HUD_H + 175);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 225,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      drawField(ctx, g);
      drawFlea(ctx, g);
      drawChains(ctx, g);
      drawSpider(ctx, g);
      drawBullet(ctx, g);
      drawPlayer(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a segmented worm and
    // mushroom dots.
    // ------------------------------------------------------------------
    function CentipedeIcon(props) {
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
          stroke: 'rgba(90, 220, 140, 0.45)',
          strokeWidth: 2,
        }),
        h('circle', { cx: 12, cy: 40, r: 5, fill: '#22b856' }),
        h('circle', { cx: 21, cy: 40, r: 5, fill: '#2ee06a' }),
        h('circle', { cx: 30, cy: 40, r: 5, fill: '#22b856' }),
        h('circle', { cx: 39, cy: 40, r: 5, fill: '#2ee06a' }),
        h('circle', { cx: 48, cy: 40, r: 6, fill: '#8bff5e' }),
        h('circle', { cx: 46, cy: 38, r: 1.5, fill: '#0b1020' }),
        h('circle', { cx: 50.5, cy: 38, r: 1.5, fill: '#0b1020' }),
        h('circle', { cx: 16, cy: 16, r: 4.5, fill: '#f472b6' }),
        h('circle', {
          cx: 14.5,
          cy: 14.5,
          r: 1.3,
          fill: 'rgba(255, 255, 255, 0.8)',
        }),
        h('circle', { cx: 32, cy: 12, r: 4, fill: '#2dd4a7' }),
        h('circle', { cx: 48, cy: 17, r: 4.5, fill: '#f472b6' }),
        h('circle', {
          cx: 46.5,
          cy: 15.5,
          r: 1.3,
          fill: 'rgba(255, 255, 255, 0.8)',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function CentipedeGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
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

        // Keyboard input: arrows / WASD move (held), Space fires (one
        // shot per press), Enter starts / restarts. Only game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const MOVE_CODES = new Set([
          'ArrowUp',
          'KeyW',
          'ArrowDown',
          'KeyS',
          'ArrowLeft',
          'KeyA',
          'ArrowRight',
          'KeyD',
        ]);
        const GAME_KEYS = new Set([...MOVE_CODES, 'Enter', 'Space']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          g.held.add(e.code);
          if (e.repeat) return;
          if (e.code === 'Enter') g.pressed.enter = true;
          else if (e.code === 'Space') g.pressed.fire = true;
        };
        const onKeyUp = (e) => {
          g.held.delete(e.code);
        };
        const onBlur = () => {
          g.held.clear();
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
          vw = 680;
          vh = 480;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
        // Touch: tapping the canvas starts from the menu / game-over
        // screens (same as Enter). During play the on-screen FIRE
        // button shoots, so canvas taps are ignored then.
        const onCanvasPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'gameover') {
            e.preventDefault();
            g.pressed.enter = true;
          }
        };
        canvas.addEventListener('pointerdown', onCanvasPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onBlur);
          canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        };
      }, []);

      // ◀ ▲ ▼ ▶ are hold buttons adding/removing the same g.held codes
      // the keyboard adds/removes (pointer capture keeps the hold alive
      // when a finger slides off). FIRE taps do what Space does while
      // playing and what Enter does on the menu / game-over screens.
      // Keyboard input is never gated.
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
          if (g) g.held.add(keyCode);
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.held.delete(keyCode);
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.held.delete(keyCode);
        },
      });
      const fireProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (!g) return;
          if (g.state === 'playing') g.pressed.fire = true;
          else g.pressed.enter = true;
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
              background: '#000',
              borderRadius: 4,
              // Touch-only: tap-to-start on the menu / game-over
              // screens; keep page gestures from double-tap-zooming.
              touchAction: 'manipulation',
            },
          }),
        ),
        // Touch-only control bar: ◀ ▲ ▼ ▶ movement holds + FIRE tap.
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
                    'aria-label': t('fireBtn'),
                    ...fireProps,
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  t('fireBtn'),
                ),
              ),
            )
          : null,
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
          'centipede: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 39,
              locale: NS,
              label: () => t('panel.label'),
            },
            CentipedeIcon,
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
            CentipedeGame,
          ),
        );
      },
    };
  },
});