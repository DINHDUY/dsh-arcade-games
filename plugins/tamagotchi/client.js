// Tamagotchi — a client panel plugin: a canvas virtual pet presented as a
// native Harness Web UI panel. Everything (pet simulation, rendering,
// input) runs in the browser; the host side is a stub. Left-nav entry
// (sidebar.panellist, order 96) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/tamagotchi',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'tamagotchi.panel';
    const PANEL_ID = 'tamagotchi';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share an identical key
    // set (14 keys).
    const DICTS = {
      en: {
        'panel.label': 'Tamagotchi',
        title: 'Tamagotchi',
        controls: 'Feed: F · Play: P · Clean: C · Sleep: S · Restart: R · Pet: click',
        controlsTouch: 'Tap buttons: feed / play / clean / sleep · Tap pet to pet · Tap to restart',
        feed: 'FEED',
        play: 'PLAY',
        clean: 'CLEAN',
        sleep: 'SLEEP',
        wake: 'WAKE',
        happy: 'Happy',
        hungry: 'Hunger',
        dirty: 'Clean',
        tired: 'Energy',
        gameOver: 'Your pet ran away...',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '电子宠物',
        title: '电子宠物',
        controls: '喂食：F · 玩耍：P · 清洁：C · 睡觉：S · 重新开始：R · 抚摸：点击',
        controlsTouch: '点按按钮：喂食 / 玩耍 / 清洁 / 睡觉 · 点按宠物抚摸 · 点击重开',
        feed: '喂食',
        play: '玩耍',
        clean: '清洁',
        sleep: '睡觉',
        wake: '唤醒',
        happy: '快乐',
        hungry: '饥饿',
        dirty: '清洁',
        tired: '精力',
        gameOver: '你的宠物离家出走了……',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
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
    // Touch support: action-button taps, pet taps and menu/gameover
    // taps (start/restart) already existed; the wave adds wording
    // variants only. Auto-detected via ontouchstart / maxTouchPoints
    // / (pointer: coarse), re-checked on resize / orientation.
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
    // Board geometry: a 640x560 logical canvas, letterboxed into the panel.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 560;
    const FLOOR_Y = 396; // top of the floor strip
    const PET_X = 320;
    const PET_Y = 330; // resting pet center

    // Stat decay rates: -1 point per this many seconds.
    const DECAY = { hunger: 4, happiness: 5, clean: 6, energy: 7 };
    const SLEEP_DECAY_MUL = 0.3; // other stats decay slower while asleep
    const ENERGY_REGEN = 2; // points per second while asleep
    const COOLDOWNS = { feed: 3, play: 4, clean: 3 };
    // Evolution milestones (seconds alive): egg -> baby -> teen -> adult.
    const STAGE_AT = [60, 120, 180];

    const clamp01 = (v) => (v < 0 ? 0 : v > 100 ? 100 : v);

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        age: 0,
        stats: { hunger: 80, happiness: 80, clean: 80, energy: 80 },
        sleeping: false,
        cooldowns: { feed: 0, play: 0, clean: 0 },
        particles: [],
        zTimer: 0,
      };
    }

    function resetPet(g) {
      g.age = 0;
      g.stats = { hunger: 80, happiness: 80, clean: 80, energy: 80 };
      g.sleeping = false;
      g.cooldowns = { feed: 0, play: 0, clean: 0 };
      g.particles = [];
      g.zTimer = 0;
    }

    function startGame(g) {
      resetPet(g);
      g.state = 'playing';
    }

    function stageOf(g) {
      // 0 = egg, 1 = baby, 2 = teen, 3 = adult
      let s = 0;
      for (let i = 0; i < STAGE_AT.length; i++) {
        if (g.age >= STAGE_AT[i]) s = i + 1;
      }
      return s;
    }

    function lowestStats(g) {
      const s = g.stats;
      const list = [s.hunger, s.happiness, s.clean, s.energy];
      let low = 0;
      for (const v of list) if (v < 20) low++;
      return { below20: low, anyBelow30: list.some((v) => v < 30), allAbove60: list.every((v) => v > 60) };
    }

    function moodOf(g) {
      const { below20, anyBelow30, allAbove60 } = lowestStats(g);
      if (below20 >= 2) return 'sick';
      if (allAbove60) return 'happy';
      if (anyBelow30) return 'sad';
      return 'neutral';
    }

    function spawnHearts(g, n) {
      for (let i = 0; i < n; i++) {
        g.particles.push({
          type: 'heart',
          x: PET_X + (Math.random() - 0.5) * 60,
          y: PET_Y - 40 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -0.8 - Math.random() * 0.6,
          life: 60 + Math.random() * 30,
        });
      }
    }

    function doAction(g, action) {
      if (g.state !== 'playing') return;
      const s = g.stats;
      if (action === 'feed') {
        if (g.cooldowns.feed > 0) return;
        s.hunger = clamp01(s.hunger + 30);
        g.cooldowns.feed = COOLDOWNS.feed;
        spawnHearts(g, 3);
      } else if (action === 'play') {
        if (g.cooldowns.play > 0) return;
        s.happiness = clamp01(s.happiness + 30);
        s.energy = clamp01(s.energy - 10);
        g.cooldowns.play = COOLDOWNS.play;
        spawnHearts(g, 4);
      } else if (action === 'clean') {
        if (g.cooldowns.clean > 0) return;
        s.clean = clamp01(s.clean + 35);
        g.cooldowns.clean = COOLDOWNS.clean;
        spawnHearts(g, 2);
      } else if (action === 'sleep') {
        // Toggle sleep; waking is the same key.
        g.sleeping = !g.sleeping;
      }
    }

    function petPet(g) {
      if (g.state !== 'playing' || g.sleeping) return;
      g.stats.happiness = clamp01(g.stats.happiness + 5);
      spawnHearts(g, 2);
    }

    function stepParticles(g) {
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) g.particles.splice(i, 1);
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;
      const dt = 1 / 60;
      g.age += dt;
      const s = g.stats;
      const mul = g.sleeping ? SLEEP_DECAY_MUL : 1;
      s.hunger = clamp01(s.hunger - (dt * mul) / DECAY.hunger);
      s.happiness = clamp01(s.happiness - (dt * mul) / DECAY.happiness);
      s.clean = clamp01(s.clean - (dt * mul) / DECAY.clean);
      if (g.sleeping) {
        s.energy = clamp01(s.energy + (dt * ENERGY_REGEN));
        g.zTimer -= dt;
        if (g.zTimer <= 0) {
          g.zTimer = 1.1;
          g.particles.push({
            type: 'z',
            x: PET_X + 34,
            y: PET_Y - 52,
            vx: 0.35,
            vy: -0.5,
            life: 90,
          });
        }
      } else {
        s.energy = clamp01(s.energy - dt / DECAY.energy);
      }
      for (const k of ['feed', 'play', 'clean']) {
        if (g.cooldowns[k] > 0) g.cooldowns[k] = Math.max(0, g.cooldowns[k] - dt);
      }
      stepParticles(g);
      // Two stats below 20: the pet runs away.
      if (lowestStats(g).below20 >= 2) g.state = 'gameover';
    }

    // ------------------------------------------------------------------
    // Rendering helpers.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function statColor(v) {
      if (v > 60) return '#4dd964';
      if (v > 30) return '#f2b23e';
      return '#f0525c';
    }

    function drawRoom(ctx, g) {
      // Wall + floor.
      ctx.fillStyle = '#2a2440';
      ctx.fillRect(0, 0, W, FLOOR_Y);
      ctx.fillStyle = '#3a3050';
      ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      // Floor seam.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, FLOOR_Y);
      ctx.lineTo(W, FLOOR_Y);
      ctx.stroke();
      // Window with a day/night tint driven by real wall-clock hours.
      const wx = 452;
      const wy = 84;
      const ww = 140;
      const wh = 120;
      const hour = new Date().getHours();
      const day = hour >= 6 && hour < 18;
      ctx.fillStyle = '#1c1730';
      rr(ctx, wx - 8, wy - 8, ww + 16, wh + 16, 8);
      ctx.fill();
      ctx.fillStyle = day ? '#8ecdf5' : '#141c3c';
      ctx.fillRect(wx, wy, ww, wh);
      if (day) {
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.arc(wx + ww - 34, wy + 32, 16, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#e8ecff';
        ctx.beginPath();
        ctx.arc(wx + 36, wy + 34, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#141c3c';
        ctx.beginPath();
        ctx.arc(wx + 42, wy + 30, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(wx + 24, wy + 78, 2, 2);
        ctx.fillRect(wx + 74, wy + 62, 2, 2);
        ctx.fillRect(wx + 104, wy + 92, 2, 2);
      }
      // Window cross frame.
      ctx.strokeStyle = '#1c1730';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2);
      ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
      // A little rug under the pet.
      ctx.fillStyle = 'rgba(120, 90, 160, 0.35)';
      ctx.beginPath();
      ctx.ellipse(PET_X, PET_Y + 66, 110, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawHeart(ctx, x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.9);
      ctx.bezierCurveTo(x - r * 1.4, y - r * 0.2, x - r * 0.6, y - r, x, y - r * 0.35);
      ctx.bezierCurveTo(x + r * 0.6, y - r, x + r * 1.4, y - r * 0.2, x, y + r * 0.9);
      ctx.fill();
    }

    function drawParticles(ctx, g) {
      for (const p of g.particles) {
        const a = Math.min(1, p.life / 30);
        if (p.type === 'heart') {
          drawHeart(ctx, p.x, p.y, 7, 'rgba(255, 105, 135, ' + a.toFixed(2) + ')');
        } else {
          ctx.fillStyle = 'rgba(190, 210, 255, ' + a.toFixed(2) + ')';
          ctx.font = 'bold 18px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Z', p.x, p.y);
        }
      }
    }

    // The pet: egg for stage 0, otherwise a rounded blob with ears whose
    // size and color evolve. Mood face reflects the lowest stats.
    const STAGE_COLORS = ['#f3e6c8', '#f2b23e', '#3ec8c0', '#a06cf5'];

    function petRadius(stage) {
      return [30, 38, 48, 58][stage];
    }

    function drawPet(ctx, g) {
      const stage = stageOf(g);
      const r = petRadius(stage);
      const mood = moodOf(g);
      const bounce = g.sleeping
        ? Math.sin(g.frame * 0.04) * 2
        : Math.abs(Math.sin(g.frame * 0.06)) * (mood === 'happy' ? 9 : 4);
      const cx = PET_X;
      const cy = PET_Y - bounce;
      const color = STAGE_COLORS[stage];

      if (stage === 0) {
        // Egg: cream oval with speckles and a wobble.
        const wob = Math.sin(g.frame * 0.08) * 0.06;
        ctx.save();
        ctx.translate(cx, PET_Y + 8);
        ctx.rotate(wob);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(160, 130, 80, 0.5)';
        ctx.beginPath();
        ctx.arc(-10, -6, 4, 0, Math.PI * 2);
        ctx.arc(12, 10, 5, 0, Math.PI * 2);
        ctx.arc(-4, 20, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // Shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, PET_Y + 62, r * 1.1, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Ears.
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx - r * 0.55, cy - r * 0.85, r * 0.3, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.55, cy - r * 0.85, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.55, cy - r * 0.85, r * 0.15, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.55, cy - r * 0.85, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      // Body: rounded blob (taller than wide for later stages).
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      // Belly highlight.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.35, r * 0.55, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eyes: closed when sleeping, blinking otherwise.
      const eyeY = cy - r * 0.25;
      const eyeDX = r * 0.38;
      const blink = !g.sleeping && (g.frame % 190) < 10;
      ctx.fillStyle = '#20182f';
      if (g.sleeping || blink) {
        ctx.strokeStyle = '#20182f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - eyeDX - 6, eyeY);
        ctx.lineTo(cx - eyeDX + 6, eyeY);
        ctx.moveTo(cx + eyeDX - 6, eyeY);
        ctx.lineTo(cx + eyeDX + 6, eyeY);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx - eyeDX, eyeY, 5, 0, Math.PI * 2);
        ctx.arc(cx + eyeDX, eyeY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(cx - eyeDX + 1.5, eyeY - 1.5, 1.6, 0, Math.PI * 2);
        ctx.arc(cx + eyeDX + 1.5, eyeY - 1.5, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cheeks when happy.
      if (mood === 'happy') {
        ctx.fillStyle = 'rgba(255, 130, 150, 0.5)';
        ctx.beginPath();
        ctx.arc(cx - r * 0.62, cy + r * 0.05, 6, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.62, cy + r * 0.05, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Mouth by mood.
      ctx.strokeStyle = '#20182f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const my = cy + r * 0.28;
      if (mood === 'happy') {
        ctx.arc(cx, my - 4, 10, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (mood === 'sad' || mood === 'sick') {
        ctx.arc(cx, my + 10, 10, 1.15 * Math.PI, 1.85 * Math.PI);
      } else {
        ctx.moveTo(cx - 7, my);
        ctx.lineTo(cx + 7, my);
      }
      ctx.stroke();
      // Sick: a green tint + droop marker.
      if (mood === 'sick') {
        ctx.fillStyle = 'rgba(90, 190, 90, 0.35)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stat icons: apple (hunger), heart (happiness), droplet (clean),
    // bolt (energy). Pure shapes, no text.
    function drawStatIcon(ctx, kind, x, y) {
      if (kind === 'hunger') {
        ctx.fillStyle = '#ff5560';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3ddc68';
        ctx.fillRect(x - 1, y - 9, 2, 4);
      } else if (kind === 'happiness') {
        drawHeart(ctx, x, y - 1, 6, '#ff69a0');
      } else if (kind === 'clean') {
        ctx.fillStyle = '#5ec8f2';
        ctx.beginPath();
        ctx.moveTo(x, y - 8);
        ctx.bezierCurveTo(x + 7, y, x + 6, y + 6, x, y + 6);
        ctx.bezierCurveTo(x - 6, y + 6, x - 7, y, x, y - 8);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(x + 2, y - 8);
        ctx.lineTo(x - 5, y + 1);
        ctx.lineTo(x - 1, y + 1);
        ctx.lineTo(x - 2, y + 8);
        ctx.lineTo(x + 5, y - 1);
        ctx.lineTo(x + 1, y - 1);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawHUD(ctx, g) {
      const bars = [
        { key: 'hungry', icon: 'hunger', v: g.stats.hunger },
        { key: 'happy', icon: 'happiness', v: g.stats.happiness },
        { key: 'dirty', icon: 'clean', v: g.stats.clean },
        { key: 'tired', icon: 'energy', v: g.stats.energy },
      ];
      ctx.fillStyle = 'rgba(8, 6, 20, 0.55)';
      rr(ctx, 10, 10, W - 20, 52, 10);
      ctx.fill();
      const bw = 118;
      const gap = (W - 20 - 24 - bw * 4) / 3;
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        const x = 22 + i * (bw + gap);
        const y = 24;
        drawStatIcon(ctx, b.icon, x + 6, y + 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        rr(ctx, x + 18, y + 4, bw - 18, 16, 8);
        ctx.fill();
        ctx.fillStyle = statColor(b.v);
        const fw = Math.max(2, ((bw - 18) * b.v) / 100);
        rr(ctx, x + 18, y + 4, fw, 16, 8);
        ctx.fill();
        ctx.fillStyle = '#e8ecff';
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(tk(b.key) + ' ' + Math.round(b.v), x + 18, y + 32);
      }
      // Age bottom-left with a small clock shape.
      const ax = 24;
      const ay = H - 26;
      ctx.strokeStyle = '#9fb3d1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ax, ay, 8, 0, Math.PI * 2);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax, ay - 5);
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + 4, ay + 2);
      ctx.stroke();
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(Math.floor(g.age)), ax + 14, ay + 5);
    }

    const BUTTON_DEFS = ['feed', 'play', 'clean', 'sleep'];
    const BTN_W = 140;
    const BTN_H = 46;
    const BTN_Y = H - 78;
    function buttonRects() {
      const rects = [];
      const gap = (W - 40 - BTN_W * 4) / 3;
      for (let i = 0; i < 4; i++) {
        rects.push({ x: 20 + i * (BTN_W + gap), y: BTN_Y, w: BTN_W, h: BTN_H });
      }
      return rects;
    }

    function drawButtons(ctx, g) {
      const rects = buttonRects();
      for (let i = 0; i < 4; i++) {
        const def = BUTTON_DEFS[i];
        const r = rects[i];
        let label;
        let ready = true;
        let progress = 1;
        if (def === 'sleep') {
          label = g.sleeping ? tk('wake') : tk('sleep');
        } else {
          label = tk(def);
          const cd = g.cooldowns[def];
          if (cd > 0) {
            ready = false;
            progress = 1 - cd / COOLDOWNS[def];
          }
        }
        const active = def === 'sleep' && g.sleeping;
        ctx.fillStyle = ready ? (active ? '#5a4a8a' : '#3c3462') : '#2a2440';
        rr(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.fill();
        ctx.strokeStyle = ready ? 'rgba(160, 140, 230, 0.5)' : 'rgba(120, 110, 160, 0.25)';
        ctx.lineWidth = 1.5;
        rr(ctx, r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 10);
        ctx.stroke();
        if (!ready) {
          // Cooldown progress fill.
          ctx.fillStyle = 'rgba(160, 140, 230, 0.25)';
          rr(ctx, r.x + 3, r.y + 3, Math.max(4, (r.w - 6) * progress), r.h - 6, 8);
          ctx.fill();
        }
        ctx.fillStyle = ready ? '#e8ecff' : '#8a86a8';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(8, 6, 20, 0.8)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c9b8ff';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText(tk('title'), W / 2, 190);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 240);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 320);
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(8, 6, 20, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f0525c';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(tk('gameOver'), W / 2, 200);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(String(Math.floor(g.age)), W / 2, 250);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 320);
      }
    }

    function draw(ctx, g) {
      drawRoom(ctx, g);
      if (g.state !== 'menu') {
        drawPet(ctx, g);
        drawParticles(ctx, g);
      }
      drawHUD(ctx, g);
      drawButtons(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile with a cute egg-shaped creature.
    // ------------------------------------------------------------------
    function TamagotchiIcon(props) {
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
          stroke: 'rgba(160, 140, 230, 0.45)',
          strokeWidth: 2,
        }),
        // Egg-shaped creature body.
        h('ellipse', { cx: 32, cy: 36, rx: 17, ry: 21, fill: '#f3e6c8' }),
        // Ears.
        h('circle', { cx: 20, cy: 18, r: 6, fill: '#f3e6c8' }),
        h('circle', { cx: 44, cy: 18, r: 6, fill: '#f3e6c8' }),
        // Eyes.
        h('circle', { cx: 26, cy: 32, r: 2.6, fill: '#20182f' }),
        h('circle', { cx: 38, cy: 32, r: 2.6, fill: '#20182f' }),
        // Smile.
        h('path', {
          d: 'M 26 40 Q 32 46 38 40',
          stroke: '#20182f',
          strokeWidth: 2,
          fill: 'none',
          strokeLinecap: 'round',
        }),
        // Cheeks.
        h('circle', { cx: 21, cy: 38, r: 2.5, fill: 'rgba(255, 130, 150, 0.6)' }),
        h('circle', { cx: 43, cy: 38, r: 2.5, fill: 'rgba(255, 130, 150, 0.6)' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function TamagotchiGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Action-
      // button taps, pet taps and menu/gameover taps (start/
      // restart) already existed; only wording changes here.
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

        // Keyboard: F/P/C/S trigger the four actions, R restarts,
        // Enter/Space start or restart from overlays. Game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const KEY_ACTIONS = {
          KeyF: 'feed',
          KeyP: 'play',
          KeyC: 'clean',
          KeyS: 'sleep',
        };
        const GAME_KEYS = new Set([
          ...Object.keys(KEY_ACTIONS),
          'KeyR',
          'Enter',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') {
            if (g.state !== 'playing') startGame(g);
            return;
          }
          if (g.state === 'playing') doAction(g, KEY_ACTIONS[e.code]);
        };

        // Pointer: start from overlays, press buttons, or pet the pet.
        const onPointerDown = (e) => {
          e.preventDefault();
          const r = canvas.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          const x = ((e.clientX - r.left) / r.width) * W;
          const y = ((e.clientY - r.top) / r.height) * H;
          if (g.state !== 'playing') {
            startGame(g);
            return;
          }
          const rects = buttonRects();
          for (let i = 0; i < rects.length; i++) {
            const b = rects[i];
            if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
              doAction(g, BUTTON_DEFS[i]);
              return;
            }
          }
          // Pet the pet directly: +5 happiness, no cooldown.
          const rad = petRadius(stageOf(g)) + 14;
          const dx = x - PET_X;
          const dy = y - PET_Y;
          if (dx * dx + dy * dy <= rad * rad) petPet(g);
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
          // Panel not laid out yet; the 640x560 fallback keeps the first
          // frames sane until the observer fires.
          vw = 640;
          vh = 560;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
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
            touchUIFlag ? tk('controlsTouch') : t('controls'),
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
          'tamagotchi: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 96,
              locale: NS,
              label: () => t('panel.label'),
            },
            TamagotchiIcon,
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
            TamagotchiGame,
          ),
        );
      },
    };
  },
});