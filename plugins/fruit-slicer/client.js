// Fruit Slicer — a client panel plugin: a physics-slicing arcade game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, pointer input) runs in the browser; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 44) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/fruit-slicer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'fruit-slicer.panel';
    const PANEL_ID = 'fruit-slicer';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Fruit Slicer',
        title: 'Fruit Slicer',
        controls: 'Slice: swipe the blade with the mouse or finger · Start: Enter / Space',
        controlsTouch: 'Slice: swipe the blade with your finger · Start: tap',
        score: 'SCORE',
        combo: 'COMBO',
        lives: 'LIVES',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER OR SPACE TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '水果忍者',
        title: '水果忍者',
        controls: '切水果：用鼠标或手指挥动刀刃 · 开始：回车 / 空格',
        controlsTouch: '切水果：手指挥动刀刃 · 开始：点击',
        score: '分数',
        combo: '连击',
        lives: '生命',
        gameOver: '游戏结束',
        pressStart: '按回车或空格开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: slicing already follows pointer swipes (mouse or
    // finger) with touchAction: none. The wave adds (a) tap-to-start
    // on the menu / game-over screens (previously only Enter / Space
    // started, leaving touch-only users stuck), (b) per-pointerId
    // blade tracking so extra fingers cannot corrupt an active
    // swipe, and (c) touch wording variants. Keyboard input (Enter /
    // Space start) is never gated. Auto-detected via ontouchstart /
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
    const HUD_H = 34;
    const STEP = 1000 / 60; // fixed 60 Hz simulation step
    const GRAV = 0.35; // px / frame^2
    const TRAIL_MS = 250; // blade trail fade time
    const SLICE_DIST = 28; // fruit-center distance that counts as a cut
    const START_LIVES = 3;
    const WAVE_EVERY = 480; // frames (~8 s) between fruit waves
    const FRUITS = ['orange', 'apple', 'banana', 'watermelon', 'pineapple'];
    const FRUIT_WEIGHTS = [3, 3, 2, 1.5, 2];

    // Per-type geometry, scoring and colors.
    const TYPES = {
      watermelon: { r: 30, points: 10, juice: '#ff5f6d', flesh: '#ff6b74' },
      orange: { r: 20, points: 10, juice: '#ffb14e', flesh: '#ffc46b' },
      apple: { r: 18, points: 10, juice: '#ff6b74', flesh: '#fff3d6' },
      banana: { r: 18, points: 15, juice: '#f5d442', flesh: '#fdf3c0' },
      pineapple: { r: 24, points: 20, juice: '#ffd23e', flesh: '#ffe08a' },
      bomb: { r: 19, points: 0, juice: '#9aa0ad', flesh: '#3a3d47' },
      star: { r: 17, points: 50, juice: '#ffe27a', flesh: '#fff0b0' },
    };

    // ------------------------------------------------------------------
    // Game state helpers
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // 'menu' | 'playing' | 'gameover'
        frame: 0,
        time: 0,
        score: 0,
        lives: START_LIVES,
        fruits: [],
        halves: [],
        particles: [],
        popups: [],
        trail: [],
        swipeHits: 0,
        spawnTimer: 60,
        waveTimer: WAVE_EVERY,
        wavePending: 0,
        waveGap: 0,
        flash: 0,
        pressed: { start: false },
      };
    }

    function startGame(g) {
      const fresh = createGame();
      fresh.state = 'playing';
      Object.keys(g).forEach((k) => {
        g[k] = fresh[k];
      });
    }

    function loseLife(g) {
      g.lives -= 1;
      g.flash = Math.max(g.flash, 18);
      if (g.lives <= 0) {
        g.lives = 0;
        g.state = 'gameover';
        g.trail = [];
      }
    }

    // ------------------------------------------------------------------
    // Spawning
    // ------------------------------------------------------------------
    function pickType(g) {
      const roll = Math.random();
      if (g.time > 240 && roll < 0.035) return 'star'; // rare golden bonus
      const bombChance = Math.min(0.2, 0.09 + g.time / 5000);
      if (roll < 0.035 + bombChance) return 'bomb';
      let total = 0;
      for (let i = 0; i < FRUIT_WEIGHTS.length; i += 1) total += FRUIT_WEIGHTS[i];
      let pick = Math.random() * total;
      for (let i = 0; i < FRUIT_WEIGHTS.length; i += 1) {
        pick -= FRUIT_WEIGHTS[i];
        if (pick <= 0) return FRUITS[i];
      }
      return 'orange';
    }

    function spawnFruit(g) {
      const type = pickType(g);
      const def = TYPES[type];
      const speed = 1 + Math.min(0.35, g.time / 4000); // ramps over time
      const x = W * 0.12 + Math.random() * W * 0.76;
      const vy = -(15 + Math.random() * 2.5) * speed;
      const vx = (Math.random() - 0.5) * 5 + (W / 2 - x) * 0.004;
      g.fruits.push({
        type,
        x,
        y: H + def.r + 8,
        vx,
        vy,
        r: def.r,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.09,
      });
    }

    function spawnInterval(g) {
      return Math.max(34, 88 - g.time / 25); // shrinks as time passes
    }

    // ------------------------------------------------------------------
    // Slicing
    // ------------------------------------------------------------------
    function segDist(px, py, ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      if (l2 === 0) return Math.hypot(px - ax, py - ay);
      let t = ((px - ax) * dx + (py - ay) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    function addPopup(g, x, y, text, color) {
      g.popups.push({ x, y, text, color, life: 55, max: 55 });
    }

    function addJuice(g, f) {
      const color = TYPES[f.type].juice;
      for (let i = 0; i < 10; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1 + Math.random() * 3.2;
        g.particles.push({
          x: f.x,
          y: f.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1,
          r: 1.5 + Math.random() * 2.5,
          life: 28 + Math.random() * 18,
          max: 46,
          color,
        });
      }
    }

    function sliceFruit(g, f, a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      if (f.type === 'bomb') {
        // Explosion sparks, lose a life, red flash.
        for (let i = 0; i < 14; i += 1) {
          const ang = Math.random() * Math.PI * 2;
          const sp = 1.5 + Math.random() * 4;
          g.particles.push({
            x: f.x,
            y: f.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            r: 1.5 + Math.random() * 3,
            life: 24 + Math.random() * 16,
            max: 40,
            color: i % 2 === 0 ? '#ff8c3e' : '#ffd23e',
          });
        }
        g.swipeHits = 0;
        loseLife(g);
        return;
      }

      const def = TYPES[f.type];
      g.score += def.points;
      g.swipeHits += 1;
      addPopup(g, f.x, f.y - f.r, '+' + def.points, '#ffffff');
      addJuice(g, f);

      // Two halves fly apart perpendicular to the blade direction.
      const angle = Math.atan2(dy, dx);
      for (const side of [1, -1]) {
        g.halves.push({
          type: f.type,
          x: f.x,
          y: f.y,
          vx: f.vx + nx * 3 * side + (dx / len) * 1.2,
          vy: f.vy * 0.45 - 1.5 + ny * 3 * side,
          r: f.r,
          rot: angle,
          spin: 0.12 * side + (Math.random() - 0.5) * 0.04,
          side,
        });
      }

      if (g.swipeHits === 3) {
        g.score += 30;
        addPopup(g, W / 2, HUD_H + 60, tk('combo') + ' x3', '#ffd23e');
      }
    }

    function trySliceSegment(g, a, b) {
      if (g.state !== 'playing' || !a || !b) return;
      if (Math.hypot(b.x - a.x, b.y - a.y) < 2) return;
      for (let i = g.fruits.length - 1; i >= 0; i -= 1) {
        const f = g.fruits[i];
        if (segDist(f.x, f.y, a.x, a.y, b.x, b.y) < SLICE_DIST) {
          g.fruits.splice(i, 1);
          sliceFruit(g, f, a, b);
        }
      }
    }

    function pruneTrail(g, now) {
      while (g.trail.length && now - g.trail[0].t > TRAIL_MS) g.trail.shift();
    }

    // ------------------------------------------------------------------
    // Simulation step (fixed 60 Hz)
    // ------------------------------------------------------------------
    function update(g) {
      const now = performance.now();
      g.frame += 1;
      pruneTrail(g, now);

      // Effects keep animating in every state so leftovers settle.
      for (let i = g.halves.length - 1; i >= 0; i -= 1) {
        const hf = g.halves[i];
        hf.vy += GRAV;
        hf.x += hf.vx;
        hf.y += hf.vy;
        hf.rot += hf.spin;
        if (hf.y - hf.r > H + 40) g.halves.splice(i, 1);
      }
      for (let i = g.particles.length - 1; i >= 0; i -= 1) {
        const p = g.particles[i];
        p.vy += 0.18;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 1;
        if (p.life <= 0 || p.y > H + 20) g.particles.splice(i, 1);
      }
      for (let i = g.popups.length - 1; i >= 0; i -= 1) {
        const pp = g.popups[i];
        pp.y -= 0.8;
        pp.life -= 1;
        if (pp.life <= 0) g.popups.splice(i, 1);
      }
      if (g.flash > 0) g.flash -= 1;

      if (g.state === 'playing') {
        g.time += 1;

        // Single-fruit spawns on a shrinking timer.
        g.spawnTimer -= 1;
        if (g.spawnTimer <= 0) {
          spawnFruit(g);
          g.spawnTimer = spawnInterval(g);
        }

        // Every ~8 s, a wave of 4-6 fruits launched in quick succession.
        g.waveTimer -= 1;
        if (g.waveTimer <= 0) {
          g.wavePending = 4 + Math.floor(Math.random() * 3);
          g.waveGap = 0;
          g.waveTimer = WAVE_EVERY;
        }
        if (g.wavePending > 0) {
          g.waveGap -= 1;
          if (g.waveGap <= 0) {
            spawnFruit(g);
            g.wavePending -= 1;
            g.waveGap = 8;
          }
        }

        // Fruit physics + miss detection.
        for (let i = g.fruits.length - 1; i >= 0; i -= 1) {
          const f = g.fruits[i];
          f.vy += GRAV;
          f.x += f.vx;
          f.y += f.vy;
          f.rot += f.spin;
          if (f.x < f.r && f.vx < 0) f.vx = Math.abs(f.vx);
          if (f.x > W - f.r && f.vx > 0) f.vx = -Math.abs(f.vx);
          if (f.y - f.r > H + 24) {
            g.fruits.splice(i, 1);
            if (f.type !== 'bomb') loseLife(g); // bombs falling off are fine
          }
        }
      } else if (g.pressed.start) {
        startGame(g);
      }
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------
    function drawBackground(ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#5b3f24');
      grad.addColorStop(0.55, '#46301a');
      grad.addColorStop(1, '#2c1d0d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle vertical plank lines of the dojo wall.
      ctx.lineWidth = 2;
      for (let x = 64; x < W; x += 64) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.beginPath();
        ctx.moveTo(x + 2, 0);
        ctx.lineTo(x + 2, H);
        ctx.stroke();
      }
    }

    function drawLeaf(ctx, x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = '#3f9c45';
      ctx.beginPath();
      ctx.ellipse(r * 0.5, 0, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBody(ctx, type, r, frame) {
      if (type === 'watermelon') {
        ctx.fillStyle = '#2fa04c';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = '#1b6e33';
        ctx.lineWidth = r * 0.26;
        for (let i = -2; i <= 2; i += 1) {
          ctx.beginPath();
          ctx.moveTo(i * r * 0.45 - r * 0.18, -r * 1.1);
          ctx.quadraticCurveTo(i * r * 0.45 + r * 0.22, 0, i * r * 0.45 - r * 0.18, r * 1.1);
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.28, r * 0.16, -0.7, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (type === 'orange') {
        ctx.fillStyle = '#f79a2e';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * Math.PI * 2 + 0.6;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.3, r * 0.16, -0.7, 0, Math.PI * 2);
        ctx.fill();
        drawLeaf(ctx, r * 0.15, -r * 0.95, r * 0.6, -0.5);
        return;
      }
      if (type === 'apple') {
        ctx.fillStyle = '#e64550';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6b4226';
        ctx.lineWidth = r * 0.14;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.85);
        ctx.quadraticCurveTo(r * 0.15, -r * 1.15, r * 0.05, -r * 1.3);
        ctx.stroke();
        drawLeaf(ctx, r * 0.25, -r * 1.05, r * 0.55, -0.4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.26, r * 0.14, -0.7, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (type === 'banana') {
        ctx.fillStyle = '#f2d343';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c9a92c';
        ctx.lineWidth = r * 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.fillStyle = '#8a6b2f';
        ctx.beginPath();
        ctx.arc(-r * 0.82, 0, r * 0.16, 0, Math.PI * 2);
        ctx.arc(r * 0.82, 0, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.3, -r * 0.4, r * 0.3, r * 0.15, -0.6, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (type === 'pineapple') {
        ctx.fillStyle = '#d99a2b';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = 'rgba(120, 78, 15, 0.55)';
        ctx.lineWidth = 1.5;
        for (let i = -3; i <= 3; i += 1) {
          ctx.beginPath();
          ctx.moveTo(-r * 1.2, i * r * 0.42 - r);
          ctx.lineTo(r * 1.2, i * r * 0.42 + r);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(r * 1.2, i * r * 0.42 - r);
          ctx.lineTo(-r * 1.2, i * r * 0.42 + r);
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#3f9c45';
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(i * r * 0.3 - r * 0.14, -r * 0.9);
          ctx.lineTo(i * r * 0.42, -r * 1.55);
          ctx.lineTo(i * r * 0.3 + r * 0.2, -r * 0.85);
          ctx.closePath();
          ctx.fill();
        }
        return;
      }
      if (type === 'bomb') {
        ctx.fillStyle = '#191a22';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.3, r * 0.18, -0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#565b68';
        ctx.fillRect(-r * 0.22, -r * 1.18, r * 0.44, r * 0.34);
        ctx.strokeStyle = '#8a6b3f';
        ctx.lineWidth = r * 0.14;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.15);
        ctx.quadraticCurveTo(r * 0.55, -r * 1.5, r * 0.45, -r * 1.8);
        ctx.stroke();
        const spark = 2 + Math.sin(frame * 0.5) * 1.2;
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.arc(r * 0.45, -r * 1.8, spark, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff8c3e';
        ctx.beginPath();
        ctx.arc(r * 0.45, -r * 1.8, spark * 0.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      // star — golden five-pointed star fruit
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = '#c9931a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(-r * 0.25, -r * 0.3, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawFruit(ctx, f, frame) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      drawBody(ctx, f.type, f.r, frame);
      ctx.restore();
    }

    function drawHalf(ctx, hf) {
      ctx.save();
      ctx.translate(hf.x, hf.y);
      ctx.rotate(hf.rot);
      ctx.beginPath();
      const w = hf.r * 2 + 4;
      ctx.rect(-hf.r - 2, hf.side > 0 ? 0 : -hf.r - 2, w, hf.r + 2);
      ctx.clip();
      drawBody(ctx, hf.type, hf.r, 0);
      // Flesh inside the cut.
      ctx.fillStyle = TYPES[hf.type].flesh;
      ctx.beginPath();
      ctx.arc(0, 0, hf.r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      if (hf.type === 'watermelon') {
        ctx.fillStyle = '#26221c';
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.ellipse(i * hf.r * 0.35, hf.side * hf.r * 0.35, 1.6, 2.6, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawParticles(ctx, g) {
      for (const p of g.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawTrail(ctx, g, now) {
      const pts = g.trail;
      if (pts.length < 2) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i += 1) {
        const p = pts[i];
        const q = pts[i - 1];
        const age = now - p.t;
        if (age > TRAIL_MS) continue;
        const k = 1 - age / TRAIL_MS;
        // Cyan glow, then white core.
        ctx.strokeStyle = 'rgba(120, 225, 255, ' + (0.35 * k).toFixed(3) + ')';
        ctx.lineWidth = 2 + 7 * k;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.9 * k).toFixed(3) + ')';
        ctx.lineWidth = 1 + 3.5 * k;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }

    function drawPopups(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px system-ui, sans-serif';
      for (const pp of g.popups) {
        ctx.globalAlpha = Math.max(0, pp.life / pp.max);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawHeart(ctx, x, y, size, filled) {
      ctx.fillStyle = filled ? '#ff5566' : 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.moveTo(x, y + size * 0.32);
      ctx.bezierCurveTo(
        x - size * 0.55, y - size * 0.28,
        x - size * 0.18, y - size * 0.55,
        x, y - size * 0.18,
      );
      ctx.bezierCurveTo(
        x + size * 0.18, y - size * 0.55,
        x + size * 0.55, y - size * 0.28,
        x, y + size * 0.32,
      );
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tk('score') + '  ' + String(g.score).padStart(6, '0'), 12, HUD_H / 2 + 1);

      if (g.state === 'playing' && g.swipeHits >= 2) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(tk('combo') + ' x' + g.swipeHits, W / 2, HUD_H / 2 + 1);
      }

      ctx.textAlign = 'right';
      for (let i = 0; i < START_LIVES; i += 1) {
        drawHeart(ctx, W - 18 - i * 22, HUD_H / 2, 14, i < g.lives);
      }
    }

    function drawOverlayText(ctx, g) {
      ctx.fillStyle = 'rgba(10, 6, 2, 0.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (g.state === 'menu') {
        // Decorative fruit behind the title.
        const demo = [
          { type: 'watermelon', x: W * 0.25, y: H * 0.62, r: 30 },
          { type: 'orange', x: W * 0.5, y: H * 0.7, r: 20 },
          { type: 'apple', x: W * 0.75, y: H * 0.6, r: 18 },
        ];
        for (const d of demo) {
          ctx.save();
          ctx.translate(d.x, d.y);
          drawBody(ctx, d.type, d.r, 0);
          ctx.restore();
        }
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 40px system-ui, sans-serif';
        ctx.fillText(tk('title'), W / 2, H * 0.32);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(
          touchUIFlag ? tk('controlsTouch') : tk('controls'),
          W / 2,
          H * 0.44,
        );
      } else {
        ctx.fillStyle = '#ff5566';
        ctx.font = 'bold 40px system-ui, sans-serif';
        ctx.fillText(tk('gameOver'), W / 2, H * 0.34);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText(tk('score') + '  ' + g.score, W / 2, H * 0.46);
      }

      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          H * 0.82,
        );
      }
    }

    function draw(ctx, g, now) {
      drawBackground(ctx);
      for (const hf of g.halves) drawHalf(ctx, hf);
      for (const f of g.fruits) drawFruit(ctx, f, g.frame);
      drawParticles(ctx, g);
      drawTrail(ctx, g, now);
      drawPopups(ctx, g);
      drawHUD(ctx, g);
      if (g.state !== 'playing') drawOverlayText(ctx, g);
      if (g.flash > 0) {
        ctx.fillStyle = 'rgba(255, 40, 40, ' + ((g.flash / 18) * 0.35).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    // ------------------------------------------------------------------
    // Icon
    // ------------------------------------------------------------------
    function FruitSlicerIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: props.size || 20,
          height: props.size || 20,
          'aria-hidden': true,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 170, 80, 0.45)',
          'stroke-width': 2,
        }),
        h('g', { transform: 'translate(24, 28) rotate(-20)' },
          h('path', { d: 'M0,-12 A12,12 0 0 1 0,12 Z', fill: '#f79a2e' }),
          h('path', { d: 'M0,-8.5 A8.5,8.5 0 0 1 0,8.5 Z', fill: '#ffcf7d' }),
        ),
        h('g', { transform: 'translate(40, 38) rotate(155)' },
          h('path', { d: 'M0,-11 A11,11 0 0 1 0,11 Z', fill: '#f79a2e' }),
          h('path', { d: 'M0,-7.5 A7.5,7.5 0 0 1 0,7.5 Z', fill: '#ffcf7d' }),
        ),
        h('path', {
          d: 'M10 54 L54 10',
          stroke: 'rgba(150, 230, 255, 0.85)',
          'stroke-width': 4,
          'stroke-linecap': 'round',
          fill: 'none',
        }),
        h('path', {
          d: 'M12 52 L52 12',
          stroke: '#ffffff',
          'stroke-width': 1.5,
          'stroke-linecap': 'round',
          fill: 'none',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component
    // ------------------------------------------------------------------
    function FruitSlicerGame() {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: tap-to-start + wording variants.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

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
        let pointerDown = false;
        // The pointerId currently driving the blade; extra fingers
        // are ignored so an active swipe cannot be corrupted.
        let slicePointerId = null;

        const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

        const applySize = () => {
          const r = wrap.getBoundingClientRect();
          const vw = r.width >= 10 ? r.width : 680;
          const vh = r.height >= 10 ? r.height : 480;
          scale = Math.min((vw - 16) / W, (vh - 16) / H);
          if (!Number.isFinite(scale) || scale <= 0) scale = 1;
          const d = dpr();
          canvas.width = Math.max(1, Math.round(W * scale * d));
          canvas.height = Math.max(1, Math.round(H * scale * d));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') {
            // Touch: tapping the canvas starts from the menu /
            // game-over screens (Enter / Space still work everywhere).
            if (g.state === 'menu' || g.state === 'gameover') {
              g.pressed.start = true;
            }
            return;
          }
          // One blade at a time: ignore fingers that are not the one
          // driving the current swipe.
          if (slicePointerId !== null) return;
          slicePointerId = e.pointerId;
          pointerDown = true;
          const p = toLogical(e);
          p.t = performance.now();
          g.trail = [p];
          g.swipeHits = 0;
        };
        const onPointerMove = (e) => {
          if (!pointerDown || e.pointerId !== slicePointerId) return;
          e.preventDefault();
          const p = toLogical(e);
          p.t = performance.now();
          const prev = g.trail[g.trail.length - 1];
          g.trail.push(p);
          pruneTrail(g, p.t);
          trySliceSegment(g, prev, p);
        };
        const onPointerUp = (e) => {
          if (e && e.pointerId !== undefined && e.pointerId !== slicePointerId) {
            return;
          }
          pointerDown = false;
          slicePointerId = null;
        };
        const onKeyDown = (e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
            e.preventDefault();
            if (!e.repeat) g.pressed.start = true;
          }
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('keydown', onKeyDown);

        const frame = (now) => {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps += 1;
          }
          if (steps === 5) acc = 0;
          const d = dpr();
          ctx.setTransform(scale * d, 0, 0, scale * d, 0, 0);
          draw(ctx, g, now);
        };
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointercancel', onPointerUp);
          window.removeEventListener('pointerup', onPointerUp);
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
                whiteSpace: 'nowrap',
              },
            },
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                textAlign: 'right',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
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
              touchAction: 'none',
              borderRadius: 8,
              boxShadow: '0 4px 24px rgba(0, 0, 0, 0.45)',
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
          'fruit-slicer: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 44,
              locale: NS,
              label: () => t('panel.label'),
            },
            FruitSlicerIcon,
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
            FruitSlicerGame,
          ),
        );
      },
    };
  },
});