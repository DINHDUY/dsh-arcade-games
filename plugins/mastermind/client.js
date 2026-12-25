// Mastermind — a client panel plugin: the classic "crack the hidden color
// code" deduction game presented as a native Harness Web UI panel. Everything
// (game loop, rendering, input) runs in the browser; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 68) plus a
// main-area panel page. Pure Canvas 2D + React.createElement only.
window.__ModuleLoader__.load({
  id: '@local/mastermind',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'mastermind.panel';
    const PANEL_ID = 'mastermind';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Mastermind',
        title: 'Mastermind',
        controls:
          'Click a slot or \u2190/\u2192 move \u00b7 1\u20136 pick color \u00b7 Enter/\u2193 submit \u00b7 Backspace clear',
        controlsTouch: 'Tap a slot or color to fill · Tap the board to submit',
        guess: 'GUESS',
        attempts: 'TRIES',
        wins: 'WINS',
        youWin: 'YOU CRACKED THE CODE!',
        gameOver: 'OUT OF GUESSES',
        pressStart: 'PRESS ENTER TO PLAY',
        pressStartTouch: 'TAP TO PLAY',
      },

      zh: {
        'panel.label': '猜色码',
        title: '猜色码',
        controls:
          '点击色槽或 \u2190/\u2192 移动 \u00b7 1\u20136 选色 \u00b7 回车/\u2193 提交 \u00b7 退格清空',
        controlsTouch: '点按色槽或颜色填写 · 点击棋盘提交',
        guess: '猜',
        attempts: '已试',
        wins: '连胜',
        youWin: '你猜中了密码！',
        gameOver: '次数用完了',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: slots and palette swatches already respond to
    // pointer taps (each tap is an independent, order-preserving
    // action — multi-touch safe with no ownership changes), and
    // tap-anywhere restarts. The wave adds the missing touch-only
    // submit: tapping the board (above the palette) submits the
    // current guess; submitGuess already ignores unfilled rows,
    // so early taps are harmless no-ops. Gated to touch pointer
    // events — mouse/keyboard behavior is untouched. Wording
    // variants for touch UI. Auto-detected via ontouchstart /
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

    // Six distinct hues; each peg also carries a shape glyph so the board
    // stays readable for colorblind players. Duplicates are allowed
    // (classic Mastermind rules).
    const COLORS = [
      { fill: '#ff4d5a', glyph: 'circle' }, // red
      { fill: '#ffb020', glyph: 'triangle' }, // amber
      { fill: '#3ddc68', glyph: 'square' }, // green
      { fill: '#38d6e0', glyph: 'diamond' }, // cyan
      { fill: '#4d8dff', glyph: 'ring' }, // blue
      { fill: '#b06cff', glyph: 'hex' }, // violet
    ];
    const N_COLORS = COLORS.length;
    const STEP = 1000 / 60; // fixed 60Hz logic step (ms)

    // ------------------------------------------------------------------
    // Board geometry (logical canvas coordinates).
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const HUD_H = 48;
    const ROWS = 10; // guess rows on the board
    const CODE_LEN = 4; // pegs per code
    const ROW_H = 48; // fits ten rows without scrolling
    const BOARD_TOP = HUD_H + 16; // first row strip top
    const ROW_LEFT = 24;
    const ROW_RIGHT = W - 24;
    const ROW_NUM_X = 46;
    const CODE_X0 = 104; // first code-peg center x
    const CODE_DX = 52; // code-peg spacing
    const PEG_R = 16;
    const FB_X0 = 468; // first feedback-peg center x
    const FB_DX = 52;
    const FB_R = 12;
    const PAL_TOP = BOARD_TOP + ROWS * ROW_H + 16; // palette strip top (560)
    const PAL_PAD = 8;
    const SWATCH_R = 26;
    const SWATCH_GAP = 82;
    const SWATCH_X0 = W / 2 - (N_COLORS * SWATCH_GAP) / 2 + SWATCH_GAP / 2; // 115
    const SWATCH_Y = PAL_TOP + 54;

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // 'menu' | 'playing' | 'win' | 'lose'
        frame: 0,
        wins: 0, // streak kept in memory across rounds
        secret: [0, 0, 0, 0],
        rows: [], // submitted guesses: { pegs, blacks, whites }
        cur: [null, null, null, null], // colors (0..5) of the active row
        cursor: 0, // active slot in the active row
        anim: -1, // row index playing its slide-in animation
        animT: 0,
      };
    }

    function newSecret() {
      const s = [];
      for (let i = 0; i < CODE_LEN; i++) {
        s.push(Math.floor(Math.random() * N_COLORS));
      }
      return s;
    }

    function newGame(g) {
      g.secret = newSecret();
      g.rows = [];
      g.cur = [null, null, null, null];
      g.cursor = 0;
      g.anim = -1;
      g.animT = 0;
      g.state = 'playing';
    }

    // Standard two-pass Mastermind counting with duplicates: first exact
    // color+position matches (black pegs), then leftover colors matched
    // against the remaining secret multiset (white pegs).
    function score(guess, secret) {
      const sCount = new Array(N_COLORS).fill(0);
      let blacks = 0;
      const leftovers = [];
      for (let i = 0; i < CODE_LEN; i++) {
        if (guess[i] === secret[i]) blacks += 1;
        else leftovers.push(guess[i]);
        sCount[secret[i]] += 1;
      }
      let whites = 0;
      for (let k = 0; k < leftovers.length; k++) {
        const c = leftovers[k];
        if (sCount[c] > 0) {
          sCount[c] -= 1;
          whites += 1;
        }
      }
      return [blacks, whites];
    }

    function submitGuess(g) {
      if (g.state !== 'playing') return;
      for (let i = 0; i < CODE_LEN; i++) {
        if (g.cur[i] === null) return; // need all four slots filled
      }
      const [blacks, whites] = score(g.cur, g.secret);
      g.rows.push({ pegs: g.cur.slice(), blacks, whites });
      g.anim = g.rows.length - 1;
      g.animT = 0;
      g.cur = [null, null, null, null];
      g.cursor = 0;
      if (blacks === CODE_LEN) {
        g.wins += 1;
        g.state = 'win';
      } else if (g.rows.length >= ROWS) {
        g.state = 'lose';
      }
    }

    // Per-step advance (fixed 60Hz). Input mutates state directly in the
    // event handlers; the loop only drives frames and animation.
    function update(g) {
      g.frame += 1;
      if (g.anim >= 0) {
        g.animT += 1;
        if (g.animT >= 14) {
          g.anim = -1;
          g.animT = 0;
        }
      }
    }

    // ------------------------------------------------------------------
    // Canvas drawing helpers.
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawGlyph(ctx, x, y, r, glyph) {
      const s = r * 0.58;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.85)';
      ctx.beginPath();
      if (glyph === 'circle') {
        ctx.arc(x, y, s * 0.62, 0, Math.PI * 2);
        ctx.fill();
      } else if (glyph === 'triangle') {
        ctx.moveTo(x, y - s * 0.95);
        ctx.lineTo(x + s * 0.9, y + s * 0.7);
        ctx.lineTo(x - s * 0.9, y + s * 0.7);
        ctx.closePath();
        ctx.fill();
      } else if (glyph === 'square') {
        ctx.fillRect(x - s * 0.6, y - s * 0.6, s * 1.2, s * 1.2);
      } else if (glyph === 'diamond') {
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s * 0.85, y);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s * 0.85, y);
        ctx.closePath();
        ctx.fill();
      } else if (glyph === 'ring') {
        ctx.strokeStyle = 'rgba(8, 12, 24, 0.85)';
        ctx.lineWidth = Math.max(2, s * 0.38);
        ctx.arc(x, y, s * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // hex
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * Math.PI) / 3;
          const px = x + Math.cos(a) * s * 0.85;
          const py = y + Math.sin(a) * s * 0.85;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // Glossy color peg with a shape glyph and a specular highlight.
    function drawPeg(ctx, x, y, r, colorIdx) {
      const c = COLORS[colorIdx];
      ctx.fillStyle = c.fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawGlyph(ctx, x, y, r, c.glyph);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(
        x - r * 0.35,
        y - r * 0.42,
        Math.max(1.5, r * 0.2),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Dark outlined circle for an empty code slot.
    function drawEmptySlot(ctx, x, y, r, highlight) {
      ctx.fillStyle = '#1a2233';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(255, 176, 32, 0.9)'
        : 'rgba(150, 170, 205, 0.35)';
      ctx.lineWidth = highlight ? 2 : 1.5;
      ctx.stroke();
    }

    // Feedback peg: 'black' = right color right position, 'white' = right
    // color wrong position, null = empty slot.
    function drawFeedback(ctx, x, y, r, kind) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (kind === 'black') {
        ctx.fillStyle = '#12151d';
        ctx.fill();
        ctx.strokeStyle = 'rgba(205, 215, 235, 0.55)';
      } else if (kind === 'white') {
        ctx.fillStyle = '#eef1f7';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
      } else {
        ctx.fillStyle = '#161d2c';
        ctx.fill();
        ctx.strokeStyle = 'rgba(150, 170, 205, 0.3)';
      }
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0d1322';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(150, 170, 205, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      const guessNo =
        g.state === 'playing'
          ? g.rows.length + 1
          : Math.max(1, g.rows.length);
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = '#9fb0cc';
      ctx.textAlign = 'left';
      ctx.fillText(tk('guess') + ' ' + guessNo, 20, HUD_H / 2);
      ctx.textAlign = 'center';
      ctx.fillText(tk('attempts') + ' ' + g.rows.length, W / 2, HUD_H / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd479';
      ctx.fillText(tk('wins') + ' ' + g.wins, W - 20, HUD_H / 2);
    }

    function drawRowStrip(ctx, y, active) {
      rr(ctx, ROW_LEFT, y + 2, ROW_RIGHT - ROW_LEFT, ROW_H - 4, 8);
      ctx.fillStyle = active
        ? 'rgba(255, 176, 32, 0.08)'
        : 'rgba(150, 170, 205, 0.05)';
      ctx.fill();
      if (active) {
        ctx.strokeStyle = 'rgba(255, 176, 32, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    function drawBoard(ctx, g) {
      const playing = g.state === 'playing';
      for (let i = 0; i < ROWS; i++) {
        const top = BOARD_TOP + i * ROW_H;
        const cy = top + ROW_H / 2;
        const isActive = playing && i === g.rows.length;
        const submitted = i < g.rows.length;
        if (isActive) drawRowStrip(ctx, top, true);
        else if (submitted) drawRowStrip(ctx, top, false);

        // Slide-in animation for a freshly submitted row.
        let dx = 0;
        let alpha = 1;
        if (g.anim === i && g.anim >= 0) {
          const p = Math.min(1, g.animT / 14);
          const ease = 1 - (1 - p) * (1 - p);
          dx = (1 - ease) * 90;
          alpha = 0.35 + 0.65 * ease;
        }
        if (submitted && !isActive) alpha *= 0.82; // dimmed older rows

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(dx, 0);

        // Row number.
        ctx.fillStyle = 'rgba(159, 176, 204, 0.5)';
        ctx.font = '12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), ROW_NUM_X, cy);

        if (submitted) {
          const row = g.rows[i];
          for (let k = 0; k < CODE_LEN; k++) {
            drawPeg(ctx, CODE_X0 + k * CODE_DX, cy, PEG_R, row.pegs[k]);
          }
          for (let k = 0; k < 2; k++) {
            const kind =
              k < row.blacks ? 'black' : k < row.blacks + row.whites ? 'white' : null;
            drawFeedback(ctx, FB_X0 + k * FB_DX, cy, FB_R, kind);
          }
        } else if (isActive) {
          for (let k = 0; k < CODE_LEN; k++) {
            const cx = CODE_X0 + k * CODE_DX;
            if (g.cur[k] === null) {
              drawEmptySlot(ctx, cx, cy, PEG_R, true);
            } else {
              drawPeg(ctx, cx, cy, PEG_R, g.cur[k]);
              if (k === g.cursor) {
                ctx.strokeStyle = 'rgba(255, 212, 121, 0.9)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(cx, cy, PEG_R + 4, 0, Math.PI * 2);
                ctx.stroke();
              }
            }
          }
          // Cursor marker on an empty slot.
          if (g.cur[g.cursor] === null) {
            const cx = CODE_X0 + g.cursor * CODE_DX;
            ctx.strokeStyle = 'rgba(255, 212, 121, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, PEG_R + 4, 0, Math.PI * 2);
            ctx.stroke();
          }
          for (let k = 0; k < 2; k++) {
            drawFeedback(ctx, FB_X0 + k * FB_DX, cy, FB_R, null);
          }
        } else {
          for (let k = 0; k < CODE_LEN; k++) {
            drawEmptySlot(ctx, CODE_X0 + k * CODE_DX, cy, PEG_R, false);
          }
          for (let k = 0; k < 2; k++) {
            drawFeedback(ctx, FB_X0 + k * FB_DX, cy, FB_R, null);
          }
        }
        ctx.restore();
      }
    }

    function drawPalette(ctx, g) {
      if (g.state !== 'playing') return;
      rr(ctx, ROW_LEFT, PAL_TOP, ROW_RIGHT - ROW_LEFT, H - PAL_TOP - 16, 10);
      ctx.fillStyle = '#0d1322';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 170, 205, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let i = 0; i < N_COLORS; i++) {
        const cx = SWATCH_X0 + i * SWATCH_GAP;
        drawPeg(ctx, cx, SWATCH_Y, SWATCH_R, i);
        // Key hint (digits are locale-neutral).
        ctx.fillStyle = 'rgba(159, 176, 204, 0.6)';
        ctx.font = '11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), cx, SWATCH_Y + SWATCH_R + 16);
      }
    }

    function blinkOn(g) {
      return Math.floor(g.frame / 30) % 2 === 0;
    }

    function drawPressStart(ctx, g, y) {
      if (!blinkOn(g)) return;
      ctx.fillStyle = '#ffd479';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, y);
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);

      if (g.state === 'menu') {
        ctx.fillStyle = '#e8edf6';
        ctx.font = 'bold 32px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tk('title'), W / 2, H / 2 - 90);

        // Demo row of pegs + feedback.
        for (let k = 0; k < CODE_LEN; k++) {
          drawPeg(ctx, W / 2 - 78 + k * 52, H / 2 - 20, PEG_R, k);
        }
        drawFeedback(ctx, W / 2 + 150, H / 2 - 20, FB_R, 'black');
        drawFeedback(ctx, W / 2 + 202, H / 2 - 20, FB_R, 'white');

        ctx.fillStyle = '#9fb0cc';
        ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 + 40);
        drawPressStart(ctx, g, H / 2 + 100);
        return;
      }

      if (g.state === 'win') {
        ctx.fillStyle = '#5df08a';
        ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tk('youWin'), W / 2, H / 2 - 70);

        ctx.fillStyle = '#9fb0cc';
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(
          tk('attempts') + ' ' + g.rows.length + '  \u00b7  ' + tk('wins') + ' ' + g.wins,
          W / 2,
          H / 2 - 20,
        );
        drawPressStart(ctx, g, H / 2 + 50);
        return;
      }

      if (g.state === 'lose') {
        ctx.fillStyle = '#ff6b74';
        ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tk('gameOver'), W / 2, H / 2 - 80);

        // Reveal the secret code.
        ctx.fillStyle = '#9fb0cc';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(tk('guess') + ' ' + g.rows.length, W / 2, H / 2 - 40);
        for (let k = 0; k < CODE_LEN; k++) {
          drawPeg(ctx, W / 2 - 78 + k * 52, H / 2 + 10, PEG_R, g.secret[k]);
        }
        drawPressStart(ctx, g, H / 2 + 90);
      }
    }

    function draw(ctx, g) {
      // Dark slate background.
      ctx.fillStyle = '#10151f';
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);
      drawBoard(ctx, g);
      drawPalette(ctx, g);
      if (g.state !== 'playing') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon — inline SVG, no external file references.
    // ------------------------------------------------------------------
    function MastermindIcon(props) {
      const size = props.size == null ? 20 : props.size;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', flex: '0 0 auto' },
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 176, 32, 0.45)',
          'stroke-width': 2,
        }),
        // Code row: four colored pegs.
        h('circle', { cx: 12, cy: 26, r: 6, fill: '#ff4d5a' }),
        h('circle', { cx: 26, cy: 26, r: 6, fill: '#ffb020' }),
        h('circle', { cx: 40, cy: 26, r: 6, fill: '#3ddc68' }),
        h('circle', { cx: 54, cy: 26, r: 6, fill: '#4d8dff' }),
        // Feedback pegs: one black, one white.
        h('circle', {
          cx: 24,
          cy: 46,
          r: 6,
          fill: '#12151d',
          stroke: 'rgba(205, 215, 235, 0.7)',
          'stroke-width': 1.5,
        }),
        h('circle', {
          cx: 42,
          cy: 46,
          r: 6,
          fill: '#eef1f7',
          stroke: 'rgba(0, 0, 0, 0.4)',
          'stroke-width': 1.5,
        }),
        // Glyph hints on two code pegs.
        h('path', { d: 'M12 22 L15.2 28 L8.8 28 Z', fill: 'rgba(8,12,24,0.8)' }),
        h('rect', {
          x: 37.4,
          y: 23.4,
          width: 5.2,
          height: 5.2,
          fill: 'rgba(8,12,24,0.8)',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component — mirrors the snake panel: header bar, canvas
    // with ResizeObserver + letterbox scaling, fixed-timestep loop.
    // ------------------------------------------------------------------
    const GAME_KEYS = new Set([
      'ArrowLeft',
      'ArrowRight',
      'ArrowDown',
      'Enter',
      'Space',
      'Backspace',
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

    function MastermindGame(props) {
      // Defensive inject access (asteroids/space-war pattern): the
      // runtime provides props.inject, but harness/preview mounts may
      // only provide props.t — fall back to the module-level tk.
      const t =
        (props && props.inject && typeof props.inject.t === 'function' && props.inject.t) ||
        tk;
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: wording variants + the
      // touch-only board-submit region.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();

        let raf = 0;
        let last = 0;
        let acc = 0;
        let scale = 1;
        let dpr = 1;

        function applySize() {
          const r = wrap.getBoundingClientRect();
          let aw = r.width;
          let ah = r.height;
          if (aw <= 0 || ah <= 0) {
            aw = 640; // fallback logical viewport
            ah = 700;
          }
          aw -= 16;
          ah -= 16;
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(2, window.devicePixelRatio || 1);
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
            steps += 1;
          }
          if (steps === 5) acc = 0; // drop backlog after a long stall
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        }

        function onPointerDown(e) {
          e.preventDefault();
          const rect = canvas.getBoundingClientRect();
          const gx = (e.clientX - rect.left) / scale;
          const gy = (e.clientY - rect.top) / scale;
          if (g.state !== 'playing') {
            newGame(g);
            return;
          }
          // Click a slot in the current row: move the cursor there.
          const rowY = BOARD_TOP + g.rows.length * ROW_H + ROW_H / 2;
          for (let i = 0; i < CODE_LEN; i++) {
            const cx = CODE_X0 + i * CODE_DX;
            const ddx = gx - cx;
            const ddy = gy - rowY;
            if (ddx * ddx + ddy * ddy <= (PEG_R + 8) * (PEG_R + 8)) {
              g.cursor = i;
              return;
            }
          }
          // Click a palette swatch: set the cursor slot, advance cursor.
          if (gy >= PAL_TOP - PAL_PAD) {
            for (let i = 0; i < N_COLORS; i++) {
              const cx = SWATCH_X0 + i * SWATCH_GAP;
              const ddx = gx - cx;
              const ddy = gy - SWATCH_Y;
              if (ddx * ddx + ddy * ddy <= (SWATCH_R + 6) * (SWATCH_R + 6)) {
                g.cur[g.cursor] = i;
                if (g.cursor < CODE_LEN - 1) g.cursor += 1;
                return;
              }
            }
          }
          // Touch-only submit: tapping the board (above the palette)
          // submits the current guess. submitGuess ignores rows with
          // unfilled slots, so early taps are harmless no-ops. Mouse
          // and keyboard behavior is untouched.
          if (e.pointerType === 'touch' && gy < PAL_TOP - PAL_PAD) {
            submitGuess(g);
          }
        }

        function onKeyDown(e) {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state !== 'playing') {
            // Enter/Space starts and restarts on menus and overlays.
            if (e.code === 'Enter' || e.code === 'Space') newGame(g);
            return;
          }
          if (e.code === 'ArrowLeft') {
            g.cursor = Math.max(0, g.cursor - 1);
          } else if (e.code === 'ArrowRight') {
            g.cursor = Math.min(CODE_LEN - 1, g.cursor + 1);
          } else if (e.code === 'Backspace') {
            g.cur[g.cursor] = null;
          } else if (e.code === 'ArrowDown' || e.code === 'Enter') {
            submitGuess(g);
          } else {
            const m = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
            if (m) {
              g.cur[g.cursor] = parseInt(m[1], 10) - 1;
              if (g.cursor < CODE_LEN - 1) g.cursor += 1;
            }
          }
        }

        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);
        applySize();
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            background: 'var(--dsw-alias-bg-layer-1, #10131a)',
            color: 'var(--dsw-alias-label-primary, #e8eaf0)',
          },
        },
        // Header bar.
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, #262b38)',
              background: 'var(--dsw-alias-bg-layer-1, #10131a)',
            },
          },
          h('span', { style: { fontWeight: 700, fontSize: 15 } }, t('panel.label')),
          h(
            'span',
            {
              style: {
                color: 'var(--dsw-alias-label-secondary, #9aa1b2)',
                fontSize: 12,
                textAlign: 'right',
              },
            },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        // Canvas area.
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
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: { touchAction: 'none', borderRadius: 4 },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'mastermind: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 68,
              locale: NS,
              label: () => t('panel.label'),
            },
            MastermindIcon,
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
            MastermindGame,
          ),
        );
      },
    };
  },
});