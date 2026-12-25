// Hearts — a client panel plugin: the classic trick-taking card game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser on a 2D canvas; the host side of
// this bundle is a stub. Left-nav entry (sidebar.panellist, order 84)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/hearts',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'hearts.panel';
    const PANEL_ID = 'hearts';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Hearts',
        title: 'Hearts',
        controls:
          'Click a card to select, again to play · Keys: ←/→ select, Space play, R restart',
        controlsTouch: 'Tap a card to select, tap again to play · Tap to start / restart',
        score: 'SCORE',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '红心大战',
        title: '红心大战',
        controls: '点击选牌，再点出牌 · 键盘：←/→ 选择，空格出牌，R 重开',
        controlsTouch: '点按选牌，再点出牌 · 点击开始 · 点击重开',
        score: '分数',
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
    // Touch support: card taps already selected/played (tap again
    // to play, tap elsewhere in the hand to play the selection)
    // and the wave adds tap-to-start/restart on the menu/gameover
    // screens plus wording variants. Auto-detected via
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
    // Table geometry: a 760x760 logical canvas. You (amber "S") sit at the
    // bottom, E (teal) right, N (violet) top, W (rose) left.
    // ------------------------------------------------------------------
    const W = 760;
    const H = 760;
    const CX = 380;
    const CY = 330;

    // Suits: 0 clubs, 1 diamonds, 2 hearts, 3 spades. Ranks: 1 (A, low)
    // .. 13 (K). Hearts broken means a heart or the QS has been played.
    const RANK_TEXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const HEART_RED = '#c0392b';
    const SUIT_DARK = '#1a2233';
    const AMBER = '#f0a832';
    const TEAL = '#2dd4bf';
    const VIOLET = '#a78bfa';
    const ROSE = '#fb7185';
    const PLAYER_COLORS = [AMBER, TEAL, VIOLET, ROSE];
    const PLAYER_LETTERS = ['S', 'E', 'N', 'W'];

    // Trick card slots (top-left corner) and slight rotations, one per
    // seat, so each player's card lands in their direction of the table.
    const TRICK_SLOTS = [
      { x: CX - 35, y: CY + 40, rot: 0.05 }, // S (you)
      { x: CX + 62, y: CY - 49, rot: -0.13 }, // E
      { x: CX - 35, y: CY - 140, rot: -0.04 }, // N
      { x: CX - 132, y: CY - 49, rot: 0.13 }, // W
    ];
    const TRICK_CW = 70;
    const TRICK_CH = 98;

    // Your hand fan.
    const HAND_W = 62;
    const HAND_H = 90;
    const HAND_BASE_Y = H - 128;

    // AI delay (~500 ms) and trick-end timing (flash + fade).
    const AI_DELAY = 30; // frames @60Hz
    const TE_FLASH = 36; // ~600 ms winner flash
    const TE_FADE = 20;

    // ------------------------------------------------------------------
    // Deck helpers.
    // ------------------------------------------------------------------
    function makeDeck() {
      const deck = [];
      for (let s = 0; s < 4; s++) {
        for (let r = 1; r <= 13; r++) deck.push({ s, r });
      }
      return deck;
    }

    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
      }
      return a;
    }

    function sortHand(hand) {
      hand.sort((a, b) => a.s - b.s || a.r - b.r);
      return hand;
    }

    function isPointCard(c) {
      return c.s === 2 || (c.s === 3 && c.r === 12);
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | trickend | gameover
        frame: 0,
        hands: [[], [], [], []],
        scores: [0, 0, 0, 0],
        turn: 0,
        leader: 0,
        trick: [], // [{p, card}, ...] in play order
        ledSuit: null,
        heartsBroken: false,
        sel: -1,
        shake: null, // {idx, t} illegal-card red shake
        aiTimer: 0,
        teT: 0, // trick-end countdown (flash then fade)
        trickWinner: -1,
        moonT: 0, // shoot-the-moon golden flash
        gameOverFlag: false,
        youWin: false,
      };
      dealRound(g);
      g.state = 'menu';
      return g;
    }

    // Deal a fresh round of 13 cards each; the 2 of clubs leads. Scores
    // and hearts-broken state are reset (scores are kept across rounds by
    // the caller when a round finishes below 100).
    function dealRound(g) {
      const deck = shuffle(makeDeck());
      for (let p = 0; p < 4; p++) {
        g.hands[p] = sortHand(deck.slice(p * 13, p * 13 + 13));
      }
      g.trick = [];
      g.ledSuit = null;
      g.heartsBroken = false;
      g.sel = -1;
      g.trickWinner = -1;
      g.gameOverFlag = false;
      // Find the holder of the 2 of clubs (suit 0, rank 2).
      let leader = 0;
      for (let p = 0; p < 4; p++) {
        if (g.hands[p].some((c) => c.s === 0 && c.r === 2)) {
          leader = p;
          break;
        }
      }
      g.leader = leader;
      g.turn = leader;
      g.aiTimer = leader !== 0 ? AI_DELAY : 0;
    }

    function newGame(g) {
      g.scores = [0, 0, 0, 0];
      g.moonT = 0;
      g.youWin = false;
      dealRound(g);
      g.state = 'playing';
    }

    // Legality of playing `card` from seat `p`.
    function isLegal(g, p, card) {
      if (!g.ledSuit) {
        // Leading: no hearts and no queen of spades until broken.
        if (card.s === 2) return false;
        if (card.s === 3 && card.r === 12) return false;
        return true;
      }
      const hand = g.hands[p];
      const hasLed = hand.some((c) => c.s === g.ledSuit);
      if (hasLed) return card.s === g.ledSuit;
      return true; // void in the led suit: anything goes
    }

    function playCard(g, p, idx) {
      const card = g.hands[p].splice(idx, 1)[0];
      if (!card) return;
      g.trick.push({ p, card });
      if (!g.ledSuit) g.ledSuit = card.s;
      if (isPointCard(card)) g.heartsBroken = true;
      if (g.trick.length === 4) finishTrick(g);
      else {
        g.turn = (p + 1) % 4;
        g.aiTimer = g.turn !== 0 ? AI_DELAY : 0;
      }
    }

    function trickPoints(trick) {
      let pts = 0;
      for (const t of trick) {
        if (t.card.s === 2) pts += 1;
        if (t.card.s === 3 && t.card.r === 12) pts += 13;
      }
      return pts;
    }

    function finishTrick(g) {
      // Winner: highest card of the led suit; off-suit cards never win.
      let best = g.trick[0];
      for (const t of g.trick) {
        if (t.card.s === g.ledSuit && t.card.r > best.card.r) best = t;
      }
      const w = best.p;
      const pts = trickPoints(g.trick);
      if (pts === 26) {
        // Shoot the moon: all 13 hearts + QS in one trick.
        g.scores[w] -= 26;
        for (let p = 0; p < 4; p++) if (p !== w) g.scores[p] += 26;
        g.moonT = 45;
      } else {
        g.scores[w] += pts;
      }
      g.trickWinner = w;
      g.state = 'trickend';
      g.teT = TE_FLASH + TE_FADE;
      // Game ends when any player reaches 100 points.
      for (let p = 0; p < 4; p++) {
        if (g.scores[p] >= 100) {
          g.gameOverFlag = true;
          break;
        }
      }
      if (g.gameOverFlag) {
        g.youWin =
          g.scores[0] <=
          Math.min(g.scores[1], g.scores[2], g.scores[3]);
      }
    }

    // ------------------------------------------------------------------
    // AI: simple but sane.
    // ------------------------------------------------------------------
    function aiPick(g, p) {
      const hand = g.hands[p];
      const pick = (card) => hand.indexOf(card);
      const byRank = (a, b) => a.r - b.r || a.s - b.s;

      if (!g.ledSuit) {
        // On lead: prefer a low club/diamond; once hearts are broken a
        // low heart is acceptable; never lead hearts or the QS early.
        let cands = hand.filter((c) => c.s === 0 || c.s === 1);
        if (!cands.length && g.heartsBroken) {
          cands = hand.filter((c) => c.s === 2);
          if (!cands.length) {
            cands = hand.filter((c) => !(c.s === 3 && c.r === 12));
          }
        }
        if (!cands.length) cands = hand;
        cands = cands.slice().sort(byRank);
        return pick(cands[0]);
      }

      const follow = hand.filter((c) => c.s === g.ledSuit);
      if (follow.length) {
        // Following: win cheaply only when few points are at stake and
        // the winner is not a point card; otherwise duck with the lowest.
        let bestR = 0;
        for (const t of g.trick) {
          if (t.card.s === g.ledSuit && t.card.r > bestR) bestR = t.card.r;
        }
        const pts = trickPoints(g.trick);
        const above = follow
          .filter((c) => c.r > bestR)
          .sort((a, b) => a.r - b.r);
        if (above.length && pts <= 2 && !isPointCard(above[0])) {
          return pick(above[0]);
        }
        follow.sort(byRank);
        return pick(follow[0]);
      }

      // Void in the led suit: discard the lowest non-heart, non-QS card.
      const safe = hand.filter((c) => !isPointCard(c));
      const pool = (safe.length ? safe : hand).slice().sort(byRank);
      return pick(pool[0]);
    }

    // ------------------------------------------------------------------
    // Fixed 60 Hz simulation step; rendering happens once per frame.
    // ------------------------------------------------------------------
    function update(g) {
      g.frame++;
      if (g.shake) {
        g.shake.t--;
        if (g.shake.t <= 0) g.shake = null;
      }
      if (g.moonT > 0) g.moonT--;

      if (g.state === 'playing') {
        if (g.turn !== 0) {
          g.aiTimer--;
          if (g.aiTimer <= 0) {
            const idx = aiPick(g, g.turn);
            playCard(g, g.turn, idx);
          }
        }
      } else if (g.state === 'trickend') {
        g.teT--;
        if (g.teT <= 0) {
          g.trick = [];
          g.ledSuit = null;
          g.sel = -1;
          if (g.gameOverFlag) {
            g.state = 'gameover';
          } else {
            // All 13 tricks played without reaching 100: deal a fresh
            // round, keeping the running scores.
            if (g.hands[0].length === 0) dealRound(g);
            else {
              g.leader = g.trickWinner;
              g.turn = g.leader;
              g.aiTimer = g.turn !== 0 ? AI_DELAY : 0;
            }
            g.state = 'playing';
          }
        }
      }
    }

    // Human helpers used by input handlers.
    function playSelected(g) {
      if (g.state !== 'playing' || g.turn !== 0) return;
      if (g.sel < 0 || g.sel >= g.hands[0].length) return;
      const card = g.hands[0][g.sel];
      if (!isLegal(g, 0, card)) return;
      g.sel = -1;
      playCard(g, 0, g.hands[0].indexOf(card));
    }

    function moveSel(g, dir) {
      const n = g.hands[0].length;
      if (!n) return;
      if (g.sel < 0) {
        g.sel = dir > 0 ? 0 : n - 1;
        return;
      }
      let i = g.sel;
      for (let k = 0; k < n; k++) {
        i = (i + dir + n) % n;
        if (isLegal(g, 0, g.hands[0][i])) {
          g.sel = i;
          return;
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering helpers.
    // ------------------------------------------------------------------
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

    function heartPath(ctx, cx, cy, s) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.95);
      ctx.bezierCurveTo(cx - s * 1.15, cy + s * 0.15, cx - s * 0.85, cy - s * 0.95, cx, cy - s * 0.35);
      ctx.bezierCurveTo(cx + s * 0.85, cy - s * 0.95, cx + s * 1.15, cy + s * 0.15, cx, cy + s * 0.95);
      ctx.closePath();
    }

    function spadePath(ctx, cx, cy, s) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.95);
      ctx.bezierCurveTo(cx + s * 1.1, cy - s * 0.05, cx + s * 0.85, cy + s * 0.6, cx + s * 0.14, cy + s * 0.52);
      ctx.lineTo(cx + s * 0.42, cy + s * 0.95);
      ctx.lineTo(cx - s * 0.42, cy + s * 0.95);
      ctx.lineTo(cx - s * 0.14, cy + s * 0.52);
      ctx.bezierCurveTo(cx - s * 0.85, cy + s * 0.6, cx - s * 1.1, cy - s * 0.05, cx, cy - s * 0.95);
      ctx.closePath();
    }

    function drawSuit(ctx, suit, cx, cy, s, color) {
      ctx.fillStyle = color;
      if (suit === 2) {
        heartPath(ctx, cx, cy, s);
        ctx.fill();
      } else if (suit === 3) {
        spadePath(ctx, cx, cy, s);
        ctx.fill();
      } else if (suit === 1) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.72, cy);
        ctx.lineTo(cx, cy + s);
        ctx.lineTo(cx - s * 0.72, cy);
        ctx.closePath();
        ctx.fill();
      } else {
        // clubs: three lobes plus a stem
        ctx.beginPath();
        ctx.arc(cx, cy - s * 0.45, s * 0.44, 0, Math.PI * 2);
        ctx.arc(cx - s * 0.5, cy + s * 0.18, s * 0.44, 0, Math.PI * 2);
        ctx.arc(cx + s * 0.5, cy + s * 0.18, s * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.34, cy + s);
        ctx.lineTo(cx + s * 0.34, cy + s);
        ctx.lineTo(cx, cy + s * 0.05);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawCardFace(ctx, card, w, h) {
      const color = card.s === 2 ? HEART_RED : SUIT_DARK;
      rr(ctx, 0, 0, w, h, 6);
      ctx.fillStyle = '#f7f3e6';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Corner index (top-left and mirrored bottom-right).
      ctx.fillStyle = color;
      ctx.font = 'bold ' + (card.r === 10 ? 12 : 14) + 'px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(RANK_TEXT[card.r], 6, 16);
      drawSuit(ctx, card.s, 11, 24, 4.5, color);
      ctx.save();
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
      ctx.fillStyle = color;
      ctx.font = 'bold ' + (card.r === 10 ? 12 : 14) + 'px Georgia, serif';
      ctx.fillText(RANK_TEXT[card.r], 6, 16);
      ctx.restore();
      // Center pip.
      drawSuit(ctx, card.s, w / 2, h * 0.62, w * 0.24, color);
    }

    function drawCardBack(ctx, w, h) {
      rr(ctx, 0, 0, w, h, 6);
      ctx.fillStyle = '#1c2440';
      ctx.fill();
      ctx.strokeStyle = 'rgba(240, 168, 50, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      heartPath(ctx, w / 2, h / 2, Math.min(w, h) * 0.22);
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawCard(ctx, cx, cy, w, h, card, rot, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.translate(cx, cy);
      if (rot) ctx.rotate(rot);
      ctx.translate(-w / 2, -h / 2);
      if (card) drawCardFace(ctx, card, w, h);
      else drawCardBack(ctx, w, h);
      ctx.restore();
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillStyle = AMBER;
      ctx.fillText(tk('score') + ' ' + g.scores[0], 20, 26);
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillStyle = TEAL;
      ctx.fillText('E ' + g.scores[1], 250, 26);
      ctx.fillStyle = VIOLET;
      ctx.fillText('N ' + g.scores[2], 370, 26);
      ctx.fillStyle = ROSE;
      ctx.fillText('W ' + g.scores[3], 490, 26);
      // Hearts-broken indicator: a small red heart outline.
      if (g.heartsBroken) {
        heartPath(ctx, 716, 26, 8);
        ctx.strokeStyle = HEART_RED;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    function drawPiles(ctx, g) {
      // Opponent card-back piles and seat letters.
      const spots = [
        null, // S: the hand speaks for itself
        { x: CX + 168, y: CY - 14, row: true }, // E
        { x: CX - 63, y: 118, row: true }, // N
        { x: 92, y: CY - 14, row: true }, // W
      ];
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let p = 1; p < 4; p++) {
        const count = g.hands[p].length;
        const backs = Math.min(count, 6);
        const spot = spots[p];
        const bw = 20;
        const bh = 28;
        for (let i = 0; i < backs; i++) {
          drawCard(ctx, spot.x + i * (bw + 3) + bw / 2, spot.y + bh / 2, bw, bh, null, 0, 0.9);
        }
        ctx.fillStyle = PLAYER_COLORS[p];
        ctx.fillText(PLAYER_LETTERS[p], spot.x + (backs * (bw + 3)) / 2 - 1, spot.y - 14);
      }
    }

    function drawTrick(ctx, g) {
      if (!g.trick.length) return;
      const flashing = g.state === 'trickend' && g.teT > TE_FADE;
      const alpha =
        g.state === 'trickend' && g.teT < TE_FADE ? Math.max(0, g.teT / TE_FADE) : 1;
      for (const t of g.trick) {
        const slot = TRICK_SLOTS[t.p];
        const cx = slot.x + TRICK_CW / 2;
        const cy = slot.y + TRICK_CH / 2;
        if (flashing && t.p === g.trickWinner) {
          // Amber halo around the trick winner's card.
          ctx.save();
          ctx.globalAlpha = 0.55 + 0.35 * Math.sin(g.frame * 0.4);
          ctx.shadowColor = AMBER;
          ctx.shadowBlur = 22;
          ctx.fillStyle = AMBER;
          rr(ctx, slot.x - 4, slot.y - 4, TRICK_CW + 8, TRICK_CH + 8, 8);
          ctx.fill();
          ctx.restore();
        }
        drawCard(ctx, cx, cy, TRICK_CW, TRICK_CH, t.card, slot.rot, alpha);
      }
    }

    // Hand fan geometry, shared by drawing and hit-testing.
    function handSlot(g, i) {
      const hand = g.hands[0];
      const n = hand.length;
      if (!n) return null;
      const mid = (n - 1) / 2;
      const spacing = Math.min(42, 620 / Math.max(1, n - 1));
      const t = mid === 0 ? 0 : (i - mid) / mid;
      const cx = CX + (i - mid) * spacing;
      const cy = HAND_BASE_Y + HAND_H / 2 + 12 * t * t;
      const rot = t * 0.22;
      const lift = g.sel === i ? 24 : 0;
      return { cx, cy: cy - lift, rot, lift };
    }

    function drawHand(ctx, g) {
      const hand = g.hands[0];
      g._slots = [];
      if (!hand.length) return;
      // Subtle amber strip while it is your turn.
      if (g.state === 'playing' && g.turn === 0) {
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.2 * Math.sin(g.frame * 0.1);
        ctx.fillStyle = AMBER;
        rr(ctx, CX - 200, H - 12, 400, 4, 2);
        ctx.fill();
        ctx.restore();
      }
      for (let i = 0; i < hand.length; i++) {
        const s = handSlot(g, i);
        if (!s) continue;
        g._slots.push({ x: s.cx, y: s.cy, idx: i });
        let ox = 0;
        let shakeTint = false;
        if (g.shake && g.shake.idx === i) {
          ox = Math.sin(g.shake.t * 1.1) * 5;
          shakeTint = true;
        }
        ctx.save();
        if (g.sel === i) {
          ctx.shadowColor = AMBER;
          ctx.shadowBlur = 16;
        }
        ctx.translate(s.cx + ox, s.cy);
        if (s.rot) ctx.rotate(s.rot);
        ctx.translate(-HAND_W / 2, -HAND_H / 2);
        drawCardFace(ctx, hand[i], HAND_W, HAND_H);
        if (shakeTint) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#ff3b3b';
          rr(ctx, 0, 0, HAND_W, HAND_H, 6);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawFelt(ctx) {
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(CX, CY + 40, 160, CX, CY + 40, 560);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Decorative heart above the title.
      heartPath(ctx, CX, 250, 26);
      ctx.fillStyle = HEART_RED;
      ctx.fill();
      ctx.fillStyle = '#f5e9c8';
      ctx.font = 'bold 36px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), CX, 330);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), CX, 385);
      if (blinkOn(g)) {
        ctx.fillStyle = AMBER;
        ctx.font = 'bold 15px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), CX, 450);
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.85)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 32px "Courier New", Courier, monospace';
      ctx.fillStyle = g.youWin ? AMBER : '#ff5560';
      ctx.fillText(g.youWin ? tk('youWin') : tk('gameOver'), CX, 290);
      // Final scores, one colored segment per seat.
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      const parts = [];
      let total = 0;
      for (let p = 0; p < 4; p++) {
        const label = PLAYER_LETTERS[p] + ' ' + g.scores[p];
        const w = ctx.measureText(label).width;
        parts.push({ label, w, color: PLAYER_COLORS[p] });
        total += w + 26;
      }
      total -= 26;
      let x = CX - total / 2;
      ctx.textAlign = 'left';
      for (const part of parts) {
        ctx.fillStyle = part.color;
        ctx.fillText(part.label, x, 350);
        x += part.w + 26;
      }
      ctx.textAlign = 'center';
      if (blinkOn(g)) {
        ctx.fillStyle = AMBER;
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), CX, 420);
      }
    }

    function draw(ctx, g) {
      drawFelt(ctx);
      drawHUD(ctx, g);
      drawPiles(ctx, g);
      drawTrick(ctx, g);
      drawHand(ctx, g);
      // Shoot-the-moon golden flash.
      if (g.moonT > 0) {
        ctx.fillStyle = 'rgba(255, 200, 60, ' + (0.4 * (g.moonT / 45)).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile with a red heart and a queen-of-spades
    // silhouette card.
    // ------------------------------------------------------------------
    function HeartsIcon(props) {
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
          stroke: 'rgba(240, 168, 50, 0.45)',
          strokeWidth: 2,
        }),
        // Queen-of-spades silhouette card.
        h('rect', {
          x: 34,
          y: 18,
          width: 20,
          height: 30,
          rx: 3,
          fill: '#141b30',
          stroke: 'rgba(255, 255, 255, 0.18)',
          strokeWidth: 1.5,
        }),
        h('path', {
          d: 'M44 24 l3 4 h-6 z M40 30 h8 l2 12 h-12 z',
          fill: '#2a3550',
        }),
        h('circle', { cx: 44, cy: 27.5, r: 2.4, fill: '#2a3550' }),
        // Red heart glyph.
        h('path', {
          d: 'M22 48 C13 40 8 33.5 8 26.5 C8 20.5 12.2 17 16.6 17 C19 17 21 18.3 22 20.4 C23 18.3 25 17 27.4 17 C31.8 17 36 20.5 36 26.5 C36 33.5 31 40 22 48 Z',
          fill: '#c0392b',
        }),
        h('circle', {
          cx: 15.5,
          cy: 24,
          r: 2.2,
          fill: 'rgba(255, 255, 255, 0.35)',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function HeartsGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Menu /
      // gameover taps now start/restart (they used to be ignored,
      // leaving touch users unable to start or restart).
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

        // Pointer input: click a hand card to select it, click the
        // selected card (or empty hand-area space) to play it. Illegal
        // cards shake red and are never selectable.
        const onPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'gameover') {
            // Wave convention: a tap on the menu / gameover screen
            // starts or restarts (previously ignored, so touch
            // users could neither start nor restart).
            newGame(g);
            return;
          }
          if (g.state !== 'playing' || g.turn !== 0) return;
          const rect = canvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / scale;
          const y = (e.clientY - rect.top) / scale;
          const slots = g._slots || [];
          // Topmost card first (the fan is drawn left to right).
          for (let i = slots.length - 1; i >= 0; i--) {
            const s = slots[i];
            if (
              x >= s.x - HAND_W / 2 - 4 &&
              x <= s.x + HAND_W / 2 + 4 &&
              y >= s.y - HAND_H / 2 - 6 &&
              y <= s.y + HAND_H / 2 + 6
            ) {
              const card = g.hands[0][s.idx];
              if (!isLegal(g, 0, card)) {
                g.shake = { idx: s.idx, t: 18 };
                return;
              }
              if (g.sel === s.idx) playSelected(g);
              else g.sel = s.idx;
              return;
            }
          }
          // Click elsewhere inside the hand area: play the selection.
          if (y >= HAND_BASE_Y - 30 && g.sel >= 0) playSelected(g);
          else g.sel = -1;
        };

        // Keyboard input: arrows move the selection, Space/Enter plays
        // (or starts/restarts on menus), R restarts anytime. Game keys
        // are preventDefault'ed so the page never scrolls.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'KeyA',
          'KeyD',
          'Space',
          'Enter',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'KeyR') {
            newGame(g);
            return;
          }
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            if (g.state === 'playing') moveSel(g, -1);
            return;
          }
          if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            if (g.state === 'playing') moveSel(g, 1);
            return;
          }
          // Space / Enter.
          if (e.repeat) return;
          if (g.state === 'menu' || g.state === 'gameover') newGame(g);
          else playSelected(g);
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
          vw = W + 16;
          vh = H + 16;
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
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              display: 'block',
              background: '#0e2a1c',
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
          'hearts: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 84,
              locale: NS,
              label: () => t('panel.label'),
            },
            HeartsIcon,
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
            HeartsGame,
          ),
        );
      },
    };
  },
});