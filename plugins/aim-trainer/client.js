// Aim Trainer — a client panel plugin: a 60-second reflex/accuracy run
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 103) plus a main panel page.
window.__ModuleLoader__.load({
  id: '@local/aim-trainer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'aim-trainer.panel';
    const PANEL_ID = 'aim-trainer';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Aim Trainer',
        title: 'Aim Trainer',
        controls: 'Click targets · Start: Enter / Space · Restart: R',
        controlsTouch: 'Tap targets · Start: tap / Enter · Restart: R',
        score: 'SCORE',
        accuracy: 'ACC',
        time: 'TIME',
        hits: 'HITS',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP OR PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '瞄准训练',
        title: '瞄准训练',
        controls: '点击目标 · 开始：回车 / 空格 · 重开：R',
        controlsTouch: '点按目标 · 开始：点按 / 回车 · 重开：R',
        score: '分数',
        accuracy: '命中率',
        time: '时间',
        hits: '命中',
        youWin: '你赢了',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点按或按回车开始',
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
    // Touch support: targets are shot via pointerdown, which touch
    // taps produce natively; the wave adds tap-anywhere start on the
    // overlays plus wording variants. Auto-detected via ontouchstart /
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
    // Board geometry. Logical 720x520 canvas; a 56px HUD strip sits at
    // the top and targets never spawn inside it.
    // ------------------------------------------------------------------
    const W = 720;
    const H = 520;
    const HUD_H = 56;
    const MARGIN = 40;

    const RUN_MS = 60000; // 60-second run
    const WIN_HITS = 30; // hits needed to win
    const TARGET_R = 26;
    const LIFE_START = 1600; // ms, at the beginning of the run
    const LIFE_END = 700; // ms, at the end of the run

    // Target lifetime shrinks linearly from 1.6s to 0.7s over the run.
    function lifeFor(g) {
      const t = 1 - Math.max(0, g.timeLeft) / RUN_MS;
      return LIFE_START - (LIFE_START - LIFE_END) * t;
    }

    function accuracyOf(g) {
      if (!g.shots) return 0;
      return Math.round((g.hits / g.shots) * 100);
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // menu | playing | won | gameover
        frame: 0,
        timeLeft: RUN_MS,
        score: 0,
        hits: 0,
        shots: 0,
        target: null, // {x, y, r, age, life}
        particles: [],
        ripples: [],
        flashes: [],
        cross: { x: -1, y: -1, inside: false },
      };
    }

    function spawnTarget(g) {
      const x = MARGIN + Math.random() * (W - 2 * MARGIN);
      const y = HUD_H + MARGIN + Math.random() * (H - HUD_H - 2 * MARGIN);
      const life = lifeFor(g);
      g.target = { x, y, r: TARGET_R, age: 0, life };
    }

    function startGame(g) {
      g.state = 'playing';
      g.timeLeft = RUN_MS;
      g.score = 0;
      g.hits = 0;
      g.shots = 0;
      g.target = null;
      g.particles = [];
      g.ripples = [];
      g.flashes = [];
      spawnTarget(g);
    }

    function endGame(g) {
      g.timeLeft = 0;
      g.state = g.hits >= WIN_HITS ? 'won' : 'gameover';
      g.target = null;
    }

    // A click on the canvas: hit the live target or take a miss.
    function handleShot(g, x, y) {
      if (g.state !== 'playing') return;
      g.shots++;
      const t = g.target;
      if (t) {
        const dx = x - t.x;
        const dy = y - t.y;
        if (dx * dx + dy * dy <= t.r * t.r) {
          // Hit: points scale with the target's remaining life.
          const remaining = Math.max(0, t.life - t.age);
          g.score += Math.max(10, Math.round((100 * remaining) / t.life));
          g.hits++;
          // Ring burst particles.
          for (let i = 0; i < 14; i++) {
            const a = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
            const sp = 2 + Math.random() * 3;
            g.particles.push({
              x: t.x,
              y: t.y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              age: 0,
              life: 420 + Math.random() * 180,
              r: 1.5 + Math.random() * 2,
              amber: i % 2 === 0,
            });
          }
          // Brief white ring flash at the hit point.
          g.flashes.push({ x: t.x, y: t.y, age: 0, life: 220, r: t.r });
          spawnTarget(g); // next target spawns immediately
          return;
        }
      }
      // Empty canvas: gray ripple for a shot miss.
      g.ripples.push({ x, y, age: 0, life: 380 });
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        g.timeLeft -= 1000 / 60;
        if (g.timeLeft <= 0) {
          endGame(g);
        } else if (g.target) {
          g.target.age += 1000 / 60;
          if (g.target.age >= g.target.life) {
            // Expired unclicked: a lost opportunity, no extra penalty.
            spawnTarget(g);
          }
        }
      }
      // Animations keep advancing in every state so bursts finish cleanly.
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        p.age += 1000 / 60;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        if (p.age >= p.life) g.particles.splice(i, 1);
      }
      for (let i = g.ripples.length - 1; i >= 0; i--) {
        const r = g.ripples[i];
        r.age += 1000 / 60;
        if (r.age >= r.life) g.ripples.splice(i, 1);
      }
      for (let i = g.flashes.length - 1; i >= 0; i--) {
        const f = g.flashes[i];
        f.age += 1000 / 60;
        if (f.age >= f.life) g.flashes.splice(i, 1);
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawBackground(ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#10131c');
      grad.addColorStop(1, '#1a1f2e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      // Faint grid lines.
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 40; x < W; x += 40) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
      }
      for (let y = 40; y < H; y += 40) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
      }
      ctx.stroke();
    }

    function drawTarget(ctx, g) {
      const t = g.target;
      if (!t) return;
      // Fade out during the final 400ms of the target's life.
      const remaining = Math.max(0, t.life - t.age);
      const alpha = Math.min(1, remaining / 400);
      ctx.save();
      ctx.globalAlpha = alpha;
      // Soft glow.
      ctx.shadowColor = 'rgba(245, 158, 11, 0.8)';
      ctx.shadowBlur = 18;
      // Concentric bullseye rings: amber outer, red middle, amber core.
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // Remaining-life arc around the target.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(
        t.x,
        t.y,
        t.r + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (remaining / t.life),
      );
      ctx.stroke();
      ctx.restore();
    }

    function drawEffects(ctx, g) {
      // Ring burst particles.
      for (const p of g.particles) {
        const k = 1 - p.age / p.life;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = p.amber ? '#f59e0b' : '#ef4444';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Gray ripples for empty-canvas misses.
      for (const r of g.ripples) {
        const k = r.age / r.life;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.strokeStyle = 'rgba(160, 170, 190, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 4 + k * 22, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Brief white ring flashes on hits.
      for (const f of g.flashes) {
        const k = f.age / f.life;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r + k * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      // Score top-left, accuracy small underneath.
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(tk('score') + ' ' + g.score, 12, 20);
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('accuracy') + ' ' + accuracyOf(g) + '%', 12, 40);

      // Hits top-center.
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('hits') + ' ' + g.hits, W / 2, HUD_H / 2);

      // Remaining time top-right: bar + seconds.
      const secs = Math.max(0, Math.ceil(g.timeLeft / 1000));
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('time') + ' ' + secs + 's', W - 12, 20);
      const barW = 130;
      const barX = W - 12 - barW;
      const barY = 34;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(barX, barY, barW, 6);
      const frac = Math.max(0, g.timeLeft / RUN_MS);
      ctx.fillStyle = frac > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(barX, barY, barW * frac, 6);
    }

    function drawCrosshair(ctx, g) {
      const c = g.cross;
      if (!c.inside) return;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      // Four ticks at the cardinal points.
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        ctx.moveTo(c.x + dx * 6, c.y + dy * 6);
        ctx.lineTo(c.x + dx * 14, c.y + dy * 14);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawOverlay(ctx, g, titleKey, titleColor) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = titleColor;
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk(titleKey).toUpperCase(), W / 2, H / 2 - 60);
      if (g.state === 'won' || g.state === 'gameover') {
        ctx.font = '14px "Courier New", Courier, monospace';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(tk('hits') + ' ' + g.hits, W / 2, H / 2 - 10);
        ctx.fillText(tk('accuracy') + ' ' + accuracyOf(g) + '%', W / 2, H / 2 + 14);
      } else {
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '12px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 10);
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 60);
      }
    }

    function draw(ctx, g) {
      drawBackground(ctx);
      if (g.state === 'playing') drawTarget(ctx, g);
      drawEffects(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawOverlay(ctx, g, 'title', '#fbbf24');
      else if (g.state === 'won') drawOverlay(ctx, g, 'youWin', '#4ade80');
      else if (g.state === 'gameover') drawOverlay(ctx, g, 'gameOver', '#f87171');
      drawCrosshair(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a crosshair reticle over a
    // target. Inline SVG only, no external assets.
    // ------------------------------------------------------------------
    function AimTrainerIcon(props) {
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
          stroke: 'rgba(245, 158, 11, 0.45)',
          strokeWidth: 2,
        }),
        // Target: concentric rings.
        h('circle', { cx: 32, cy: 32, r: 16, fill: '#dc2626' }),
        h('circle', { cx: 32, cy: 32, r: 10, fill: '#f59e0b' }),
        h('circle', { cx: 32, cy: 32, r: 4, fill: '#fff7ed' }),
        // Crosshair reticle: thin circle + 4 ticks.
        h('circle', {
          cx: 32,
          cy: 32,
          r: 24,
          fill: 'none',
          stroke: 'rgba(255, 255, 255, 0.85)',
          strokeWidth: 2,
        }),
        h('line', { x1: 32, y1: 4, x2: 32, y2: 12, stroke: '#ffffff', strokeWidth: 2 }),
        h('line', { x1: 32, y1: 52, x2: 32, y2: 60, stroke: '#ffffff', strokeWidth: 2 }),
        h('line', { x1: 4, y1: 32, x2: 12, y2: 32, stroke: '#ffffff', strokeWidth: 2 }),
        h('line', { x1: 52, y1: 32, x2: 60, y2: 32, stroke: '#ffffff', strokeWidth: 2 }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function AimTrainerGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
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

        // Pointer input: the native cursor is hidden (CSS cursor:'none'),
        // a custom crosshair follows the pointer inside the canvas.
        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) / scale,
            y: (e.clientY - r.top) / scale,
          };
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          g.cross.x = p.x;
          g.cross.y = p.y;
          g.cross.inside = true;
          if (g.state !== 'playing') {
            // Tap anywhere starts/restarts from the overlays (all
            // pointer types).
            startGame(g);
            return;
          }
          handleShot(g, p.x, p.y);
        };
        const onPointerMove = (e) => {
          const p = toLogical(e);
          g.cross.x = p.x;
          g.cross.y = p.y;
          g.cross.inside = true;
        };
        const onPointerLeave = () => {
          g.cross.inside = false;
        };

        // Keyboard input: Enter/Space starts from the overlays, R restarts
        // anytime. Game keys are preventDefault'ed so the page never
        // scrolls while playing.
        const GAME_KEYS = new Set(['Enter', 'Space', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') startGame(g);
          else if (g.state !== 'playing') startGame(g);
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
          vw = 720;
          vh = 520;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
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
              background: '#10131c',
              borderRadius: 4,
              cursor: 'none',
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
          'aim-trainer: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 103,
              locale: NS,
              label: () => t('panel.label'),
            },
            AimTrainerIcon,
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
            AimTrainerGame,
          ),
        );
      },
    };
  },
});