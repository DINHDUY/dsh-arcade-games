// blackjack-swap — web client half: a canvas Blackjack game with a one-shot
// card swap. Loaded by the DSH client module loader; no imports, React only.
window.__ModuleLoader__.load({
  id: '@local/blackjack-swap',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'blackjack-swap.panel';
    const PANEL_ID = 'blackjack-swap';

    const DICTS = {
      en: {
        'panel.label': 'Blackjack Swap',
        'title': 'Blackjack Swap',
        'controls': 'Deal: Enter / Space · Hit: H · Stand: K · Swap: S · Restart: R',
        controlsTouch: 'Deal: tap the card button · Hit/Stand/Swap: tap the buttons · Tap to restart',
        'chips': 'CHIPS',
        'swap': 'Swap',
        'stand': 'Stand',
        'youWin': 'YOU WIN',
        'gameOver': 'GAME OVER',
        'pressStart': 'PRESS ENTER FOR A NEW GAME',
        pressStartTouch: 'TAP TO START',
      },
      zh: {
        'panel.label': '21点换牌',
        'title': '21点换牌',
        'controls': '发牌：回车 / 空格 · 要牌：H · 停牌：K · 换牌：S · 重新开始：R',
        controlsTouch: '发牌：点按卡牌按钮 · 要牌/停牌/换牌：点按按钮 · 点击重开',
        'chips': '筹码',
        'swap': '换牌',
        'stand': '停牌',
        'youWin': '你赢了',
        'gameOver': '游戏结束',
        'pressStart': '按回车键开始新游戏',
        pressStartTouch: '点击开始',
      },
    };

    let T = (key) => key;
    function tk(key) {
      try { return T(key); } catch { return key; }
    }

    // ------------------------------------------------------------------
    // Touch support: deal/swap/hit/stand button taps and the
    // win/gameover tap (restart) already existed; the wave adds
    // wording variants only. Auto-detected via ontouchstart /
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

    // ---------------------------------------------------------------- constants
    const W = 760, H = 640;
    const CARD_W = 72, CARD_H = 102, CARD_GAP = 12;
    const DEALER_Y = 84, PLAYER_Y = 356;
    const DECK_X = 664, DECK_Y = 452;
    const BET = 50, START_CHIPS = 1000, WIN_CHIPS = 3000;
    const DEALER_DELAY = 450;
    const STEP = 1000 / 60;
    const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
    const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const GAME_KEYS = new Set(['Enter', 'Space', 'KeyH', 'KeyK', 'KeyS', 'KeyR']);

    // ---------------------------------------------------------------- helpers
    function lerp(a, b, p) { return a + (b - a) * p; }
    function clamp01(p) { return p < 0 ? 0 : p > 1 ? 1 : p; }
    function easeOut(p) { return 1 - Math.pow(1 - p, 3); }

    function newDeck() {
      const deck = [];
      for (let suit = 0; suit < 4; suit++) {
        for (let rank = 1; rank <= 13; rank++) deck.push({ rank, suit, faceUp: true, anim: null, flip: null });
      }
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
      }
      return deck;
    }

    function handTotal(cards) {
      let total = 0, aces = 0;
      for (const c of cards) {
        if (c.rank === 1) { total += 11; aces++; }
        else total += c.rank > 10 ? 10 : c.rank;
      }
      while (total > 21 && aces > 0) { total -= 10; aces--; }
      return total;
    }

    function isBlackjack(cards) {
      return cards.length === 2 && handTotal(cards) === 21;
    }

    function handSlotX(i, n) {
      const totalW = n * CARD_W + (n - 1) * CARD_GAP;
      return (W - totalW) / 2 + i * (CARD_W + CARD_GAP);
    }

    // ---------------------------------------------------------------- game state
    function createGame() {
      return {
        state: 'idle', // idle | dealing | player | dealer | roundEnd | win | gameover
        chips: START_CHIPS,
        bet: BET,
        round: 0,
        player: [],
        dealer: [],
        discards: [],
        deck: newDeck(),
        swapUsed: false,
        lastDelta: null,
        time: 0,
        frame: 0,
        action: null,
        actionAt: 0,
        mouse: { x: -1, y: -1 },
        hoverAny: false,
      };
    }

    function resetGame(g) {
      g.state = 'idle';
      g.chips = START_CHIPS;
      g.bet = BET;
      g.round = 0;
      g.player = [];
      g.dealer = [];
      g.discards = [];
      g.deck = newDeck();
      g.swapUsed = false;
      g.lastDelta = null;
      g.action = null;
      g.actionAt = 0;
    }

    function schedule(g, ms, fn) {
      g.actionAt = g.time + ms;
      g.action = fn;
    }

    function update(g) {
      g.frame++;
      g.time += STEP;
      g.discards = g.discards.filter((d) => (g.time - d.anim.t0) < d.anim.dur);
      for (const hand of [g.player, g.dealer]) {
        for (const c of hand) {
          if (c.flip && (g.time - c.flip.t0) >= c.flip.dur) c.flip = null;
        }
      }
      if (g.action && g.time >= g.actionAt) {
        const fn = g.action;
        g.action = null;
        fn(g);
      }
    }

    // ---------------------------------------------------------------- round flow
    function tryDeal(g) {
      if (g.state === 'idle' || g.state === 'roundEnd') dealRound(g);
    }

    function dealRound(g) {
      if (g.chips <= 0) { g.state = 'gameover'; return; }
      const bet = Math.min(BET, g.chips);
      g.bet = bet;
      g.chips -= bet;
      g.round++;
      g.swapUsed = false;
      g.lastDelta = null;
      g.action = null;
      g.player = [];
      g.dealer = [];
      g.discards = [];
      if (!g.deck.length) g.deck = newDeck();
      const hands = [g.player, g.dealer, g.player, g.dealer];
      for (let i = 0; i < 4; i++) {
        const c = g.deck.pop();
        c.faceUp = i !== 3; // fourth card is the dealer hole card
        c.anim = { t0: g.time + i * 200, dur: 200, fx: DECK_X, fy: DECK_Y, kind: 'in' };
        hands[i].push(c);
      }
      g.state = 'dealing';
      schedule(g, 4 * 200 + 150, finishDeal);
    }

    function finishDeal(g) {
      if (isBlackjack(g.player) || isBlackjack(g.dealer)) {
        g.state = 'dealer';
        schedule(g, 300, (gg) => {
          revealHole(gg);
          schedule(gg, DEALER_DELAY, (ggg) => settleRound(ggg));
        });
      } else {
        g.state = 'player';
      }
    }

    function revealHole(g) {
      for (const c of g.dealer) {
        if (!c.faceUp) {
          c.faceUp = true;
          c.flip = { t0: g.time, dur: 300 };
        }
      }
    }

    function trySwap(g) {
      if (g.state !== 'player' || g.swapUsed || g.action) return;
      g.swapUsed = true;
      const t0 = g.time;
      const n = g.player.length;
      g.player.forEach((c, i) => {
        g.discards.push({
          rank: c.rank, suit: c.suit, faceUp: c.faceUp, flip: null,
          anim: { t0, dur: 300, x0: handSlotX(i, n), y0: PLAYER_Y, fx: -140, fy: 120, kind: 'out' },
        });
      });
      g.player = [];
      for (let i = 0; i < 2; i++) {
        const c = g.deck.pop();
        c.faceUp = true;
        c.anim = { t0: t0 + 120, dur: 300, fx: DECK_X, fy: DECK_Y, kind: 'in' };
        g.player.push(c);
      }
      schedule(g, 480, () => {});
    }

    function tryHit(g) {
      if (g.state !== 'player' || g.action) return;
      const c = g.deck.pop();
      c.faceUp = true;
      c.anim = { t0: g.time, dur: 200, fx: DECK_X, fy: DECK_Y, kind: 'in' };
      g.player.push(c);
      schedule(g, 300, (gg) => {
        const t = handTotal(gg.player);
        if (t > 21) settleRound(gg);
        else if (t === 21) startDealer(gg);
      });
    }

    function tryStand(g) {
      if (g.state === 'player' && !g.action) startDealer(g);
    }

    function startDealer(g) {
      g.state = 'dealer';
      schedule(g, 250, (gg) => {
        revealHole(gg);
        schedule(gg, DEALER_DELAY, dealerAct);
      });
    }

    function dealerAct(g) {
      if (handTotal(g.dealer) < 17) {
        const c = g.deck.pop();
        c.faceUp = true;
        c.anim = { t0: g.time, dur: 220, fx: DECK_X, fy: DECK_Y, kind: 'in' };
        g.dealer.push(c);
        schedule(g, DEALER_DELAY, dealerAct);
      } else {
        settleRound(g);
      }
    }

    function settleRound(g) {
      revealHole(g);
      const pT = handTotal(g.player);
      const dT = handTotal(g.dealer);
      const pBJ = isBlackjack(g.player);
      const dBJ = isBlackjack(g.dealer);
      const bet = g.bet;
      let payout;
      if (pBJ && dBJ) payout = bet;
      else if (pBJ) payout = bet + Math.round(bet * 1.5); // blackjack pays 3:2
      else if (dBJ) payout = 0;
      else if (pT > 21) payout = 0;
      else if (dT > 21) payout = bet * 2;
      else if (pT > dT) payout = bet * 2;
      else if (pT < dT) payout = 0;
      else payout = bet; // push
      g.chips += payout;
      g.lastDelta = payout - bet;
      g.action = null;
      if (g.chips >= WIN_CHIPS) g.state = 'win';
      else if (g.chips <= 0) g.state = 'gameover';
      else g.state = 'roundEnd';
    }

    // ---------------------------------------------------------------- drawing
    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawSuit(ctx, suit, cx, cy, s, color) {
      ctx.fillStyle = color;
      if (suit === 0) { // heart
        ctx.beginPath();
        ctx.moveTo(cx, cy + 0.62 * s);
        ctx.bezierCurveTo(cx - 0.95 * s, cy + 0.08 * s, cx - 0.62 * s, cy - 0.62 * s, cx, cy - 0.22 * s);
        ctx.bezierCurveTo(cx + 0.62 * s, cy - 0.62 * s, cx + 0.95 * s, cy + 0.08 * s, cx, cy + 0.62 * s);
        ctx.closePath();
        ctx.fill();
      } else if (suit === 1) { // diamond
        ctx.beginPath();
        ctx.moveTo(cx, cy - 0.68 * s);
        ctx.lineTo(cx + 0.46 * s, cy);
        ctx.lineTo(cx, cy + 0.68 * s);
        ctx.lineTo(cx - 0.46 * s, cy);
        ctx.closePath();
        ctx.fill();
      } else if (suit === 2) { // spade
        ctx.beginPath();
        ctx.moveTo(cx, cy - 0.62 * s);
        ctx.bezierCurveTo(cx + 0.18 * s, cy - 0.34 * s, cx + 0.68 * s, cy - 0.06 * s, cx + 0.68 * s, cy + 0.18 * s);
        ctx.bezierCurveTo(cx + 0.68 * s, cy + 0.38 * s, cx + 0.44 * s, cy + 0.44 * s, cx + 0.16 * s, cy + 0.34 * s);
        ctx.lineTo(cx + 0.22 * s, cy + 0.62 * s);
        ctx.lineTo(cx - 0.22 * s, cy + 0.62 * s);
        ctx.lineTo(cx - 0.16 * s, cy + 0.34 * s);
        ctx.bezierCurveTo(cx - 0.44 * s, cy + 0.44 * s, cx - 0.68 * s, cy + 0.38 * s, cx - 0.68 * s, cy + 0.18 * s);
        ctx.bezierCurveTo(cx - 0.68 * s, cy - 0.06 * s, cx - 0.18 * s, cy - 0.34 * s, cx, cy - 0.62 * s);
        ctx.closePath();
        ctx.fill();
      } else { // club
        ctx.beginPath();
        ctx.arc(cx, cy - 0.3 * s, 0.3 * s, 0, Math.PI * 2);
        ctx.arc(cx - 0.32 * s, cy + 0.14 * s, 0.3 * s, 0, Math.PI * 2);
        ctx.arc(cx + 0.32 * s, cy + 0.14 * s, 0.3 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 0.2 * s, cy + 0.62 * s);
        ctx.lineTo(cx + 0.2 * s, cy + 0.62 * s);
        ctx.lineTo(cx + 0.06 * s, cy + 0.16 * s);
        ctx.lineTo(cx - 0.06 * s, cy + 0.16 * s);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawCardFace(ctx, c) {
      rr(ctx, 0, 0, CARD_W, CARD_H, 8);
      ctx.fillStyle = '#f7f4ea';
      ctx.fill();
      ctx.strokeStyle = '#b9b2a0';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const color = c.suit < 2 ? '#c0392b' : '#1a2233';
      ctx.fillStyle = color;
      ctx.font = 'bold 17px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(RANKS[c.rank - 1], 7, 6);
      drawSuit(ctx, c.suit, 15, 36, 8, color);
      drawSuit(ctx, c.suit, CARD_W / 2, CARD_H / 2 + 12, 26, color);
    }

    function drawCardBack(ctx) {
      rr(ctx, 0, 0, CARD_W, CARD_H, 8);
      ctx.fillStyle = '#1b2947';
      ctx.fill();
      ctx.strokeStyle = '#e8a33d';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.save();
      rr(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 5);
      ctx.clip();
      ctx.strokeStyle = 'rgba(232,163,61,0.30)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = -CARD_H; i < CARD_W + CARD_H; i += 12) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + CARD_H, CARD_H);
        ctx.moveTo(i + CARD_H, 0);
        ctx.lineTo(i, CARD_H);
      }
      ctx.stroke();
      ctx.restore();
      const cx = CARD_W / 2, cy = CARD_H / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx + 12, cy);
      ctx.lineTo(cx, cy + 16);
      ctx.lineTo(cx - 12, cy);
      ctx.closePath();
      ctx.strokeStyle = '#e8a33d';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 7);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fillStyle = 'rgba(232,163,61,0.6)';
      ctx.fill();
    }

    function drawCard(ctx, g, c, x, y, alpha) {
      let sx = 1;
      let face = c.faceUp;
      if (c.flip) {
        const p = clamp01((g.time - c.flip.t0) / c.flip.dur);
        sx = Math.abs(Math.cos(Math.PI * p));
        face = p >= 0.5;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x + CARD_W / 2, y + CARD_H / 2);
      if (sx < 0.999) ctx.scale(Math.max(sx, 0.02), 1);
      ctx.translate(-CARD_W / 2, -CARD_H / 2);
      if (face) drawCardFace(ctx, c);
      else drawCardBack(ctx);
      ctx.restore();
    }

    function drawDeckStack(ctx) {
      for (let i = 2; i >= 0; i--) {
        ctx.save();
        ctx.translate(DECK_X + i * 2, DECK_Y - i * 2);
        drawCardBack(ctx);
        ctx.restore();
      }
    }

    function drawDiscards(ctx, g) {
      for (const d of g.discards) {
        const a = d.anim;
        const p = clamp01((g.time - a.t0) / a.dur);
        const e = p * p;
        drawCard(ctx, g, d, lerp(a.x0, a.fx, e), lerp(a.y0, a.fy, e), 1 - p);
      }
    }

    function drawHand(ctx, g, cards, baseY) {
      const n = cards.length;
      for (let i = 0; i < n; i++) {
        const c = cards[i];
        let x = handSlotX(i, n);
        let y = baseY;
        if (c.anim && c.anim.kind === 'in') {
          const p = (g.time - c.anim.t0) / c.anim.dur;
          if (p <= 0) continue;
          if (p < 1) {
            const e = easeOut(p);
            x = lerp(c.anim.fx, x, e);
            y = lerp(c.anim.fy, y, e);
          }
        }
        drawCard(ctx, g, c, x, y, 1);
      }
    }

    function drawPill(ctx, text, x, y) {
      ctx.font = 'bold 14px ' + FONT;
      const w = ctx.measureText(text).width + 20;
      rr(ctx, x - w / 2, y - 13, w, 26, 13);
      ctx.fillStyle = 'rgba(0,0,0,0.40)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e8eef7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 1);
    }

    function layoutButtons(ctx, g) {
      ctx.font = 'bold 15px ' + FONT;
      const hh = 40;
      const gap = 10;
      const y = H - 56;
      const swapLabel = tk('swap');
      const standLabel = tk('stand');
      const defs = [
        { id: 'swap', label: swapLabel, icon: null, w: Math.max(88, ctx.measureText(swapLabel).width + 30) },
        { id: 'hit', label: null, icon: 'plus', w: 78 },
        { id: 'stand', label: standLabel, icon: null, w: Math.max(92, ctx.measureText(standLabel).width + 30) },
        { id: 'deal', label: null, icon: 'card', w: 78 },
      ];
      let totalW = gap * (defs.length - 1);
      for (const d of defs) totalW += d.w;
      let x = W - 16 - totalW;
      const canAct = g.state === 'player' && !g.action;
      for (const d of defs) {
        d.x = x;
        d.y = y;
        d.h = hh;
        x += d.w + gap;
        if (d.id === 'deal') d.enabled = g.state === 'idle' || g.state === 'roundEnd';
        else if (d.id === 'swap') d.enabled = canAct && !g.swapUsed;
        else d.enabled = canAct;
      }
      return defs;
    }

    function drawButtons(ctx, g) {
      const bs = layoutButtons(ctx, g);
      let hoverAny = false;
      for (const b of bs) {
        const hover = b.enabled &&
          g.mouse.x >= b.x && g.mouse.x <= b.x + b.w &&
          g.mouse.y >= b.y && g.mouse.y <= b.y + b.h;
        if (hover) hoverAny = true;
        ctx.save();
        if (!b.enabled) ctx.globalAlpha = 0.35;
        rr(ctx, b.x, b.y, b.w, b.h, 10);
        ctx.fillStyle = hover ? 'rgba(232,163,61,0.30)' : 'rgba(255,255,255,0.10)';
        ctx.fill();
        ctx.strokeStyle = hover ? 'rgba(232,163,61,0.85)' : 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (b.icon === 'card') {
          rr(ctx, cx - 8, cy - 11, 16, 22, 3);
          ctx.fillStyle = '#f5f2e8';
          ctx.fill();
          ctx.strokeStyle = '#e8a33d';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx, cy - 5);
          ctx.lineTo(cx + 3.5, cy);
          ctx.lineTo(cx, cy + 5);
          ctx.lineTo(cx - 3.5, cy);
          ctx.closePath();
          ctx.fillStyle = '#c0392b';
          ctx.fill();
        } else if (b.icon === 'plus') {
          ctx.strokeStyle = '#f2e9d8';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy);
          ctx.lineTo(cx + 8, cy);
          ctx.moveTo(cx, cy - 8);
          ctx.lineTo(cx, cy + 8);
          ctx.stroke();
        } else if (b.label) {
          ctx.font = 'bold 15px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = hover ? '#ffe9b8' : '#f2e9d8';
          ctx.fillText(b.label, cx, cy + 1);
        }
        ctx.restore();
      }
      g.hoverAny = hoverAny;
    }

    function drawHud(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(tk('chips') + '  ' + g.chips, 16, 26);
      if (g.lastDelta !== null) {
        const d = g.lastDelta;
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillStyle = d > 0 ? '#7dff9e' : d < 0 ? '#ff8080' : '#cfd8e3';
        ctx.fillText((d > 0 ? '+' : '') + d, 16, 52);
      }
      ctx.textAlign = 'right';
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillStyle = '#9fb3c8';
      ctx.fillText('#' + g.round, W - 16, 26);
    }

    function drawHandTotals(ctx, g) {
      if (g.dealer.length) {
        const n = g.dealer.length;
        const holeUp = g.dealer.every((c) => c.faceUp);
        const text = holeUp ? String(handTotal(g.dealer)) : RANKS[g.dealer[0].rank - 1];
        drawPill(ctx, text, handSlotX(n - 1, n) + CARD_W + 34, DEALER_Y + CARD_H / 2);
      }
      if (g.player.length) {
        const n = g.player.length;
        drawPill(ctx, String(handTotal(g.player)), handSlotX(n - 1, n) + CARD_W + 34, PLAYER_Y + CARD_H / 2);
      }
    }

    function drawOverlays(ctx, g) {
      const blinkOn = (g.frame >> 4) % 2 === 0;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'idle') {
        ctx.font = 'bold 30px ' + FONT;
        ctx.fillStyle = '#ffd98a';
        ctx.fillText(tk('title'), W / 2, 240);
        if (blinkOn) {
          ctx.font = 'bold 15px ' + FONT;
          ctx.fillStyle = '#cfe3d4';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 292);
        }
      }
      if (g.state === 'win' || g.state === 'gameover') {
        ctx.fillStyle = 'rgba(6,10,8,0.78)';
        ctx.fillRect(0, 0, W, H);
        ctx.font = 'bold 34px ' + FONT;
        ctx.fillStyle = g.state === 'win' ? '#ffd23e' : '#ff6b6b';
        ctx.fillText(tk(g.state === 'win' ? 'youWin' : 'gameOver'), W / 2, H / 2 - 64);
        ctx.font = 'bold 18px ' + FONT;
        ctx.fillStyle = '#e8eef7';
        ctx.fillText(tk('chips') + '  ' + g.chips, W / 2, H / 2 - 8);
        if (blinkOn) {
          ctx.font = 'bold 15px ' + FONT;
          ctx.fillStyle = '#ffd23e';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 52);
        }
      }
    }

    function draw(g, ctx) {
      // felt + light + vignette
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      const light = ctx.createRadialGradient(W / 2, H / 2 - 40, 80, W / 2, H / 2, 520);
      light.addColorStop(0, 'rgba(255,255,255,0.06)');
      light.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, W, H);
      const vignette = ctx.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 560);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);
      // faint table arc
      ctx.strokeStyle = 'rgba(232,163,61,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(W / 2, H / 2 + 30, 310, 160, 0, 0, Math.PI * 2);
      ctx.stroke();

      drawDeckStack(ctx);
      drawDiscards(ctx, g);
      drawHand(ctx, g, g.dealer, DEALER_Y);
      drawHand(ctx, g, g.player, PLAYER_Y);
      drawHandTotals(ctx, g);
      drawHud(ctx, g);
      drawButtons(ctx, g);
      drawOverlays(ctx, g);
    }

    // ---------------------------------------------------------------- icon
    function BlackjackSwapIcon(props) {
      return h('svg', {
        xmlns: 'http://www.w3.org/2000/svg',
        width: 64,
        height: 64,
        viewBox: '0 0 64 64',
        'aria-hidden': true,
        ...props,
      },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(232,163,61,0.45)', 'stroke-width': 2 }),
        h('g', { transform: 'rotate(-14 26 26)' },
          h('rect', { x: 15, y: 10, width: 22, height: 32, rx: 3, fill: '#f5f2e8', stroke: '#d8d2c0', 'stroke-width': 1 }),
          h('path', { d: 'M26 18 l4.5 7 -4.5 7 -4.5 -7 z', fill: '#c0392b' }),
        ),
        h('g', { transform: 'rotate(12 38 26)' },
          h('rect', { x: 27, y: 10, width: 22, height: 32, rx: 3, fill: '#f5f2e8', stroke: '#d8d2c0', 'stroke-width': 1 }),
          h('path', { d: 'M38 18 l4.5 7 -4.5 7 -4.5 -7 z', fill: '#1a2233' }),
        ),
        h('path', { d: 'M24 47 A8 8 0 0 1 38.9 43', fill: 'none', stroke: '#e8a33d', 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
        h('polygon', { points: '40.9,46.5 36.3,44.5 41.5,41.5', fill: '#e8a33d' }),
        h('path', { d: 'M40 47 A8 8 0 0 1 25.1 51', fill: 'none', stroke: '#e8a33d', 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
        h('polygon', { points: '23.1,47.5 27.7,49.5 22.5,52.5', fill: '#e8a33d' }),
      );
    }

    // ---------------------------------------------------------------- game component
    function BlackjackSwapGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const t = (props && props.t) || tk;
      // Touch device auto-detection: tap-based wording. Deal/swap/
      // hit/stand button taps and the win/gameover tap (restart)
      // already existed; only wording changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();
        let scale = 1;
        let dpr = 1;
        let raf = 0;
        let last = 0;
        let acc = 0;

        function applySize() {
          let vw = wrap.clientWidth;
          let vh = wrap.clientHeight;
          if (vw === 0 || vh === 0) { vw = W + 16; vh = H + 16; }
          const aw = Math.max(1, vw - 16);
          const ah = Math.max(1, vh - 16);
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = (W * scale) + 'px';
          canvas.style.height = (H * scale) + 'px';
        }
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        function frame(now) {
          raf = requestAnimationFrame(frame);
          if (!last) last = now;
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
          draw(g, ctx);
          canvas.style.cursor = (g.hoverAny || g.state === 'win' || g.state === 'gameover') ? 'pointer' : 'default';
        }
        raf = requestAnimationFrame(frame);

        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) * W / Math.max(1, r.width),
            y: (e.clientY - r.top) * H / Math.max(1, r.height),
          };
        }

        function onPointerDown(e) {
          e.preventDefault();
          const p = toLogical(e);
          if (g.state === 'win' || g.state === 'gameover') {
            resetGame(g);
            return;
          }
          const bs = layoutButtons(ctx, g);
          for (const b of bs) {
            if (!b.enabled) continue;
            if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
              if (b.id === 'deal') tryDeal(g);
              else if (b.id === 'swap') trySwap(g);
              else if (b.id === 'hit') tryHit(g);
              else if (b.id === 'stand') tryStand(g);
              break;
            }
          }
        }

        function onPointerMove(e) {
          g.mouse = toLogical(e);
        }

        function onPointerLeave() {
          g.mouse = { x: -1, y: -1 };
        }

        function onKeyDown(e) {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') { resetGame(g); return; }
          if (g.state === 'win' || g.state === 'gameover') {
            if (e.code === 'Enter' || e.code === 'Space') resetGame(g);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') tryDeal(g);
          else if (e.code === 'KeyS') trySwap(g);
          else if (e.code === 'KeyH') tryHit(g);
          else if (e.code === 'KeyK') tryStand(g);
        }

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h('div', {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          background: 'var(--dsw-alias-bg-layer-1)',
        },
      },
        h('div', {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 14px',
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
          },
        },
          h('span', { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-fg-1)' } }, t('panel.label')),
          h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', textAlign: 'right' } }, touchUIFlag ? tk('controlsTouch') : t('controls')),
        ),
        h('div', {
          ref: wrapRef,
          style: {
            flex: 1,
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
            style: { touchAction: 'none', background: '#0d2418', borderRadius: 4 },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'blackjack-swap: dictionaries');
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 92,
          locale: NS,
          label: () => t('panel.label'),
        }, BlackjackSwapIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ t }),
        }, BlackjackSwapGame));
      },
    };
  },
});