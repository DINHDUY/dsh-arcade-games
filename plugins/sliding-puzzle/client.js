// Sliding Puzzle — a canvas n-puzzle (3x3 / 4x4 / 5x5) rendered entirely
// in the web client via React.createElement. No DOM game rendering, no
// external assets: everything is drawn with the Canvas 2D API.
window.__ModuleLoader__.load({
  id: '@local/sliding-puzzle',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'sliding-puzzle.panel';
    const PANEL_ID = 'sliding-puzzle';

    // ------------------------------------------------------------------
    // Locale dictionaries. en and zh share an identical key set.
    // ------------------------------------------------------------------
    const DICTS = {
      en: {
        'panel.label': 'Sliding Puzzle',
        title: 'Sliding Puzzle',
        controls:
          'Click / arrows: slide · 1-3: size · Enter: start · R: retry · N: new board',
        controlsTouch: 'Tap: slide · Size buttons: pick size · Tap elsewhere: start',
        moves: 'MOVES',
        time: 'TIME',
        size: 'SIZE',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },
      zh: {
        'panel.label': '滑块拼图',
        title: '滑块拼图',
        controls:
          '点击/方向键：滑动 · 1-3：大小 · 回车：开始 · R：重开 · N：新局',
        controlsTouch: '点击：滑动 · 大小按钮：选择 · 点击其他处：开始',
        moves: '步数',
        time: '时间',
        size: '大小',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: tiles slide on tap and menus advance on tap
    // (pointer events + touchAction none pre-existing; the 120ms
    // slide animation guard drops overlapping taps, so multi-touch
    // needs no ownership gating). The wave adds (a) tap-elsewhere
    // to start on touch (the menu otherwise only picks a size —
    // touch-only addition, mouse keeps Enter), and (b) wording
    // variants. Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation /
    // pointer changes.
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

    // Bound translator, replaced by the plugin entry once locale is ready.
    // tk() keeps drawing code safe even if binding ever fails.
    let T = (key) => key;
    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }
    // Set by the component render when touch UI is active.
    let touchUIFlag = false;

    // ------------------------------------------------------------------
    // Board geometry. Logical canvas is 640x680; a 40px HUD strip sits
    // above the board. Tile size is min(520/size, 150) with 6px gaps.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 680;
    const HUD_H = 40;
    const GAP = 6;
    const STEP = 1000 / 60;
    const SIZES = [3, 4, 5];

    function tileSize(n) {
      return Math.min(520 / n, 150);
    }

    function boardGeom(g) {
      const n = g.size;
      const ts = tileSize(n);
      const bw = n * ts + (n - 1) * GAP;
      const bx = (W - bw) / 2;
      const by = HUD_H + (H - HUD_H - bw) / 2;
      return { n, ts, bw, bx, by };
    }

    function elapsedMs(g) {
      return g.playFrames * STEP;
    }

    function fmtTime(ms) {
      const s = Math.floor(ms / 1000);
      const m = Math.floor(s / 60);
      return (
        String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
      );
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | winflash | won
        frame: 0,
        size: 3,
        board: null, // length n*n; 0 is the empty slot
        snap: null, // shuffle snapshot for R (restart same board)
        moves: 0,
        playFrames: 0,
        anim: null, // { tiles: [{v, fr, fc, tr, tc}], start, dur }
        pendingWin: false,
        flashStart: 0,
        hover: null, // { r, c } of a slidable tile under the pointer
        best: { 3: null, 4: null, 5: null },
      };
      startNew(g);
      g.state = 'menu';
      return g;
    }

    function isSolved(b) {
      for (let i = 0; i < b.length - 1; i++) {
        if (b[i] !== i + 1) return false;
      }
      return b[b.length - 1] === 0;
    }

    // Shuffle by walking randomly from the solved state with 200-400 legal
    // moves; every move is a slide, so the result is always solvable. The
    // empty slot may not step back onto the cell it just left, which keeps
    // the walk from immediately undoing its previous move.
    function shuffle(g) {
      const n = g.size;
      const b = [];
      for (let i = 1; i < n * n; i++) b.push(i);
      b.push(0);
      const count = 200 + Math.floor(Math.random() * 201);
      let prevEmpty = -1;
      for (let i = 0; i < count; i++) {
        const empty = b.indexOf(0);
        const er = Math.floor(empty / n);
        const ec = empty % n;
        const opts = [];
        if (er > 0 && empty - n !== prevEmpty) opts.push(empty - n);
        if (er < n - 1 && empty + n !== prevEmpty) opts.push(empty + n);
        if (ec > 0 && empty - 1 !== prevEmpty) opts.push(empty - 1);
        if (ec < n - 1 && empty + 1 !== prevEmpty) opts.push(empty + 1);
        if (!opts.length) {
          // Only possible on tiny edge cases; fall back to any neighbor.
          if (er > 0) opts.push(empty - n);
          else if (er < n - 1) opts.push(empty + n);
          else if (ec > 0) opts.push(empty - 1);
          else opts.push(empty + 1);
        }
        const pick = opts[Math.floor(Math.random() * opts.length)];
        b[empty] = b[pick];
        b[pick] = 0;
        prevEmpty = empty;
      }
      // Practically unreachable, but never hand out an already-solved board.
      let guard = 0;
      while (isSolved(b) && guard++ < 10) {
        const empty = b.indexOf(0);
        const er = Math.floor(empty / n);
        const ec = empty % n;
        const opts = [];
        if (er > 0) opts.push(empty - n);
        if (er < n - 1) opts.push(empty + n);
        if (ec > 0) opts.push(empty - 1);
        if (ec < n - 1) opts.push(empty + 1);
        const pick = opts[Math.floor(Math.random() * opts.length)];
        b[empty] = b[pick];
        b[pick] = 0;
      }
      return b;
    }

    function resetCounters(g) {
      g.moves = 0;
      g.playFrames = 0;
      g.anim = null;
      g.pendingWin = false;
      g.hover = null;
    }

    function startNew(g) {
      g.snap = shuffle(g);
      g.board = g.snap.slice();
      resetCounters(g);
      g.state = 'playing';
    }

    function restartSame(g) {
      if (!g.snap) return;
      g.board = g.snap.slice();
      resetCounters(g);
      g.state = 'playing';
    }

    function recordBest(g) {
      const ms = elapsedMs(g);
      const cur = g.best[g.size];
      if (
        !cur ||
        g.moves < cur.moves ||
        (g.moves === cur.moves && ms < cur.ms)
      ) {
        g.best[g.size] = { moves: g.moves, ms };
      }
    }

    // ------------------------------------------------------------------
    // Sliding mechanics. A click on any tile sharing a row/column with
    // the empty slot slides the whole clear run one cell toward it.
    // ------------------------------------------------------------------
    function slidePath(g, r, c) {
      const n = g.size;
      const b = g.board;
      const empty = b.indexOf(0);
      const er = Math.floor(empty / n);
      const ec = empty % n;
      if (r === er && c === ec) return null;
      const tiles = [];
      if (r === er) {
        const step = c < ec ? 1 : -1;
        for (let x = c; x !== ec; x += step) {
          tiles.push({ v: b[r * n + x], r, c: x });
        }
      } else if (c === ec) {
        const step = r < er ? 1 : -1;
        for (let y = r; y !== er; y += step) {
          tiles.push({ v: b[y * n + c], r: y, c });
        }
      } else {
        return null;
      }
      return tiles.length ? tiles : null;
    }

    function doSlide(g, tiles) {
      const n = g.size;
      const b = g.board;
      const empty = b.indexOf(0);
      const er = Math.floor(empty / n);
      const ec = empty % n;
      for (let i = 0; i < tiles.length; i++) {
        b[tiles[i].r * n + tiles[i].c] = 0;
      }
      const anim = [];
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        let nr = t.r;
        let nc = t.c;
        if (t.r === er) nc += ec > t.c ? 1 : -1;
        else nr += er > t.r ? 1 : -1;
        b[nr * n + nc] = t.v;
        anim.push({ v: t.v, fr: t.r, fc: t.c, tr: nr, tc: nc });
      }
      g.anim = { tiles: anim, start: performance.now(), dur: 120 };
      g.moves++;
      g.hover = null;
      if (isSolved(b)) g.pendingWin = true;
    }

    // Arrow keys move the tile adjacent to the empty slot in the pressed
    // direction (e.g. Up = the tile below the empty slot slides up).
    function arrowSlide(g, dx, dy) {
      const n = g.size;
      const b = g.board;
      const empty = b.indexOf(0);
      const er = Math.floor(empty / n);
      const ec = empty % n;
      const r = er - dy;
      const c = ec - dx;
      if (r < 0 || r >= n || c < 0 || c >= n) return;
      const v = b[r * n + c];
      if (!v) return;
      doSlide(g, [{ v, r, c }]);
    }

    function cellAt(g, lx, ly) {
      const { n, ts, bx, by } = boardGeom(g);
      if (lx < bx || ly < by) return null;
      const c = Math.floor((lx - bx) / (ts + GAP));
      const r = Math.floor((ly - by) / (ts + GAP));
      if (r < 0 || r >= n || c < 0 || c >= n) return null;
      const x0 = lx - bx - c * (ts + GAP);
      const y0 = ly - by - r * (ts + GAP);
      if (x0 > ts || y0 > ts) return null;
      return { r, c };
    }

    // ------------------------------------------------------------------
    // Simulation step (fixed 60 Hz).
    // ------------------------------------------------------------------
    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        g.playFrames++;
        if (g.anim && performance.now() - g.anim.start >= g.anim.dur) {
          g.anim = null;
        }
        if (!g.anim && g.pendingWin) {
          g.pendingWin = false;
          recordBest(g);
          g.state = 'winflash';
          g.flashStart = performance.now();
        }
      } else if (g.state === 'winflash') {
        if (performance.now() - g.flashStart > 1100) g.state = 'won';
      }
    }

    // ------------------------------------------------------------------
    // Drawing helpers.
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawTile(ctx, x, y, ts, v, hover, flashAlpha) {
      const r = Math.max(4, ts * 0.12);
      // Drop shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      rr(ctx, x + 1.5, y + 3, ts, ts, r);
      ctx.fill();
      // Wooden/plastic body.
      const grad = ctx.createLinearGradient(0, y, 0, y + ts);
      grad.addColorStop(0, '#e3b469');
      grad.addColorStop(1, '#b57e35');
      ctx.fillStyle = grad;
      rr(ctx, x, y, ts, ts, r);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 35, 10, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Inner bevel highlight.
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.35)';
      ctx.lineWidth = 2;
      rr(ctx, x + 2.5, y + 2.5, ts - 5, ts - 5, Math.max(2, r - 2));
      ctx.stroke();
      // Bottom shade for a slight 3D feel.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(x + 4, y + ts - 5, ts - 8, 3);
      if (hover) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        rr(ctx, x, y, ts, ts, r);
        ctx.fill();
      }
      if (flashAlpha > 0) {
        ctx.fillStyle = 'rgba(90, 230, 130, ' + flashAlpha.toFixed(3) + ')';
        rr(ctx, x, y, ts, ts, r);
        ctx.fill();
      }
      // Number.
      ctx.fillStyle = '#43290f';
      ctx.font =
        'bold ' + Math.round(ts * 0.42) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(v), x + ts / 2, y + ts / 2 + 1);
    }

    function drawEmpty(ctx, x, y, ts) {
      const r = Math.max(4, ts * 0.12);
      ctx.fillStyle = '#080b13';
      rr(ctx, x, y, ts, ts, r);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Recessed inner shadow along the top edge.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x + 3, y + 2, ts - 6, 3);
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0b0f1a';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(140, 180, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('moves') + ' ' + g.moves, 14, cy);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('time') + ' ' + fmtTime(elapsedMs(g)), 150, cy);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(
        tk('size') + ' ' + g.size + '\u00d7' + g.size,
        W / 2 + 40,
        cy,
      );
      const best = g.best[g.size];
      ctx.textAlign = 'right';
      ctx.fillStyle = '#5ee08a';
      ctx.fillText(
        '\u2605 ' + (best ? best.moves + ' \u00b7 ' + fmtTime(best.ms) : '\u2014'),
        W - 14,
        cy,
      );
    }

    function drawBoard(ctx, g) {
      const { n, ts, bw, bx, by } = boardGeom(g);
      // Board frame.
      const pad = 10;
      rr(ctx, bx - pad, by - pad, bw + pad * 2, bw + pad * 2, 12);
      ctx.fillStyle = '#0d1322';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 180, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const now = performance.now();
      const anim = g.anim;
      let animMap = null;
      if (anim) {
        animMap = new Map();
        for (const a of anim.tiles) animMap.set(a.tr + ',' + a.tc, a);
      }
      const flashT = g.state === 'winflash' ? now - g.flashStart : -1;

      // Pass 1: settled tiles and the empty slot.
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const v = g.board[r * n + c];
          const x = bx + c * (ts + GAP);
          const y = by + r * (ts + GAP);
          if (!v) {
            drawEmpty(ctx, x, y, ts);
            continue;
          }
          if (animMap && animMap.has(r + ',' + c)) continue; // drawn in pass 2
          let fa = 0;
          if (flashT >= 0) {
            const delay = ((v - 1) / (n * n - 1)) * 500;
            const q = (flashT - delay) / 300;
            if (q > 0 && q < 1) fa = 0.5 * Math.sin(Math.PI * q);
          }
          const hov =
            g.hover && g.hover.r === r && g.hover.c === c && !anim;
          drawTile(ctx, x, y, ts, v, hov, fa);
        }
      }
      // Pass 2: tiles mid-slide, interpolated with an ease-out curve.
      if (anim) {
        const p = Math.min(1, (now - anim.start) / anim.dur);
        const e = 1 - Math.pow(1 - p, 3);
        for (const a of anim.tiles) {
          const fx = bx + a.fc * (ts + GAP);
          const fy = by + a.fr * (ts + GAP);
          const tx = bx + a.tc * (ts + GAP);
          const ty = by + a.tr * (ts + GAP);
          drawTile(ctx, fx + (tx - fx) * e, fy + (ty - fy) * e, ts, a.v, false, 0);
        }
      }
    }

    // ------------------------------------------------------------------
    // Start menu: size selector buttons plus per-size bests.
    // ------------------------------------------------------------------
    const BTN_W = 120;
    const BTN_H = 46;
    const BTN_GAP = 18;
    const BTN_Y = 280;

    function menuBtnRect(i) {
      const x0 = (W - (SIZES.length * BTN_W + (SIZES.length - 1) * BTN_GAP)) / 2;
      return { x: x0 + i * (BTN_W + BTN_GAP), y: BTN_Y, w: BTN_W, h: BTN_H };
    }

    function menuHit(lx, ly) {
      for (let i = 0; i < SIZES.length; i++) {
        const r = menuBtnRect(i);
        if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
          return i;
        }
      }
      return -1;
    }

    function drawMenuBody(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 32px system-ui, sans-serif';
      ctx.fillText(tk('title'), W / 2, 140);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(tk('size'), W / 2, 230);
      for (let i = 0; i < SIZES.length; i++) {
        const r = menuBtnRect(i);
        const sel = g.size === SIZES[i];
        rr(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.fillStyle = sel ? 'rgba(126, 200, 255, 0.16)' : '#161c2b';
        ctx.fill();
        ctx.strokeStyle = sel ? '#7ec8ff' : 'rgba(140, 180, 255, 0.3)';
        ctx.lineWidth = sel ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = sel ? '#e8f2ff' : '#9fb3d1';
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.fillText(
          SIZES[i] + '\u00d7' + SIZES[i],
          r.x + r.w / 2,
          r.y + r.h / 2,
        );
        ctx.fillStyle = '#5c6c88';
        ctx.font = '11px system-ui, sans-serif';
        ctx.fillText(String(i + 1), r.x + r.w / 2, r.y + r.h + 14);
      }
      const best = g.best[g.size];
      ctx.fillStyle = '#5ee08a';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(
        '\u2605 ' + (best ? best.moves + ' \u00b7 ' + fmtTime(best.ms) : '\u2014'),
        W / 2,
        380,
      );
      ctx.fillStyle = '#7286a5';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        460,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          520,
        );
      }
    }

    function drawWin(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.86)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5ee08a';
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.fillText(tk('youWin'), W / 2, 250);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(tk('moves') + '  ' + g.moves, W / 2, 320);
      ctx.fillText(tk('time') + '  ' + fmtTime(elapsedMs(g)), W / 2, 352);
      const best = g.best[g.size];
      if (best) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(
          '\u2605 ' + best.moves + ' \u00b7 ' + fmtTime(best.ms),
          W / 2,
          392,
        );
      }
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          450,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#10141f';
      ctx.fillRect(0, 0, W, H);
      if (g.state !== 'menu') drawBoard(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenuBody(ctx, g);
      else if (g.state === 'won') drawWin(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a numbered 3x3 grid and one
    // empty slot, mirroring icon.svg.
    // ------------------------------------------------------------------
    function SlidingPuzzleIcon(props) {
      const size = props && props.size ? props.size : 24;
      const cells = [];
      const nums = [1, 2, 3, 4, 5, 6, 7, 8];
      for (let i = 0; i < 9; i++) {
        const x = 12 + (i % 3) * 14;
        const y = 12 + Math.floor(i / 3) * 14;
        if (i < 8) {
          cells.push(
            h('rect', {
              key: 't' + i,
              x,
              y,
              width: 12,
              height: 12,
              rx: 2,
              fill: '#d9a05b',
            }),
          );
          cells.push(
            h(
              'text',
              {
                key: 'n' + i,
                x: x + 6,
                y: y + 8.5,
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontSize: 8,
                fontWeight: 'bold',
                fill: '#43290f',
                textAnchor: 'middle',
              },
              String(nums[i]),
            ),
          );
        } else {
          cells.push(
            h('rect', {
              key: 'e' + i,
              x,
              y,
              width: 12,
              height: 12,
              rx: 2,
              fill: '#060a14',
              stroke: 'rgba(0, 0, 0, 0.6)',
              strokeWidth: 1,
            }),
          );
        }
      }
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
        cells,
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function SlidingPuzzleGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-elsewhere-to-start and
      // wording variants (slide input model otherwise unchanged).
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

        function toLogical(e) {
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          return {
            lx: ((e.clientX - rect.left) * W) / rect.width,
            ly: ((e.clientY - rect.top) * H) / rect.height,
          };
        }

        // Pointer input: menu buttons pick a size, tiles slide on click,
        // and the win overlay dismisses on tap.
        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          if (!p) return;
          if (g.state === 'menu') {
            const idx = menuHit(p.lx, p.ly);
            if (idx >= 0) g.size = SIZES[idx];
            else if (e.pointerType === 'touch' && touchUIFlag) startNew(g);
            return;
          }
          if (g.state === 'won') {
            g.state = 'menu';
            return;
          }
          if (g.state !== 'playing' || g.anim) return;
          const cell = cellAt(g, p.lx, p.ly);
          if (!cell) return;
          const v = g.board[cell.r * g.size + cell.c];
          if (!v) return;
          const tiles = slidePath(g, cell.r, cell.c);
          if (tiles) doSlide(g, tiles);
        };

        const onPointerLeave = () => {
          g.hover = null;
          canvas.style.cursor = 'default';
        };

        const onPointerMove = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          let hv = null;
          let cursor = 'default';
          if (p) {
            if (g.state === 'menu') {
              if (menuHit(p.lx, p.ly) >= 0) cursor = 'pointer';
            } else if (g.state === 'won') {
              cursor = 'pointer';
            } else if (g.state === 'playing' && !g.anim) {
              const cell = cellAt(g, p.lx, p.ly);
              if (
                cell &&
                g.board[cell.r * g.size + cell.c] &&
                slidePath(g, cell.r, cell.c)
              ) {
                hv = cell;
                cursor = 'pointer';
              }
            }
          }
          g.hover = hv;
          canvas.style.cursor = cursor;
        };

        // Keyboard input: arrows slide, 1/2/3 pick a size, Enter/Space
        // starts or dismisses, R retries the same shuffle, N deals a new
        // board after a win. All game keys are preventDefault'ed.
        const DIR_CODES = {
          ArrowUp: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 },
          ArrowLeft: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 },
        };
        const GAME_KEYS = new Set([
          ...Object.keys(DIR_CODES),
          'Enter',
          'Space',
          'Digit1',
          'Digit2',
          'Digit3',
          'KeyR',
          'KeyN',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'menu') {
            if (e.code === 'Digit1') g.size = 3;
            else if (e.code === 'Digit2') g.size = 4;
            else if (e.code === 'Digit3') g.size = 5;
            else if (e.code === 'Enter' || e.code === 'Space') startNew(g);
            return;
          }
          if (g.state === 'playing') {
            const dir = DIR_CODES[e.code];
            if (dir) {
              if (!g.anim) arrowSlide(g, dir.x, dir.y);
            } else if (e.code === 'KeyR') {
              restartSame(g);
            }
            return;
          }
          if (g.state === 'won') {
            if (e.code === 'Enter' || e.code === 'Space') g.state = 'menu';
            else if (e.code === 'KeyN') startNew(g);
            else if (e.code === 'KeyR') restartSame(g);
          }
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
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 640;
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
            t('controls'),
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
              background: '#10141f',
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
          'sliding-puzzle: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 56,
              locale: NS,
              label: () => t('panel.label'),
            },
            SlidingPuzzleIcon,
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
            SlidingPuzzleGame,
          ),
        );
      },
    };
  },
});