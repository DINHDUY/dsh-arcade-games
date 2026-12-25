// Video Poker — a client panel plugin: Jacks-or-Better 5-card draw on a
// felt table, presented as a native Harness Web UI panel. Everything
// (game loop, rendering, input) runs in the browser; the host side of
// this bundle is a stub. Left-nav entry (sidebar.panellist, order 86)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/video-poker',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'video-poker.panel';
    const PANEL_ID = 'video-poker';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Video Poker',
        title: 'Video Poker',
        controls: 'Hold: click cards or keys 1-5 · Deal/Draw: Enter',
        controlsTouch: 'Tap cards to hold · Tap the deal button to draw',
        chips: 'CHIPS',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
        pairJacks: 'Jacks or Better',
        twoPair: 'Two Pair',
        trips: 'Three of a Kind',
        straight: 'Straight',
        flush: 'Flush',
        fullHouse: 'Full House',
        quads: 'Four of a Kind',
        straightFlush: 'Straight Flush',
        royalFlush: 'Royal Flush',
      },

      zh: {
        'panel.label': '视频扑克',
        title: '视频扑克',
        controls: '留牌：点击卡牌或数字键 1-5 · 发牌/换牌：回车',
        controlsTouch: '点按卡牌留牌 · 点按发牌按钮换牌',
        chips: '筹码',
        youWin: '你赢了',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
        pairJacks: 'J 或以上对子',
        twoPair: '两对',
        trips: '三条',
        straight: '顺子',
        flush: '同花',
        fullHouse: '葫芦',
        quads: '四条',
        straightFlush: '同花顺',
        royalFlush: '皇家同花顺',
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
    // Touch support: card-hold taps and the deal-button tap already
    // existed, and the wave wires the menu / deal / draw presses
    // (pressEnter was dead code) so taps AND the Enter key advance
    // the game, plus wording variants. Auto-detected via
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

    // ----------------------------------------------------------------
    // Game constants
    // ----------------------------------------------------------------
    const W = 800;
    const H = 600;
    const BET = 5;
    const START_CHIPS = 1000;
    const CARD_W = 100;
    const CARD_H = 150;
    const CARD_GAP = 14;
    const CARD_STEP = CARD_W + CARD_GAP;
    const CARD_X0 = 237;
    const CARD_Y = 190;
    const BTN = { x: 424, y: 424, w: 180, h: 46 };
    const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const HANDS = [
      'pairJacks',
      'twoPair',
      'trips',
      'straight',
      'flush',
      'fullHouse',
      'quads',
      'straightFlush',
      'royalFlush',
    ];
    const MULT = {
      pairJacks: 1,
      twoPair: 2,
      trips: 3,
      straight: 4,
      flush: 6,
      fullHouse: 9,
      quads: 25,
      straightFlush: 50,
      royalFlush: 250,
    };
    const SUIT_COLORS = ['#c0392b', '#c0392b', '#1a2233', '#1a2233'];
    const DEAL_STAGGER = 10; // frames between card slide-ins
    const DEAL_DUR = 14; // frames per card slide/flip

    // ----------------------------------------------------------------
    // Game logic
    // ----------------------------------------------------------------
    function makeDeck() {
      const deck = [];
      for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) deck.push({ rank: r, suit: s });
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      return deck;
    }

    // Jacks-or-better evaluation. Returns a HANDS key or null.
    function evaluate(cards) {
      const ranks = cards.map((c) => c.rank).sort((a, b) => a - b);
      const suits = cards.map((c) => c.suit);
      const isFlush = suits.every((s) => s === suits[0]);
      const counts = {};
      for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
      const vals = Object.values(counts).sort((a, b) => b - a);
      const uniq = ranks.filter((r, i) => ranks.indexOf(r) === i);
      const isStraight =
        uniq.length === 5 &&
        (uniq[4] - uniq[0] === 4 ||
          (uniq[0] === 0 && uniq[1] === 1 && uniq[2] === 2 && uniq[3] === 3 && uniq[4] === 12));
      if (isFlush && isStraight && uniq[0] === 8 && uniq[4] === 12) return 'royalFlush';
      if (isFlush && isStraight) return 'straightFlush';
      if (vals[0] === 4) return 'quads';
      if (vals[0] === 3 && vals[1] === 2) return 'fullHouse';
      if (isFlush) return 'flush';
      if (isStraight) return 'straight';
      if (vals[0] === 3) return 'trips';
      if (vals[0] === 2 && vals[1] === 2) return 'twoPair';
      if (vals[0] === 2) {
        const pairRank = Number(Object.keys(counts).find((r) => counts[r] === 2));
        if (pairRank >= 9) return 'pairJacks';
      }
      return null;
    }

    function createGame() {
      return {
        phase: 'menu', // menu | dealing | hold | drawing | result | gameover
        frame: 0,
        chips: START_CHIPS,
        deck: [],
        hand: [],
        animStart: 0,
        result: null, // { key, amount }
        best: null, // best hand key so far
        pressed: { enter: false },
      };
    }

    function startHand(g) {
      if (g.chips < BET) {
        g.phase = 'gameover';
        return;
      }
      g.deck = makeDeck();
      g.hand = g.deck.splice(0, 5).map((c) => ({ rank: c.rank, suit: c.suit, held: false }));
      g.chips -= BET;
      g.result = null;
      g.phase = 'dealing';
      g.animStart = g.frame;
    }

    function drawPhase(g) {
      for (let i = 0; i < 5; i++) {
        if (!g.hand[i].held) {
          g.hand[i] = { ...g.deck.pop(), held: false };
        }
      }
      g.phase = 'drawing';
      g.animStart = g.frame;
    }

    function finishHand(g) {
      const key = evaluate(g.hand);
      if (key) {
        const amount = MULT[key] * BET;
        g.chips += amount;
        g.result = { key, amount };
        if (!g.best || MULT[key] > MULT[g.best]) g.best = key;
        g.animStart = g.frame;
        g.phase = 'result';
      } else {
        g.result = null;
        g.animStart = g.frame;
        g.phase = 'result';
      }
    }

    function advance(g) {
      if (g.chips < BET) {
        g.phase = 'gameover';
      } else {
        startHand(g);
      }
    }

    function dealOrDraw(g) {
      if (g.phase === 'hold') drawPhase(g);
    }

    function pressEnter(g) {
      if (g.phase === 'menu') startHand(g);
      else if (g.phase === 'hold') dealOrDraw(g);
      else if (g.phase === 'result') advance(g);
      else if (g.phase === 'gameover') {
        g.chips = START_CHIPS;
        g.best = null;
        startHand(g);
      }
    }

    function toggleHold(g, i) {
      if (g.phase !== 'hold' || !g.hand[i]) return;
      g.hand[i].held = !g.hand[i].held;
    }

    function restartSession(g) {
      g.chips = START_CHIPS;
      g.best = null;
      g.result = null;
      g.phase = 'menu';
    }

    function animDone(g) {
      return g.frame >= g.animStart + 4 * DEAL_STAGGER + DEAL_DUR + 2;
    }

    function update(g) {
      g.frame++;
      switch (g.phase) {
        case 'dealing':
          if (animDone(g)) g.phase = 'hold';
          break;
        case 'drawing':
          if (animDone(g)) finishHand(g);
          break;
        case 'result': {
          const dur = g.result ? 110 : 30;
          const skip = g.pressed.enter;
          if (g.frame >= g.animStart + dur || skip) advance(g);
          break;
        }
        default:
          // menu / hold / gameover: a press (Enter key or a tap)
          // advances the game. Previously pressed.enter was only
          // consumed by the result case, so pressEnter() was dead
          // code and neither keyboard nor touch could start a hand
          // or deal/draw. Gated on the flag so the result case
          // keeps its own timer/skip handling untouched.
          if (g.pressed.enter) pressEnter(g);
          break;
      }
      g.pressed.enter = false;
    }

    // ----------------------------------------------------------------
    // Canvas drawing helpers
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

    // suit: 0 heart, 1 diamond, 2 spade, 3 club. (x, y) is the center.
    function drawSuit(ctx, suit, x, y, s, color) {
      ctx.save();
      ctx.fillStyle = color;
      if (suit === 0) {
        ctx.beginPath();
        ctx.moveTo(x, y + 0.25 * s);
        ctx.bezierCurveTo(x, y - 0.05 * s, x - 0.5 * s, y - 0.15 * s, x - 0.5 * s, y + 0.15 * s);
        ctx.bezierCurveTo(x - 0.5 * s, y + 0.45 * s, x, y + 0.6 * s, x, y + 0.85 * s);
        ctx.bezierCurveTo(x, y + 0.6 * s, x + 0.5 * s, y + 0.45 * s, x + 0.5 * s, y + 0.15 * s);
        ctx.bezierCurveTo(x + 0.5 * s, y - 0.15 * s, x, y - 0.05 * s, x, y + 0.25 * s);
        ctx.closePath();
        ctx.fill();
      } else if (suit === 1) {
        ctx.beginPath();
        ctx.moveTo(x, y - 0.5 * s);
        ctx.lineTo(x + 0.35 * s, y);
        ctx.lineTo(x, y + 0.5 * s);
        ctx.lineTo(x - 0.35 * s, y);
        ctx.closePath();
        ctx.fill();
      } else if (suit === 2) {
        ctx.beginPath();
        ctx.moveTo(x, y - 0.5 * s);
        ctx.bezierCurveTo(x + 0.08 * s, y - 0.25 * s, x + 0.5 * s, y - 0.05 * s, x + 0.5 * s, y + 0.15 * s);
        ctx.bezierCurveTo(x + 0.5 * s, y + 0.35 * s, x + 0.3 * s, y + 0.42 * s, x + 0.12 * s, y + 0.32 * s);
        ctx.bezierCurveTo(x + 0.16 * s, y + 0.45 * s, x + 0.22 * s, y + 0.5 * s, x + 0.28 * s, y + 0.55 * s);
        ctx.lineTo(x - 0.28 * s, y + 0.55 * s);
        ctx.bezierCurveTo(x - 0.22 * s, y + 0.5 * s, x - 0.16 * s, y + 0.45 * s, x - 0.12 * s, y + 0.32 * s);
        ctx.bezierCurveTo(x - 0.3 * s, y + 0.42 * s, x - 0.5 * s, y + 0.35 * s, x - 0.5 * s, y + 0.15 * s);
        ctx.bezierCurveTo(x - 0.5 * s, y - 0.05 * s, x - 0.08 * s, y - 0.25 * s, x, y - 0.5 * s);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(x, y - 0.2 * s, 0.22 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - 0.24 * s, y + 0.12 * s, 0.22 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + 0.24 * s, y + 0.12 * s, 0.22 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, y + 0.05 * s);
        ctx.lineTo(x + 0.18 * s, y + 0.55 * s);
        ctx.lineTo(x - 0.18 * s, y + 0.55 * s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawCardBack(ctx, x, y) {
      ctx.save();
      rr(ctx, x, y, CARD_W, CARD_H, 8);
      ctx.fillStyle = '#1c2a4a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = 3;
      for (let i = -CARD_H; i < CARD_W + CARD_H; i += 10) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + CARD_H, y + CARD_H);
        ctx.stroke();
      }
      rr(ctx, x + 6, y + 6, CARD_W - 12, CARD_H - 12, 5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    function drawCardFace(ctx, x, y, card) {
      const color = SUIT_COLORS[card.suit];
      ctx.save();
      rr(ctx, x, y, CARD_W, CARD_H, 8);
      ctx.fillStyle = '#f2f3f7';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(RANKS[card.rank], x + 8, y + 6);
      drawSuit(ctx, card.suit, x + CARD_W / 2, y + CARD_H / 2 + 10, 64, color);
      ctx.restore();
    }

    function drawCard(ctx, g, i) {
      const card = g.hand[i];
      if (!card) return;
      const x = CARD_X0 + i * CARD_STEP;
      const lifting = card.held && g.phase === 'hold';
      const y = CARD_Y - (lifting ? 14 : 0);

      // slide-in progress during dealing / drawing
      let p = 1;
      if (g.phase === 'dealing' || g.phase === 'drawing') {
        p = Math.min(1, Math.max(0, (g.frame - g.animStart - i * DEAL_STAGGER) / DEAL_DUR));
      }
      ctx.save();
      if (p < 1) ctx.globalAlpha = Math.max(0.15, p);
      const oy = (1 - p) * -80;

      if (lifting) {
        ctx.shadowColor = 'rgba(240, 180, 40, 0.9)';
        ctx.shadowBlur = 18;
      }
      if (p < 1) drawCardBack(ctx, x, y + oy);
      else drawCardFace(ctx, x, y, card);
      ctx.restore();

      // amber bracket glyph for held cards (locale-neutral)
      if (lifting) {
        ctx.save();
        ctx.strokeStyle = '#f0b428';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        const by = y - 10;
        ctx.beginPath();
        ctx.moveTo(x + 10, by - 8);
        ctx.lineTo(x + 4, by - 8);
        ctx.lineTo(x + 4, by + 2);
        ctx.lineTo(x + 10, by + 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + CARD_W - 10, by - 8);
        ctx.lineTo(x + CARD_W - 4, by - 8);
        ctx.lineTo(x + CARD_W - 4, by + 2);
        ctx.lineTo(x + CARD_W - 10, by + 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawPaytable(ctx, g) {
      const px = 12;
      const py = 110;
      const pw = 204;
      const ph = HANDS.length * 44 + 16;
      ctx.save();
      rr(ctx, px, py, pw, ph, 10);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
      const winKey = g.phase === 'result' && g.result ? g.result.key : null;
      ctx.font = '14px sans-serif';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < HANDS.length; i++) {
        const key = HANDS[i];
        const ry = py + 14 + i * 44;
        if (key === winKey) {
          rr(ctx, px + 6, ry, pw - 12, 36, 6);
          ctx.fillStyle = 'rgba(240, 180, 40, 0.25)';
          ctx.fill();
          ctx.strokeStyle = '#f0b428';
          ctx.stroke();
        }
        ctx.fillStyle = key === winKey ? '#f0b428' : 'rgba(240, 242, 248, 0.85)';
        ctx.textAlign = 'left';
        ctx.fillText(tk(key), px + 14, ry + 18);
        ctx.textAlign = 'right';
        ctx.fillText('×' + MULT[key], px + pw - 14, ry + 18);
      }
      ctx.restore();
    }

    function drawButton(ctx, g) {
      ctx.save();
      rr(ctx, BTN.x, BTN.y, BTN.w, BTN.h, 10);
      ctx.fillStyle = g.phase === 'hold' ? '#1f6f43' : 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = g.phase === 'hold' ? '#f0b428' : 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // play triangle glyph (locale-neutral)
      const cx = BTN.x + BTN.w / 2;
      const cy = BTN.y + BTN.h / 2;
      ctx.fillStyle = g.phase === 'hold' ? '#f0b428' : 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 14);
      ctx.lineTo(cx + 16, cy);
      ctx.lineTo(cx - 10, cy + 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 242, 248, 0.95)';
      ctx.font = 'bold 20px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      // chip token + chips label via tk
      ctx.beginPath();
      ctx.arc(26, 34, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#f0b428';
      ctx.fill();
      ctx.strokeStyle = '#8a5a00';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(240, 242, 248, 0.95)';
      ctx.fillText(tk('chips') + '  ' + g.chips, 44, 34);
      if (g.best) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f0b428';
        ctx.fillText(tk(g.best) + '  ×' + MULT[g.best], W - 16, 34);
      }
      ctx.restore();
    }

    function blinkOn(g) {
      return Math.floor(g.frame / 30) % 2 === 0;
    }

    function drawOverlay(ctx, g, titleKey, promptKey) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 10, 7, 0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f0b428';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(tk(titleKey), W / 2, H / 2 - 60);
      ctx.fillStyle = 'rgba(240, 242, 248, 0.85)';
      ctx.font = '18px sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 + 4);
      if (blinkOn(g)) {
        ctx.fillStyle = 'rgba(240, 242, 248, 0.95)';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(touchUIFlag && promptKey === 'pressStart' ? tk('pressStartTouch') : tk(promptKey), W / 2, H / 2 + 56);
      }
      ctx.restore();
    }

    function drawResultBanner(ctx, g) {
      if (!g.result) return;
      const cx = CARD_X0 + (5 * CARD_W + 4 * CARD_GAP) / 2;
      const cy = CARD_Y + CARD_H / 2;
      ctx.save();
      rr(ctx, cx - 190, cy - 56, 380, 112, 12);
      ctx.fillStyle = 'rgba(4, 10, 7, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#f0b428';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f0b428';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(tk('youWin'), cx, cy - 26);
      ctx.fillStyle = 'rgba(240, 242, 248, 0.95)';
      ctx.font = '18px sans-serif';
      ctx.fillText(tk(g.result.key) + '  +' + g.result.amount, cx, cy + 16);
      ctx.restore();
    }

    function draw(ctx, g) {
      // felt background with vignette
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 560);
      grad.addColorStop(0, 'rgba(40, 100, 70, 0.35)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      if (g.phase === 'menu') {
        drawOverlay(ctx, g, 'title', 'pressStart');
        return;
      }
      if (g.phase === 'gameover') {
        drawOverlay(ctx, g, 'gameOver', 'pressStart');
        return;
      }

      drawHUD(ctx, g);
      drawPaytable(ctx, g);
      for (let i = 0; i < 5; i++) drawCard(ctx, g, i);
      if (g.phase === 'hold') drawButton(ctx, g);
      if (g.phase === 'result') drawResultBanner(ctx, g);
    }

    // ----------------------------------------------------------------
    // Sidebar icon (inline SVG, mirrors icon.svg artwork)
    // ----------------------------------------------------------------
    function VideoPokerIcon(props) {
      return h(
        'svg',
        { viewBox: '0 0 64 64', 'aria-hidden': true, width: props.size, height: props.size },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(240, 180, 40, 0.45)', strokeWidth: 2 }),
        h('g', { transform: 'rotate(-20 20 40)' },
          h('rect', { x: 12, y: 22, width: 16, height: 24, rx: 2, fill: '#f2f3f7', stroke: '#1a2233', strokeWidth: 1 })),
        h('g', { transform: 'rotate(-10 26 38)' },
          h('rect', { x: 19, y: 19, width: 16, height: 24, rx: 2, fill: '#f2f3f7', stroke: '#1a2233', strokeWidth: 1 })),
        h('rect', { x: 25, y: 16, width: 16, height: 24, rx: 2, fill: '#f2f3f7', stroke: '#1a2233', strokeWidth: 1 }),
        h('g', { transform: 'rotate(10 40 38)' },
          h('rect', { x: 31, y: 19, width: 16, height: 24, rx: 2, fill: '#f2f3f7', stroke: '#1a2233', strokeWidth: 1 })),
        h('g', { transform: 'rotate(20 46 40)' },
          h('rect', { x: 38, y: 22, width: 16, height: 24, rx: 2, fill: '#f2f3f7', stroke: '#1a2233', strokeWidth: 1 })),
        h('path', {
          d: 'M33 22 L34.8 26.2 L39.4 26.6 L35.9 29.6 L36.9 34 L33 31.6 L29.1 34 L30.1 29.6 L26.6 26.6 L31.2 26.2 Z',
          fill: '#f0b428',
        }),
      );
    }

    // ----------------------------------------------------------------
    // Game component
    // ----------------------------------------------------------------
    function VideoPokerGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Card-hold
      // taps and the deal-button tap already existed, but the
      // menu / deal / draw presses were dead code (pressEnter was
      // never called) — fixed in update() so taps AND the Enter
      // key advance the game.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrapper = wrapRef.current;
        if (!canvas || !wrapper) return;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let scale = 1;
        let dpr = 1;
        let vw = W + 16;
        let vh = H + 16;

        const STEP = 1000 / 60;

        function applySize() {
          const rect = wrapper.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (aw <= 0 || ah <= 0) {
            // Fallback logical size when the wrapper has no measurable box.
            aw = W + 16;
            ah = H + 16;
          }
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          vw = Math.max(1, Math.round(aw / scale));
          vh = Math.max(1, Math.round(ah / scale));
          canvas.width = Math.max(1, Math.round(vw * scale * dpr));
          canvas.height = Math.max(1, Math.round(vh * scale * dpr));
          canvas.style.width = vw + 'px';
          canvas.style.height = vh + 'px';
        }

        const ro = new ResizeObserver(applySize);
        ro.observe(wrapper);
        applySize();

        const prevent = new Set(['Enter', 'Space', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyR']);

        function onKeyDown(e) {
          if (!prevent.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'Enter' || e.code === 'Space') g.pressed.enter = true;
          else if (e.code === 'KeyR') restartSession(g);
          else if (e.code.startsWith('Digit')) toggleHold(g, Number(e.code.slice(5)) - 1);
        }

        function onPointerDown(e) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const x = ((e.clientX - rect.left) * vw) / rect.width;
          const y = ((e.clientY - rect.top) * vh) / rect.height;
          if (g.phase === 'menu' || g.phase === 'gameover') {
            g.pressed.enter = true;
            return;
          }
          if (g.phase === 'hold') {
            if (
              x >= BTN.x && x <= BTN.x + BTN.w &&
              y >= BTN.y && y <= BTN.y + BTN.h
            ) {
              g.pressed.enter = true;
              return;
            }
            for (let i = 0; i < 5; i++) {
              const cx = CARD_X0 + i * CARD_STEP;
              const cy = g.hand[i] && g.hand[i].held ? CARD_Y - 14 : CARD_Y;
              if (x >= cx && x <= cx + CARD_W && y >= cy && y <= cy + CARD_H) {
                toggleHold(g, i);
                return;
              }
            }
          }
        }

        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);

        function frame(now) {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          ctx.clearRect(0, 0, vw, vh);
          // center the 800×600 board inside the (possibly letterboxed) view
          ctx.translate((vw - W) / 2, (vh - H) / 2);
          draw(ctx, g);
        }
        raf = requestAnimationFrame(frame);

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
            background: 'var(--dsw-alias-bg-layer-1)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 16px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
            },
          },
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-label)' } },
            tk('panel.label'),
          ),
          h(
            'span',
            { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        h(
          'div',
          {
            ref: wrapRef,
            style: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: 8 },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': tk('title'),
            style: { touchAction: 'none', borderRadius: 4 },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'video-poker: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 86,
              locale: NS,
              label: () => t('panel.label'),
            },
            VideoPokerIcon,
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
            VideoPokerGame,
          ),
        );
      },
    };
  },
});