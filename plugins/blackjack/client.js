// Blackjack — a client panel plugin: a canvas casino classic presented as
// a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 85) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/blackjack',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'blackjack.panel';
    const PANEL_ID = 'blackjack';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Blackjack',
        title: 'Blackjack',
        controls: 'H: hit · S: stand · D: double · R: restart · Enter: deal',
        controlsTouch: 'Tap H / S / D to play · Tap to deal / restart',
        chips: 'CHIPS',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO DEAL',
        pressStartTouch: 'TAP TO DEAL',
      },

      zh: {
        'panel.label': '21点',
        title: '21点',
        controls: 'H：要牌 · S：停牌 · D：加倍 · R：重新开始 · 回车：发牌',
        controlsTouch: '点按 H / S / D 出牌 · 点按发牌 / 重开',
        chips: '筹码',
        youWin: '你赢了',
        gameOver: '游戏结束',
        pressStart: '按回车键发牌',
        pressStartTouch: '点击发牌',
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
    // Touch support: H/S/D/deal buttons already took pointer taps
    // (actions are state-guarded, so same-tick extra taps are
    // rejected) and the wave adds tap-to-restart on the gameover
    // screen plus wording variants. Auto-detected via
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

    // Set by the component render when touch UI is active.
    let touchUIFlag = false;

    // ------------------------------------------------------------------
    // Table geometry. Fixed logical canvas 760x640, letterboxed into the
    // panel with device-pixel-ratio-aware scaling.
    // ------------------------------------------------------------------
    const W = 760;
    const H = 640;
    const CARD_W = 72;
    const CARD_H = 100;
    const SPACING = 56;
    const DEALER_Y = 64;
    const PLAYER_Y = 348;
    const BET = 100;
    const START_CHIPS = 1000;
    const DECKS = 4;
    const RESHUFFLE_AT = 26;
    const DEAL_ANIM = 200; // card slide-in duration, ms
    const DEAL_GAP = 260; // stagger between cards while dealing, ms
    const DEALER_DELAY = 450; // ms between dealer actions

    const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const RED_SUITS = new Set([0, 1]); // hearts, diamonds

    // ------------------------------------------------------------------
    // Shoe and hand helpers.
    // ------------------------------------------------------------------
    function buildShoe() {
      const shoe = [];
      for (let d = 0; d < DECKS; d++) {
        for (let s = 0; s < 4; s++) {
          for (let r = 1; r <= 13; r++) shoe.push({ rank: r, suit: s });
        }
      }
      // Fisher-Yates shuffle.
      for (let i = shoe.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = shoe[i];
        shoe[i] = shoe[j];
        shoe[j] = tmp;
      }
      return shoe;
    }

    function handValue(hand) {
      let total = 0;
      let aces = 0;
      for (const c of hand) {
        if (c.rank === 1) {
          aces++;
          total += 11;
        } else if (c.rank > 10) total += 10;
        else total += c.rank;
      }
      while (total > 21 && aces > 0) {
        total -= 10;
        aces--;
      }
      return total;
    }

    function isBlackjack(hand) {
      return hand.length === 2 && handValue(hand) === 21;
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | dealing | player | dealer | result | gameover
        time: 0,
        chips: START_CHIPS,
        round: 0,
        bet: BET,
        shoe: buildShoe(),
        p: [],
        d: [],
        holeRevealed: false,
        queue: [], // [{at, act}] scheduled dealing actions
        wait: 0, // dealer pacing countdown
        holeTimer: 0,
        result: null, // 'win' | 'lose' | 'push' | 'bj'
        pointer: null,
        buttons: [], // rebuilt each frame: {x, y, w, h, action}
      };
      return g;
    }

    function newSession(g) {
      g.chips = START_CHIPS;
      g.round = 0;
      g.shoe = buildShoe();
      g.state = 'menu';
      g.result = null;
      g.p = [];
      g.d = [];
      g.bet = BET;
      g.queue = [];
    }

    function dealCard(g, hand, faceDown) {
      if (g.shoe.length < RESHUFFLE_AT) g.shoe = buildShoe();
      const base = g.shoe.pop();
      hand.push({
        rank: base.rank,
        suit: base.suit,
        faceDown: !!faceDown,
        born: g.time,
      });
    }

    function canDouble(g) {
      return (
        g.state === 'player' &&
        g.p.length === 2 &&
        handValue(g.p) <= 11 &&
        g.chips >= g.bet
      );
    }

    function deal(g) {
      if (g.state !== 'menu' && g.state !== 'result') return;
      if (g.chips < BET) {
        g.state = 'gameover';
        return;
      }
      g.chips -= BET;
      g.bet = BET;
      g.round++;
      if (g.shoe.length < RESHUFFLE_AT) g.shoe = buildShoe();
      g.p = [];
      g.d = [];
      g.holeRevealed = false;
      g.result = null;
      g.wait = 0;
      g.state = 'dealing';
      const t = g.time;
      g.queue = [
        { at: t, act: () => dealCard(g, g.p, false) },
        { at: t + DEAL_GAP, act: () => dealCard(g, g.d, false) },
        { at: t + 2 * DEAL_GAP, act: () => dealCard(g, g.p, false) },
        { at: t + 3 * DEAL_GAP, act: () => dealCard(g, g.d, true) },
      ];
    }

    function afterDeal(g) {
      if (isBlackjack(g.p)) {
        // Peek at the hole card: player blackjack vs dealer blackjack
        // pushes; otherwise the player blackjack pays 3:2.
        g.holeRevealed = true;
        if (isBlackjack(g.d)) settle(g, 'push');
        else settle(g, 'bj');
      } else {
        g.state = 'player';
      }
    }

    function hit(g) {
      if (g.state !== 'player') return;
      dealCard(g, g.p, false);
      if (handValue(g.p) > 21) settle(g, 'lose');
    }

    function stand(g) {
      if (g.state !== 'player') return;
      g.state = 'dealer';
      g.holeTimer = 250;
      g.wait = 0;
    }

    function doubleDown(g) {
      if (!canDouble(g)) return;
      g.chips -= g.bet;
      g.bet *= 2;
      dealCard(g, g.p, false);
      if (handValue(g.p) > 21) settle(g, 'lose');
      else {
        g.state = 'dealer';
        g.holeTimer = 250;
        g.wait = 0;
      }
    }

    function settle(g, type) {
      if (type === 'win') g.chips += g.bet * 2;
      else if (type === 'bj') g.chips += g.bet * 2.5;
      else if (type === 'push') g.chips += g.bet;
      // 'lose': the bet was already deducted at deal time.
      g.result = type;
      g.state = 'result';
    }

    function dealerStep(g, dt) {
      if (!g.holeRevealed) {
        g.holeTimer -= dt;
        if (g.holeTimer <= 0) {
          g.holeRevealed = true;
          g.wait = DEALER_DELAY;
        }
        return;
      }
      if (g.wait > 0) {
        g.wait -= dt;
        return;
      }
      const dv = handValue(g.d);
      if (dv < 17) {
        // Dealer stands on all 17s, including soft 17.
        dealCard(g, g.d, false);
        g.wait = DEALER_DELAY;
        return;
      }
      const pv = handValue(g.p);
      if (pv > 21) settle(g, 'lose');
      else if (dv > 21) settle(g, 'win');
      else if (pv > dv) settle(g, 'win');
      else if (pv < dv) settle(g, 'lose');
      else settle(g, 'push');
    }

    // Enter / Space: context-sensitive primary action.
    function primary(g) {
      if (g.state === 'menu' || g.state === 'result') deal(g);
      else if (g.state === 'gameover') newSession(g);
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g, dt) {
      g.time += dt;
      while (g.queue.length && g.queue[0].at <= g.time) {
        g.queue.shift().act();
      }
      if (g.state === 'dealing' && !g.queue.length) afterDeal(g);
      else if (g.state === 'dealer') dealerStep(g, dt);
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (Math.floor(g.time / 400) % 2) === 0;

    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function suitPath(ctx, suit, x, y, s) {
      ctx.beginPath();
      if (suit === 0) {
        // Heart: two lobes plus a downward point.
        const r = s * 0.55;
        ctx.arc(x - r * 0.52, y - r * 0.35, r, 0, Math.PI * 2);
        ctx.moveTo(x + r * 0.52 + r, y - r * 0.35);
        ctx.arc(x + r * 0.52, y - r * 0.35, r, 0, Math.PI * 2);
        ctx.moveTo(x - s * 0.98, y - s * 0.08);
        ctx.lineTo(x, y + s * 1.05);
        ctx.lineTo(x + s * 0.98, y - s * 0.08);
        ctx.closePath();
      } else if (suit === 1) {
        // Diamond.
        ctx.moveTo(x, y - s * 1.05);
        ctx.lineTo(x + s * 0.72, y);
        ctx.lineTo(x, y + s * 1.05);
        ctx.lineTo(x - s * 0.72, y);
        ctx.closePath();
      } else if (suit === 2) {
        // Spade: inverted heart plus a flared stem.
        const r = s * 0.55;
        ctx.arc(x - r * 0.52, y + r * 0.3, r, 0, Math.PI * 2);
        ctx.moveTo(x + r * 0.52 + r, y + r * 0.3);
        ctx.arc(x + r * 0.52, y + r * 0.3, r, 0, Math.PI * 2);
        ctx.moveTo(x - s * 0.98, y + s * 0.05);
        ctx.lineTo(x, y - s * 1.05);
        ctx.lineTo(x + s * 0.98, y + s * 0.05);
        ctx.closePath();
        ctx.moveTo(x - s * 0.3, y + s * 1.05);
        ctx.quadraticCurveTo(x - s * 0.05, y + s * 0.55, x, y + s * 0.1);
        ctx.quadraticCurveTo(x + s * 0.05, y + s * 0.55, x + s * 0.3, y + s * 1.05);
        ctx.closePath();
      } else {
        // Club: three lobes plus a stem.
        const r = s * 0.48;
        ctx.arc(x, y - s * 0.5, r, 0, Math.PI * 2);
        ctx.moveTo(x - s * 0.55 + r, y + s * 0.18);
        ctx.arc(x - s * 0.55, y + s * 0.18, r, 0, Math.PI * 2);
        ctx.moveTo(x + s * 0.55 + r, y + s * 0.18);
        ctx.arc(x + s * 0.55, y + s * 0.18, r, 0, Math.PI * 2);
        ctx.moveTo(x - s * 0.3, y + s * 1.05);
        ctx.quadraticCurveTo(x - s * 0.05, y + s * 0.55, x, y + s * 0.15);
        ctx.quadraticCurveTo(x + s * 0.05, y + s * 0.55, x + s * 0.3, y + s * 1.05);
        ctx.closePath();
      }
    }

    function drawCardBack(ctx, x, y) {
      roundRect(ctx, x, y, CARD_W, CARD_H, 7);
      ctx.fillStyle = '#1a2233';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Diagonal pattern clipped to the card.
      ctx.save();
      roundRect(ctx, x + 4, y + 4, CARD_W - 8, CARD_H - 8, 5);
      ctx.clip();
      ctx.strokeStyle = 'rgba(245, 166, 35, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = -CARD_H; i < CARD_W + CARD_H; i += 9) {
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + CARD_H, y + CARD_H);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawCardFace(ctx, card, x, y) {
      roundRect(ctx, x, y, CARD_W, CARD_H, 7);
      ctx.fillStyle = '#f2f3f7';
      ctx.fill();
      ctx.strokeStyle = '#b9bdca';
      ctx.lineWidth = 1;
      ctx.stroke();
      const color = RED_SUITS.has(card.suit) ? '#c0392b' : '#1a2233';
      ctx.fillStyle = color;
      // Corner rank and small suit.
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillText(RANK_LABEL[card.rank], x + 6, y + 5);
      suitPath(ctx, card.suit, x + 12, y + 32, 6);
      ctx.fill();
      // Center suit.
      suitPath(ctx, card.suit, x + CARD_W / 2, y + CARD_H / 2 + 8, 15);
      ctx.fill();
    }

    function drawCard(ctx, g, card, x, y) {
      // Slide-in animation from the shoe (right side), ~200ms, ease-out.
      const p = Math.min(1, (g.time - card.born) / DEAL_ANIM);
      const ease = 1 - Math.pow(1 - p, 3);
      const ax = x + (1 - ease) * 260;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      if (card.faceDown && !g.holeRevealed) drawCardBack(ctx, ax, y);
      else drawCardFace(ctx, card, ax, y);
      ctx.restore();
    }

    function handX(n, i) {
      const total = (n - 1) * SPACING + CARD_W;
      return (W - total) / 2 + i * SPACING;
    }

    function drawFelt(ctx) {
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      // Vignette.
      const grad = ctx.createRadialGradient(
        W / 2, H / 2, H * 0.25,
        W / 2, H / 2, H * 0.85,
      );
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      // Table edge line separating the dealer zone.
      ctx.strokeStyle = 'rgba(245, 197, 66, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(24, 300);
      ctx.lineTo(W - 24, 300);
      ctx.stroke();
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.fillStyle = '#f5c542';
      ctx.fillText(tk('chips') + '  ' + g.chips, 18, 26);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fb3d1';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.fillText('#' + g.round, W - 18, 26);
    }

    function drawButton(ctx, g, x, y, w, hh, label, action, enabled) {
      const hover =
        enabled &&
        g.pointer &&
        g.pointer.x >= x && g.pointer.x <= x + w &&
        g.pointer.y >= y && g.pointer.y <= y + hh;
      roundRect(ctx, x, y, w, hh, 9);
      ctx.fillStyle = !enabled
        ? 'rgba(255, 255, 255, 0.06)'
        : hover
          ? 'rgba(245, 197, 66, 0.35)'
          : 'rgba(245, 197, 66, 0.16)';
      ctx.fill();
      ctx.strokeStyle = enabled ? 'rgba(245, 197, 66, 0.7)' : 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = enabled ? (hover ? '#fff3d6' : '#f5c542') : 'rgba(255, 255, 255, 0.3)';
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + hh / 2 + 1);
      if (enabled) g.buttons.push({ x, y, w, h: hh, action });
    }

    function drawButtons(ctx, g) {
      g.buttons = [];
      const BH = 46;
      if (g.state === 'player') {
        const bw = 120;
        const gap = 24;
        const x0 = (W - (bw * 3 + gap * 2)) / 2;
        const y = 540;
        drawButton(ctx, g, x0, y, bw, BH, 'H', 'hit', true);
        drawButton(ctx, g, x0 + bw + gap, y, bw, BH, 'S', 'stand', true);
        drawButton(ctx, g, x0 + 2 * (bw + gap), y, bw, BH, 'D', 'double', canDouble(g));
      } else if (g.state === 'menu' || g.state === 'result') {
        if (g.chips >= BET || g.state === 'menu') {
          const bw = 230;
          drawButton(ctx, g, (W - bw) / 2, 470, bw, BH, touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), 'deal', g.chips >= BET);
        }
      }
    }

    function drawResult(ctx, g) {
      if (g.state !== 'result' || !g.result) return;
      const cy = 300;
      ctx.fillStyle = 'rgba(4, 10, 8, 0.72)';
      ctx.fillRect(0, cy - 60, W, 120);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.result === 'win' || g.result === 'bj') {
        ctx.fillStyle = '#7dff9b';
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillText(tk('youWin') + (g.result === 'bj' ? '  3:2' : '  1:1'), W / 2, cy - 14);
      }
      // Numeric delta line for every outcome (locale-neutral).
      const delta =
        g.result === 'win' ? g.bet :
        g.result === 'bj' ? Math.round(g.bet * 1.5) :
        g.result === 'push' ? 0 :
        -g.bet;
      ctx.fillStyle = delta >= 0 ? '#f5c542' : '#ff7a7a';
      ctx.font = 'bold 18px "Courier New", Courier, monospace';
      const sign = delta > 0 ? '+' : delta < 0 ? '-' : '±';
      ctx.fillText(
        tk('chips') + '  ' + sign + Math.abs(delta),
        W / 2,
        cy + 24,
      );
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 10, 8, 0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f5c542';
      ctx.font = 'bold 34px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, 220);
      ctx.fillStyle = '#c8d6cc';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 280);
      if (blinkOn(g)) {
        ctx.fillStyle = '#7dff9b';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 330);
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 10, 8, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 32px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, 210);
      ctx.fillStyle = '#f5c542';
      ctx.font = 'bold 20px "Courier New", Courier, monospace';
      ctx.fillText(tk('chips') + '  0', W / 2, 268);
      ctx.fillStyle = '#c8d6cc';
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.fillText('#' + g.round, W / 2, 306);
      if (blinkOn(g)) {
        ctx.fillStyle = '#7dff9b';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 370);
      }
    }

    function draw(ctx, g) {
      drawFelt(ctx);
      drawHUD(ctx, g);
      // Dealer hand (top), hole card hidden until the dealer turn.
      for (let i = 0; i < g.d.length; i++) {
        drawCard(ctx, g, g.d[i], handX(g.d.length, i), DEALER_Y);
      }
      // Player hand (bottom).
      for (let i = 0; i < g.p.length; i++) {
        drawCard(ctx, g, g.p[i], handX(g.p.length, i), PLAYER_Y);
      }
      drawButtons(ctx, g);
      drawResult(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile with two fanned cards and an amber
    // "21" glyph.
    // ------------------------------------------------------------------
    function BlackjackIcon(props) {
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
          stroke: 'rgba(245, 166, 35, 0.45)',
          strokeWidth: 2,
        }),
        // Back card, fanned left.
        h('g', { transform: 'rotate(-14 26 34)' },
          h('rect', {
            x: 14,
            y: 16,
            width: 26,
            height: 36,
            rx: 3,
            fill: '#1a2233',
            stroke: 'rgba(245, 166, 35, 0.5)',
            strokeWidth: 1.5,
          }),
        ),
        // Front card, fanned right.
        h('g', { transform: 'rotate(10 40 34)' },
          h('rect', {
            x: 26,
            y: 16,
            width: 26,
            height: 36,
            rx: 3,
            fill: '#f2f3f7',
            stroke: '#b9bdca',
            strokeWidth: 1.5,
          }),
          h('circle', { cx: 39, cy: 28, r: 4, fill: '#c0392b' }),
        ),
        // Amber "21" glyph.
        h('text', {
          x: 44,
          y: 56,
          textAnchor: 'middle',
          fontFamily: 'Courier New, Courier, monospace',
          fontWeight: 'bold',
          fontSize: 15,
          fill: '#f5a623',
        }, '21'),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function BlackjackGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Gameover
      // taps now restart (they used to be ignored — no button is
      // drawn there — leaving touch users stuck).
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

        // Pointer input: buttons live in logical canvas coordinates.
        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        };
        const onPointerMove = (e) => {
          g.pointer = toLogical(e);
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          g.pointer = p;
          if (g.state === 'gameover') {
            // Wave convention: a tap on the gameover screen starts
            // a new session (no button is drawn there, and it used
            // to be ignored, so touch users could not restart).
            newSession(g);
            return;
          }
          for (const b of g.buttons) {
            if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
              if (b.action === 'hit') hit(g);
              else if (b.action === 'stand') stand(g);
              else if (b.action === 'double') doubleDown(g);
              else if (b.action === 'deal') deal(g);
              break;
            }
          }
        };
        const onPointerLeave = () => {
          g.pointer = null;
        };

        // Keyboard input: H/S/D play, R restarts the session, Enter or
        // Space deals / restarts. Game keys are preventDefault'ed so the
        // page never scrolls while playing.
        const GAME_KEYS = new Set(['KeyH', 'KeyS', 'KeyD', 'KeyR', 'Enter', 'Space']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            newSession(g);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') {
            primary(g);
            return;
          }
          if (e.code === 'KeyH') hit(g);
          else if (e.code === 'KeyS') stand(g);
          else if (e.code === 'KeyD') doubleDown(g);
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
            update(g, STEP);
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
          // Panel not laid out yet; a fallback keeps the first frames at
          // 1:1 logical scale until the observer fires.
          vw = W + 16;
          vh = H + 16;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        canvas.style.touchAction = 'none';
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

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
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              display: 'block',
              background: '#123524',
              borderRadius: 4,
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
          'blackjack: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 85,
              locale: NS,
              label: () => t('panel.label'),
            },
            BlackjackIcon,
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
            BlackjackGame,
          ),
        );
      },
    };
  },
});