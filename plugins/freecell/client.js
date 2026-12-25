// Freecell — a client panel plugin: the classic Microsoft FreeCell
// solitaire presented as a native Harness Web UI panel. Everything
// (game logic, rendering, input) runs in the browser on a 2D canvas;
// the host side of this bundle is a stub. Left-nav entry (sidebar.
// panellist, order 83) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/freecell',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'freecell.panel';
    const PANEL_ID = 'freecell';

    // Locale dictionaries. The browser locale package falls back to
    // `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Freecell',
        'title': 'Freecell',
        'controls': 'Click: select / move · Double-click: to foundation · R: restart · Esc: deselect',
        'controlsTouch': 'Tap: select / move · Double-tap: to foundation · Tap to restart',
        'moves': 'MOVES',
        'youWin': 'YOU WIN',
        'gameOver': 'NO MOVES LEFT',
        'pressStart': 'PRESS ENTER FOR A NEW DEAL',
        'pressStartTouch': 'TAP FOR A NEW DEAL',
      },

      zh: {
        'panel.label': '空当接龙',
        'title': '空当接龙',
        'controls': '点击：选择 / 移动 · 双击：收入基础堆 · R：重新发牌 · Esc：取消选择',
        'controlsTouch': '点按：选择 / 移动 · 双击：收入基础堆 · 点击重开',
        'moves': '步数',
        'youWin': '你赢了',
        'gameOver': '无牌可走',
        'pressStart': '按回车键重新发牌',
        'pressStartTouch': '点击开始新的一局',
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
    // Touch support: card taps already selected/moved (double-tap
    // auto-sent cards to the foundation) and the wave adds
    // tap-to-restart on the win/over overlays plus wording
    // variants. Auto-detected via ontouchstart / maxTouchPoints /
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

    // ------------------------------------------------------------------
    // Board geometry. Logical 900x640 canvas: a 30px HUD strip, a row of
    // 4 free cells (left) and 4 foundations (right), then 8 tableau
    // columns below. Cards are 76x104 with a ~26px fan offset.
    // ------------------------------------------------------------------
    const W = 900;
    const H = 640;
    const HUD_H = 30;
    const CW = 76;
    const CH = 104;
    const CARD_Y = 44; // top of free-cell / foundation row
    const FX0 = 32; // free-cell row x start
    const FGAP = 20; // gap between free cells
    const FOUND_X0 = W - 32 - (4 * CW + 3 * FGAP); // foundations x start
    const TAB_Y = CARD_Y + CH + 26; // top of tableau columns
    const COL_GAP = 30;
    const TAB_X0 = (W - (8 * CW + 7 * COL_GAP)) / 2;
    const TAB_H = H - TAB_Y - 12; // vertical room for a fanned column
    const FAN_MAX = 26;

    // Suits: 0 spades, 1 hearts, 2 diamonds, 3 clubs.
    const SUIT_RED = [false, true, true, false];
    const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'playing', // playing | win | over
        frame: 0,
        'moves': 0,
        tableau: [[], [], [], [], [], [], [], []], // 8 columns, cards {s, r}
        free: [null, null, null, null], // free cells, one card each
        found: [0, 0, 0, 0], // cards placed per foundation suit
        sel: null, // {from:'col'|'free', c?, i}
      };
      deal(g);
      return g;
    }

    function deal(g) {
      // Fisher-Yates shuffle of the 52-card deck.
      const deck = [];
      for (let s = 0; s < 4; s++) {
        for (let r = 1; r <= 13; r++) deck.push({ s, r });
      }
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = deck[i];
        deck[i] = deck[j];
        deck[j] = tmp;
      }
      // Classic Microsoft layout: round-robin, columns 0-3 get 7 cards,
      // columns 4-7 get 6, all face-up.
      g.tableau = [[], [], [], [], [], [], [], []];
      g.free = [null, null, null, null];
      g.found = [0, 0, 0, 0];
      g.moves = 0;
      g.sel = null;
      g.state = 'playing';
      let di = 0;
      for (let k = 0; k < 52; k++) {
        const i = k % 8;
        if (k < 48 || i < 4) g.tableau[i].push(deck[di++]);
      }
    }

    function isRed(card) {
      return SUIT_RED[card.s];
    }

    // A run is a descending sequence of alternating colors.
    function validRun(cards) {
      for (let i = 1; i < cards.length; i++) {
        if (cards[i - 1].r !== cards[i].r + 1) return false;
        if (isRed(cards[i - 1]) === isRed(cards[i])) return false;
      }
      return true;
    }

    function emptyFreeCount(g) {
      let n = 0;
      for (let i = 0; i < 4; i++) if (!g.free[i]) n++;
      return n;
    }

    function emptyColCount(g) {
      let n = 0;
      for (let i = 0; i < 8; i++) if (!g.tableau[i].length) n++;
      return n;
    }

    // Cascade capacity: (1 + empty free cells) x 2^(empty tableau cols).
    // If the move empties its source column, that column no longer
    // counts toward the multiplier.
    function capacity(g, sel) {
      let e = emptyColCount(g);
      if (sel && sel.from === 'col' && g.tableau[sel.c].length === selCards(g, sel).length && e > 0) {
        e--;
      }
      return (1 + emptyFreeCount(g)) * Math.pow(2, e);
    }

    function selCards(g, sel) {
      if (!sel) return [];
      if (sel.from === 'free') {
        const c = g.free[sel.i];
        return c ? [c] : [];
      }
      return g.tableau[sel.c].slice(sel.i);
    }

    function removeSel(g, sel) {
      if (sel.from === 'free') g.free[sel.i] = null;
      else g.tableau[sel.c].splice(sel.i);
    }

    function colAccepts(g, card, col) {
      const t = g.tableau[col];
      if (!t.length) return true; // empty columns accept anything
      const top = t[t.length - 1];
      return top.r === card.r + 1 && isRed(top) !== isRed(card);
    }

    function foundAccepts(card, g) {
      return g.found[card.s] + 1 === card.r; // build up from Ace
    }

    function postMove(g) {
      g.sel = null;
      let placed = 0;
      for (let s = 0; s < 4; s++) placed += g.found[s];
      if (placed === 52) {
        g.state = 'win';
        return;
      }
      if (isStuck(g)) g.state = 'over';
    }

    function tryMoveSelToCol(g, col) {
      const sel = g.sel;
      if (!sel) return false;
      const cards = selCards(g, sel);
      if (!cards.length) return false;
      if (!colAccepts(g, cards[0], col)) return false;
      if (cards.length > capacity(g, sel)) return false;
      removeSel(g, sel);
      for (let i = 0; i < cards.length; i++) g.tableau[col].push(cards[i]);
      g.moves++;
      postMove(g);
      return true;
    }

    function tryMoveSelToFree(g, i) {
      const sel = g.sel;
      if (!sel || g.free[i]) return false;
      const cards = selCards(g, sel);
      if (cards.length !== 1) return false; // free cells hold one card
      removeSel(g, sel);
      g.free[i] = cards[0];
      g.moves++;
      postMove(g);
      return true;
    }

    function tryMoveSelToFound(g, s) {
      const sel = g.sel;
      if (!sel) return false;
      const cards = selCards(g, sel);
      if (cards.length !== 1 || cards[0].s !== s) return false;
      if (!foundAccepts(cards[0], g)) return false;
      removeSel(g, sel);
      g.found[s]++;
      g.moves++;
      postMove(g);
      return true;
    }

    // Double-click auto-send: the clicked card, if it is a column top or
    // a free-cell card, goes to its foundation when legal.
    function autoFoundation(g, hit) {
      let card = null;
      if (hit.kind === 'col') {
        const t = g.tableau[hit.i];
        if (!t.length) return false;
        card = t[t.length - 1];
        if (card && foundAccepts(card, g)) {
          t.pop();
          g.found[card.s]++;
          g.moves++;
          postMove(g);
          return true;
        }
        return false;
      }
      if (hit.kind === 'free') {
        card = g.free[hit.i];
        if (card && foundAccepts(card, g)) {
          g.free[hit.i] = null;
          g.found[card.s]++;
          g.moves++;
          postMove(g);
          return true;
        }
      }
      return false;
    }

    // Stuck detector: enumerate every legal move; if none exists the
    // deal is dead (theoretically rare — every FreeCell deal is
    // winnable — but this keeps the game bug-free).
    function isStuck(g) {
      // Any card that can go to a foundation?
      for (let i = 0; i < 8; i++) {
        const t = g.tableau[i];
        if (t.length && foundAccepts(t[t.length - 1], g)) return false;
      }
      for (let i = 0; i < 4; i++) {
        if (g.free[i] && foundAccepts(g.free[i], g)) return false;
      }
      // Any free cell available for a single tableau top card?
      const hasFree = emptyFreeCount(g) > 0;
      // Any column-to-column or free-to-column move?
      const sources = [];
      for (let i = 0; i < 8; i++) {
        const t = g.tableau[i];
        if (t.length) sources.push({ from: 'col', c: i, cards: t });
      }
      for (let i = 0; i < 4; i++) {
        if (g.free[i]) sources.push({ from: 'free', i, cards: [g.free[i]] });
      }
      for (let si = 0; si < sources.length; si++) {
        const src = sources[si];
        for (let col = 0; col < 8; col++) {
          if (src.from === 'col' && src.c === col) continue;
          if (!colAccepts(g, src.cards[0], col)) continue;
          if (hasFree && src.cards.length === 1) {
            // single card could also go to a free cell
          }
          // capacity check (source column empties if its whole stack moves)
          let e = emptyColCount(g);
          if (src.from === 'col' && src.cards.length === g.tableau[src.c].length && e > 0) e--;
          const cap = (1 + emptyFreeCount(g)) * Math.pow(2, e);
          if (src.cards.length <= cap) return false;
        }
      }
      // Single card to an empty free cell?
      if (hasFree) {
        for (let i = 0; i < 8; i++) {
          const t = g.tableau[i];
          if (t.length) return false;
        }
      }
      // Runs of length >= 2 moved between columns were covered above only
      // for the full-stack source; check partial runs explicitly.
      for (let c = 0; c < 8; c++) {
        const t = g.tableau[c];
        for (let start = 1; start < t.length; start++) {
          const run = t.slice(start);
          if (!validRun(run)) continue;
          for (let col = 0; col < 8; col++) {
            if (col === c) continue;
            if (!colAccepts(g, run[0], col)) continue;
            let e = emptyColCount(g);
            if (run.length === t.length && e > 0) e--;
            const cap = (1 + emptyFreeCount(g)) * Math.pow(2, e);
            if (run.length <= cap) return false;
          }
        }
      }
      // Runs whose source column becomes empty still counted via `e--`.
      return true;
    }

    // Fixed 60 Hz tick; Freecell is turn-based so the tick only advances
    // the blink animation frame.
    function update(g) {
      g.frame++;
    }

    // ------------------------------------------------------------------
    // Rendering.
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

    // Suit glyphs drawn as canvas paths.
    function drawSuit(ctx, suit, cx, cy, s) {
      ctx.beginPath();
      if (suit === 1) {
        // Heart.
        ctx.moveTo(cx, cy + s * 0.32);
        ctx.bezierCurveTo(cx + s * 0.52, cy + s * 0.02, cx + s * 0.38, cy - s * 0.42, cx, cy - s * 0.14);
        ctx.bezierCurveTo(cx - s * 0.38, cy - s * 0.42, cx - s * 0.52, cy + s * 0.02, cx, cy + s * 0.32);
      } else if (suit === 2) {
        // Diamond.
        ctx.moveTo(cx, cy - s * 0.4);
        ctx.lineTo(cx + s * 0.3, cy);
        ctx.lineTo(cx, cy + s * 0.4);
        ctx.lineTo(cx - s * 0.3, cy);
      } else if (suit === 0) {
        // Spade.
        ctx.moveTo(cx, cy - s * 0.38);
        ctx.bezierCurveTo(cx + s * 0.28, cy - s * 0.12, cx + s * 0.42, cy + s * 0.04, cx + s * 0.2, cy + s * 0.18);
        ctx.bezierCurveTo(cx + s * 0.09, cy + s * 0.24, cx + s * 0.04, cy + s * 0.18, cx + s * 0.03, cy + s * 0.12);
        ctx.lineTo(cx + s * 0.12, cy + s * 0.38);
        ctx.lineTo(cx - s * 0.12, cy + s * 0.38);
        ctx.lineTo(cx - s * 0.03, cy + s * 0.12);
        ctx.bezierCurveTo(cx - s * 0.04, cy + s * 0.18, cx - s * 0.09, cy + s * 0.24, cx - s * 0.2, cy + s * 0.18);
        ctx.bezierCurveTo(cx - s * 0.42, cy + s * 0.04, cx - s * 0.28, cy - s * 0.12, cx, cy - s * 0.38);
      } else {
        // Club.
        ctx.arc(cx, cy - s * 0.18, s * 0.17, 0, Math.PI * 2);
        ctx.moveTo(cx - s * 0.2 + s * 0.17, cy + s * 0.1);
        ctx.arc(cx - s * 0.2, cy + s * 0.1, s * 0.17, 0, Math.PI * 2);
        ctx.moveTo(cx + s * 0.2 + s * 0.17, cy + s * 0.1);
        ctx.arc(cx + s * 0.2, cy + s * 0.1, s * 0.17, 0, Math.PI * 2);
      }
      ctx.closePath();
      ctx.fill();
      if (suit === 3) {
        // Club stem.
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.13, cy + s * 0.4);
        ctx.lineTo(cx + s * 0.13, cy + s * 0.4);
        ctx.lineTo(cx + s * 0.03, cy + s * 0.05);
        ctx.lineTo(cx - s * 0.03, cy + s * 0.05);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawCard(ctx, card, x, y, selected) {
      ctx.save();
      if (selected) {
        ctx.shadowColor = 'rgba(245, 166, 35, 0.9)';
        ctx.shadowBlur = 14;
      }
      rr(ctx, x, y, CW, CH, 7);
      ctx.fillStyle = '#f2f3f7';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeStyle = selected ? '#f5a623' : '#b9bfce';
      ctx.stroke();
      const col = isRed(card) ? '#c0392b' : '#1a2233';
      ctx.fillStyle = col;
      // Corner rank + small suit.
      ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(RANKS[card.r], x + 6, y + 12);
      drawSuit(ctx, card.s, x + 12, y + 27, 13);
      // Center glyph.
      drawSuit(ctx, card.s, x + CW / 2, y + CH / 2 + 8, 34);
      ctx.restore();
    }

    function drawSlot(ctx, x, y, kind, suit) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(150, 170, 210, 0.35)';
      ctx.lineWidth = 1.5;
      rr(ctx, x, y, CW, CH, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      if (kind === 'found') {
        ctx.fillStyle = 'rgba(150, 170, 210, 0.16)';
        drawSuit(ctx, suit, x + CW / 2, y + CH / 2 + 4, 40);
      }
      ctx.restore();
    }

    function fanOf(len) {
      if (len <= 1) return 0;
      return Math.min(FAN_MAX, (TAB_H - CH) / (len - 1));
    }

    function colX(i) {
      return TAB_X0 + i * (CW + COL_GAP);
    }

    function drawHUD(ctx, g) {
      let placed = 0;
      for (let s = 0; s < 4; s++) placed += g.found[s];
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('moves') + ' ' + g.moves, 12, HUD_H / 2 + 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(placed + ' / 52', W / 2, HUD_H / 2 + 1);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
    }

    function draw(ctx, g, hover) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);

      // Free cells.
      for (let i = 0; i < 4; i++) {
        const x = FX0 + i * (CW + FGAP);
        if (!g.free[i]) {
          drawSlot(ctx, x, CARD_Y, 'free', 0);
          if (hover && hover.kind === 'free' && hover.i === i) {
            ctx.strokeStyle = 'rgba(126, 200, 255, 0.4)';
            ctx.lineWidth = 1.5;
            rr(ctx, x, CARD_Y, CW, CH, 7);
            ctx.stroke();
          }
        } else {
          const sel = g.sel && g.sel.from === 'free' && g.sel.i === i;
          drawCard(ctx, g.free[i], x, sel ? CARD_Y - 6 : CARD_Y, sel);
        }
      }

      // Foundations.
      for (let s = 0; s < 4; s++) {
        const x = FOUND_X0 + s * (CW + FGAP);
        if (!g.found[s]) {
          drawSlot(ctx, x, CARD_Y, 'found', s);
        } else {
          // Show the top card of each foundation.
          const card = { s, r: g.found[s] };
          drawCard(ctx, card, x, CARD_Y, false);
        }
        if (hover && hover.kind === 'found' && hover.i === s) {
          ctx.strokeStyle = 'rgba(126, 200, 255, 0.4)';
          ctx.lineWidth = 1.5;
          rr(ctx, x, CARD_Y, CW, CH, 7);
          ctx.stroke();
        }
      }

      // Tableau columns.
      for (let i = 0; i < 8; i++) {
        const t = g.tableau[i];
        const x = colX(i);
        if (!t.length) {
          drawSlot(ctx, x, TAB_Y, 'col', 0);
          if (hover && hover.kind === 'col' && hover.i === i) {
            ctx.strokeStyle = 'rgba(126, 200, 255, 0.4)';
            ctx.lineWidth = 1.5;
            rr(ctx, x, TAB_Y, CW, CH, 7);
            ctx.stroke();
          }
          continue;
        }
        const fan = fanOf(t.length);
        const sel = g.sel;
        for (let k = 0; k < t.length; k++) {
          const isSel = sel && sel.from === 'col' && sel.c === i && k >= sel.i;
          const y = TAB_Y + k * fan - (isSel ? 6 : 0);
          drawCard(ctx, t[k], x, y, isSel);
        }
        if (hover && hover.kind === 'col' && hover.i === i && !(sel && sel.from === 'col' && sel.c === i)) {
          const hgt = CH + (t.length - 1) * fan + 6;
          ctx.strokeStyle = 'rgba(126, 200, 255, 0.25)';
          ctx.lineWidth = 1.5;
          rr(ctx, x - 3, TAB_Y - 9, CW + 6, hgt + 9, 8);
          ctx.stroke();
        }
      }
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'win') {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
        ctx.fillText(tk('youWin'), W / 2, H / 2 - 60);
        ctx.font = '14px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, H / 2 - 15);
      } else {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
        ctx.fillText(tk('gameOver'), W / 2, H / 2 - 60);
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 40);
      }
    }

    // ------------------------------------------------------------------
    // Hit testing (logical canvas coordinates).
    // ------------------------------------------------------------------
    function hitTest(g, px, py) {
      // Free cells.
      for (let i = 0; i < 4; i++) {
        const x = FX0 + i * (CW + FGAP);
        if (px >= x && px <= x + CW && py >= CARD_Y && py <= CARD_Y + CH) {
          return { kind: 'free', i, key: 'free' + i };
        }
      }
      // Foundations.
      for (let s = 0; s < 4; s++) {
        const x = FOUND_X0 + s * (CW + FGAP);
        if (px >= x && px <= x + CW && py >= CARD_Y && py <= CARD_Y + CH) {
          return { kind: 'found', i: s, key: 'found' + s };
        }
      }
      // Tableau columns: hit the whole column strip; the clicked card
      // index comes from the fan geometry.
      for (let i = 0; i < 8; i++) {
        const x = colX(i);
        if (px < x - 4 || px > x + CW + 4) continue;
        if (py < TAB_Y - 12) continue;
        const t = g.tableau[i];
        if (!t.length) {
          if (py <= TAB_Y + CH) return { kind: 'col', i, cardIndex: null, key: 'col' + i };
          continue;
        }
        const fan = fanOf(t.length);
        const hgt = CH + (t.length - 1) * fan;
        if (py > TAB_Y + hgt + 6) continue;
        let idx = Math.floor((py - TAB_Y) / fan);
        if (idx >= t.length) idx = t.length - 1;
        if (idx < 0) idx = 0;
        return { kind: 'col', i, cardIndex: idx, key: 'col' + i };
      }
      return null;
    }

    function handleClick(g, hit) {
      if (!hit) {
        g.sel = null;
        return;
      }
      if (hit.kind === 'free') {
        const i = hit.i;
        if (!g.sel) {
          if (g.free[i]) g.sel = { from: 'free', i };
          return;
        }
        if (g.sel.from === 'free' && g.sel.i === i) {
          g.sel = null;
          return;
        }
        if (!g.free[i] && !tryMoveSelToFree(g, i)) g.sel = null;
        return;
      }
      if (hit.kind === 'found') {
        if (!tryMoveSelToFound(g, hit.i)) g.sel = null;
        return;
      }
      // Tableau column.
      const i = hit.i;
      if (hit.cardIndex !== null) {
        if (g.sel && g.sel.from === 'col' && g.sel.c === i) {
          if (hit.cardIndex === g.sel.i) g.sel = null;
          else {
            const run = g.tableau[i].slice(hit.cardIndex);
            g.sel = validRun(run) ? { from: 'col', c: i, i: hit.cardIndex } : null;
          }
          return;
        }
        const run = g.tableau[i].slice(hit.cardIndex);
        if (validRun(run)) g.sel = { from: 'col', c: i, i: hit.cardIndex };
        return;
      }
      // Empty column: destination for the current selection.
      if (g.sel) tryMoveSelToCol(g, i);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile, four free-cell squares, two fanned cards.
    // ------------------------------------------------------------------
    function FreecellIcon(props) {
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
          stroke: 'rgba(126, 200, 255, 0.45)',
          strokeWidth: 2,
        }),
        // Four empty free-cell squares.
        h('rect', { x: 8, y: 9, width: 9, height: 9, rx: 2, fill: 'none', stroke: 'rgba(240, 244, 255, 0.55)', strokeWidth: 1.5 }),
        h('rect', { x: 21, y: 9, width: 9, height: 9, rx: 2, fill: 'none', stroke: 'rgba(240, 244, 255, 0.55)', strokeWidth: 1.5 }),
        h('rect', { x: 34, y: 9, width: 9, height: 9, rx: 2, fill: 'none', stroke: 'rgba(240, 244, 255, 0.55)', strokeWidth: 1.5 }),
        h('rect', { x: 47, y: 9, width: 9, height: 9, rx: 2, fill: 'none', stroke: 'rgba(240, 244, 255, 0.55)', strokeWidth: 1.5 }),
        // Two fanned cards: red behind, black in front.
        h(
          'g',
          { transform: 'rotate(-10 26 42)' },
          h('rect', { x: 15, y: 27, width: 22, height: 30, rx: 3, fill: '#f2f3f7', stroke: '#b9bfce', strokeWidth: 1 }),
          h('path', {
            d: 'M26 44 C21 40 21 34 26 36.5 C31 34 31 40 26 44 Z',
            fill: '#c0392b',
          }),
        ),
        h(
          'g',
          { transform: 'rotate(10 40 42)' },
          h('rect', { x: 29, y: 27, width: 22, height: 30, rx: 3, fill: '#f2f3f7', stroke: '#b9bfce', strokeWidth: 1 }),
          h('path', { d: 'M40 32 L45 39 L40 46 L35 39 Z', fill: '#1a2233' }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function FreecellGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Win/over
      // taps now deal a new game (they used to be ignored, leaving
      // touch users unable to restart).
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

        // Keyboard input: R restarts with a fresh deal; Enter/Space deal
        // a new game on overlays; Escape deselects. Game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const GAME_KEYS = new Set(['KeyR', 'Enter', 'Space', 'Escape']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            deal(g);
          } else if (e.code === 'Escape') {
            g.sel = null;
          } else if (g.state !== 'playing') {
            deal(g);
          }
        };

        // Pointer input: click selects / moves, double-click (or
        // double-tap) auto-sends a card to its foundation.
        let hover = null;
        let lastClick = null;
        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) / scale,
            y: (e.clientY - r.top) / scale,
          };
        }
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') {
            // Wave convention: a tap on the win / gameover overlay
            // deals a new game (previously ignored, so touch users
            // could not restart).
            deal(g);
            return;
          }
          const p = toLogical(e);
          const hit = hitTest(g, p.x, p.y);
          const now = performance.now();
          const isDouble =
            lastClick &&
            now - lastClick.t < 350 &&
            hit &&
            lastClick.key === hit.key &&
            Math.hypot(p.x - lastClick.x, p.y - lastClick.y) < 24;
          lastClick = { t: now, x: p.x, y: p.y, key: hit ? hit.key : null };
          if (isDouble) {
            autoFoundation(g, hit);
            return;
          }
          handleClick(g, hit);
        };
        const onPointerMove = (e) => {
          const p = toLogical(e);
          hover = g.state === 'playing' ? hitTest(g, p.x, p.y) : null;
        };
        const onPointerLeave = () => {
          hover = null;
        };

        // Fixed 60 Hz step with a frame accumulator; rendering happens
        // once per animation frame.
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
          draw(ctx, g, hover);
          if (g.state !== 'playing') drawOverlay(ctx, g);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 940;
          vh = 680;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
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
              background: '#0a0f1e',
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
          'freecell: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 83,
              locale: NS,
              label: () => t('panel.label'),
            },
            FreecellIcon,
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
            FreecellGame,
          ),
        );
      },
    };
  },
});