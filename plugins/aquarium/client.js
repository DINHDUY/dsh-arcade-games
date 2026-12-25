// Aquarium — a client panel plugin: a relaxing idle fish-tank ecosystem
// presented as a native Harness Web UI panel. Everything (simulation,
// rendering, input) runs in the browser on a 2D canvas; the host side of
// this bundle is a stub. Left-nav entry (sidebar.panellist, order 98)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/aquarium',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'aquarium.panel';
    const PANEL_ID = 'aquarium';

    // Locale dictionaries for the two bundled locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Aquarium',
        title: 'Aquarium',
        controls: 'Feed: Space · Buy: 1/2/3 · Pet: click a fish · Reset: R',
        controlsTouch: 'Feed: tap Feed · Buy: tap shop buttons · Pet: tap a fish',
        feed: 'Feed',
        coins: 'Coins',
        buy: 'Buy',
        fish: 'Fish',
        pressStart: 'TANK COMPLETE — CLICK TO KEEP PLAYING',
        pressStartTouch: 'TANK COMPLETE — TAP TO KEEP PLAYING',
      },

      zh: {
        'panel.label': '水族箱',
        title: '水族箱',
        controls: '喂食：空格 · 购买：1/2/3 · 抚摸：点击鱼 · 重置：R',
        controlsTouch: '喂食：点按喂食按钮 · 购买：点按商店按钮 · 抚摸：点按鱼',
        feed: '喂食',
        coins: '金币',
        buy: '购买',
        fish: '鱼',
        pressStart: '水族箱已完成 — 点击继续游玩',
        pressStartTouch: '水族箱已完成 — 点按继续游玩',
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
    // Touch support: Feed-button taps, shop-button taps, fish pet
    // taps and milestone dismissal taps already existed; the wave
    // adds wording variants only. Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
    // orientation changes.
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
    // Tank geometry. A fixed 760x560 logical canvas, letterboxed into
    // whatever space the panel provides.
    // ------------------------------------------------------------------
    const W = 760;
    const H = 560;
    const TANK = { x: 14, y: 14, w: W - 28, h: H - 28 };
    const SHOP_H = 58;
    const SHOP_Y = H - 88; // top of the shop row
    const WATER_BOTTOM = SHOP_Y - 6; // fish never swim below this
    const SAND_H = 34;
    const SAND_TOP = WATER_BOTTOM - SAND_H;

    // Swim bounds for fish (inside the glass, above the sand).
    const FX_MIN = TANK.x + 20;
    const FX_MAX = W - TANK.x - 20;
    const FY_MIN = TANK.y + 30;
    const FY_MAX = SAND_TOP - 10;

    // Economy / rules.
    const START_COINS = 50;
    const MAX_FISH = 12;
    const FEED_CD = 3; // seconds between feedings
    const INC_T = 8; // seconds per passive income tick per fish
    const BITE_COINS = 1; // coins per pellet eaten
    const PET_COINS = 2; // coins per happy spin
    const PET_CD = 1; // seconds per fish
    const MILESTONE = 500; // total coins earned for "tank complete"
    const COSTS = [20, 50, 100];

    // Per-species traits: speed / size ranges, income rate, palette.
    const SPECIES = {
      common: {
        speed: [34, 52],
        size: [11, 15],
        rate: 1,
        body: '#2aa79b',
        fin: '#1d7f76',
      },
      tropical: {
        speed: [46, 68],
        size: [9, 13],
        rate: 2,
        body: '#8a5cf5',
        fin: '#f56a9e',
      },
      goldfish: {
        speed: [26, 40],
        size: [13, 18],
        rate: 3,
        body: '#ffb02e',
        fin: '#ff8c1a',
      },
    };
    const SPECIES_KEYS = ['common', 'tropical', 'goldfish'];

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }
    function rand(lo, hi) {
      return lo + Math.random() * (hi - lo);
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function makeFish(kind) {
      const sp = SPECIES[kind];
      return {
        kind,
        x: rand(FX_MIN + 40, FX_MAX - 40),
        baseY: rand(FY_MIN + 20, FY_MAX - 20),
        y: 0,
        dir: Math.random() < 0.5 ? -1 : 1,
        speed: rand(sp.speed[0], sp.speed[1]),
        size: rand(sp.size[0], sp.size[1]),
        rate: sp.rate,
        phase: rand(0, Math.PI * 2),
        vy: rand(-5, 5),
        wobT: rand(0.5, 2),
        growth: 0, // small visual growth from eating
        incT: rand(0, INC_T), // offset passive income timers
        spinT: 0, // seconds of happy-spin animation left
        spinCd: 0, // per-fish pet cooldown
      };
    }

    function makeBubbles() {
      const out = [];
      for (let i = 0; i < 24; i++) {
        out.push({
          x: rand(TANK.x + 16, W - TANK.x - 16),
          y: rand(TANK.y + 20, WATER_BOTTOM - 10),
          r: rand(1.5, 4.5),
          v: rand(12, 34),
          wob: rand(0, Math.PI * 2),
        });
      }
      return out;
    }

    function createGame() {
      const g = {
        frame: 0,
        coins: START_COINS,
        earned: 0, // lifetime coins earned (drives the milestone)
        fish: [makeFish('common')],
        pellets: [],
        sparkles: [],
        bubbles: makeBubbles(),
        feedCd: 0,
        toastT: 0,
        toastMsg: '',
        milestoneShown: false,
        milestone: false,
      };
      const f = g.fish[0];
      f.y = f.baseY;
      return g;
    }

    function resetGame(g) {
      const fresh = createGame();
      for (const k of Object.keys(fresh)) g[k] = fresh[k];
    }

    function sparkle(g, x, y, n) {
      for (let i = 0; i < n; i++) {
        g.sparkles.push({
          x,
          y,
          vx: rand(-40, 40),
          vy: rand(-55, -10),
          life: rand(0.5, 0.9),
        });
      }
    }

    function feed(g) {
      if (g.feedCd > 0) return;
      for (let i = 0; i < 5; i++) {
        g.pellets.push({
          x: rand(FX_MIN + 10, FX_MAX - 10),
          y: TANK.y + 6,
          vy: rand(14, 24),
        });
      }
      g.feedCd = FEED_CD;
    }

    function toast(g, msg) {
      g.toastMsg = msg;
      g.toastT = 2.5;
    }

    function buy(g, i) {
      if (g.fish.length >= MAX_FISH) {
        toast(g, tk('fish') + ' ' + g.fish.length + '/' + MAX_FISH);
        return;
      }
      if (g.coins < COSTS[i]) return;
      g.coins -= COSTS[i];
      let kind;
      if (i === 0) kind = SPECIES_KEYS[Math.floor(Math.random() * 3)];
      else if (i === 1) kind = 'tropical';
      else kind = 'goldfish';
      const f = makeFish(kind);
      f.y = f.baseY;
      g.fish.push(f);
      sparkle(g, f.x, f.y, kind === 'goldfish' ? 10 : 5);
    }

    function pet(g, f) {
      if (f.spinCd > 0) return;
      f.spinT = PET_CD;
      f.spinCd = PET_CD;
      g.coins += PET_COINS;
      g.earned += PET_COINS;
      sparkle(g, f.x, f.y, 4);
    }

    function update(g, dt) {
      g.frame++;
      g.feedCd = Math.max(0, g.feedCd - dt);
      if (g.toastT > 0) g.toastT -= dt;

      // Passive income: every fish earns its rate every ~8 seconds.
      for (const f of g.fish) {
        f.incT += dt;
        if (f.incT >= INC_T) {
          f.incT -= INC_T;
          g.coins += f.rate;
          g.earned += f.rate;
        }
        if (f.spinCd > 0) f.spinCd -= dt;
        if (f.spinT > 0) f.spinT = Math.max(0, f.spinT - dt);
      }

      // Pellets sink gently and dissolve into the sand.
      for (let i = g.pellets.length - 1; i >= 0; i--) {
        const p = g.pellets[i];
        p.vy = Math.min(p.vy + 8 * dt, 28);
        p.y += p.vy * dt;
        if (p.y >= SAND_TOP + 8) g.pellets.splice(i, 1);
      }

      // Fish AI: chase the nearest pellet, otherwise cruise and bob.
      for (const f of g.fish) {
        let best = null;
        let bd = Infinity;
        for (const p of g.pellets) {
          const d = (p.x - f.x) * (p.x - f.x) + (p.y - f.y) * (p.y - f.y);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        if (best) {
          const dx = best.x - f.x;
          const dy = best.y - f.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist < f.size + 7) {
            g.coins += BITE_COINS;
            g.earned += BITE_COINS;
            f.growth = Math.min(f.growth + 0.5, 1.5);
            sparkle(g, best.x, best.y, 5);
            g.pellets.splice(g.pellets.indexOf(best), 1);
          } else {
            const sp = f.speed * 1.5;
            f.x = clamp(f.x + (dx / dist) * sp * dt, FX_MIN, FX_MAX);
            f.baseY = clamp(f.y + (dy / dist) * sp * dt, FY_MIN, FY_MAX);
            if (Math.abs(dx) > 2) f.dir = dx >= 0 ? 1 : -1;
            f.y = f.baseY;
          }
        } else {
          f.x += f.dir * f.speed * dt;
          if (f.x < FX_MIN + f.size) {
            f.x = FX_MIN + f.size;
            f.dir = 1;
          }
          if (f.x > FX_MAX - f.size) {
            f.x = FX_MAX - f.size;
            f.dir = -1;
          }
          f.wobT -= dt;
          if (f.wobT <= 0) {
            f.vy = rand(-6, 6);
            f.wobT = rand(1, 3);
          }
          f.baseY = clamp(f.baseY + f.vy * dt, FY_MIN, FY_MAX);
          f.phase += dt * 2.2;
          f.y = f.baseY + Math.sin(f.phase) * 7;
        }
      }

      // Ambient bubbles rise and recycle at the surface.
      for (const b of g.bubbles) {
        b.y -= b.v * dt;
        b.x += Math.sin(b.y * 0.05 + b.wob) * 0.3;
        if (b.y < TANK.y + 8) {
          b.y = WATER_BOTTOM - rand(4, 30);
          b.x = rand(TANK.x + 16, W - TANK.x - 16);
        }
      }

      // Eating sparkles.
      for (let i = g.sparkles.length - 1; i >= 0; i--) {
        const s = g.sparkles[i];
        s.life -= dt * 1.6;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 30 * dt;
        if (s.life <= 0) g.sparkles.splice(i, 1);
      }

      // One-time milestone: lifetime earnings cross the threshold.
      if (!g.milestoneShown && g.earned >= MILESTONE) {
        g.milestoneShown = true;
        g.milestone = true;
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const PLANTS = [
      { x: 70, h: 78, c: '#2e8b57' },
      { x: 150, h: 56, c: '#3aa06a' },
      { x: 330, h: 66, c: '#2e8b57' },
      { x: 520, h: 84, c: '#3aa06a' },
      { x: 660, h: 60, c: '#2e8b57' },
    ];

    function tankPath(ctx) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(TANK.x, TANK.y, TANK.w, TANK.h, 10);
      } else {
        ctx.rect(TANK.x, TANK.y, TANK.w, TANK.h);
      }
    }

    function drawWater(ctx, g) {
      const grad = ctx.createLinearGradient(0, TANK.y, 0, WATER_BOTTOM);
      grad.addColorStop(0, '#1a4a6e');
      grad.addColorStop(1, '#0d2c44');
      ctx.fillStyle = grad;
      ctx.fillRect(TANK.x, TANK.y, TANK.w, WATER_BOTTOM - TANK.y + 4);

      // Light rays: slow-slanting translucent beams from the surface.
      for (let i = 0; i < 3; i++) {
        const a = 0.05 + 0.028 * Math.sin(g.frame * 0.012 + i * 2.1);
        const x0 = TANK.x + 90 + i * 210 + Math.sin(g.frame * 0.006 + i) * 24;
        ctx.fillStyle = 'rgba(190, 225, 255, ' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(x0, TANK.y);
        ctx.lineTo(x0 + 46, TANK.y);
        ctx.lineTo(x0 + 130, WATER_BOTTOM);
        ctx.lineTo(x0 + 30, WATER_BOTTOM);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawSandAndPlants(ctx, g) {
      // Sand.
      const sg = ctx.createLinearGradient(0, SAND_TOP, 0, WATER_BOTTOM + 4);
      sg.addColorStop(0, '#d9b98a');
      sg.addColorStop(1, '#b0875a');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(TANK.x, WATER_BOTTOM + 4);
      ctx.lineTo(TANK.x, SAND_TOP + 6);
      for (let x = TANK.x; x <= TANK.x + TANK.w; x += 40) {
        ctx.quadraticCurveTo(
          x + 20,
          SAND_TOP + 1 + Math.sin(x * 0.11) * 3,
          x + 40,
          SAND_TOP + 6,
        );
      }
      ctx.lineTo(TANK.x + TANK.w, WATER_BOTTOM + 4);
      ctx.closePath();
      ctx.fill();

      // Swaying plants.
      ctx.lineCap = 'round';
      for (let i = 0; i < PLANTS.length; i++) {
        const p = PLANTS[i];
        const sway = Math.sin(g.frame * 0.02 + i * 1.7) * 10;
        const sway2 = Math.sin(g.frame * 0.02 + i * 1.7 + 0.9) * 14;
        ctx.strokeStyle = p.c;
        for (let s = -1; s <= 1; s++) {
          ctx.lineWidth = 4 - Math.abs(s);
          ctx.beginPath();
          ctx.moveTo(p.x + s * 6, SAND_TOP + 8);
          ctx.quadraticCurveTo(
            p.x + s * 6 + sway * 0.5,
            SAND_TOP + 8 - p.h * 0.55,
            p.x + s * 4 + sway2 * (s === 0 ? 1 : 0.7),
            SAND_TOP + 8 - p.h,
          );
          ctx.stroke();
        }
      }
    }

    function drawBubbles(ctx, g) {
      ctx.fillStyle = 'rgba(200, 230, 255, 0.45)';
      for (const b of g.bubbles) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawPellets(ctx, g) {
      ctx.fillStyle = '#e0a05a';
      for (const p of g.pellets) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawFish(ctx, f, g) {
      const s = f.size * (1 + f.growth * 0.12);
      const sp = SPECIES[f.kind];
      const rot =
        f.spinT > 0
          ? (1 - f.spinT / PET_CD) * Math.PI * 2
          : Math.sin(f.phase * 0.5) * 0.08;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(rot * (f.dir === 1 ? 1 : -1));
      ctx.scale(f.dir, 1);

      // Tail (triangle, wags with the swim phase).
      const wag = Math.sin(g.frame * 0.25 + f.phase) * s * 0.25;
      ctx.fillStyle = sp.fin;
      ctx.beginPath();
      ctx.moveTo(-s * 0.85, 0);
      ctx.lineTo(-s * 1.65, -s * 0.6 + wag);
      ctx.lineTo(-s * 1.65, s * 0.6 + wag);
      ctx.closePath();
      ctx.fill();

      // Body.
      ctx.fillStyle = sp.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, s, s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      if (f.kind === 'tropical') {
        // Violet body with rose stripes.
        ctx.fillStyle = 'rgba(245, 106, 158, 0.85)';
        ctx.beginPath();
        ctx.ellipse(-s * 0.15, 0, s * 0.18, s * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * 0.35, 0, s * 0.14, s * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.kind === 'goldfish') {
        // Amber shimmer.
        const a = 0.16 + 0.14 * Math.sin(g.frame * 0.1 + f.phase);
        ctx.fillStyle = 'rgba(255, 240, 190, ' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(-s * 0.1, -s * 0.18, s * 0.7, s * 0.3, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eye.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * 0.55, -s * 0.15, Math.max(1.6, s * 0.17), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b1020';
      ctx.beginPath();
      ctx.arc(s * 0.6, -s * 0.15, Math.max(0.9, s * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawSparkles(ctx, g) {
      for (const s of g.sparkles) {
        ctx.fillStyle = 'rgba(255, 235, 160, ' + Math.max(0, s.life).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawGlass(ctx, g) {
      // Border highlight.
      tankPath(ctx);
      ctx.strokeStyle = 'rgba(160, 215, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Surface gloss.
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(TANK.x + 8, TANK.y + 5);
      ctx.lineTo(TANK.x + TANK.w - 8, TANK.y + 5);
      ctx.stroke();
      // Corner sheen.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.moveTo(TANK.x + 4, TANK.y + 4);
      ctx.lineTo(TANK.x + 90, TANK.y + 4);
      ctx.lineTo(TANK.x + 4, TANK.y + 90);
      ctx.closePath();
      ctx.fill();
    }

    function roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
      else ctx.rect(x, y, w, h);
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(tk('coins') + ' ' + g.coins, TANK.x + 12, TANK.y + 20);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fd8ff';
      ctx.fillText(
        tk('fish') + ' ' + g.fish.length + '/' + MAX_FISH,
        W - TANK.x - 132,
        TANK.y + 20,
      );

      // Feed button (top-right of the tank).
      const fb = feedBtnRect();
      const ready = g.feedCd <= 0;
      roundRectPath(ctx, fb.x, fb.y, fb.w, fb.h, 8);
      ctx.fillStyle = ready ? 'rgba(38, 108, 158, 0.9)' : 'rgba(30, 60, 90, 0.7)';
      ctx.fill();
      ctx.strokeStyle = ready ? 'rgba(160, 215, 255, 0.8)' : 'rgba(120, 160, 200, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = ready ? '#eaf6ff' : '#8fa8c0';
      ctx.fillText(
        tk('feed') + (ready ? '' : ' ' + Math.ceil(g.feedCd)),
        fb.x + fb.w / 2,
        fb.y + fb.h / 2 + 1,
      );

      // Transient notice (tank full etc.).
      if (g.toastT > 0) {
        const a = Math.min(1, g.toastT / 0.4);
        ctx.fillStyle = 'rgba(8, 20, 34, ' + (0.85 * a).toFixed(3) + ')';
        const tw = ctx.measureText(g.toastMsg).width + 32;
        roundRectPath(ctx, W / 2 - tw / 2, TANK.y + 44, tw, 30, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 220, 130, ' + a.toFixed(3) + ')';
        ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(g.toastMsg, W / 2, TANK.y + 59);
      }
    }

    function feedBtnRect() {
      return { x: W - TANK.x - 118, y: TANK.y + 8, w: 104, h: 26 };
    }

    function shopBtnRect(i) {
      const gap = 10;
      const bw = (TANK.w - gap * 2) / 3;
      return { x: TANK.x + i * (bw + gap), y: SHOP_Y, w: bw, h: SHOP_H };
    }

    function drawShop(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) {
        const r = shopBtnRect(i);
        const afford = g.coins >= COSTS[i] && g.fish.length < MAX_FISH;
        roundRectPath(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.fillStyle = afford ? 'rgba(24, 74, 110, 0.92)' : 'rgba(18, 40, 60, 0.75)';
        ctx.fill();
        ctx.strokeStyle = afford ? 'rgba(255, 210, 62, 0.75)' : 'rgba(110, 140, 170, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = afford ? '#ffe9a8' : '#7d93a8';
        ctx.fillText(tk('buy') + ' ' + COSTS[i], r.x + r.w / 2, r.y + r.h / 2 - 7);
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = afford ? '#9fd8ff' : '#5f7590';
        ctx.fillText(
          (i === 0 ? '1' : i === 1 ? '2' : '3'),
          r.x + r.w / 2,
          r.y + r.h / 2 + 13,
        );
      }
    }

    function drawMilestone(ctx, g) {
      ctx.fillStyle = 'rgba(6, 14, 26, 0.74)';
      ctx.fillRect(0, 0, W, H);
      // Shimmer: a slow diagonal light band sweeping across.
      const band = ((g.frame * 3) % (W + 300)) - 150;
      const sg = ctx.createLinearGradient(band - 80, 0, band + 80, H);
      sg.addColorStop(0, 'rgba(255, 240, 180, 0)');
      sg.addColorStop(0.5, 'rgba(255, 240, 180, 0.16)');
      sg.addColorStop(1, 'rgba(255, 240, 180, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 32px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(tk('title'), W / 2, H / 2 - 30);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#9fd8ff';
        ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 24);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      tankPath(ctx);
      ctx.clip();
      drawWater(ctx, g);
      drawSandAndPlants(ctx, g);
      drawBubbles(ctx, g);
      drawPellets(ctx, g);
      for (const f of g.fish) drawFish(ctx, f, g);
      drawSparkles(ctx, g);
      ctx.restore();

      drawGlass(ctx, g);
      drawHUD(ctx, g);
      drawShop(ctx, g);
      if (g.milestone) drawMilestone(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile with a fish tank and a goldfish.
    // ------------------------------------------------------------------
    function AquariumIcon(props) {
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
          stroke: 'rgba(120, 200, 255, 0.45)',
          strokeWidth: 2,
        }),
        // Tank glass with water.
        h('rect', {
          x: 10,
          y: 12,
          width: 44,
          height: 40,
          rx: 5,
          fill: '#1a4a6e',
          stroke: 'rgba(160, 215, 255, 0.7)',
          strokeWidth: 2,
        }),
        // Sand.
        h('rect', { x: 12, y: 44, width: 40, height: 6, rx: 3, fill: '#d9b98a' }),
        // Plant.
        h('path', {
          d: 'M 18 44 Q 15 36 19 30',
          stroke: '#3aa06a',
          strokeWidth: 2.5,
          fill: 'none',
          strokeLinecap: 'round',
        }),
        // Goldfish: body, tail, eye.
        h('ellipse', { cx: 36, cy: 30, rx: 9, ry: 6, fill: '#ffb02e' }),
        h('path', { d: 'M 28 30 L 21 25 L 21 35 Z', fill: '#ff8c1a' }),
        h('circle', { cx: 40, cy: 28.5, r: 1.6, fill: '#0b1020' }),
        // Bubbles.
        h('circle', { cx: 46, cy: 20, r: 2, fill: 'rgba(200, 230, 255, 0.7)' }),
        h('circle', { cx: 42, cy: 16, r: 1.3, fill: 'rgba(200, 230, 255, 0.55)' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function AquariumGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Feed-button
      // taps, shop-button taps, fish pet taps and milestone
      // dismissal taps already existed; only wording changes here.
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
          if (r.width === 0 || r.height === 0) {
            // Panel not laid out yet; the fallback keeps the first frames
            // at the full logical canvas size until the observer fires.
            vw = W;
            vh = H;
          } else {
            vw = r.width;
            vh = r.height;
          }
          applySize();
        }

        function inRect(lx, ly, r) {
          return lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h;
        }

        // Pointer input: dismiss the milestone, feed, buy, or pet a fish.
        const onPointer = (e) => {
          const rect = canvas.getBoundingClientRect();
          const lx = (e.clientX - rect.left) / scale;
          const ly = (e.clientY - rect.top) / scale;
          if (g.milestone) {
            g.milestone = false;
            return;
          }
          if (inRect(lx, ly, feedBtnRect())) {
            feed(g);
            return;
          }
          for (let i = 0; i < 3; i++) {
            if (inRect(lx, ly, shopBtnRect(i))) {
              buy(g, i);
              return;
            }
          }
          for (let i = g.fish.length - 1; i >= 0; i--) {
            const f = g.fish[i];
            const s = f.size * (1 + f.growth * 0.12);
            if (Math.hypot(lx - f.x, ly - f.y) < s + 8) {
              pet(g, f);
              return;
            }
          }
        };

        // Keyboard: Space feeds, 1/2/3 buy, R resets the tank. Game keys
        // are preventDefault'ed so the page never reacts instead.
        const GAME_KEYS = new Set([
          'Space',
          'Digit1',
          'Digit2',
          'Digit3',
          'Numpad1',
          'Numpad2',
          'Numpad3',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.milestone) {
            g.milestone = false;
            return;
          }
          if (e.code === 'Space') feed(g);
          else if (e.code === 'KeyR') resetGame(g);
          else if (e.code === 'Digit1' || e.code === 'Numpad1') buy(g, 0);
          else if (e.code === 'Digit2' || e.code === 'Numpad2') buy(g, 1);
          else buy(g, 2);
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
            update(g, STEP / 1000);
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointer);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointer);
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
              background: '#0b1020',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'pointer',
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
          'aquarium: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 98,
              locale: NS,
              label: () => t('panel.label'),
            },
            AquariumIcon,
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
            AquariumGame,
          ),
        );
      },
    };
  },
});