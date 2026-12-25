// Farkle — a client panel plugin: a canvas dice game presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 89) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/farkle',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'farkle.panel';
    const PANEL_ID = 'farkle';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Farkle',
        title: 'Farkle',
        controls: 'Space: roll · B: bank · 1-6: select dice · R: restart',
        controlsTouch: 'Tap ROLL to roll · Tap BANK to bank · Tap dice to select · Tap to restart',
        score: 'SCORE',
        bank: 'BANK',
        roll: 'ROLL',
        farkle: 'FARKLE!',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '骰子险赌',
        title: '骰子险赌',
        controls: '空格：掷骰 · B：结算银行 · 1-6：选骰 · R：重新开始',
        controlsTouch: '点按掷骰掷骰 · 点按银行结算 · 点按骰子选择 · 点击重开',
        score: '分数',
        bank: '银行',
        roll: '掷骰',
        farkle: 'farkle!',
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
    // Touch support: ROLL/BANK button taps, die-select taps and
    // menu/youWin/gameOver taps (start/restart) already existed;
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

    // ----------------------------------------------------------------
    // Geometry & constants (logical canvas coordinates)
    // ----------------------------------------------------------------
    const W = 760;
    const H = 620;
    const TARGET = 1000;
    const STEP = 1000 / 60;

    const DS = 92; // player die size
    const DGAP = 18;
    const DX0 = (W - (6 * DS + 5 * DGAP)) / 2; // 59
    const DY = 208;

    const CDS = 52; // cpu die size
    const CGAP = 12;
    const CX0 = (W - (6 * CDS + 5 * CGAP)) / 2;
    const CY = 392;

    const BTN_BANK = { x: 150, y: 502, w: 190, h: 62 };
    const BTN_ROLL = { x: 420, y: 502, w: 190, h: 62 };

    const PIPS = {
      1: [[0.5, 0.5]],
      2: [
        [0.3, 0.3],
        [0.7, 0.7],
      ],
      3: [
        [0.3, 0.3],
        [0.5, 0.5],
        [0.7, 0.7],
      ],
      4: [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.3, 0.7],
        [0.7, 0.7],
      ],
      5: [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.5, 0.5],
        [0.3, 0.7],
        [0.7, 0.7],
      ],
      6: [
        [0.3, 0.28],
        [0.7, 0.28],
        [0.3, 0.5],
        [0.7, 0.5],
        [0.3, 0.72],
        [0.7, 0.72],
      ],
    };

    function rollDie() {
      return 1 + Math.floor(Math.random() * 6);
    }

    // ----------------------------------------------------------------
    // Scoring
    // ----------------------------------------------------------------
    // Score of exactly one banked combination: a straight (1500), a
    // triple+ group (100/200/300/400 × face; three 1s = 1000), or a set
    // of single 1s (100 each) and 5s (50 each). 0 when invalid.
    function comboScore(faces) {
      const n = faces.length;
      if (!n) return 0;
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (const f of faces) counts[f]++;
      if (
        n === 6 &&
        counts[1] === 1 &&
        counts[2] === 1 &&
        counts[3] === 1 &&
        counts[4] === 1 &&
        counts[5] === 1 &&
        counts[6] === 1
      ) {
        return 1500;
      }
      let maxF = 0;
      let maxC = 0;
      for (let f = 1; f <= 6; f++) {
        if (counts[f] > maxC) {
          maxC = counts[f];
          maxF = f;
        }
      }
      if (maxC >= 3) {
        if (n !== maxC) return 0; // exactly one group per bank
        if (maxF === 1 && maxC === 3) return 1000;
        const base = maxC === 3 ? 100 : maxC === 4 ? 200 : maxC === 5 ? 300 : 400;
        return base * maxF;
      }
      let s = 0;
      for (const f of faces) {
        if (f === 1) s += 100;
        else if (f === 5) s += 50;
        else return 0;
      }
      return s;
    }

    // True when at least one scoring die exists among `faces`.
    function hasAnyScore(faces) {
      for (const f of faces) {
        if (f === 1 || f === 5) return true;
      }
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (const f of faces) counts[f]++;
      for (let f = 1; f <= 6; f++) if (counts[f] >= 3) return true;
      if (faces.length === 6) {
        let distinct = true;
        for (let f = 1; f <= 6 && distinct; f++) {
          if (counts[f] !== 1) distinct = false;
        }
        if (distinct) return true;
      }
      return false;
    }

    // Best single combination the CPU could bank from `faces`.
    function bestCombo(faces) {
      let best = 0;
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (const f of faces) counts[f]++;
      if (
        faces.length === 6 &&
        counts[1] === 1 &&
        counts[2] === 1 &&
        counts[3] === 1 &&
        counts[4] === 1 &&
        counts[5] === 1 &&
        counts[6] === 1
      ) {
        best = 1500;
      }
      let maxC = 0;
      for (let f = 1; f <= 6; f++) if (counts[f] > maxC) maxC = counts[f];
      if (maxC >= 3) {
        let f = 0;
        for (let k = 1; k <= 6; k++) if (counts[k] === maxC) f = k;
        if (f === 1 && maxC === 3) best = Math.max(best, 1000);
        else {
          const base = maxC === 3 ? 100 : maxC === 4 ? 200 : maxC === 5 ? 300 : 400;
          best = Math.max(best, base * f);
        }
      }
      let s = 0;
      for (const f of faces) {
        if (f === 1) s += 100;
        else if (f === 5) s += 50;
      }
      return Math.max(best, s);
    }

    // ----------------------------------------------------------------
    // Game state machine
    // ----------------------------------------------------------------
    // phase: 'menu' | 'you' | 'cpu' | 'youWin' | 'gameOver'
    function createGame() {
      return {
        phase: 'menu',
        frame: 0,
        you: 0,
        cpu: 0,
        faces: [0, 0, 0, 0, 0, 0], // player dice
        cpuFaces: [0, 0, 0, 0, 0, 0], // cpu dice (shown during cpu turn)
        inPlay: [true, true, true, true, true, true],
        sel: [false, false, false, false, false, false],
        rolled: false,
        farkleT: 0,
        farkleWho: null,
        badFlash: 0,
        cpuT: 0,
        mouse: { x: -1, y: -1 },
      };
    }

    function resetTurn(g) {
      g.faces = [0, 0, 0, 0, 0, 0];
      g.inPlay = [true, true, true, true, true, true];
      g.sel = [false, false, false, false, false, false];
      g.rolled = false;
      g.badFlash = 0;
    }

    function startGame(g) {
      g.you = 0;
      g.cpu = 0;
      g.cpuFaces = [0, 0, 0, 0, 0, 0];
      g.farkleT = 0;
      g.farkleWho = null;
      resetTurn(g);
      g.phase = 'you';
    }

    function startPlayerTurn(g) {
      resetTurn(g);
      g.phase = 'you';
    }

    function startCpuTurn(g) {
      resetTurn(g);
      g.cpuFaces = [0, 0, 0, 0, 0, 0];
      g.phase = 'cpu';
      g.cpuT = 36; // ~600ms
    }

    function selectedFaceList(g) {
      const out = [];
      for (let i = 0; i < 6; i++) {
        if (g.inPlay[i] && g.sel[i]) out.push(g.faces[i]);
      }
      return out;
    }

    function inPlayCount(g) {
      let n = 0;
      for (let i = 0; i < 6; i++) if (g.inPlay[i]) n++;
      return n;
    }

    // Points the current (valid) selection would bank; 0 if invalid/empty.
    function currentPoints(g) {
      if (!g.rolled) return 0;
      const f = selectedFaceList(g);
      if (!f.length) return 0;
      return comboScore(f);
    }

    // Auto-highlight one BANKABLE combination after a roll: a straight
    // selects all six; otherwise the best triple+ group; otherwise all
    // single 1s and 5s. Never produces an unbankable mixed selection.
    function autoSelect(g) {
      const faces = [];
      for (let i = 0; i < 6; i++) if (g.inPlay[i]) faces.push(g.faces[i]);
      for (let i = 0; i < 6; i++) g.sel[i] = false;
      const distinct = new Set(faces).size === faces.length;
      if (distinct) {
        for (let i = 0; i < 6; i++) if (g.inPlay[i]) g.sel[i] = true;
        return;
      }
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (const f of faces) counts[f]++;
      let groupF = 0;
      let bestPts = 0;
      for (let f = 1; f <= 6; f++) {
        const c = counts[f];
        if (c < 3) continue;
        const base = c === 3 ? 100 : c === 4 ? 200 : c === 5 ? 300 : 400;
        const pts = f === 1 && c === 3 ? 1000 : base * f;
        if (pts > bestPts) {
          bestPts = pts;
          groupF = f;
        }
      }
      if (groupF > 0) {
        for (let i = 0; i < 6; i++) {
          if (g.inPlay[i] && g.faces[i] === groupF) g.sel[i] = true;
        }
        return;
      }
      for (let i = 0; i < 6; i++) {
        if (g.inPlay[i] && (g.faces[i] === 1 || g.faces[i] === 5)) {
          g.sel[i] = true;
        }
      }
    }

    // Roll after (re)selection; handles farkle detection + auto-select.
    function finishRoll(g) {
      g.rolled = true;
      autoSelect(g);
      const faces = [];
      for (let i = 0; i < 6; i++) if (g.inPlay[i]) faces.push(g.faces[i]);
      if (!hasAnyScore(faces)) {
        g.farkleT = 90;
        g.farkleWho = 'you';
      }
    }

    function doRoll(g) {
      if (g.phase !== 'you' || g.farkleT > 0) return;
      for (let i = 0; i < 6; i++) if (g.inPlay[i]) g.faces[i] = rollDie();
      finishRoll(g);
    }

    function doReroll(g) {
      if (g.phase !== 'you' || !g.rolled || g.farkleT > 0) return;
      let anySel = false;
      for (let i = 0; i < 6; i++) {
        if (g.inPlay[i] && g.sel[i]) anySel = true;
      }
      if (anySel) {
        const pts = comboScore(selectedFaceList(g));
        if (pts === 0) {
          g.badFlash = 30;
          return;
        }
        if (inPlayCount(g) > selectedCount(g)) {
          for (let i = 0; i < 6; i++) {
            if (g.sel[i]) g.inPlay[i] = false; // lock scoring dice aside
          }
        }
        // else: hot dice — every die in play is selected, roll all 6 again.
      }
      for (let i = 0; i < 6; i++) if (g.inPlay[i]) g.faces[i] = rollDie();
      finishRoll(g);
    }

    function selectedCount(g) {
      let n = 0;
      for (let i = 0; i < 6; i++) if (g.inPlay[i] && g.sel[i]) n++;
      return n;
    }

    function doBank(g) {
      if (g.phase !== 'you' || !g.rolled || g.farkleT > 0) return;
      const pts = currentPoints(g);
      if (pts === 0) {
        g.badFlash = 30;
        return;
      }
      g.you += pts;
      for (let i = 0; i < 6; i++) if (g.sel[i]) g.inPlay[i] = false;
      if (g.you >= TARGET) {
        g.phase = 'youWin';
        return;
      }
      startCpuTurn(g);
    }

    function toggleDie(g, i) {
      if (g.phase !== 'you' || !g.rolled || g.farkleT > 0) return;
      if (!g.inPlay[i]) return;
      g.sel[i] = !g.sel[i];
    }

    function cpuTick(g) {
      const faces = [];
      for (let i = 0; i < 6; i++) {
        faces.push(rollDie());
        g.cpuFaces[i] = faces[i];
      }
      const best = bestCombo(faces);
      if (best === 0) {
        g.farkleT = 90;
        g.farkleWho = 'cpu';
        return;
      }
      if (best >= 300) {
        g.cpu += best;
        if (g.cpu >= TARGET) {
          g.phase = 'gameOver';
          return;
        }
        startPlayerTurn(g);
        return;
      }
      // Greedy but small: roll again next tick.
    }

    function update(g) {
      g.frame++;
      if (g.badFlash > 0) g.badFlash--;
      if (g.farkleT > 0) {
        g.farkleT--;
        if (g.farkleT === 0) {
          if (g.farkleWho === 'you') startCpuTurn(g);
          else startPlayerTurn(g);
        }
        return;
      }
      if (g.phase === 'cpu') {
        g.cpuT--;
        if (g.cpuT <= 0) {
          g.cpuT = 36;
          cpuTick(g);
        }
      }
    }

    // ----------------------------------------------------------------
    // Canvas drawing
    // ----------------------------------------------------------------
    function roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawDie(ctx, x, y, size, face, opts) {
      const o = opts || {};
      ctx.save();
      if (o.selected) {
        ctx.shadowColor = '#f5a623';
        ctx.shadowBlur = 18;
      }
      roundRectPath(ctx, x, y, size, size, size * 0.16);
      ctx.fillStyle = o.dim ? '#5a6572' : '#f4f6fb';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = o.selected ? 3 : 2;
      ctx.strokeStyle = o.bad
        ? '#e04545'
        : o.selected
          ? '#f5a623'
          : o.dim
            ? '#3d4654'
            : '#2a3242';
      ctx.stroke();
      if (face >= 1 && face <= 6) {
        const pr = size * 0.085;
        ctx.fillStyle = o.dim ? '#39414e' : '#1c2430';
        for (const [px, py] of PIPS[face]) {
          ctx.beginPath();
          ctx.arc(x + px * size, y + py * size, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawButton(ctx, b, label, enabled, hover) {
      ctx.save();
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 14);
      ctx.fillStyle = !enabled
        ? 'rgba(10, 20, 16, 0.55)'
        : hover
          ? 'rgba(70, 130, 100, 0.85)'
          : 'rgba(24, 56, 42, 0.85)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = enabled ? (hover ? '#8fe0b0' : '#4d8a68') : '#3a4a42';
      ctx.stroke();
      ctx.fillStyle = enabled ? '#f2f7f4' : '#7d8a83';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
      ctx.restore();
    }

    function inRect(p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    function dieRect(i, selLift) {
      return { x: DX0 + i * (DS + DGAP), y: DY, w: DS, h: DS };
    }

    function draw(g, ctx) {
      // felt background
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);

      const blink = Math.floor(g.frame / 30) % 2 === 0;
      const pts = currentPoints(g);

      // HUD
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f5a623';
      ctx.fillText('Y', 28, 42);
      ctx.fillStyle = '#eef2f7';
      ctx.fillText(tk('score') + '  ' + g.you + ' / ' + TARGET, 52, 42);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#2dd4bf';
      ctx.fillText(g.cpu + ' / ' + TARGET + '  ' + 'C', W - 28, 42);
      // unbanked turn points, center-top, amber
      if (g.phase === 'you' && g.rolled && pts > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5a623';
        ctx.font = 'bold 26px system-ui, sans-serif';
        ctx.fillText(String(pts), W / 2, 42);
      }

      // turn monogram
      if (g.phase === 'you' || g.phase === 'cpu') {
        ctx.textAlign = 'center';
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.fillStyle = g.phase === 'you' ? '#f5a623' : '#2dd4bf';
        ctx.fillText(g.phase === 'you' ? 'Y' : 'C', W / 2, 96);
      }

      // player dice row
      if (g.phase === 'you' || g.phase === 'youWin' || g.phase === 'gameOver') {
        const bad = g.badFlash > 0;
        for (let i = 0; i < 6; i++) {
          const r = dieRect(i);
          const lift = g.sel[i] ? 8 : 0;
          drawDie(ctx, r.x, r.y - lift, DS, g.faces[i], {
            selected: g.sel[i],
            bad: bad && g.sel[i],
            dim: !g.inPlay[i] || (!g.rolled && g.faces[i] === 0),
          });
        }
      }

      // cpu dice row (only during cpu turn / farkle after cpu roll)
      if (g.phase === 'cpu') {
        for (let i = 0; i < 6; i++) {
          const x = CX0 + i * (CDS + CGAP);
          drawDie(ctx, x, CY, CDS, g.cpuFaces[i], {
            dim: g.cpuFaces[i] === 0,
          });
        }
      }

      // buttons
      if (g.phase === 'you') {
        const m = g.mouse;
        drawButton(
          ctx,
          BTN_BANK,
          tk('bank'),
          g.rolled && pts > 0 && g.farkleT === 0,
          inRect(m, BTN_BANK),
        );
        drawButton(
          ctx,
          BTN_ROLL,
          tk('roll'),
          g.farkleT === 0,
          inRect(m, BTN_ROLL),
        );
      }

      // farkle flash
      if (g.farkleT > 0 && Math.floor(g.farkleT / 8) % 2 === 0) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 64px system-ui, sans-serif';
        ctx.fillStyle = '#e04545';
        ctx.fillText(tk('farkle'), W / 2, 150);
      }

      // overlays
      if (g.phase === 'menu') {
        ctx.fillStyle = 'rgba(6, 14, 10, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5a623';
        ctx.font = 'bold 56px system-ui, sans-serif';
        ctx.fillText(tk('title'), W / 2, 220);
        ctx.fillStyle = '#cfe0d6';
        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 290);
        if (blink) {
          ctx.fillStyle = '#eef2f7';
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 380);
        }
      } else if (g.phase === 'youWin' || g.phase === 'gameOver') {
        ctx.fillStyle = 'rgba(6, 14, 10, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.font = 'bold 56px system-ui, sans-serif';
        ctx.fillStyle = g.phase === 'youWin' ? '#f5a623' : '#e04545';
        ctx.fillText(g.phase === 'youWin' ? tk('youWin') : tk('gameOver'), W / 2, 230);
        ctx.fillStyle = '#cfe0d6';
        ctx.font = '20px system-ui, sans-serif';
        ctx.fillText(
          'Y ' + g.you + '  ·  C ' + g.cpu,
          W / 2,
          300,
        );
        if (blink) {
          ctx.fillStyle = '#eef2f7';
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 380);
        }
      }
    }

    // ----------------------------------------------------------------
    // Sidebar icon (inline SVG, no external assets)
    // ----------------------------------------------------------------
    function FarkleIcon(props) {
      const die = (transform, x, y, s, pips, fill) =>
        h(
          'g',
          { key: transform, transform },
          h('rect', {
            x,
            y,
            width: s,
            height: s,
            rx: s * 0.18,
            fill: fill || '#eef2fb',
            stroke: '#39415a',
            'stroke-width': 1.5,
          }),
          ...pips.map(([px, py], i) =>
            h('circle', {
              key: i,
              cx: x + px * s,
              cy: y + py * s,
              r: s * 0.11,
              fill: pips.fill || '#232a3d',
            }),
          ),
        );
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: '1em',
          height: '1em',
          ...props,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(150, 175, 255, 0.35)',
          'stroke-width': 2,
        }),
        die('rotate(-14 19 19)', 8, 8, 22, [[0.5, 0.5]]),
        h('circle', { cx: 19, cy: 19, r: 4.5, fill: '#e04545', key: 'red1' }),
        die('rotate(12 45 17)', 34, 6, 22, [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.5, 0.5],
          [0.25, 0.75],
          [0.75, 0.75],
        ]),
        h('g', { key: 'teal5', fill: '#14b8a6' }, [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.5, 0.5],
          [0.25, 0.75],
          [0.75, 0.75],
        ].map(([px, py], i) =>
          h('circle', { key: i, cx: 34 + px * 22, cy: 6 + py * 22, r: 2.4 }),
        )),
        die('rotate(9 18 45)', 7, 34, 22, [
          [0.25, 0.25],
          [0.75, 0.75],
        ], '#dfe6f5'),
        die('rotate(-11 45 45)', 34, 34, 22, [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.25, 0.75],
          [0.75, 0.75],
        ], '#dfe6f5'),
      );
    }

    // ----------------------------------------------------------------
    // Main panel component
    // ----------------------------------------------------------------
    function FarkleGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: tap-based wording. ROLL/BANK
      // button taps, die-select taps and menu/youWin/gameOver taps
      // (start/restart) already existed; only wording changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let raf = 0;
        let last = 0;
        let acc = 0;
        let scale = 1;
        let dpr = 1;

        function resize() {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (aw === 0 || ah === 0) {
            aw = W + 16;
            ah = H + 16;
          }
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(aw / W, ah / H);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        }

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
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(g, ctx);
        }

        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        }

        function onPointerMove(e) {
          g.mouse = toLogical(e);
        }

        function onPointerDown(e) {
          const p = toLogical(e);
          g.mouse = p;
          if (g.phase === 'menu' || g.phase === 'youWin' || g.phase === 'gameOver') {
            startGame(g);
            return;
          }
          if (g.phase !== 'you' || g.farkleT > 0) return;
          if (inRect(p, BTN_ROLL)) {
            if (g.rolled) doReroll(g);
            else doRoll(g);
            return;
          }
          if (inRect(p, BTN_BANK)) {
            doBank(g);
            return;
          }
          for (let i = 0; i < 6; i++) {
            const r = dieRect(i);
            if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
              toggleDie(g, i);
              return;
            }
          }
        }

        const GAME_KEYS = new Set([
          'Space',
          'Enter',
          'KeyB',
          'KeyR',
          'Digit1',
          'Digit2',
          'Digit3',
          'Digit4',
          'Digit5',
          'Digit6',
          'Numpad1',
          'Numpad2',
          'Numpad3',
          'Numpad4',
          'Numpad5',
          'Numpad6',
        ]);

        function onKeyDown(e) {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g);
            return;
          }
          if (g.phase === 'menu' || g.phase === 'youWin' || g.phase === 'gameOver') {
            if (e.code === 'Enter' || e.code === 'Space') startGame(g);
            return;
          }
          if (g.phase !== 'you') return;
          if (e.code === 'Space') {
            if (g.rolled) doReroll(g);
            else doRoll(g);
          } else if (e.code === 'KeyB') {
            doBank(g);
          } else {
            const d = Number(e.code.slice(-1));
            if (d >= 1 && d <= 6) toggleDie(g, d - 1);
          }
        }

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      const t = props.t || ((key) => key);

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
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
            },
          },
          h('span', { style: { fontWeight: 700, fontSize: 15 } }, t('panel.label')),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              },
            },
            touchUIFlag ? tk('controlsTouch') : t('controls'),
          ),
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
          'farkle: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 89,
              locale: NS,
              label: () => t('panel.label'),
            },
            FarkleIcon,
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
            FarkleGame,
          ),
        );
      },
    };
  },
});