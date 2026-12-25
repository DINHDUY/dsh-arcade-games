// Solitaire — a client panel plugin: a canvas Klondike Solitaire presented as
// a native Harness Web UI panel. Everything (game logic, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 81) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/solitaire',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'solitaire.panel';
    const PANEL_ID = 'solitaire';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Solitaire',
        title: 'Solitaire',
        controls:
          'Click: select / move · Double-click: send to foundation · R: restart',
        controlsTouch: 'Tap: select / move · Double-tap: send to foundation · Tap to start / restart',
        moves: 'MOVES',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO DEAL A NEW GAME',
        pressStartTouch: 'TAP TO DEAL A NEW GAME',
      },

      zh: {
        'panel.label': '纸牌接龙',
        title: '纸牌接龙',
        controls: '点击：选择 / 移动 · 双击：送入基础堆 · R：重新开始',
        controlsTouch: '点按：选择 / 移动 · 双击：送入基础堆 · 点击开始 / 重开',
        moves: '步数',
        youWin: '你赢了',
        gameOver: '游戏结束',
        pressStart: '按回车键开始新的一局',
        pressStartTouch: '点击开始新的一局',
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
    // sent cards to the foundation) and the wave adds tap-to-
    // start/restart on the menu/win/gameover overlays plus wording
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
    // Geometry (fixed logical canvas, letterbox-scaled to the wrapper).
    // ------------------------------------------------------------------
    const W = 900;
    const H = 640;
    const CW = 80; // card width
    const CH = 112; // card height
    const CR = 8; // card corner radius
    const COL_GAP = 20;
    const COL0 = (W - (7 * CW + 6 * COL_GAP)) / 2; // first column x
    const TOP_Y = 34; // stock / waste / foundation row
    const TY = TOP_Y + CH + 34; // tableau top
    const DOWN_OFF = 12; // fan offset for face-down cards
    const UP_OFF = 28; // fan offset for face-up cards (~28px per spec)

    const colX = (i) => COL0 + i * (CW + COL_GAP);

    // Suits: 0 spade, 1 heart, 2 diamond, 3 club. Ranks 1..13 (A..K).
    const RANK_LABELS = [
      '', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
    ];
    const isRed = (s) => s === 1 || s === 2;
    const RED = '#c0392b';
    const DARK = '#1a2233';

    // ------------------------------------------------------------------
    // Game state helpers (Klondike, draw 1).
    // ------------------------------------------------------------------
    function newDeck() {
      const deck = [];
      for (let s = 0; s < 4; s++) {
        for (let r = 1; r <= 13; r++) deck.push({ r, s, up: false });
      }
      // Fisher-Yates shuffle.
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      return deck;
    }

    function freshGame() {
      const g = {
        state: 'menu', // 'menu' | 'playing' | 'win' | 'gameover'
        stock: [],
        waste: [],
        foundations: [[], [], [], []], // one per suit, build UP from Ace
        tableau: [], // 7 piles; pile i has i cards, top face-up
        sel: null, // { zone: 'tableau'|'waste', pile, idx } | null
        hover: null, // hit-test result under the pointer, or null
        moves: 0,
        frame: 0,
      };
      deal(g);
      return g;
    }

    function deal(g) {
      const deck = newDeck();
      g.stock = deck;
      g.waste = [];
      g.foundations = [[], [], [], []];
      g.tableau = [];
      for (let i = 0; i < 7; i++) {
        const pile = [];
        for (let j = 0; j <= i; j++) {
          const c = g.stock.pop();
          c.up = j === i;
          pile.push(c);
        }
        g.tableau.push(pile);
      }
      g.sel = null;
      g.hover = null;
      g.moves = 0;
    }

    function startGame(g) {
      deal(g);
      g.state = 'playing';
    }

    // Is cards starting at index i a valid descending alternating-color run?
    function validRun(pile, i) {
      for (let j = i; j < pile.length; j++) {
        if (!pile[j].up) return false;
        if (j > i) {
          const prev = pile[j - 1];
          const c = pile[j];
          if (c.r !== prev.r - 1 || isRed(c.s) === isRed(prev.s)) return false;
        }
      }
      return i < pile.length;
    }

    // Can `card` be dropped on tableau pile `p`?
    function canDropTableau(card, p, g) {
      const pile = g.tableau[p];
      if (!pile.length) return card.r === 13; // Kings only on empty piles
      const top = pile[pile.length - 1];
      if (!top.up) return false;
      return top.r === card.r + 1 && isRed(top.s) !== isRed(card.s);
    }

    // Can `card` go on its suit's foundation (build UP from the Ace)?
    function foundationOk(card, g) {
      return card.r === g.foundations[card.s].length + 1;
    }

    function selCards(g) {
      const sel = g.sel;
      if (!sel) return [];
      if (sel.zone === 'tableau') return g.tableau[sel.pile].slice(sel.idx);
      if (sel.zone === 'waste' && g.waste.length) {
        return [g.waste[g.waste.length - 1]];
      }
      return [];
    }

    function flipExposed(g, sel) {
      if (!sel || sel.zone !== 'tableau') return;
      const pile = g.tableau[sel.pile];
      if (pile.length && !pile[pile.length - 1].up) pile[pile.length - 1].up = true;
    }

    function removeSel(g, sel) {
      if (sel.zone === 'tableau') g.tableau[sel.pile].splice(sel.idx);
      else g.waste.pop();
    }

    function foundationsDone(g) {
      let n = 0;
      for (const f of g.foundations) n += f.length;
      return n;
    }

    // Any legal move available? (Used for dead-end detection.)
    function hasLegalMove(g) {
      const w = g.waste[g.waste.length - 1];
      if (w) {
        if (foundationOk(w, g)) return true;
        for (let i = 0; i < 7; i++) if (canDropTableau(w, i, g)) return true;
      }
      for (let i = 0; i < 7; i++) {
        const pile = g.tableau[i];
        for (let j = 0; j < pile.length; j++) {
          if (!pile[j].up || !validRun(pile, j)) continue;
          const c = pile[j];
          if (foundationOk(c, g)) return true;
          for (let k = 0; k < 7; k++) {
            if (k === i) continue;
            if (canDropTableau(c, k, g)) return true;
          }
        }
      }
      return false;
    }

    function afterMove(g) {
      if (foundationsDone(g) === 52) {
        g.state = 'win';
        return;
      }
      // Dead end: stock+waste exhausted (so no recycle possible) and no move.
      if (!g.stock.length && !g.waste.length && !hasLegalMove(g)) {
        g.state = 'gameover';
      }
    }

    function dealOrRecycle(g) {
      if (g.stock.length) {
        const c = g.stock.pop();
        c.up = true;
        g.waste.push(c);
        g.moves++;
      } else if (g.waste.length) {
        // Recycle: waste back to stock, face-down, reversed order.
        while (g.waste.length) {
          const c = g.waste.pop();
          c.up = false;
          g.stock.push(c);
        }
        g.sel = null;
      }
    }

    // Try to move the current selection onto destination `dest`.
    function tryMove(g, dest) {
      const sel = g.sel;
      if (!sel) return false;
      if (dest.zone === 'tableau' && dest.pile === sel.pile) return false;
      const cards = selCards(g);
      if (!cards.length) return false;
      const first = cards[0];

      if (dest.zone === 'tableau' && canDropTableau(first, dest.pile, g)) {
        removeSel(g, sel);
        for (const c of cards) g.tableau[dest.pile].push(c);
        flipExposed(g, sel);
        g.moves++;
        g.sel = null;
        afterMove(g);
        return true;
      }

      if (
        dest.zone === 'foundation' &&
        cards.length === 1 &&
        first.s === dest.pile &&
        foundationOk(first, g)
      ) {
        removeSel(g, sel);
        g.foundations[first.s].push(first);
        flipExposed(g, sel);
        g.moves++;
        g.sel = null;
        afterMove(g);
        return true;
      }
      return false;
    }

    // Double-click: auto-send the top card of a pile to a foundation.
    function autoFoundation(g, hit) {
      let card = null;
      let from = null;
      if (hit.zone === 'tableau') {
        const pile = g.tableau[hit.pile];
        if (hit.idx === pile.length - 1) {
          card = pile[pile.length - 1];
          from = { zone: 'tableau', pile: hit.pile };
        }
      } else if (hit.zone === 'waste' && g.waste.length) {
        card = g.waste[g.waste.length - 1];
        from = { zone: 'waste', pile: 1 };
      }
      if (!card || !foundationOk(card, g)) return false;
      removeSel(g, from);
      g.foundations[card.s].push(card);
      flipExposed(g, from);
      g.moves++;
      g.sel = null;
      afterMove(g);
      return true;
    }

    // ------------------------------------------------------------------
    // Hit testing. Returns { zone, pile, idx } or null.
    // ------------------------------------------------------------------
    function hitTest(g, x, y) {
      if (y >= TOP_Y && y <= TOP_Y + CH) {
        for (let i = 0; i < 7; i++) {
          const x0 = colX(i);
          if (x >= x0 && x <= x0 + CW) {
            if (i === 0) return { zone: 'stock', pile: 0, idx: -1 };
            if (i === 1) {
              return {
                zone: 'waste',
                pile: 1,
                idx: g.waste.length ? g.waste.length - 1 : -1,
              };
            }
            if (i >= 3) return { zone: 'foundation', pile: i - 3, idx: -1 };
            return null; // gap columns 2
          }
        }
      }
      if (y >= TY) {
        for (let i = 0; i < 7; i++) {
          const x0 = colX(i);
          if (x >= x0 && x <= x0 + CW) {
            const pile = g.tableau[i];
            let yy = TY;
            let hit = -1;
            for (let j = 0; j < pile.length; j++) {
              const band = j === pile.length - 1 ? CH : pile[j].up ? UP_OFF : DOWN_OFF;
              if (y >= yy && y < yy + band) hit = j;
              yy += pile[j].up ? UP_OFF : DOWN_OFF;
            }
            if (hit >= 0) return { zone: 'tableau', pile: i, idx: hit };
            if (!pile.length && y >= TY && y <= TY + CH) {
              return { zone: 'tableau', pile: i, idx: -1 };
            }
            return null;
          }
        }
      }
      return null;
    }

    // ------------------------------------------------------------------
    // Pointer handling.
    // ------------------------------------------------------------------
    function handleClick(g, p) {
      const hit = hitTest(g, p.x, p.y);
      if (!hit) {
        g.sel = null;
        return;
      }
      if (hit.zone === 'stock') {
        dealOrRecycle(g);
        return;
      }
      if (hit.zone === 'foundation') {
        if (g.sel && !tryMove(g, hit)) g.sel = null;
        return;
      }
      if (hit.zone === 'waste') {
        if (!g.waste.length) {
          g.sel = null;
          return;
        }
        if (g.sel && g.sel.zone === 'waste') g.sel = null;
        else g.sel = { zone: 'waste', pile: 1, idx: g.waste.length - 1 };
        return;
      }
      // tableau
      const pile = g.tableau[hit.pile];
      if (hit.idx === -1) {
        // empty pile: only a drop target
        if (g.sel && !tryMove(g, hit)) g.sel = null;
        return;
      }
      const card = pile[hit.idx];
      if (!card.up) {
        if (g.sel && !tryMove(g, hit)) g.sel = null;
        return;
      }
      if (g.sel) {
        if (g.sel.zone === 'tableau' && g.sel.pile === hit.pile) {
          g.sel = null; // clicked the same pile again → deselect
          return;
        }
        if (tryMove(g, hit)) return;
        // fall through: select the clicked card instead
      }
      if (validRun(pile, hit.idx)) {
        g.sel = { zone: 'tableau', pile: hit.pile, idx: hit.idx };
      } else {
        g.sel = null;
      }
    }

    // ------------------------------------------------------------------
    // Suit glyph paths (pure canvas paths, no fonts/assets).
    // ------------------------------------------------------------------
    function pathHeart(ctx, x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.32);
      ctx.bezierCurveTo(
        x + s * 0.52, y + s * 0.02,
        x + s * 0.5, y - s * 0.38,
        x, y - s * 0.12,
      );
      ctx.bezierCurveTo(
        x - s * 0.5, y - s * 0.38,
        x - s * 0.52, y + s * 0.02,
        x, y + s * 0.32,
      );
      ctx.closePath();
    }

    function pathDiamond(ctx, x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.45);
      ctx.lineTo(x + s * 0.32, y);
      ctx.lineTo(x, y + s * 0.45);
      ctx.lineTo(x - s * 0.32, y);
      ctx.closePath();
    }

    function pathSpade(ctx, x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.42);
      ctx.bezierCurveTo(x + s * 0.1, y - s * 0.2, x + s * 0.4, y - s * 0.02, x + s * 0.4, y + s * 0.14);
      ctx.bezierCurveTo(x + s * 0.4, y + s * 0.3, x + s * 0.18, y + s * 0.34, x + s * 0.04, y + s * 0.22);
      ctx.lineTo(x + s * 0.12, y + s * 0.42);
      ctx.lineTo(x - s * 0.12, y + s * 0.42);
      ctx.lineTo(x - s * 0.04, y + s * 0.22);
      ctx.bezierCurveTo(x - s * 0.18, y + s * 0.34, x - s * 0.4, y + s * 0.3, x - s * 0.4, y + s * 0.14);
      ctx.bezierCurveTo(x - s * 0.4, y - s * 0.02, x - s * 0.1, y - s * 0.2, x, y - s * 0.42);
      ctx.closePath();
    }

    function pathClub(ctx, x, y, s) {
      ctx.beginPath();
      ctx.arc(x, y - s * 0.2, s * 0.17, 0, Math.PI * 2);
      ctx.arc(x - s * 0.19, y + s * 0.08, s * 0.17, 0, Math.PI * 2);
      ctx.arc(x + s * 0.19, y + s * 0.08, s * 0.17, 0, Math.PI * 2);
      ctx.moveTo(x - s * 0.12, y + s * 0.42);
      ctx.lineTo(x + s * 0.12, y + s * 0.42);
      ctx.lineTo(x, y + s * 0.05);
      ctx.closePath();
    }

    function drawSuit(ctx, suit, x, y, s, color) {
      ctx.fillStyle = color;
      if (suit === 0) pathSpade(ctx, x, y, s);
      else if (suit === 1) pathHeart(ctx, x, y, s);
      else if (suit === 2) pathDiamond(ctx, x, y, s);
      else pathClub(ctx, x, y, s);
      ctx.fill();
    }

    // ------------------------------------------------------------------
    // Card rendering.
    // ------------------------------------------------------------------
    function roundRect(ctx, x, y, w, hgt, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hgt, r);
      ctx.arcTo(x + w, y + hgt, x, y + hgt, r);
      ctx.arcTo(x, y + hgt, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawSlot(ctx, x, y) {
      roundRect(ctx, x, y, CW, CH, CR);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawCardBack(ctx, x, y) {
      roundRect(ctx, x, y, CW, CH, CR);
      ctx.fillStyle = '#2a3350';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // subtle diagonal pattern
      ctx.save();
      roundRect(ctx, x + 2, y + 2, CW - 4, CH - 4, CR - 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      for (let d = -CH; d < CW + CH; d += 9) {
        ctx.beginPath();
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + d + CH, y + CH);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawCardFace(ctx, x, y, card, lift, hovered) {
      const yy = y - (lift ? 6 : 0);
      ctx.save();
      if (lift) {
        ctx.shadowColor = '#f5a623';
        ctx.shadowBlur = 16;
      }
      roundRect(ctx, x, yy, CW, CH, CR);
      ctx.fillStyle = '#f2f3f7';
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = hovered ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.35)';
      ctx.lineWidth = hovered ? 2 : 1;
      roundRect(ctx, x, yy, CW, CH, CR);
      ctx.stroke();

      const color = isRed(card.s) ? RED : DARK;
      ctx.fillStyle = color;
      ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(RANK_LABELS[card.r], x + 7, yy + 6);
      drawSuit(ctx, card.s, x + 13, yy + 32, 13, color);
      drawSuit(ctx, card.s, x + CW / 2, yy + CH / 2 + 8, 46, color);
    }

    function drawCard(ctx, x, y, card, opts) {
      const o = opts || {};
      if (card.up) drawCardFace(ctx, x, y, card, o.lift, o.hovered);
      else drawCardBack(ctx, x, y);
    }

    function cardY(pile, j) {
      let yy = TY;
      for (let k = 0; k < j; k++) yy += pile[k].up ? UP_OFF : DOWN_OFF;
      return yy;
    }

    // ------------------------------------------------------------------
    // Drawing.
    // ------------------------------------------------------------------
    function drawRecycleArrow(ctx, cx, cy) {
      ctx.strokeStyle = 'rgba(160,180,220,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, -Math.PI * 0.9, Math.PI * 0.6);
      ctx.stroke();
      const ax = cx + 17 * Math.cos(Math.PI * 0.6);
      const ay = cy + 17 * Math.sin(Math.PI * 0.6);
      ctx.fillStyle = 'rgba(160,180,220,0.85)';
      ctx.beginPath();
      ctx.moveTo(ax + 8, ay - 2);
      ctx.lineTo(ax - 6, ay - 8);
      ctx.lineTo(ax - 2, ay + 8);
      ctx.closePath();
      ctx.fill();
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, H);

      // HUD: moves top-left, foundation progress top-center.
      ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('moves') + ' ' + g.moves, 12, 16);
      ctx.textAlign = 'center';
      ctx.fillText(foundationsDone(g) + ' / 52', W / 2, 16);

      // Stock (col 0) — draw pile or recycle spot.
      const sx = colX(0);
      if (g.stock.length) {
        drawCardBack(ctx, sx, TOP_Y);
      } else if (g.waste.length) {
        drawSlot(ctx, sx, TOP_Y);
        drawRecycleArrow(ctx, sx + CW / 2, TOP_Y + CH / 2);
      } else {
        drawSlot(ctx, sx, TOP_Y);
      }

      // Waste (col 1) — fan the last few cards.
      const wx = colX(1);
      drawSlot(ctx, wx, TOP_Y);
      const wStart = Math.max(0, g.waste.length - 3);
      const wasteHover = g.hover && g.hover.zone === 'waste' && g.waste.length;
      for (let i = wStart; i < g.waste.length; i++) {
        const c = g.waste[i];
        const ox = (i - wStart) * 7;
        const isTop = i === g.waste.length - 1;
        const selHere =
          g.sel && g.sel.zone === 'waste' && isTop;
        drawCard(ctx, wx + ox, TOP_Y, c, {
          lift: selHere,
          hovered: isTop && wasteHover,
        });
      }

      // Foundations (cols 3..6).
      for (let f = 0; f < 4; f++) {
        const fx = colX(3 + f);
        drawSlot(ctx, fx, TOP_Y);
        const pile = g.foundations[f];
        if (pile.length) {
          const c = pile[pile.length - 1];
          const hov = g.hover && g.hover.zone === 'foundation' && g.hover.pile === f;
          drawCardFace(ctx, fx, TOP_Y, c, false, hov);
        } else {
          // faint suit outline
          ctx.save();
          ctx.globalAlpha = 0.15;
          drawSuit(ctx, f, fx + CW / 2, TOP_Y + CH / 2, 46, '#ffffff');
          ctx.restore();
        }
      }

      // Tableau.
      for (let i = 0; i < 7; i++) {
        const x0 = colX(i);
        const pile = g.tableau[i];
        if (!pile.length) {
          drawSlot(ctx, x0, TY);
          continue;
        }
        for (let j = 0; j < pile.length; j++) {
          const c = pile[j];
          const y = cardY(pile, j);
          const selHere =
            g.sel &&
            g.sel.zone === 'tableau' &&
            g.sel.pile === i &&
            j >= g.sel.idx;
          const hov =
            g.hover &&
            g.hover.zone === 'tableau' &&
            g.hover.pile === i &&
            g.hover.idx === j;
          drawCard(ctx, x0, y, c, { lift: selHere, hovered: hov });
        }
      }

      // Overlays.
      if (g.state !== 'playing') {
        ctx.fillStyle = 'rgba(4,8,18,0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const blink = Math.floor(g.frame / 30) % 2 === 0;
        if (g.state === 'menu') {
          ctx.fillStyle = '#e8ecf5';
          ctx.font = 'bold 42px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('title'), W / 2, H / 2 - 70);
          ctx.fillStyle = '#9fb3d1';
          ctx.font = '16px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 10);
        } else if (g.state === 'win') {
          ctx.fillStyle = '#8bff5e';
          ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('youWin'), W / 2, H / 2 - 60);
          ctx.fillStyle = '#e8ecf5';
          ctx.font = '20px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, H / 2 - 6);
        } else if (g.state === 'gameover') {
          ctx.fillStyle = '#ff6b6b';
          ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('gameOver'), W / 2, H / 2 - 40);
        }
        if (blink) {
          ctx.fillStyle = '#f5a623';
          ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 60);
        }
      }
    }

    // ------------------------------------------------------------------
    // Sidebar icon (inline SVG; no external file references).
    // ------------------------------------------------------------------
    function SolitaireIcon(props) {
      return h(
        'svg',
        { viewBox: '0 0 64 64', 'aria-hidden': true, width: 20, height: 20 },
        h('rect', {
          x: 2, y: 2, width: 60, height: 60, rx: 10,
          fill: '#0b1020', stroke: 'rgba(120, 150, 220, 0.45)', 'stroke-width': 2,
        }),
        h('g', { transform: 'rotate(-14 26 36)' },
          h('rect', {
            x: 14, y: 18, width: 24, height: 34, rx: 3,
            fill: '#f2f3f7', stroke: 'rgba(0,0,0,0.3)',
          }),
          h('path', {
            d: 'M26 42 C 18 36, 17 29, 22 27 C 24.5 26, 26 28, 26 29.5 C 26 28, 27.5 26, 30 27 C 35 29, 34 36, 26 42 Z',
            fill: '#c0392b',
          }),
        ),
        h('g', { transform: 'rotate(10 38 36)' },
          h('rect', {
            x: 26, y: 18, width: 24, height: 34, rx: 3,
            fill: '#f2f3f7', stroke: 'rgba(0,0,0,0.3)',
          }),
          h('path', {
            d: 'M38 25 C 34.5 30, 31.5 32.5, 31.5 35.5 C 31.5 38, 34 39, 36 37.8 L 34.8 42 L 41.2 42 L 40 37.8 C 42 39, 44.5 38, 44.5 35.5 C 44.5 32.5, 41.5 30, 38 25 Z',
            fill: '#1a2233',
          }),
        ),
        h('rect', {
          x: 45, y: 45, width: 13, height: 15, rx: 2,
          fill: 'rgba(255,255,255,0.06)',
          stroke: 'rgba(160,180,220,0.7)', 'stroke-width': 1.5,
        }),
        h('path', { d: 'M51.5 49 L 54.5 52.5 L 51.5 56 L 48.5 52.5 Z', fill: 'rgba(160,180,220,0.8)' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component.
    // ------------------------------------------------------------------
    function SolitaireGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const gameRef = useRef(null);
      const t = props.t;
      // Touch device auto-detection: tap-based wording. Menu /
      // win / gameover taps now deal a new game (they used to be
      // ignored, leaving touch users unable to start or restart).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = freshGame();
        gameRef.current = g;

        let scale = 1;
        let dpr = 1;
        let raf = 0;
        let lastClick = null;

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (!aw || !ah) {
            aw = W; // fallback logical size (wider aspect for card layout)
            ah = H;
          }
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(aw * dpr));
          canvas.height = Math.max(1, Math.round(ah * dpr));
          canvas.style.width = aw + 'px';
          canvas.style.height = ah + 'px';
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') {
            // Wave convention: a tap anywhere on the menu / win /
            // gameover overlay deals a new game (previously these
            // states ignored taps, so touch users could neither
            // start nor restart).
            startGame(g);
            return;
          }
          const p = toLogical(e);
          const now = performance.now();
          const hit = hitTest(g, p.x, p.y);
          // double-click / double-tap detection
          let dbl = false;
          if (
            lastClick &&
            now - lastClick.t < 350 &&
            Math.hypot(p.x - lastClick.x, p.y - lastClick.y) < 12
          ) {
            dbl = true;
          }
          lastClick = { t: now, x: p.x, y: p.y };
          if (dbl && hit && autoFoundation(g, hit)) return;
          handleClick(g, p);
        };
        const onPointerMove = (e) => {
          const p = toLogical(e);
          g.hover = g.state === 'playing' ? hitTest(g, p.x, p.y) : null;
        };
        const onPointerLeave = () => {
          g.hover = null;
        };
        const GAME_KEYS = new Set(['KeyR', 'Enter', 'Space', 'Escape']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g);
          } else if (e.code === 'Escape') {
            g.sel = null;
          } else if (g.state !== 'playing') {
            startGame(g);
          }
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

        // Fixed 60Hz accumulator loop.
        const STEP = 1000 / 60;
        let acc = 0;
        let last = performance.now();
        const tick = (now) => {
          raf = requestAnimationFrame(tick);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            acc -= STEP;
            steps++;
            g.frame++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(tick);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('keydown', onKeyDown);
          gameRef.current = null;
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
            background: 'var(--dsw-alias-bg-layer-1, #0a0f1e)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.12))',
              flex: '0 0 auto',
            },
          },
          h('span', {
            style: {
              fontWeight: 700,
              fontSize: 15,
              color: 'var(--dsw-alias-fg-primary, #e8ecf5)',
            },
          }, t('panel.label')),
          h('span', {
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary, #9fb3d1)',
              textAlign: 'right',
            },
          }, touchUIFlag ? tk('controlsTouch') : tk('controls')),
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
            'aria-label': t('title'),
            style: { touchAction: 'none', display: 'block' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'solitaire: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 81,
              locale: NS,
              label: () => t('panel.label'),
            },
            SolitaireIcon,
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
            SolitaireGame,
          ),
        );
      },
    };
  },
});