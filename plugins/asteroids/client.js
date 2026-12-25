// Asteroids — a client panel plugin: the classic top-down space shooter
// rendered on an HTML5 canvas inside the Harness Web UI. Everything
// (game loop, rendering, input) runs in the browser; the host side of
// this bundle is a stub. Left-nav entry (sidebar.panellist, order 35)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/asteroids',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'asteroids.panel';
    const PANEL_ID = 'asteroids';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Asteroids',
        title: 'Asteroids',
        controls: 'Rotate: ← / → or A / D · Thrust: ↑ or W · Fire & Start: Space',
        controlsTouch: 'Hold ◀ ▶ to turn · Hold ▲ to thrust · Tap FIRE to shoot / start',
        score: 'SCORE',
        lives: 'LIVES',
        wave: 'WAVE',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS SPACE TO START',
        pressStartTouch: 'TAP FIRE TO START',
        fireBtn: 'FIRE',
      },

      zh: {
        'panel.label': '小行星',
        title: '小行星',
        controls: '旋转：← / → 或 A / D · 加速：↑ 或 W · 开火与开始：空格键',
        controlsTouch: '按住 ◀ ▶ 转向 · 按住 ▲ 加速 · 点击「开火」射击或开始',
        score: '分数',
        lives: '生命',
        wave: '波次',
        gameOver: '游戏结束',
        pressStart: '按空格键开始',
        pressStartTouch: '点击「开火」开始',
        fireBtn: '开火',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect tablets/phones and show an on-screen
    // control bar (◀ ▶ turn holds, ▲ thrust hold, FIRE tap) writing the
    // same g.held / wantFire / wantStart flags the keyboard sets, plus
    // touch wording for the hints. Keyboard input is never gated.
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

    // Board geometry (logical canvas units).
    const W = 720;
    const H = 520;

    // Tuning constants, in 60 Hz ticks.
    const SHIP_SIZE = 12; // half-length of the ship triangle
    const TURN_SPEED = 0.065; // radians per tick
    const THRUST = 0.11;
    const FRICTION = 0.985;
    const MAX_SPEED = 5.5;
    const BULLET_SPEED = 7.5;
    const BULLET_LIFE = 55;
    const MAX_BULLETS = 4;
    const FIRE_COOLDOWN = 12;
    const START_LIVES = 3;
    const INVULN_TICKS = 120; // 2 seconds of blinking invulnerability

    // Asteroid tiers: radius and score. Larger rocks split into two of
    // the next size down; small ones are destroyed.
    const ASTEROID_SIZES = {
      3: { r: 38, score: 20 },
      2: { r: 22, score: 50 },
      1: { r: 11, score: 100 },
    };
    // Speed multiplier by size: medium faster than large, small fastest.
    const SIZE_SPEED = { 3: 1, 2: 1.7, 1: 2.5 };
    const WAVE_BASE_COUNT = 6; // wave 1 spawns 6 large asteroids
    const WAVE_COUNT_CAP = 12; // waves grow by 2, capped here

    // Static starfield dots (deterministic, drawn behind everything).
    const STARS = (function makeStars() {
      // Small LCG so the starfield is identical on every run.
      let seed = 42;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      const out = [];
      for (let i = 0; i < 70; i++) {
        out.push({ x: rnd() * W, y: rnd() * H, a: 0.12 + rnd() * 0.35 });
      }
      return out;
    })();

    // ------------------------------------------------------------------
    // Game state and simulation
    // ------------------------------------------------------------------

    function createGame() {
      return {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        score: 0,
        lives: START_LIVES,
        wave: 1,
        speedMul: 1,
        ship: null,
        bullets: [],
        asteroids: [],
        fireCooldown: 0,
        held: Object.create(null),
        wantFire: false,
        wantStart: false,
      };
    }

    function makeShip() {
      return {
        x: W / 2,
        y: H / 2,
        angle: -Math.PI / 2,
        vx: 0,
        vy: 0,
        invuln: 0,
        thrusting: false,
      };
    }

    function waveCount(wave) {
      return Math.min(WAVE_COUNT_CAP, WAVE_BASE_COUNT + 2 * (wave - 1));
    }

    function makeAsteroid(size, x, y, vx, vy) {
      // Rocky outline: jittered radii at fixed angles plus a slow spin.
      const verts = [];
      for (let i = 0; i < 10; i++) verts.push(0.72 + Math.random() * 0.5);
      return {
        x, y, size, verts, vx, vy,
        spin: (Math.random() - 0.5) * 0.05,
        rot: Math.random() * Math.PI * 2,
      };
    }

    function spawnAsteroids(g) {
      const count = waveCount(g.wave);
      for (let i = 0; i < count; i++) {
        // Spawn on a random screen edge, drifting inward.
        const sp = (0.7 + Math.random() * 1.0) * g.speedMul;
        const edge = Math.floor(Math.random() * 4);
        let x, y, vx, vy;
        if (edge === 0) { // top
          x = Math.random() * W; y = 4;
          vx = (Math.random() - 0.5) * sp;
          vy = sp * (0.4 + Math.random() * 0.6);
        } else if (edge === 1) { // right
          x = W - 4; y = Math.random() * H;
          vx = -sp * (0.4 + Math.random() * 0.6);
          vy = (Math.random() - 0.5) * sp;
        } else if (edge === 2) { // bottom
          x = Math.random() * W; y = H - 4;
          vx = (Math.random() - 0.5) * sp;
          vy = -sp * (0.4 + Math.random() * 0.6);
        } else { // left
          x = 4; y = Math.random() * H;
          vx = sp * (0.4 + Math.random() * 0.6);
          vy = (Math.random() - 0.5) * sp;
        }
        g.asteroids.push(makeAsteroid(3, x, y, vx, vy));
      }
    }

    function startGame(g) {
      g.score = 0;
      g.lives = START_LIVES;
      g.wave = 1;
      g.speedMul = 1;
      g.ship = makeShip();
      g.bullets = [];
      g.asteroids = [];
      g.fireCooldown = 0;
      spawnAsteroids(g);
      g.state = 'playing';
    }

    function nextWave(g) {
      g.wave++;
      g.speedMul = Math.pow(1.1, g.wave - 1); // +10% per wave
      g.bullets = [];
      spawnAsteroids(g);
    }

    function fireBullet(g) {
      const s = g.ship;
      g.bullets.push({
        x: s.x + Math.cos(s.angle) * SHIP_SIZE,
        y: s.y + Math.sin(s.angle) * SHIP_SIZE,
        vx: Math.cos(s.angle) * BULLET_SPEED + s.vx * 0.4,
        vy: Math.sin(s.angle) * BULLET_SPEED + s.vy * 0.4,
        life: BULLET_LIFE,
      });
      g.fireCooldown = FIRE_COOLDOWN;
    }

    // Screen wrap with a margin so objects reappear smoothly.
    function wrap(o, r) {
      if (o.x < -r) o.x = W + r;
      else if (o.x > W + r) o.x = -r;
      if (o.y < -r) o.y = H + r;
      else if (o.y > H + r) o.y = -r;
    }

    function update(g) {
      g.frame++;
      if (g.state !== 'playing') {
        if (g.wantStart) startGame(g);
        g.wantStart = false;
        return;
      }

      const s = g.ship;

      // Rotation and thrust from held keys.
      if (g.held.ArrowLeft || g.held.KeyA) s.angle -= TURN_SPEED;
      if (g.held.ArrowRight || g.held.KeyD) s.angle += TURN_SPEED;
      s.thrusting = !!(g.held.ArrowUp || g.held.KeyW);
      if (s.thrusting) {
        s.vx += Math.cos(s.angle) * THRUST;
        s.vy += Math.sin(s.angle) * THRUST;
      }
      s.vx *= FRICTION;
      s.vy *= FRICTION;
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > MAX_SPEED) {
        s.vx = (s.vx / sp) * MAX_SPEED;
        s.vy = (s.vy / sp) * MAX_SPEED;
      }
      s.x += s.vx;
      s.y += s.vy;
      wrap(s, SHIP_SIZE);
      if (s.invuln > 0) s.invuln--;

      // Firing: one-shot per key press, capped on screen and on cooldown.
      if (g.fireCooldown > 0) g.fireCooldown--;
      if (g.wantFire && g.fireCooldown <= 0 && g.bullets.length < MAX_BULLETS) {
        fireBullet(g);
      }
      g.wantFire = false;

      // Bullets travel, wrap, and expire.
      for (let i = g.bullets.length - 1; i >= 0; i--) {
        const b = g.bullets[i];
        b.x += b.vx;
        b.y += b.vy;
        b.life--;
        wrap(b, 2);
        if (b.life <= 0) g.bullets.splice(i, 1);
      }

      // Asteroids drift, spin, and wrap.
      for (const a of g.asteroids) {
        a.x += a.vx;
        a.y += a.vy;
        a.rot += a.spin;
        wrap(a, ASTEROID_SIZES[a.size].r);
      }

      // Bullets vs asteroids.
      for (let bi = g.bullets.length - 1; bi >= 0; bi--) {
        const b = g.bullets[bi];
        for (let ai = g.asteroids.length - 1; ai >= 0; ai--) {
          const a = g.asteroids[ai];
          const r = ASTEROID_SIZES[a.size].r;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * dx + dy * dy > r * r) continue;
          g.bullets.splice(bi, 1);
          g.asteroids.splice(ai, 1);
          g.score += ASTEROID_SIZES[a.size].score;
          if (a.size > 1) {
            // Split into two faster fragments of the next size down.
            const size = a.size - 1;
            for (let k = 0; k < 2; k++) {
              const dir = Math.random() * Math.PI * 2;
              const fs = (0.9 + Math.random() * 1.2) * SIZE_SPEED[size] * g.speedMul;
              g.asteroids.push(
                makeAsteroid(size, a.x, a.y, Math.cos(dir) * fs, Math.sin(dir) * fs),
              );
            }
          }
          break; // this bullet is gone
        }
      }

      // Ship vs asteroid (ignored while invulnerable).
      if (s.invuln <= 0) {
        for (const a of g.asteroids) {
          const r = ASTEROID_SIZES[a.size].r;
          const rad = r + SHIP_SIZE * 0.6;
          const dx = s.x - a.x;
          const dy = s.y - a.y;
          if (dx * dx + dy * dy < rad * rad) {
            g.lives--;
            if (g.lives <= 0) {
              g.state = 'gameover';
            } else {
              // Respawn at center with blinking invulnerability.
              g.ship = makeShip();
              g.ship.invuln = INVULN_TICKS;
            }
            break;
          }
        }
      }

      // Wave cleared?
      if (g.state === 'playing' && g.asteroids.length === 0) nextWave(g);
    }

    // ------------------------------------------------------------------
    // Rendering (pure Canvas 2D, outlined shapes on black space)
    // ------------------------------------------------------------------

    const MONO = '"Courier New", Courier, monospace';

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawStars(ctx) {
      for (const st of STARS) {
        ctx.fillStyle = 'rgba(200, 215, 255, ' + st.a + ')';
        ctx.fillRect(st.x, st.y, 1.5, 1.5);
      }
    }

    function drawShip(ctx, g) {
      const s = g.ship;
      if (!s) return;
      // Blink while invulnerable.
      if (s.invuln > 0 && (g.frame >> 3) % 2 === 1) return;
      const a = s.angle;
      ctx.strokeStyle = '#e8eefc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(a) * SHIP_SIZE, s.y + Math.sin(a) * SHIP_SIZE);
      ctx.lineTo(s.x + Math.cos(a + 2.5) * SHIP_SIZE, s.y + Math.sin(a + 2.5) * SHIP_SIZE);
      ctx.lineTo(s.x - Math.cos(a) * SHIP_SIZE * 0.4, s.y - Math.sin(a) * SHIP_SIZE * 0.4);
      ctx.lineTo(s.x + Math.cos(a - 2.5) * SHIP_SIZE, s.y + Math.sin(a - 2.5) * SHIP_SIZE);
      ctx.closePath();
      ctx.stroke();
      // Flickering thrust flame.
      if (s.thrusting && (g.frame & 2) === 0) {
        ctx.strokeStyle = '#ffb347';
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(a + 2.7) * SHIP_SIZE * 0.7, s.y + Math.sin(a + 2.7) * SHIP_SIZE * 0.7);
        ctx.lineTo(s.x - Math.cos(a) * SHIP_SIZE * 1.6, s.y - Math.sin(a) * SHIP_SIZE * 1.6);
        ctx.lineTo(s.x + Math.cos(a - 2.7) * SHIP_SIZE * 0.7, s.y + Math.sin(a - 2.7) * SHIP_SIZE * 0.7);
        ctx.stroke();
      }
    }

    function drawAsteroid(ctx, a) {
      const r = ASTEROID_SIZES[a.size].r;
      ctx.strokeStyle = a.size === 3 ? '#9aa7bd' : '#c3cddd';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const n = a.verts.length;
      for (let i = 0; i < n; i++) {
        const ang = a.rot + (i / n) * Math.PI * 2;
        const rr = r * a.verts[i];
        const px = a.x + Math.cos(ang) * rr;
        const py = a.y + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    function drawBullets(ctx, g) {
      ctx.fillStyle = '#ffffff';
      for (const b of g.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'top';
      ctx.font = 'bold 13px ' + MONO;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(6, '0'), 12, 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('wave') + ' ' + g.wave, W - 12, 10);
      // Lives as small ship ticks under the wave text.
      const ty = 30;
      for (let i = 0; i < g.lives; i++) {
        const cx = W - 20 - i * 16;
        ctx.strokeStyle = '#e8eefc';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, ty);
        ctx.lineTo(cx - 5, ty + 10);
        ctx.lineTo(cx + 5, ty + 10);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.font = '10px ' + MONO;
      ctx.fillStyle = '#8fa1bd';
      ctx.textAlign = 'right';
      ctx.fillText(tk('lives'), W - 20 - g.lives * 16 - 8, ty + 2);
    }

    function overlay(ctx) {
      ctx.fillStyle = 'rgba(2, 4, 10, 0.78)';
      ctx.fillRect(0, 0, W, H);
    }

    function drawMenu(ctx, g) {
      overlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 32px ' + MONO;
      ctx.fillText(tk('title'), W / 2, H / 2 - 55);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px ' + MONO;
      ctx.fillText(tk('controls'), W / 2, H / 2 - 5);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px ' + MONO;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H / 2 + 45,
        );
      }
    }

    function drawGameOver(ctx, g) {
      overlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px ' + MONO;
      ctx.fillText(tk('gameOver'), W / 2, H / 2 - 45);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '13px ' + MONO;
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(6, '0'), W / 2, H / 2);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px ' + MONO;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H / 2 + 45,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      drawStars(ctx);
      if (g.state !== 'menu') {
        drawBullets(ctx, g);
        for (const a of g.asteroids) drawAsteroid(ctx, a);
        drawShip(ctx, g);
        drawHUD(ctx, g);
      }
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // React components
    // ------------------------------------------------------------------

    // Inline SVG icon mirroring the shipped icon.svg: dark rounded tile
    // with a ship triangle and rocky asteroid polygons.
    function AsteroidsIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: props.size || 16,
          height: props.size || 16,
          'aria-hidden': true,
        },
        h('rect', {
          x: 2, y: 2, width: 60, height: 60, rx: 10,
          fill: '#0b1020', stroke: 'rgba(130, 170, 255, 0.45)', 'stroke-width': 2,
        }),
        // Ship triangle (pointing up).
        h('polygon', {
          points: '32,16 41,42 32,36 23,42',
          fill: 'rgba(232, 238, 252, 0.15)',
          stroke: '#e8eefc',
          'stroke-width': 2,
          'stroke-linejoin': 'round',
        }),
        // Large rocky asteroid, upper left.
        h('polygon', {
          points: '15,10 22,12 24,18 19,23 12,21 10,15',
          fill: 'none', stroke: '#9aa7bd', 'stroke-width': 2, 'stroke-linejoin': 'round',
        }),
        // Medium rocky asteroid, upper right.
        h('polygon', {
          points: '46,12 53,15 54,22 48,26 42,22 42,15',
          fill: 'none', stroke: '#c3cddd', 'stroke-width': 2, 'stroke-linejoin': 'round',
        }),
        // Small rocky asteroid, lower right.
        h('polygon', {
          points: '48,44 54,46 54,52 48,54 44,50',
          fill: 'none', stroke: '#c3cddd', 'stroke-width': 1.5, 'stroke-linejoin': 'round',
        }),
      );
    }

    function AsteroidsGame(props) {
      // Resolve the locale function from whichever props shape the host
      // provides (spread inject(), nested inject, or none), falling
      // back to the built-in English dictionary.
      const t =
        (props && props.inject && typeof props.inject.t === 'function' && props.inject.t) ||
        (props && typeof props.t === 'function' && props.t) ||
        ((key) => DICTS.en[key] || key);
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
        const g = createGame();
        gameRef.current = g;

        // Letterbox scale, capped device pixel ratio, viewport fallback
        // when the wrapper has no measured size yet.
        let scale = 1;
        let dpr = 1;
        function applySize() {
          const rect = wrap.getBoundingClientRect();
          const vw = rect.width > 0 ? rect.width : window.innerWidth * 0.85;
          const vh = rect.height > 0 ? rect.height : window.innerHeight * 0.7;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(vw / W, vh / H);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        }
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        // Keyboard input. preventDefault only for the game's keys; held
        // keys drive rotation/thrust, one-shot actions ignore e.repeat.
        const GAME_KEYS = new Set([
          'ArrowLeft', 'ArrowRight', 'ArrowUp',
          'KeyA', 'KeyD', 'KeyW',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          g.held[e.code] = true;
          if (e.repeat) return; // one-shot actions fire only on fresh presses
          if (e.code === 'Space') {
            if (g.state === 'playing') g.wantFire = true;
            else g.wantStart = true;
          }
        };
        const onKeyUp = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          delete g.held[e.code];
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        // Fixed 60 Hz simulation with an accumulator; rendering once
        // per animation frame.
        const STEP = 1000 / 60;
        let last = performance.now();
        let acc = 0;
        let raf = 0;
        function frame(now) {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (acc > STEP * 5) acc = 0; // give up on unrecoverable backlog
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        }
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
        };
      }, []);

      // ◀ ▶ ▲ are hold buttons writing the same g.held flags the
      // keyboard sets (pointer capture keeps the hold alive when a
      // finger slides off). FIRE taps set wantFire / wantStart exactly
      // like Space. Keyboard input is never gated.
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
          if (g) g.held[keyCode] = true;
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.held[keyCode] = false;
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.held[keyCode] = false;
        },
      });
      const fireProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (!g) return;
          if (g.state === 'playing') g.wantFire = true;
          else g.wantStart = true;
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
            background: 'var(--dsw-alias-bg-layer-1)',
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
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-label-primary)' } },
            t('panel.label'),
          ),
          h(
            'span',
            { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
            touchUIFlag ? t('controlsTouch') : t('controls'),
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
              overflow: 'hidden',
              padding: 8,
              minHeight: 0,
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              borderRadius: 4,
              background: '#000',
              boxShadow: '0 0 0 1px var(--dsw-alias-border-l1)',
              // Touch-only: keep page gestures from double-tap-zooming
              // the play field; the control bar handles all touch input.
              touchAction: 'manipulation',
            },
          }),
        ),
        // Touch-only control bar: ◀ ▶ turn holds + ▲ thrust hold + FIRE
        // tap. Hidden on desktop (arrows / A D / W / Space remain the
        // only inputs there). Hold buttons write the same g.held flags
        // the keyboard sets; FIRE taps set wantFire / wantStart exactly
        // like Space. Keyboard input is never gated.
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
                    'aria-label': '▶',
                    ...holdProps('ArrowRight'),
                    style: ctlBtnStyle,
                  },
                  '▶',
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

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'asteroids: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 35,
              locale: NS,
              label: () => t('panel.label'),
            },
            AsteroidsIcon,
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
            AsteroidsGame,
          ),
        );
      },
    };
  },
});