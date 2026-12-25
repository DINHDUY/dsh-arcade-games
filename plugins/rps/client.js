// Rock Paper Scissors — a client panel plugin: a canvas duel against the
// machine presented as a native Harness Web UI panel. Everything (game
// loop, rendering, input) runs in the browser; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 79) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/rps',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'rps.panel';
    const PANEL_ID = 'rps';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Rock Paper Scissors',
        title: 'Rock Paper Scissors',
        controls: 'Pick: 1/2/3 or R/P/S · Enter: start',
        controlsTouch: 'Tap a hand to pick · Tap to start',
        rock: 'Rock',
        paper: 'Paper',
        scissors: 'Scissors',
        youWin: 'YOU WIN THE MATCH!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '石头剪刀布',
        title: '石头剪刀布',
        controls: '出招：1/2/3 或 R/P/S · 回车：开始',
        controlsTouch: '点按手势出招 · 点击开始',
        rock: '石头',
        paper: '布',
        scissors: '剪刀',
        youWin: '你赢得了比赛！',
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
    // Touch support: hand buttons already took pointer taps (pick is
    // state-gated, so same-tick extra taps hit the guard) and
    // menu/won/lost taps start/restart natively. The wave adds
    // wording variants (tap-based hint). Auto-detected via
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
    // Board geometry. A fixed logical canvas, letterboxed into the panel.
    // ------------------------------------------------------------------
    const W = 480;
    const H = 560;
    const HUD_H = 64;

    // First side to reach this many round wins takes the match.
    const WIN_SCORE = 5;

    // Reveal choreography: three shake beats (~600 ms), then the result
    // flash holds before the next round.
    const SHAKE_FRAMES = 36; // ~600 ms at 60 Hz
    const RESULT_FRAMES = 48; // ~800 ms at 60 Hz

    const AMBER = '#ffb84d';
    const AMBER_DIM = 'rgba(255, 184, 77, 0.35)';
    const TEAL = '#2dd4bf';
    const TEAL_DIM = 'rgba(45, 212, 191, 0.35)';
    const INK = '#0f1526';

    // Button layout (three rounded rects across the lower band).
    const BTN_W = 130;
    const BTN_H = 104;
    const BTN_GAP = 18;
    const BTN_Y = 376;
    const BTN_XS = [
      W / 2 - (BTN_W * 3 + BTN_GAP * 2) / 2,
      W / 2 - (BTN_W * 3 + BTN_GAP * 2) / 2 + BTN_W + BTN_GAP,
      W / 2 - (BTN_W * 3 + BTN_GAP * 2) / 2 + (BTN_W + BTN_GAP) * 2,
    ];
    const LABEL_KEYS = ['rock', 'paper', 'scissors'];

    // Arena glyph anchors: player left, machine right, facing each other.
    const P_GLYPH = { x: 130, y: 208 };
    const A_GLYPH = { x: 350, y: 208 };
    const GLYPH_S = 52;

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | pick | reveal | result | won | lost
        frame: 0,
        timer: 0,
        playerScore: 0,
        aiScore: 0,
        round: 1,
        playerChoice: -1,
        aiChoice: -1,
        result: 0, // 0 tie | 1 player wins | 2 AI wins
        hover: -1,
        lastPick: -1,
      };
      return g;
    }

    function startMatch(g) {
      g.playerScore = 0;
      g.aiScore = 0;
      g.round = 1;
      g.playerChoice = -1;
      g.aiChoice = -1;
      g.result = 0;
      g.lastPick = -1;
      g.state = 'pick';
      g.timer = 0;
    }

    // The machine picks uniformly at random; the outcome follows from the
    // classic rules: rock crushes scissors, scissors cut paper, paper
    // covers rock.
    function pick(g, idx) {
      if (g.state !== 'pick') return;
      g.playerChoice = idx;
      g.lastPick = idx;
      g.aiChoice = Math.floor(Math.random() * 3);
      const diff = (idx - g.aiChoice + 3) % 3;
      g.result = diff === 0 ? 0 : diff === 1 ? 1 : 2;
      g.state = 'reveal';
      g.timer = SHAKE_FRAMES;
    }

    function finishReveal(g) {
      if (g.result === 1) g.playerScore++;
      else if (g.result === 2) g.aiScore++;
      g.state = 'result';
      g.timer = RESULT_FRAMES;
    }

    function finishResult(g) {
      if (g.playerScore >= WIN_SCORE) {
        g.state = 'won';
        return;
      }
      if (g.aiScore >= WIN_SCORE) {
        g.state = 'lost';
        return;
      }
      g.round++;
      g.playerChoice = -1;
      g.aiChoice = -1;
      g.state = 'pick';
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'reveal') {
        g.timer--;
        if (g.timer <= 0) finishReveal(g);
      } else if (g.state === 'result') {
        g.timer--;
        if (g.timer <= 0) finishResult(g);
      }
    }

    // ------------------------------------------------------------------
    // Rendering helpers.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function roundRectPath(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.arcTo(x + w, y, x + w, y + rr, rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
      ctx.lineTo(x + rr, y + h);
      ctx.arcTo(x, y + h, x, y + h - rr, rr);
      ctx.lineTo(x, y + rr);
      ctx.arcTo(x, y, x + rr, y, rr);
      ctx.closePath();
    }

    // Rock: a rounded fist — palm block, four knuckle bumps, thumb wrap.
    function drawRock(ctx, x, y, s, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      roundRectPath(ctx, -s * 0.8, -s * 0.45, s * 1.6, s * 1.15, s * 0.4);
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-s * 0.6 + i * s * 0.4, -s * 0.45, s * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(-s * 0.82, s * 0.2, s * 0.26, s * 0.42, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      roundRectPath(ctx, -s * 0.55, s * 0.05, s * 1.1, s * 0.14, s * 0.07);
      ctx.fill();
      ctx.restore();
    }

    // Paper: a sheet with a folded top-right corner and crease lines.
    function drawPaper(ctx, x, y, s, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, -s * 0.95);
      ctx.lineTo(s * 0.34, -s * 0.95);
      ctx.lineTo(s * 0.68, -s * 0.61);
      ctx.lineTo(s * 0.68, s * 0.95);
      ctx.lineTo(-s * 0.68, s * 0.95);
      ctx.closePath();
      ctx.fill();
      // Folded corner, lighter.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      ctx.moveTo(s * 0.34, -s * 0.95);
      ctx.lineTo(s * 0.34, -s * 0.61);
      ctx.lineTo(s * 0.68, -s * 0.61);
      ctx.closePath();
      ctx.fill();
      // Crease lines.
      ctx.strokeStyle = 'rgba(15, 21, 38, 0.45)';
      ctx.lineWidth = Math.max(2, s * 0.06);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const ly = -s * 0.25 + i * s * 0.35;
        ctx.moveTo(-s * 0.45, ly);
        ctx.lineTo(s * 0.45, ly);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Scissors: two crossed blades with ring handles.
    function drawScissors(ctx, x, y, s, color) {
      ctx.save();
      ctx.translate(x, y);
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.rotate(dir * 0.42);
        ctx.fillStyle = color;
        roundRectPath(ctx, -s * 0.11, -s * 1.0, s * 0.22, s * 1.3, s * 0.11);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = s * 0.14;
        ctx.beginPath();
        ctx.arc(0, s * 0.62, s * 0.24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(0, -s * 0.05, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const GLYPH_DRAW = [drawRock, drawPaper, drawScissors];

    function drawGlyph(ctx, idx, x, y, s, color, dy) {
      if (idx < 0) return;
      GLYPH_DRAW[idx](ctx, x, y + (dy || 0), s, color);
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2;
      // Player pips (amber, left) vs machine pips (teal, right).
      for (let i = 0; i < WIN_SCORE; i++) {
        ctx.beginPath();
        ctx.arc(24 + i * 22, cy, 7, 0, Math.PI * 2);
        ctx.fillStyle = i < g.playerScore ? AMBER : 'rgba(255, 184, 77, 0.18)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W - 24 - i * 22, cy, 7, 0, Math.PI * 2);
        ctx.fillStyle =
          i < WIN_SCORE - g.aiScore ? TEAL : 'rgba(45, 212, 191, 0.18)';
        ctx.fill();
      }
      // Scores flank the pip rows.
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 18px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = AMBER;
      ctx.fillText(String(g.playerScore), 24 + WIN_SCORE * 22 + 12, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = TEAL;
      ctx.fillText(String(g.aiScore), W - 24 - WIN_SCORE * 22 - 12, cy);
      // Round counter, centered.
      ctx.textAlign = 'center';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.6)';
      ctx.fillText(String(g.round), W / 2, cy);
    }

    function drawButtons(ctx, g) {
      const active = g.state === 'pick';
      for (let i = 0; i < 3; i++) {
        const x = BTN_XS[i];
        const hovered = active && g.hover === i;
        ctx.save();
        if (hovered) {
          ctx.shadowColor = i % 2 === 0 ? AMBER : TEAL;
          ctx.shadowBlur = 18;
        }
        ctx.fillStyle = hovered
          ? 'rgba(255, 255, 255, 0.12)'
          : 'rgba(255, 255, 255, 0.06)';
        roundRectPath(ctx, x, BTN_Y, BTN_W, BTN_H, 14);
        ctx.fill();
        ctx.strokeStyle = hovered ? AMBER : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = hovered ? 2 : 1;
        roundRectPath(ctx, x, BTN_Y, BTN_W, BTN_H, 14);
        ctx.stroke();
        ctx.restore();
        // Glyph on top, localized label beneath.
        drawGlyph(ctx, i, x + BTN_W / 2, BTN_Y + 40, 26, active ? '#e2e8f0' : 'rgba(226, 232, 240, 0.4)');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillStyle = active ? '#e2e8f0' : 'rgba(226, 232, 240, 0.4)';
        ctx.fillText(tk(LABEL_KEYS[i]), x + BTN_W / 2, BTN_Y + BTN_H - 20);
      }
    }

    function drawArena(ctx, g) {
      const inRound = g.state === 'reveal' || g.state === 'result';
      if (!inRound) {
        // Idle placeholders: faint dashed circles on both sides.
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        for (const p of [P_GLYPH, A_GLYPH]) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, GLYPH_S, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        if (g.state === 'pick') {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '12px "Courier New", Courier, monospace';
          ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
          ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, HUD_H + 24);
        }
        return;
      }

      // Shake beats: both glyphs pump up and down, three beats total.
      let dy = 0;
      if (g.state === 'reveal') {
        const phase = ((SHAKE_FRAMES - g.timer) / SHAKE_FRAMES) * 3;
        dy = -Math.abs(Math.sin(phase * Math.PI)) * 16;
      }
      drawGlyph(ctx, g.playerChoice, P_GLYPH.x, P_GLYPH.y, GLYPH_S, AMBER, dy);
      drawGlyph(ctx, g.aiChoice, A_GLYPH.x, A_GLYPH.y, GLYPH_S, TEAL, dy);

      // Result flash: amber for a win, teal for a loss, grey for a tie.
      if (g.state === 'result') {
        const a = (g.timer / RESULT_FRAMES) * 0.3;
        ctx.fillStyle =
          g.result === 1
            ? 'rgba(255, 184, 77, ' + a + ')'
            : g.result === 2
              ? 'rgba(45, 212, 191, ' + a + ')'
              : 'rgba(148, 163, 184, ' + a + ')';
        ctx.fillRect(0, HUD_H, W, BTN_Y - HUD_H - 8);
      }
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = AMBER;
      ctx.font = 'bold 28px "Courier New", Courier, monospace';
      ctx.fillText(tk('title').toUpperCase(), W / 2, 180);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 225);
      if (blinkOn(g)) {
        ctx.fillStyle = TEAL;
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 285);
      }
    }

    function drawEnd(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillStyle = g.state === 'won' ? AMBER : TEAL;
      ctx.fillText(tk(g.state === 'won' ? 'youWin' : 'gameOver'), W / 2, 200);
      if (blinkOn(g)) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 260);
      }
    }

    function draw(ctx, g) {
      // Dark slate backdrop.
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);
      drawArena(ctx, g);
      drawButtons(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'won' || g.state === 'lost') drawEnd(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a rock/paper/scissors trio.
    // ------------------------------------------------------------------
    function RpsIcon(props) {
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
          stroke: 'rgba(255, 184, 77, 0.4)',
          strokeWidth: 2,
        }),
        // Rock: amber fist.
        h('rect', { x: 9, y: 26, width: 16, height: 14, rx: 5, fill: AMBER }),
        h('circle', { cx: 12, cy: 26, r: 3, fill: AMBER }),
        h('circle', { cx: 17, cy: 25, r: 3, fill: AMBER }),
        h('circle', { cx: 22, cy: 26, r: 3, fill: AMBER }),
        // Paper: teal sheet with a fold.
        h('path', {
          d: 'M 26 14 L 36 14 L 40 18 L 40 34 L 26 34 Z',
          fill: TEAL,
        }),
        h('path', { d: 'M 36 14 L 36 18 L 40 18 Z', fill: '#0b1020' }),
        // Scissors: amber shears.
        h('path', {
          d: 'M 46 44 L 56 26',
          stroke: AMBER,
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M 54 44 L 44 26',
          stroke: AMBER,
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 47, cy: 49, r: 3.5, fill: 'none', stroke: AMBER, strokeWidth: 2.5 }),
        h('circle', { cx: 53, cy: 49, r: 3.5, fill: 'none', stroke: AMBER, strokeWidth: 2.5 }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function RpsGame(props) {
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

        // Keyboard input: 1/2/3 or R/P/S pick, Enter/Space confirm the
        // hovered or last-selected option and start/restart matches, R
        // restarts once the match is decided. Game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const PICK_CODES = {
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
          KeyR: 0,
          KeyP: 1,
          KeyS: 2,
        };
        const GAME_KEYS = new Set([
          ...Object.keys(PICK_CODES),
          'Enter',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'menu' || g.state === 'won' || g.state === 'lost') {
            if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR') {
              startMatch(g);
            }
            return;
          }
          if (g.state === 'reveal' || g.state === 'result') {
            if (e.code === 'KeyR') startMatch(g);
            return;
          }
          // State is 'pick'.
          if (PICK_CODES[e.code] !== undefined) {
            pick(g, PICK_CODES[e.code]);
          } else if (e.code === 'Enter' || e.code === 'Space') {
            const idx = g.hover >= 0 ? g.hover : g.lastPick;
            if (idx >= 0) pick(g, idx);
          }
        };

        // Pointer input: hover highlights a button; click/tap picks it.
        // Canvas coordinates are recovered from the letterbox scale.
        function toLocal(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) / scale,
            y: (e.clientY - r.top) / scale,
          };
        }
        function hitButton(p) {
          if (p.y < BTN_Y || p.y > BTN_Y + BTN_H) return -1;
          for (let i = 0; i < 3; i++) {
            if (p.x >= BTN_XS[i] && p.x <= BTN_XS[i] + BTN_W) return i;
          }
          return -1;
        }
        const onPointerMove = (e) => {
          const idx = hitButton(toLocal(e));
          g.hover = idx;
          canvas.style.cursor =
            idx >= 0 && g.state === 'pick' ? 'pointer' : 'default';
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          const idx = hitButton(toLocal(e));
          if (idx >= 0) pick(g, idx);
          else if (g.state === 'menu' || g.state === 'won' || g.state === 'lost') {
            startMatch(g);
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
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointermove', onPointerMove);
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
              background: '#000',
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
          'rps: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 79,
              locale: NS,
              label: () => t('panel.label'),
            },
            RpsIcon,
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
            RpsGame,
          ),
        );
      },
    };
  },
});