// Nim — a client panel plugin: the classic subtraction game presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 78) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/nim',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'nim.panel';
    const PANEL_ID = 'nim';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Nim',
        title: 'Nim',
        controls:
          'Click a pile to select · Up/Down: how many · Enter: take · R: restart',
        controlsTouch: 'Tap a pile: select · Tap again: count · Tap elsewhere: take · R: restart',
        yourTurn: 'Your turn',
        youWin: 'You win!',
        gameOver: 'Game over',
        pressStart: 'PRESS ENTER TO PLAY',
        pressStartTouch: 'TAP TO PLAY',
      },

      zh: {
        'panel.label': '尼姆游戏',
        title: '尼姆游戏',
        controls: '点击棋堆选择 · ↑/↓ 调整数量 · 回车拿取 · R 重新开始',
        controlsTouch: '点按棋堆选择 · 再点调整数量 · 点空白处拿取 · R 重新开始',
        yourTurn: '你的回合',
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
    // Touch support: pile taps already select/increment (menu taps
    // start/restart natively via pressed.confirm), but committing a
    // take was keyboard-only (Enter/Space). The wave adds tap-
    // elsewhere-to-confirm, gated to touch UI so mouse behavior is
    // unchanged, plus wording variants. Auto-detected via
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

    // ------------------------------------------------------------------
    // Board geometry. Three pile rows on a 640x700 canvas; each row shows
    // up to 7 fixed orb slots so positions stay stable as piles shrink.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const HUD_H = 64;
    const ROW_Y = [200, 370, 540];
    const SLOTS = 7;
    const SPACING = 34;
    const ORB_R = 13;
    const START_X = (W - SLOTS * SPACING) / 2 + SPACING / 2;

    const START_PILES = [3, 5, 7];
    const AI_DELAY_TICKS = 24; // ~400 ms at 60 Hz
    const ANIM_TICKS = 15; // ~250 ms shrink/fade for taken orbs

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | win | lose
        frame: 0,
        piles: START_PILES.slice(),
        turn: 'player', // player | ai
        selected: -1,
        takeCount: 0,
        anims: [], // [{pile, slot, born, who}]
        aiStart: 0,
        aiMove: null,
        pressed: { confirm: false, restart: false },
      };
      return g;
    }

    function newGame(g) {
      g.piles = START_PILES.slice();
      g.state = 'playing';
      g.turn = 'player';
      g.selected = -1;
      g.takeCount = 0;
      g.anims = [];
      g.aiMove = null;
    }

    function totalOf(g) {
      return g.piles[0] + g.piles[1] + g.piles[2];
    }

    function nextNonEmpty(g, from, dir) {
      for (let step = 1; step <= 3; step++) {
        const i = (from + dir * step + 3 * 3) % 3;
        if (g.piles[i] > 0) return i;
      }
      return -1;
    }

    function cyclePile(g, dir) {
      const i =
        g.selected >= 0 ? nextNonEmpty(g, g.selected, dir) : nextNonEmpty(g, -1 + (dir > 0 ? 0 : 1), dir);
      if (i >= 0) {
        g.selected = i;
        if (g.takeCount < 1 || g.takeCount > g.piles[i]) g.takeCount = 1;
      }
    }

    function adjustCount(g, delta) {
      if (g.selected < 0 || g.piles[g.selected] === 0) {
        const i = nextNonEmpty(g, -1, 1);
        if (i >= 0) {
          g.selected = i;
          g.takeCount = 1;
        }
        return;
      }
      const max = g.piles[g.selected];
      g.takeCount = Math.min(max, Math.max(1, g.takeCount + delta));
    }

    // OPTIMAL AI. Nim-sum (XOR of pile sizes): when nonzero, take exactly
    // the amount that zeroes it; when zero (a losing position), take 1
    // from the largest pile and hope the opponent slips.
    function aiChoose(piles) {
      const nim = piles[0] ^ piles[1] ^ piles[2];
      if (nim !== 0) {
        for (let i = 0; i < 3; i++) {
          if (piles[i] > 0 && (piles[i] ^ nim) < piles[i]) {
            return { pile: i, count: piles[i] - (piles[i] ^ nim) };
          }
        }
      }
      let big = 0;
      for (let i = 1; i < 3; i++) if (piles[i] > piles[big]) big = i;
      return { pile: big, count: 1 };
    }

    function applyMove(g, who, move) {
      const i = move.pile;
      const n = move.count;
      const start = g.piles[i];
      g.piles[i] = start - n;
      for (let k = start - n; k < start; k++) {
        g.anims.push({ pile: i, slot: k, born: g.frame, who });
      }
      g.selected = -1;
      g.takeCount = 0;
      // Normal play: whoever takes the LAST object wins.
      if (totalOf(g) === 0) {
        g.state = who === 'player' ? 'win' : 'lose';
        return;
      }
      if (who === 'player') {
        g.turn = 'ai';
        g.aiStart = g.frame;
        g.aiMove = aiChoose(g.piles);
      } else {
        g.turn = 'player';
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      g.anims = g.anims.filter((a) => g.frame - a.born < ANIM_TICKS);
      if (g.pressed.restart || (g.pressed.confirm && g.state !== 'playing')) {
        newGame(g);
        g.pressed.confirm = false;
        g.pressed.restart = false;
        return;
      }
      if (g.state === 'playing') {
        if (g.turn === 'player') {
          if (
            g.pressed.confirm &&
            g.selected >= 0 &&
            g.takeCount >= 1 &&
            g.takeCount <= g.piles[g.selected]
          ) {
            applyMove(g, 'player', { pile: g.selected, count: g.takeCount });
          }
        } else if (g.aiMove && g.frame - g.aiStart >= AI_DELAY_TICKS) {
          applyMove(g, 'ai', g.aiMove);
          g.aiMove = null;
        }
      }
      g.pressed.confirm = false;
      g.pressed.restart = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawOrb(ctx, x, y, r, cIn, cOut, alpha) {
      const gr = ctx.createRadialGradient(
        x - r * 0.3,
        y - r * 0.35,
        r * 0.15,
        x,
        y,
        r,
      );
      gr.addColorStop(0, cIn);
      gr.addColorStop(1, cOut);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      // Highlight glint.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.4, Math.max(1.2, r * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function rowBox(i) {
      return {
        x: START_X - 24,
        y: ROW_Y[i] - 27,
        w: (SLOTS - 1) * SPACING + 48,
        h: 54,
      };
    }

    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1a';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      // Turn indicator: amber glyph + yourTurn text on the player turn;
      // a pulsing teal glyph while the AI thinks.
      if (g.turn === 'player') {
        drawOrb(ctx, 26, cy, 7, '#ffd98a', '#b06e14', 1);
        ctx.textAlign = 'left';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillStyle = '#f5b942';
        ctx.fillText(tk('yourTurn'), 44, cy);
      } else {
        const pulse = 0.55 + 0.45 * Math.sin(g.frame * 0.25);
        drawOrb(ctx, 26, cy, 7, '#7ef0dd', '#0e5a50', pulse);
      }
      // Remaining total, right-aligned; digits are locale-neutral.
      ctx.textAlign = 'right';
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(String(totalOf(g)), W - 24, cy);
    }

    function drawPiles(ctx, g) {
      for (let i = 0; i < 3; i++) {
        const y = ROW_Y[i];
        const count = g.piles[i];
        // Pile count digit on the left; locale-neutral.
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 16px "Courier New", Courier, monospace';
        ctx.fillStyle = '#5d6d8f';
        ctx.fillText(String(count), START_X - 40, y);

        const selected = g.selected === i;
        // Selection outline in the player color.
        if (selected && g.state === 'playing') {
          const b = rowBox(i);
          ctx.strokeStyle = 'rgba(245, 185, 66, 0.85)';
          ctx.lineWidth = 2;
          roundRect(ctx, b.x, b.y, b.w, b.h, 10);
          ctx.stroke();
        }
        // AI "thinking" pulse on the pile it is about to take from.
        if (
          g.state === 'playing' &&
          g.turn === 'ai' &&
          g.aiMove &&
          g.aiMove.pile === i
        ) {
          const b = rowBox(i);
          const pulse = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(g.frame * 0.3));
          ctx.strokeStyle = 'rgba(94, 234, 212, ' + pulse.toFixed(3) + ')';
          ctx.lineWidth = 2;
          roundRect(ctx, b.x, b.y, b.w, b.h, 10);
          ctx.stroke();
        }
        // Remaining orbs fill the fixed slots from the left.
        for (let k = 0; k < count; k++) {
          const x = START_X + k * SPACING;
          if (selected) drawOrb(ctx, x, y, ORB_R, '#ffd98a', '#b06e14', 1);
          else drawOrb(ctx, x, y, ORB_R, '#aebdd8', '#3b4a68', 1);
        }
      }
      // Taken-orb shrink/fade animation.
      for (const a of g.anims) {
        const p = (g.frame - a.born) / ANIM_TICKS;
        const x = START_X + a.slot * SPACING;
        const y = ROW_Y[a.pile];
        const r = ORB_R * Math.max(0, 1 - p);
        if (r <= 0.5) continue;
        if (a.who === 'ai') drawOrb(ctx, x, y, r, '#7ef0dd', '#0e5a50', 1 - p);
        else drawOrb(ctx, x, y, r, '#ffd98a', '#b06e14', 1 - p);
      }
      // Count badge above the selected pile (digits are locale-neutral).
      if (
        g.state === 'playing' &&
        g.selected >= 0 &&
        g.takeCount >= 1
      ) {
        const y = ROW_Y[g.selected];
        const bw = 56;
        const bh = 26;
        const bx = W / 2 - bw / 2;
        const by = y - 46 - bh / 2;
        ctx.fillStyle = '#f5b942';
        roundRect(ctx, bx, by, bw, bh, 8);
        ctx.fill();
        ctx.fillStyle = '#1a1206';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(String(g.takeCount), W / 2, by + bh / 2 + 1);
      }
    }

    function drawOverlayPanel(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 20, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    function drawMenu(ctx, g) {
      drawOverlayPanel(ctx, g);
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title').toUpperCase(), W / 2, 280);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 330);
      if (blinkOn(g)) {
        ctx.fillStyle = '#f5b942';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 400);
      }
    }

    function drawEnd(ctx, g) {
      drawOverlayPanel(ctx, g);
      const won = g.state === 'win';
      ctx.fillStyle = won ? '#f5b942' : '#e05f6a';
      ctx.font = 'bold 28px "Courier New", Courier, monospace';
      ctx.fillText(tk(won ? 'youWin' : 'gameOver'), W / 2, 310);
      if (blinkOn(g)) {
        ctx.fillStyle = '#f5b942';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 390);
      }
    }

    function draw(ctx, g) {
      // Dark slate backdrop.
      ctx.fillStyle = '#0d1420';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
      drawPiles(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win' || g.state === 'lose') drawEnd(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile with three rows of glowing orbs
    // (3/5/7 pattern) and a cursor glyph.
    // ------------------------------------------------------------------
    function NimIcon(props) {
      const size = props && props.size ? props.size : 24;
      const rows = [
        { y: 16, n: 3 },
        { y: 32, n: 5 },
        { y: 48, n: 7 },
      ];
      const orbs = [];
      for (const row of rows) {
        const x0 = 32 - ((row.n - 1) * 8) / 2;
        for (let k = 0; k < row.n; k++) {
          orbs.push(
            h('circle', {
              key: row.y + '-' + k,
              cx: x0 + k * 8,
              cy: row.y,
              r: 3.4,
              fill: '#f0c060',
            }),
            h('circle', {
              key: row.y + '-' + k + '-hl',
              cx: x0 + k * 8 - 1,
              cy: row.y - 1,
              r: 1,
              fill: 'rgba(255, 255, 255, 0.8)',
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
          stroke: 'rgba(240, 192, 96, 0.45)',
          strokeWidth: 2,
        }),
        ...orbs,
        // Cursor glyph pointing at the bottom row.
        h('path', {
          d: 'M44 40 L54 45 L49.5 46.5 L52 51.5 L50 52.5 L47.5 47.5 L44 51 Z',
          fill: '#e8eefc',
          stroke: '#0b1020',
          strokeWidth: 1,
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function NimGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording + tap-to-confirm.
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

        // Keyboard input: Left/Right switch pile, Up/Down change the
        // count, Space/Enter confirm (or start/restart on menus), R
        // restarts. All game keys are preventDefault'ed so the page
        // never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'KeyA',
          'KeyD',
          'KeyW',
          'KeyS',
          'Enter',
          'Space',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          const c = e.code;
          if (c === 'KeyR') {
            g.pressed.restart = true;
            return;
          }
          if (g.state !== 'playing') {
            if (c === 'Enter' || c === 'Space') g.pressed.confirm = true;
            return;
          }
          if (g.turn !== 'player') return;
          switch (c) {
            case 'ArrowLeft':
            case 'KeyA':
              cyclePile(g, -1);
              break;
            case 'ArrowRight':
            case 'KeyD':
              cyclePile(g, 1);
              break;
            case 'ArrowUp':
            case 'KeyW':
              adjustCount(g, 1);
              break;
            case 'ArrowDown':
            case 'KeyS':
              adjustCount(g, -1);
              break;
            case 'Enter':
            case 'Space':
              g.pressed.confirm = true;
              break;
          }
        };

        // Pointer input: click a pile to select it (count 1); click the
        // same pile again to increment, wrapping to deselection past the
        // pile size. On menus, any click starts/restarts.
        const onPointer = (e) => {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = (e.clientX - rect.left) * (W / rect.width);
          const y = (e.clientY - rect.top) * (H / rect.height);
          if (g.state !== 'playing') {
            g.pressed.confirm = true;
            return;
          }
          if (g.turn !== 'player') return;
          const halfW = ((SLOTS - 1) * SPACING) / 2 + 24;
          for (let i = 0; i < 3; i++) {
            if (g.piles[i] === 0) continue;
            if (
              Math.abs(y - ROW_Y[i]) <= 44 &&
              Math.abs(x - W / 2) <= halfW
            ) {
              if (g.selected !== i) {
                g.selected = i;
                g.takeCount = 1;
              } else {
                g.takeCount += 1;
                if (g.takeCount > g.piles[i]) {
                  g.selected = -1;
                  g.takeCount = 0;
                }
              }
              return;
            }
          }
          // Touch wave: tapping outside every pile row confirms the
          // pending take (keyboard Enter/Space does the same). Gated
          // to touch UI so mouse behavior is unchanged.
          if (
            touchUIFlag &&
            g.selected >= 0 &&
            g.takeCount >= 1 &&
            g.takeCount <= g.piles[g.selected]
          ) {
            g.pressed.confirm = true;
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
          draw(ctx, g);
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
              background: '#0d1420',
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
          'nim: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 78,
              locale: NS,
              label: () => t('panel.label'),
            },
            NimIcon,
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
            NimGame,
          ),
        );
      },
    };
  },
});