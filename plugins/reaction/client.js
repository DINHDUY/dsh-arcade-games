// Reaction Time — a client panel plugin: a five-round reflex test rendered
// as a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser on a pure Canvas 2D surface; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 101) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/reaction',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'reaction.panel';
    const PANEL_ID = 'reaction';

    // Locale dictionaries. Missing keys fall back to `en` upstream and to
    // the key itself in tk().
    const DICTS = {
      en: {
        'panel.label': 'Reaction Time',
        title: 'Reaction Time',
        controls: 'Click / Space: react · R: restart',
        controlsTouch: 'Tap / Space: react · R: restart',
        wait: 'WAIT…',
        now: 'TAP NOW!',
        tooSoon: 'TOO SOON!',
        best: 'BEST',
        score: 'AVG',
        youWin: 'SHARP!',
        pressStart: 'CLICK OR PRESS SPACE TO START',
        pressStartTouch: 'TAP OR PRESS SPACE TO START',
      },

      zh: {
        'panel.label': '反应测试',
        title: '反应测试',
        controls: '点击 / 空格：作出反应 · R：重新开始',
        controlsTouch: '点按 / 空格：作出反应 · R：重新开始',
        wait: '等待…',
        now: '快！点它！',
        tooSoon: '太早了！',
        best: '最佳',
        score: '平均',
        youWin: '反应惊人！',
        pressStart: '点击或按空格开始',
        pressStartTouch: '点按或按空格开始',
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
    // Touch support: react taps (start / react / restart all flow
    // through handleAction) already existed; the wave adds wording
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

    // ------------------------------------------------------------------
    // Geometry and tuning. The logical canvas is 640x520; the panel
    // letterboxes it into whatever space the main slot provides.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 520;
    const CX = W / 2;
    const CY = H / 2 + 20;
    const R = 90;
    const ROUNDS = 5;
    const STEP = 1000 / 60;

    const COL_WAIT = '#c2453f';
    const COL_GO = '#3fae6a';
    const COL_GOOD = '#3fae6a';
    const COL_MID = '#e0a63f';
    const COL_BAD = '#d4556a';

    function mean(list) {
      if (!list.length) return 0;
      let s = 0;
      for (const r of list) s += r.ms;
      return s / list.length;
    }

    function bestMs(list) {
      let b = Infinity;
      for (const r of list) if (r.ms < b) b = r.ms;
      return Number.isFinite(b) ? b : 0;
    }

    function dotColor(ms) {
      if (ms < 200) return COL_GOOD;
      if (ms < 300) return COL_MID;
      return COL_BAD;
    }

    // ------------------------------------------------------------------
    // Game state. A round is: wait (random 1.2–3.5s) → go → reaction.
    // Clicking during wait scores 0 for that round; clicking after go
    // records the reaction in ms. After 5 rounds an overlay decides win
    // (average under 300 ms) or loss.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'pressStart', // pressStart | wait | go | between | youWin | gameOver
        clock: 0,
        frame: 0,
        round: 0, // rounds completed this game
        results: [], // [{ ms, score }, ...]
        waitUntil: 0,
        goReal: 0, // performance.now() when the circle turned green
        nextAt: 0, // clock time when the next round starts
        flashUntil: 0, // too-soon flash window
        last: null, // last reaction in ms (null if too soon)
        ripples: [], // [{ t0, x, y }, ...]
        start: false, // pending start/restart activation
      };
    }

    function startGame(g) {
      g.round = 0;
      g.results = [];
      g.last = null;
      g.ripples = [];
      g.flashUntil = 0;
      startRound(g);
    }

    function startRound(g) {
      g.state = 'wait';
      g.waitUntil = g.clock + 1200 + Math.random() * 2300; // 1.2–3.5 s
    }

    function finishCheck(g) {
      if (g.round >= ROUNDS) {
        g.state = mean(g.results) < 300 ? 'youWin' : 'gameOver';
      } else {
        startRound(g);
      }
    }

    function recordReact(g) {
      const ms = Math.max(1, Math.round(performance.now() - g.goReal));
      g.results.push({ ms, score: Math.max(0, 500 - ms) });
      g.last = ms;
      g.round++;
      g.state = 'between';
      g.nextAt = g.clock + 900; // let the result breathe, then next round
    }

    function recordTooSoon(g) {
      g.results.push({ ms: 500, score: 0 });
      g.last = null;
      g.round++;
      g.flashUntil = g.clock + 1000;
      g.state = 'between';
      g.nextAt = g.clock + 1000; // next round after 1 s
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.clock += STEP;
      g.frame++;
      g.ripples = g.ripples.filter((rp) => g.clock - rp.t0 < 600);
      if (g.start) {
        g.start = false;
        if (
          g.state === 'pressStart' ||
          g.state === 'youWin' ||
          g.state === 'gameOver'
        ) {
          startGame(g);
        }
        return;
      }
      if (g.state === 'wait' && g.clock >= g.waitUntil) {
        g.state = 'go';
        g.goReal = performance.now();
      } else if (g.state === 'between' && g.clock >= g.nextAt) {
        finishCheck(g);
      }
    }

    // ------------------------------------------------------------------
    // Rendering — pure Canvas 2D.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawBackground(ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0b1020');
      grad.addColorStop(1, '#141a2e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    function drawRipples(ctx, g) {
      for (const rp of g.ripples) {
        const age = g.clock - rp.t0;
        const k = Math.min(1, age / 600);
        ctx.strokeStyle = 'rgba(140, 200, 255, ' + (0.5 * (1 - k)).toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 20 + k * 120, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawDots(ctx, g) {
      const gap = 26;
      const x0 = CX - ((ROUNDS - 1) * gap) / 2;
      for (let i = 0; i < ROUNDS; i++) {
        const x = x0 + i * gap;
        const y = 28;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        if (i < g.results.length) {
          ctx.fillStyle = dotColor(g.results[i].ms);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    function drawStats(ctx, g) {
      if (!g.results.length) return;
      ctx.textBaseline = 'middle';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = '#9fb3d1';
      ctx.textAlign = 'left';
      ctx.fillText(
        tk('score') + ' ' + Math.round(mean(g.results)) + ' ms',
        16,
        28,
      );
      ctx.textAlign = 'right';
      ctx.fillText(tk('best') + ' ' + bestMs(g.results) + ' ms', W - 16, 28);
    }

    function drawCircle(ctx, g) {
      const waiting = g.state === 'wait';
      const go = g.state === 'go';
      if (!waiting && !go) return;
      const pulse = waiting ? 1 + 0.03 * Math.sin(g.clock * 0.008) : 1;
      const r = R * pulse;
      ctx.save();
      ctx.shadowColor = waiting ? 'rgba(194, 69, 63, 0.55)' : 'rgba(63, 174, 106, 0.65)';
      ctx.shadowBlur = 40;
      ctx.fillStyle = waiting ? COL_WAIT : COL_GO;
      ctx.beginPath();
      ctx.arc(CX, CY, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(waiting ? tk('wait') : tk('now'), CX, CY);
    }

    function drawLast(ctx, g) {
      if (g.last === null) return;
      ctx.fillStyle = dotColor(g.last);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.fillText(g.last + ' ms', CX, H - 60);
    }

    function drawTooSoon(ctx, g) {
      if (g.clock >= g.flashUntil) return;
      ctx.fillStyle = COL_BAD;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText(tk('tooSoon'), CX, CY);
    }

    function drawOverlay(ctx, g, kind) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (kind === 'pressStart') {
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillText(tk('title').toUpperCase(), CX, CY - 90);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), CX, CY - 40);
      } else {
        const win = kind === 'youWin';
        ctx.fillStyle = win ? COL_GOOD : COL_BAD;
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillText(win ? tk('youWin') : tk('title'), CX, CY - 100);
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.fillText(
          tk('score') + ' ' + Math.round(mean(g.results)) + ' ms',
          CX,
          CY - 40,
        );
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(tk('best') + ' ' + bestMs(g.results) + ' ms', CX, CY - 5);
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), CX, CY + 60);
      }
    }

    function draw(ctx, g) {
      drawBackground(ctx);
      drawDots(ctx, g);
      drawStats(ctx, g);
      drawRipples(ctx, g);
      drawCircle(ctx, g);
      drawLast(ctx, g);
      drawTooSoon(ctx, g);
      if (g.state === 'pressStart') drawOverlay(ctx, g, 'pressStart');
      else if (g.state === 'youWin') drawOverlay(ctx, g, 'youWin');
      else if (g.state === 'gameOver') drawOverlay(ctx, g, 'gameOver');
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile with a target and a lightning bolt.
    // ------------------------------------------------------------------
    function ReactionIcon(props) {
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
          stroke: 'rgba(120, 160, 220, 0.35)',
          strokeWidth: 2,
        }),
        // Target rings.
        h('circle', {
          cx: 26,
          cy: 32,
          r: 14,
          fill: 'none',
          stroke: '#c2453f',
          strokeWidth: 3,
        }),
        h('circle', {
          cx: 26,
          cy: 32,
          r: 7,
          fill: 'none',
          stroke: '#c2453f',
          strokeWidth: 3,
        }),
        h('circle', { cx: 26, cy: 32, r: 2.5, fill: '#e8eefc' }),
        // Lightning bolt.
        h('path', {
          d: 'M44 12 L34 34 L41 34 L36 52 L50 28 L43 28 L48 12 Z',
          fill: '#ffd23e',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function ReactionGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. React taps
      // (start / react / restart all flow through handleAction)
      // already existed; only wording changes here.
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

        // Pointer input: a click during wait is too soon, a click after
        // the circle turns green is the reaction. Ripples are stamped at
        // the click point in logical canvas coordinates.
        function addRipple(x, y) {
          g.ripples.push({ t0: g.clock, x, y });
          if (g.ripples.length > 6) g.ripples.shift();
        }
        function logicalPoint(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) / scale,
            y: (e.clientY - r.top) / scale,
          };
        }
        function handleAction(e) {
          if (e) e.preventDefault();
          const pt = e ? logicalPoint(e) : { x: CX, y: CY };
          if (
            g.state === 'pressStart' ||
            g.state === 'youWin' ||
            g.state === 'gameOver'
          ) {
            g.start = true;
          } else if (g.state === 'wait') {
            addRipple(pt.x, pt.y);
            recordTooSoon(g);
          } else if (g.state === 'go') {
            addRipple(pt.x, pt.y);
            recordReact(g);
          }
        }
        const onPointerDown = (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          handleAction(e);
        };

        // Keyboard input: Space/Enter act like a click; R restarts
        // anytime. All game keys are preventDefault'ed so the page never
        // scrolls while playing.
        const onKeyDown = (e) => {
          if (e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            if (e.repeat) return;
            handleAction(null);
          } else if (e.code === 'KeyR') {
            e.preventDefault();
            if (!e.repeat) startGame(g);
          }
        };

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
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
          vw = W + 16;
          vh = H + 16;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        canvas.addEventListener('pointerdown', onPointerDown);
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
              borderRadius: 4,
              cursor: 'pointer',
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
          'reaction: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 101,
              locale: NS,
              label: () => t('panel.label'),
            },
            ReactionIcon,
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
            ReactionGame,
          ),
        );
      },
    };
  },
});