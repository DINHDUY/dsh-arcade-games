// Poker Draw — a client panel plugin: five-card draw poker against three
// AI opponents, rendered entirely with Canvas 2D inside the Harness Web
// UI. The host side of this bundle is a stub. Left-nav entry (sidebar.
// panellist, order 93) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/poker-draw',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'poker-draw.panel';
    const PANEL_ID = 'poker-draw';

    // Locale dictionaries (en + zh). The browser locale package falls
    // back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Poker Draw',
        title: 'Poker Draw',
        controls: 'Hold: click cards or 1-5 · Draw: Enter/Space · Restart: R',
        controlsTouch: 'Hold: tap cards or 1-5 · Draw: tap the button · Tap to restart',
        chips: 'CHIPS',
        highCard: 'High Card',
        pair: 'Pair',
        twoPair: 'Two Pair',
        threeKind: 'Three of a Kind',
        straight: 'Straight',
        flush: 'Flush',
        fullHouse: 'Full House',
        quads: 'Four of a Kind',
        straightFlush: 'Straight Flush',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '换牌扑克',
        title: '换牌扑克',
        controls: '保留：点击卡牌或 1-5 · 换牌：回车/空格 · 重开：R',
        controlsTouch: '保留：点按卡牌或 1-5 · 换牌：点按按钮 · 点击重开',
        chips: '筹码',
        highCard: '高牌',
        pair: '一对',
        twoPair: '两对',
        threeKind: '三条',
        straight: '顺子',
        flush: '同花',
        fullHouse: '葫芦',
        quads: '四条',
        straightFlush: '同花顺',
        youWin: '你赢了',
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
    // Touch support: card-hold taps, the draw-button tap and
    // menu/gameover/youwin taps (start/restart) already existed;
    // the wave adds wording variants only. Auto-detected via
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
    // Constants and layout. Logical canvas 900x620, letterboxed by the
    // panel. Player 0 is "you" (amber); 1-3 are AI (teal/violet/rose).
    // ------------------------------------------------------------------
    const W = 900;
    const H = 620;
    const FONT =
      '"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif';

    const MONO = ['Y', 'C1', 'C2', 'C3'];
    const COLORS = ['#f0b43c', '#2fbfae', '#9b6cf0', '#e5628a'];

    // Card geometry.
    const PCW = 76; // your card width
    const PCH = 108; // your card height
    const PGAP = 14;
    const PX0 = 232; // left edge of your five cards
    const PY = 330; // top edge of your cards
    const LIFT = 16; // held-card lift
    const OCW = 40; // opponent card width
    const OCH = 56; // opponent card height
    const OGAP = 8;
    const OPP_CX = [0, 190, 450, 710]; // column centers per player
    const DECK = { x: 852, y: 310 }; // slide-in origin for dealt cards
    const BTN = { x: 350, y: 536, w: 200, h: 46 }; // draw button
    const ANTE = 25;
    const START_CHIPS = 1000;
    const WIN_CHIPS = 2000;

    const HAND_KEYS = [
      'highCard',
      'pair',
      'twoPair',
      'threeKind',
      'straight',
      'flush',
      'fullHouse',
      'quads',
      'straightFlush',
    ];
    const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
    const rankLabel = (r) => RANK_LABEL[r] || String(r);
    const suitColor = (s) => (s === 0 || s === 1 ? '#c0392b' : '#1a2233');

    // ------------------------------------------------------------------
    // Deck, dealing and hand evaluation.
    // ------------------------------------------------------------------
    function createDeck() {
      const d = [];
      for (let s = 0; s < 4; s++) {
        for (let r = 2; r <= 14; r++) d.push({ r, s, anim: -1 });
      }
      for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = d[i];
        d[i] = d[j];
        d[j] = t;
      }
      return d;
    }

    // Evaluate a five-card hand. Returns { cat, tie, score } where score
    // is [category, ...tiebreakers] compared lexicographically.
    function evaluate5(cards) {
      const ranks = cards.map((c) => c.r).sort((a, b) => b - a);
      const flush = cards.every((c) => c.s === cards[0].s);
      const count = {};
      ranks.forEach((r) => {
        count[r] = (count[r] || 0) + 1;
      });
      const groups = Object.keys(count)
        .map((r) => ({ r: +r, n: count[r] }))
        .sort((a, b) => b.n - a.n || b.r - a.r);
      let straightHigh = 0;
      const uniq = Array.from(new Set(ranks)).sort((a, b) => b - a);
      if (uniq.length === 5) {
        if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
        else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2)
          straightHigh = 5; // wheel: A-2-3-4-5
      }
      let cat;
      let tie;
      if (flush && straightHigh) {
        cat = 8;
        tie = [straightHigh];
      } else if (groups[0].n === 4) {
        cat = 7;
        tie = [groups[0].r, groups[1].r];
      } else if (groups[0].n === 3 && groups[1].n === 2) {
        cat = 6;
        tie = [groups[0].r, groups[1].r];
      } else if (flush) {
        cat = 5;
        tie = ranks;
      } else if (straightHigh) {
        cat = 4;
        tie = [straightHigh];
      } else if (groups[0].n === 3) {
        cat = 3;
        tie = [groups[0].r, groups[1].r, groups[2].r];
      } else if (groups[0].n === 2 && groups[1].n === 2) {
        cat = 2;
        tie = [groups[0].r, groups[1].r, groups[2].r];
      } else if (groups[0].n === 2) {
        cat = 1;
        tie = [groups[0].r, groups[1].r, groups[2].r, groups[3].r];
      } else {
        cat = 0;
        tie = ranks;
      }
      return { cat, tie, score: [cat].concat(tie) };
    }

    function cmpScore(a, b) {
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        const d = (a[i] || 0) - (b[i] || 0);
        if (d) return d;
      }
      return 0;
    }

    // AI draw heuristic: keep made hands (draw 0-1), else keep high
    // cards (J+) and draw up to 3. Returns discard indices.
    function aiDiscards(g, p) {
      const hand = g.hands[p];
      const ev = evaluate5(hand);
      const keep = [true, true, true, true, true];
      if (ev.cat === 0) {
        hand.forEach((c, i) => {
          if (c.r < 11) keep[i] = false;
        });
        let out = hand
          .map((c, i) => i)
          .filter((i) => !keep[i])
          .sort((a, b) => hand[a].r - hand[b].r);
        if (out.length > 3) out = out.slice(out.length - 3);
        return out;
      }
      if (ev.cat === 1) {
        // One pair: keep the pair, draw one kicker.
        const pr = ev.tie[0];
        let seen = 0;
        hand.forEach((c, i) => {
          if (c.r === pr && seen < 2) seen++;
          else keep[i] = false;
        });
        const first = keep.indexOf(false);
        return first >= 0 ? [first] : [];
      }
      if (ev.cat === 2) {
        // Two pair: keep all four, draw the kicker.
        const hi = Math.max(ev.tie[0], ev.tie[1]);
        const lo = Math.min(ev.tie[0], ev.tie[1]);
        hand.forEach((c, i) => {
          keep[i] = c.r === hi || c.r === lo;
        });
        const first = keep.indexOf(false);
        return first >= 0 ? [first] : [];
      }
      // Trips or better: stand pat.
      return [];
    }

    // ------------------------------------------------------------------
    // Game state machine.
    // States: menu | dealing | draw | replacing | showdown | gameover |
    // youwin.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu',
        frame: 0,
        time: 0,
        round: 0,
        chips: [START_CHIPS, START_CHIPS, START_CHIPS, START_CHIPS],
        pot: 0,
        deck: [],
        hands: [[], [], [], []],
        dealCount: 0,
        dealTimer: 0,
        holds: [true, true, true, true, true],
        phaseTimer: 0,
        result: null,
      };
    }

    function newRound(g) {
      g.round++;
      for (let p = 1; p < 4; p++) {
        if (g.chips[p] < ANTE) g.chips[p] = START_CHIPS; // AI re-buy
      }
      g.deck = createDeck();
      g.pot = 0;
      for (let p = 0; p < 4; p++) {
        const ante = Math.min(ANTE, g.chips[p]);
        g.chips[p] -= ante;
        g.pot += ante;
      }
      g.hands = [[], [], [], []];
      for (let k = 0; k < 5; k++) {
        for (let p = 0; p < 4; p++) g.hands[p][k] = g.deck.pop();
      }
      g.dealCount = 0;
      g.dealTimer = 0;
      g.holds = [true, true, true, true, true];
      g.result = null;
      g.phaseTimer = 0;
      g.state = 'dealing';
    }

    function newGame(g) {
      g.chips = [START_CHIPS, START_CHIPS, START_CHIPS, START_CHIPS];
      g.round = 0;
      newRound(g);
    }

    function confirmDraw(g) {
      if (g.state !== 'draw') return;
      const discards = [[], [], [], []];
      for (let i = 0; i < 5; i++) if (!g.holds[i]) discards[0].push(i);
      for (let p = 1; p < 4; p++) discards[p] = aiDiscards(g, p);
      for (let p = 0; p < 4; p++) {
        discards[p].forEach((idx, n) => {
          const c = g.deck.pop();
          c.anim = g.time + p * 60 + n * 50;
          g.hands[p][idx] = c;
        });
      }
      g.state = 'replacing';
      g.phaseTimer = 0;
    }

    function settleShowdown(g) {
      const evs = g.hands.map((h) => evaluate5(h));
      let best = evs[0].score;
      evs.forEach((e) => {
        if (cmpScore(e.score, best) > 0) best = e.score;
      });
      const winners = [];
      evs.forEach((e, i) => {
        if (cmpScore(e.score, best) === 0) winners.push(i);
      });
      const share = Math.floor(g.pot / winners.length);
      winners.forEach((w) => {
        g.chips[w] += share;
      });
      g.chips[winners[0]] += g.pot - share * winners.length;
      g.result = { winners, cat: evs[winners[0]].cat };
      g.state = 'showdown';
      g.phaseTimer = 0;
    }

    function proceed(g) {
      if (g.chips[0] <= 0) {
        g.state = 'gameover';
        return;
      }
      if (g.chips[0] >= WIN_CHIPS) {
        g.state = 'youwin';
        return;
      }
      newRound(g);
    }

    // Toggle hold on card i. Held cards lift with an amber glow. The
    // discard cap is 3 per round, so at least two cards must stay held.
    function toggleHold(g, i) {
      if (g.state !== 'draw' || i < 0 || i > 4) return;
      if (g.holds[i]) {
        const held = g.holds.filter(Boolean).length;
        if (held > 2) g.holds[i] = false;
      } else {
        g.holds[i] = true;
      }
    }

    // Fixed 60 Hz simulation tick.
    const STEP = 1000 / 60;
    function update(g) {
      g.frame++;
      g.time += STEP;
      if (g.state === 'dealing') {
        g.dealTimer += STEP;
        while (g.dealTimer >= 200 && g.dealCount < 20) {
          g.dealTimer -= 200;
          const k = Math.floor(g.dealCount / 4);
          const p = g.dealCount % 4;
          g.hands[p][k].anim = g.time;
          g.dealCount++;
        }
        if (g.dealCount >= 20) g.state = 'draw';
      } else if (g.state === 'replacing') {
        g.phaseTimer += STEP;
        if (g.phaseTimer >= 700) settleShowdown(g);
      } else if (g.state === 'showdown') {
        g.phaseTimer += STEP;
        if (g.phaseTimer >= 3200) proceed(g);
      }
    }

    // ------------------------------------------------------------------
    // Rendering helpers.
    // ------------------------------------------------------------------
    const ease = (t) => t * t * (3 - 2 * t);
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function rr(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // Suit glyphs drawn with paths, centered on (cx, cy), half-size sz.
    function suitPath(ctx, s, cx, cy, sz) {
      ctx.beginPath();
      if (s === 0) {
        // Heart
        ctx.moveTo(cx, cy + sz * 0.95);
        ctx.bezierCurveTo(
          cx - sz * 1.5,
          cy - sz * 0.05,
          cx - sz * 0.85,
          cy - sz * 1.15,
          cx,
          cy - sz * 0.4,
        );
        ctx.bezierCurveTo(
          cx + sz * 0.85,
          cy - sz * 1.15,
          cx + sz * 1.5,
          cy - sz * 0.05,
          cx,
          cy + sz * 0.95,
        );
      } else if (s === 1) {
        // Diamond
        ctx.moveTo(cx, cy - sz);
        ctx.lineTo(cx + sz * 0.72, cy);
        ctx.lineTo(cx, cy + sz);
        ctx.lineTo(cx - sz * 0.72, cy);
        ctx.closePath();
      } else if (s === 2) {
        // Spade
        ctx.moveTo(cx, cy - sz);
        ctx.bezierCurveTo(
          cx + sz * 0.35,
          cy - sz * 0.55,
          cx + sz * 1.15,
          cy - sz * 0.2,
          cx + sz * 1.05,
          cy + sz * 0.25,
        );
        ctx.bezierCurveTo(
          cx + sz * 0.98,
          cy + sz * 0.6,
          cx + sz * 0.55,
          cy + sz * 0.68,
          cx + sz * 0.16,
          cy + sz * 0.5,
        );
        ctx.lineTo(cx + sz * 0.24, cy + sz);
        ctx.lineTo(cx - sz * 0.24, cy + sz);
        ctx.lineTo(cx - sz * 0.16, cy + sz * 0.5);
        ctx.bezierCurveTo(
          cx - sz * 0.55,
          cy + sz * 0.68,
          cx - sz * 0.98,
          cy + sz * 0.6,
          cx - sz * 1.05,
          cy + sz * 0.25,
        );
        ctx.bezierCurveTo(
          cx - sz * 1.15,
          cy - sz * 0.2,
          cx - sz * 0.35,
          cy - sz * 0.55,
          cx,
          cy - sz,
        );
        ctx.closePath();
      } else {
        // Club: three lobes plus a stem.
        ctx.arc(cx, cy - sz * 0.45, sz * 0.44, 0, Math.PI * 2);
        ctx.moveTo(cx - sz * 0.5 + sz * 0.44, cy + sz * 0.18);
        ctx.arc(cx - sz * 0.5, cy + sz * 0.18, sz * 0.44, 0, Math.PI * 2);
        ctx.moveTo(cx + sz * 0.5 + sz * 0.44, cy + sz * 0.18);
        ctx.arc(cx + sz * 0.5, cy + sz * 0.18, sz * 0.44, 0, Math.PI * 2);
        ctx.moveTo(cx - sz * 0.26, cy + sz);
        ctx.lineTo(cx + sz * 0.26, cy + sz);
        ctx.lineTo(cx + sz * 0.08, cy + sz * 0.1);
        ctx.lineTo(cx - sz * 0.08, cy + sz * 0.1);
        ctx.closePath();
      }
    }

    function drawChip(ctx, x, y, r) {
      ctx.fillStyle = '#f0b43c';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a8751c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 248, 230, 0.9)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawCard(ctx, x, y, w, hgt, card, faceDown, opts) {
      const o = opts || {};
      ctx.save();
      if (o.glow) {
        ctx.shadowColor = 'rgba(240, 180, 60, 0.85)';
        ctx.shadowBlur = 16;
      }
      rr(ctx, x, y, w, hgt, Math.max(3, w * 0.09));
      if (faceDown) {
        ctx.fillStyle = '#1d3a5f';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#0f2036';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        rr(ctx, x + 3, y + 3, w - 6, hgt - 6, Math.max(2, w * 0.06));
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Center diamond motif.
        ctx.fillStyle = 'rgba(240, 180, 60, 0.35)';
        suitPath(ctx, 1, x + w / 2, y + hgt / 2, w * 0.16);
        ctx.fill();
      } else {
        ctx.fillStyle = '#f7f5ee';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#b9b4a4';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        const color = suitColor(card.s);
        ctx.fillStyle = color;
        ctx.font = 'bold ' + Math.round(w * 0.27) + 'px ' + FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(rankLabel(card.r), x + w * 0.09, y + hgt * 0.05);
        ctx.fillStyle = color;
        suitPath(ctx, card.s, x + w / 2, y + hgt * 0.6, w * 0.3);
        ctx.fill();
      }
      if (o.ring) {
        rr(ctx, x - 2.5, y - 2.5, w + 5, hgt + 5, Math.max(4, w * 0.11));
        ctx.strokeStyle = '#ffd97a';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    function cardProgress(g, card) {
      if (card.anim < 0) return 0;
      return Math.min(1, Math.max(0, (g.time - card.anim) / 200));
    }

    // Draw one card sliding in from the deck position.
    function drawCardAnimated(g, ctx, x, y, w, hgt, card, faceDown, opts) {
      const p = cardProgress(g, card);
      if (p <= 0) return;
      const e = ease(p);
      const cx = x + w / 2;
      const cy = y + hgt / 2;
      const ox = (DECK.x - cx) * (1 - e);
      const oy = (DECK.y - cy) * (1 - e);
      const o = Object.assign({}, opts || {});
      if (o.lift) o.lift = o.lift * e;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * e;
      drawCard(ctx, x + ox, y + oy - (o.lift || 0), w, hgt, card, faceDown, o);
      ctx.restore();
    }

    function drawDeckStack(ctx) {
      for (let i = 2; i >= 0; i--) {
        rr(ctx, DECK.x - 16 + i * 2, DECK.y - 22 + i * 2, 32, 44, 3);
        ctx.fillStyle = '#1d3a5f';
        ctx.fill();
        ctx.strokeStyle = '#0f2036';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // ------------------------------------------------------------------
    // Scene rendering.
    // ------------------------------------------------------------------
    function drawFelt(ctx) {
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(W / 2, H / 2, 180, W / 2, H / 2, 640);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(240, 180, 60, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, W - 12, H - 12);
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      // Left: your chips + the ante.
      drawChip(ctx, 26, 26, 8);
      ctx.font = '600 14px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eef7';
      ctx.fillText(tk('chips') + ' ' + g.chips[0], 40, 27);
      drawChip(ctx, 216, 26, 7);
      ctx.fillText(String(ANTE), 228, 27);
      // Right: round number (locale-neutral digits + chip glyph).
      const txt = String(g.round);
      ctx.textAlign = 'right';
      ctx.fillText(txt, W - 18, 27);
      const tw = ctx.measureText(txt).width;
      drawChip(ctx, W - 18 - tw - 14, 26, 7);
      // Center: pot.
      const potTxt = String(g.pot);
      ctx.textAlign = 'center';
      ctx.fillText(potTxt, W / 2 + 12, 27);
      drawChip(ctx, W / 2 + 12 - ctx.measureText(potTxt).width / 2 - 14, 26, 7);
    }

    function drawOpponents(ctx, g) {
      const revealed = g.state === 'showdown';
      for (let p = 1; p < 4; p++) {
        const cx = OPP_CX[p];
        // Badge + chips.
        ctx.fillStyle = COLORS[p];
        ctx.beginPath();
        ctx.arc(cx - 78, 78, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0b1020';
        ctx.font = 'bold 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(MONO[p], cx - 78, 79);
        ctx.fillStyle = '#dfe8f5';
        ctx.font = '600 12px ' + FONT;
        ctx.textAlign = 'left';
        ctx.fillText(String(g.chips[p]), cx - 60, 79);
        // Five cards, face-down until the showdown.
        const total = OCW * 5 + OGAP * 4;
        const x0 = cx - total / 2;
        const isWinner = revealed && g.result.winners.indexOf(p) >= 0;
        for (let i = 0; i < 5; i++) {
          const card = g.hands[p][i];
          if (!card) continue;
          drawCardAnimated(
            g,
            ctx,
            x0 + i * (OCW + OGAP),
            100,
            OCW,
            OCH,
            card,
            !revealed,
            { ring: isWinner },
          );
        }
        // Hand name under each revealed hand.
        if (revealed) {
          const ev = evaluate5(g.hands[p]);
          ctx.font = '600 12px ' + FONT;
          ctx.textAlign = 'center';
          ctx.fillStyle = isWinner ? '#ffd97a' : '#b9c8bd';
          ctx.fillText(tk(HAND_KEYS[ev.cat]), cx, 176);
        }
      }
    }

    function drawYou(ctx, g) {
      const ev = evaluate5(g.hands[0]);
      const dealing = g.state === 'dealing';
      for (let i = 0; i < 5; i++) {
        const card = g.hands[0][i];
        if (!card) continue;
        const x = PX0 + i * (PCW + PGAP);
        const held = g.holds[i] && g.state === 'draw';
        const isWinner =
          g.state === 'showdown' && g.result.winners.indexOf(0) >= 0;
        drawCardAnimated(g, ctx, x, PY, PCW, PCH, card, false, {
          glow: held,
          lift: held ? LIFT : 0,
          ring: isWinner,
        });
        // Key hint under each card during the draw phase.
        if (g.state === 'draw' && cardProgress(g, card) >= 1) {
          ctx.font = '600 12px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = held ? '#ffd97a' : 'rgba(232, 238, 247, 0.5)';
          ctx.fillText(
            String(i + 1),
            x + PCW / 2,
            PY + PCH + 16 - (held ? LIFT : 0),
          );
        }
      }
      // Hand-name label under your cards.
      if (!dealing && g.dealCount >= 20) {
        ctx.font = 'bold 17px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd97a';
        ctx.fillText(tk(HAND_KEYS[ev.cat]), W / 2, PY + PCH + 48);
      }
    }

    function drawSwapIcon(ctx, cx, cy, r) {
      ctx.strokeStyle = '#4a3208';
      ctx.fillStyle = '#4a3208';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        const a0 = k * Math.PI + 0.5;
        const a1 = k * Math.PI + Math.PI - 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0, a1);
        ctx.stroke();
        // Arrowhead at the arc end.
        const ex = cx + r * Math.cos(a1);
        const ey = cy + r * Math.sin(a1);
        const tang = a1 + Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(ex + 6 * Math.cos(tang), ey + 6 * Math.sin(tang));
        ctx.lineTo(ex + 6 * Math.cos(tang + 2.5), ey + 6 * Math.sin(tang + 2.5));
        ctx.lineTo(ex + 6 * Math.cos(tang - 2.5), ey + 6 * Math.sin(tang - 2.5));
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawDrawButton(ctx, g) {
      const hover = g.hoverBtn;
      rr(ctx, BTN.x, BTN.y, BTN.w, BTN.h, 10);
      ctx.fillStyle = hover ? '#ffc95e' : '#f0b43c';
      ctx.fill();
      ctx.strokeStyle = '#a8751c';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawSwapIcon(ctx, BTN.x + 34, BTN.y + BTN.h / 2, 10);
      // Two small card glyphs suggest "draw replacements".
      for (let i = 0; i < 2; i++) {
        rr(ctx, BTN.x + 66 + i * 26, BTN.y + 10, 18, 26, 3);
        ctx.fillStyle = '#f7f5ee';
        ctx.fill();
        ctx.strokeStyle = '#4a3208';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    function drawShowdownBanner(ctx, g) {
      if (g.state !== 'showdown' || !g.result) return;
      const names = g.result.winners.map((w) => MONO[w]).join(' ');
      const text = names + ' · ' + tk(HAND_KEYS[g.result.cat]);
      ctx.font = 'bold 19px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(text).width;
      rr(ctx, W / 2 - tw / 2 - 16, 228, tw + 32, 34, 8);
      ctx.fillStyle = 'rgba(4, 10, 8, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 217, 122, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffd97a';
      ctx.fillText(text, W / 2, 246);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 10, 8, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd97a';
      ctx.font = 'bold 36px ' + FONT;
      ctx.fillText(tk('title'), W / 2, 210);
      ctx.fillStyle = '#cfe0d8';
      ctx.font = '13px ' + FONT;
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 262);
      if (blinkOn(g)) {
        ctx.fillStyle = '#f0b43c';
        ctx.font = 'bold 16px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 330);
      }
      // Decorative fan of cards.
      const demo = [
        { r: 14, s: 0 },
        { r: 13, s: 1 },
        { r: 12, s: 2 },
        { r: 11, s: 3 },
        { r: 10, s: 0 },
      ];
      demo.forEach((c, i) => {
        ctx.save();
        ctx.translate(W / 2, 470);
        ctx.rotate((i - 2) * 0.22);
        drawCard(ctx, -20, -64, 40, 58, { r: c.r, s: c.s, anim: -1 }, false, {});
        ctx.restore();
      });
    }

    function drawEnd(ctx, g) {
      const win = g.state === 'youwin';
      ctx.fillStyle = 'rgba(4, 10, 8, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = win ? '#ffd97a' : '#ff6b66';
      ctx.font = 'bold 32px ' + FONT;
      ctx.fillText(tk(win ? 'youWin' : 'gameOver'), W / 2, 240);
      drawChip(ctx, W / 2 - ctx.measureText(String(g.chips[0])).width / 2 - 16, 296, 8);
      ctx.fillStyle = '#e8eef7';
      ctx.font = '600 18px ' + FONT;
      ctx.fillText(tk('chips') + ' ' + g.chips[0], W / 2, 297);
      if (blinkOn(g)) {
        ctx.fillStyle = '#f0b43c';
        ctx.font = 'bold 15px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 360);
      }
    }

    function draw(ctx, g) {
      drawFelt(ctx);
      if (g.state === 'menu') {
        drawMenu(ctx, g);
        return;
      }
      drawHUD(ctx, g);
      if (g.state !== 'gameover' && g.state !== 'youwin') {
        drawDeckStack(ctx);
        drawOpponents(ctx, g);
        drawYou(ctx, g);
        drawShowdownBanner(ctx, g);
        if (g.state === 'draw') drawDrawButton(ctx, g);
      }
      if (g.state === 'gameover' || g.state === 'youwin') drawEnd(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile, five fanned cards, amber chip.
    // ------------------------------------------------------------------
    function PokerDrawIcon(props) {
      const size = props && props.size ? props.size : 24;
      const fan = [-32, -16, 0, 16, 32];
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
          stroke: 'rgba(240, 180, 60, 0.45)',
          strokeWidth: 2,
        }),
        fan.map((a, i) =>
          h(
            'g',
            { key: i, transform: 'rotate(' + a + ' 32 46)' },
            h('rect', {
              x: 25,
              y: 20,
              width: 14,
              height: 22,
              rx: 2,
              fill: '#f5f2e8',
              stroke: '#c9c4b4',
              strokeWidth: 1,
            }),
            i === 2
              ? h('path', {
                  d: 'M32 25.5 l3.6 5.2 -3.6 5.2 -3.6 -5.2 z',
                  fill: '#c0392b',
                })
              : null,
          ),
        ),
        h('circle', {
          cx: 47,
          cy: 47,
          r: 9,
          fill: '#f0b43c',
          stroke: '#a8751c',
          strokeWidth: 2,
        }),
        h('circle', {
          cx: 47,
          cy: 47,
          r: 4.5,
          fill: 'none',
          stroke: '#fff8e6',
          strokeWidth: 1.5,
          strokeDasharray: '2 2',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function PokerDrawGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Card-hold,
      // draw-button and menu/gameover/youwin taps already existed;
      // only wording changes here.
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

        // Map a pointer event to logical canvas coordinates.
        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        }
        function inRect(pt, r) {
          return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
        }
        function yourCardRect(i) {
          return {
            x: PX0 + i * (PCW + PGAP) - 2,
            y: PY - LIFT - 6,
            w: PCW + 4,
            h: PCH + LIFT + 14,
          };
        }

        const onPointerDown = (e) => {
          e.preventDefault();
          const pt = toLogical(e);
          if (g.state === 'menu' || g.state === 'gameover' || g.state === 'youwin') {
            newGame(g);
            return;
          }
          if (g.state !== 'draw') return;
          if (inRect(pt, BTN)) {
            confirmDraw(g);
            return;
          }
          for (let i = 0; i < 5; i++) {
            if (inRect(pt, yourCardRect(i))) {
              toggleHold(g, i);
              return;
            }
          }
        };

        const onPointerMove = (e) => {
          if (g.state !== 'draw') {
            canvas.style.cursor = 'default';
            g.hoverBtn = false;
            return;
          }
          const pt = toLogical(e);
          const overBtn = inRect(pt, BTN);
          g.hoverBtn = overBtn;
          const overCard = [0, 1, 2, 3, 4].some((i) => inRect(pt, yourCardRect(i)));
          canvas.style.cursor = overBtn || overCard ? 'pointer' : 'default';
        };

        // Keyboard: Enter/Space start & draw, 1-5 toggle holds, R restarts.
        const GAME_KEYS = new Set([
          'Enter',
          'Space',
          'KeyR',
          'Digit1',
          'Digit2',
          'Digit3',
          'Digit4',
          'Digit5',
          'Numpad1',
          'Numpad2',
          'Numpad3',
          'Numpad4',
          'Numpad5',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            newGame(g);
            return;
          }
          if (e.code === 'Enter' || e.code === 'Space') {
            if (
              g.state === 'menu' ||
              g.state === 'gameover' ||
              g.state === 'youwin'
            )
              newGame(g);
            else if (g.state === 'draw') confirmDraw(g);
            else if (g.state === 'showdown') proceed(g);
            return;
          }
          const m = e.code.match(/(?:Digit|Numpad)([1-5])/);
          if (m) toggleHold(g, +m[1] - 1);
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
          // Panel not laid out yet; fall back to the logical 900x620
          // canvas until the observer fires.
          vw = W + 16;
          vh = H + 16;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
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
              background: '#0d2418',
              borderRadius: 6,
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
          'poker-draw: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 93,
              locale: NS,
              label: () => t('panel.label'),
            },
            PokerDrawIcon,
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
            PokerDrawGame,
          ),
        );
      },
    };
  },
});