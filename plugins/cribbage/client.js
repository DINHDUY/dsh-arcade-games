// Cribbage — a client panel plugin: a simplified solo Cribbage card game
// (you vs. a CPU opponent, first to 121 points) presented as a native
// Harness Web UI panel. Everything (game loop, rendering, input) runs in
// the browser; the host side of this bundle is a stub. Left-nav entry
// (sidebar.panellist, order 94) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/cribbage',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'cribbage.panel';
    const PANEL_ID = 'cribbage';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share an identical key
    // set; every user-visible string goes through tk().
    const DICTS = {
      en: {
        'panel.label': 'Cribbage',
        title: 'Cribbage',
        controls: 'Click cards to select · Space or ▶ to play · G to go · R to restart',
        controlsTouch: 'Tap cards to select · Tap ▶ to play · Tap ■ to go · Tap to restart',
        score: 'SCORE',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS SPACE TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '克里比奇',
        title: '克里比奇',
        controls: '点击选牌 · 空格或 ▶ 出牌 · G 过牌 · R 重新开始',
        controlsTouch: '点按选牌 · 点按 ▶ 出牌 · 点按 ■ 过牌 · 点击重开',
        score: '得分',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按空格键开始',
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
    // Touch support: card-select taps, the ▶/■ button taps and
    // menu/over taps (start/restart) already existed; the wave adds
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

    // ------------------------------------------------------------------
    // Board geometry: one fixed 900x620 logical canvas, letterboxed into
    // the panel wrapper.
    // ------------------------------------------------------------------
    const W = 900;
    const H = 620;
    const WIN_SCORE = 121;
    const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const CARD_W = 58;
    const CARD_H = 82;
    const HAND_Y = 500;
    const HAND_X = 70;
    const HAND_GAP = 62;
    const BTN_PLAY = { x: 660, y: 520, w: 80, h: 48 };
    const BTN_GO = { x: 760, y: 520, w: 80, h: 48 };

    const cardVal = (c) => (c.r > 10 ? 10 : c.r);

    function buildDeck() {
      const d = [];
      for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) d.push({ r, s });
      for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = d[i];
        d[i] = d[j];
        d[j] = t;
      }
      return d;
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    // States: menu | select (choose 2 crib cards) | play (pegging)
    //         | score (hand/crib tally) | over (someone reached 121).
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu',
        frame: 0,
        handNo: 1,
        pegYou: 0,
        pegCpu: 0,
        winner: null,
        deck: [],
        you: [],
        cpu: [],
        youCrib: [],
        cpuCrib: [],
        youHand: null, // the 4 cards you will score with
        cpuHand: null,
        starter: null,
        selected: [],
        total: 0, // running pegging total (0..31)
        round: [], // cards played since the last reset
        goCount: 0,
        goBy: null,
        turn: 'you',
        cpuTimer: 0,
        scoreTimer: 0,
        scores: null,
        pressed: { start: false, go: false },
      };
    }

    function newHand(g) {
      g.deck = buildDeck();
      g.you = g.deck.splice(0, 6);
      g.cpu = g.deck.splice(0, 6);
      g.youCrib = [];
      g.cpuCrib = [];
      g.youHand = null;
      g.cpuHand = null;
      g.starter = null;
      g.selected = [];
      g.total = 0;
      g.round = [];
      g.goCount = 0;
      g.goBy = null;
      g.scores = null;
      g.turn = g.handNo % 2 === 1 ? 'you' : 'cpu';
      g.cpuTimer = 36;
      g.state = 'select';
    }

    function resetAll(g) {
      g.pegYou = 0;
      g.pegCpu = 0;
      g.handNo = 1;
      g.winner = null;
      newHand(g);
    }

    function confirmCrib(g) {
      if (g.state !== 'select' || g.selected.length !== 2) return;
      for (const c of g.selected) {
        const i = g.you.indexOf(c);
        if (i >= 0) g.you.splice(i, 1);
      }
      g.youCrib = g.selected.slice();
      g.selected = [];
      // CPU auto-chooses 2 cards for its crib.
      const idxs = [];
      while (idxs.length < 2) {
        const i = Math.floor(Math.random() * g.cpu.length);
        if (idxs.indexOf(i) < 0) idxs.push(i);
      }
      g.cpuCrib = idxs.map((i) => g.cpu[i]);
      for (const i of idxs.sort((a, b) => b - a)) g.cpu.splice(i, 1);
      g.starter = g.deck.shift();
      g.youHand = g.you.slice();
      g.cpuHand = g.cpu.slice();
      g.state = 'play';
      g.cpuTimer = 36;
    }

    // Length of the unbroken consecutive-rank run ending at the last card.
    function runLenEnding(list) {
      if (!list.length) return 0;
      let r = list[list.length - 1].r;
      let n = 1;
      for (let i = list.length - 2; i >= 0; i--) {
        if (list[i].r === r - 1) {
          n++;
          r = list[i].r;
        } else break;
      }
      return n;
    }

    function playCard(g, who, card) {
      if (g.state !== 'play' || g.turn !== who) return;
      const hand = who === 'you' ? g.you : g.cpu;
      const idx = hand.indexOf(card);
      if (idx < 0) return;
      const v = cardVal(card);
      if (g.total + v > 31) return;
      let pts = 0;
      // Pairs / triples / quads against the tail of the current run.
      let k = 0;
      for (let i = g.round.length - 1; i >= 0 && g.round[i].r === card.r; i--) k++;
      if (k === 1) pts += 2;
      else if (k === 2) pts += 6;
      else if (k >= 3) pts += 12;
      // Runs of 3+ consecutive ranks score +1 per extending card.
      const before = runLenEnding(g.round);
      g.round.push(card);
      const after = runLenEnding(g.round);
      if (after >= 3 && after > before) pts += 1;
      hand.splice(idx, 1);
      g.total += v;
      if (g.total === 31) {
        pts += 2;
        g.total = 0;
        g.round = [];
        g.goCount = 0;
      } else if (g.total === 15 && hand.length === 0) {
        pts += 2; // last card of the hand at exactly 15
      }
      if (who === 'you') g.pegYou += pts;
      else g.pegCpu += pts;
      g.turn = who === 'you' ? 'cpu' : 'you';
      g.cpuTimer = 36;
      checkHandEnd(g);
    }

    function doGo(g, who) {
      if (g.state !== 'play') return;
      g.goCount++;
      if (g.goCount === 1) {
        g.goBy = who;
        g.turn = who === 'you' ? 'cpu' : 'you';
        g.cpuTimer = 36;
      } else {
        // Both players went: the first go-er scores 1.
        if (g.goBy === 'you') g.pegYou += 1;
        else g.pegCpu += 1;
        g.total = 0;
        g.round = [];
        g.goCount = 0;
        g.turn = g.goBy;
        g.cpuTimer = 36;
      }
      checkHandEnd(g);
    }

    function checkHandEnd(g) {
      if (g.state === 'play' && g.you.length === 0 && g.cpu.length === 0) endHand(g);
    }

    // CPU pegging: pick the highest card that keeps the total <= 31,
    // otherwise go.
    function cpuPlay(g) {
      const cands = g.cpu.filter((c) => cardVal(c) <= 31 - g.total);
      if (!cands.length) {
        doGo(g, 'cpu');
        return;
      }
      let best = cands[0];
      for (const c of cands) if (cardVal(c) > cardVal(best)) best = c;
      playCard(g, 'cpu', best);
    }

    // ------------------------------------------------------------------
    // Hand / crib scoring: 15s, pairs+, runs, nobs. Flushes skipped.
    // ------------------------------------------------------------------
    function combosFifteen(cards) {
      let pts = 0;
      const n = cards.length;
      for (let m = 1; m < 1 << n; m++) {
        let s = 0;
        for (let i = 0; i < n; i++) if (m & (1 << i)) s += cardVal(cards[i]);
        if (s === 15) pts += 2;
      }
      return pts;
    }

    function pairPoints(cards) {
      const cnt = {};
      let pts = 0;
      for (const c of cards) cnt[c.r] = (cnt[c.r] || 0) + 1;
      for (const k in cnt) {
        const n = cnt[k];
        pts += ((n * (n - 1)) / 2) * 2;
      }
      return pts;
    }

    function runPoints(cards) {
      const set = new Set(cards.map((c) => c.r));
      if (set.has(1)) set.add(14);
      const rs = Array.from(set).sort((a, b) => a - b);
      let best = 1;
      let cur = 1;
      for (let i = 1; i < rs.length; i++) {
        cur = rs[i] === rs[i - 1] + 1 ? cur + 1 : 1;
        if (cur > best) best = cur;
      }
      return best >= 3 ? best : 0;
    }

    function nobsPoints(cards, starter) {
      return cards.some((c) => c.r === 11 && c.s === starter.s) ? 1 : 0;
    }

    function handPoints(hand, starter) {
      const all = hand.concat([starter]);
      return (
        combosFifteen(all) +
        pairPoints(all) +
        runPoints(all) +
        nobsPoints(hand, starter)
      );
    }

    function endHand(g) {
      const yh = handPoints(g.youHand, g.starter);
      const yc = handPoints(g.youCrib, g.starter);
      const ch = handPoints(g.cpuHand, g.starter);
      const cc = handPoints(g.cpuCrib, g.starter);
      g.pegYou += yh + yc;
      g.pegCpu += ch + cc;
      g.scores = { yh, yc, ch, cc };
      g.state = 'score';
      g.scoreTimer = 300;
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'menu') {
        if (g.pressed.start) newHand(g);
      } else if (g.state === 'select') {
        if (g.pressed.start) confirmCrib(g);
      } else if (g.state === 'play') {
        if (g.pressed.start && g.selected.length === 1) {
          const card = g.selected[0];
          g.selected = [];
          playCard(g, 'you', card);
        } else if (g.pressed.go) {
          doGo(g, 'you');
        }
        g.selected = g.selected.filter((c) => g.you.indexOf(c) >= 0);
        if (g.state === 'play') {
          const cur = g.turn === 'you' ? g.you : g.cpu;
          if (cur.length === 0) {
            doGo(g, g.turn);
          } else if (g.turn === 'cpu') {
            g.cpuTimer--;
            if (g.cpuTimer <= 0) cpuPlay(g);
          }
        }
      } else if (g.state === 'score') {
        g.scoreTimer--;
        if (g.scoreTimer <= 0) {
          if (g.pegYou >= WIN_SCORE) {
            g.winner = 'you';
            g.state = 'over';
          } else if (g.pegCpu >= WIN_SCORE) {
            g.winner = 'cpu';
            g.state = 'over';
          } else {
            g.handNo++;
            newHand(g);
          }
        }
      } else if (g.state === 'over') {
        if (g.pressed.start) resetAll(g);
      }
      g.pressed.start = false;
      g.pressed.go = false;
    }

    // ------------------------------------------------------------------
    // Rendering (pure Canvas 2D).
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

    function drawSuit(ctx, s, cx, cy, sz) {
      ctx.beginPath();
      if (s === 0) {
        // Heart.
        ctx.moveTo(cx, cy + sz * 0.4);
        ctx.bezierCurveTo(cx - sz * 0.65, cy + sz * 0.02, cx - sz * 0.5, cy - sz * 0.45, cx, cy - sz * 0.12);
        ctx.bezierCurveTo(cx + sz * 0.5, cy - sz * 0.45, cx + sz * 0.65, cy + sz * 0.02, cx, cy + sz * 0.4);
        ctx.closePath();
        ctx.fillStyle = '#c0392b';
        ctx.fill();
      } else if (s === 1) {
        // Diamond.
        ctx.moveTo(cx, cy - sz * 0.45);
        ctx.lineTo(cx + sz * 0.32, cy);
        ctx.lineTo(cx, cy + sz * 0.45);
        ctx.lineTo(cx - sz * 0.32, cy);
        ctx.closePath();
        ctx.fillStyle = '#c0392b';
        ctx.fill();
      } else if (s === 2) {
        // Spade.
        ctx.moveTo(cx, cy - sz * 0.45);
        ctx.bezierCurveTo(cx + sz * 0.55, cy - sz * 0.05, cx + sz * 0.42, cy + sz * 0.24, cx, cy + sz * 0.1);
        ctx.bezierCurveTo(cx - sz * 0.42, cy + sz * 0.24, cx - sz * 0.55, cy - sz * 0.05, cx, cy - sz * 0.45);
        ctx.closePath();
        ctx.fillStyle = '#1a2233';
        ctx.fill();
        ctx.fillRect(cx - sz * 0.06, cy + sz * 0.08, sz * 0.12, sz * 0.32);
      } else {
        // Club.
        ctx.fillStyle = '#1a2233';
        ctx.arc(cx, cy - sz * 0.2, sz * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - sz * 0.22, cy + sz * 0.1, sz * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + sz * 0.22, cy + sz * 0.1, sz * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - sz * 0.06, cy + sz * 0.08, sz * 0.12, sz * 0.34);
      }
    }

    function drawCardFace(ctx, x, y, w, h, card) {
      ctx.fillStyle = '#f5f2e8';
      rr(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1;
      rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 6);
      ctx.stroke();
      ctx.fillStyle = card.s === 0 || card.s === 1 ? '#c0392b' : '#1a2233';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(RANK_LABELS[card.r - 1], x + 5, y + 4);
      drawSuit(ctx, card.s, x + w / 2, y + h * 0.62, w * 0.5);
    }

    function drawCardBack(ctx, x, y, w, h) {
      ctx.fillStyle = '#7a2434';
      rr(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1;
      rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 6);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      rr(ctx, x + 4, y + 4, w - 8, h - 8, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + h * 0.3);
      ctx.lineTo(x + w / 2 + w * 0.18, y + h / 2);
      ctx.lineTo(x + w / 2, y + h * 0.7);
      ctx.lineTo(x + w / 2 - w * 0.18, y + h / 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fill();
    }

    const holeX = (p) => 90 + (p / 121) * 720;

    function drawPeg(ctx, x, y, color) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 7, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      rr(ctx, x - 4, y - 24, 8, 25, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y - 24, 4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBoard(ctx, g) {
      // Dark wood board with grooves.
      ctx.fillStyle = '#3a2a1a';
      rr(ctx, 50, 150, 800, 150, 14);
      ctx.fill();
      ctx.strokeStyle = '#241708';
      ctx.lineWidth = 3;
      rr(ctx, 50, 150, 800, 150, 14);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 2;
      for (const ry of [195, 255]) {
        ctx.beginPath();
        ctx.moveTo(70, ry);
        ctx.lineTo(830, ry);
        ctx.stroke();
      }
      // Holes every 10 points.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      for (let p = 0; p <= 120; p += 10) {
        const x = holeX(p);
        ctx.beginPath();
        ctx.arc(x, 195, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, 255, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Pegs.
      drawPeg(ctx, holeX(Math.min(g.pegCpu, WIN_SCORE)), 195, '#2ab7a9');
      drawPeg(ctx, holeX(Math.min(g.pegYou, WIN_SCORE)), 255, '#f0a832');
      // Score labels + running pegging total.
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9adcd4';
      ctx.fillText(tk('score') + ': ' + g.pegCpu, 70, 170);
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(tk('score') + ': ' + g.pegYou, 70, 283);
      if (g.state === 'play' || g.state === 'score') {
        ctx.textAlign = 'center';
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillStyle = '#ffd98a';
        ctx.fillText(String(g.total), 450, 226);
      }
    }

    function drawTop(ctx, g) {
      // CPU hand, face-down.
      for (let i = 0; i < g.cpu.length; i++) drawCardBack(ctx, 150 + i * 46, 18, 44, 62);
      // CPU crib tray, face-down.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      rr(ctx, 686, 12, 128, 76, 8);
      ctx.fill();
      drawCardBack(ctx, 698, 19, 44, 62);
      drawCardBack(ctx, 754, 19, 44, 62);
    }

    function drawMiddle(ctx, g) {
      // Starter slot (face-up once flipped).
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      rr(ctx, 300, 330, CARD_W, CARD_H, 6);
      ctx.stroke();
      if (g.starter) drawCardFace(ctx, 300, 330, CARD_W, CARD_H, g.starter);
      // Your crib (face-up, yours to see).
      for (let i = 0; i < 2; i++) {
        const x = 420 + i * 62;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        rr(ctx, x, 330, CARD_W, CARD_H, 6);
        ctx.stroke();
        if (g.youCrib[i]) drawCardFace(ctx, x, 330, CARD_W, CARD_H, g.youCrib[i]);
      }
    }

    function drawButton(ctx, b, glyph, stroke) {
      ctx.fillStyle = '#232d47';
      rr(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      rr(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, b.x + b.w / 2, b.y + b.h / 2 + 1);
    }

    function drawHand(ctx, g) {
      for (let i = 0; i < g.you.length; i++) {
        const sel = g.selected.indexOf(g.you[i]) >= 0;
        const x = HAND_X + i * HAND_GAP;
        const y = sel ? HAND_Y - 18 : HAND_Y;
        drawCardFace(ctx, x, y, CARD_W, CARD_H, g.you[i]);
        if (sel) {
          ctx.strokeStyle = '#f0a832';
          ctx.lineWidth = 3;
          rr(ctx, x - 2.5, y - 2.5, CARD_W + 5, CARD_H + 5, 8);
          ctx.stroke();
        }
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.85)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd98a';
      ctx.font = 'bold 40px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, 220);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '14px "Courier New", Courier, monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 290);
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 16px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 360);
      }
    }

    function drawScoreOverlay(ctx, g) {
      if (!g.scores) return;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.88)';
      ctx.fillRect(50, 150, 800, 150);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd98a';
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillText(tk('score'), 450, 172);
      const rows = [
        { y: 212, color: '#f0a832', h: g.scores.yh, c: g.scores.yc, peg: g.pegYou },
        { y: 254, color: '#2ab7a9', h: g.scores.ch, c: g.scores.cc, peg: g.pegCpu },
      ];
      for (const r of rows) {
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(280, r.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 18px "Courier New", Courier, monospace';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(String(r.h), 400, r.y); // hand
        ctx.fillText(String(r.c), 540, r.y); // crib
        ctx.fillStyle = r.color;
        ctx.font = 'bold 15px "Courier New", Courier, monospace';
        ctx.fillText(tk('score') + ': ' + r.peg, 720, r.y);
      }
    }

    function drawOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.88)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const youWon = g.winner === 'you';
      ctx.fillStyle = youWon ? '#8bff5e' : '#ff5560';
      ctx.font = 'bold 38px "Courier New", Courier, monospace';
      ctx.fillText(youWon ? tk('youWin') : tk('gameOver'), W / 2, 230);
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 18px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ': ' + g.pegYou + ' - ' + g.pegCpu, W / 2, 290);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd98a';
        ctx.font = 'bold 15px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 360);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, H);
      drawTop(ctx, g);
      drawBoard(ctx, g);
      drawMiddle(ctx, g);
      if (g.state === 'select' || g.state === 'play') {
        drawHand(ctx, g);
        drawButton(ctx, BTN_PLAY, '\u25B6', '#f0a832');
        if (g.state === 'play') drawButton(ctx, BTN_GO, '\u25A0', '#2ab7a9');
      }
      if (g.state === 'score') drawScoreOverlay(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      if (g.state === 'over') drawOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Input helpers.
    // ------------------------------------------------------------------
    function inRect(x, y, b) {
      return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    }

    function handleTap(g, x, y) {
      if (g.state === 'menu' || g.state === 'over') {
        g.pressed.start = true;
        return;
      }
      if (g.state !== 'select' && g.state !== 'play') return;
      for (let i = g.you.length - 1; i >= 0; i--) {
        const sel = g.selected.indexOf(g.you[i]) >= 0;
        const cx = HAND_X + i * HAND_GAP;
        const cy = sel ? HAND_Y - 18 : HAND_Y;
        if (x >= cx && x <= cx + CARD_W && y >= cy && y <= cy + CARD_H) {
          if (g.state === 'select') {
            const si = g.selected.indexOf(g.you[i]);
            if (si >= 0) g.selected.splice(si, 1);
            else {
              g.selected.push(g.you[i]);
              if (g.selected.length > 2) g.selected.shift();
            }
          } else {
            const si = g.selected.indexOf(g.you[i]);
            g.selected = si >= 0 ? [] : [g.you[i]];
          }
          return;
        }
      }
      if (inRect(x, y, BTN_PLAY)) g.pressed.start = true;
      else if (g.state === 'play' && inRect(x, y, BTN_GO)) g.pressed.go = true;
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a fan of cards around a
    // peg-board groove. Inline SVG only, no external assets.
    // ------------------------------------------------------------------
    function CribbageIcon(props) {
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
        // Peg-board groove.
        h('rect', {
          x: 10,
          y: 34,
          width: 44,
          height: 9,
          rx: 3,
          fill: '#3a2a1a',
          stroke: 'rgba(0, 0, 0, 0.5)',
          strokeWidth: 1,
        }),
        h('circle', { cx: 18, cy: 38.5, r: 2.4, fill: '#f0a832' }),
        h('circle', { cx: 32, cy: 38.5, r: 2.4, fill: '#2ab7a9' }),
        h('circle', { cx: 46, cy: 38.5, r: 2.4, fill: '#f0a832' }),
        // Fan of cards.
        h('rect', {
          x: 13, y: 10, width: 14, height: 21, rx: 2,
          fill: '#f5f2e8', transform: 'rotate(-20 20 20)',
        }),
        h('rect', {
          x: 24, y: 8, width: 14, height: 21, rx: 2,
          fill: '#f5f2e8', transform: 'rotate(-7 31 18)',
        }),
        h('rect', {
          x: 35, y: 8, width: 14, height: 21, rx: 2,
          fill: '#f5f2e8', transform: 'rotate(7 42 18)',
        }),
        h('rect', {
          x: 46, y: 11, width: 13, height: 20, rx: 2,
          fill: '#f5f2e8', transform: 'rotate(20 52 21)',
        }),
        // Suit pips on the fan.
        h('circle', { cx: 20, cy: 16, r: 2.2, fill: '#c0392b' }),
        h('rect', {
          x: 29.6, y: 14.4, width: 4.4, height: 4.4,
          fill: '#1a2233', transform: 'rotate(45 31.8 16.6)',
        }),
        h('circle', { cx: 43, cy: 15, r: 2.2, fill: '#1a2233' }),
        h('circle', { cx: 53, cy: 18, r: 2, fill: '#c0392b' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function CribbageGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Card-select,
      // ▶/■ button and menu/over taps already existed; only wording
      // changes here.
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

        // Keyboard input: Enter/Space start & play, G goes, R restarts.
        // All game keys are preventDefault'ed so the page never scrolls
        // while playing.
        const GAME_KEYS = new Set(['Enter', 'Space', 'KeyG', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyG') g.pressed.go = true;
          else if (e.code === 'KeyR') resetAll(g);
          else g.pressed.start = true;
        };

        // Pointer input: tap cards/buttons; coords mapped to logical space.
        const onPointer = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const x = ((e.clientX - rect.left) / rect.width) * W;
          const y = ((e.clientY - rect.top) / rect.height) * H;
          handleTap(g, x, y);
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
        canvas.addEventListener('pointerdown', onPointer);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointer);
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
              background: '#000',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'pointer',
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
          'cribbage: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 94,
              locale: NS,
              label: () => t('panel.label'),
            },
            CribbageIcon,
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
            CribbageGame,
          ),
        );
      },
    };
  },
});