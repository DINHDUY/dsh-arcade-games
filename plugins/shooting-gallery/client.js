// Shooting Gallery — a client panel plugin: a fairground target-shooting
// arcade game presented as a native Harness Web UI panel. Everything (game
// loop, rendering, pointer input) runs in the browser on an HTML5 canvas;
// the host side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 46) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/shooting-gallery',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'shooting-gallery.panel';
    const PANEL_ID = 'shooting-gallery';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Shooting Gallery',
        title: 'Shooting Gallery',
        controls:
          'Aim: mouse · Fire: click · Reload: R · Start: Enter / Space',
        controlsTouch: 'Aim: touch · Fire: tap · Reload: tap the AMMO strip · Start: tap',
        score: 'SCORE',
        ammo: 'AMMO',
        time: 'TIME',
        accuracy: 'ACCURACY',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
        reload: 'PRESS R TO RELOAD',
        reloadTouch: 'TAP AMMO TO RELOAD',
      },

      zh: {
        'panel.label': '射击馆',
        title: '射击馆',
        controls: '瞄准：鼠标 · 射击：点击 · 装弹：R · 开始：回车 / 空格',
        controlsTouch: '瞄准：触摸 · 射击：点击 · 装弹：点击弹药条 · 开始：点击',
        score: '分数',
        ammo: '弹药',
        time: '时间',
        accuracy: '命中率',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
        reload: '按 R 键装弹',
        reloadTouch: '点击弹药条装弹',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: aiming / firing / reloading / starting already
    // follow pointer events (tap the AMMO strip reloads; touchAction
    // none pre-existing). The wave adds touch wording variants
    // ("Aim: touch · Fire: tap · Reload: tap the AMMO strip",
    // "TAP TO START", "TAP AMMO TO RELOAD") on touch-capable
    // devices. Keyboard input (R reload, Enter/Space start) is never
    // gated. Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation / pointer
    // changes.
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
    const W = 640;
    const H = 480;
    const HUD_H = 28; // top HUD strip
    const AWNING_H = 36; // striped awning below the HUD
    const RAIL_Y = [164, 264, 364]; // three horizontal target rails
    const GAME_TIME = 60; // seconds per game
    const MAG_SIZE = 6; // rounds per magazine
    const RELOAD_TICKS = 48; // 0.8 s at 60 Hz
    const AMMO_X = 300; // ammo icon strip position in the HUD
    const AMMO_W = 88;
    const AMMO_Y = 7;
    const AMMO_H = 14;

    // Target catalogue. Weights are relative spawn chances.
    const TARGET_TYPES = {
      duck: { points: 10, speed: 62, radius: 16, weight: 0.3 },
      fast: { points: 25, speed: 135, radius: 11, weight: 0.22 },
      rabbit: { points: 15, speed: 46, radius: 15, weight: 0.24 },
      dove: { points: -20, speed: 72, radius: 15, weight: 0.16 },
      star: { points: 50, speed: 195, radius: 13, weight: 0.08 },
    };
    const TYPE_NAMES = Object.keys(TARGET_TYPES);
    const TYPE_TOTAL_WEIGHT = TYPE_NAMES.reduce(
      (sum, k) => sum + TARGET_TYPES[k].weight,
      0,
    );

    function pickType() {
      let roll = Math.random() * TYPE_TOTAL_WEIGHT;
      for (let i = 0; i < TYPE_NAMES.length; i++) {
        const k = TYPE_NAMES[i];
        roll -= TARGET_TYPES[k].weight;
        if (roll <= 0) return k;
      }
      return 'duck';
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    // ------------------------------------------------------------------
    // Game state
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // 'menu' | 'playing' | 'gameover'
        frame: 0,
        score: 0,
        timeLeft: GAME_TIME,
        ammo: MAG_SIZE,
        reloading: false,
        reloadT: 0,
        combo: 0,
        bestCombo: 0,
        shots: 0,
        hits: 0,
        hitsThisWave: 0,
        speedMult: 1,
        targets: [],
        popups: [],
        holes: [],
        flash: 0, // muzzle-flash ticks remaining
        hintT: 0, // reload-hint ticks remaining
        aim: { x: W / 2, y: H / 2 },
        railCounts: [],
      };
      resetBooth(g);
      return g;
    }

    function resetBooth(g) {
      g.score = 0;
      g.timeLeft = GAME_TIME;
      g.ammo = MAG_SIZE;
      g.reloading = false;
      g.reloadT = 0;
      g.combo = 0;
      g.bestCombo = 0;
      g.shots = 0;
      g.hits = 0;
      g.hitsThisWave = 0;
      g.speedMult = 1;
      g.targets = [];
      g.popups = [];
      g.holes = [];
      g.flash = 0;
      g.hintT = 0;
      g.aim.x = W / 2;
      g.aim.y = H / 2;
      // 3–5 targets per rail, respawned continuously.
      g.railCounts = RAIL_Y.map(() => 3 + Math.floor(Math.random() * 3));
      for (let r = 0; r < RAIL_Y.length; r++) {
        for (let i = 0; i < g.railCounts[r]; i++) {
          g.targets.push(makeTarget(g, r, true));
        }
      }
    }

    function makeTarget(g, rail, anywhere) {
      const type = pickType();
      const cfg = TARGET_TYPES[type];
      const dir = Math.random() < 0.5 ? 1 : -1;
      return {
        type,
        rail,
        x: anywhere ? 40 + Math.random() * (W - 80) : dir === 1 ? -30 : W + 30,
        y: RAIL_Y[rail] - 14,
        dir,
        speed: cfg.speed * (0.85 + Math.random() * 0.3),
        entered: anywhere,
        state: 'live', // 'live' | 'knock'
        rot: 0,
        vx: 0,
        vy: 0,
        t: 0,
        bob: Math.random() * Math.PI * 2,
      };
    }

    function startGame(g) {
      resetBooth(g);
      g.state = 'playing';
    }

    function startReload(g) {
      if (g.state !== 'playing' || g.reloading || g.ammo >= MAG_SIZE) return;
      g.reloading = true;
      g.reloadT = RELOAD_TICKS;
    }

    function fire(g, x, y) {
      if (g.state !== 'playing') return;
      if (g.reloading || g.ammo <= 0) {
        if (!g.reloading && g.ammo <= 0) g.hintT = 90;
        return;
      }
      g.ammo--;
      g.shots++;
      g.flash = 6;
      if (g.ammo === 0) g.hintT = 90;

      // Hit test: nearest live target within radius + 4px forgiveness.
      let best = null;
      let bestD = Infinity;
      for (let i = 0; i < g.targets.length; i++) {
        const t = g.targets[i];
        if (t.state !== 'live') continue;
        const d = Math.hypot(t.x - x, t.y - y);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      if (best) {
        const cfg = TARGET_TYPES[best.type];
        if (bestD <= cfg.radius + 4) {
          knockTarget(g, best, x);
          return;
        }
      }
      // Miss: bullet hole on the backdrop, combo reset.
      g.combo = 0;
      g.holes.push({ x, y, t: 0 });
    }

    function knockTarget(g, t, aimX) {
      const cfg = TARGET_TYPES[t.type];
      t.state = 'knock';
      t.t = 0;
      t.vx = (t.x >= aimX ? 1 : -1) * (1.5 + Math.random());
      t.vy = -3.2;
      if (t.type === 'dove') {
        // Protected target: penalty and combo reset.
        g.score = Math.max(0, g.score + cfg.points);
        g.combo = 0;
        g.popups.push({
          x: t.x,
          y: t.y - 12,
          text: 'OOPS -20',
          t: 0,
          color: '#ff6b6b',
        });
        return;
      }
      g.hits++;
      g.combo++;
      if (g.combo > g.bestCombo) g.bestCombo = g.combo;
      let pts = cfg.points;
      let label = '+' + pts;
      if (g.combo % 5 === 0) {
        const bonus = g.combo * 2;
        pts += bonus;
        label = '+' + pts + ' ×' + g.combo;
      }
      g.score += pts;
      g.popups.push({
        x: t.x,
        y: t.y - 12,
        text: label,
        t: 0,
        color: t.type === 'star' ? '#ffd23e' : '#9dffb0',
      });
      // Wave escalation: every 10 hits all rails speed up 15%.
      g.hitsThisWave++;
      if (g.hitsThisWave >= 10) {
        g.hitsThisWave = 0;
        g.speedMult = Math.min(3, g.speedMult * 1.15);
      }
    }

    // ------------------------------------------------------------------
    // Simulation step (fixed 60 Hz)
    // ------------------------------------------------------------------
    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;
      const dt = 1 / 60;

      g.timeLeft -= dt;
      if (g.timeLeft <= 0) {
        g.timeLeft = 0;
        g.state = 'gameover';
        return;
      }

      if (g.reloading) {
        g.reloadT--;
        if (g.reloadT <= 0) {
          g.reloading = false;
          g.ammo = MAG_SIZE;
        }
      }

      for (let i = g.targets.length - 1; i >= 0; i--) {
        const t = g.targets[i];
        if (t.state === 'live') {
          t.x += t.dir * t.speed * g.speedMult * dt;
          if (!t.entered) {
            if (
              (t.dir === 1 && t.x > 24) ||
              (t.dir === -1 && t.x < W - 24)
            ) {
              t.entered = true;
            }
          } else if (t.x > W - 24 && t.dir === 1) {
            t.dir = -1;
          } else if (t.x < 24 && t.dir === -1) {
            t.dir = 1;
          }
          t.bob += 0.08;
        } else {
          // Knocked-over animation: tumble and slide off the rail.
          t.t++;
          t.vy += 0.25;
          t.x += t.vx;
          t.y += t.vy;
          t.rot += 0.22 * (t.vx >= 0 ? 1 : -1);
          if (t.t > 45 || t.y > H + 40) g.targets.splice(i, 1);
        }
      }

      // Keep 3–5 live targets on each rail, respawning at the edges.
      for (let r = 0; r < RAIL_Y.length; r++) {
        let live = 0;
        for (let i = 0; i < g.targets.length; i++) {
          const t = g.targets[i];
          if (t.rail === r && t.state === 'live') live++;
        }
        if (live < g.railCounts[r] && g.frame % 30 === (r * 7) % 30) {
          g.targets.push(makeTarget(g, r, false));
        }
      }

      for (let i = g.popups.length - 1; i >= 0; i--) {
        const p = g.popups[i];
        p.t++;
        p.y -= 0.6;
        if (p.t > 60) g.popups.splice(i, 1);
      }
      for (let i = g.holes.length - 1; i >= 0; i--) {
        const hl = g.holes[i];
        hl.t++;
        if (hl.t > 180) g.holes.splice(i, 1); // fade after 3 s
      }
      if (g.flash > 0) g.flash--;
      if (g.hintT > 0) g.hintT--;
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------
    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawBooth(ctx, g) {
      // Wooden plank backdrop.
      const top = HUD_H + AWNING_H;
      ctx.fillStyle = '#7a4f2c';
      ctx.fillRect(0, top, W, H - top);
      for (let x = 0; x < W; x += 64) {
        ctx.fillStyle = (x / 64) % 2 === 0 ? '#8a5a33' : '#7f5230';
        ctx.fillRect(x, top, 64, H - top);
        ctx.strokeStyle = 'rgba(60, 36, 16, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, top);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      // A few nail dots.
      ctx.fillStyle = 'rgba(40, 24, 10, 0.6)';
      for (let x = 32; x < W; x += 64) {
        for (let y = top + 24; y < H; y += 96) {
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Striped awning with scalloped bottom edge.
      const stripeW = 40;
      for (let x = 0, i = 0; x < W; x += stripeW, i++) {
        ctx.fillStyle = i % 2 === 0 ? '#d64545' : '#f5eeda';
        ctx.fillRect(x, HUD_H, stripeW, AWNING_H);
        ctx.beginPath();
        ctx.arc(x + stripeW / 2, HUD_H + AWNING_H, stripeW / 2, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(60, 20, 20, 0.35)';
      ctx.fillRect(0, HUD_H, W, 3);

      // Three wooden rails.
      for (let r = 0; r < RAIL_Y.length; r++) {
        const y = RAIL_Y[r];
        ctx.fillStyle = '#5d3a1e';
        ctx.fillRect(14, y, W - 28, 8);
        ctx.fillStyle = '#a06a3a';
        ctx.fillRect(14, y, W - 28, 2);
        ctx.fillStyle = '#4a2d15';
        ctx.fillRect(14, y + 6, W - 28, 2);
      }
    }

    function drawDuck(ctx, t, scale, bodyColor) {
      // Duck: body + head + beak, facing travel direction.
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(scale, scale);
      const d = t.dir;
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.ellipse(0, 3, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(d * 10, -8, 7, 0, Math.PI * 2);
      ctx.fill();
      // Beak.
      ctx.fillStyle = '#f08c1e';
      ctx.beginPath();
      ctx.moveTo(d * 15, -10);
      ctx.lineTo(d * 23, -7);
      ctx.lineTo(d * 15, -4);
      ctx.closePath();
      ctx.fill();
      // Eye.
      ctx.fillStyle = '#20160a';
      ctx.beginPath();
      ctx.arc(d * 12, -10, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawRabbit(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      const bobY = Math.sin(t.bob) * 1.5;
      ctx.translate(0, bobY);
      // Ears.
      ctx.fillStyle = '#ff9fb6';
      ctx.beginPath();
      ctx.ellipse(-4, -18, 3.5, 10, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(4, -18, 3.5, 10, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffc9d6';
      ctx.beginPath();
      ctx.ellipse(-4, -17, 1.6, 6, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(4, -17, 1.6, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
      // Body and head.
      ctx.fillStyle = '#ff9fb6';
      ctx.beginPath();
      ctx.ellipse(0, 4, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -8, 7, 0, Math.PI * 2);
      ctx.fill();
      // Face.
      ctx.fillStyle = '#20160a';
      ctx.beginPath();
      ctx.arc(-2.5, -9, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(2.5, -9, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawDove(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      // White dove body.
      ctx.fillStyle = '#f4f4f4';
      ctx.beginPath();
      ctx.ellipse(0, 2, 13, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(t.dir * 9, -7, 6, 0, Math.PI * 2);
      ctx.fill();
      // Wing.
      ctx.fillStyle = '#dcdcdc';
      ctx.beginPath();
      ctx.ellipse(-t.dir * 2, 0, 8, 5, -0.3 * t.dir, 0, Math.PI * 2);
      ctx.fill();
      // Beak.
      ctx.fillStyle = '#f0b040';
      ctx.beginPath();
      ctx.moveTo(t.dir * 14, -8);
      ctx.lineTo(t.dir * 20, -6);
      ctx.lineTo(t.dir * 14, -4);
      ctx.closePath();
      ctx.fill();
      // "Don't shoot" marker: red band across the body.
      ctx.fillStyle = '#e03c3c';
      ctx.fillRect(-13, -2, 26, 5);
      ctx.restore();
    }

    function drawStar(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(Math.sin(t.bob * 0.6) * 0.15);
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 13 : 5.5;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawTargets(ctx, g) {
      for (let i = 0; i < g.targets.length; i++) {
        const t = g.targets[i];
        ctx.save();
        if (t.state === 'knock') {
          ctx.globalAlpha = Math.max(0, 1 - t.t / 45);
          ctx.translate(t.x, t.y);
          ctx.rotate(t.rot);
          ctx.translate(-t.x, -t.y);
        }
        switch (t.type) {
          case 'duck':
            drawDuck(ctx, t, 1, '#ffd23e');
            break;
          case 'fast':
            drawDuck(ctx, t, 0.7, '#ffb02e');
            break;
          case 'rabbit':
            drawRabbit(ctx, t);
            break;
          case 'dove':
            drawDove(ctx, t);
            break;
          case 'star':
            drawStar(ctx, t);
            break;
          default:
            break;
        }
        ctx.restore();
      }
    }

    function drawEffects(ctx, g) {
      // Bullet holes (fade over 3 s).
      for (let i = 0; i < g.holes.length; i++) {
        const hl = g.holes[i];
        const a = Math.max(0, 1 - hl.t / 180);
        ctx.fillStyle = 'rgba(30, 18, 8, ' + (0.85 * a).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(hl.x, hl.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 12, 6, ' + (0.5 * a).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(hl.x, hl.y, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Score popups floating up.
      ctx.textAlign = 'center';
      ctx.font = 'bold 13px monospace';
      for (let i = 0; i < g.popups.length; i++) {
        const p = g.popups[i];
        const a = Math.max(0, 1 - p.t / 60);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
      }
    }

    function drawGun(ctx, g) {
      const px = W / 2;
      const py = H - 14;
      const ang = Math.atan2(g.aim.y - py, g.aim.x - px);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      // Barrel pointing at the crosshair.
      ctx.fillStyle = '#2b2b30';
      ctx.fillRect(6, -6, 48, 12);
      ctx.fillStyle = '#4a4a52';
      ctx.fillRect(6, -6, 48, 4);
      ctx.fillStyle = '#1c1c20';
      ctx.fillRect(48, -7, 8, 14);
      // Muzzle flash.
      if (g.flash > 0) {
        const r = 10 + g.flash;
        const grad = ctx.createRadialGradient(58, 0, 2, 58, 0, r);
        grad.addColorStop(0, 'rgba(255, 240, 160, 0.95)');
        grad.addColorStop(0.5, 'rgba(255, 170, 60, 0.7)');
        grad.addColorStop(1, 'rgba(255, 120, 30, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(58, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // Wooden grip base.
      ctx.fillStyle = '#6b4423';
      ctx.beginPath();
      ctx.arc(px, py + 8, 18, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#8a5a33';
      ctx.fillRect(px - 18, py + 4, 36, 10);
    }

    function drawCrosshair(ctx, g) {
      // Slight idle sway on the visual reticle.
      const sx = Math.sin(g.frame * 0.05) * 1.6;
      const sy = Math.cos(g.frame * 0.043) * 1.6;
      const x = g.aim.x + sx;
      const y = g.aim.y + sy;
      ctx.strokeStyle = '#ff5555';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 22, y);
      ctx.lineTo(x - 8, y);
      ctx.moveTo(x + 8, y);
      ctx.lineTo(x + 22, y);
      ctx.moveTo(x, y - 22);
      ctx.lineTo(x, y - 8);
      ctx.moveTo(x, y + 8);
      ctx.lineTo(x, y + 22);
      ctx.stroke();
      ctx.fillStyle = '#ff5555';
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawHud(ctx, g) {
      ctx.fillStyle = 'rgba(18, 12, 6, 0.94)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.fillStyle = 'rgba(255, 210, 140, 0.35)';
      ctx.fillRect(0, HUD_H - 1, W, 1);

      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const midY = HUD_H / 2 + 1;

      // Score.
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(6, '0'), 10, midY);

      // Time countdown.
      ctx.fillStyle = g.timeLeft <= 10 && blinkOn(g) ? '#ff6b6b' : '#ffd9a0';
      ctx.fillText(
        tk('time') + ' ' + String(Math.ceil(g.timeLeft)).padStart(2, '0'),
        170,
        midY,
      );

      // Ammo label + bullet icons (clickable to reload).
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText(tk('ammo'), 262, midY);
      for (let i = 0; i < MAG_SIZE; i++) {
        const bx = AMMO_X + i * 14;
        if (i < g.ammo) {
          ctx.fillStyle = '#d9a441';
          ctx.fillRect(bx, AMMO_Y, 8, AMMO_H);
          ctx.fillStyle = '#8a5f1e';
          ctx.fillRect(bx, AMMO_Y + AMMO_H - 4, 8, 4);
        } else {
          ctx.strokeStyle = 'rgba(217, 164, 65, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, AMMO_Y + 0.5, 8, AMMO_H - 1);
        }
      }
      // Reload progress bar.
      if (g.reloading) {
        const prog = 1 - g.reloadT / RELOAD_TICKS;
        ctx.fillStyle = 'rgba(126, 200, 255, 0.35)';
        ctx.fillRect(AMMO_X, AMMO_Y + AMMO_H + 1, AMMO_W, 3);
        ctx.fillStyle = '#7ec8ff';
        ctx.fillRect(AMMO_X, AMMO_Y + AMMO_H + 1, AMMO_W * prog, 3);
      }

      // Combo (symbol-only so it needs no translation).
      if (g.combo >= 2) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffd23e';
        ctx.fillText('×' + g.combo, W - 10, midY);
      }
      ctx.textBaseline = 'alphabetic';
    }

    function drawReloadHint(ctx, g) {
      if (g.hintT <= 0 || !blinkOn(g)) return;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(
        touchUIFlag ? tk('reloadTouch') : tk('reload'),
        W / 2,
        H - 52,
      );
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(10, 8, 4, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';

      if (g.state === 'menu') {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 30px monospace';
        ctx.fillText(tk('title'), W / 2, H / 2 - 60);
        ctx.fillStyle = '#ffd9a0';
        ctx.font = '12px monospace';
        ctx.fillText(
          touchUIFlag ? tk('controlsTouch') : tk('controls'),
          W / 2,
          H / 2 - 20,
        );
        if (blinkOn(g)) {
          ctx.fillStyle = '#f5eeda';
          ctx.font = 'bold 14px monospace';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 30,
          );
        }
      } else if (g.state === 'gameover') {
        ctx.fillStyle = '#ff6b6b';
        ctx.font = 'bold 30px monospace';
        ctx.fillText(tk('gameOver'), W / 2, H / 2 - 70);
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(tk('score') + ' ' + g.score, W / 2, H / 2 - 26);
        const acc = g.shots > 0 ? Math.round((g.hits / g.shots) * 100) : 0;
        ctx.fillStyle = '#ffd9a0';
        ctx.font = '13px monospace';
        ctx.fillText(
          tk('accuracy') + ' ' + acc + '%  ·  ×' + g.bestCombo,
          W / 2,
          H / 2 + 4,
        );
        if (blinkOn(g)) {
          ctx.fillStyle = '#f5eeda';
          ctx.font = 'bold 14px monospace';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 48,
          );
        }
      }
    }

    function render(ctx, g, scale, dpr) {
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawBooth(ctx, g);
      drawTargets(ctx, g);
      drawEffects(ctx, g);
      drawGun(ctx, g);
      drawHud(ctx, g);
      if (g.state === 'playing') {
        drawCrosshair(ctx, g);
        drawReloadHint(ctx, g);
      }
      if (g.state !== 'playing') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // React components
    // ------------------------------------------------------------------
    function ShootingGalleryIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: props && props.size ? props.size : 20,
          height: props && props.size ? props.size : 20,
          'aria-hidden': true,
          focusable: false,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(230, 120, 80, 0.45)',
          'stroke-width': 2,
        }),
        h('circle', {
          cx: 32,
          cy: 32,
          r: 16,
          fill: 'none',
          stroke: '#ff6b5e',
          'stroke-width': 3,
        }),
        h('circle', {
          cx: 32,
          cy: 32,
          r: 8,
          fill: 'none',
          stroke: '#f5eeda',
          'stroke-width': 3,
        }),
        h('circle', { cx: 32, cy: 32, r: 3, fill: '#ffd23e' }),
        h('line', {
          x1: 32,
          y1: 6,
          x2: 32,
          y2: 14,
          stroke: '#ffd23e',
          'stroke-width': 2.5,
        }),
        h('line', {
          x1: 32,
          y1: 50,
          x2: 32,
          y2: 58,
          stroke: '#ffd23e',
          'stroke-width': 2.5,
        }),
        h('line', {
          x1: 6,
          y1: 32,
          x2: 14,
          y2: 32,
          stroke: '#ffd23e',
          'stroke-width': 2.5,
        }),
        h('line', {
          x1: 50,
          y1: 32,
          x2: 58,
          y2: 32,
          stroke: '#ffd23e',
          'stroke-width': 2.5,
        }),
      );
    }

    function ShootingGalleryGame() {
      // Touch device auto-detection: wording variants only (tap /
      // pointer controls already work).
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let scale = 1;
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;

        function fit() {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          let aw = wrap.clientWidth;
          let ah = wrap.clientHeight;
          if (!aw || !ah) {
            aw = Math.max(window.innerWidth - 60, 320);
            ah = Math.max(window.innerHeight - 160, 240);
          }
          scale = Math.min(aw / W, ah / H) || 1;
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = Math.round(W * scale) + 'px';
          canvas.style.height = Math.round(H * scale) + 'px';
        }

        const ro = new ResizeObserver(fit);
        ro.observe(wrap);
        fit();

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
          if (steps === 5) acc = 0;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          render(ctx, g, scale, dpr);
        }
        raf = requestAnimationFrame(frame);

        // ---- Input -----------------------------------------------------
        function toLocal(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: clamp((e.clientX - r.left) / scale, 0, W),
            y: clamp((e.clientY - r.top) / scale, 0, H),
          };
        }

        function onPointerMove(e) {
          e.preventDefault();
          const p = toLocal(e);
          g.aim.x = p.x;
          g.aim.y = p.y;
        }

        function onPointerDown(e) {
          e.preventDefault();
          const p = toLocal(e);
          g.aim.x = p.x;
          g.aim.y = p.y;
          if (g.state === 'menu' || g.state === 'gameover') {
            startGame(g);
            return;
          }
          // Clicking the ammo strip in the HUD reloads.
          if (
            p.y <= HUD_H &&
            p.x >= AMMO_X - 8 &&
            p.x <= AMMO_X + AMMO_W + 8
          ) {
            startReload(g);
            return;
          }
          fire(g, p.x, p.y);
        }

        function onKeyDown(e) {
          if (e.code === 'KeyR') {
            e.preventDefault();
            startReload(g);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            if (g.state !== 'playing') startGame(g);
          }
        }

        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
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
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 11,
                color: 'var(--dsw-alias-label-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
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
              touchAction: 'none',
              cursor: 'none',
              display: 'block',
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
          'shooting-gallery: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 46,
              locale: NS,
              label: () => t('panel.label'),
            },
            ShootingGalleryIcon,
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
            ShootingGalleryGame,
          ),
        );
      },
    };
  },
});