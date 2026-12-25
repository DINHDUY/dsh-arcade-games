// Wordle — a client panel plugin: the five-letter word guessing game
// rendered on a canvas as a native Harness Web UI panel. Everything
// (game loop, rendering, input) runs in the browser; the host side of
// this bundle is a stub. Left-nav entry (sidebar.panellist, order 65)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/wordle',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'wordle.panel';
    const PANEL_ID = 'wordle';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Wordle',
        title: 'Wordle',
        controls: 'Type letters · Enter: guess · Backspace: delete',
        controlsTouch: 'Tap letters · Enter: guess · Backspace: delete',
        streak: 'STREAK',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO PLAY AGAIN',
        pressStartTouch: 'TAP TO PLAY AGAIN',
        invalid: 'Not in word list',
      },

      zh: {
        'panel.label': '猜词',
        title: '猜词',
        controls: '输入字母 · 回车：提交猜测 · 退格：删除',
        controlsTouch: '点按字母 · 回车：提交猜测 · 退格：删除',
        streak: '连胜',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键再来一局',
        pressStartTouch: '点击再来一局',
        invalid: '词语不在词表中',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: the on-screen keyboard maps taps to the same
    // handlers as the physical keys, and every tap is an
    // independent phase-gated action (reveal animations and full
    // rows reject input), so multi-touch needs no ownership
    // changes. The wave adds wording variants. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse),
    // re-checked on resize / orientation / pointer changes.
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
    // Layout and timing constants (logical canvas units).
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const STEP = 1000 / 60;

    const COLS = 5;
    const ROWS = 6;
    const TILE = 64;
    const GAP = 6;
    const BOARD_W = COLS * TILE + (COLS - 1) * GAP; // 344
    const BOARD_H = ROWS * TILE + (ROWS - 1) * GAP; // 414
    const BOARD_X = (W - BOARD_W) / 2; // 148
    const BOARD_Y = 58;

    const FLIP_MS = 250;
    const STAGGER_MS = 120;
    const REVEAL_MS = FLIP_MS + (COLS - 1) * STAGGER_MS; // 730
    const INVALID_SHAKE_MS = 400;
    const SHORT_SHAKE_MS = 250;
    const TOAST_MS = 1200;

    const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

    const BG_COLOR = '#0d1220';
    const TILE_STYLE = {
      empty: { fill: '#141b2c', stroke: 'rgba(148, 168, 210, 0.30)' },
      typed: { fill: '#1d2740', stroke: 'rgba(206, 219, 246, 0.80)' },
      green: { fill: '#56b06a', stroke: '#6cc47e' },
      amber: { fill: '#d8a93c', stroke: '#e6bc55' },
      gray: { fill: '#3a4152', stroke: '#4a5266' },
    };
    const KEY_STYLE = {
      default: {
        fill: '#1c2436',
        stroke: 'rgba(148, 168, 210, 0.28)',
        letter: '#dfe6f5',
      },
      green: { fill: '#56b06a', stroke: 'rgba(255, 255, 255, 0.25)', letter: '#ffffff' },
      amber: { fill: '#d8a93c', stroke: 'rgba(255, 255, 255, 0.25)', letter: '#ffffff' },
      gray: { fill: '#3a4152', stroke: 'rgba(255, 255, 255, 0.12)', letter: '#c6cddb' },
    };
    const KEY_RANK = { gray: 0, amber: 1, green: 2 };

    // ------------------------------------------------------------------
    // Answer list: ~150 common five-letter lowercase words. Guesses must
    // be a member of this list; anything else is rejected as invalid.
    // No proper nouns, no plurals of the same root.
    // ------------------------------------------------------------------
    const WORDS = [
      'about', 'above', 'after', 'again', 'agree', 'angry',
      'beach', 'begin', 'below', 'birth', 'blind', 'block', 'brown', 'build', 'brave',
      'chair', 'check', 'child', 'clean', 'clear', 'cloud', 'court', 'close', 'cover',
      'dance', 'depth', 'dream', 'dress', 'drive',
      'early', 'earth', 'eight', 'empty', 'enter', 'equal',
      'field', 'fight', 'first', 'flash', 'focus', 'force', 'fruit', 'funny',
      'ghost', 'giant', 'glass', 'grade', 'great', 'green',
      'happy', 'heart', 'heavy', 'horse', 'house', 'human',
      'ideal', 'image', 'inner', 'issue',
      'jelly', 'judge', 'juice',
      'knife', 'known',
      'label', 'large', 'laugh', 'learn', 'leave', 'level', 'light',
      'magic', 'major', 'match', 'maybe', 'metal', 'might', 'month', 'mouse',
      'nerve', 'never', 'night', 'north', 'novel',
      'ocean', 'offer', 'often', 'other', 'organ', 'outer',
      'paint', 'party', 'peace', 'phone', 'photo', 'place', 'plane', 'power', 'price',
      'quest', 'quick', 'quiet', 'quote',
      'radio', 'raise', 'range', 'rapid', 'reach', 'ready',
      'shake', 'sharp', 'smile', 'sound', 'space', 'speed', 'start', 'state',
      'storm', 'sweet', 'stone', 'store',
      'table', 'teach', 'thank', 'think', 'today', 'total', 'touch', 'train', 'trust',
      'uncle', 'under', 'union', 'until', 'usual',
      'valid', 'value', 'video', 'visit', 'voice',
      'watch', 'water', 'where', 'which', 'white', 'world', 'write', 'wrong',
      'young', 'youth',
      'zebra',
    ];
    const WORD_SET = new Set(WORDS);

    // ------------------------------------------------------------------
    // On-screen keyboard geometry: three QWERTY letter rows plus wide
    // Enter / Backspace keys below the board.
    // ------------------------------------------------------------------
    const KB_KEY_W = 54;
    const KB_KEY_H = 38;
    const KB_GAP = 6;
    const KB_ROW_Y = [490, 536, 582];
    const KB_ROWS = [
      'QWERTYUIOP'.split(''),
      'ASDFGHJKL'.split(''),
      'ZXCVBNM'.split(''),
    ];
    const KB_KEYS = [];
    KB_ROWS.forEach((row, ri) => {
      const total = row.length * KB_KEY_W + (row.length - 1) * KB_GAP;
      let x = (W - total) / 2;
      for (const ch of row) {
        KB_KEYS.push({ ch, x, y: KB_ROW_Y[ri], w: KB_KEY_W, h: KB_KEY_H });
        x += KB_KEY_W + KB_GAP;
      }
    });
    const WIDE_W = 200;
    const WIDE_GAP = 12;
    const WIDE_Y = 628;
    const WIDE_X0 = (W - (2 * WIDE_W + WIDE_GAP)) / 2;
    const ENTER_RECT = { ch: '\u23ce', x: WIDE_X0, y: WIDE_Y, w: WIDE_W, h: KB_KEY_H };
    const BACK_RECT = { ch: '\u232b', x: WIDE_X0 + WIDE_W + WIDE_GAP, y: WIDE_Y, w: WIDE_W, h: KB_KEY_H };

    // ------------------------------------------------------------------
    // Game state and rules.
    // ------------------------------------------------------------------
    function randomWord(except) {
      let w = except;
      while (w === except) w = WORDS[(Math.random() * WORDS.length) | 0];
      return w;
    }

    function createGame() {
      return {
        time: 0,
        state: 'playing', // 'playing' | 'won' | 'lost'
        answer: randomWord(''),
        rows: [], // committed rows: { word, results }
        row: 0, // current row index (0..ROWS-1)
        current: '', // letters typed into the current row
        reveal: null, // { row, guess, results, start } while flipping
        keyBest: {}, // letter -> best seen 'green' | 'amber' | 'gray'
        streak: 0, // session memory only
        shake: 0, // ms of row-shake animation left
        toast: 0, // ms of invalid-guess toast left
      };
    }

    // Standard Wordle duplicate handling: first pass marks exact greens
    // and removes them from a letter bag; second pass assigns amber only
    // while the bag still contains that letter. Everything else is gray.
    function scoreGuess(guess, answer) {
      const results = new Array(COLS).fill('gray');
      const bag = {};
      for (let i = 0; i < COLS; i++) {
        if (guess[i] === answer[i]) results[i] = 'green';
        else bag[answer[i]] = (bag[answer[i]] || 0) + 1;
      }
      for (let i = 0; i < COLS; i++) {
        if (results[i] === 'green') continue;
        if (bag[guess[i]] > 0) {
          results[i] = 'amber';
          bag[guess[i]]--;
        }
      }
      return results;
    }

    function upgradeKey(g, ch, kind) {
      const prev = g.keyBest[ch];
      if (!prev || KEY_RANK[kind] > KEY_RANK[prev]) g.keyBest[ch] = kind;
    }

    function newRound(g) {
      g.answer = randomWord(g.answer);
      g.rows = [];
      g.row = 0;
      g.current = '';
      g.reveal = null;
      g.keyBest = {};
      g.shake = 0;
      g.toast = 0;
      g.state = 'playing';
    }

    function handleLetter(g, ch) {
      if (g.state !== 'playing' || g.reveal) return;
      if (g.current.length >= COLS) return;
      // Lowercase: WORD_SET and the answer are lowercase, so the
      // guess must be normalized here (keyboard and on-screen keys
      // both deliver uppercase letters).
      g.current += ch.toLowerCase();
    }

    function handleBackspace(g) {
      if (g.state !== 'playing' || g.reveal) return;
      if (g.current.length > 0) g.current = g.current.slice(0, -1);
    }

    function handleEnter(g) {
      if (g.state !== 'playing') {
        newRound(g);
        return;
      }
      if (g.reveal) return;
      if (g.current.length < COLS) {
        // Row not full: small shake, guess not consumed.
        g.shake = SHORT_SHAKE_MS;
        return;
      }
      const guess = g.current;
      if (!WORD_SET.has(guess)) {
        // Invalid word: shake the row and fade a toast over the board.
        // The guess stays in the row so the player can fix it.
        g.shake = INVALID_SHAKE_MS;
        g.toast = TOAST_MS;
        return;
      }
      g.reveal = {
        row: g.row,
        guess,
        results: scoreGuess(guess, g.answer),
        start: g.time,
      };
    }

    function update(g) {
      g.time += STEP;
      if (g.shake > 0) g.shake = Math.max(0, g.shake - STEP);
      if (g.toast > 0) g.toast = Math.max(0, g.toast - STEP);
      if (g.reveal && g.time - g.reveal.start >= REVEAL_MS) {
        const { row, guess, results } = g.reveal;
        g.rows.push({ word: guess, results });
        for (let i = 0; i < COLS; i++) {
          upgradeKey(g, guess[i].toUpperCase(), results[i]);
        }
        g.reveal = null;
        const won = results.every((r) => r === 'green');
        if (won) {
          g.state = 'won';
          g.streak++;
        } else if (row === ROWS - 1) {
          g.state = 'lost';
          g.streak = 0;
        } else {
          g.row++;
          g.current = '';
        }
      }
    }

    // ------------------------------------------------------------------
    // Canvas rendering.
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

    function shakeOffset(g) {
      const decay = g.shake / INVALID_SHAKE_MS;
      return Math.sin(g.shake * 0.05) * 7 * decay;
    }

    function drawTile(ctx, x, y, letter, kind, sx) {
      ctx.save();
      if (sx !== undefined && sx !== 1) {
        const cx = x + TILE / 2;
        const cy = y + TILE / 2;
        ctx.translate(cx, cy);
        ctx.scale(sx, 1);
        ctx.translate(-cx, -cy);
      }
      const st = TILE_STYLE[kind];
      rr(ctx, x, y, TILE, TILE, 6);
      ctx.fillStyle = st.fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = st.stroke;
      ctx.stroke();
      if (letter) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(letter.toUpperCase(), x + TILE / 2, y + TILE / 2 + 1);
      }
      ctx.restore();
    }

    function drawHud(ctx, g) {
      ctx.textBaseline = 'middle';
      ctx.font = '600 12px ' + FONT;
      ctx.fillStyle = '#8b93a8';
      ctx.textAlign = 'left';
      ctx.fillText(tk('streak'), 20, 24);
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillStyle = '#e8edf8';
      ctx.textAlign = 'right';
      ctx.fillText(String(g.streak), W - 20, 24);
      ctx.strokeStyle = 'rgba(148, 168, 210, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, 44.5);
      ctx.lineTo(W - 12, 44.5);
      ctx.stroke();
    }

    function drawBoard(ctx, g) {
      const shakeX =
        g.shake > 0 && !g.reveal && g.row < ROWS ? shakeOffset(g) : 0;
      for (let r = 0; r < ROWS; r++) {
        const committed = r < g.rows.length;
        const flipping = !!g.reveal && r === g.reveal.row;
        const typing =
          !committed && !flipping && r === g.row && g.state === 'playing';
        for (let c = 0; c < COLS; c++) {
          const x = BOARD_X + c * (TILE + GAP) + (typing ? shakeX : 0);
          const y = BOARD_Y + r * (TILE + GAP);
          let letter = '';
          let kind = 'empty';
          let sx;
          if (committed) {
            letter = g.rows[r].word[c];
            kind = g.rows[r].results[c];
          } else if (flipping) {
            const local = g.time - g.reveal.start - c * STAGGER_MS;
            letter = g.reveal.guess[c];
            if (local < 0) {
              kind = 'typed';
            } else if (local < FLIP_MS) {
              const p = local / FLIP_MS;
              sx = Math.abs(Math.cos(Math.PI * p));
              kind = p < 0.5 ? 'typed' : g.reveal.results[c];
            } else {
              kind = g.reveal.results[c];
            }
          } else if (typing) {
            letter = g.current[c] || '';
            kind = letter ? 'typed' : 'empty';
          }
          drawTile(ctx, x, y, letter, kind, sx);
        }
      }
    }

    function drawKey(ctx, k, kind, fontSize) {
      const st = KEY_STYLE[kind];
      rr(ctx, k.x, k.y, k.w, k.h, 6);
      ctx.fillStyle = st.fill;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = st.stroke;
      ctx.stroke();
      ctx.fillStyle = st.letter;
      ctx.font = 'bold ' + fontSize + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(k.ch, k.x + k.w / 2, k.y + k.h / 2 + 1);
    }

    function drawKeyboard(ctx, g) {
      for (const k of KB_KEYS) drawKey(ctx, k, g.keyBest[k.ch] || 'default', 16);
      drawKey(ctx, ENTER_RECT, 'default', 18);
      drawKey(ctx, BACK_RECT, 'default', 18);
    }

    function drawToast(ctx, g) {
      const p = g.toast / TOAST_MS;
      let a = 1;
      if (p > 0.875) a = (1 - p) / 0.125; // fade in over the first 150 ms
      else if (p < 0.25) a = p / 0.25; // fade out over the last 300 ms
      a = Math.max(0, Math.min(1, a));
      const text = tk('invalid');
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '600 14px ' + FONT;
      const tw = ctx.measureText(text).width;
      const pw = tw + 36;
      const ph = 34;
      const px = (W - pw) / 2;
      const py = BOARD_Y + BOARD_H / 2 - ph / 2;
      rr(ctx, px, py, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(12, 16, 28, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(216, 169, 60, 0.65)';
      ctx.stroke();
      ctx.fillStyle = '#f0d48a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, py + ph / 2 + 1);
      ctx.restore();
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(6, 9, 18, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'won') {
        ctx.font = 'bold 36px ' + FONT;
        ctx.fillStyle = '#7ed491';
        ctx.fillText(tk('youWin'), W / 2, 300);
      } else {
        ctx.font = 'bold 36px ' + FONT;
        ctx.fillStyle = '#e8edf8';
        ctx.fillText(tk('gameOver'), W / 2, 260);
        // Reveal the answer in large letters.
        ctx.font = 'bold 46px ' + FONT;
        ctx.fillStyle = '#6cc47e';
        ctx.fillText(g.answer.toUpperCase(), W / 2, 335);
      }
      if (Math.floor(g.time / 450) % 2 === 0) {
        ctx.font = '600 14px ' + FONT;
        ctx.fillStyle = '#8b93a8';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          g.state === 'won' ? 380 : 420,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = BG_COLOR;
      ctx.fillRect(0, 0, W, H);
      drawHud(ctx, g);
      drawBoard(ctx, g);
      drawKeyboard(ctx, g);
      if (g.toast > 0) drawToast(ctx, g);
      if (g.state !== 'playing') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a 3x3 grid of letter tiles.
    // ------------------------------------------------------------------
    function WordleIcon(props) {
      const size = props && props.size ? props.size : 24;
      const grid = [
        ['#6aaa64', 'W'], ['#565b63', ''], ['#c9b458', 'O'],
        ['#565b63', ''], ['#6aaa64', 'R'], ['#565b63', ''],
        ['#c9b458', 'D'], ['#565b63', ''], ['#6aaa64', 'L'],
      ];
      const children = [
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(140, 170, 220, 0.4)',
          strokeWidth: 2,
        }),
      ];
      grid.forEach((cell, i) => {
        const col = i % 3;
        const row = (i / 3) | 0;
        const x = 7 + col * 18;
        const y = 7 + row * 18;
        children.push(
          h('rect', { x, y, width: 14, height: 14, rx: 3, fill: cell[0] }),
        );
        if (cell[1]) {
          children.push(
            h(
              'text',
              {
                x: x + 7,
                y: y + 7.5,
                textAnchor: 'middle',
                dominantBaseline: 'central',
                fontSize: 9,
                fontWeight: 700,
                fontFamily: 'Arial, sans-serif',
                fill: '#ffffff',
              },
              cell[1],
            ),
          );
        }
      });
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        children,
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function WordleGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants (input model
      // unchanged; taps already map to the same handlers).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();

        let scale = 1;
        let dpr = 1;
        function resize() {
          const r = wrap.getBoundingClientRect();
          let aw = r.width;
          let ah = r.height;
          if (!aw || !ah) {
            // Wrapper not laid out yet; fall back to the logical size.
            aw = W;
            ah = H;
          }
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(aw / W, ah / H);
          const cw = Math.max(1, Math.round(W * scale));
          const ch = Math.max(1, Math.round(H * scale));
          canvas.width = Math.round(cw * dpr);
          canvas.height = Math.round(ch * dpr);
          canvas.style.width = cw + 'px';
          canvas.style.height = ch + 'px';
        }

        // Keyboard input: A-Z fills the current row, Backspace deletes,
        // Enter submits (or starts a new round after win/loss). All game
        // keys are preventDefault'ed so the page never scrolls.
        const GAME_KEYS = new Set([
          'Backspace',
          'Enter',
          ...Array.from({ length: 26 }, (_, i) => 'Key' + String.fromCharCode(65 + i)),
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'Enter') {
            handleEnter(g);
            return;
          }
          if (e.code === 'Backspace') {
            handleBackspace(g);
            return;
          }
          const m = /^Key([A-Z])$/.exec(e.code);
          if (m) handleLetter(g, m[1]);
        };

        // Pointer input: the on-screen keyboard maps to the same keys;
        // after a round ends, a tap anywhere starts a new one.
        const toLocal = (e) => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - rect.left) / rect.width) * W,
            y: ((e.clientY - rect.top) / rect.height) * H,
          };
        };
        const inRect = (p, k) =>
          p.x >= k.x && p.x <= k.x + k.w && p.y >= k.y && p.y <= k.y + k.h;
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') {
            newRound(g);
            return;
          }
          if (g.reveal) return;
          const p = toLocal(e);
          if (inRect(p, ENTER_RECT)) {
            handleEnter(g);
            return;
          }
          if (inRect(p, BACK_RECT)) {
            handleBackspace(g);
            return;
          }
          for (const k of KB_KEYS) {
            if (inRect(p, k)) {
              handleLetter(g, k.ch);
              return;
            }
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
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);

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
            touchUIFlag ? t('controlsTouch') : t('controls'),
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
              touchAction: 'none',
              background: BG_COLOR,
              borderRadius: 4,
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
          'wordle: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 65,
              locale: NS,
              label: () => t('panel.label'),
            },
            WordleIcon,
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
            WordleGame,
          ),
        );
      },
    };
  },
});