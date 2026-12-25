// Cookie Clicker — a client panel plugin: an idle clicker presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 100) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/cookie-clicker',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'cookie-clicker.panel';
    const PANEL_ID = 'cookie-clicker';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Cookie Clicker',
        title: 'Cookie Clicker',
        controls: 'Click cookie / Space: bake · 1/2/3: buy · R: reset',
        controlsTouch: 'Tap cookie / Space: bake · 1/2/3: buy · R: reset',
        cookies: 'COOKIES',
        cps: 'per second',
        cursor: 'Cursor',
        grandma: 'Grandma',
        factory: 'Factory',
        youWin: 'YOU WIN! 1,000,000 COOKIES BAKED',
        pressStart: 'CLICK TO KEEP PLAYING',
        pressStartTouch: 'TAP TO KEEP PLAYING',
      },

      zh: {
        'panel.label': '曲奇点击器',
        title: '曲奇点击器',
        controls: '点击曲奇 / 空格：烘焙 · 1/2/3：购买 · R：重置',
        controlsTouch: '点按曲奇 / 空格：烘焙 · 1/2/3：购买 · R：重置',
        cookies: '曲奇',
        cps: '每秒',
        cursor: '鼠标',
        grandma: '老奶奶',
        factory: '工厂',
        youWin: '你赢了！已烘焙 1,000,000 块曲奇',
        pressStart: '点击继续游玩',
        pressStartTouch: '点按继续游玩',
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
    // Touch support: cookie taps, golden-cookie taps and win-
    // overlay dismiss taps already existed; the wave adds wording
    // variants only. Auto-detected via ontouchstart /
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

    // ----------------------------------------------------------------
    // Game constants and logic.
    // ----------------------------------------------------------------

    const W = 800;
    const H = 600;
    const WIN_TOTAL = 1000000;
    const COOKIE_X = 265;
    const COOKIE_Y = 330;
    const COOKIE_R = 108;
    const PANEL_X = 540;
    const PANEL_W = 244;
    const ROW_Y0 = 116;
    const ROW_H = 84;
    const ROW_GAP = 12;
    const FRENZY_TICKS = 15 * 60;
    const GOLDEN_LIFE = 8 * 60;

    // cps, base cost, and growth factor ×1.15 per purchase.
    const BUILDINGS = [
      { key: 'cursor', cps: 0.5, base: 15 },
      { key: 'grandma', cps: 4, base: 100 },
      { key: 'factory', cps: 20, base: 1100 },
    ];

    // Fixed pseudo-random chip positions on the cookie (stable per run).
    const CHIPS = (() => {
      let seed = 987654321;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const chips = [];
      for (let i = 0; i < 12; i++) {
        const a = rnd() * Math.PI * 2;
        const d = 0.25 + rnd() * 0.62; // fraction of radius
        chips.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 6 + rnd() * 6 });
      }
      return chips;
    })();

    function rowRect(i) {
      return { x: PANEL_X, y: ROW_Y0 + i * (ROW_H + ROW_GAP), w: PANEL_W, h: ROW_H };
    }

    function costOf(g, i) {
      return Math.ceil(BUILDINGS[i].base * Math.pow(1.15, g.counts[i]));
    }

    function cpsOf(g) {
      let cps = 0;
      for (let i = 0; i < BUILDINGS.length; i++) cps += BUILDINGS[i].cps * g.counts[i];
      return cps * (g.frenzy > 0 ? 7 : 1);
    }

    function clickPower(g) {
      // Click power grows with every upgrade purchased.
      return 1 + g.counts[0] + 2 * g.counts[1] + 5 * g.counts[2];
    }

    function freshState() {
      return {
        cookies: 0,
        total: 0,
        counts: [0, 0, 0],
        frame: 0,
        squish: 0,
        floats: [],
        crumbs: [],
        golden: null,
        goldenIn: 45 * 60 + Math.floor(Math.random() * 45 * 60),
        frenzy: 0,
        won: false,
        showWin: false,
      };
    }

    // Numbers are locale-neutral: 950, 1.2K, 3.4M.
    function fmt(n) {
      if (n < 1000) return String(Math.floor(n));
      if (n < 1000000) return (n / 1000).toFixed(1) + 'K';
      return (n / 1000000).toFixed(2) + 'M';
    }

    function checkWin(g) {
      if (!g.won && g.total >= WIN_TOTAL) {
        g.won = true;
        g.showWin = true;
      }
    }

    function clickCookie(g, x, y) {
      const power = clickPower(g);
      g.cookies += power;
      g.total += power;
      g.squish = 8;
      g.floats.push({ x, y, text: '+' + fmt(power), life: 45 });
      for (let i = 0; i < 8; i++) {
        g.crumbs.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 4,
          vy: -Math.random() * 3.5 - 0.5,
          r: 1.5 + Math.random() * 2.5,
          life: 30 + Math.floor(Math.random() * 20),
        });
      }
      checkWin(g);
    }

    function buy(g, i) {
      const cost = costOf(g, i);
      if (g.cookies >= cost) {
        g.cookies -= cost;
        g.counts[i]++;
      }
    }

    function resetRun(g) {
      const f = freshState();
      for (const k of Object.keys(f)) g[k] = f[k];
    }

    function step(g) {
      g.frame++;
      const earn = cpsOf(g) / 60;
      g.cookies += earn;
      g.total += earn;
      checkWin(g);

      if (g.squish > 0) g.squish--;
      if (g.frenzy > 0) g.frenzy--;

      for (const f of g.floats) {
        f.y -= 1.2;
        f.life--;
      }
      g.floats = g.floats.filter((f) => f.life > 0);

      for (const c of g.crumbs) {
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.15;
        c.life--;
      }
      g.crumbs = g.crumbs.filter((c) => c.life > 0);

      if (g.golden) {
        g.golden.life--;
        if (g.golden.life <= 0) {
          g.golden = null;
          g.goldenIn = 45 * 60 + Math.floor(Math.random() * 45 * 60);
        }
      } else {
        g.goldenIn--;
        if (g.goldenIn <= 0) {
          g.golden = {
            x: 80 + Math.random() * 420,
            y: 140 + Math.random() * 380,
            life: GOLDEN_LIFE,
          };
        }
      }
    }

    // ----------------------------------------------------------------
    // Drawing helpers.
    // ----------------------------------------------------------------

    function rr(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawCursorIcon(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#e8e0d0';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 17);
      ctx.lineTo(4.6, 13.2);
      ctx.lineTo(7.4, 19);
      ctx.lineTo(10.2, 17.6);
      ctx.lineTo(7.4, 12);
      ctx.lineTo(13, 11.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawGrandmaIcon(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#cfc8bd'; // hair bun
      ctx.beginPath();
      ctx.arc(9, 3, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2c9a0'; // face
      ctx.beginPath();
      ctx.arc(9, 10, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5f3d1e';
      ctx.beginPath();
      ctx.arc(6.5, 9, 1.1, 0, Math.PI * 2);
      ctx.arc(11.5, 9, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a05a3c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(9, 12, 3.4, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    function drawFactoryIcon(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#9aa3ad'; // body
      ctx.fillRect(0, 8, 20, 12);
      ctx.fillStyle = '#7d8690'; // sawtooth roof
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, 3);
      ctx.lineTo(6, 8);
      ctx.lineTo(6, 3);
      ctx.lineTo(12, 8);
      ctx.lineTo(12, 3);
      ctx.lineTo(18, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5d666f'; // chimney
      ctx.fillRect(15, 0, 4, 8);
      ctx.fillStyle = '#3a2a1a'; // windows
      ctx.fillRect(3, 12, 4, 4);
      ctx.fillRect(10, 12, 4, 4);
      ctx.restore();
    }

    const ICON_DRAWERS = [drawCursorIcon, drawGrandmaIcon, drawFactoryIcon];

    function draw(ctx, g) {
      // Warm kitchen gradient background.
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#3a2a1a');
      bg.addColorStop(1, '#241a10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Frenzy: warm screen tint.
      if (g.frenzy > 0) {
        ctx.fillStyle = 'rgba(255, 145, 40, ' + (0.07 + 0.03 * Math.sin(g.frame * 0.2)) + ')';
        ctx.fillRect(0, 0, W, H);
      }

      // Thin total-baked progress bar to 1M across the top.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, W, 4);
      ctx.fillStyle = '#e8b04a';
      ctx.fillRect(0, 0, W * Math.min(1, g.total / WIN_TOTAL), 4);

      // HUD: cookie count (top-left) and cps under it.
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#d8c39a';
      ctx.font = '12px sans-serif';
      ctx.fillText(tk('cookies'), 16, 30);
      ctx.fillStyle = '#ffe9c4';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(fmt(g.cookies), 16, 60);
      // The cps label blinks while a frenzy is active.
      const blink = g.frenzy > 0 && (g.frame >> 3) % 2 === 0;
      ctx.fillStyle = g.frenzy > 0 ? (blink ? '#fff2b0' : '#ff9a30') : '#f0c060';
      ctx.font = '13px sans-serif';
      ctx.fillText(fmt(cpsOf(g)) + ' ' + tk('cps'), 16, 82);

      // Giant cookie with squish animation.
      const sx = 1 + g.squish * 0.008;
      const sy = 1 - g.squish * 0.012;
      ctx.save();
      ctx.translate(COOKIE_X, COOKIE_Y);
      ctx.scale(sx, sy);
      const grad = ctx.createRadialGradient(-COOKIE_R * 0.3, -COOKIE_R * 0.3, COOKIE_R * 0.15, 0, 0, COOKIE_R);
      grad.addColorStop(0, '#d9a05b');
      grad.addColorStop(1, '#b5762f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, COOKIE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5f3d1e'; // chocolate chips (fixed pseudo-random)
      for (const c of CHIPS) {
        ctx.beginPath();
        ctx.arc(c.x * COOKIE_R, c.y * COOKIE_R, c.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Crumb particles.
      for (const c of g.crumbs) {
        ctx.globalAlpha = Math.min(1, c.life / 20);
        ctx.fillStyle = '#8a5a2b';
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating "+N" texts.
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px sans-serif';
      for (const f of g.floats) {
        ctx.globalAlpha = Math.min(1, f.life / 25);
        ctx.fillStyle = '#ffe9c4';
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;

      // Buildings panel: rounded dark rows, dimmed when unaffordable.
      for (let i = 0; i < BUILDINGS.length; i++) {
        const r = rowRect(i);
        const affordable = g.cookies >= costOf(g, i);
        ctx.globalAlpha = affordable ? 1 : 0.45;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        rr(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(217, 160, 91, 0.25)';
        ctx.lineWidth = 1;
        rr(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.stroke();

        ICON_DRAWERS[i](ctx, r.x + 14, r.y + r.h / 2 - 9);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffe9c4';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(tk(BUILDINGS[i].key), r.x + 44, r.y + 28);
        ctx.fillStyle = '#d8c39a';
        ctx.font = '12px sans-serif';
        ctx.fillText(
          fmt(costOf(g, i)) + ' · ' + BUILDINGS[i].cps + '/s',
          r.x + 44,
          r.y + 48,
        );
        ctx.fillStyle = '#f0c060';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(String(i + 1), r.x + 44, r.y + 68);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffe9c4';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('×' + g.counts[i], r.x + r.w - 12, r.y + r.h / 2 + 7);
        ctx.globalAlpha = 1;
      }

      // Golden cookie: pulsing amber circle with sparkle.
      if (g.golden) {
        const gx = g.golden.x;
        const gy = g.golden.y;
        const pr = 16 + 3 * Math.sin(g.frame * 0.15);
        const gg = ctx.createRadialGradient(gx - 4, gy - 4, 2, gx, gy, pr);
        gg.addColorStop(0, '#ffe89a');
        gg.addColorStop(1, '#e09a20');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(gx, gy, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7a4d12';
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.6;
          ctx.beginPath();
          ctx.arc(gx + Math.cos(a) * pr * 0.45, gy + Math.sin(a) * pr * 0.45, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        const sa = g.frame * 0.1;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        for (let k = 0; k < 3; k++) {
          const a = sa + (k / 3) * Math.PI * 2;
          const px = gx + Math.cos(a) * (pr + 7);
          const py = gy + Math.sin(a) * (pr + 7);
          ctx.beginPath();
          ctx.moveTo(px, py - 4);
          ctx.lineTo(px + 2, py);
          ctx.lineTo(px, py + 4);
          ctx.lineTo(px - 2, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Win overlay (blinking pressStart); the game keeps playing after.
      if (g.showWin) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd75e';
        ctx.font = 'bold 30px sans-serif';
        ctx.fillText(tk('youWin'), W / 2, H / 2 - 16);
        if ((g.frame >> 4) % 2 === 0) {
          ctx.fillStyle = '#ffe9c4';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 24);
        }
      }
    }

    // ----------------------------------------------------------------
    // Icon component (left-nav entry). Inline SVG, no external assets.
    // ----------------------------------------------------------------

    function CookieClickerIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: '1em',
          height: '1em',
          style: { display: 'block', flexShrink: 0 },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(217, 160, 91, 0.45)',
          strokeWidth: 2,
        }),
        h('circle', { cx: 32, cy: 32, r: 21, fill: '#d9a05b' }),
        h('circle', { cx: 25, cy: 26, r: 3.4, fill: '#5f3d1e' }),
        h('circle', { cx: 39, cy: 24, r: 3, fill: '#5f3d1e' }),
        h('circle', { cx: 33, cy: 35, r: 3.6, fill: '#5f3d1e' }),
        h('circle', { cx: 23, cy: 38, r: 2.8, fill: '#5f3d1e' }),
        h('circle', { cx: 42, cy: 37, r: 3.1, fill: '#5f3d1e' }),
        h('circle', { cx: 31, cy: 45, r: 2.6, fill: '#5f3d1e' }),
      );
    }

    // ----------------------------------------------------------------
    // Game component (main panel). Pure Canvas 2D rendering.
    // ----------------------------------------------------------------

    const GAME_KEYS = new Set(['Space', 'Digit1', 'Digit2', 'Digit3', 'KeyR']);

    function CookieClickerGame(props) {
      const canvasRef = useRef(null);
      const t = props.t || ((key) => key);
      // Touch device auto-detection: tap-based wording. Cookie
      // taps, golden-cookie taps and win-overlay dismiss taps
      // already existed; only wording changes here.
      const dev = useDeviceInfo(canvasRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const wrap = canvas.parentElement;

        let raf = 0;
        let scale = 1;
        let dpr = 1;

        function applySize() {
          const rect = wrap.getBoundingClientRect();
          let vw = Math.floor(rect.width) - 16;
          let vh = Math.floor(rect.height) - 16;
          // Fallback logical canvas if the wrapper has no measurable size.
          if (vw <= 0 || vh <= 0) {
            vw = 816;
            vh = 616;
          }
          scale = Math.min(vw / W, vh / H);
          dpr = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        }

        const ro = new ResizeObserver(() => applySize());
        ro.observe(wrap);
        applySize();

        const g = freshState();
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;

        function frame(now) {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            step(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0;

          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);

        // Pointer input: cookie click, golden cookie, building rows.
        function onPointerDown(e) {
          const rect = canvas.getBoundingClientRect();
          const lx = (e.clientX - rect.left) / scale;
          const ly = (e.clientY - rect.top) / scale;
          if (g.showWin) {
            g.showWin = false;
            return;
          }
          if (g.golden) {
            const dx = lx - g.golden.x;
            const dy = ly - g.golden.y;
            if (dx * dx + dy * dy <= 30 * 30) {
              g.frenzy = FRENZY_TICKS;
              g.golden = null;
              g.goldenIn = 45 * 60 + Math.floor(Math.random() * 45 * 60);
              return;
            }
          }
          const dcx = lx - COOKIE_X;
          const dcy = ly - COOKIE_Y;
          if (dcx * dcx + dcy * dcy <= (COOKIE_R + 10) * (COOKIE_R + 10)) {
            clickCookie(g, lx, ly);
            return;
          }
          for (let i = 0; i < BUILDINGS.length; i++) {
            const r = rowRect(i);
            if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
              buy(g, i);
              return;
            }
          }
        }
        canvas.addEventListener('pointerdown', onPointerDown);

        // Keyboard input: Space bakes, 1/2/3 buy buildings, R resets.
        function onKeyDown(e) {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (g.showWin) {
            g.showWin = false;
            return;
          }
          if (e.code === 'Space') {
            clickCookie(g, COOKIE_X + (Math.random() - 0.5) * 60, COOKIE_Y - 40);
          } else if (e.code === 'Digit1') {
            buy(g, 0);
          } else if (e.code === 'Digit2') {
            buy(g, 1);
          } else if (e.code === 'Digit3') {
            buy(g, 2);
          } else if (e.code === 'KeyR') {
            resetRun(g);
          }
        }
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '100%',
            background: 'var(--dsw-alias-bg-layer-0)',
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
              flexShrink: 0,
            },
          },
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-label)' } },
            t('panel.label'),
          ),
          h(
            'span',
            { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
            touchUIFlag ? tk('controlsTouch') : t('controls'),
          ),
        ),
        h(
          'div',
          {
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
            'aria-label': t('title'),
            style: {
              display: 'block',
              background: '#241a10',
              borderRadius: 6,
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
          'cookie-clicker: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 100,
              locale: NS,
              label: () => t('panel.label'),
            },
            CookieClickerIcon,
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
            CookieClickerGame,
          ),
        );
      },
    };
  },
});