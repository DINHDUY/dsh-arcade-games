// War — a client panel plugin: the classic card game rendered as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 87) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/war',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'war.panel';
    const PANEL_ID = 'war';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'War',
        title: 'War',
        controls: 'Auto-battle · Restart: R',
        controlsTouch: 'Auto-battle · Tap to start / restart',
        war: 'WAR!',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '战争牌',
        title: '战争牌',
        controls: '自动对战 · 重新开始：R',
        controlsTouch: '自动对战 · 点击开始 / 重新开始',
        war: '战争！',
        youWin: '你赢了！',
        gameOver: '游戏结束',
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
    // Touch support: tap-to-start/restart was already native
    // (onPointerDown starts the game whenever state !== playing)
    // and the auto-battle needs no input; the wave adds wording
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
    // Board geometry and pacing. Logical canvas 720x640, letterboxed.
    // Round cadence: 300ms flip animation + 600ms pause ≈ 900ms/round.
    // ------------------------------------------------------------------
    const W = 720;
    const H = 640;
    const CW = 72; // card width
    const CH = 100; // card height
    const FLIP_TICKS = 18; // 300ms at 60Hz
    const WAIT_TICKS = 36; // 600ms between rounds
    const RANKS = ['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

    // ------------------------------------------------------------------
    // Deck helpers.
    // ------------------------------------------------------------------
    function shuffledDeck() {
      const deck = [];
      for (let suit = 0; suit < 4; suit++) {
        for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
      }
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = deck[i];
        deck[i] = deck[j];
        deck[j] = t;
      }
      return deck;
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    //
    // g.you / g.cpu: piles (top card = index 0).
    // g.table: { you: [{card, faceUp}], cpu: [...] } war cards on felt.
    // g.youCard / g.cpuCard: current comparison cards (may be replaced
    // by war face-ups).
    // Phases: 'wait' (pause, then flip) and 'flip' (animation, then
    // resolve). g.state: 'menu' | 'playing' | 'ended'.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu',
        frame: 0,
        won: false,
        you: [],
        cpu: [],
        table: { you: [], cpu: [] },
        youCard: null,
        cpuCard: null,
        phase: 'wait',
        timer: 0,
        warFlash: 0,
      };
    }

    function startGame(g) {
      const deck = shuffledDeck();
      g.you = deck.slice(0, 26);
      g.cpu = deck.slice(26);
      g.table = { you: [], cpu: [] };
      g.youCard = null;
      g.cpuCard = null;
      g.state = 'playing';
      g.won = false;
      g.phase = 'wait';
      g.timer = 24;
      g.warFlash = 0;
    }

    function endGame(g, youWon) {
      g.state = 'ended';
      g.won = youWon;
      g.youCard = null;
      g.cpuCard = null;
      g.table = { you: [], cpu: [] };
    }

    // Win/lose check after a pot changes hands.
    function checkEnd(g) {
      if (g.you.length === 0) {
        endGame(g, false);
        return true;
      }
      if (g.cpu.length === 0) {
        endGame(g, true);
        return true;
      }
      return false;
    }

    function winRound(g, side) {
      // Winner takes every card on the felt and puts it at the bottom
      // of their pile.
      const pot = [g.youCard, g.cpuCard];
      for (const t of g.table.you) pot.push(t.card);
      for (const t of g.table.cpu) pot.push(t.card);
      g[side].push.apply(g[side], pot);
      g.youCard = null;
      g.cpuCard = null;
      g.table = { you: [], cpu: [] };
      g.phase = 'wait';
      g.timer = WAIT_TICKS;
      checkEnd(g);
    }

    // Place up to 3 face-down cards plus 1 face-up card for `side`.
    // Returns true when the side ran out of cards entirely (they lose).
    function placeWarCards(g, side) {
      const pile = g[side];
      const table = g.table[side];
      const down = Math.min(3, pile.length);
      for (let i = 0; i < down; i++) {
        table.push({ card: pile.shift(), faceUp: false });
      }
      if (pile.length === 0) return true; // out of cards mid-war
      table.push({ card: pile.shift(), faceUp: true });
      return false;
    }

    function startWar(g) {
      g.warFlash = 72;
      const youOut = placeWarCards(g, 'you');
      const cpuOut = placeWarCards(g, 'cpu');
      if (youOut) {
        endGame(g, false);
        return;
      }
      if (cpuOut) {
        endGame(g, true);
        return;
      }
      // The newest face-up cards are the new comparison pair.
      g.youCard = g.table.you[g.table.you.length - 1].card;
      g.cpuCard = g.table.cpu[g.table.cpu.length - 1].card;
      g.phase = 'flip';
      g.timer = FLIP_TICKS;
    }

    function resolveFlip(g) {
      const yr = g.youCard.rank;
      const cr = g.cpuCard.rank;
      if (yr > cr) winRound(g, 'you');
      else if (cr > yr) winRound(g, 'cpu');
      else startWar(g); // tie: war!
    }

    function startFlip(g) {
      if (g.you.length === 0) {
        endGame(g, false);
        return;
      }
      if (g.cpu.length === 0) {
        endGame(g, true);
        return;
      }
      g.table = { you: [], cpu: [] };
      g.youCard = g.you.shift();
      g.cpuCard = g.cpu.shift();
      g.phase = 'flip';
      g.timer = FLIP_TICKS;
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.warFlash > 0) g.warFlash--;
      if (g.state !== 'playing') return;
      g.timer--;
      if (g.timer > 0) return;
      if (g.phase === 'wait') startFlip(g);
      else if (g.phase === 'flip') resolveFlip(g);
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function roundRect(ctx, x, y, w, hgt, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + hgt - r);
      ctx.quadraticCurveTo(x + w, y + hgt, x + w - r, y + hgt);
      ctx.lineTo(x + r, y + hgt);
      ctx.quadraticCurveTo(x, y + hgt, x, y + hgt - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    const SUIT_RED = [true, true, false, false]; // hearts, diamonds red
    const SUIT_COLOR = ['#c0392b', '#c0392b', '#1a2233', '#1a2233'];

    function drawSuit(ctx, suit, cx, cy, s, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      if (suit === 0) {
        // Heart.
        ctx.moveTo(cx, cy + s * 0.85);
        ctx.bezierCurveTo(cx - s, cy + s * 0.2, cx - s * 0.9, cy - s * 0.7, cx, cy - s * 0.2);
        ctx.bezierCurveTo(cx + s * 0.9, cy - s * 0.7, cx + s, cy + s * 0.2, cx, cy + s * 0.85);
        ctx.closePath();
      } else if (suit === 1) {
        // Diamond.
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.65, cy);
        ctx.lineTo(cx, cy + s);
        ctx.lineTo(cx - s * 0.65, cy);
        ctx.closePath();
      } else if (suit === 2) {
        // Spade + stem.
        ctx.moveTo(cx, cy - s);
        ctx.bezierCurveTo(cx + s * 0.95, cy - s * 0.05, cx + s * 0.7, cy + s * 0.55, cx, cy + s * 0.3);
        ctx.bezierCurveTo(cx - s * 0.7, cy + s * 0.55, cx - s * 0.95, cy - s * 0.05, cx, cy - s);
        ctx.closePath();
        ctx.moveTo(cx, cy + s * 0.15);
        ctx.lineTo(cx - s * 0.28, cy + s * 0.9);
        ctx.lineTo(cx + s * 0.28, cy + s * 0.9);
        ctx.closePath();
      }
      ctx.fill();
      if (suit === 3) {
        // Club: three lobes + stem.
        ctx.beginPath();
        ctx.arc(cx, cy - s * 0.45, s * 0.4, 0, Math.PI * 2);
        ctx.arc(cx - s * 0.45, cy + s * 0.12, s * 0.4, 0, Math.PI * 2);
        ctx.arc(cx + s * 0.45, cy + s * 0.12, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - s * 0.13, cy + s * 0.1, s * 0.26, s * 0.8);
      }
    }

    function drawCardFace(ctx, x, y, w, hgt, card) {
      roundRect(ctx, x, y, w, hgt, 6);
      ctx.fillStyle = '#f2f3f7';
      ctx.fill();
      ctx.strokeStyle = 'rgba(10, 15, 30, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const color = SUIT_COLOR[card.suit];
      const label = RANKS[card.rank];
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = 'bold ' + Math.round(w * 0.24) + 'px "Courier New", Courier, monospace';
      ctx.fillText(label, x + w * 0.09, y + w * 0.07);
      drawSuit(ctx, card.suit, x + w * 0.19, y + w * 0.44, w * 0.09, color);
      // Center suit.
      drawSuit(ctx, card.suit, x + w / 2, y + hgt * 0.56, w * 0.26, color);
    }

    function drawCardBack(ctx, x, y, w, hgt) {
      roundRect(ctx, x, y, w, hgt, 6);
      ctx.fillStyle = '#1c2742';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 163, 61, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Inner frame + amber monogram diamond.
      roundRect(ctx, x + w * 0.12, y + hgt * 0.1, w * 0.76, hgt * 0.8, 4);
      ctx.strokeStyle = 'rgba(232, 163, 61, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      const cx = x + w / 2;
      const cy = y + hgt / 2;
      const s = Math.min(w, hgt) * 0.18;
      ctx.fillStyle = '#e8a33d';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.65, cy);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.65, cy);
      ctx.closePath();
      ctx.fill();
    }

    // Draw a card mid-flip: squeezed horizontally around its vertical
    // axis; the face is revealed once the rotation passes 90 degrees.
    function drawFlipCard(ctx, cx, cy, card, progress) {
      const sx = Math.max(0.06, Math.abs(Math.cos(Math.PI * progress)));
      const showFace = progress >= 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, 1);
      if (showFace) drawCardFace(ctx, -CW / 2, -CH / 2, CW, CH, card);
      else drawCardBack(ctx, -CW / 2, -CH / 2, CW, CH);
      ctx.restore();
    }

    function drawFelt(ctx) {
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      // Vignette.
      const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.85);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // Pile stacks: neat stacks of card backs with a count.
    function drawPile(ctx, g, x, y, count) {
      const layers = Math.min(count, 7);
      for (let i = layers - 1; i >= 0; i--) {
        drawCardBack(ctx, x + i * 2, y - i * 2, CW * 0.72, CH * 0.72);
      }
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(String(count), x + CW * 0.72 + 14, y + CH * 0.36);
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      // Top-left: your monogram + pile count (numbers are locale-neutral).
      ctx.font = 'bold 22px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8a33d';
      ctx.fillText('Y', 16, 28);
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(g.you.length), 40, 28);
      // Top-right: CPU monogram + pile count.
      ctx.textAlign = 'right';
      ctx.fillStyle = '#2bb3a3';
      ctx.fillText('C', W - 16, 28);
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(String(g.cpu.length), W - 40, 28);
    }

    function drawTable(ctx, g) {
      const cy = H / 2 + 6;
      const youX = W / 2 - CW - 56 + CW / 2;
      const cpuX = W / 2 + 56 + CW / 2;
      // War face-down stacks leaning toward the middle.
      let i = 0;
      for (const t of g.table.you) {
        if (!t.faceUp) drawCardBack(ctx, youX + CW / 2 + 8 + i * 9, cy - CH / 2 + 14 + i * 7, CW * 0.6, CH * 0.6);
        i++;
      }
      i = 0;
      for (const t of g.table.cpu) {
        if (!t.faceUp) drawCardBack(ctx, cpuX - CW * 1.5 - 8 - i * 9, cy - CH / 2 + 14 + i * 7, CW * 0.6, CH * 0.6);
        i++;
      }
      // Comparison cards with flip animation.
      if (g.youCard) {
        const p = g.phase === 'flip' ? 1 - g.timer / FLIP_TICKS : 1;
        drawFlipCard(ctx, youX, cy, g.youCard, p);
      }
      if (g.cpuCard) {
        const p = g.phase === 'flip' ? 1 - g.timer / FLIP_TICKS : 1;
        drawFlipCard(ctx, cpuX, cy, g.cpuCard, p);
      }
      // WAR flash.
      if (g.warFlash > 0 && blinkOn(g)) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 40px "Courier New", Courier, monospace';
        ctx.fillStyle = '#ffd23e';
        ctx.fillText(tk('war'), W / 2, H / 2 - CH / 2 - 46);
      }
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        ctx.fillStyle = '#e8a33d';
        ctx.font = 'bold 34px "Courier New", Courier, monospace';
        ctx.fillText(tk('title').toUpperCase(), W / 2, H / 2 - 90);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 40);
      } else if (g.state === 'ended') {
        ctx.fillStyle = g.won ? '#8bff5e' : '#ff5560';
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillText(g.won ? tk('youWin') : tk('gameOver'), W / 2, H / 2 - 70);
        ctx.fillStyle = '#e8eefc';
        ctx.font = '14px "Courier New", Courier, monospace';
        ctx.fillText(String(g.you.length) + ' — ' + String(g.cpu.length), W / 2, H / 2 - 24);
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 40);
      }
    }

    function draw(ctx, g) {
      drawFelt(ctx);
      drawPile(ctx, g, 30, H - CH * 0.72 - 40, g.you.length);
      drawPile(ctx, g, W - CW * 0.72 - 60, 56, g.cpu.length);
      drawHUD(ctx, g);
      if (g.state === 'playing') drawTable(ctx, g);
      if (g.state !== 'playing') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile, two crossed cards (amber + teal), sword.
    // ------------------------------------------------------------------
    function WarIcon(props) {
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
          stroke: 'rgba(232, 163, 61, 0.4)',
          strokeWidth: 2,
        }),
        // Crossed cards: amber behind, teal in front.
        h('rect', {
          x: 13,
          y: 15,
          width: 24,
          height: 34,
          rx: 3,
          fill: '#e8a33d',
          transform: 'rotate(-18 25 32)',
        }),
        h('rect', {
          x: 27,
          y: 15,
          width: 24,
          height: 34,
          rx: 3,
          fill: '#2bb3a3',
          transform: 'rotate(18 39 32)',
        }),
        // Small sword glyph down the middle.
        h('path', {
          d: 'M32 10 L32 40 M24 40 L40 40 M32 40 L32 49',
          stroke: '#0b1020',
          strokeWidth: 5,
          fill: 'none',
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M32 10 L32 40 M24 40 L40 40 M32 40 L32 49',
          stroke: '#f2f3f7',
          strokeWidth: 2,
          fill: 'none',
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 32, cy: 52, r: 2.5, fill: '#e8a33d' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function WarGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Tap-to-
      // start/restart was already native; only wording changes here.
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

        // Keyboard: Enter/Space start or restart from menu/end screens;
        // R restarts at any time. Game keys are preventDefault'ed.
        const GAME_KEYS = new Set(['Enter', 'Space', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g);
          } else if (g.state !== 'playing') {
            startGame(g);
          }
        };
        // Pointer: tap/click behaves like Enter/Space.
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') startGame(g);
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
          vw = 736;
          vh = 656;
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
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              padding: 8,
              touchAction: 'none',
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
          'war: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 87,
              locale: NS,
              label: () => t('panel.label'),
            },
            WarIcon,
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
            WarGame,
          ),
        );
      },
    };
  },
});