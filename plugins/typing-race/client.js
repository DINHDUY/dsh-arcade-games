// Typing Race — a client panel plugin: a 60-second typing sprint rendered
// entirely on an HTML5 canvas inside the Harness Web UI. Everything (game
// loop, rendering, input) runs in the browser; the host side of this bundle
// is a stub. Left-nav entry (sidebar.panellist, order 66) plus a main-area
// panel page. Pure Canvas 2D + React.createElement only.
window.__ModuleLoader__.load({
  id: '@local/typing-race',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'typing-race.panel';
    const PANEL_ID = 'typing-race';

    // Locale dictionaries for the built-in locales we translate. The
    // browser locale package falls back to `en` when a translation is
    // missing.
    const DICTS = {
      en: {
        'panel.label': 'Typing Race',
        title: 'Typing Race',
        controls: 'Type the words · Enter / Space: start',
        controlsTouch: 'Tap to show keyboard & type · Tap to start',
        level: 'LEVEL',
        time: 'TIME',
        wpm: 'WPM',
        accuracy: 'ACC',
        youWin: 'YOU WIN — NEXT LEVEL',
        gameOver: 'TIME UP',
        pressStart: 'PRESS ENTER OR SPACE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '打字竞赛',
        title: '打字竞赛',
        controls: '输入单词 · 回车 / 空格：开始',
        controlsTouch: '点按显示键盘输入 · 点击开始',
        level: '关卡',
        time: '时间',
        wpm: 'WPM',
        accuracy: '准确率',
        youWin: '获胜——进入下一关',
        gameOver: '时间到',
        pressStart: '按回车或空格键',
        pressStartTouch: '点击继续',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: this game is keyboard-only, so touch users get
    // (1) tap-to-start/continue on menu and result screens, and
    // (2) a hidden text input focused by tapping the canvas during
    // play — the device's on-screen keyboard feeds the same
    // handleChar/skipWord logic as the physical keys. Mouse and
    // physical-keyboard behavior is untouched (focus is requested
    // for touch pointers only, avoiding double input). Auto-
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
    // Word banks by difficulty tier.
    // ------------------------------------------------------------------

    // Tier 1: 3–4 letter words (~60).
    const TIER1 = [
      'cat', 'dog', 'sun', 'run', 'hat', 'cup', 'box', 'red', 'big', 'hot',
      'pen', 'map', 'bag', 'bus', 'car', 'fly', 'sky', 'egg', 'owl', 'fox',
      'pig', 'cow', 'bee', 'ant', 'jam', 'pie', 'zoo', 'win', 'top', 'fish',
      'bird', 'tree', 'door', 'book', 'rock', 'moon', 'star', 'rain', 'wind', 'fire',
      'cake', 'milk', 'hand', 'foot', 'frog', 'duck', 'bear', 'lion', 'wolf', 'deer',
      'ship', 'road', 'city', 'farm', 'seed', 'leaf', 'rose', 'gold', 'nest', 'wave',
    ];

    // Tier 2: 5–6 letter words (~60).
    const TIER2 = [
      'apple', 'house', 'mouse', 'water', 'green', 'light', 'music', 'happy', 'plant', 'ocean',
      'bread', 'chair', 'table', 'train', 'cloud', 'storm', 'earth', 'field', 'fruit', 'glass',
      'grape', 'peace', 'rocket', 'garden', 'forest', 'river', 'beach', 'winter', 'summer', 'spring',
      'autumn', 'monkey', 'rabbit', 'orange', 'banana', 'purple', 'yellow', 'bridge', 'castle', 'dragon',
      'flower', 'friend', 'letter', 'pencil', 'pocket', 'potato', 'school', 'secret', 'sister', 'socket',
      'spider', 'square', 'stone', 'sweet', 'tiger', 'tomato', 'tower', 'truck', 'valley', 'violin',
      'voice', 'whale', 'wheel', 'white', 'window', 'wonder', 'young', 'zebra', 'brave', 'charm',
    ];

    // Tier 3: 7–9 letter words (~50).
    const TIER3 = [
      'adventure', 'airplane', 'birthday', 'butterfly', 'chocolate',
      'computer', 'dangerous', 'delicious', 'elephant', 'fantastic',
      'fireworks', 'giraffe', 'harmony', 'important', 'kangaroo',
      'keyboard', 'lightning', 'magazine', 'marathon', 'mountain',
      'mystery', 'network', 'notebook', 'painting', 'paradise',
      'pharmacy', 'picture', 'popcorn', 'practice', 'present',
      'privacy', 'problem', 'program', 'project', 'promote',
      'prospect', 'reaction', 'receiver', 'recognize', 'satellite',
      'scissors', 'shelter', 'shuffle', 'signature', 'situation',
      'skeleton', 'software', 'station', 'strength', 'surprise',
    ];

    const TIERS = [null, TIER1, TIER2, TIER3];

    // ------------------------------------------------------------------
    // Game constants.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const STEP = 1000 / 60;
    const ROUND_MS = 60000;
    const HUD_H = 40;
    const MAX_CHARS = 38; // ~40 chars per line of the word stream
    const LINE_H = 34;
    const STREAM_FONT = '26px "Courier New", Courier, monospace';
    const HUD_FONT = 'bold 13px "Courier New", Courier, monospace';
    const TIME_FONT = 'bold 16px "Courier New", Courier, monospace';
    const BIG_FONT = 'bold 30px "Courier New", Courier, monospace';
    const MID_FONT = '15px "Courier New", Courier, monospace';

    const COL_BG = '#0a0f1e';
    const COL_PANEL = 'rgba(126, 158, 216, 0.08)';
    const COL_PANEL_EDGE = 'rgba(126, 158, 216, 0.28)';
    const COL_DONE = 'rgba(72, 200, 122, 0.38)';
    const COL_TYPED = '#3ddc68';
    const COL_REST = '#aab8cc';
    const COL_NEXT = '#5d6c86';
    const COL_CURSOR = '#ffd23e';
    const COL_ERROR = '#ff5555';
    const COL_HUD = '#c8d2e0';
    const COL_DIM = '#8a97ad';

    function shuffled(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    }

    // Level L uses tier min(3, ceil(L/2)) mixed with the tier below it.
    // Words are drawn from a shuffled deck with no immediate repeats.
    function makeWords(level) {
      const tier = Math.min(3, Math.ceil(level / 2));
      const pool =
        tier === 1 ? TIER1.slice() : TIERS[tier].concat(TIERS[tier - 1]);
      const words = [];
      let deck = [];
      let last = '';
      while (words.length < 400) {
        if (!deck.length) deck = shuffled(pool);
        let w = deck.pop();
        if (w === last) {
          if (!deck.length) continue; // reshuffle next loop
          w = deck.pop();
          if (w === last) continue;
        }
        words.push(w);
        last = w;
      }
      return words;
    }

    function passThreshold(level) {
      return Math.min(65, 25 + 10 * (level - 1));
    }

    function fmtTime(ms) {
      const total = Math.max(0, Math.ceil(ms / 1000));
      const m = Math.floor(total / 60);
      const s = total % 60;
      return (
        String(m).padStart(2, '0') +
        ':' +
        String(s).padStart(2, '0')
      );
    }

    function liveWpm(g) {
      if (g.elapsed <= 0) return 0;
      return g.correctChars / 5 / (g.elapsed / 60000);
    }

    function liveAcc(g) {
      if (g.totalKeys === 0) return 100;
      return (g.correctKeys / g.totalKeys) * 100;
    }

    function startRound(g) {
      g.state = 'playing';
      g.elapsed = 0;
      g.frame = 0;
      g.flash = 0;
      g.shake = 0;
      g.words = makeWords(g.level);
      g.wordIndex = 0;
      g.typed = 0;
      g.correctChars = 0;
      g.correctKeys = 0;
      g.totalKeys = 0;
      g.errors = 0;
      g.wordsDone = 0;
    }

    function endRound(g) {
      g.elapsed = ROUND_MS;
      const wpm = liveWpm(g);
      const acc = liveAcc(g);
      g.finalWpm = wpm;
      g.finalAcc = acc;
      g.state = wpm >= passThreshold(g.level) && acc >= 90 ? 'win' : 'lose';
    }

    function handleChar(g, ch) {
      if (g.state !== 'playing') return;
      const word = g.words[g.wordIndex];
      const expect = word[g.typed];
      g.totalKeys++;
      if (ch.toLowerCase() === expect.toLowerCase()) {
        g.typed++;
        g.correctChars++;
        g.correctKeys++;
        if (g.typed >= word.length) {
          g.wordIndex++;
          g.typed = 0;
          g.wordsDone++;
        }
      } else {
        // Mistyped keystroke: rejected (no advance), error counter up,
        // brief red flash on the cursor cell plus a small screen shake.
        g.errors++;
        g.flash = 18;
        g.shake = 10;
      }
    }

    function skipWord(g) {
      if (g.state !== 'playing') return;
      g.wordIndex++;
      g.typed = 0;
    }

    function update(g) {
      g.frame++;
      if (g.flash > 0) g.flash--;
      if (g.shake > 0) g.shake--;
      if (g.state === 'playing') {
        g.elapsed += STEP;
        if (g.elapsed >= ROUND_MS) endRound(g);
      } else if (g.pressedStart) {
        if (g.state === 'win') g.level++;
        startRound(g);
      }
      g.pressedStart = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------

    function layoutStream(g) {
      // Lay out the word stream as wrapping lines: two previously finished
      // words for context, then the current and upcoming words.
      const start = Math.max(0, g.wordIndex - 2);
      const lines = [];
      let line = [];
      let len = 0;
      for (let idx = start; idx < g.words.length; idx++) {
        if (lines.length >= 11) break;
        const w = g.words[idx];
        const kind =
          idx < g.wordIndex ? 'done' : idx === g.wordIndex ? 'cur' : 'next';
        if (len > 0) {
          if (len + 1 + w.length > MAX_CHARS && line.length) {
            lines.push(line);
            line = [];
            len = 0;
          }
          line.push({ ch: ' ', kind: 'sp' });
          len++;
        }
        for (let c = 0; c < w.length; c++) {
          let k = kind;
          if (kind === 'cur') k = c < g.typed ? 'typed' : 'rest';
          line.push({
            ch: w[c],
            kind: k,
            cursor: idx === g.wordIndex && c === g.typed,
          });
          len++;
        }
      }
      if (line.length) lines.push(line);
      return lines;
    }

    function drawHud(g, ctx) {
      ctx.font = HUD_FONT;
      ctx.textBaseline = 'middle';
      const cy = HUD_H / 2;

      ctx.fillStyle = COL_HUD;
      ctx.textAlign = 'left';
      ctx.fillText(tk('level') + ' ' + g.level, 14, cy);

      ctx.textAlign = 'center';
      ctx.font = TIME_FONT;
      const timeLeft =
        g.state === 'playing' ? ROUND_MS - g.elapsed : ROUND_MS;
      ctx.fillStyle =
        g.state === 'playing' && timeLeft < 10000 ? COL_ERROR : COL_HUD;
      ctx.fillText(
        tk('time') + ' ' + fmtTime(timeLeft),
        W / 2,
        cy,
      );

      ctx.font = HUD_FONT;
      ctx.textAlign = 'right';
      ctx.fillStyle = COL_HUD;
      const wpm = g.state === 'playing' || g.finalWpm !== undefined
        ? (g.state === 'playing' ? liveWpm(g) : g.finalWpm)
        : 0;
      const acc = g.state === 'playing' || g.finalAcc !== undefined
        ? (g.state === 'playing' ? liveAcc(g) : g.finalAcc)
        : 100;
      ctx.fillText(tk('accuracy') + ' ' + acc.toFixed(0) + '%', W - 14, cy);
      ctx.fillText(tk('wpm') + ' ' + wpm.toFixed(1), W - 150, cy);

      // Thin separator under the HUD strip.
      ctx.strokeStyle = COL_PANEL_EDGE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();
    }

    function drawCountdownBar(g, ctx) {
      const x = 20;
      const w = W - 40;
      const y = HUD_H + 8;
      const h = 5;
      const frac =
        g.state === 'playing' ? Math.max(0, 1 - g.elapsed / ROUND_MS) : 1;
      ctx.fillStyle = 'rgba(126, 158, 216, 0.15)';
      ctx.fillRect(x, y, w, h);
      const remW = w * frac;
      ctx.fillStyle =
        frac > 0.5 ? COL_TYPED : frac > 0.2 ? COL_CURSOR : COL_ERROR;
      // Drains left-to-right: the remaining bar recedes from the left.
      ctx.fillRect(x + (w - remW), y, remW, h);
    }

    function drawStream(g, ctx) {
      // Subtle panel behind the word area.
      const px = 12;
      const py = HUD_H + 22;
      const pw = W - 24;
      const ph = H - py - 16;
      ctx.fillStyle = COL_PANEL;
      ctx.strokeStyle = COL_PANEL_EDGE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 8);
      ctx.fill();
      ctx.stroke();

      const cw = ctx.measureText('M').width;
      const lines = layoutStream(g);
      const totalH = lines.length * LINE_H;
      let y0 = py + Math.max(16, (ph - totalH) / 2);
      ctx.font = STREAM_FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineW = line.length * cw;
        const x0 = (W - lineW) / 2;
        const ly = y0 + li * LINE_H + LINE_H / 2;
        for (let ci = 0; ci < line.length; ci++) {
          const cell = line[ci];
          if (cell.kind === 'sp') continue;
          const x = x0 + ci * cw;
          let color;
          if (cell.kind === 'done') color = COL_DONE;
          else if (cell.kind === 'typed') color = COL_TYPED;
          else if (cell.kind === 'rest') color = COL_REST;
          else color = COL_NEXT;
          if (cell.cursor && g.flash > 0) {
            // Red flash cell behind the rejected keystroke.
            const a = Math.min(1, g.flash / 18);
            ctx.fillStyle = 'rgba(255, 85, 85, ' + (0.45 * a).toFixed(2) + ')';
            ctx.fillRect(x - 1, ly - LINE_H / 2 + 3, cw + 2, LINE_H - 6);
            color = COL_ERROR;
          }
          ctx.fillStyle = color;
          ctx.fillText(cell.ch, x, ly);
          if (cell.cursor && g.state === 'playing') {
            // Underline cursor cell on the next expected character.
            ctx.fillStyle = g.flash > 0 ? COL_ERROR : COL_CURSOR;
            ctx.fillRect(x, ly + LINE_H / 2 - 7, cw, 3);
          }
        }
      }
    }

    function drawMenu(g, ctx) {
      ctx.fillStyle = 'rgba(6, 9, 20, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COL_TYPED;
      ctx.font = BIG_FONT;
      ctx.fillText(tk('title'), W / 2, H / 2 - 70);
      ctx.fillStyle = COL_DIM;
      ctx.font = MID_FONT;
      ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 24);
      ctx.fillStyle = COL_HUD;
      ctx.font = MID_FONT;
      ctx.fillText(tk('level') + ' ' + g.level, W / 2, H / 2 + 12);
      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.fillStyle = COL_CURSOR;
        ctx.font = MID_FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 60);
      }
    }

    function drawResult(g, ctx) {
      ctx.fillStyle = 'rgba(6, 9, 20, 0.86)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const won = g.state === 'win';
      ctx.fillStyle = won ? COL_TYPED : COL_ERROR;
      ctx.font = BIG_FONT;
      ctx.fillText(won ? tk('youWin') : tk('gameOver'), W / 2, H / 2 - 90);
      ctx.fillStyle = COL_HUD;
      ctx.font = MID_FONT;
      ctx.fillText(tk('wpm') + '  ' + g.finalWpm.toFixed(1), W / 2, H / 2 - 30);
      ctx.fillText(
        tk('accuracy') + '  ' + g.finalAcc.toFixed(1) + '%',
        W / 2,
        H / 2 + 0,
      );
      ctx.fillStyle = COL_DIM;
      ctx.fillText(tk('level') + ' ' + g.level, W / 2, H / 2 + 30);
      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.fillStyle = COL_CURSOR;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 80);
      }
    }

    function draw(g, ctx) {
      ctx.fillStyle = COL_BG;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      if (g.shake > 0) {
        ctx.translate(
          Math.random() * 6 - 3,
          Math.random() * 6 - 3,
        );
      }
      drawHud(g, ctx);
      drawCountdownBar(g, ctx);
      drawStream(g, ctx);
      if (g.state === 'menu') drawMenu(g, ctx);
      else if (g.state === 'win' || g.state === 'lose') drawResult(g, ctx);
      ctx.restore();
    }

    function makeGame() {
      return {
        state: 'menu',
        level: 1,
        frame: 0,
        elapsed: 0,
        flash: 0,
        shake: 0,
        pressedStart: false,
        words: [],
        wordIndex: 0,
        typed: 0,
        correctChars: 0,
        correctKeys: 0,
        totalKeys: 0,
        errors: 0,
        wordsDone: 0,
        finalWpm: undefined,
        finalAcc: undefined,
      };
    }

    // ------------------------------------------------------------------
    // Icon.
    // ------------------------------------------------------------------
    function TypingRaceIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: '1em',
          height: '1em',
          style: props && props.style,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(90, 160, 255, 0.45)',
          strokeWidth: 2,
        }),
        h('rect', { x: 8, y: 14, width: 18, height: 3, rx: 1.5, fill: 'rgba(126, 200, 255, 0.7)' }),
        h('rect', { x: 12, y: 21, width: 14, height: 3, rx: 1.5, fill: 'rgba(126, 200, 255, 0.45)' }),
        h('rect', { x: 16, y: 28, width: 10, height: 3, rx: 1.5, fill: 'rgba(126, 200, 255, 0.25)' }),
        h('rect', {
          x: 8, y: 36, width: 48, height: 16, rx: 3,
          fill: '#141c33', stroke: 'rgba(126, 200, 255, 0.5)', strokeWidth: 1.5,
        }),
        h('rect', { x: 12, y: 40, width: 6, height: 8, rx: 1.5, fill: '#3ddc68' }),
        h('rect', { x: 21, y: 40, width: 6, height: 8, rx: 1.5, fill: '#7ec8ff' }),
        h('rect', { x: 30, y: 40, width: 6, height: 8, rx: 1.5, fill: '#7ec8ff' }),
        h('rect', { x: 39, y: 40, width: 6, height: 8, rx: 1.5, fill: '#7ec8ff' }),
        h('rect', { x: 48, y: 40, width: 5, height: 8, rx: 1.5, fill: '#ffd23e' }),
        h('path', { d: 'M46 8 L54 16 L49 17 L47 22 L42 13 Z', fill: '#ff5555' }),
        h('circle', { cx: 48.5, cy: 14.5, r: 1.8, fill: '#0b1020' }),
      );
    }

    // ------------------------------------------------------------------
    // Game component.
    // ------------------------------------------------------------------
    function TypingRaceGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const gameRef = useRef(null);
      // Touch device auto-detection: wording variants + the touch
      // input path (tap-to-start, hidden-keyboard focus).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = makeGame();
        gameRef.current = g;

        let raf = 0;
        let last = 0;
        let acc = 0;
        let scale = 1;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (!aw || !ah) {
            aw = window.innerWidth * 0.8 || W;
            ah = window.innerHeight * 0.8 || H;
          }
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };

        const onKeyDown = (e) => {
          const k = e.key;
          const isLetter = k.length === 1 && /[a-zA-Z0-9]/.test(k);
          const isGame =
            isLetter || k === ' ' || k === 'Enter' || k === 'Backspace';
          if (!isGame) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'playing') {
            if (k === ' ') {
              skipWord(g); // space advances to the next word
            } else if (isLetter) {
              handleChar(g, k);
            }
            // Backspace does nothing: words are atomic units.
            return;
          }
          if (k === 'Enter' || k === ' ') g.pressedStart = true;
        };

        // Touch input path: a hidden text input focused by tapping
        // the canvas during play (the device keyboard then feeds the
        // same handlers as the physical keys). Tapping on menu /
        // result screens starts or continues the round. Focus is
        // requested for touch pointers only: mouse/pen keep the
        // pure window-keydown path (no double input).
        const typeInput = document.createElement('input');
        typeInput.type = 'text';
        typeInput.autocomplete = 'off';
        typeInput.autocapitalize = 'none';
        typeInput.spellcheck = false;
        typeInput.setAttribute('aria-label', 'typing input');
        typeInput.style.cssText =
          'position:absolute;left:0;top:0;width:1px;height:1px;' +
          'opacity:0;pointer-events:none;border:0;padding:0;margin:0;';
        wrap.appendChild(typeInput);

        const onTypeInput = () => {
          const data = typeInput.value;
          typeInput.value = '';
          if (g.state !== 'playing') return;
          for (const ch of data) {
            if (ch === ' ') {
              skipWord(g);
            } else if (/[a-zA-Z0-9]/.test(ch)) {
              handleChar(g, ch);
            }
          }
        };
        typeInput.addEventListener('input', onTypeInput);

        const onPointerDown = (e) => {
          if (g.state !== 'playing') {
            g.pressedStart = true;
            return;
          }
          if (e.pointerType === 'touch') {
            try {
              typeInput.focus({ preventScroll: true });
            } catch {
              typeInput.focus();
            }
          }
        };
        canvas.addEventListener('pointerdown', onPointerDown);

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        window.addEventListener('keydown', onKeyDown);

        const loop = (now) => {
          raf = requestAnimationFrame(loop);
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
          draw(g, ctx);
        };
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          typeInput.removeEventListener('input', onTypeInput);
          typeInput.remove();
          gameRef.current = null;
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
              padding: '8px 12px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
            },
          },
          h('span', {
            style: {
              fontWeight: 'bold',
              fontSize: 15,
              color: 'var(--dsw-alias-label-primary, inherit)',
            },
          }, tk('panel.label')),
          h('span', {
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            },
          }, touchUIFlag ? tk('controlsTouch') : tk('controls')),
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
            'aria-label': tk('title'),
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
          'typing-race: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 66,
              locale: NS,
              label: () => t('panel.label'),
            },
            TypingRaceIcon,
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
            TypingRaceGame,
          ),
        );
      },
    };
  },
});