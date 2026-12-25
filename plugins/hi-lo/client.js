// Hi-Lo — a client panel plugin: a canvas card-guessing streak game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 80) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/hi-lo',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'hi-lo.panel';
    const PANEL_ID = 'hi-lo';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Hi-Lo',
        title: 'Hi-Lo',
        controls: 'Guess: \u2191/H higher \u00b7 \u2193/L lower \u00b7 Start: Enter \u00b7 Restart: R',
        controlsTouch: 'Tap HIGHER or LOWER to guess · Tap to start · Tap to restart',
        higher: 'HIGHER',
        lower: 'LOWER',
        streak: 'STREAK',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '\u9ad8\u4f4e\u724c',
        title: '\u9ad8\u4f4e\u724c',
        controls: '\u731c\u6d4b\uff1a\u2191/H \u66f4\u9ad8 \u00b7 \u2193/L \u66f4\u4f4e \u00b7 \u5f00\u59cb\uff1a\u56de\u8f66 \u00b7 \u91cd\u5f00\uff1aR',
        controlsTouch: '点按 更高/更低 猜测 · 点击开始 · 点击重开',
        higher: '\u66f4\u9ad8',
        lower: '\u66f4\u4f4e',
        streak: '\u8fde\u80dc',
        gameOver: '\u6e38\u620f\u7ed3\u675f',
        pressStart: '\u6309\u56de\u8f66\u952e\u5f00\u59cb',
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
    // Touch support: HIGHER/LOWER buttons already took pointer taps
    // (guess is flipT-guarded, so same-tick extra taps are
    // rejected) and menu/gameover taps start/restart natively.
    // The wave adds wording variants (tap-based hint).
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation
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

    // --- Geometry (fixed logical canvas, letterboxed into the panel) ---
    const W = 640;
    const H = 700;
    const CARD_W = 170;
    const CARD_H = 240;
    const CARD_CX = W / 2;
    const CARD_CY = 320;
    const FLIP_FRAMES = 18; // ~300ms at 60Hz
    const PUSH_FRAMES = 24;
    const SHUFFLE_FRAMES = 24;
    const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

    // Rank letters are locale-neutral; suits are drawn as canvas paths.
    const RANK_TEXT = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const SUIT_RED = [false, true, true, false]; // spade, heart, diamond, club

    // --- Deck ---
    function buildDeck() {
      const deck = [];
      for (let s = 0; s < 4; s++) {
        for (let r = 0; r < 13; r++) deck.push({ rank: r, suit: s });
      }
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = deck[i];
        deck[i] = deck[j];
        deck[j] = tmp;
      }
      return deck;
    }

    function drawFromDeck(g) {
      if (g.deck.length < 8) {
        // Deck running low: reshuffle a fresh one with a subtle flash.
        g.deck = buildDeck();
        g.reshuffleFlash = SHUFFLE_FRAMES;
      }
      return g.deck.pop();
    }

    function createGame() {
      const g = {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        deck: [],
        current: null,
        prev: null,
        streak: 0,
        best: 0, // session-only best streak
        flipT: 0,
        pushFlash: 0,
        reshuffleFlash: 0,
        hover: null,
      };
      g.deck = buildDeck();
      g.current = drawFromDeck(g);
      g.reshuffleFlash = 0;
      return g;
    }

    function startGame(g) {
      g.state = 'playing';
      g.deck = buildDeck();
      g.current = drawFromDeck(g);
      g.prev = null;
      g.streak = 0;
      g.flipT = 0;
      g.pushFlash = 0;
    }

    // dir: 'higher' | 'lower'. Ties are pushes: the guess is not counted
    // and the streak continues.
    function guess(g, dir) {
      if (g.state !== 'playing' || g.flipT > 0 || !g.current) return;
      const cur = g.current;
      const next = drawFromDeck(g);
      g.prev = cur;
      g.current = next;
      g.flipT = FLIP_FRAMES;
      if (next.rank === cur.rank) {
        g.pushFlash = PUSH_FRAMES;
        return;
      }
      const ok = next.rank > cur.rank ? dir === 'higher' : dir === 'lower';
      if (ok) {
        g.streak++;
        if (g.streak > g.best) g.best = g.streak;
      } else {
        g.state = 'gameover';
        g.flipT = 0;
      }
    }

    function update(g) {
      g.frame++;
      if (g.flipT > 0) g.flipT--;
      if (g.pushFlash > 0) g.pushFlash--;
      if (g.reshuffleFlash > 0) g.reshuffleFlash--;
    }

    // --- Canvas drawing helpers ---
    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function star(ctx, cx, cy, r) {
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

    // Suit glyphs as canvas paths (no external assets).
    function drawSuit(ctx, suit, cx, cy, s, color) {
      ctx.fillStyle = color;
      if (suit === 0) {
        // spade
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.45);
        ctx.bezierCurveTo(cx + s * 0.5, cy - s * 0.05, cx + s * 0.42, cy + s * 0.28, cx, cy + s * 0.14);
        ctx.bezierCurveTo(cx - s * 0.42, cy + s * 0.28, cx - s * 0.5, cy - s * 0.05, cx, cy - s * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + s * 0.14, cy + s * 0.45);
        ctx.lineTo(cx - s * 0.14, cy + s * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (suit === 1) {
        // heart
        ctx.beginPath();
        ctx.moveTo(cx, cy + s * 0.42);
        ctx.bezierCurveTo(cx - s * 0.6, cy + s * 0.05, cx - s * 0.38, cy - s * 0.45, cx, cy - s * 0.14);
        ctx.bezierCurveTo(cx + s * 0.38, cy - s * 0.45, cx + s * 0.6, cy + s * 0.05, cx, cy + s * 0.42);
        ctx.closePath();
        ctx.fill();
      } else if (suit === 2) {
        // diamond
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.45);
        ctx.lineTo(cx + s * 0.32, cy);
        ctx.lineTo(cx, cy + s * 0.45);
        ctx.lineTo(cx - s * 0.32, cy);
        ctx.closePath();
        ctx.fill();
      } else {
        // club
        const r = s * 0.19;
        ctx.beginPath();
        ctx.arc(cx, cy - s * 0.2, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - s * 0.22, cy + s * 0.08, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + s * 0.22, cy + s * 0.08, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.13, cy + s * 0.45);
        ctx.lineTo(cx + s * 0.13, cy + s * 0.45);
        ctx.lineTo(cx, cy + s * 0.02);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawCard(ctx, card, cx, cy, scaleX) {
      if (!card) return;
      const sx = Math.max(0.04, scaleX);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, 1);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#e8eaf0';
      rr(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 14);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(20, 26, 40, 0.35)';
      ctx.lineWidth = 2;
      rr(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 14);
      ctx.stroke();
      const color = SUIT_RED[card.suit] ? '#c0392b' : '#1a2233';
      // rank corner (locale-neutral letters)
      ctx.fillStyle = color;
      ctx.font = 'bold 26px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(RANK_TEXT[card.rank], -CARD_W / 2 + 14, -CARD_H / 2 + 34);
      drawSuit(ctx, card.suit, -CARD_W / 2 + 23, -CARD_H / 2 + 52, 15, color);
      // center pip
      drawSuit(ctx, card.suit, 0, 8, 92, color);
      // bottom-right pip, rotated
      ctx.save();
      ctx.translate(CARD_W / 2 - 23, CARD_H / 2 - 30);
      ctx.rotate(Math.PI);
      drawSuit(ctx, card.suit, 0, 0, 15, color);
      ctx.restore();
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '600 14px ' + FONT;
      ctx.fillText(tk('streak').toUpperCase(), W / 2, 40);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 42px ' + FONT;
      ctx.fillText(String(g.streak), W / 2, 78);
      // session best below, marked with a star (locale-neutral icon)
      ctx.fillStyle = '#7ec8ff';
      ctx.font = '600 16px ' + FONT;
      const bestText = String(g.best);
      const bw = ctx.measureText(bestText).width;
      star(ctx, W / 2 - bw / 2 - 14, 112, 7);
      ctx.fillText(bestText, W / 2 + 9, 112);
    }

    const BTN_H = { x: 70, y: 572, w: 230, h: 84 };
    const BTN_L = { x: 340, y: 572, w: 230, h: 84 };

    function drawButton(ctx, g, key, b, up) {
      const active = g.state === 'playing';
      const hov = active && g.hover === key;
      ctx.save();
      ctx.globalAlpha = active ? 1 : 0.45;
      ctx.fillStyle = hov ? 'rgba(126, 200, 255, 0.2)' : 'rgba(255, 255, 255, 0.07)';
      rr(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.strokeStyle = hov ? 'rgba(126, 200, 255, 0.8)' : 'rgba(159, 179, 209, 0.45)';
      ctx.lineWidth = hov ? 2 : 1.5;
      rr(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.stroke();
      const cx = b.x + b.w / 2;
      ctx.fillStyle = hov ? '#cfe6ff' : '#9fb3d1';
      ctx.beginPath();
      if (up) {
        ctx.moveTo(cx, b.y + 16);
        ctx.lineTo(cx - 13, b.y + 32);
        ctx.lineTo(cx + 13, b.y + 32);
      } else {
        ctx.moveTo(cx, b.y + 32);
        ctx.lineTo(cx - 13, b.y + 16);
        ctx.lineTo(cx + 13, b.y + 16);
      }
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 17px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tk(key), cx, b.y + 58);
      ctx.restore();
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 44px ' + FONT;
      ctx.fillText(tk('title'), W / 2, 250);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '14px ' + FONT;
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 312);
      if (blinkOn(g)) {
        ctx.fillStyle = '#7ec8ff';
        ctx.font = 'bold 16px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 384);
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 34px ' + FONT;
      ctx.fillText(tk('gameOver'), W / 2, 244);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '600 18px ' + FONT;
      ctx.fillText(tk('streak').toUpperCase() + ' ' + g.streak, W / 2, 302);
      ctx.fillStyle = '#7ec8ff';
      ctx.font = '600 16px ' + FONT;
      const bestText = String(g.best);
      const bw = ctx.measureText(bestText).width;
      star(ctx, W / 2 - bw / 2 - 14, 338, 7);
      ctx.fillText(bestText, W / 2 + 9, 338);
      if (blinkOn(g)) {
        ctx.fillStyle = '#7ec8ff';
        ctx.font = 'bold 16px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 404);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(90, 130, 190, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);

      drawHUD(ctx, g);

      // Card with flip animation (~300ms horizontal squeeze).
      let scaleX = 1;
      let card = g.current;
      if (g.flipT > 0 && g.prev) {
        const p = 1 - g.flipT / FLIP_FRAMES;
        scaleX = Math.abs(Math.cos(p * Math.PI));
        card = p < 0.5 ? g.prev : g.current;
      }
      drawCard(ctx, card, CARD_CX, CARD_CY, scaleX);

      // Subtle push flash (tie): warm glow around the card.
      if (g.pushFlash > 0) {
        ctx.fillStyle = 'rgba(255, 210, 62, ' + (0.22 * g.pushFlash / PUSH_FRAMES).toFixed(3) + ')';
        rr(ctx, CARD_CX - CARD_W / 2 - 12, CARD_CY - CARD_H / 2 - 12, CARD_W + 24, CARD_H + 24, 18);
        ctx.fill();
      }
      // Subtle reshuffle flash: cool wash over the whole canvas.
      if (g.reshuffleFlash > 0) {
        ctx.fillStyle = 'rgba(126, 200, 255, ' + (0.16 * g.reshuffleFlash / SHUFFLE_FRAMES).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }

      drawButton(ctx, g, 'higher', BTN_H, true);
      drawButton(ctx, g, 'lower', BTN_L, false);

      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // --- Icon (inline SVG, original artwork) ---
    function HiLoIcon(props) {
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
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(255, 196, 92, 0.4)', 'stroke-width': 2 }),
        h('rect', { x: 9, y: 16, width: 19, height: 28, rx: 3, fill: '#c8871f', stroke: 'rgba(0, 0, 0, 0.35)', 'stroke-width': 1 }),
        h('rect', { x: 12, y: 20, width: 13, height: 20, rx: 2, fill: 'rgba(255, 255, 255, 0.16)' }),
        h('rect', { x: 36, y: 16, width: 19, height: 28, rx: 3, fill: '#1f8a80', stroke: 'rgba(0, 0, 0, 0.35)', 'stroke-width': 1 }),
        h('rect', { x: 39, y: 20, width: 13, height: 20, rx: 2, fill: 'rgba(255, 255, 255, 0.16)' }),
        h('path', { d: 'M32 21 L28 28 L36 28 Z', fill: '#e8eaf0' }),
        h('path', { d: 'M32 43 L28 36 L36 36 Z', fill: '#e8eaf0' }),
      );
    }

    // --- Main panel component ---
    function HiLoGame(props) {
      const t = typeof (props && props.t) === 'function' ? props.t : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording.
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
          const aw = Math.max(0, vw - 16);
          const ah = Math.max(0, vh - 16);
          if (aw <= 0 || ah <= 0) return;
          scale = Math.min(aw / W, ah / H);
          const cw = Math.max(1, Math.floor(W * scale));
          const ch = Math.max(1, Math.floor(H * scale));
          canvas.style.width = cw + 'px';
          canvas.style.height = ch + 'px';
          canvas.width = Math.max(1, Math.floor(cw * dpr));
          canvas.height = Math.max(1, Math.floor(ch * dpr));
        }

        function resize() {
          const r = wrap.getBoundingClientRect();
          vw = r.width;
          vh = r.height;
          if (vw === 0 || vh === 0) {
            vw = W;
            vh = H;
          }
          dpr = Math.min(2, window.devicePixelRatio || 1);
          applySize();
        }

        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          const s = scale > 0 ? scale : 1;
          return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
        }

        function inBtn(b, p) {
          return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
        }

        function hitButton(p) {
          if (inBtn(BTN_H, p)) return 'higher';
          if (inBtn(BTN_L, p)) return 'lower';
          return null;
        }

        const onPointerMove = (e) => {
          g.hover = hitButton(toLogical(e));
        };
        const onPointerLeave = () => {
          g.hover = null;
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state === 'playing') {
            const id = hitButton(toLogical(e));
            g.hover = id;
            if (id === 'higher') guess(g, 'higher');
            else if (id === 'lower') guess(g, 'lower');
          } else {
            startGame(g);
          }
        };

        const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'KeyH', 'KeyL', 'Enter', 'Space', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'ArrowUp' || e.code === 'KeyH') guess(g, 'higher');
          else if (e.code === 'ArrowDown' || e.code === 'KeyL') guess(g, 'lower');
          else if (e.code === 'KeyR') startGame(g);
          else if (g.state !== 'playing') startGame(g); // Enter / Space
        };

        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

        // Fixed 60Hz accumulator.
        const STEP = 1000 / 60;
        let last = performance.now();
        let acc = 0;
        let raf = 0;
        function frame(now) {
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
        }
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h(
        'div',
        {
          ref: wrapRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '100%',
            minHeight: 0,
            minWidth: 0,
          },
        },
        h(
          'div',
          {
            style: {
              flex: '0 0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 12px',
              background: 'var(--dsw-alias-bg-layer-1)',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              color: 'var(--dsw-alias-text-main)',
            },
          },
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15 } },
            t('title'),
          ),
          h(
            'span',
            {
              style: {
                color: 'var(--dsw-alias-label-secondary)',
                fontSize: 12,
                textAlign: 'right',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '60%',
              },
            },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        h(
          'div',
          {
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
            'aria-label': t('title'),
            style: {
              borderRadius: 4,
              background: '#000',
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
          'hi-lo: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 80,
              locale: NS,
              label: () => t('panel.label'),
            },
            HiLoIcon,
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
            HiLoGame,
          ),
        );
      },
    };
  },
});