// Lunar Lander — a client panel plugin: a canvas thrust-physics landing
// game presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub. Left-nav
// entry (sidebar.panellist, order 51) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/lunar-lander',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'lunar-lander.panel';
    const PANEL_ID = 'lunar-lander';

    // Locale dictionaries (en + zh with identical key sets). The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Lunar Lander',
        title: 'Lunar Lander',
        controls: 'Thrust: Space · Steer: ← / → · Start: Enter',
        controlsTouch: 'Thrust: hold middle · Steer: hold left / right third · Start: tap',
        fuel: 'FUEL',
        altitude: 'ALT',
        velocity: 'VEL',
        level: 'LV',
        landed: 'LANDED!',
        crashed: 'CRASHED',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '月球着陆器',
        title: '月球着陆器',
        controls: '推力：空格 · 侧推：← / → · 开始：回车',
        controlsTouch: '推力：按住中间 · 侧推：按住左/右三分之一 · 开始：点击',
        fuel: '燃料',
        altitude: '高度',
        velocity: '速度',
        level: '关卡',
        landed: '着陆成功！',
        crashed: '坠毁',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: the pointer input model is already complete
    // (hold left/right third = lateral thrusters, middle = main
    // engine, multi-finger via a pointers Map, tap-to-start;
    // touchAction none pre-existing). The wave only adds touch
    // wording variants. Keyboard input (Space/Enter start, arrows
    // steer, Space thrust) is never gated. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse),
    // re-checked on resize / orientation / pointer changes.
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

    // Logical canvas size; the render loop letterboxes/scales it to fit
    // the wrapper so gameplay is identical on every viewport.
    const W = 640;
    const H = 480;
    const HUD_H = 30;
    const STEP = 1000 / 60;
    const CONFETTI_COLORS = ['#ffd23e', '#7ec8ff', '#3ddc68', '#ff8c2e', '#e88cff'];

    // Physics constants (per 60 Hz frame).
    const GRAV_BASE = 0.045; // px/frame^2, grows with level
    const GRAV_STEP = 0.008;
    const GRAV_CAP = 0.09;
    const THRUST_MAIN = 0.09; // upward accel
    const THRUST_SIDE = 0.035; // lateral accel
    const DRAIN_MAIN = 0.35; // fuel per frame
    const DRAIN_SIDE = 0.15;
    const FUEL_BASE = 100;
    const FUEL_STEP = 8; // less fuel per level
    const FUEL_MIN = 55;
    const SAFE_VY = 1.6; // max vertical speed for a soft landing
    const SAFE_VX = 1.0; // max horizontal speed for a soft landing
    const LEG_OFFSET = 8; // leg x offset from lander center
    const LEG_Y = 12; // leg bottom offset below lander center

    function gravity(g) {
      return Math.min(GRAV_CAP, GRAV_BASE + GRAV_STEP * (g.level - 1));
    }

    function makeStars() {
      const s = [];
      for (let i = 0; i < 90; i++) {
        s.push({
          x: Math.random() * W,
          y: 34 + Math.random() * (H - 140),
          r: Math.random() < 0.85 ? 1 : 1.6,
          ph: Math.random() * Math.PI * 2,
          tw: Math.random() < 0.4,
        });
      }
      return s;
    }

    // Random-walk gray ridge with 1–2 flat landing pads carved in. From
    // level 3 the first pad slides slowly along its flattened strip.
    function genTerrain(level) {
      const heights = new Array(W);
      let h = 395 + Math.random() * 20;
      for (let x = 0; x < W; x++) {
        h += Math.random() * 9 - 4.5;
        if (h < 355) h = 355 + Math.random() * 3;
        if (h > 448) h = 448 - Math.random() * 3;
        heights[x] = h;
      }
      const pads = [];
      const count = Math.random() < 0.5 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        let baseX = 40;
        for (let tries = 0; tries < 60; tries++) {
          baseX = 40 + Math.random() * (W - 180);
          if (!pads.some((p) => Math.abs(p.baseX - baseX) < 150)) break;
        }
        const mid = Math.floor(baseX + 35);
        const padY = Math.round(
          Math.min(435, Math.max(365, (heights[Math.floor(baseX)] + heights[mid] + heights[Math.min(W - 1, Math.floor(baseX) + 70)]) / 3)),
        );
        const moving = level >= 3 && i === 0;
        const margin = moving ? 36 : 6;
        const from = Math.max(0, Math.floor(baseX - margin));
        const to = Math.min(W - 1, Math.ceil(baseX + 70 + margin));
        for (let x = from; x <= to; x++) heights[x] = padY;
        pads.push({ baseX, y: padY, w: 70, moving });
      }
      const craters = [];
      for (let i = 0; i < 10; i++) {
        const cx = 20 + Math.random() * (W - 40);
        const top = heights[Math.floor(cx)];
        craters.push({ x: cx, y: top + 8 + Math.random() * 24, r: 3 + Math.random() * 6 });
      }
      return { heights, pads, craters };
    }

    function padX(g, pad) {
      return pad.baseX + (pad.moving ? Math.sin(g.frame * 0.008) * 30 : 0);
    }

    function terrainAt(g, x) {
      const h = g.terrain.heights;
      if (x <= 0) return h[0];
      if (x >= W - 1) return h[W - 1];
      const i = Math.floor(x);
      const f = x - i;
      return h[i] * (1 - f) + h[i + 1] * f;
    }

    function createGame() {
      return {
        state: 'menu', // menu | playing | landed | gameover
        frame: 0,
        score: 0,
        level: 1,
        fuel: FUEL_BASE,
        fuelMax: FUEL_BASE,
        lander: { x: W / 2, y: 40, vx: 0, vy: 0 },
        terrain: genTerrain(1),
        stars: makeStars(),
        particles: [],
        shake: 0,
        landedTimer: 0,
        overTimer: 0,
        lastGain: 0,
        startPressed: false,
        keys: { space: false, left: false, right: false },
        pointerModes: new Set(),
      };
    }

    function startLevel(g) {
      g.terrain = genTerrain(g.level);
      g.lander = {
        x: 60 + Math.random() * (W - 120),
        y: 40,
        vx: Math.random() * 2.4 - 1.2,
        vy: 0.3 + Math.random() * 0.5,
      };
      g.fuelMax = Math.max(FUEL_MIN, FUEL_BASE - FUEL_STEP * (g.level - 1));
      g.fuel = g.fuelMax;
      g.particles = [];
      g.state = 'playing';
    }

    // ---------------------------------------------------------------- input
    function readInput(g) {
      const p = g.pointerModes;
      return {
        main: g.keys.space || p.has('main'),
        left: g.keys.left || p.has('left'),
        right: g.keys.right || p.has('right'),
      };
    }

    // ------------------------------------------------------------- particles
    function capParticles(g) {
      if (g.particles.length > 420) g.particles.splice(0, g.particles.length - 420);
    }

    function spawnFlames(g, inp) {
      const L = g.lander;
      if (inp.main) {
        for (let i = 0; i < 3; i++) {
          const life = 12 + ((Math.random() * 8) | 0);
          g.particles.push({
            type: 'flame',
            x: L.x + (Math.random() * 6 - 3),
            y: L.y + 9,
            vx: (Math.random() - 0.5) * 0.6,
            vy: 1.6 + Math.random() * 1.8,
            life,
            maxLife: life,
            size: 2.5 + Math.random() * 2,
          });
        }
      }
      if (inp.left) {
        for (let i = 0; i < 2; i++) {
          const life = 8 + ((Math.random() * 6) | 0);
          g.particles.push({
            type: 'flame',
            x: L.x - 10,
            y: L.y + 1,
            vx: -1.4 - Math.random(),
            vy: (Math.random() - 0.5) * 0.6,
            life,
            maxLife: life,
            size: 1.8 + Math.random() * 1.4,
          });
        }
      }
      if (inp.right) {
        for (let i = 0; i < 2; i++) {
          const life = 8 + ((Math.random() * 6) | 0);
          g.particles.push({
            type: 'flame',
            x: L.x + 10,
            y: L.y + 1,
            vx: 1.4 + Math.random(),
            vy: (Math.random() - 0.5) * 0.6,
            life,
            maxLife: life,
            size: 1.8 + Math.random() * 1.4,
          });
        }
      }
      capParticles(g);
    }

    function spawnConfetti(g, x, y) {
      for (let i = 0; i < 70; i++) {
        const life = 60 + ((Math.random() * 40) | 0);
        g.particles.push({
          type: 'confetti',
          x: x + (Math.random() * 44 - 22),
          y: y - 4,
          vx: (Math.random() - 0.5) * 3,
          vy: -1 - Math.random() * 2.5,
          life,
          maxLife: life,
          size: 3,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        });
      }
      capParticles(g);
    }

    function spawnExplosion(g, x, y) {
      for (let i = 0; i < 42; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.6 + Math.random() * 3;
        const life = 22 + ((Math.random() * 26) | 0);
        g.particles.push({
          type: 'boom',
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 0.5,
          life,
          maxLife: life,
          size: 2 + Math.random() * 2.5,
        });
      }
      for (let i = 0; i < 14; i++) {
        const life = 45 + ((Math.random() * 30) | 0);
        g.particles.push({
          type: 'smoke',
          x: x + (Math.random() * 16 - 8),
          y: y + (Math.random() * 10 - 5),
          vx: (Math.random() - 0.5) * 0.8,
          vy: -0.3 - Math.random() * 0.5,
          life,
          maxLife: life,
          size: 3 + Math.random() * 4,
        });
      }
      capParticles(g);
    }

    function updateParticles(g) {
      const ps = g.particles;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.type === 'boom' || p.type === 'confetti') p.vy += 0.05;
        if (p.type === 'smoke') {
          p.vy -= 0.01;
          p.vx *= 0.98;
        }
        p.life--;
        if (p.life <= 0) ps.splice(i, 1);
      }
    }

    // ----------------------------------------------------------- game logic
    function predictImpact(g) {
      const L = g.lander;
      let x = L.x;
      let y = L.y;
      let vx = L.vx;
      let vy = L.vy;
      const grav = gravity(g);
      for (let i = 0; i < 360; i++) {
        vy += grav;
        x += vx;
        y += vy;
        if (x < 12) {
          x = 12;
          vx = Math.abs(vx);
        }
        if (x > W - 12) {
          x = W - 12;
          vx = -Math.abs(vx);
        }
        const ty = terrainAt(g, x);
        if (y + LEG_Y >= ty) return { x, y: ty };
      }
      return null;
    }

    function crash(g) {
      g.state = 'gameover';
      g.overTimer = 0;
      g.shake = 26;
      spawnExplosion(g, g.lander.x, g.lander.y);
    }

    function resolveContact(g, hl, hr) {
      const L = g.lander;
      const lx = L.x - LEG_OFFSET;
      const rx = L.x + LEG_OFFSET;
      let onPad = false;
      for (const pad of g.terrain.pads) {
        const px = padX(g, pad);
        if (lx >= px - 2 && rx <= px + pad.w + 2) {
          onPad = true;
          break;
        }
      }
      const flat = Math.abs(hl - hr) <= 1.5;
      const safe = L.vy < SAFE_VY && Math.abs(L.vx) < SAFE_VX;
      if ((onPad || flat) && safe) {
        const gain = 100 + Math.floor(g.fuel) + g.level * 25;
        g.score += gain;
        g.lastGain = gain;
        const surface = Math.min(hl, hr);
        L.y = surface - LEG_Y;
        L.vx = 0;
        L.vy = 0;
        g.state = 'landed';
        g.landedTimer = 110;
        spawnConfetti(g, L.x, L.y);
      } else {
        crash(g);
      }
    }

    function stepPhysics(g) {
      const L = g.lander;
      const inp = readInput(g);
      L.vy += gravity(g);
      if (g.fuel > 0) {
        if (inp.main) {
          L.vy -= THRUST_MAIN;
          g.fuel -= DRAIN_MAIN;
        }
        if (inp.left) {
          L.vx -= THRUST_SIDE;
          g.fuel -= DRAIN_SIDE;
        }
        if (inp.right) {
          L.vx += THRUST_SIDE;
          g.fuel -= DRAIN_SIDE;
        }
        g.fuel = Math.max(0, g.fuel);
        spawnFlames(g, inp);
      }
      L.x += L.vx;
      L.y += L.vy;
      if (L.x < 12) {
        L.x = 12;
        L.vx = Math.abs(L.vx) * 0.4;
      }
      if (L.x > W - 12) {
        L.x = W - 12;
        L.vx = -Math.abs(L.vx) * 0.4;
      }
      if (L.y < HUD_H + 10) {
        L.y = HUD_H + 10;
        if (L.vy < 0) L.vy = 0;
      }
      const legY = L.y + LEG_Y;
      const hl = terrainAt(g, L.x - LEG_OFFSET);
      const hr = terrainAt(g, L.x + LEG_OFFSET);
      if (legY >= hl || legY >= hr) resolveContact(g, hl, hr);
    }

    function update(g) {
      g.frame++;
      updateParticles(g);
      if (g.shake > 0) g.shake--;
      if (g.state === 'playing') {
        stepPhysics(g);
      } else if (g.state === 'landed') {
        g.landedTimer--;
        if (g.landedTimer <= 0) {
          g.level++;
          startLevel(g);
        }
      } else {
        if (g.state === 'gameover') g.overTimer++;
        if (g.startPressed) {
          g.score = 0;
          g.level = 1;
          startLevel(g);
        }
      }
      g.startPressed = false;
    }

    // ------------------------------------------------------------- rendering
    function drawStars(ctx, g) {
      for (const s of g.stars) {
        const a = s.tw ? 0.3 + 0.6 * Math.abs(Math.sin(g.frame * 0.03 + s.ph)) : 0.75;
        ctx.fillStyle = 'rgba(255, 255, 255, ' + a.toFixed(3) + ')';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
    }

    function drawTerrain(ctx, g) {
      const t = g.terrain;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x < W; x++) ctx.lineTo(x, t.heights[x]);
      ctx.lineTo(W - 1, H);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 350, 0, H);
      grad.addColorStop(0, '#6a7078');
      grad.addColorStop(1, '#3c414b');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.beginPath();
      for (let x = 0; x < W; x++) {
        const y = t.heights[x];
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(220, 228, 240, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (const c of t.craters) {
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.r, c.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawPads(ctx, g) {
      for (const pad of g.terrain.pads) {
        const px = padX(g, pad);
        const y = pad.y;
        ctx.fillStyle = 'rgba(126, 200, 255, 0.22)';
        ctx.fillRect(px - 2, y - 5, pad.w + 4, 2);
        ctx.fillStyle = '#b9c6d8';
        ctx.fillRect(px, y - 2, pad.w, 4);
        const blink = (g.frame >> 4) % 2 === 0;
        ctx.fillStyle = blink ? '#ffd23e' : '#7a5a10';
        ctx.fillRect(px - 2, y - 8, 3, 5);
        ctx.fillStyle = blink ? '#7a5a10' : '#ffd23e';
        ctx.fillRect(px + pad.w - 1, y - 8, 3, 5);
      }
    }

    function drawGuide(ctx, g) {
      const L = g.lander;
      const ty = terrainAt(g, L.x);
      ctx.save();
      ctx.strokeStyle = 'rgba(160, 200, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.moveTo(L.x, L.y + 14);
      ctx.lineTo(L.x, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      if (Math.abs(L.vy) >= SAFE_VY || Math.abs(L.vx) >= SAFE_VX) {
        const hit = predictImpact(g);
        if (hit) {
          ctx.strokeStyle = '#ff4d5a';
          ctx.beginPath();
          ctx.moveTo(hit.x - 6, hit.y - 9);
          ctx.lineTo(hit.x, hit.y - 2);
          ctx.lineTo(hit.x + 6, hit.y - 9);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawLander(ctx, g) {
      const x = g.lander.x;
      const y = g.lander.y;
      ctx.strokeStyle = '#aab2c0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 2);
      ctx.lineTo(x - 12, y + 12);
      ctx.moveTo(x + 7, y + 2);
      ctx.lineTo(x + 12, y + 12);
      ctx.stroke();
      ctx.fillStyle = '#8a919e';
      ctx.fillRect(x - 15, y + 11, 7, 2);
      ctx.fillRect(x + 8, y + 11, 7, 2);
      ctx.fillStyle = '#5c636f';
      ctx.beginPath();
      ctx.moveTo(x - 3, y + 4);
      ctx.lineTo(x + 3, y + 4);
      ctx.lineTo(x + 4.5, y + 8);
      ctx.lineTo(x - 4.5, y + 8);
      ctx.closePath();
      ctx.fill();
      const grad = ctx.createLinearGradient(x - 9, y, x + 9, y);
      grad.addColorStop(0, '#7d8694');
      grad.addColorStop(0.5, '#cdd4df');
      grad.addColorStop(1, '#7d8694');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 10);
      ctx.lineTo(x + 5, y - 10);
      ctx.lineTo(x + 9, y + 4);
      ctx.lineTo(x - 9, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d9a621';
      ctx.fillRect(x - 8, y + 1, 16, 3);
      ctx.fillStyle = '#7ec8ff';
      ctx.beginPath();
      ctx.arc(x, y - 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a5160';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function drawParticles(ctx, g) {
      for (const p of g.particles) {
        const f = p.life / p.maxLife;
        if (p.type === 'flame') {
          ctx.fillStyle = f > 0.6 ? '#ffd23e' : f > 0.3 ? '#ff8c2e' : '#ff5533';
          ctx.beginPath();
          ctx.moveTo(p.x - p.size, p.y);
          ctx.lineTo(p.x + p.size, p.y);
          ctx.lineTo(p.x, p.y + p.size * 2.4);
          ctx.closePath();
          ctx.fill();
        } else if (p.type === 'boom') {
          ctx.fillStyle = 'rgba(255, ' + Math.round(120 + 80 * f) + ', 40, ' + f.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - f * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.type === 'smoke') {
          ctx.fillStyle = 'rgba(120, 124, 132, ' + (0.35 * f).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (2 - f), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, 3, 3);
          ctx.globalAlpha = 1;
        }
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(5, 8, 16, 0.92)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 10px "Courier New", Courier, monospace';
      // fuel bar: track shows the green→red scale, fill color tracks the level
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('fuel'), 8, cy);
      const bx = 48;
      const bw = 110;
      const bh = 10;
      const by = cy - bh / 2;
      const track = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      track.addColorStop(0, 'rgba(61, 220, 104, 0.18)');
      track.addColorStop(0.5, 'rgba(255, 210, 62, 0.18)');
      track.addColorStop(1, 'rgba(255, 77, 90, 0.18)');
      ctx.fillStyle = track;
      ctx.fillRect(bx, by, bw, bh);
      const frac = g.fuel / g.fuelMax;
      ctx.fillStyle = 'hsl(' + Math.round(120 * frac) + ', 75%, 52%)';
      ctx.fillRect(bx, by, Math.max(0, bw * frac), bh);
      ctx.strokeStyle = 'rgba(159, 179, 209, 0.5)';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(Math.ceil(g.fuel)), bx + bw + 6, cy);
      // altitude
      const alt = Math.max(0, terrainAt(g, g.lander.x) - (g.lander.y + LEG_Y));
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('altitude'), 210, cy);
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(Math.round(alt)), 244, cy);
      // velocity (color-coded by danger)
      const avy = Math.abs(g.lander.vy);
      const avx = Math.abs(g.lander.vx);
      let vcol = '#3ddc68';
      if (avy >= SAFE_VY || avx >= SAFE_VX) vcol = '#ff4d5a';
      else if (avy >= 1.0 || avx >= 0.6) vcol = '#ffd23e';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('velocity'), 310, cy);
      ctx.fillStyle = vcol;
      ctx.fillText(g.lander.vy.toFixed(1) + ' / ' + g.lander.vx.toFixed(1), 344, cy);
      // level
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + g.level, 452, cy);
      // score (right aligned)
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(String(g.score).padStart(6, '0'), W - 8, cy);
      ctx.textAlign = 'left';
    }

    function drawMenu(ctx) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#7ec8ff';
      ctx.font = 'bold 28px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, H * 0.34);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        H * 0.34 + 42,
      );
      if ((Math.floor(Date.now() / 500) & 1) === 0) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H * 0.34 + 92,
        );
      }
      ctx.textAlign = 'left';
    }

    function drawLanded(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#3ddc68';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('landed'), W / 2, 150);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillText('+' + g.lastGain, W / 2, 186);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(String(g.score).padStart(6, '0'), W / 2, 212);
      ctx.textAlign = 'left';
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.overTimer < 55) {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillText(tk('crashed'), W / 2, 170);
      } else {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 24px "Courier New", Courier, monospace';
        ctx.fillText(tk('gameOver'), W / 2, 140);
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(String(g.score).padStart(6, '0'), W / 2, 182);
        ctx.fillStyle = '#7ec8ff';
        ctx.font = '12px "Courier New", Courier, monospace';
        ctx.fillText(tk('level') + ' ' + g.level, W / 2, 208);
        if ((Math.floor(Date.now() / 500) & 1) === 0) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px "Courier New", Courier, monospace';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            248,
          );
        }
      }
      ctx.textAlign = 'left';
    }

    function draw(ctx, g) {
      ctx.save();
      if (g.shake > 0) {
        const s = g.shake * 0.5;
        ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      }
      ctx.fillStyle = '#000';
      ctx.fillRect(-20, -20, W + 40, H + 40);
      drawStars(ctx, g);
      drawTerrain(ctx, g);
      drawPads(ctx, g);
      if (g.state === 'playing') drawGuide(ctx, g);
      if (g.state !== 'gameover') drawLander(ctx, g);
      drawParticles(ctx, g);
      ctx.restore();
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx);
      else if (g.state === 'landed') drawLanded(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------ icon
    function LunarLanderIcon({ size = 24 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(126, 200, 255, 0.4)', strokeWidth: 2 }),
        h('circle', { cx: 14, cy: 14, r: 1.4, fill: 'rgba(255, 255, 255, 0.7)' }),
        h('circle', { cx: 50, cy: 12, r: 1.2, fill: 'rgba(255, 255, 255, 0.5)' }),
        h('circle', { cx: 20, cy: 26, r: 1, fill: 'rgba(255, 255, 255, 0.4)' }),
        h('path', { d: 'M8 52 L18 44 L28 50 L38 42 L48 50 L56 46 L56 56 L8 56 Z', fill: '#4a5160' }),
        h('rect', { x: 24, y: 40, width: 18, height: 3, fill: '#b9c6d8' }),
        h('path', { d: 'M27 34 L23 42 M39 34 L43 42', stroke: '#aab2c0', strokeWidth: 2, fill: 'none' }),
        h('path', { d: 'M29 22 L37 22 L41 34 L25 34 Z', fill: '#cdd4df' }),
        h('rect', { x: 26, y: 31, width: 14, height: 3, fill: '#d9a621' }),
        h('circle', { cx: 33, cy: 26, r: 2.4, fill: '#7ec8ff' }),
        h('path', { d: 'M31 34 L35 34 L36 37 L30 37 Z', fill: '#5c636f' }),
        h('path', { d: 'M30 38 L36 38 L33 46 Z', fill: '#ff8c2e' }),
        h('path', { d: 'M31.5 38 L34.5 38 L33 43 Z', fill: '#ffd23e' }),
      );
    }

    // ------------------------------------------------------------------ game
    function LunarLanderGame({ t }) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants only (the
      // pointer input model is already complete).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const g = createGame();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        let scale = 1;
        let raf = 0;
        let last = performance.now();
        let acc = 0;

        const applySize = () => {
          const vw = wrap.clientWidth || 680;
          const vh = wrap.clientHeight || 480;
          const aw = Math.max(1, vw - 16);
          const ah = Math.max(1, vh - 16);
          scale = Math.min(aw / W, ah / H);
          canvas.style.width = Math.floor(W * scale) + 'px';
          canvas.style.height = Math.floor(H * scale) + 'px';
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
        };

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

        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);
        applySize();
        raf = requestAnimationFrame(loop);

        const onKeyDown = (e) => {
          const code = e.code;
          if (
            code === 'Space' ||
            code === 'Enter' ||
            code === 'ArrowLeft' ||
            code === 'ArrowRight' ||
            code === 'ArrowUp' ||
            code === 'ArrowDown'
          ) {
            e.preventDefault();
          }
          if (code === 'Space') {
            if (!e.repeat && (g.state === 'menu' || g.state === 'gameover')) g.startPressed = true;
            g.keys.space = true;
          } else if (code === 'Enter') {
            if (!e.repeat) g.startPressed = true;
          } else if (code === 'ArrowLeft') {
            g.keys.left = true;
          } else if (code === 'ArrowRight') {
            g.keys.right = true;
          }
        };
        const onKeyUp = (e) => {
          if (e.code === 'Space') g.keys.space = false;
          else if (e.code === 'ArrowLeft') g.keys.left = false;
          else if (e.code === 'ArrowRight') g.keys.right = false;
        };

        // Pointer thrust: hold the left/right third of the canvas for the
        // lateral thrusters, the middle for the main engine.
        const pointers = new Map();
        const syncPointers = () => {
          g.pointerModes = new Set(pointers.values());
        };
        const modeFor = (e) => {
          const r = canvas.getBoundingClientRect();
          const fx = (e.clientX - r.left) / Math.max(1, r.width);
          return fx < 0.33 ? 'left' : fx > 0.67 ? 'right' : 'main';
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          pointers.set(e.pointerId, modeFor(e));
          syncPointers();
          if (g.state === 'menu' || g.state === 'gameover') g.startPressed = true;
        };
        const onPointerUp = (e) => {
          if (pointers.delete(e.pointerId)) syncPointers();
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
        };
      }, []);

      return h(
        'div',
        {
          ref: wrapRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            background: 'var(--dsw-alias-bg-layer-1, #0b1020)',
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
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(126, 200, 255, 0.15))',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--dsw-alias-text-strong, #e8eefc)',
                fontFamily: '"Courier New", Courier, monospace',
              },
            },
            t ? t('panel.label') : 'Lunar Lander',
          ),
          h(
            'span',
            {
              style: {
                fontSize: 11,
                color: 'var(--dsw-alias-label-secondary, #9fb3d1)',
                fontFamily: '"Courier New", Courier, monospace',
              },
            },
            t ? t('controls') : 'Thrust: Space · Steer: ← / → · Start: Enter',
          ),
        ),
        h(
          'div',
          {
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
            'aria-label': t ? t('title') : 'Lunar Lander',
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

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'lunar-lander: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 51,
              locale: NS,
              label: () => t('panel.label'),
            },
            LunarLanderIcon,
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
            LunarLanderGame,
          ),
        );
      },
    };
  },
});