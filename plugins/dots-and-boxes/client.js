// Dots & Boxes — a client panel plugin: the classic pencil-and-paper
// dot game presented as a native Harness Web UI panel. Everything
// (game loop, rendering, input) runs in the browser on a Canvas 2D
// surface; the host side of this bundle is a stub. Left-nav entry
// (sidebar.panellist, order 77) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/dots-and-boxes',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'dots-and-boxes.panel';
    const PANEL_ID = 'dots-and-boxes';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Key sets are identical per locale.
    const DICTS = {
      en: {
        'panel.label': 'Dots & Boxes',
        title: 'Dots & Boxes',
        controls:
          'Mouse: hover + click a line · Keys: arrows move, Space/Enter draw, R restart',
        controlsTouch: 'Tap: draw a line · Keys: arrows move, Space/Enter draw, R restart',
        yourTurn: 'Your turn',
        youWin: 'You win!',
        gameOver: 'The computer wins',
        draw: 'Draw',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '点格棋',
        title: '点格棋',
        controls: '鼠标：悬停并点击线条 · 键盘：方向键移动，空格/回车画线，R 重开',
        controlsTouch: '点按：画线 · 键盘：方向键移动，空格/回车画线，R 重开',
        yourTurn: '你的回合',
        youWin: '你赢了！',
        gameOver: '电脑获胜',
        draw: '平局',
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
    // Touch support: line drawing already took pointer taps (turn-
    // gated, so same-tick extra taps only ever fire on an earned
    // extra turn) and menu/over taps start/restart natively. The
    // wave adds wording variants (tap-based controls hint). Auto-
    // detected via ontouchstart / maxTouchPoints / (pointer:
    // coarse), re-checked on resize / orientation changes.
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
    // Board geometry. 6x6 dots => 5x5 = 25 boxes. Segments:
    //   h[r][c] — horizontal line between dot (r,c) and (r,c+1)
    //   v[r][c] — vertical   line between dot (r,c) and (r+1,c)
    // Box (r,c) sides: top h[r][c], bottom h[r+1][c],
    //                  left v[r][c], right v[r+1][c].
    // ------------------------------------------------------------------
    const DOTS = 6; // dots per side
    const BOXES = DOTS - 1; // 5
    const S = 68; // dot spacing
    const OX = 40; // board origin x
    const OY = 100; // board origin y
    const HUD_H = 70;
    const W = OX * 2 + (DOTS - 1) * S; // 420
    const H = OY + (DOTS - 1) * S + 30; // 470

    // Player (amber) is 1, AI (teal) is 2.
    const AMBER = 1;
    const TEAL = 2;
    const AI_THINK_FRAMES = 21; // ~350 ms at 60 Hz
    const CLAIM_FRAMES = 18; // ~300 ms claim animation

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        phase: 'menu', // menu | playing | over
        frame: 0,
        turn: AMBER,
        result: null, // 'win' | 'lose' | 'draw'
        h: [], // horizontal segment owners
        v: [], // vertical segment owners
        box: [], // box owners
        score: { 1: 0, 2: 0 },
        claims: new Map(), // 'r,c' -> claim frame
        aiWait: AI_THINK_FRAMES,
        cursor: { r: 2, c: 2 },
        orient: 'h', // 'h' | 'v' for keyboard drawing
        hDir: 1, // last horizontal step (+1 right, -1 left)
        vDir: 1, // last vertical step (+1 down, -1 up)
        pressed: { start: false },
      };
      resetBoard(g);
      return g;
    }

    function resetBoard(g) {
      g.h = [];
      for (let r = 0; r < DOTS; r++) {
        g.h.push(new Array(DOTS - 1).fill(0));
      }
      g.v = [];
      for (let r = 0; r < DOTS - 1; r++) {
        g.v.push(new Array(DOTS).fill(0));
      }
      g.box = [];
      for (let r = 0; r < BOXES; r++) {
        g.box.push(new Array(BOXES).fill(0));
      }
      g.score[AMBER] = 0;
      g.score[TEAL] = 0;
      g.claims.clear();
      g.turn = AMBER;
      g.result = null;
      g.aiWait = AI_THINK_FRAMES;
      g.cursor = { r: 2, c: 2 };
      g.orient = 'h';
      g.hDir = 1;
      g.vDir = 1;
    }

    function startGame(g) {
      resetBoard(g);
      g.phase = 'playing';
    }

    function inBox(r, c) {
      return r >= 0 && r < BOXES && c >= 0 && c < BOXES;
    }

    // Boxes touching a segment: horizontal h(r,c) touches (r-1,c),(r,c);
    // vertical v(r,c) touches (r,c-1),(r,c).
    function affectedBoxes(mv) {
      const out = [];
      if (mv.type === 'h') {
        if (inBox(mv.r - 1, mv.c)) out.push({ r: mv.r - 1, c: mv.c });
        if (inBox(mv.r, mv.c)) out.push({ r: mv.r, c: mv.c });
      } else {
        if (inBox(mv.r, mv.c - 1)) out.push({ r: mv.r, c: mv.c - 1 });
        if (inBox(mv.r, mv.c)) out.push({ r: mv.r, c: mv.c });
      }
      return out;
    }

    function sidesOf(g, r, c) {
      let n = 0;
      if (g.h[r][c] !== 0) n++;
      if (g.h[r + 1][c] !== 0) n++;
      if (g.v[r][c] !== 0) n++;
      if (g.v[r][c + 1] !== 0) n++;
      return n;
    }

    function legalMoves(g) {
      const moves = [];
      for (let r = 0; r < DOTS; r++) {
        for (let c = 0; c < DOTS - 1; c++) {
          if (g.h[r][c] === 0) moves.push({ type: 'h', r, c });
        }
      }
      for (let r = 0; r < DOTS - 1; r++) {
        for (let c = 0; c < DOTS; c++) {
          if (g.v[r][c] === 0) moves.push({ type: 'v', r, c });
        }
      }
      return moves;
    }

    function isLegal(g, mv) {
      if (mv.type === 'h') {
        return (
          mv.r >= 0 && mv.r < DOTS && mv.c >= 0 && mv.c < DOTS - 1 &&
          g.h[mv.r][mv.c] === 0
        );
      }
      return (
        mv.r >= 0 && mv.r < DOTS - 1 && mv.c >= 0 && mv.c < DOTS &&
        g.v[mv.r][mv.c] === 0
      );
    }

    // How many boxes the move would complete (3 sides before drawing).
    function completedCount(g, mv) {
      let n = 0;
      for (const b of affectedBoxes(mv)) {
        if (g.box[b.r][b.c] === 0 && sidesOf(g, b.r, b.c) === 3) n++;
      }
      return n;
    }

    // How many boxes would end up with 3 sides (a gift to the opponent).
    function createdCount(g, mv) {
      let n = 0;
      for (const b of affectedBoxes(mv)) {
        if (g.box[b.r][b.c] === 0 && sidesOf(g, b.r, b.c) === 2) n++;
      }
      return n;
    }

    function claimedAll(g) {
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < BOXES; c++) {
          if (g.box[r][c] === 0) return false;
        }
      }
      return true;
    }

    // Draw one segment. Completing boxes claims them and grants another
    // turn; otherwise the turn passes. Ends the game when all 25 boxes
    // are claimed.
    function applyMove(g, mv) {
      if (g.phase !== 'playing' || !isLegal(g, mv)) return;
      const who = g.turn;
      if (mv.type === 'h') g.h[mv.r][mv.c] = who;
      else g.v[mv.r][mv.c] = who;
      let completed = 0;
      for (const b of affectedBoxes(mv)) {
        if (g.box[b.r][b.c] === 0 && sidesOf(g, b.r, b.c) === 4) {
          g.box[b.r][b.c] = who;
          g.claims.set(b.r + ',' + b.c, g.frame);
          completed++;
        }
      }
      if (completed > 0) {
        g.score[who] += completed; // same player moves again
      } else {
        g.turn = who === AMBER ? TEAL : AMBER;
        g.aiWait = AI_THINK_FRAMES;
      }
      if (claimedAll(g)) {
        g.phase = 'over';
        if (g.score[AMBER] > g.score[TEAL]) g.result = 'win';
        else if (g.score[AMBER] < g.score[TEAL]) g.result = 'lose';
        else g.result = 'draw';
      }
    }

    // AI heuristic:
    //  1. take any move that completes boxes (greedily, most first);
    //  2. otherwise avoid moves that create 3-sided boxes, preferring
    //     center-biased choices with a little randomness;
    //  3. never play the last free side of a 3-sided box unless every
    //     remaining move does so.
    function aiPickMove(g) {
      const moves = legalMoves(g);
      if (!moves.length) return null;
      let best = null;
      let bestScore = Infinity;
      for (const mv of moves) {
        const comp = completedCount(g, mv);
        let s;
        if (comp > 0) {
          s = -comp * 10000 + Math.random() * 10;
        } else {
          const created = createdCount(g, mv);
          let mx, my;
          if (mv.type === 'h') {
            mx = mv.c + 0.5;
            my = mv.r;
          } else {
            mx = mv.c;
            my = mv.r + 0.5;
          }
          const bias =
            (Math.abs(mx - (BOXES + 1) / 2) + Math.abs(my - (BOXES + 1) / 2)) * 6;
          s = created * 1000 + bias + Math.random() * 8;
        }
        if (s < bestScore) {
          bestScore = s;
          best = mv;
        }
      }
      return best;
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.phase === 'playing') {
        if (g.turn === TEAL) {
          g.aiWait--;
          if (g.aiWait <= 0) {
            const mv = aiPickMove(g);
            if (mv) applyMove(g, mv);
            g.aiWait = AI_THINK_FRAMES;
          }
        }
      } else if (g.pressed.start) {
        startGame(g);
      }
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const AMBER_RGB = '255, 193, 94';
    const TEAL_RGB = '72, 214, 196';

    function dotX(c) {
      return OX + c * S;
    }
    function dotY(r) {
      return OY + r * S;
    }

    function segmentPoints(g, mv) {
      if (mv.type === 'h') {
        return [dotX(mv.c), dotY(mv.r), dotX(mv.c + 1), dotY(mv.r)];
      }
      return [dotX(mv.c), dotY(mv.r), dotX(mv.c), dotY(mv.r + 1)];
    }

    function strokeSegment(ctx, mv, color, width, glow) {
      const [x0, y0, x1, y1] = segmentPoints(null, mv);
      ctx.save();
      if (glow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.restore();
    }

    function drawBoxFill(ctx, g, r, c) {
      const x = OX + c * S + S / 2 - 24;
      const y = OY + r * S + S / 2 - 24;
      const size = 48;
      const owner = g.box[r][c];
      const rgb = owner === AMBER ? AMBER_RGB : TEAL_RGB;
      const claimFrame = g.claims.get(r + ',' + c);
      let alpha = 0.45;
      let flash = false;
      if (claimFrame !== undefined) {
        const age = g.frame - claimFrame;
        if (age < CLAIM_FRAMES) {
          alpha = 0.45 + 0.45 * (1 - age / CLAIM_FRAMES);
          flash = true;
        }
      }
      ctx.save();
      if (flash) {
        ctx.shadowColor = 'rgba(' + rgb + ', 0.9)';
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = 'rgba(' + rgb + ', ' + alpha.toFixed(3) + ')';
      ctx.fillRect(x, y, size, size);
      ctx.restore();
      // Small centered glyph: a diamond.
      const cx = OX + c * S + S / 2;
      const cy = OY + r * S + S / 2;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 6, cy);
      ctx.moveTo(cx, cy + 6);
      ctx.lineTo(cx - 6, cy);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 6, cy);
      ctx.lineTo(cx, cy + 6);
      ctx.lineTo(cx - 6, cy);
      ctx.closePath();
      ctx.fill();
    }

    function drawBoard(ctx, g, hover) {
      // Claimed boxes (behind lines).
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < BOXES; c++) {
          if (g.box[r][c] !== 0) drawBoxFill(ctx, g, r, c);
        }
      }
      // Drawn segments.
      for (let r = 0; r < DOTS; r++) {
        for (let c = 0; c < DOTS - 1; c++) {
          if (g.h[r][c] !== 0) {
            const rgb = g.h[r][c] === AMBER ? AMBER_RGB : TEAL_RGB;
            strokeSegment(ctx, { type: 'h', r, c }, 'rgba(' + rgb + ', 0.92)', 7, false);
          }
        }
      }
      for (let r = 0; r < DOTS - 1; r++) {
        for (let c = 0; c < DOTS; c++) {
          if (g.v[r][c] !== 0) {
            const rgb = g.v[r][c] === AMBER ? AMBER_RGB : TEAL_RGB;
            strokeSegment(ctx, { type: 'v', r, c }, 'rgba(' + rgb + ', 0.92)', 7, false);
          }
        }
      }
      // Hover preview (player turn only).
      if (hover && g.phase === 'playing' && g.turn === AMBER && isLegal(g, hover)) {
        strokeSegment(ctx, hover, 'rgba(' + AMBER_RGB + ', 0.4)', 7, true);
      }
      // Keyboard cursor: ring + faint preview of the pending segment.
      if (g.phase === 'playing' && g.turn === AMBER) {
        const cr = g.cursor.r;
        const cc = g.cursor.c;
        ctx.strokeStyle = 'rgba(255, 210, 62, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(dotX(cc), dotY(cr), 11, 0, Math.PI * 2);
        ctx.stroke();
        const mv = cursorSegment(g);
        if (mv && isLegal(g, mv)) {
          strokeSegment(ctx, mv, 'rgba(' + AMBER_RGB + ', 0.18)', 6, false);
        }
      }
      // Dots on top.
      for (let r = 0; r < DOTS; r++) {
        for (let c = 0; c < DOTS; c++) {
          const x = dotX(c);
          const y = dotY(r);
          ctx.fillStyle = 'rgba(159, 179, 209, 0.14)';
          ctx.beginPath();
          ctx.arc(x, y, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#8fa3c8';
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // The segment the keyboard cursor would draw right now: cursor to the
    // neighbor in the current orientation, preferring the last step
    // direction; null when the cursor sits on the edge in that axis.
    function cursorSegment(g) {
      const { r, c } = g.cursor;
      if (g.orient === 'h') {
        const a = { type: 'h', r, c: g.hDir > 0 ? c : c - 1 };
        const b = { type: 'h', r, c: g.hDir > 0 ? c + 1 : c };
        if (c + 1 < DOTS && g.hDir > 0) return b;
        if (c - 1 >= 0 && g.hDir < 0) return a;
        return null;
      }
      if (r + 1 < DOTS && g.vDir > 0) return { type: 'v', r, c };
      if (r - 1 >= 0 && g.vDir < 0) return { type: 'v', r: r - 1, c };
      return null;
    }

    function drawGlyphSquare(ctx, x, y, rgb, size) {
      ctx.fillStyle = 'rgba(' + rgb + ', 0.95)';
      const r = Math.max(2, size * 0.25);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + size - r, y);
      ctx.quadraticCurveTo(x + size, y, x + size, y + r);
      ctx.lineTo(x + size, y + size - r);
      ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
      ctx.lineTo(x + r, y + size);
      ctx.quadraticCurveTo(x, y + size, x, y + size - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(10, 15, 30, 0.9)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2;
      ctx.textBaseline = 'middle';
      // Amber score (left).
      drawGlyphSquare(ctx, 16, cy - 8, AMBER_RGB, 16);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(' + AMBER_RGB + ', 0.95)';
      ctx.textAlign = 'left';
      ctx.fillText(String(g.score[AMBER]), 40, cy + 1);
      // Teal score (right).
      ctx.textAlign = 'right';
      ctx.fillText(String(g.score[TEAL]), W - 40, cy + 1);
      drawGlyphSquare(ctx, W - 32, cy - 8, TEAL_RGB, 16);
      // Turn indicator (center).
      if (g.phase === 'playing' && g.turn === AMBER) {
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const label = tk('yourTurn');
        const tw = ctx.measureText(label).width;
        const total = tw + 24;
        const startX = W / 2 - total / 2;
        drawGlyphSquare(ctx, startX, cy - 7, AMBER_RGB, 14);
        ctx.fillStyle = 'rgba(' + AMBER_RGB + ', 0.95)';
        ctx.textAlign = 'left';
        ctx.fillText(label, startX + 22, cy + 1);
      }
    }

    function drawOverlayBase(ctx) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
    }

    function drawMenu(ctx, g) {
      drawOverlayBase(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(' + AMBER_RGB + ', 0.95)';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText(tk('title'), W / 2, OY + 90);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, OY + 135);
      if (blinkOn(g)) {
        ctx.fillStyle = 'rgba(' + TEAL_RGB + ', 0.95)';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, OY + 200);
      }
    }

    function drawGameOver(ctx, g) {
      drawOverlayBase(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let label, color;
      if (g.result === 'win') {
        label = tk('youWin');
        color = 'rgba(' + AMBER_RGB + ', 0.95)';
      } else if (g.result === 'lose') {
        label = tk('gameOver');
        color = 'rgba(' + TEAL_RGB + ', 0.95)';
      } else {
        label = tk('draw');
        color = '#9fb3d1';
      }
      ctx.fillStyle = color;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(label, W / 2, OY + 90);
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(' + AMBER_RGB + ', 0.95)';
      ctx.textAlign = 'right';
      ctx.fillText(String(g.score[AMBER]), W / 2 - 14, OY + 135);
      ctx.fillStyle = 'rgba(' + TEAL_RGB + ', 0.95)';
      ctx.textAlign = 'left';
      ctx.fillText(String(g.score[TEAL]), W / 2 + 14, OY + 135);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('—', W / 2, OY + 135);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, OY + 200);
      }
    }

    function draw(ctx, g, hover) {
      // Dark slate backdrop.
      ctx.fillStyle = '#0d1424';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g, hover);
      drawHUD(ctx, g);
      if (g.phase === 'menu') drawMenu(ctx, g);
      else if (g.phase === 'over') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile with a 3x3 dot grid, amber + teal lines,
    // one amber-filled box with a small crown.
    // ------------------------------------------------------------------
    function DotsAndBoxesIcon(props) {
      const size = props && props.size ? props.size : 24;
      const dots = [16, 32, 48];
      const children = [];
      // One amber-filled box with a crown, between dots (32,16)-(48,32).
      children.push(
        h('rect', {
          x: 34,
          y: 18,
          width: 12,
          height: 12,
          fill: 'rgba(255, 193, 94, 0.45)',
        }),
      );
      // Connecting lines: amber horizontals/verticals + teal ones.
      children.push(
        h('line', { x1: 16, y1: 16, x2: 32, y2: 16, stroke: '#ffc15e', strokeWidth: 3, strokeLinecap: 'round' }),
        h('line', { x1: 32, y1: 16, x2: 32, y2: 32, stroke: '#48d6c4', strokeWidth: 3, strokeLinecap: 'round' }),
        h('line', { x1: 32, y1: 32, x2: 48, y2: 32, stroke: '#48d6c4', strokeWidth: 3, strokeLinecap: 'round' }),
        h('line', { x1: 16, y1: 32, x2: 16, y2: 48, stroke: '#ffc15e', strokeWidth: 3, strokeLinecap: 'round' }),
        h('line', { x1: 32, y1: 48, x2: 48, y2: 48, stroke: '#48d6c4', strokeWidth: 3, strokeLinecap: 'round' }),
      );
      // Crown inside the amber box.
      children.push(
        h('path', {
          d: 'M35.5 27.5 L35.5 21 L38 24 L40 19.5 L42 24 L44.5 21 L44.5 27.5 Z',
          fill: '#ffd23e',
        }),
      );
      // Dot grid on top.
      for (const y of dots) {
        for (const x of dots) {
          children.push(h('circle', { cx: x, cy: y, r: 3, fill: '#9fb3d1' }));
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
          stroke: 'rgba(125, 150, 190, 0.4)',
          strokeWidth: 2,
        }),
        ...children,
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function DotsAndBoxesGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();
        let hover = null; // { type, r, c } under the pointer, if legal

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

        // Map pointer coordinates to game-space coordinates.
        function toGame(e) {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - rect.left) * W) / Math.max(1, rect.width),
            y: ((e.clientY - rect.top) * H) / Math.max(1, rect.height),
          };
        }

        // Distance from a point to a segment.
        function distToSegment(px, py, x0, y0, x1, y1) {
          const dx = x1 - x0;
          const dy = y1 - y0;
          const len2 = dx * dx + dy * dy;
          let t = len2 > 0 ? ((px - x0) * dx + (py - y0) * dy) / len2 : 0;
          t = Math.max(0, Math.min(1, t));
          const qx = x0 + t * dx;
          const qy = y0 + t * dy;
          return Math.hypot(px - qx, py - qy);
        }

        // Nearest legal segment to a game-space point, within a radius.
        function nearestLegalSegment(g, x, y) {
          let best = null;
          let bestD = 22; // game-space pick radius
          for (const mv of legalMoves(g)) {
            const [x0, y0, x1, y1] = segmentPoints(null, mv);
            const d = distToSegment(x, y, x0, y0, x1, y1);
            if (d < bestD) {
              bestD = d;
              best = mv;
            }
          }
          return best;
        }

        const onPointerMove = (e) => {
          const p = toGame(e);
          hover = g.phase === 'playing' ? nearestLegalSegment(g, p.x, p.y) : null;
        };
        const onPointerLeave = () => {
          hover = null;
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.phase === 'menu' || g.phase === 'over') {
            startGame(g);
            return;
          }
          if (g.phase !== 'playing' || g.turn !== AMBER) return;
          const p = toGame(e);
          const mv = nearestLegalSegment(g, p.x, p.y);
          if (mv) applyMove(g, mv);
        };

        // Keyboard input: arrows move the cursor dot to dot (and pick the
        // orientation), Space/Enter draw from the cursor, R restarts,
        // Enter/Space start or restart on menus. All game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'Enter',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startGame(g);
            return;
          }
          if (g.phase === 'menu' || g.phase === 'over') {
            if (e.code === 'Enter' || e.code === 'Space') g.pressed.start = true;
            return;
          }
          if (g.phase !== 'playing' || g.turn !== AMBER) return;
          const cur = g.cursor;
          if (e.code === 'ArrowLeft') {
            cur.c = Math.max(0, cur.c - 1);
            g.orient = 'h';
            g.hDir = -1;
          } else if (e.code === 'ArrowRight') {
            cur.c = Math.min(DOTS - 1, cur.c + 1);
            g.orient = 'h';
            g.hDir = 1;
          } else if (e.code === 'ArrowUp') {
            cur.r = Math.max(0, cur.r - 1);
            g.orient = 'v';
            g.vDir = -1;
          } else if (e.code === 'ArrowDown') {
            cur.r = Math.min(DOTS - 1, cur.r + 1);
            g.orient = 'v';
            g.vDir = 1;
          } else if (e.code === 'Enter' || e.code === 'Space') {
            // Draw from the cursor in the chosen orientation; fall back
            // to the opposite side when the preferred one is unusable.
            let mv = cursorSegment(g);
            if (!mv || !isLegal(g, mv)) {
              if (g.orient === 'h') {
                g.hDir = -g.hDir;
                mv = cursorSegment(g);
                if (!mv || !isLegal(g, mv)) {
                  g.hDir = -g.hDir;
                  return;
                }
              } else {
                g.vDir = -g.vDir;
                mv = cursorSegment(g);
                if (!mv || !isLegal(g, mv)) {
                  g.vDir = -g.vDir;
                  return;
                }
              }
            }
            applyMove(g, mv);
          }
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
          draw(ctx, g, hover);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 640;
          vh = 700;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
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
              background: '#0d1424',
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
          'dots-and-boxes: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 77,
              locale: NS,
              label: () => t('panel.label'),
            },
            DotsAndBoxesIcon,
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
            DotsAndBoxesGame,
          ),
        );
      },
    };
  },
});