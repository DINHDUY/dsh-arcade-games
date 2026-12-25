// Fishing — a client panel plugin: a relaxed canvas fishing arcade game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle is
// a stub. Left-nav entry (sidebar.panellist, order 95) plus a main-area
// panel page.
window.__ModuleLoader__.load({
  id: '@local/fishing',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'fishing.panel';
    const PANEL_ID = 'fishing';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Fishing',
        title: 'Fishing',
        controls: 'Hold / Click / Space: drop hook · R: restart',
        controlsTouch: 'Hold: drop hook · Tap to start / restart',
        score: 'SCORE',
        time: 'TIME',
        youWin: 'YOU WIN!',
        gameOver: 'TIME UP',
        pressStart: 'PRESS ENTER OR CLICK TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '钓鱼',
        title: '钓鱼',
        controls: '按住 / 点击 / 空格：放下鱼钩 · R：重新开始',
        controlsTouch: '按住：放下鱼钩 · 点击开始 / 重新开始',
        score: '分数',
        time: '时间',
        youWin: '你赢了！',
        gameOver: '时间到',
        pressStart: '按回车或点击开始',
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
    // Touch support: hold-to-drop-hook (pointerdown/up) and
    // menu/youwin/gameover taps (start/restart) already existed;
    // the wave adds wording variants only. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse), re-checked
    // on resize / orientation changes.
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
    // Game constants (logical canvas units)
    // ------------------------------------------------------------------
    const W = 720;
    const H = 640;
    const SKY_H = 160; // top 25% is sky
    const WATER_TOP = SKY_H;
    const DOCK_Y = 44; // top edge of the dock planks
    const ROD_TIP_X = W / 2; // the hook drops straight down this column
    const ROD_TIP_Y = 66;
    const HOOK_MIN_Y = ROD_TIP_Y;
    const HOOK_MAX_Y = H - 18;

    const ROUND_TICKS = 120 * 60; // 120-second rounds at 60 Hz
    const GOAL = 300; // points needed to win
    const DROP_SPEED = 300; // px/s, hook descent
    const RETURN_SPEED = 480; // px/s, empty-hook return
    const REEL_TIME = 0.7; // seconds to reel a catch to the surface
    const STEP = 1000 / 60; // fixed 60 Hz simulation step

    const TIERS = {
      small: {
        pts: 10,
        len: 26,
        h: 11,
        spd: [130, 190],
        band: [195, 380],
        color: '#2dd4bf', // teal
      },
      medium: {
        pts: 25,
        len: 40,
        h: 16,
        spd: [70, 110],
        band: [300, 480],
        color: '#a78bfa', // violet
      },
      big: {
        pts: 60,
        len: 56,
        h: 24,
        spd: [40, 65],
        band: [420, 600],
        color: '#f5c542', // gold
      },
      junk: {
        pts: -5,
        len: 26,
        h: 18,
        spd: [35, 55],
        band: [500, 615],
        color: '#8b93a3', // gray boot / can
      },
    };

    const SPAWN_WEIGHTS = [
      { tier: 'small', w: 45 },
      { tier: 'medium', w: 28 },
      { tier: 'big', w: 9 },
      { tier: 'junk', w: 18 },
    ];

    // ------------------------------------------------------------------
    // Game state
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // 'menu' | 'playing' | 'youwin' | 'gameover'
        frame: 0,
        score: 0,
        best: 0, // in-memory only
        ticksLeft: ROUND_TICKS,
        spawnTimer: 30,
        fish: [],
        popups: [],
        bubbles: [],
        held: false, // pointer / Space held down
        hook: { mode: 'idle', y: HOOK_MIN_Y, reelSpeed: 0, fish: null },
      };
    }

    function startRound(g) {
      g.state = 'playing';
      g.score = 0;
      g.ticksLeft = ROUND_TICKS;
      g.spawnTimer = 20;
      g.fish = [];
      g.popups = [];
      g.hook = { mode: 'idle', y: HOOK_MIN_Y, reelSpeed: 0, fish: null };
    }

    function endRound(g, state) {
      g.state = state;
      g.held = false;
      g.hook = { mode: 'idle', y: HOOK_MIN_Y, reelSpeed: 0, fish: null };
      if (g.score > g.best) g.best = g.score;
    }

    function pickTier() {
      let total = 0;
      for (const s of SPAWN_WEIGHTS) total += s.w;
      let r = Math.random() * total;
      for (const s of SPAWN_WEIGHTS) {
        r -= s.w;
        if (r <= 0) return s.tier;
      }
      return 'small';
    }

    function spawnFish(g) {
      if (g.fish.length >= 8) return;
      const tier = pickTier();
      const cfg = TIERS[tier];
      const dir = Math.random() < 0.5 ? 1 : -1;
      const speed = cfg.spd[0] + Math.random() * (cfg.spd[1] - cfg.spd[0]);
      const y = cfg.band[0] + Math.random() * (cfg.band[1] - cfg.band[0]);
      g.fish.push({
        tier,
        dir,
        speed,
        y,
        x: dir === 1 ? -cfg.len : W + cfg.len,
        phase: Math.random() * Math.PI * 2,
        ttl: tier === 'junk' ? 60 * 8 : 0, // junk is shown briefly
        junkKind: tier === 'junk' ? (Math.random() < 0.5 ? 'boot' : 'can') : null,
      });
    }

    function updateFish(g, dt) {
      for (let i = g.fish.length - 1; i >= 0; i--) {
        const f = g.fish[i];
        f.x += f.dir * f.speed * dt;
        f.y += Math.sin(g.frame * 0.04 + f.phase) * 0.25;
        if (f.ttl > 0) {
          f.ttl--;
          if (f.ttl <= 0) {
            g.fish.splice(i, 1);
            continue;
          }
        }
        if (f.x < -80 || f.x > W + 80) g.fish.splice(i, 1);
      }
    }

    function updateHook(g, dt) {
      const hk = g.hook;
      if (hk.mode === 'idle') {
        if (g.held) {
          hk.mode = 'down';
          hk.y = HOOK_MIN_Y;
        }
        return;
      }
      if (hk.mode === 'down') {
        hk.y += DROP_SPEED * dt;
        if (!g.held) {
          hk.mode = 'returning';
          return;
        }
        // Did a fish touch the hook?
        for (let i = 0; i < g.fish.length; i++) {
          const f = g.fish[i];
          const cfg = TIERS[f.tier];
          if (
            Math.abs(f.x - ROD_TIP_X) < cfg.len * 0.45 + 8 &&
            Math.abs(f.y - hk.y) < cfg.h * 0.6 + 10
          ) {
            hk.fish = f;
            g.fish.splice(i, 1);
            hk.mode = 'reeling';
            hk.reelSpeed = Math.max(160, (hk.y - HOOK_MIN_Y) / REEL_TIME);
            return;
          }
        }
        if (hk.y >= HOOK_MAX_Y) hk.mode = 'returning';
        return;
      }
      if (hk.mode === 'reeling') {
        if (!g.held) {
          // Released while a fish is on: it escapes.
          hk.fish = null;
          hk.mode = 'returning';
          return;
        }
        hk.y -= hk.reelSpeed * dt;
        if (hk.y <= HOOK_MIN_Y) {
          hk.y = HOOK_MIN_Y;
          const f = hk.fish;
          hk.fish = null;
          hk.mode = g.held ? 'down' : 'returning';
          if (f) {
            const pts = TIERS[f.tier].pts;
            g.score = Math.max(0, g.score + pts);
            g.popups.push({
              x: ROD_TIP_X,
              y: HOOK_MIN_Y + 16,
              text: (pts >= 0 ? '+' : '') + pts,
              color: pts >= 0 ? '#ffe08a' : '#ff7b7b',
              age: 0,
            });
            if (g.score >= GOAL) endRound(g, 'youwin');
          }
        }
        return;
      }
      // 'returning'
      hk.y -= RETURN_SPEED * dt;
      if (hk.y <= HOOK_MIN_Y) {
        hk.y = HOOK_MIN_Y;
        hk.mode = g.held ? 'down' : 'idle';
      }
    }

    function update(g) {
      g.frame++;
      const dt = 1 / 60;

      if (g.state === 'playing') {
        g.ticksLeft--;
        if (g.ticksLeft <= 0) {
          g.ticksLeft = 0;
          endRound(g, 'gameover');
        }
      }

      if (g.state === 'playing') {
        g.spawnTimer--;
        if (g.spawnTimer <= 0) {
          spawnFish(g);
          g.spawnTimer = 40 + Math.floor(Math.random() * 50);
        }
        updateFish(g, dt);
        updateHook(g, dt);
      }

      // Ambient bubbles rise through the water in every state.
      if (Math.random() < 0.12) {
        g.bubbles.push({
          x: Math.random() * W,
          y: H - 10 - Math.random() * 60,
          r: 1.5 + Math.random() * 2.5,
          spd: 25 + Math.random() * 40,
        });
      }
      for (let i = g.bubbles.length - 1; i >= 0; i--) {
        const b = g.bubbles[i];
        b.y -= b.spd * dt;
        if (b.y < WATER_TOP + 6) g.bubbles.splice(i, 1);
      }

      // Floating score popups.
      for (let i = g.popups.length - 1; i >= 0; i--) {
        const p = g.popups[i];
        p.age += dt;
        if (p.age > 1.1) g.popups.splice(i, 1);
      }
    }

    // ------------------------------------------------------------------
    // Rendering (pure Canvas 2D; all text through tk())
    // ------------------------------------------------------------------
    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawScene(ctx, g) {
      // Dusk sky, top 25%.
      const sky = ctx.createLinearGradient(0, 0, 0, SKY_H);
      sky.addColorStop(0, '#2b1f4e');
      sky.addColorStop(1, '#4a2c5e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, SKY_H);

      // Water below.
      const water = ctx.createLinearGradient(0, WATER_TOP, 0, H);
      water.addColorStop(0, '#123a5e');
      water.addColorStop(1, '#0a2440');
      ctx.fillStyle = water;
      ctx.fillRect(0, WATER_TOP, W, H - WATER_TOP);

      // Lighter wave bands.
      for (let i = 0; i < 4; i++) {
        const y0 = WATER_TOP + 40 + i * 105;
        ctx.fillStyle = 'rgba(120, 180, 220, 0.10)';
        ctx.beginPath();
        ctx.moveTo(0, y0);
        for (let x = 0; x <= W; x += 24) {
          ctx.lineTo(x, y0 + Math.sin(x * 0.02 + g.frame * 0.02 + i * 1.7) * 4);
        }
        ctx.lineTo(W, y0 + 9);
        for (let x = W; x >= 0; x -= 24) {
          ctx.lineTo(x, y0 + 9 + Math.sin(x * 0.02 + g.frame * 0.02 + i * 1.7) * 4);
        }
        ctx.closePath();
        ctx.fill();
      }

      // Bubbles.
      ctx.fillStyle = 'rgba(190, 225, 250, 0.35)';
      for (const b of g.bubbles) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawJunk(ctx, f) {
      const gray = '#8b93a3';
      const dark = '#5b6270';
      if (f.junkKind === 'boot') {
        ctx.fillStyle = gray;
        ctx.fillRect(-8, -12, 10, 16); // shaft
        ctx.fillRect(-8, 2, 18, 8); // foot
        ctx.fillStyle = dark;
        ctx.fillRect(-8, 8, 18, 3); // sole
      } else {
        ctx.fillStyle = gray;
        ctx.fillRect(-7, -9, 14, 18); // can body
        ctx.fillStyle = dark;
        ctx.fillRect(-7, -9, 14, 3);
        ctx.fillRect(-7, 6, 14, 3);
      }
    }

    function drawFishShape(ctx, f, x, y, dangling) {
      const cfg = TIERS[f.tier];
      ctx.save();
      ctx.translate(x, y);
      if (f.tier === 'junk') {
        if (dangling) ctx.rotate(Math.sin(f.phase + f.x * 0.05) * 0.25);
        drawJunk(ctx, f);
        ctx.restore();
        return;
      }
      if (dangling) ctx.rotate(Math.sin(f.phase + f.x * 0.05) * 0.3);
      ctx.scale(f.dir, 1);
      // Body ellipse.
      ctx.fillStyle = cfg.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, cfg.len / 2, cfg.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Triangle tail.
      ctx.beginPath();
      ctx.moveTo(-cfg.len / 2 + 2, 0);
      ctx.lineTo(-cfg.len / 2 - cfg.len * 0.3, -cfg.h * 0.55);
      ctx.lineTo(-cfg.len / 2 - cfg.len * 0.3, cfg.h * 0.55);
      ctx.closePath();
      ctx.fill();
      // Eye.
      ctx.fillStyle = '#0b1020';
      ctx.beginPath();
      ctx.arc(cfg.len * 0.28, -cfg.h * 0.12, Math.max(1.5, cfg.h * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawFishAll(ctx, g) {
      for (const f of g.fish) {
        if (f.ttl > 0 && f.ttl < 90) {
          ctx.globalAlpha = Math.max(0.15, f.ttl / 90); // junk fades before vanishing
        }
        drawFishShape(ctx, f, f.x, f.y, false);
        ctx.globalAlpha = 1;
      }
    }

    function drawDock(ctx) {
      // Plank strip across the top.
      ctx.fillStyle = '#5d4027';
      ctx.fillRect(0, DOCK_Y, W, 20);
      ctx.fillStyle = '#6f4e30';
      ctx.fillRect(0, DOCK_Y, W, 6);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1;
      for (let x = 30; x < W; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, DOCK_Y);
        ctx.lineTo(x + 0.5, DOCK_Y + 20);
        ctx.stroke();
      }
      // Support posts dipping into the water.
      ctx.fillStyle = '#4a3320';
      ctx.fillRect(60, DOCK_Y + 20, 10, 34);
      ctx.fillRect(W - 70, DOCK_Y + 20, 10, 34);
    }

    function drawFisher(ctx) {
      const bx = 150;
      const by = DOCK_Y; // stands on top of the dock
      // Silhouette body.
      ctx.fillStyle = '#1d2433';
      ctx.fillRect(bx - 7, by - 26, 14, 26);
      ctx.beginPath();
      ctx.arc(bx, by - 33, 7, 0, Math.PI * 2);
      ctx.fill();
      // Hat.
      ctx.fillStyle = '#2e3a52';
      ctx.fillRect(bx - 9, by - 40, 18, 4);
      ctx.fillRect(bx - 5, by - 45, 10, 6);
      // Rod, amber, sweeping out to the hook column.
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx + 6, by - 22);
      ctx.quadraticCurveTo((bx + ROD_TIP_X) / 2, 26, ROD_TIP_X, ROD_TIP_Y);
      ctx.stroke();
    }

    function drawLine(ctx, g) {
      const hk = g.hook;
      if (hk.mode === 'idle') return;
      // Line.
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ROD_TIP_X, ROD_TIP_Y);
      ctx.lineTo(ROD_TIP_X, hk.y);
      ctx.stroke();
      // The catch dangles at the hook while reeling.
      if (hk.fish) drawFishShape(ctx, hk.fish, ROD_TIP_X, hk.y + 12, true);
      // Small J hook.
      ctx.strokeStyle = '#e8eefc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ROD_TIP_X, hk.y);
      ctx.lineTo(ROD_TIP_X, hk.y + 7);
      ctx.arc(ROD_TIP_X - 4, hk.y + 7, 4, 0, Math.PI, false);
      ctx.stroke();
    }

    function drawStar(ctx, cx, cy, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r : r * 0.45;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      // Score, top-left.
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(tk('score') + ' ' + g.score, 12, 18);
      // Timer, top-center.
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9fd8ff';
      const secs = Math.ceil(g.ticksLeft / 60);
      ctx.fillText(tk('time') + ' ' + secs, W / 2, 18);
      // Best score (in-memory), top-right with a little star.
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ef0d4';
      const label = String(g.best);
      ctx.fillText(label, W - 12, 18);
      const tw = ctx.measureText(label).width;
      drawStar(ctx, W - 12 - tw - 12, 18, 6, '#f5c542');
    }

    function drawPopups(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      for (const p of g.popups) {
        ctx.globalAlpha = Math.max(0, 1 - p.age / 1.1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y - p.age * 30);
        ctx.globalAlpha = 1;
      }
    }

    function overlayBox(ctx) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.78)';
      ctx.fillRect(0, 0, W, H);
    }

    function drawMenu(ctx, g) {
      overlayBox(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 34px "Courier New", Courier, monospace';
      ctx.fillStyle = '#7ef0d4';
      ctx.fillText(tk('title'), W / 2, H / 2 - 70);
      ctx.font = '14px "Courier New", Courier, monospace';
      ctx.fillStyle = '#b9c4dd';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 20);
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.fillStyle = '#ffe08a';
      if (blinkOn(g)) {
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 40);
      }
    }

    function drawEnd(ctx, g, won) {
      overlayBox(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 32px "Courier New", Courier, monospace';
      ctx.fillStyle = won ? '#ffe08a' : '#ff8f8f';
      ctx.fillText(won ? tk('youWin') : tk('gameOver'), W / 2, H / 2 - 60);
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.fillStyle = '#b9c4dd';
      ctx.fillText(tk('score') + ' ' + g.score, W / 2, H / 2 - 10);
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.fillStyle = '#7ef0d4';
      if (blinkOn(g)) {
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 40);
      }
    }

    function draw(ctx, g) {
      drawScene(ctx, g);
      drawDock(ctx);
      drawFisher(ctx);
      drawFishAll(ctx, g);
      drawLine(ctx, g);
      drawPopups(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'youwin') drawEnd(ctx, g, true);
      else if (g.state === 'gameover') drawEnd(ctx, g, false);
    }

    // ------------------------------------------------------------------
    // React panel component
    // ------------------------------------------------------------------
    const GAME_KEYS = new Set(['Space', 'Enter', 'KeyR']);

    function FishingIcon(props) {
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
          stroke: 'rgba(45, 212, 191, 0.45)',
          strokeWidth: 2,
        }),
        // Rod.
        h('path', {
          d: 'M12 14 Q 34 10 50 22',
          stroke: '#d9a441',
          strokeWidth: 3,
          fill: 'none',
          strokeLinecap: 'round',
        }),
        // Line.
        h('line', {
          x1: 50,
          y1: 22,
          x2: 50,
          y2: 42,
          stroke: 'rgba(232, 238, 252, 0.8)',
          strokeWidth: 1.5,
        }),
        // J hook.
        h('path', {
          d: 'M50 42 L50 46 A4 4 0 0 1 42 46',
          stroke: '#e8eefc',
          strokeWidth: 2,
          fill: 'none',
        }),
        // Teal fish.
        h('ellipse', { cx: 26, cy: 46, rx: 11, ry: 6, fill: '#2dd4bf' }),
        h('path', { d: 'M15 46 L7 40 L7 52 Z', fill: '#2dd4bf' }),
        h('circle', { cx: 31, cy: 44.5, r: 1.6, fill: '#0b1020' }),
      );
    }

    function FishingGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Hold-to-
      // drop-hook (pointerdown/up) and menu/youwin/gameover taps
      // (start/restart) already existed; only wording changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const g = createGame();

        // ---- sizing: letterbox the logical W×H canvas into the wrapper
        let scale = 1;
        let dpr = 1;
        const applySize = () => {
          const rect = wrap.getBoundingClientRect();
          const aw = rect.width > 0 ? rect.width : W;
          const ah = rect.height > 0 ? rect.height : H;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(aw / W, ah / H);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        // ---- input
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'KeyR') {
            if (!e.repeat) startRound(g);
            return;
          }
          if (e.repeat) return;
          if (g.state !== 'playing') {
            startRound(g);
            return;
          }
          if (e.code === 'Space') g.held = true;
        };
        const onKeyUp = (e) => {
          if (e.code === 'Space') g.held = false;
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') startRound(g);
          else g.held = true;
        };
        const onPointerUp = () => {
          g.held = false;
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);

        // ---- fixed-timestep loop
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const frame = (now) => {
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
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);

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
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
          },
        },
        // Header bar.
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
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontWeight: 'bold',
                fontSize: 15,
                color: 'var(--dsw-alias-label-primary)',
              },
            },
            props.t('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                textAlign: 'right',
              },
            },
            touchUIFlag ? tk('controlsTouch') : props.t('controls'),
          ),
        ),
        // Canvas wrapper.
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
            'aria-label': props.t('title'),
            style: {
              display: 'block',
              borderRadius: 4,
              touchAction: 'none',
              background: '#0b1020',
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
          'fishing: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 95,
              locale: NS,
              label: () => t('panel.label'),
            },
            FishingIcon,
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
            FishingGame,
          ),
        );
      },
    };
  },
});