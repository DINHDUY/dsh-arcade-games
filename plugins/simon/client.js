// Simon — a client panel plugin: a color-sound sequence memory game (pure
// visual, no audio assets) rendered on canvas as a native Harness Web UI
// panel. Everything (game loop, rendering, input) runs in the browser; the
// host side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 67) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/simon',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'simon.panel';
    const PANEL_ID = 'simon';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. en and zh share an identical key set.
    const DICTS = {
      en: {
        'panel.label': 'Simon',
        title: 'Simon',
        controls: 'Repeat the sequence: click a pad or press 1-4 / arrows · Enter starts',
        controlsTouch: 'Repeat the sequence: tap a pad · Tap to start',
        level: 'ROUND',
        best: 'BEST',
        youWin: 'ROUND CLEAR',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '记忆光谱',
        title: '记忆光谱',
        controls: '重复序列：点击方块或按 1-4 / 方向键 · 回车开始',
        controlsTouch: '重复序列：点按方块 · 点击开始',
        level: '回合',
        best: '最佳',
        youWin: '回合完成',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: pads already respond to pointer taps, and the
    // wave makes simultaneous multi-touch safe — pad presses go
    // through a queue (wantPads) instead of a single overwritten
    // slot, so two fingers tapping in the same tick both register
    // in tap order (previously the first tap was dropped, which
    // could turn a correct fast double-tap into a false game
    // over). Wording variants for touch UI. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse),
    // re-checked on resize / orientation changes.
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

    // Logical canvas size: 640x700 with a HUD strip on top.
    const W = 640;
    const H = 700;
    const HUD_H = 44;
    const CX = W / 2;
    const CY = HUD_H + (H - HUD_H) / 2;
    const R_OUT = 110; // pad outer radius
    const R_IN = 46; // pad inner radius (dark hub inside)
    const PAD_GAP = 0.055; // radians trimmed off each side of a quadrant

    const TAU = Math.PI * 2;
    const HALF = Math.PI / 2;

    // Four quadrant pads: 0 red (top-left), 1 green (top-right),
    // 2 amber (bottom-right), 3 blue (bottom-left). Angles use screen
    // coordinates (y grows downward), so top-left spans PI..1.5*PI.
    const PADS = [
      { color: '#e5484d', bright: '#ff8a8f', glow: '#ff5560', a0: Math.PI, a1: 1.5 * Math.PI },
      { color: '#2fbf58', bright: '#7df09a', glow: '#3ddc68', a0: 1.5 * Math.PI, a1: TAU },
      { color: '#e09a1f', bright: '#ffd166', glow: '#ffb020', a0: 0, a1: HALF },
      { color: '#3d8fe0', bright: '#8fc6ff', glow: '#4da6ff', a0: HALF, a1: Math.PI },
    ];

    const MONO = '"Courier New", Courier, monospace';
    const STEP = 1000 / 60; // fixed simulation step (ms)

    // Playback pacing per round: 480/220 base, faster from round 5,
    // capped from round 9.
    function timing(round) {
      if (round >= 9) return { on: 300, gap: 130 };
      if (round >= 5) return { on: 380, gap: 160 };
      return { on: 480, gap: 220 };
    }

    function createGame() {
      return {
        // menu | show | input | clear | gameover
        state: 'menu',
        frame: 0,
        round: 1,
        best: 0, // highest round reached, memory-only for this session
        seq: [], // pad ids to reproduce
        showIdx: 0, // playback index into seq
        phase: 'gap', // playback sub-phase: 'on' | 'gap'
        phaseT: 0, // ms elapsed in the current playback sub-phase
        litPad: -1, // pad currently flashing during playback
        pressPad: -1, // pad lit by the player's press
        pressT: 0, // ms remaining on that press light
        entered: 0, // steps entered so far this round
        clearT: 0, // ms elapsed in the round-clear pulse
        wantStart: false, // queued start/restart request
        wantPads: [], // queued pad presses (drained in order; safe for
        // simultaneous multi-touch taps)
      };
    }

    function startRound(g, n) {
      g.round = n;
      g.seq.push(Math.floor(Math.random() * 4));
      g.state = 'show';
      g.showIdx = 0;
      g.phase = 'gap';
      g.phaseT = 0;
      g.litPad = -1;
      g.entered = 0;
      g.pressPad = -1;
      g.pressT = 0;
    }

    function startGame(g) {
      g.seq = [];
      g.round = 0;
      startRound(g, 1);
    }

    function noteBest(g) {
      if (g.round > g.best) g.best = g.round;
    }

    function handlePress(g, p) {
      if (g.state === 'menu' || g.state === 'gameover') {
        startGame(g);
        return;
      }
      // Input is ignored while the sequence is playing back (or pulsing).
      if (g.state !== 'input') return;
      g.pressPad = p;
      g.pressT = 220;
      if (p === g.seq[g.entered]) {
        g.entered++;
        if (g.entered >= g.seq.length) {
          noteBest(g);
          g.state = 'clear';
          g.clearT = 0;
        }
      } else {
        noteBest(g);
        g.state = 'gameover';
      }
    }

    function update(g) {
      g.frame++;
      if (g.pressT > 0) {
        g.pressT -= STEP;
        if (g.pressT <= 0) {
          g.pressT = 0;
          g.pressPad = -1;
        }
      }
      if (g.wantStart) {
        g.wantStart = false;
        if (g.state === 'menu' || g.state === 'gameover') startGame(g);
      }
      while (g.wantPads.length) {
        handlePress(g, g.wantPads.shift());
      }
      if (g.state === 'show') {
        const t = timing(g.round);
        g.phaseT += STEP;
        if (g.phase === 'on') {
          if (g.phaseT >= t.on) {
            g.phase = 'gap';
            g.phaseT = 0;
            g.litPad = -1;
          }
        } else if (g.phaseT >= t.gap) {
          g.showIdx++;
          if (g.showIdx >= g.seq.length) {
            g.state = 'input';
            g.entered = 0;
            g.litPad = -1;
          } else {
            g.phase = 'on';
            g.phaseT = 0;
            g.litPad = g.seq[g.showIdx];
          }
        }
      } else if (g.state === 'clear') {
        g.clearT += STEP;
        if (g.clearT >= 1000) startRound(g, g.round + 1);
      }
    }

    // Map a point in logical canvas space to a pad id, or -1.
    function padAt(lx, ly) {
      const dx = lx - CX;
      const dy = ly - CY;
      const dist = Math.hypot(dx, dy);
      if (dist < R_IN - 10 || dist > R_OUT + 14) return -1;
      let ang = Math.atan2(dy, dx);
      if (ang < 0) ang += TAU;
      if (ang >= Math.PI && ang < 1.5 * Math.PI) return 0; // red, top-left
      if (ang >= 1.5 * Math.PI) return 1; // green, top-right
      if (ang < HALF) return 2; // amber, bottom-right
      return 3; // blue, bottom-left
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function padPath(ctx, pad) {
      ctx.beginPath();
      ctx.arc(CX, CY, R_OUT, pad.a0 + PAD_GAP, pad.a1 - PAD_GAP, false);
      ctx.arc(CX, CY, R_IN, pad.a1 - PAD_GAP, pad.a0 + PAD_GAP, true);
      ctx.closePath();
    }

    function drawPads(ctx, g) {
      const playing = g.state === 'show';
      // Idle pads sit at ~35% brightness, slightly dimmer during playback.
      const idleAlpha = playing ? 0.24 : 0.35;
      for (let i = 0; i < PADS.length; i++) {
        const pad = PADS[i];
        let alpha = idleAlpha;
        let lit = false;
        if (g.state === 'show' && g.litPad === i) {
          alpha = 1;
          lit = true;
        }
        if (g.state === 'input' && g.pressPad === i && g.pressT > 0) {
          alpha = 0.95;
          lit = true;
        }
        if (g.state === 'clear') {
          const pulse = 0.55 + 0.45 * Math.sin(g.clearT * 0.02);
          alpha = Math.max(alpha, pulse);
          lit = pulse > 0.6;
        }
        // Subtle inner gradient: brighter toward the hub.
        const grad = ctx.createRadialGradient(CX, CY, R_IN, CX, CY, R_OUT);
        grad.addColorStop(0, pad.bright);
        grad.addColorStop(1, pad.color);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (lit) {
          ctx.shadowColor = pad.glow;
          ctx.shadowBlur = 22;
        }
        ctx.fillStyle = grad;
        padPath(ctx, pad);
        ctx.fill();
        // Round the sector corners with a soft rounded join.
        ctx.lineJoin = 'round';
        ctx.lineWidth = 6;
        ctx.strokeStyle = grad;
        ctx.stroke();
        ctx.restore();
        if (lit) {
          // Glow ring outside the pad.
          ctx.save();
          ctx.strokeStyle = pad.bright;
          ctx.shadowColor = pad.glow;
          ctx.shadowBlur = 16;
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(CX, CY, R_OUT + 8, pad.a0 + PAD_GAP, pad.a1 - PAD_GAP, false);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    function drawHub(ctx, g) {
      const r = R_IN - 8;
      ctx.save();
      // Dark disc with a ring.
      ctx.fillStyle = '#0a0f1e';
      ctx.beginPath();
      ctx.arc(CX, CY, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 165, 210, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Dot progress indicator of steps entered this round.
      const total = g.seq.length;
      if (total > 0 && g.state !== 'menu' && g.state !== 'gameover') {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (total <= 14) {
          const n = Math.min(g.entered, 14);
          if (n > 0) {
            const gap = 8;
            const x0 = CX - ((n - 1) * gap) / 2;
            ctx.fillStyle = '#8fd0ff';
            for (let i = 0; i < n; i++) {
              ctx.beginPath();
              ctx.arc(x0 + i * gap, CY - 4, 3, 0, TAU);
              ctx.fill();
            }
          }
          ctx.fillStyle = '#5f7396';
          ctx.font = '10px ' + MONO;
          ctx.fillText(g.entered + '/' + total, CX, CY + 12);
        } else {
          ctx.fillStyle = '#8fd0ff';
          ctx.font = 'bold 13px ' + MONO;
          ctx.fillText(g.entered + '/' + total, CX, CY + 2);
        }
      }
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.save();
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(140, 165, 210, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px ' + MONO;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8fd0ff';
      ctx.fillText(tk('level') + ' ' + g.round, 12, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('best') + ' ' + g.best, W - 12, cy);
      ctx.restore();
    }

    function drawMenu(ctx, g) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8fd0ff';
      ctx.font = 'bold 34px ' + MONO;
      ctx.fillText(tk('title').toUpperCase(), CX, CY - 150);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px ' + MONO;
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), CX, CY - 100);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px ' + MONO;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), CX, CY + 150);
      }
      ctx.restore();
    }

    function drawGameOver(ctx, g) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 10, 20, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 28px ' + MONO;
      ctx.fillText(tk('gameOver'), CX, CY - 110);
      ctx.font = '13px ' + MONO;
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('level') + ' ' + g.round, CX, CY - 60);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('best') + ' ' + g.best, CX, CY - 32);
      if (blinkOn(g)) {
        ctx.fillStyle = '#8fd0ff';
        ctx.font = 'bold 13px ' + MONO;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), CX, CY + 60);
      }
      ctx.restore();
    }

    function drawClear(ctx, g) {
      const a = Math.max(0, Math.min(1, 0.55 + 0.45 * Math.sin(g.clearT * 0.02)));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 22px ' + MONO;
      ctx.fillText(tk('youWin'), CX, CY - R_OUT - 34);
      ctx.restore();
    }

    function draw(ctx, g) {
      // Dark slate background.
      ctx.fillStyle = '#0d1424';
      ctx.fillRect(0, 0, W, H);
      // Faint decorative ring around the pad cluster.
      ctx.strokeStyle = 'rgba(140, 165, 210, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(CX, CY, R_OUT + 26, 0, TAU);
      ctx.stroke();
      drawPads(ctx, g);
      drawHub(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'clear') drawClear(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    function SimonIcon(props) {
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
        h(
          'defs',
          null,
          h(
            'filter',
            { id: 'simon-icon-glow', x: '-40%', y: '-40%', width: '180%', height: '180%' },
            h('feDropShadow', { dx: 0, dy: 0, stdDeviation: 2.5, floodColor: '#ff5560' }),
          ),
        ),
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(140, 165, 210, 0.4)',
          strokeWidth: 2,
        }),
        // Top-left red pad, glowing.
        h('path', {
          d: 'M 8 32 A 24 24 0 0 1 32 8 L 32 23 A 9 9 0 0 0 23 32 Z',
          fill: '#ff5560',
          filter: 'url(#simon-icon-glow)',
        }),
        // Top-right green pad.
        h('path', {
          d: 'M 32 8 A 24 24 0 0 1 56 32 L 41 32 A 9 9 0 0 0 32 23 Z',
          fill: '#2fbf58',
        }),
        // Bottom-right amber pad.
        h('path', {
          d: 'M 56 32 A 24 24 0 0 1 32 56 L 32 41 A 9 9 0 0 0 41 32 Z',
          fill: '#e0a020',
        }),
        // Bottom-left blue pad.
        h('path', {
          d: 'M 32 56 A 24 24 0 0 1 8 32 L 23 32 A 9 9 0 0 0 32 41 Z',
          fill: '#3d8fe0',
        }),
      );
    }

    function SimonGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: wording variants + the
      // multi-touch press queue.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();

        // Letterbox the logical 640x700 canvas into the available box.
        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;
        function applySize() {
          canvas.width = Math.max(1, Math.round(vw * dpr));
          canvas.height = Math.max(1, Math.round(vh * dpr));
          canvas.style.width = vw + 'px';
          canvas.style.height = vh + 'px';
        }
        function resize() {
          const r = wrap.getBoundingClientRect();
          const aw = Math.max(0, r.width - 16); // wrapper has 8px padding
          const ah = Math.max(0, r.height - 16);
          if (aw <= 0 || ah <= 0) return;
          vw = Math.floor(aw);
          vh = Math.floor(ah);
          scale = Math.min(vw / W, vh / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          applySize();
        }

        // Keyboard: 1-4 and arrows map to the four pads, Enter/Space
        // starts or restarts. Game keys preventDefault so the page does
        // not scroll while playing.
        const KEY_PADS = {
          Digit1: 0,
          Numpad1: 0,
          Digit2: 1,
          Numpad2: 1,
          Digit3: 2,
          Numpad3: 2,
          Digit4: 3,
          Numpad4: 3,
          ArrowUp: 0,
          ArrowRight: 1,
          ArrowDown: 2,
          ArrowLeft: 3,
        };
        const GAME_KEYS = new Set([...Object.keys(KEY_PADS), 'Enter', 'Space']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'Enter' || e.code === 'Space') g.wantStart = true;
          else g.wantPads.push(KEY_PADS[e.code]);
        };

        // Pointer: tap/click a pad to press it; tap anywhere on the
        // canvas to start or restart from a menu state.
        const onPointerDown = (e) => {
          e.preventDefault();
          const r = canvas.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const lx = ((e.clientX - r.left) / r.width) * W;
          const ly = ((e.clientY - r.top) / r.height) * H;
          if (g.state === 'menu' || g.state === 'gameover') {
            g.wantStart = true;
            return;
          }
          const p = padAt(lx, ly);
          if (p >= 0) g.wantPads.push(p);
        };

        // Fixed 60Hz simulation with an accumulator; rendering happens
        // once per animation frame under the letterbox transform.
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
          // Fallback before the first layout pass reports a size.
          vw = 640;
          vh = 700;
          scale = 1;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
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
            height: '100%',
            minHeight: 0,
            gap: 8,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              padding: '0 4px',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--dsw-alias-label-secondary)',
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
                textAlign: 'right',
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
              background: '#0d1424',
              borderRadius: 4,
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
          'simon: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 67,
              locale: NS,
              label: () => t('panel.label'),
            },
            SimonIcon,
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
            SimonGame,
          ),
        );
      },
    };
  },
});