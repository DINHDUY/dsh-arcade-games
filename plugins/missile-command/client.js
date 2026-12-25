// Missile Command — a client panel plugin: the canvas base-defense classic
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle is a
// stub. Left-nav entry (sidebar.panellist, order 38) plus a main-area panel
// page.
window.__ModuleLoader__.load({
  id: '@local/missile-command',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'missile-command.panel';
    const PANEL_ID = 'missile-command';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales keep identical key sets.
    const DICTS = {
      en: {
        'panel.label': 'Missile Command',
        title: 'Missile Command',
        controls: 'Click / tap: fire interceptor',
        score: 'SCORE',
        wave: 'WAVE',
        cities: 'CITIES',
        gameOver: 'GAME OVER',
        pressStart: 'CLICK TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '导弹指挥',
        title: '导弹指挥',
        controls: '点击 / 触摸：发射拦截导弹',
        score: '分数',
        wave: '波次',
        cities: '城市',
        gameOver: '游戏结束',
        pressStart: '点击开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: the game is already pointer-native (tap fires an
    // interceptor at the tapped point; each finger is its own
    // pointerdown, so multi-touch works). The wave adds device
    // auto-detection only to switch the start prompt wording
    // ("TAP TO START" instead of "CLICK TO START") on tablets/phones.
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
    // World geometry (logical canvas units).
    // ------------------------------------------------------------------
    const W = 720;
    const H = 480;
    const HUD_H = 30;
    const GROUND_Y = H - 30; // cities and silos stand on the ground line
    const CITY_R = 13;
    const CITY_XS = [120, 205, 290, 430, 515, 600];
    const SILO_XS = [36, 360, 684];
    const SILO_AMMO = 10;
    const INTERCEPTOR_SPEED = 9; // px per frame
    const BLAST_R = 48;
    const BLAST_FRAMES = 30;
    const POINTS_INTERCEPT = 25;
    const POINTS_BOMBER = 200;
    const POINTS_CITY_BONUS = 100;

    // A handful of fixed stars so the sky is not perfectly flat.
    const STARS = [];
    for (let i = 0; i < 34; i++) {
      STARS.push({
        x: (i * 197 + 53) % W,
        y: HUD_H + 8 + ((i * 89 + 31) % (GROUND_Y - HUD_H - 40)),
        r: 0.6 + ((i * 7) % 10) / 12,
      });
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // 'menu' | 'playing' | 'gameover'
        frame: 0,
        score: 0,
        wave: 0,
        cities: [],
        silos: [],
        enemies: [],
        interceptors: [],
        explosions: [],
        bombers: [],
        bombs: [],
        toSpawn: 0,
        spawnTimer: 0,
        spawnInterval: 60,
        enemySpeed: 1,
        mirvEnabled: false,
        bombersToSpawn: 0,
        waveClearTimer: 0,
      };
      resetWorld(g);
      return g;
    }

    function resetWorld(g) {
      g.cities = CITY_XS.map((x) => ({ x, alive: true }));
      g.silos = SILO_XS.map((x) => ({ x, ammo: SILO_AMMO, alive: true }));
      g.enemies = [];
      g.interceptors = [];
      g.explosions = [];
      g.bombers = [];
      g.bombs = [];
      g.score = 0;
      g.wave = 0;
      g.waveClearTimer = 0;
      g.toSpawn = 0;
      g.bombersToSpawn = 0;
    }

    function startGame(g) {
      resetWorld(g);
      g.state = 'playing';
      startWave(g);
    }

    function startWave(g) {
      g.wave++;
      g.toSpawn = 8 + g.wave * 4;
      g.spawnInterval = Math.max(18, 64 - g.wave * 7);
      g.spawnTimer = 50;
      g.enemySpeed = 1 + g.wave * 0.22;
      g.mirvEnabled = g.wave >= 3;
      g.bombersToSpawn = g.wave >= 2 ? Math.min(3, Math.floor(g.wave / 2)) : 0;
    }

    function citiesAlive(g) {
      let n = 0;
      for (const c of g.cities) if (c.alive) n++;
      return n;
    }

    function checkGameOver(g) {
      if (citiesAlive(g) === 0) g.state = 'gameover';
    }

    // Every surviving city and silo is a legitimate enemy target.
    function pickTarget(g) {
      const list = [];
      for (const c of g.cities) {
        if (c.alive) list.push({ x: c.x, y: GROUND_Y, kind: 'city', ref: c });
      }
      for (const s of g.silos) {
        if (s.alive) list.push({ x: s.x, y: GROUND_Y, kind: 'silo', ref: s });
      }
      if (!list.length) return null;
      return list[Math.floor(Math.random() * list.length)];
    }

    function makeEnemy(g, x0, y0, target, speed, mirv) {
      // Slight angular wobble around the direct heading.
      const dx = target.x - x0;
      const dy = target.y - y0;
      const wobble = (Math.random() - 0.5) * 0.35;
      const cos = Math.cos(wobble);
      const sin = Math.sin(wobble);
      const ndx = dx * cos - dy * sin;
      const ndy = dx * sin + dy * cos;
      const len = Math.hypot(ndx, ndy) || 1;
      return {
        x: x0,
        y: y0,
        vx: (ndx / len) * speed,
        vy: (ndy / len) * speed,
        target,
        trail: [{ x: x0, y: y0 }],
        mirv,
        mirvY: y0 + (target.y - y0) * 0.4,
        dead: false,
      };
    }

    function spawnEnemy(g) {
      const target = pickTarget(g);
      if (!target) return;
      const speed = g.enemySpeed * (0.85 + Math.random() * 0.3);
      const x0 = 20 + Math.random() * (W - 40);
      const mirv = g.mirvEnabled && Math.random() < 0.3;
      g.enemies.push(makeEnemy(g, x0, HUD_H + 2, target, speed, mirv));
    }

    // ------------------------------------------------------------------
    // Player interceptors.
    // ------------------------------------------------------------------
    function fireAt(g, lx, ly) {
      // Nearest surviving silo with ammo left.
      let best = null;
      let bestD = Infinity;
      for (const s of g.silos) {
        if (!s.alive || s.ammo <= 0) continue;
        const d = Math.abs(s.x - lx);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      if (!best) return;
      best.ammo--;
      const tx = Math.max(6, Math.min(W - 6, lx));
      const ty = Math.max(HUD_H + 6, Math.min(GROUND_Y - 4, ly));
      const sx = best.x;
      const sy = GROUND_Y - 14;
      const dx = tx - sx;
      const dy = ty - sy;
      const len = Math.hypot(dx, dy) || 1;
      g.interceptors.push({
        x: sx,
        y: sy,
        vx: (dx / len) * INTERCEPTOR_SPEED,
        vy: (dy / len) * INTERCEPTOR_SPEED,
        tx,
        ty,
        trail: [{ x: sx, y: sy }],
        dead: false,
      });
    }

    function updateInterceptor(g, m) {
      m.x += m.vx;
      m.y += m.vy;
      m.trail.push({ x: m.x, y: m.y });
      if (m.trail.length > 10) m.trail.shift();
      const d = Math.hypot(m.tx - m.x, m.ty - m.y);
      if (d <= INTERCEPTOR_SPEED + 1) {
        m.dead = true;
        addExplosion(g, m.tx, m.ty, 'player', BLAST_R, BLAST_FRAMES);
      }
    }

    // ------------------------------------------------------------------
    // Explosions: player blasts grow to full radius over their lifetime and
    // keep destroying anything caught inside; enemy blasts are decorative.
    // ------------------------------------------------------------------
    function addExplosion(g, x, y, kind, radius, frames) {
      g.explosions.push({
        x,
        y,
        kind, // 'player' | 'enemy'
        age: 0,
        max: frames || BLAST_FRAMES,
        radius: radius || BLAST_R,
        dead: false,
      });
    }

    function blastRadius(ex) {
      return ex.radius * Math.min(1, ex.age / (ex.max * 0.5));
    }

    function updateExplosion(g, ex) {
      ex.age++;
      if (ex.age > ex.max) {
        ex.dead = true;
        return;
      }
      if (ex.kind !== 'player') return;
      const r = blastRadius(ex);
      for (const e of g.enemies) {
        if (!e.dead && Math.hypot(e.x - ex.x, e.y - ex.y) <= r) {
          e.dead = true;
          g.score += POINTS_INTERCEPT;
          addExplosion(g, e.x, e.y, 'enemy', 20, 18);
        }
      }
      for (const b of g.bombers) {
        if (!b.dead && Math.hypot(b.x - ex.x, b.y - ex.y) <= r + 14) {
          b.dead = true;
          g.score += POINTS_BOMBER;
          addExplosion(g, b.x, b.y, 'enemy', 30, 24);
        }
      }
      for (const bomb of g.bombs) {
        if (!bomb.dead && Math.hypot(bomb.x - ex.x, bomb.y - ex.y) <= r) {
          bomb.dead = true;
          addExplosion(g, bomb.x, bomb.y, 'enemy', 14, 14);
        }
      }
    }

    // ------------------------------------------------------------------
    // Enemy missiles.
    // ------------------------------------------------------------------
    function updateEnemy(g, e) {
      e.x += e.vx;
      e.y += e.vy;
      e.trail.push({ x: e.x, y: e.y });
      if (e.trail.length > 16) e.trail.shift();

      // MIRV: split once after ~40% of the fall.
      if (e.mirv && e.y >= e.mirvY) {
        e.dead = true;
        const n = 2 + Math.floor(Math.random() * 2); // 2 or 3 fragments
        for (let i = 0; i < n; i++) {
          const t = pickTarget(g);
          if (!t) break;
          const speed = g.enemySpeed * (0.9 + Math.random() * 0.4);
          g.enemies.push(
            makeEnemy(g, e.x, e.y, t, speed, false),
          );
        }
        return;
      }

      // Reached the ground band: detonate on the targeted structure.
      if (e.y >= GROUND_Y - 12) {
        e.dead = true;
        const t = e.target;
        let hit = false;
        if (t && t.ref.alive && Math.abs(e.x - t.x) < 34) {
          t.ref.alive = false;
          hit = true;
        }
        addExplosion(
          g,
          e.x,
          Math.min(e.y, GROUND_Y - 2),
          'enemy',
          hit ? 32 : 18,
          hit ? 26 : 16,
        );
        if (hit) checkGameOver(g);
      }
    }

    // ------------------------------------------------------------------
    // Bombers and their bombs.
    // ------------------------------------------------------------------
    function spawnBomber(g) {
      const fromLeft = Math.random() < 0.5;
      g.bombers.push({
        x: fromLeft ? -30 : W + 30,
        y: HUD_H + 60 + Math.random() * 90,
        vx: (fromLeft ? 1 : -1) * (1.3 + g.wave * 0.12),
        dropTimer: 30,
        dead: false,
      });
    }

    function updateBomber(g, b) {
      b.x += b.vx;
      if ((b.vx > 0 && b.x > W + 30) || (b.vx < 0 && b.x < -30)) {
        b.dead = true;
        return;
      }
      b.dropTimer--;
      if (b.dropTimer <= 0 && b.x > 30 && b.x < W - 30) {
        b.dropTimer = 34 + Math.floor(Math.random() * 30);
        g.bombs.push({
          x: b.x,
          y: b.y + 8,
          vx: b.vx * 0.35,
          vy: 2.2 + g.wave * 0.1,
          dead: false,
        });
      }
    }

    function updateBomb(g, bomb) {
      bomb.x += bomb.vx;
      bomb.y += bomb.vy;
      if (bomb.y >= GROUND_Y - 4) {
        bomb.dead = true;
        let hit = false;
        for (const c of g.cities) {
          if (c.alive && Math.abs(bomb.x - c.x) < CITY_R + 6) {
            c.alive = false;
            hit = true;
            break;
          }
        }
        addExplosion(g, bomb.x, GROUND_Y - 2, 'enemy', hit ? 30 : 16, 20);
        if (hit) checkGameOver(g);
      }
    }

    // ------------------------------------------------------------------
    // Step.
    // ------------------------------------------------------------------
    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;

      if (g.waveClearTimer > 0) {
        g.waveClearTimer--;
        if (g.waveClearTimer === 0) startWave(g);
      } else {
        if (g.toSpawn > 0) {
          g.spawnTimer--;
          if (g.spawnTimer <= 0) {
            g.spawnTimer = g.spawnInterval;
            g.toSpawn--;
            spawnEnemy(g);
          }
        }
        if (
          g.bombersToSpawn > 0 &&
          g.bombers.length === 0 &&
          g.frame % 240 === 0
        ) {
          g.bombersToSpawn--;
          spawnBomber(g);
        }
      }

      for (const e of g.enemies) updateEnemy(g, e);
      for (const m of g.interceptors) updateInterceptor(g, m);
      for (const ex of g.explosions) updateExplosion(g, ex);
      for (const b of g.bombers) updateBomber(g, b);
      for (const bomb of g.bombs) updateBomb(g, bomb);

      g.enemies = g.enemies.filter((e) => !e.dead);
      g.interceptors = g.interceptors.filter((m) => !m.dead);
      g.explosions = g.explosions.filter((ex) => !ex.dead);
      g.bombers = g.bombers.filter((b) => !b.dead);
      g.bombs = g.bombs.filter((bomb) => !bomb.dead);

      // Wave cleared once everything scheduled has spawned and resolved.
      if (
        g.state === 'playing' &&
        g.waveClearTimer === 0 &&
        g.toSpawn === 0 &&
        g.enemies.length === 0 &&
        g.bombers.length === 0 &&
        g.bombs.length === 0
      ) {
        g.score += citiesAlive(g) * POINTS_CITY_BONUS;
        g.waveClearTimer = 110;
      }
    }

    // ------------------------------------------------------------------
    // Drawing helpers.
    // ------------------------------------------------------------------
    function drawTrail(ctx, trail, red, green, blue) {
      if (trail.length < 2) return;
      ctx.lineWidth = 1.5;
      for (let i = 1; i < trail.length; i++) {
        const a = 0.12 + 0.7 * (i / trail.length);
        ctx.strokeStyle =
          'rgba(' +
          red +
          ',' +
          green +
          ',' +
          blue +
          ',' +
          a.toFixed(2) +
          ')';
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }

    function drawCity(ctx, c) {
      if (!c.alive) {
        // Rubble.
        ctx.fillStyle = '#2a3550';
        ctx.fillRect(c.x - 10, GROUND_Y - 4, 6, 4);
        ctx.fillRect(c.x - 2, GROUND_Y - 6, 5, 6);
        ctx.fillRect(c.x + 5, GROUND_Y - 3, 6, 3);
        return;
      }
      ctx.fillStyle = '#3aa0ff';
      ctx.beginPath();
      ctx.arc(c.x, GROUND_Y, CITY_R, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(c.x - 4, GROUND_Y - 3, 4, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(c.x - 2, GROUND_Y - 8, 4, 8);
    }

    function drawSilo(ctx, s) {
      if (!s.alive) {
        ctx.fillStyle = '#2a3550';
        ctx.fillRect(s.x - 7, GROUND_Y - 3, 5, 3);
        ctx.fillRect(s.x + 2, GROUND_Y - 5, 5, 5);
        return;
      }
      ctx.fillStyle = '#9fb3d1';
      ctx.beginPath();
      ctx.moveTo(s.x - 9, GROUND_Y);
      ctx.lineTo(s.x + 9, GROUND_Y);
      ctx.lineTo(s.x, GROUND_Y - 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7ec8ff';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(s.ammo), s.x, GROUND_Y - 20);
    }

    function drawBomber(ctx, b) {
      const dir = b.vx >= 0 ? 1 : -1;
      ctx.fillStyle = '#ff9d3a';
      ctx.beginPath();
      ctx.moveTo(b.x - 14 * dir, b.y);
      ctx.lineTo(b.x + 14 * dir, b.y - 4);
      ctx.lineTo(b.x + 14 * dir, b.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(b.x - 2, b.y - 10, 5, 20);
      ctx.fillRect(b.x - 13 * dir, b.y - 6, 4 * dir, 4);
    }

    function drawExplosion(ctx, ex) {
      const p = ex.age / ex.max;
      const r = Math.max(1, blastRadius(ex));
      const alpha = Math.max(0, 1 - p);
      if (ex.kind === 'player') {
        ctx.strokeStyle = 'rgba(80, 220, 255, ' + alpha.toFixed(2) + ')';
      } else {
        ctx.strokeStyle =
          'rgba(255, ' +
          Math.floor(150 - 90 * p) +
          ', 60, ' +
          alpha.toFixed(2) +
          ')';
      }
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (alpha * 0.45).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#050810';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      const midY = HUD_H / 2;

      // Score (left).
      ctx.fillStyle = '#8fa3c8';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(tk('score'), 12, midY);
      ctx.fillStyle = '#e8f1ff';
      ctx.font = 'bold 14px ui-monospace, monospace';
      ctx.fillText(String(g.score), 70, midY);

      // Wave (center).
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8fa3c8';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillText(tk('wave'), W / 2 - 16, midY);
      ctx.fillStyle = '#e8f1ff';
      ctx.font = 'bold 14px ui-monospace, monospace';
      ctx.fillText(String(g.wave), W / 2 + 16, midY);

      // Cities remaining (right): label plus one small dome icon per city.
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8fa3c8';
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillText(tk('cities'), W - 12 - 6 * 14, midY);
      for (let i = 0; i < g.cities.length; i++) {
        const c = g.cities[i];
        const cx = W - 12 - (g.cities.length - i) * 14 + 7;
        if (c.alive) {
          ctx.fillStyle = '#3aa0ff';
          ctx.beginPath();
          ctx.arc(cx, midY + 4, 5, Math.PI, 0);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(140, 160, 200, 0.5)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, midY + 4, 5, Math.PI, 0);
          ctx.stroke();
        }
      }
      ctx.textBaseline = 'alphabetic';
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawOverlayText(ctx, g, lines) {
      ctx.fillStyle = 'rgba(4, 8, 20, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let y = H / 2 - (lines.length - 1) * 16;
      for (const line of lines) {
        ctx.fillStyle = line.color;
        ctx.font = line.font;
        ctx.fillText(line.text, W / 2, y);
        y += line.gap || 32;
      }
      ctx.textBaseline = 'alphabetic';
    }

    function draw(ctx, g) {
      // Night sky.
      ctx.fillStyle = '#081026';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(200, 220, 255, 0.5)';
      for (const s of STARS) {
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }

      // Ground strip and line.
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y + 0.5);
      ctx.lineTo(W, GROUND_Y + 0.5);
      ctx.stroke();

      // Trails first, then entities, then explosions on top.
      for (const e of g.enemies) drawTrail(ctx, e.trail, 255, 140, 120);
      for (const m of g.interceptors) drawTrail(ctx, m.trail, 80, 220, 255);

      for (const c of g.cities) drawCity(ctx, c);
      for (const s of g.silos) drawSilo(ctx, s);
      for (const b of g.bombers) drawBomber(ctx, b);
      ctx.fillStyle = '#ffb03a';
      for (const bomb of g.bombs) {
        ctx.fillRect(bomb.x - 1.5, bomb.y - 4, 3, 8);
      }
      for (const e of g.enemies) {
        ctx.fillStyle = '#ff6a5e';
        ctx.beginPath();
        ctx.arc(e.x, e.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const m of g.interceptors) {
        ctx.fillStyle = '#7ee6ff';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const ex of g.explosions) drawExplosion(ctx, ex);

      drawHUD(ctx, g);

      if (g.state === 'menu') {
        const lines = [
          { text: tk('title'), color: '#e8f1ff', font: 'bold 30px system-ui, sans-serif' },
          { text: tk('controls'), color: '#9fb3d1', font: '15px system-ui, sans-serif', gap: 36 },
        ];
        if (blinkOn(g)) {
          lines.push({
            text: touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            color: '#7ec8ff',
            font: 'bold 16px system-ui, sans-serif',
            gap: 40,
          });
        }
        drawOverlayText(ctx, g, lines);
      } else if (g.state === 'gameover') {
        const lines = [
          { text: tk('gameOver'), color: '#ff6a5e', font: 'bold 30px system-ui, sans-serif' },
          {
            text: tk('score') + ': ' + g.score,
            color: '#e8f1ff',
            font: 'bold 16px ui-monospace, monospace',
            gap: 36,
          },
        ];
        if (blinkOn(g)) {
          lines.push({
            text: touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            color: '#7ec8ff',
            font: 'bold 16px system-ui, sans-serif',
            gap: 40,
          });
        }
        drawOverlayText(ctx, g, lines);
      }
    }

    // ------------------------------------------------------------------
    // Panel icon (inline SVG, no external assets).
    // ------------------------------------------------------------------
    function MissileCommandIcon(props) {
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
          stroke: 'rgba(126, 200, 255, 0.45)',
          'stroke-width': 2,
        }),
        h('line', {
          x1: 14,
          y1: 10,
          x2: 21,
          y2: 26,
          stroke: 'rgba(255, 120, 110, 0.85)',
          'stroke-width': 2,
        }),
        h('line', {
          x1: 33,
          y1: 8,
          x2: 31,
          y2: 24,
          stroke: 'rgba(255, 120, 110, 0.85)',
          'stroke-width': 2,
        }),
        h('line', {
          x1: 50,
          y1: 10,
          x2: 43,
          y2: 26,
          stroke: 'rgba(255, 120, 110, 0.85)',
          'stroke-width': 2,
        }),
        h('line', {
          x1: 12,
          y1: 46,
          x2: 19,
          y2: 33,
          stroke: '#4fd8ff',
          'stroke-width': 2,
        }),
        h('line', {
          x1: 52,
          y1: 46,
          x2: 45,
          y2: 33,
          stroke: '#4fd8ff',
          'stroke-width': 2,
        }),
        h('circle', {
          cx: 32,
          cy: 28,
          r: 6,
          fill: 'none',
          stroke: '#ffd23e',
          'stroke-width': 2,
        }),
        h('rect', { x: 8, y: 48, width: 48, height: 3, fill: '#22304e' }),
        h('polygon', { points: '8,48 16,48 12,38', fill: '#9fb3d1' }),
        h('polygon', { points: '28,48 36,48 32,38', fill: '#9fb3d1' }),
        h('polygon', { points: '48,48 56,48 52,38', fill: '#9fb3d1' }),
        h('path', { d: 'M 17 48 A 5 5 0 0 1 27 48 Z', fill: '#3aa0ff' }),
        h('path', { d: 'M 37 48 A 5 5 0 0 1 47 48 Z', fill: '#3aa0ff' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel page.
    // ------------------------------------------------------------------
    function MissileCommandGame(props) {
      const t = props && props.inject ? props.inject.t : tk;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: start-prompt wording.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();

        // Letterboxed logical-canvas fit; cap devicePixelRatio at 2.
        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;
        function applySize() {
          const cw = Math.round(W * scale * dpr);
          const ch = Math.round(H * scale * dpr);
          if (canvas.width !== cw) canvas.width = cw;
          if (canvas.height !== ch) canvas.height = ch;
          canvas.style.width = Math.round(W * scale) + 'px';
          canvas.style.height = Math.round(H * scale) + 'px';
        }
        function resize() {
          const rect = wrap.getBoundingClientRect();
          vw = rect.width || 680;
          vh = rect.height || 480;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.max(0.1, Math.min(vw / W, vh / H));
          applySize();
        }
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        const onPointerDown = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          const lx = ((e.clientX - rect.left) / rect.width) * W;
          const ly = ((e.clientY - rect.top) / rect.height) * H;
          if (g.state === 'playing') {
            fireAt(g, lx, ly);
          } else if (g.state === 'menu' || g.state === 'gameover') {
            startGame(g);
          }
        };
        canvas.addEventListener('pointerdown', onPointerDown);

        // Fixed 60 Hz simulation with an accumulator.
        const STEP = 1000 / 60;
        let last = performance.now();
        let acc = 0;
        let raf = 0;
        function frame(now) {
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
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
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
            background: '#0a0f1e',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderBottom: '1px solid rgba(126, 200, 255, 0.12)',
              flex: '0 0 auto',
            },
          },
          h(MissileCommandIcon, { size: 20 }),
          h(
            'span',
            {
              style: {
                color: '#e8f1ff',
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: 0.2,
              },
            },
            t('title'),
          ),
          h(
            'span',
            {
              style: {
                color: '#8fa3c8',
                fontSize: 12,
                marginLeft: 'auto',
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
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              display: 'block',
              touchAction: 'none',
              cursor: 'crosshair',
              borderRadius: 6,
              boxShadow: '0 0 0 1px rgba(126, 200, 255, 0.15)',
            },
          }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry.
    // ------------------------------------------------------------------
    return {
      name: '@local/missile-command',
      inject: ['locale', 'slots'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'missile-command: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 38,
              locale: NS,
              label: () => t('panel.label'),
            },
            MissileCommandIcon,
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
            MissileCommandGame,
          ),
        );
      },
    };
  },
});