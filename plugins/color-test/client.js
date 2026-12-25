// Color Test — a client panel plugin: a 30-round hue-matching color game
// rendered entirely on HTML5 canvas. Everything (game loop, rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 102) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/color-test',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'color-test.panel';
    const PANEL_ID = 'color-test';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Color Test',
        title: 'Color Test',
        controls: 'Pick: 1-4 / click · Restart: R · Start: Enter',
        controlsTouch: 'Pick: 1-4 / tap · Restart: R · Start: tap / Enter',
        round: 'ROUND',
        score: 'SCORE',
        correct: 'CORRECT',
        wrong: 'WRONG',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP OR PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '颜色测试',
        title: '颜色测试',
        controls: '选择：1-4 / 点击 · 重新开始：R · 开始：回车',
        controlsTouch: '选择：1-4 / 点按 · 重新开始：R · 开始：点按 / 回车',
        round: '回合',
        score: '分数',
        correct: '正确',
        wrong: '错误',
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
    // Touch support: option picks already work via canvas clicks
    // (onClick) and menu/end states already start via click; the
    // wave adds wording variants only. Auto-detected via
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
    // Board geometry: a 640x560 logical canvas, letterboxed to fit.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 560;
    const TOTAL_ROUNDS = 30;
    const ROUND_MS = 5000; // per-round time limit
    const GOOD_MS = 350; // correct-answer transition
    const BAD_MS = 700; // wrong-answer pause
    const WIN_THRESHOLD = 20;

    // Swatch layout (logical coordinates).
    const TARGET = { x: W / 2 - 110, y: 92, w: 220, h: 130 };
    const TIMER = { x: W / 2 - 110, y: 236, w: 220, h: 10 };
    const OPT_SIZE = 120;
    const OPT_GAP = 40;
    const OPT_Y = 306;
    const OPT_X0 = (W - (4 * OPT_SIZE + 3 * OPT_GAP)) / 2; // 20

    const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

    function optRect(i) {
      return { x: OPT_X0 + i * (OPT_SIZE + OPT_GAP), y: OPT_Y, w: OPT_SIZE, h: OPT_SIZE };
    }

    // ------------------------------------------------------------------
    // Color helpers. Hues are generated in HSL and converted to rgb
    // strings for canvas fills.
    // ------------------------------------------------------------------
    function hslToRgb(h, s, l) {
      const c = (1 - Math.abs(2 * l - 1)) * s;
      const hp = (((h % 360) + 360) % 360) / 60;
      const x = c * (1 - Math.abs((hp % 2) - 1));
      let r = 0;
      let g = 0;
      let b = 0;
      if (hp < 1) [r, g, b] = [c, x, 0];
      else if (hp < 2) [r, g, b] = [x, c, 0];
      else if (hp < 3) [r, g, b] = [0, c, x];
      else if (hp < 4) [r, g, b] = [0, x, c];
      else if (hp < 5) [r, g, b] = [x, 0, c];
      else [r, g, b] = [c, 0, x];
      const m = l - c / 2;
      return (
        'rgb(' +
        Math.round((r + m) * 255) +
        ', ' +
        Math.round((g + m) * 255) +
        ', ' +
        Math.round((b + m) * 255) +
        ')'
      );
    }

    function hueDistance(a, b) {
      const d = Math.abs((((a - b) % 360) + 360) % 360);
      return d > 180 ? 360 - d : d;
    }

    // Difficulty tiers by round: rounds 1-10 easy (hue shift >= 40),
    // 11-20 moderate (>= 12), 21-30 subtle (>= 4).
    function tierOf(round) {
      if (round <= 10) return { min: 40, max: 140 };
      if (round <= 20) return { min: 12, max: 40 };
      return { min: 4, max: 12 };
    }

    function randomHue() {
      return Math.floor(Math.random() * 360);
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | feedback | win | gameover
        time: 0, // ms since mount, advanced by fixed 60Hz steps
        round: 1,
        score: 0,
        targetHue: 0,
        options: [], // [{ hue, rgb }, ...]
        correct: 0, // index of the matching option
        deadline: 0, // g.time when the round expires
        fbUntil: 0, // g.time when the feedback pause ends
        flash: null, // { idx, kind: 'correct'|'wrong' }
        lastKind: null, // feedback text kind shown during the pause
      };
      return g;
    }

    function setupRound(g) {
      const tier = tierOf(g.round);
      const targetHue = randomHue();
      const hues = [targetHue];
      for (let i = 1; i < 4; i++) {
        let hue = 0;
        for (let tries = 0; tries < 60; tries++) {
          const delta = tier.min + Math.random() * (tier.max - tier.min);
          const side = Math.random() < 0.5 ? -1 : 1;
          hue = (targetHue + side * delta + 360) % 360;
          if (hues.every((o) => hueDistance(o, hue) >= tier.min)) break;
        }
        hues.push(hue);
      }
      // Shuffle so the correct option lands at a random position.
      for (let i = hues.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [hues[i], hues[j]] = [hues[j], hues[i]];
      }
      g.targetHue = targetHue;
      g.correct = hues.indexOf(targetHue);
      g.options = hues.map((hue) => ({ hue, rgb: hslToRgb(hue, 0.7, 0.55) }));
      g.deadline = g.time + ROUND_MS;
      g.flash = null;
      g.lastKind = null;
      g.state = 'playing';
    }

    function startGame(g) {
      g.round = 1;
      g.score = 0;
      setupRound(g);
    }

    // idx is 0..3 for a picked option, or -1 for a timeout.
    function answer(g, idx) {
      if (g.state !== 'playing') return;
      const good = idx === g.correct;
      if (good) g.score++;
      g.flash = { idx, kind: good ? 'correct' : 'wrong' };
      g.lastKind = good ? 'correct' : 'wrong';
      g.fbUntil = g.time + (good ? GOOD_MS : BAD_MS);
      g.state = 'feedback';
    }

    function advance(g) {
      if (g.round >= TOTAL_ROUNDS) {
        g.state = g.score >= WIN_THRESHOLD ? 'win' : 'gameover';
        return;
      }
      g.round++;
      setupRound(g);
    }

    // Fixed 60 Hz simulation tick.
    function update(g) {
      g.time += 1000 / 60;
      if (g.state === 'playing' && g.time >= g.deadline) answer(g, -1);
      else if (g.state === 'feedback' && g.time >= g.fbUntil) advance(g);
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => Math.floor(g.time / 400) % 2 === 0;

    function rr(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function shadowOn(ctx) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
    }
    function shadowOff(ctx) {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 14px ' + FONT;
      ctx.fillStyle = '#9fb3d1';
      ctx.textAlign = 'left';
      ctx.fillText(tk('round') + ' ' + g.round + '/' + TOTAL_ROUNDS, 14, 24);
      ctx.textAlign = 'right';
      ctx.fillText(tk('score') + ' ' + g.score, W - 14, 24);
      ctx.strokeStyle = 'rgba(126, 150, 200, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 44.5);
      ctx.lineTo(W, 44.5);
      ctx.stroke();
    }

    function drawTarget(ctx, g) {
      shadowOn(ctx);
      ctx.fillStyle = hslToRgb(g.targetHue, 0.7, 0.55);
      rr(ctx, TARGET.x, TARGET.y, TARGET.w, TARGET.h, 14);
      ctx.fill();
      shadowOff(ctx);
      // Timer bar under the target.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      rr(ctx, TIMER.x, TIMER.y, TIMER.w, TIMER.h, 5);
      ctx.fill();
      const remain =
        g.state === 'playing'
          ? Math.max(0, g.deadline - g.time) / ROUND_MS
          : Math.max(0, g.deadline - g.time) / ROUND_MS;
      if (remain > 0) {
        ctx.fillStyle = remain > 0.3 ? '#4ddc7a' : '#ff5560';
        rr(ctx, TIMER.x, TIMER.y, Math.max(6, TIMER.w * remain), TIMER.h, 5);
        ctx.fill();
      }
    }

    function drawOptions(ctx, g) {
      for (let i = 0; i < g.options.length; i++) {
        const r = optRect(i);
        shadowOn(ctx);
        ctx.fillStyle = g.options[i].rgb;
        rr(ctx, r.x, r.y, r.w, r.h, 12);
        ctx.fill();
        shadowOff(ctx);
        // Feedback flashes: green on a correct pick, red on a wrong one,
        // plus a green pulse on the true option after a wrong pick.
        if (g.state === 'feedback' && g.flash) {
          const f = g.flash;
          if (f.kind === 'correct' && f.idx === i) {
            ctx.fillStyle = 'rgba(80, 255, 140, 0.45)';
            rr(ctx, r.x, r.y, r.w, r.h, 12);
            ctx.fill();
          } else if (f.kind === 'wrong' && f.idx === i) {
            ctx.fillStyle = 'rgba(255, 70, 80, 0.5)';
            rr(ctx, r.x, r.y, r.w, r.h, 12);
            ctx.fill();
          } else if (f.kind === 'wrong' && i === g.correct) {
            const pulse = 0.25 + 0.2 * Math.sin(g.time * 0.02);
            ctx.fillStyle = 'rgba(80, 255, 140, ' + pulse.toFixed(3) + ')';
            rr(ctx, r.x, r.y, r.w, r.h, 12);
            ctx.fill();
          }
        }
        // Option key label.
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 16px ' + FONT;
        ctx.fillStyle = '#9fb3d1';
        ctx.fillText(String(i + 1), r.x + r.w / 2, r.y + r.h + 22);
      }
    }

    function drawFeedback(ctx, g) {
      if (g.state !== 'feedback' || !g.lastKind) return;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillStyle = g.lastKind === 'correct' ? '#4ddc7a' : '#ff5560';
      ctx.fillText(tk(g.lastKind), W / 2, 510);
    }

    function overlay(ctx, title, titleColor) {
      ctx.fillStyle = 'rgba(10, 12, 20, 0.85)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 30px ' + FONT;
      ctx.fillStyle = titleColor;
      ctx.fillText(title, W / 2, H / 2 - 60);
    }

    function drawMenu(ctx, g) {
      overlay(ctx, tk('title').toUpperCase(), '#7ec8ff');
      ctx.font = '13px ' + FONT;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2);
      if (blinkOn(g)) {
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 60);
      }
    }

    function drawEnd(ctx, g) {
      const win = g.state === 'win';
      overlay(
        ctx,
        tk(win ? 'youWin' : 'gameOver'),
        win ? '#4ddc7a' : '#ff5560',
      );
      ctx.font = '15px ' + FONT;
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk('score') + ' ' + g.score + ' / ' + TOTAL_ROUNDS,
        W / 2,
        H / 2,
      );
      if (blinkOn(g)) {
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 60);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#12141c';
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);
      if (g.state === 'menu') {
        drawMenu(ctx, g);
        return;
      }
      if (g.state === 'win' || g.state === 'gameover') {
        drawEnd(ctx, g);
        return;
      }
      drawTarget(ctx, g);
      drawOptions(ctx, g);
      drawFeedback(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with four overlapping color circles.
    // ------------------------------------------------------------------
    function ColorTestIcon(props) {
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
          stroke: 'rgba(126, 150, 255, 0.45)',
          strokeWidth: 2,
        }),
        h('circle', { cx: 26, cy: 26, r: 13, fill: '#ff5560', fillOpacity: 0.9 }),
        h('circle', { cx: 40, cy: 26, r: 13, fill: '#ffd23e', fillOpacity: 0.9 }),
        h('circle', { cx: 26, cy: 40, r: 13, fill: '#4d9bff', fillOpacity: 0.9 }),
        h('circle', { cx: 40, cy: 40, r: 13, fill: '#4ddc7a', fillOpacity: 0.9 }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function ColorTestGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Option picks
      // and menu/end start already work via canvas clicks; only
      // wording changes here.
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

        // Keyboard input: number keys pick options, Enter/Space starts,
        // R restarts at any time. Game keys are preventDefault'ed so the
        // page never scrolls while playing.
        const OPTION_CODES = {
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
          Digit4: 3,
          Numpad1: 0,
          Numpad2: 1,
          Numpad3: 2,
          Numpad4: 3,
        };
        const GAME_KEYS = new Set([
          ...Object.keys(OPTION_CODES),
          'Enter',
          'Space',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g);
            return;
          }
          if (Object.prototype.hasOwnProperty.call(OPTION_CODES, e.code)) {
            answer(g, OPTION_CODES[e.code]);
            return;
          }
          // Enter / Space: start or restart from menu/end states.
          if (g.state === 'menu' || g.state === 'win' || g.state === 'gameover') {
            startGame(g);
          }
        };

        // Pointer input: click an option swatch to pick it; clicking the
        // canvas in menu/end states starts a new game.
        const onClick = (e) => {
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = ((e.clientX - rect.left) * W) / rect.width;
          const y = ((e.clientY - rect.top) * H) / rect.height;
          if (g.state === 'menu' || g.state === 'win' || g.state === 'gameover') {
            startGame(g);
            return;
          }
          if (g.state !== 'playing') return;
          for (let i = 0; i < 4; i++) {
            const r = optRect(i);
            if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
              answer(g, i);
              return;
            }
          }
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
          vw = 700;
          vh = 620;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('click', onClick);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('click', onClick);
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
              background: '#12141c',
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
          'color-test: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 102,
              locale: NS,
              label: () => t('panel.label'),
            },
            ColorTestIcon,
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
            ColorTestGame,
          ),
        );
      },
    };
  },
});