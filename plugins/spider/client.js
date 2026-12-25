// Spider — a client panel plugin: a canvas Spider Solitaire (one-suit)
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 82) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/spider',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'spider.panel';
    const PANEL_ID = 'spider';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Spider',
        title: 'Spider Solitaire',
        controls: 'Click a run to select, click a pile to move · Click the stock to deal · R: restart',
        controlsTouch: 'Tap a run to select, tap a pile to move · Tap the stock to deal',
        moves: 'MOVES',
        youWin: 'YOU WIN!',
        gameOver: 'NO MORE MOVES',
        pressStart: 'PRESS ENTER TO DEAL',
        pressStartTouch: 'TAP TO DEAL',
      },

      zh: {
        'panel.label': '蜘蛛纸牌',
        title: '蜘蛛纸牌',
        controls: '点击序列选中，点击目标牌堆移动 · 点击牌堆发牌 · R：重新开局',
        controlsTouch: '点按序列选中，点按目标牌堆移动 · 点按牌堆发牌',
        moves: '步数',
        youWin: '你赢了！',
        gameOver: '无路可走',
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
    // Touch support: tap play already works (the game listens for
    // click, which taps fire) and non-playing taps deal a new
    // game. The wave adds wording variants (tap-based hint).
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

    // ---- Layout (logical canvas units) -------------------------------
    const W = 1000;
    const H = 620;
    const CARD_W = 88;
    const CARD_H = 124;
    const GAP = 12;
    const MARGIN = 6;
    const HUD_H = 36;
    const PILE_Y = HUD_H + 12;
    const BOTTOM_RESERVE = 60; // room for stock / foundation row
    const STOCK_X = MARGIN;
    const STOCK_Y = H - CARD_H - 10;
    const MIN_W = 26;
    const MIN_H = 38;
    const MIN_GAP = 4;
    const FOUND_X = W - 10 - (8 * MIN_W + 7 * MIN_GAP);
    const FOUND_Y = H - MIN_H - 10;

    function colX(i) {
      return MARGIN + i * (CARD_W + GAP);
    }

    // ---- Game logic ---------------------------------------------------
    function rankLabel(r) {
      if (r === 1) return 'A';
      if (r === 11) return 'J';
      if (r === 12) return 'Q';
      if (r === 13) return 'K';
      return String(r);
    }

    function newGame() {
      const g = {
        state: 'menu', // menu | playing | win | over
        piles: [],
        stock: [],
        moves: 0,
        completed: 0,
        sel: null, // {pile, idx} or null
        hover: -1,
        frame: 0,
      };
      dealNew(g);
      g.state = 'menu';
      return g;
    }

    function dealNew(g) {
      const deck = [];
      let id = 0;
      for (let set = 0; set < 8; set++) {
        for (let r = 1; r <= 13; r++) {
          deck.push({ r, up: false, id: id++ });
        }
      }
      // Fisher–Yates shuffle.
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = deck[i];
        deck[i] = deck[j];
        deck[j] = t;
      }
      const piles = [];
      let k = 0;
      for (let p = 0; p < 10; p++) {
        const n = p < 4 ? 6 : 5;
        const pile = [];
        for (let c = 0; c < n; c++) {
          const card = deck[k++];
          card.up = c === n - 1; // only top card face-up
          pile.push(card);
        }
        piles.push(pile);
      }
      g.piles = piles;
      g.stock = deck.slice(k); // 50 cards = 5 deals of 10
      g.moves = 0;
      g.completed = 0;
      g.sel = null;
      g.hover = -1;
      g.state = 'playing';
    }

    // Is pile[idx..end] a face-up descending consecutive run?
    function isRun(pile, idx) {
      if (idx < 0 || idx >= pile.length) return false;
      for (let k = idx; k < pile.length; k++) {
        if (!pile[k].up) return false;
        if (k > idx && pile[k - 1].r !== pile[k].r + 1) return false;
      }
      return true;
    }

    // First index of the maximal face-up descending suffix.
    function runStart(pile) {
      if (pile.length === 0) return -1;
      let s = pile.length - 1;
      while (s > 0 && pile[s - 1].up && pile[s - 1].r === pile[s].r + 1) s--;
      return s;
    }

    // Any face-up K→A run at the bottom of a pile?
    function hasFoundationRun(pile) {
      const n = pile.length;
      if (n < 13) return false;
      for (let k = 0; k < 13; k++) {
        const c = pile[n - 13 + k];
        if (!c.up || c.r !== 13 - k) return false;
      }
      return true;
    }

    function removeCompleted(g) {
      let found = true;
      while (found) {
        found = false;
        for (const pile of g.piles) {
          if (hasFoundationRun(pile)) {
            pile.splice(pile.length - 13, 13);
            g.completed++;
            if (pile.length > 0) pile[pile.length - 1].up = true;
            found = true;
          }
        }
      }
    }

    function dealStock(g) {
      if (g.state !== 'playing' || g.stock.length === 0) return;
      for (let p = 0; p < 10 && g.stock.length > 0; p++) {
        const c = g.stock.pop();
        c.up = true;
        g.piles[p].push(c);
      }
      g.sel = null;
      removeCompleted(g);
      checkEnd(g);
    }

    function canDrop(g, target, runTopRank) {
      const pile = g.piles[target];
      if (pile.length === 0) return true;
      return pile[pile.length - 1].r === runTopRank + 1;
    }

    function tryMove(g, target) {
      const sel = g.sel;
      if (!sel || sel.pile === target) return false;
      const src = g.piles[sel.pile];
      if (!canDrop(g, target, src[sel.idx].r)) return false;
      const run = src.splice(sel.idx);
      for (const c of run) g.piles[target].push(c);
      if (src.length > 0) src[src.length - 1].up = true;
      g.moves++;
      g.sel = null;
      removeCompleted(g);
      checkEnd(g);
      return true;
    }

    function hasLegalMove(g) {
      if (g.stock.length > 0) return true;
      for (let i = 0; i < 10; i++) {
        const pile = g.piles[i];
        if (pile.length === 0) continue;
        const rs = runStart(pile);
        for (let s = rs; s < pile.length; s++) {
          const topRank = pile[s].r; // deepest card of the moved group
          for (let j = 0; j < 10; j++) {
            if (j === i) continue;
            if (canDrop(g, j, topRank)) return true;
          }
        }
      }
      return false;
    }

    function checkEnd(g) {
      if (g.state !== 'playing') return;
      if (g.completed === 8) {
        g.state = 'win';
        return;
      }
      if (g.stock.length === 0 && !hasLegalMove(g)) g.state = 'over';
    }

    function fanOffset(len) {
      if (len <= 1) return 0;
      const avail = H - BOTTOM_RESERVE - PILE_Y - CARD_H;
      return Math.min(24, Math.max(10, avail / (len - 1)));
    }

    // ---- Canvas drawing ------------------------------------------------
    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function spadePath(ctx, cx, cy, s) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.bezierCurveTo(
        cx + s * 0.12, cy - s * 0.55,
        cx + s * 0.95, cy - s * 0.25,
        cx + s * 0.95, cy + s * 0.22,
      );
      ctx.bezierCurveTo(
        cx + s * 0.95, cy + s * 0.62,
        cx + s * 0.55, cy + s * 0.8,
        cx + s * 0.14, cy + s * 0.6,
      );
      ctx.lineTo(cx + s * 0.32, cy + s);
      ctx.lineTo(cx - s * 0.32, cy + s);
      ctx.lineTo(cx - s * 0.14, cy + s * 0.6);
      ctx.bezierCurveTo(
        cx - s * 0.55, cy + s * 0.8,
        cx - s * 0.95, cy + s * 0.62,
        cx - s * 0.95, cy + s * 0.22,
      );
      ctx.bezierCurveTo(
        cx - s * 0.95, cy - s * 0.25,
        cx - s * 0.12, cy - s * 0.55,
        cx, cy - s,
      );
      ctx.closePath();
    }

    function drawCardFace(ctx, x, y, card, selected) {
      ctx.save();
      if (selected) {
        ctx.shadowColor = '#ffb63e';
        ctx.shadowBlur = 14;
      }
      roundRect(ctx, x, y, CARD_W, CARD_H, 8);
      ctx.fillStyle = '#f2f3f7';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeStyle = selected ? '#ffb63e' : 'rgba(26, 34, 51, 0.55)';
      ctx.stroke();

      const ink = '#1a2233';
      const label = rankLabel(card.r);
      ctx.fillStyle = ink;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x + 8, y + 7);
      spadePath(ctx, x + CARD_W - 20, y + 16, 7);
      ctx.fill();
      spadePath(ctx, x + CARD_W / 2, y + CARD_H / 2 - 6, 22);
      ctx.fill();
      // Bottom-right corner mark (rotated).
      ctx.translate(x + CARD_W - 8, y + CARD_H - 7);
      ctx.rotate(Math.PI);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    function drawCardBack(ctx, x, y, w, hh, r) {
      roundRect(ctx, x, y, w, hh, r);
      ctx.fillStyle = '#2a3350';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.stroke();
      // Subtle diagonal pattern.
      ctx.save();
      roundRect(ctx, x, y, w, hh, r);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      for (let d = -hh; d < w; d += 8) {
        ctx.moveTo(x + d, y + hh);
        ctx.lineTo(x + d + hh, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, H);

      // HUD strip.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = '#e8ecf5';
      ctx.textAlign = 'left';
      ctx.fillText(tk('moves') + ': ' + g.moves, 12, HUD_H / 2 + 1);
      ctx.textAlign = 'center';
      ctx.fillText(g.completed + '/8', W / 2, HUD_H / 2 + 1);
      // Stock deals remaining as small card-back glyphs, top-right.
      const deals = Math.ceil(g.stock.length / 10);
      for (let i = 0; i < deals; i++) {
        drawCardBack(ctx, W - 16 - (i + 1) * 16, HUD_H / 2 - 11, 12, 22, 3);
      }

      // Piles.
      for (let i = 0; i < 10; i++) {
        const x = colX(i);
        const pile = g.piles[i];
        if (pile.length === 0) {
          roundRect(ctx, x, PILE_Y, CARD_W, CARD_H, 8);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        const off = fanOffset(pile.length);
        for (let k = 0; k < pile.length; k++) {
          const selected =
            g.sel !== null && g.sel.pile === i && k >= g.sel.idx;
          const y = PILE_Y + k * off - (selected ? 6 : 0);
          if (pile[k].up) drawCardFace(ctx, x, y, pile[k], selected);
          else drawCardBack(ctx, x, y, CARD_W, CARD_H, 8);
        }
        // Hover highlight.
        if (g.hover === i && g.state === 'playing') {
          const hgt = pile.length === 0
            ? CARD_H
            : PILE_Y + (pile.length - 1) * off + CARD_H - PILE_Y + 8;
          roundRect(ctx, x - 3, PILE_Y - 3, CARD_W + 6, hgt, 10);
          ctx.strokeStyle = 'rgba(255, 182, 62, 0.35)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Stock stack (bottom-left, clickable).
      if (deals > 0) {
        for (let i = 0; i < Math.min(deals, 3); i++) {
          drawCardBack(
            ctx,
            STOCK_X + i * 3,
            STOCK_Y - i * 3,
            CARD_W,
            CARD_H,
            8,
          );
        }
      } else {
        roundRect(ctx, STOCK_X, STOCK_Y, CARD_W, CARD_H, 8);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Completed-run foundation glyphs (bottom-right).
      for (let i = 0; i < 8; i++) {
        const x = FOUND_X + i * (MIN_W + MIN_GAP);
        roundRect(ctx, x, FOUND_Y, MIN_W, MIN_H, 4);
        if (i < g.completed) {
          ctx.fillStyle = '#f2f3f7';
          ctx.fill();
          ctx.strokeStyle = '#ffb63e';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#ffb63e';
          spadePath(ctx, x + MIN_W / 2, FOUND_Y + MIN_H / 2 - 2, 8);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
          spadePath(ctx, x + MIN_W / 2, FOUND_Y + MIN_H / 2 - 2, 8);
          ctx.stroke();
        }
      }

      // Overlays.
      if (g.state !== 'playing') {
        ctx.fillStyle = 'rgba(8, 11, 22, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        let title;
        if (g.state === 'menu') title = tk('title');
        else if (g.state === 'win') title = tk('youWin');
        else title = tk('gameOver');
        ctx.fillStyle = '#f5a623';
        ctx.font = 'bold 40px system-ui, sans-serif';
        ctx.fillText(title, W / 2, H / 2 - 60);
        if (g.state === 'win' || g.state === 'over') {
          ctx.fillStyle = '#e8ecf5';
          ctx.font = 'bold 20px system-ui, sans-serif';
          ctx.fillText(tk('moves') + ': ' + g.moves, W / 2, H / 2 - 10);
        }
        if (g.state === 'menu') {
          ctx.fillStyle = '#e8ecf5';
          ctx.font = '16px system-ui, sans-serif';
          ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 8);
        }
        // Blinking prompt.
        if (Math.floor(g.frame / 30) % 2 === 0) {
          ctx.fillStyle = '#f5a623';
          ctx.font = 'bold 18px system-ui, sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 44);
        }
      }
    }

    // ---- Sidebar icon ---------------------------------------------------
    function SpiderIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { width: '1.2em', height: '1.2em', verticalAlign: 'middle' },
        },
        h('rect', {
          x: 2, y: 2, width: 60, height: 60, rx: 10,
          fill: '#0b1020', stroke: 'rgba(245, 166, 35, 0.45)', 'stroke-width': 2,
        }),
        h('g', { transform: 'rotate(-14 26 40)' },
          h('rect', { x: 14, y: 22, width: 24, height: 34, rx: 3, fill: '#f2f3f7', stroke: '#1a2233' })),
        h('g', { transform: 'rotate(0 32 40)' },
          h('rect', { x: 20, y: 20, width: 24, height: 34, rx: 3, fill: '#f2f3f7', stroke: '#1a2233' })),
        h('g', { transform: 'rotate(14 38 40)' },
          h('rect', { x: 26, y: 22, width: 24, height: 34, rx: 3, fill: '#f2f3f7', stroke: '#1a2233' })),
        // Spider glyph in amber.
        h('g', { stroke: '#f5a623', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' },
          h('line', { x1: 26, y1: 12, x2: 20, y2: 7 }),
          h('line', { x1: 26, y1: 14, x2: 18, y2: 13 }),
          h('line', { x1: 26, y1: 16, x2: 19, y2: 19 }),
          h('line', { x1: 38, y1: 12, x2: 44, y2: 7 }),
          h('line', { x1: 38, y1: 14, x2: 46, y2: 13 }),
          h('line', { x1: 38, y1: 16, x2: 45, y2: 19 })),
        h('ellipse', { cx: 32, cy: 15, rx: 4.5, ry: 3.6, fill: '#f5a623' }),
        h('circle', { cx: 32, cy: 10.5, r: 2.6, fill: '#f5a623' }),
      );
    }

    // ---- Panel component --------------------------------------------------
    function SpiderGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const gameRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Tap play
      // already works natively (the game listens for click, which
      // taps fire), and non-playing taps deal a new game.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = newGame();
        gameRef.current = g;

        let scale = 1;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;

        function resize() {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (aw === 0 || ah === 0) {
            aw = W; // fallback logical canvas (wide for 10 piles)
            ah = H;
          }
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(aw * dpr));
          canvas.height = Math.max(1, Math.round(ah * dpr));
          canvas.style.width = aw + 'px';
          canvas.style.height = ah + 'px';
        }

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();

        function update() {
          g.frame++;
        }

        function frame(now) {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update();
            acc -= STEP;
            steps++;
          }
          const cssW = canvas.width / dpr;
          const cssH = canvas.height / dpr;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, cssW, cssH);
          // Letterbox centering.
          const ox = (cssW - W * scale) / 2;
          const oy = (cssH - H * scale) / 2;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr);
          draw(ctx, g);
        }
        raf = requestAnimationFrame(frame);

        // Pointer input.
        function toLogical(e) {
          const rect = canvas.getBoundingClientRect();
          const cssW = rect.width;
          const cssH = rect.height;
          const ox = (cssW - W * scale) / 2;
          const oy = (cssH - H * scale) / 2;
          return {
            x: (e.clientX - rect.left - ox) / scale,
            y: (e.clientY - rect.top - oy) / scale,
          };
        }

        function hitPile(x, y) {
          const i = Math.floor((x - MARGIN) / (CARD_W + GAP));
          if (i < 0 || i > 9) return null;
          if (x < colX(i) - 3 || x > colX(i) + CARD_W + 3) return null;
          const pile = g.piles[i];
          if (y < PILE_Y - 4) return null;
          if (pile.length === 0) {
            return y <= PILE_Y + CARD_H + 4 ? { i, idx: -1 } : null;
          }
          const off = fanOffset(pile.length);
          const bottom = PILE_Y + (pile.length - 1) * off + CARD_H + 4;
          if (y > bottom) return null;
          let idx = Math.floor((y - PILE_Y) / off);
          if (idx < 0) idx = 0;
          if (idx > pile.length - 1) idx = pile.length - 1;
          return { i, idx };
        }

        function hitStock(x, y) {
          return (
            x >= STOCK_X - 6 && x <= STOCK_X + CARD_W + 10 &&
            y >= STOCK_Y - 10 && y <= STOCK_Y + CARD_H + 6
          );
        }

        function onClick(e) {
          e.preventDefault();
          const { x, y } = toLogical(e);
          if (g.state !== 'playing') {
            dealNew(g);
            return;
          }
          if (hitStock(x, y)) {
            dealStock(g);
            return;
          }
          const hit = hitPile(x, y);
          if (!hit) {
            g.sel = null;
            return;
          }
          const pile = g.piles[hit.i];
          if (g.sel) {
            if (g.sel.pile === hit.i) {
              g.sel = null; // click selection again → deselect
              return;
            }
            if (tryMove(g, hit.i)) return;
          }
          if (hit.idx >= 0 && isRun(pile, hit.idx)) {
            g.sel = { pile: hit.i, idx: hit.idx };
          } else {
            g.sel = null;
          }
        }

        function onMove(e) {
          const { x, y } = toLogical(e);
          const hit = hitPile(x, y);
          g.hover = hit ? hit.i : -1;
        }

        function onLeave() {
          g.hover = -1;
        }

        canvas.addEventListener('click', onClick);
        canvas.addEventListener('mousemove', onMove);
        canvas.addEventListener('mouseleave', onLeave);

        // Keyboard.
        function onKeyDown(e) {
          const key = e.key;
          if (key === 'r' || key === 'R') {
            e.preventDefault();
            dealNew(g);
            return;
          }
          if (key === 'Enter' || key === ' ') {
            e.preventDefault();
            if (g.state !== 'playing') dealNew(g);
            return;
          }
          if (key === 'Escape') {
            e.preventDefault();
            g.sel = null;
          }
        }
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('click', onClick);
          canvas.removeEventListener('mousemove', onMove);
          canvas.removeEventListener('mouseleave', onLeave);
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
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontWeight: 700,
                fontSize: 15,
                color: 'var(--dsw-alias-label-primary)',
              },
            },
            props.t ? props.t('panel.label') : 'Spider',
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                textAlign: 'right',
              },
            },
            touchUIFlag ? tk('controlsTouch') : (props.t ? props.t('controls') : ''),
          ),
        ),
        h(
          'div',
          {
            ref: wrapRef,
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
            'aria-label': props.t ? props.t('title') : 'Spider Solitaire',
            style: { touchAction: 'none', cursor: 'pointer' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'spider: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 82,
              locale: NS,
              label: () => t('panel.label'),
            },
            SpiderIcon,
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
            SpiderGame,
          ),
        );
      },
    };
  },
});