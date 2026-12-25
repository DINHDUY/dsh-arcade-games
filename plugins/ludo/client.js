window.__ModuleLoader__.load({
  id: '@local/ludo',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;
    const NS = 'ludo.panel';
    const PANEL_ID = 'ludo';

    const DICTS = {
      en: { 'panel.label': 'Ludo', 'title': 'Ludo', 'controls': 'Space roll · 1-4 pick token · R restart', 'controlsTouch': 'Tap ROLL to roll · Tap a token to move · Tap to restart', 'roll': 'ROLL', 'home': 'Home', 'turn': 'Your turn', 'youWin': 'You Win!', 'gameOver': 'Game Over', 'pressStart': 'Press Enter or click to start', 'pressStartTouch': 'TAP TO START' },
      zh: { 'panel.label': '飞行棋', 'title': '飞行棋', 'controls': '空格掷骰 · 1-4 选棋 · R 重开', 'controlsTouch': '点按掷骰 · 点按棋子移动 · 点击重开', 'roll': '掷骰', 'home': '终点', 'turn': '你的回合', 'youWin': '你赢了！', 'gameOver': '游戏结束', 'pressStart': '按回车或点击开始', 'pressStartTouch': '点击开始' }
    };
    let T = (key) => key;
    function tk(key) { try { return T(key); } catch { return key; } }

    // ------------------------------------------------------------------
    // Touch support: ROLL-button taps, movable-token taps and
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

    // ---- geometry constants (720x640 logical board) ----
    const W = 720, H = 640, CX = 360, CY = 320;
    const COLS = ['#f59e0b', '#14b8a6', '#8b5cf6', '#f43f5e'];
    const YARDS = [[95, 95], [625, 95], [625, 545], [95, 545]];
    const SEG = 340 / 12;
    const COL_U = [0.3, 0.45, 0.6, 0.75];
    const SLOT_OFF = [[-20, -20], [20, -20], [-20, 20], [20, 20]];
    const ROLL_BTN = { x: 420, y: 574, w: 120, h: 36 };
    const DICE_POS = { x: 300, y: 592, s: 44 };

    function ringCell(i) {
      i = ((i % 48) + 48) % 48;
      const s = (i / 12) | 0, k = i % 12;
      if (s === 0) return { x: 190 + (k + 0.5) * SEG, y: 150 };
      if (s === 1) return { x: 530, y: 150 + (k + 0.5) * SEG };
      if (s === 2) return { x: 530 - (k + 0.5) * SEG, y: 490 };
      return { x: 190, y: 490 - (k + 0.5) * SEG };
    }
    function colPoint(c, j) {
      const s = ringCell(c * 12), u = COL_U[j];
      return { x: s.x + (CX - s.x) * u, y: s.y + (CY - s.y) * u };
    }
    function segPos(c, p) {
      if (p < 48) return ringCell(c * 12 + p);
      if (p < 52) return colPoint(c, p - 48);
      return { x: CX, y: CY };
    }
    function pathPoint(c, pf) {
      const f = Math.floor(pf);
      const a = segPos(c, f), b = segPos(c, Math.min(f + 1, 52));
      const t = pf - f;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    function yardSlot(c, ti) {
      const y = YARDS[c], o = SLOT_OFF[ti];
      return { x: y[0] + o[0], y: y[1] + o[1] };
    }
    function tokenScreenPos(g, c, ti) {
      const pl = g.players[c], t = pl.tokens[ti];
      if (g.anim && g.anim.c === c && g.anim.ti === ti) return pathPoint(c, g.anim.pf);
      if (t.pos < 0) return yardSlot(c, ti);
      return pathPoint(c, t.pos);
    }
    function ringIndexOf(c, pos) { return (c * 12 + pos) % 48; }
    function isSafe(ri) { return ri % 12 === 0; }

    function newGame() {
      return {
        phase: 'menu', winner: -1,
        players: COLS.map((color) => ({ color, tokens: [{ pos: -1 }, { pos: -1 }, { pos: -1 }, { pos: -1 }], home: 0 })),
        cur: 0, dice: 0, rolling: false, rollT: 0, six: 0,
        wait: 'roll', timer: 0, anim: null, movable: [], flash: [0, 0, 0, 0]
      };
    }

    // ---- game logic ----
    function movableOf(g, v) {
      const pl = g.players[g.cur], out = [];
      for (let i = 0; i < 4; i++) {
        const p = pl.tokens[i].pos;
        if (p === -1) { if (v === 6) out.push(i); }
        else if (p < 52) out.push(i);
      }
      return out;
    }
    function doRoll(g) { if (g.rolling) return; g.rolling = true; g.rollT = 0; g.wait = null; }
    function startMove(g, ti) {
      const pl = g.players[g.cur], t = pl.tokens[ti];
      const from = t.pos;
      let to = from + g.dice;
      if (to > 52) to = 104 - to; // bounce back
      g.anim = { c: g.cur, ti, from, to, t: 0, pf: from, dur: Math.max(1, to - from) * 120 };
      g.wait = null; g.movable = [];
    }
    function endTurn(g) { g.cur = (g.cur + 1) % 4; g.six = 0; g.wait = 'roll'; g.timer = 0; }
    function finalizeRoll(g) {
      g.rolling = false;
      const v = 1 + ((Math.random() * 6) | 0);
      g.dice = v;
      if (v === 6) { g.six++; if (g.six >= 3) { g.wait = 'pause'; g.timer = 0; return; } }
      else g.six = 0;
      g.movable = movableOf(g, v);
      g.timer = 0;
      if (!g.movable.length) { g.wait = 'pause'; return; }
      if (g.cur === 0) g.wait = g.movable.length === 1 ? 'auto' : 'pick';
      else g.wait = 'think';
    }
    function aiPick(g) {
      const pl = g.players[g.cur], v = g.dice;
      let best = g.movable[0], bestScore = -Infinity;
      for (const ti of g.movable) {
        const t = pl.tokens[ti];
        let score = t.pos; // prefer closest to home
        let np = t.pos + v;
        if (np > 52) np = 104 - np;
        if (np < 48) {
          const ri = ringIndexOf(g.cur, np);
          if (!isSafe(ri)) {
            for (let o = 0; o < 4; o++) {
              if (o === g.cur) continue;
              for (const ot of g.players[o].tokens) {
                if (ot.pos >= 0 && ot.pos < 48 && ringIndexOf(o, ot.pos) === ri) score += 1000;
              }
            }
          }
        }
        if (score > bestScore) { bestScore = score; best = ti; }
      }
      startMove(g, best);
    }
    function resolveMove(g) {
      const pl = g.players[g.cur], t = pl.tokens[g.anim.ti];
      t.pos = g.anim.to;
      g.anim = null;
      if (t.pos === 52) pl.home++;
      else if (t.pos < 48) {
        const ri = ringIndexOf(g.cur, t.pos);
        if (!isSafe(ri)) {
          for (let o = 0; o < 4; o++) {
            if (o === g.cur) continue;
            for (const ot of g.players[o].tokens) {
              if (ot.pos >= 0 && ot.pos < 48 && ringIndexOf(o, ot.pos) === ri) { ot.pos = -1; g.flash[o] = 450; }
            }
          }
        }
      }
      if (pl.home >= 4) { g.phase = 'over'; g.winner = g.cur; return; }
      g.timer = 0;
      if (g.dice === 6) g.wait = 'roll'; // extra turn
      else endTurn(g);
    }
    function update(g, dt) {
      for (let i = 0; i < 4; i++) if (g.flash[i] > 0) g.flash[i] = Math.max(0, g.flash[i] - dt);
      if (g.phase !== 'play') return;
      if (g.rolling) {
        g.rollT += dt;
        if (g.rollT >= 400) finalizeRoll(g);
        return;
      }
      if (g.anim) {
        g.anim.t += dt;
        const k = Math.min(1, g.anim.t / g.anim.dur);
        g.anim.pf = g.anim.from + (g.anim.to - g.anim.from) * k;
        if (k >= 1) resolveMove(g);
        return;
      }
      g.timer += dt;
      if (g.wait === 'roll' && g.cur !== 0 && g.timer >= 700) doRoll(g);
      else if (g.wait === 'auto' && g.timer >= 350) startMove(g, g.movable[0]);
      else if (g.wait === 'think' && g.timer >= 500) aiPick(g);
      else if (g.wait === 'pause' && g.timer >= 600) endTurn(g);
    }

    // ---- drawing helpers ----
    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function withAlpha(hex, a) {
      const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    }
    const PIPS = {
      1: [[0, 0]],
      2: [[-1, -1], [1, 1]],
      3: [[-1, -1], [0, 0], [1, 1]],
      4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
      6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
    };
    function drawDice(ctx, g) {
      if (g.dice <= 0 && !g.rolling) return;
      const v = g.rolling ? 1 + ((g.rollT / 60) | 0) % 6 : g.dice;
      const s = DICE_POS.s, x = DICE_POS.x - s / 2, y = DICE_POS.y - s / 2;
      rr(ctx, x, y, s, s, 8);
      ctx.fillStyle = '#e2e8f0'; ctx.fill();
      ctx.fillStyle = '#0b1020';
      for (const p of PIPS[v]) {
        ctx.beginPath();
        ctx.arc(DICE_POS.x + p[0] * 10, DICE_POS.y + p[1] * 10, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function drawToken(ctx, x, y, color, glow) {
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#0b1020'; ctx.stroke();
      if (glow) {
        ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      }
    }
    function drawBoard(ctx, g, now) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, H);
      // ring cells
      for (let i = 0; i < 48; i++) {
        const p = ringCell(i), q = (i / 12) | 0;
        rr(ctx, p.x - 13, p.y - 13, 26, 26, 6);
        ctx.fillStyle = withAlpha(COLS[q], 0.14); ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.stroke();
        if (i % 12 === 0) {
          ctx.fillStyle = '#fbbf24';
          ctx.font = '13px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('\u2605', p.x, p.y + 1);
        }
      }
      // home columns
      for (let c = 0; c < 4; c++) {
        for (let j = 0; j < 4; j++) {
          const p = colPoint(c, j);
          rr(ctx, p.x - 11, p.y - 11, 22, 22, 5);
          ctx.fillStyle = withAlpha(COLS[c], 0.32); ctx.fill();
        }
      }
      // center finish
      for (let c = 0; c < 4; c++) {
        ctx.beginPath();
        ctx.moveTo(CX, CY);
        ctx.arc(CX, CY, 18, c * Math.PI / 2 - Math.PI / 4, (c + 1) * Math.PI / 2 - Math.PI / 4);
        ctx.closePath();
        ctx.fillStyle = withAlpha(COLS[c], 0.8); ctx.fill();
      }
      ctx.fillStyle = 'rgba(226,232,240,0.65)';
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(tk('home'), CX, CY + 24);
      // yards
      for (let c = 0; c < 4; c++) {
        const y = YARDS[c];
        rr(ctx, y[0] - 48, y[1] - 48, 96, 96, 12);
        ctx.fillStyle = withAlpha(COLS[c], 0.10); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = withAlpha(COLS[c], 0.55); ctx.stroke();
        if (g.flash[c] > 0) {
          rr(ctx, y[0] - 48, y[1] - 48, 96, 96, 12);
          ctx.fillStyle = 'rgba(255,80,80,' + (0.5 * g.flash[c] / 450).toFixed(3) + ')';
          ctx.fill();
        }
        for (let ti = 0; ti < 4; ti++) {
          const s = yardSlot(c, ti);
          ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, Math.PI * 2);
          ctx.lineWidth = 1; ctx.strokeStyle = withAlpha(COLS[c], 0.35); ctx.stroke();
        }
      }
      // tokens (with simple stacking offsets)
      const groups = {};
      for (let c = 0; c < 4; c++) {
        for (let ti = 0; ti < 4; ti++) {
          const t = g.players[c].tokens[ti];
          if (t.pos < 0 && !(g.anim && g.anim.c === c && g.anim.ti === ti)) continue;
          const p = tokenScreenPos(g, c, ti);
          const key = Math.round(p.x / 8) + ',' + Math.round(p.y / 8);
          (groups[key] = groups[key] || []).push({ c, ti, p });
        }
      }
      const pickGlow = g.phase === 'play' && g.cur === 0 && g.wait === 'pick';
      for (const key in groups) {
        const list = groups[key];
        list.forEach((it, n) => {
          const off = list.length > 1 ? (n - (list.length - 1) / 2) * 7 : 0;
          const glow = pickGlow && it.c === 0 && g.movable.indexOf(it.ti) >= 0;
          drawToken(ctx, it.p.x + off, it.p.y, COLS[it.c], glow);
        });
      }
      // dice + roll button
      drawDice(ctx, g);
      if (g.phase === 'play' && g.cur === 0 && g.wait === 'roll') {
        rr(ctx, ROLL_BTN.x, ROLL_BTN.y, ROLL_BTN.w, ROLL_BTN.h, 10);
        ctx.fillStyle = g.hoverBtn ? '#fbbf24' : COLS[0]; ctx.fill();
        ctx.fillStyle = '#0b1020';
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(tk('roll'), ROLL_BTN.x + ROLL_BTN.w / 2, ROLL_BTN.y + ROLL_BTN.h / 2 + 1);
      }
      // HUD: current player dots + turn label
      for (let c = 0; c < 4; c++) {
        const x = CX - 66 + c * 22, cur = c === g.cur;
        ctx.beginPath(); ctx.arc(x, 22, cur ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = COLS[c]; ctx.fill();
        if (cur) { ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
      }
      if (g.cur === 0 && g.phase === 'play') {
        ctx.fillStyle = COLS[0];
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(tk('turn'), CX + 30, 23);
      }
      // home counters in corners
      const corners = [[18, 22, 1], [702, 22, -1], [18, 618, 1], [702, 618, -1]];
      for (let c = 0; c < 4; c++) {
        const cn = corners[c];
        for (let k = 0; k < 4; k++) {
          const x = cn[0] + cn[2] * k * 14;
          ctx.beginPath(); ctx.arc(x, cn[1], 4, 0, Math.PI * 2);
          if (g.players[c].home > k) { ctx.fillStyle = COLS[c]; ctx.fill(); }
          else { ctx.lineWidth = 1.5; ctx.strokeStyle = withAlpha(COLS[c], 0.6); ctx.stroke(); }
        }
      }
      // overlays
      if (g.phase === 'menu' || g.phase === 'over') {
        ctx.fillStyle = 'rgba(4,8,20,0.80)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 30px system-ui, sans-serif';
        ctx.fillText(tk('title'), CX, CY - 46);
        if (g.phase === 'over') {
          ctx.fillStyle = COLS[g.winner];
          ctx.font = '700 22px system-ui, sans-serif';
          ctx.fillText(tk(g.winner === 0 ? 'youWin' : 'gameOver'), CX, CY + 4);
        }
        const a = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now / 300));
        ctx.fillStyle = 'rgba(148,163,184,' + a.toFixed(3) + ')';
        ctx.font = '400 14px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), CX, CY + 56);
      }
    }

    function LudoIcon(props) {
      const size = (props && props.size) || 20;
      return h('svg', { viewBox: '0 0 64 64', 'aria-hidden': true, width: size, height: size },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 14, fill: '#0b1020' }),
        h('circle', { cx: 19, cy: 19, r: 7, fill: '#f59e0b' }),
        h('circle', { cx: 45, cy: 19, r: 7, fill: '#14b8a6' }),
        h('circle', { cx: 19, cy: 45, r: 7, fill: '#8b5cf6' }),
        h('circle', { cx: 45, cy: 45, r: 7, fill: '#f43f5e' }),
        h('rect', { x: 26, y: 26, width: 12, height: 12, rx: 3, fill: '#e2e8f0' }),
        h('circle', { cx: 32, cy: 32, r: 2, fill: '#0b1020' }));
    }

    function LudoGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. ROLL-button
      // taps, movable-token taps and menu/over taps (start/restart)
      // already existed; only wording changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;
      useEffect(() => {
        const canvas = canvasRef.current, wrap = wrapRef.current;
        const ctx = canvas.getContext('2d');
        let scale = 1, ox = 0, oy = 0, dpr = 1;
        const g = newGame();

        function applySize() {
          const r = wrap.getBoundingClientRect();
          const aw = Math.max(r.width, 1), ah = Math.max(r.height, 1);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(aw * dpr);
          canvas.height = Math.round(ah * dpr);
          canvas.style.width = aw + 'px';
          canvas.style.height = ah + 'px';
          scale = Math.min(aw / W, ah / H) || 1;
          ox = (aw - scale * W) / 2;
          oy = (ah - scale * H) / 2;
        }
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);
        applySize();

        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return { x: ((e.clientX - r.left) - ox) / scale, y: ((e.clientY - r.top) - oy) / scale };
        }
        function inBtn(p) {
          return p.x >= ROLL_BTN.x && p.x <= ROLL_BTN.x + ROLL_BTN.w && p.y >= ROLL_BTN.y && p.y <= ROLL_BTN.y + ROLL_BTN.h;
        }
        function hitMovableToken(p) {
          if (g.cur !== 0 || g.wait !== 'pick') return -1;
          for (const ti of g.movable) {
            const s = tokenScreenPos(g, 0, ti);
            const dx = p.x - s.x, dy = p.y - s.y;
            if (dx * dx + dy * dy < 16 * 16) return ti;
          }
          return -1;
        }
        function start() {
          const keep = g.phase;
          Object.assign(g, newGame());
          g.phase = 'play';
          g.wait = 'roll';
        }

        function onKeyDown(e) {
          const c = e.code;
          if (c === 'KeyR') { e.preventDefault(); start(); return; }
          if (g.phase !== 'play') {
            if (c === 'Enter' || c === 'Space') { e.preventDefault(); start(); }
            return;
          }
          if (c === 'Space' || c === 'Enter') {
            e.preventDefault();
            if (g.cur === 0 && g.wait === 'roll' && !g.rolling) doRoll(g);
            return;
          }
          if (c === 'Digit1' || c === 'Digit2' || c === 'Digit3' || c === 'Digit4') {
            e.preventDefault();
            const idx = +c.slice(5) - 1;
            if (g.cur === 0 && g.wait === 'pick' && g.movable.indexOf(idx) >= 0) startMove(g, idx);
          }
        }
        function onPointerDown(e) {
          const p = toLogical(e);
          if (g.phase !== 'play') { start(); return; }
          if (g.cur !== 0) return;
          if (g.wait === 'roll' && inBtn(p)) { doRoll(g); return; }
          if (g.wait === 'pick') {
            const ti = hitMovableToken(p);
            if (ti >= 0) startMove(g, ti);
          }
        }
        function onPointerMove(e) {
          const p = toLogical(e);
          g.hoverBtn = false;
          let pointer = false;
          if (g.phase === 'play' && g.cur === 0) {
            if (g.wait === 'roll' && inBtn(p)) { g.hoverBtn = true; pointer = true; }
            else if (g.wait === 'pick' && hitMovableToken(p) >= 0) pointer = true;
          }
          canvas.style.cursor = pointer ? 'pointer' : 'default';
        }

        canvas.style.touchAction = 'none';
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);

        let last = performance.now(), acc = 0, raf = 0;
        const STEP = 1000 / 60;
        function frame(now) {
          acc += Math.min(now - last, 100);
          last = now;
          let n = 0;
          while (acc >= STEP && n < 5) { update(g, STEP); acc -= STEP; n++; }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr);
          ctx.clearRect(0, 0, W, H);
          drawBoard(ctx, g, now);
          raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);

        return function cleanup() {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
        };
      }, []);
      return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)' } },
        h('div', { style: { padding: '10px 16px', display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)' } },
          h('span', { style: { fontWeight: 700, fontSize: 15 } }, tk('panel.label')),
          h('span', { style: { marginLeft: 'auto', fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, touchUIFlag ? tk('controlsTouch') : tk('controls'))),
        h('div', { ref: wrapRef, style: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: 8 } },
          h('canvas', { ref: canvasRef, role: 'img', 'aria-label': tk('title') })));
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'ludo: dictionaries');
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 90, locale: NS, label: () => t('panel.label') }, LudoIcon));
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS, inject: () => ({ t }) }, LudoGame));
      },
    };
  },
});
