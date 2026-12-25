// Snakes & Ladders — a client panel plugin: the classic board race between
// an amber "Y" player and a teal "C" computer opponent, rendered on a pure
// Canvas 2D surface. Everything (game loop, rendering, input) runs in the
// browser; the host side of this bundle is a stub. Left-nav entry
// (sidebar.panellist, order 91) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/snakes-ladders',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'snakes-ladders.panel';
    const PANEL_ID = 'snakes-ladders';

    // Locale dictionaries (en/zh); identical key sets.
    const DICTS = {
      en: {
        'panel.label': 'Snakes & Ladders',
        title: 'Snakes & Ladders',
        controls: 'Roll: Space / R · Start: Enter or Space',
        controlsTouch: 'Tap Roll to move · Tap to start',
        roll: 'Roll',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS START',
        pressStartTouch: 'TAP TO START',
      },
      zh: {
        'panel.label': '蛇梯棋',
        title: '蛇梯棋',
        controls: '掷骰：空格 / R · 开始：回车或空格',
        controlsTouch: '点按掷骰移动 · 点击开始',
        roll: '掷骰',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按开始键继续',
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
    // Touch support: the Roll-button tap and tap-to-start/restart
    // (any tap when not playing) already existed; the wave adds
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

    // ---- board geometry ------------------------------------------------
    const W = 720;
    const H = 760;
    const HUD_H = 40;
    const CELL = 72; // 10 * 72 = 720 wide board, HUD 40 -> 760 total.

    const SNAKES = [
      [98, 79],
      [95, 75],
      [88, 67],
      [74, 53],
      [62, 19],
      [49, 11],
    ];
    const LADDERS = [
      [2, 38],
      [7, 14],
      [8, 26],
      [21, 82],
      [36, 44],
      [51, 67],
      [71, 91],
    ];
    const SNAKE_TO = {};
    SNAKES.forEach(([head, tail]) => {
      SNAKE_TO[head] = tail;
    });
    const LADDER_TO = {};
    LADDERS.forEach(([bot, top]) => {
      LADDER_TO[bot] = top;
    });

    // Boustrophedon numbering: square 1 bottom-left, left->right on row 1.
    function sqRect(n) {
      const idx = n - 1;
      const row = (idx / 10) | 0; // 0 = bottom row
      let col = idx % 10;
      if (row % 2 === 1) col = 9 - col;
      return { x: col * CELL, y: HUD_H + (9 - row) * CELL };
    }
    function sqCenter(n) {
      const r = sqRect(n);
      return { x: r.x + CELL / 2, y: r.y + CELL / 2 };
    }

    // Quadratic bezier path used by snakes (head -> tail), with a lateral bow.
    function snakePath(head) {
      const hc = sqCenter(head);
      const tc = sqCenter(SNAKE_TO[head]);
      const dx = tc.x - hc.x;
      const dy = tc.y - hc.y;
      const len = Math.hypot(dx, dy) || 1;
      const bow = 34 * (SNAKES.findIndex(([hh]) => hh === head) % 2 === 0 ? 1 : -1);
      const cx = (hc.x + tc.x) / 2 + (-dy / len) * bow;
      const cy = (hc.y + tc.y) / 2 + (dx / len) * bow;
      return { hc, tc, cx, cy };
    }
    function bez(p, t) {
      const u = 1 - t;
      return {
        x: u * u * p.hc.x + 2 * u * t * p.cx + t * t * p.tc.x,
        y: u * u * p.hc.y + 2 * u * t * p.cy + t * t * p.tc.y,
      };
    }
    function lerpPt(a, b, t) {
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }

    // ---- timing (ticks @ 60Hz) -------------------------------------------
    const ROLL_TICKS = 24; // ~400ms die tumble
    const HOP_TICKS = 8; // ~140ms per square
    const TRANSIT_TICKS = 30; // ~500ms climb / slide
    const AI_DELAY = 36; // ~600ms before the CPU acts

    function createGame() {
      return {
        state: 'menu', // 'menu' | 'playing' | 'won' | 'lost'
        frame: 0,
        turn: 'you', // 'you' | 'cpu'
        phase: 'idle', // 'idle' | 'roll' | 'hop' | 'transit'
        pos: { you: 1, cpu: 1 },
        dice: 0,
        sixRun: 0,
        rollCount: 0,
        aiTimer: AI_DELAY,
        anim: null,
        press: { start: false, roll: false },
      };
    }

    function startGame(g) {
      const fresh = createGame();
      Object.assign(g, fresh, { state: 'playing' });
    }

    function beginRoll(g) {
      g.phase = 'roll';
      g.anim = { t: 0 };
    }

    function resolveRoll(g) {
      const die = 1 + ((Math.random() * 6) | 0);
      g.dice = die;
      g.rollCount++;
      g.sixRun = die === 6 ? g.sixRun + 1 : 0;
      const p = g.pos[g.turn];
      const target = p + die;
      if (target > 100) {
        // Overshoot: stay put.
        g.anim = null;
        endTurn(g);
        return;
      }
      g.anim = { kind: 'hop', from: p, to: target, step: p, t: 0 };
      g.phase = 'hop';
    }

    function finishMove(g) {
      const p = g.pos[g.turn];
      if (p === 100) {
        g.state = g.turn === 'you' ? 'won' : 'lost';
        g.anim = null;
        return;
      }
      if (LADDER_TO[p] !== undefined) {
        g.anim = { kind: 'climb', from: p, to: LADDER_TO[p], t: 0 };
        g.phase = 'transit';
        return;
      }
      if (SNAKE_TO[p] !== undefined) {
        g.anim = { kind: 'slide', from: p, to: SNAKE_TO[p], t: 0, path: snakePath(p) };
        g.phase = 'transit';
        return;
      }
      g.anim = null;
      endTurn(g);
    }

    function endTurn(g) {
      if (g.dice === 6 && g.sixRun < 3) {
        // Rolling a 6 grants another roll (max 3 consecutive 6s).
        g.phase = 'idle';
        g.aiTimer = AI_DELAY;
        return;
      }
      g.turn = g.turn === 'you' ? 'cpu' : 'you';
      g.sixRun = 0;
      g.phase = 'idle';
      g.aiTimer = AI_DELAY;
    }

    function update(g) {
      g.frame++;
      if (g.state !== 'playing') {
        if (g.press.start) startGame(g);
        g.press.start = false;
        g.press.roll = false;
        return;
      }
      if (g.press.roll && g.phase === 'idle' && g.turn === 'you') beginRoll(g);
      g.press.start = false;
      g.press.roll = false;

      switch (g.phase) {
        case 'idle':
          if (g.turn === 'cpu' && --g.aiTimer <= 0) beginRoll(g);
          break;
        case 'roll':
          if (++g.anim.t >= ROLL_TICKS) resolveRoll(g);
          break;
        case 'hop':
          if (++g.anim.t >= HOP_TICKS) {
            g.anim.t = 0;
            g.anim.step++;
            g.pos[g.turn] = g.anim.step;
            if (g.anim.step >= g.anim.to) finishMove(g);
          }
          break;
        case 'transit':
          if (++g.anim.t >= TRANSIT_TICKS) {
            g.pos[g.turn] = g.anim.to;
            g.anim = null;
            if (g.pos[g.turn] === 100) {
              g.state = g.turn === 'you' ? 'won' : 'lost';
            } else {
              endTurn(g);
            }
          }
          break;
      }
    }

    // Token position with animation applied.
    function tokenPos(g, who) {
      const p = g.pos[who];
      if (g.anim && g.turn === who) {
        const a = g.anim;
        if (a.kind === 'hop') {
          const t = Math.min(1, a.t / HOP_TICKS);
          const c = lerpPt(sqCenter(a.step), sqCenter(a.step + 1), t);
          c.y -= Math.sin(Math.PI * t) * 12;
          return c;
        }
        if (a.kind === 'climb') {
          const t = Math.min(1, a.t / TRANSIT_TICKS);
          const c = lerpPt(sqCenter(a.from), sqCenter(a.to), t);
          c.x += Math.sin(Math.PI * t * 3) * 4;
          return c;
        }
        if (a.kind === 'slide') {
          const t = Math.min(1, a.t / TRANSIT_TICKS);
          return bez(a.path, t);
        }
      }
      return sqCenter(p);
    }

    // ---- rendering --------------------------------------------------------
    const FONT = '"Courier New", Courier, monospace';

    function drawBoard(ctx, g) {
      for (let n = 1; n <= 100; n++) {
        const r = sqRect(n);
        const row = ((n - 1) / 10) | 0;
        const col = (n - 1) % 10;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#232e4a' : '#1e2842';
        ctx.fillRect(r.x, r.y, CELL, CELL);
        ctx.strokeStyle = 'rgba(120, 140, 190, 0.18)';
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x + 0.5, r.y + 0.5, CELL - 1, CELL - 1);
        ctx.fillStyle = 'rgba(160, 180, 215, 0.6)';
        ctx.font = '10px ' + FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(String(n), r.x + 4, r.y + 3);
      }
      // Gold glow on the winning square.
      const glow = 0.18 + 0.12 * Math.sin(g.frame * 0.1);
      const r100 = sqRect(100);
      ctx.fillStyle = 'rgba(255, 208, 62, ' + glow.toFixed(3) + ')';
      ctx.fillRect(r100.x, r100.y, CELL, CELL);
      ctx.strokeStyle = 'rgba(255, 208, 62, 0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(r100.x + 1, r100.y + 1, CELL - 2, CELL - 2);
    }

    function drawLadders(ctx) {
      ctx.lineCap = 'round';
      for (const [a, b] of LADDERS) {
        const c1 = sqCenter(a);
        const c2 = sqCenter(b);
        const dx = c2.x - c1.x;
        const dy = c2.y - c1.y;
        const len = Math.hypot(dx, dy) || 1;
        const px = (-dy / len) * 8;
        const py = (dx / len) * 8;
        // Rails.
        ctx.strokeStyle = '#f5c04e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c1.x + px, c1.y + py);
        ctx.lineTo(c2.x + px, c2.y + py);
        ctx.moveTo(c1.x - px, c1.y - py);
        ctx.lineTo(c2.x - px, c2.y - py);
        ctx.stroke();
        // Rungs.
        ctx.strokeStyle = '#e8a33d';
        ctx.lineWidth = 2;
        const steps = Math.max(2, Math.floor(len / 16));
        ctx.beginPath();
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const mx = c1.x + dx * t;
          const my = c1.y + dy * t;
          ctx.moveTo(mx + px, my + py);
          ctx.lineTo(mx - px, my - py);
        }
        ctx.stroke();
      }
    }

    function drawSnakes(ctx) {
      ctx.lineCap = 'round';
      for (const [head] of SNAKES) {
        const path = snakePath(head);
        // Dark outline pass.
        ctx.strokeStyle = 'rgba(25, 12, 24, 0.6)';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(path.hc.x, path.hc.y);
        ctx.quadraticCurveTo(path.cx, path.cy, path.tc.x, path.tc.y);
        ctx.stroke();
        // Gradient tube: rose head -> amber tail.
        const grad = ctx.createLinearGradient(path.hc.x, path.hc.y, path.tc.x, path.tc.y);
        grad.addColorStop(0, '#ff5f7a');
        grad.addColorStop(1, '#f0b429');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(path.hc.x, path.hc.y);
        ctx.quadraticCurveTo(path.cx, path.cy, path.tc.x, path.tc.y);
        ctx.stroke();
        // Head with eye.
        ctx.fillStyle = '#ff5f7a';
        ctx.beginPath();
        ctx.arc(path.hc.x, path.hc.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(path.hc.x - 3, path.hc.y - 2, 2.2, 0, Math.PI * 2);
        ctx.arc(path.hc.x + 3, path.hc.y - 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1024';
        ctx.beginPath();
        ctx.arc(path.hc.x - 3, path.hc.y - 2, 1, 0, Math.PI * 2);
        ctx.arc(path.hc.x + 3, path.hc.y - 2, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawToken(ctx, pos, color, monogram) {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0b1020';
      ctx.stroke();
      ctx.fillStyle = '#0b1020';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(monogram, pos.x, pos.y + 1);
    }

    function drawTokens(ctx, g) {
      const py = tokenPos(g, 'you');
      const pc = tokenPos(g, 'cpu');
      // Offset tokens when they share a square.
      if (g.pos.you === g.pos.cpu && !(g.anim)) {
        py.x -= 9;
        pc.x += 9;
      }
      drawToken(ctx, pc, '#2dd4bf', 'C');
      drawToken(ctx, py, '#ffb020', 'Y');
    }

    function drawDie(ctx, x, y, face) {
      const s = 26;
      ctx.fillStyle = '#e8eefc';
      ctx.strokeStyle = '#0b1020';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const r = 5;
      ctx.moveTo(x - s / 2 + r, y - s / 2);
      ctx.arcTo(x + s / 2, y - s / 2, x + s / 2, y + s / 2, r);
      ctx.arcTo(x + s / 2, y + s / 2, x - s / 2, y + s / 2, r);
      ctx.arcTo(x - s / 2, y + s / 2, x - s / 2, y - s / 2, r);
      ctx.arcTo(x - s / 2, y - s / 2, x + s / 2, y - s / 2, r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const d = 7;
      const pips = {
        1: [[0, 0]],
        2: [[-d, -d], [d, d]],
        3: [[-d, -d], [0, 0], [d, d]],
        4: [[-d, -d], [d, -d], [-d, d], [d, d]],
        5: [[-d, -d], [d, -d], [0, 0], [-d, d], [d, d]],
        6: [[-d, -d], [d, -d], [-d, 0], [d, 0], [-d, d], [d, d]],
      };
      ctx.fillStyle = '#0b1020';
      for (const [ox, oy] of pips[face] || pips[1]) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const BTN = { x: W / 2 - 52, y: 6, w: 104, h: 28 };

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0d1424';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(240, 180, 60, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      // You block (left).
      drawToken(ctx, { x: 20, y: 20 }, '#ffb020', 'Y');
      ctx.fillStyle = g.turn === 'you' && g.state === 'playing' ? '#ffe9b0' : '#c8d2e8';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(g.pos.you), 38, 21);

      // CPU block (right).
      drawToken(ctx, { x: W - 20, y: 20 }, '#2dd4bf', 'C');
      ctx.fillStyle = g.turn === 'cpu' && g.state === 'playing' ? '#b0f5ec' : '#c8d2e8';
      ctx.textAlign = 'right';
      ctx.fillText(String(g.pos.cpu), W - 38, 21);

      // Roll counter.
      ctx.fillStyle = 'rgba(160, 180, 215, 0.7)';
      ctx.font = '10px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText(String(g.rollCount), W / 2 - 62, 21);

      // Die near the roller.
      if (g.state === 'playing' && g.dice > 0) {
        const face =
          g.phase === 'roll' ? 1 + ((g.frame >> 1) % 6) : g.dice;
        drawDie(ctx, g.turn === 'you' ? 200 : W - 200, 20, face);
      }

      // Roll button.
      const enabled = g.state === 'playing' && g.phase === 'idle' && g.turn === 'you';
      ctx.beginPath();
      const r = 6;
      ctx.moveTo(BTN.x + r, BTN.y);
      ctx.arcTo(BTN.x + BTN.w, BTN.y, BTN.x + BTN.w, BTN.y + BTN.h, r);
      ctx.arcTo(BTN.x + BTN.w, BTN.y + BTN.h, BTN.x, BTN.y + BTN.h, r);
      ctx.arcTo(BTN.x, BTN.y + BTN.h, BTN.x, BTN.y, r);
      ctx.arcTo(BTN.x, BTN.y, BTN.x + BTN.w, BTN.y, r);
      ctx.closePath();
      ctx.fillStyle = enabled ? '#ffb020' : 'rgba(120, 130, 160, 0.35)';
      ctx.fill();
      ctx.fillStyle = enabled ? '#0b1020' : 'rgba(200, 210, 232, 0.5)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tk('roll'), BTN.x + BTN.w / 2, BTN.y + BTN.h / 2 + 1);
    }

    function drawOverlay(ctx, g) {
      if (g.state === 'playing') return;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        ctx.fillStyle = '#ffb020';
        ctx.font = 'bold 30px ' + FONT;
        ctx.fillText(tk('title'), W / 2, H / 2 - 60);
        ctx.fillStyle = '#c8d2e8';
        ctx.font = '13px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 14);
      } else {
        ctx.fillStyle = g.state === 'won' ? '#ffb020' : '#ff5f7a';
        ctx.font = 'bold 30px ' + FONT;
        ctx.fillText(g.state === 'won' ? tk('youWin') : tk('gameOver'), W / 2, H / 2 - 40);
      }
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 40);
      }
    }

    function draw(ctx, g) {
      // The caller applies the letterbox transform; draw in logical space.
      ctx.fillStyle = '#1a2334';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      drawBoard(ctx, g);
      drawLadders(ctx);
      drawSnakes(ctx);
      drawTokens(ctx, g);
      drawHUD(ctx, g);
      drawOverlay(ctx, g);
    }

    // ---- icon --------------------------------------------------------------
    function SnakesLaddersIcon() {
      return h('svg', {
        viewBox: '0 0 64 64',
        'aria-hidden': true,
        width: '100%',
        height: '100%',
      },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(240, 180, 60, 0.4)', strokeWidth: 2 }),
        // Green ladder.
        h('line', { x1: 15, y1: 54, x2: 24, y2: 10, stroke: '#2ec27e', strokeWidth: 3, strokeLinecap: 'round' }),
        h('line', { x1: 27, y1: 54, x2: 36, y2: 10, stroke: '#2ec27e', strokeWidth: 3, strokeLinecap: 'round' }),
        h('line', { x1: 17, y1: 46, x2: 29, y2: 46, stroke: '#2ec27e', strokeWidth: 2.4 }),
        h('line', { x1: 19, y1: 37, x2: 31, y2: 37, stroke: '#2ec27e', strokeWidth: 2.4 }),
        h('line', { x1: 21, y1: 28, x2: 33, y2: 28, stroke: '#2ec27e', strokeWidth: 2.4 }),
        h('line', { x1: 23, y1: 19, x2: 35, y2: 19, stroke: '#2ec27e', strokeWidth: 2.4 }),
        // Amber snake winding upward.
        h('path', {
          d: 'M 48 54 C 40 47, 58 41, 46 34 C 36 28, 56 22, 47 13',
          fill: 'none',
          stroke: '#f0b429',
          strokeWidth: 4.5,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 47, cy: 12, r: 4.5, fill: '#f0b429' }),
        h('circle', { cx: 45.5, cy: 11, r: 1.2, fill: '#0b1020' }),
        h('circle', { cx: 48.8, cy: 11, r: 1.2, fill: '#0b1020' }),
      );
    }

    // ---- game panel --------------------------------------------------------
    function SnakesLaddersGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Roll-button
      // and tap-to-start/restart taps already existed; only wording
      // changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');

        const g = createGame();
        let scale = 1;
        let dpr = 1;
        let raf = 0;
        let last = 0;
        let acc = 0;
        const STEP = 1000 / 60;

        function applySize() {
          const rect = wrap.getBoundingClientRect();
          let vw = rect.width - 16;
          let vh = rect.height - 16;
          if (vw <= 0 || vh <= 0) {
            // Fallback logical canvas when the wrapper reports no size yet.
            vw = W;
            vh = H;
          }
          dpr = Math.min(2, window.devicePixelRatio || 1);
          scale = Math.min(vw / W, vh / H);
          canvas.width = Math.round(W * scale * dpr);
          canvas.height = Math.round(H * scale * dpr);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        }

        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);
        applySize();

        function onKeyDown(e) {
          if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'KeyR') return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'playing') {
            if (e.code === 'KeyR' && g.phase !== 'idle') {
              // R restarts the game anytime.
              startGame(g);
              return;
            }
            g.press.roll = true;
          } else {
            g.press.start = true;
          }
        }

        function onPointerDown(e) {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / scale;
          const y = (e.clientY - rect.top) / scale;
          if (g.state !== 'playing') {
            g.press.start = true;
            return;
          }
          const enabled = g.phase === 'idle' && g.turn === 'you';
          if (enabled && x >= BTN.x && x <= BTN.x + BTN.w && y >= BTN.y && y <= BTN.y + BTN.h) {
            g.press.roll = true;
          }
        }

        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);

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
          if (steps === 5) acc = 0;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        }
        raf = requestAnimationFrame(frame);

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
            minHeight: 0,
            background: 'var(--dsw-alias-bg-layer-1)',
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
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-label)' } },
            props.t ? props.t('panel.label') : 'Snakes & Ladders',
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
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              padding: 8,
              minHeight: 0,
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': props.t ? props.t('title') : 'Snakes & Ladders',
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
          'snakes-ladders: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 91,
              locale: NS,
              label: () => t('panel.label'),
            },
            SnakesLaddersIcon,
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
            SnakesLaddersGame,
          ),
        );
      },
    };
  },
});