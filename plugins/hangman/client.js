// Hangman — a client panel plugin: the classic word-guessing game presented
// as a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser on a 2D canvas; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 64) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/hangman',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'hangman.panel';
    const PANEL_ID = 'hangman';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Hangman',
        title: 'Hangman',
        controls: 'Guess: type A–Z or click keys · Start: Enter',
        controlsTouch: 'Guess: type A–Z or tap keys · Start: tap',
        level: 'LV',
        lives: 'LIVES',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '猜单词',
        title: '猜单词',
        controls: '猜字母：键盘 A–Z 或点击按键 · 开始：回车键',
        controlsTouch: '猜字母：键盘 A–Z 或点按按键 · 点击开始',
        level: '关卡',
        lives: '生命',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: tapping on-screen keys is pointer-native and
    // every guess is an independent phase-gated action (already-
    // guessed keys do nothing), so multi-touch needs no ownership
    // changes. The wave adds tap-anywhere start/continue on the
    // menu/win/gameover overlays (previously keyboard-only) and
    // wording variants. Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
    // orientation / pointer changes.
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

    // Locale translate; bound in apply(). Falls back to the key itself.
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
    // Word banks: common English words, UPPERCASE A–Z only, grouped by
    // length. Level 1–3 → 4–5 letters, 4–6 → 6–7, 7+ → 8–9.
    // ------------------------------------------------------------------
    const WORD_BANKS = [
      // 4–5 letters
      [
        'BIRD', 'FROG', 'STAR', 'MOON', 'FISH', 'TREE', 'BOOK', 'DARK',
        'GOLD', 'FIRE', 'WIND', 'SNOW',
        'TIGER', 'APPLE', 'BRAVE', 'CLOUD', 'DANCE', 'EAGLE', 'FLAME',
        'GRAPE', 'HOUSE', 'JUICE', 'LEMON', 'MANGO', 'NIGHT', 'OCEAN',
        'PIANO', 'QUEEN', 'RIVER', 'STONE', 'TOWER', 'WHALE', 'BEACH',
        'CANDY', 'DREAM', 'GREEN', 'HONEY', 'PLANT', 'SHARK', 'SPICE',
        'TRAIN', 'BREAD', 'CLOCK',
      ],
      // 6–7 letters
      [
        'ORANGE', 'BANANA', 'GARDEN', 'SILVER', 'STREAM', 'WINTER',
        'SUMMER', 'FROZEN', 'MARKET', 'POCKET', 'ROCKET', 'CASTLE',
        'DRAGON', 'JUNGLE', 'PIRATE', 'TEAPOT', 'VIOLIN', 'WALNUT',
        'RAINBOW', 'MONSTER', 'COMPASS', 'DOLPHIN', 'FANTASY', 'GIRAFFE',
        'HARMONY', 'KITCHEN', 'LEOPARD', 'MORNING', 'OCTOBER', 'PICTURE',
        'WHISTLE', 'PYRAMID', 'JOURNEY', 'BLANKET', 'TRUMPET', 'VOLCANO',
        'CRYSTAL', 'FEATHER', 'BLOSSOM', 'HOLIDAY',
      ],
      // 8–9 letters
      [
        'CARNIVAL', 'ELEPHANT', 'FIREWORK', 'HARVESTER', 'MONOTONE',
        'OVERCOME', 'SUNSHINE', 'MAGNETIC', 'MUSHROOM', 'SAPPHIRE',
        'LAVENDER', 'GARDENIA', 'FESTIVAL', 'MONOLITH', 'TREASURE',
        'WORKSHOP',
        'BUTTERFLY', 'CHOCOLATE', 'DANDELION', 'JELLYFISH', 'NIGHTFALL',
        'WHIRLWIND', 'CATHEDRAL', 'CELEBRATE', 'EVERGREEN', 'ADVENTURE',
        'CROCODILE', 'HURRICANE', 'SNOWFLAKE', 'STARLIGHT',
      ],
    ];

    function bankIndexFor(level) {
      return level <= 3 ? 0 : level <= 6 ? 1 : 2;
    }

    function shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    }

    // ------------------------------------------------------------------
    // Game state and rules.
    // ------------------------------------------------------------------
    const MAX_WRONG = 6;

    function newGame() {
      return {
        state: 'menu', // menu | playing | win | gameover
        frame: 0,
        level: 1,
        word: '',
        guessed: new Set(),
        wrong: 0,
        lastWord: '',
        bag: [],
        bagBank: -1,
        bagIdx: 0,
        shake: 0, // frames of red shake on the gallows
        slotFlash: 0, // frames of green flash on revealed slots
        hover: -1, // hovered keyboard letter
        pressed: { enter: false },
      };
    }

    // Draw the next word from the level's bank. Shuffled bag, no
    // immediate repeats of the previous word.
    function pickWord(g) {
      const bi = bankIndexFor(g.level);
      if (g.bagBank !== bi || g.bagIdx >= g.bag.length) {
        g.bag = shuffle(WORD_BANKS[bi]);
        g.bagBank = bi;
        g.bagIdx = 0;
      }
      let idx = g.bagIdx++;
      let w = g.bag[idx];
      if (w === g.lastWord && g.bag.length > 1) {
        const other = idx === 0 ? 1 : 0;
        const tmp = g.bag[idx];
        g.bag[idx] = g.bag[other];
        g.bag[other] = tmp;
        w = g.bag[idx];
      }
      g.lastWord = w;
      return w;
    }

    function startRound(g) {
      g.word = pickWord(g);
      g.guessed = new Set();
      g.wrong = 0;
      g.shake = 0;
      g.slotFlash = 0;
      g.state = 'playing';
    }

    function isWin(g) {
      for (const c of g.word) {
        if (!g.guessed.has(c)) return false;
      }
      return true;
    }

    function guessLetter(g, ch) {
      if (g.state !== 'playing') return;
      if (g.guessed.has(ch)) return; // already-guessed keys do nothing
      g.guessed.add(ch);
      if (g.word.indexOf(ch) >= 0) {
        g.slotFlash = 20; // brief green flash on revealed slots
        if (isWin(g)) g.state = 'win';
      } else {
        g.wrong++;
        g.shake = 20; // red shake on the gallows
        if (g.wrong >= MAX_WRONG) g.state = 'gameover';
      }
    }

    function update(g) {
      g.frame++;
      if (g.shake > 0) g.shake--;
      if (g.slotFlash > 0) g.slotFlash--;
      if (g.pressed.enter) {
        g.pressed.enter = false;
        if (g.state === 'menu') {
          g.level = 1;
          startRound(g);
        } else if (g.state === 'win') {
          g.level++;
          startRound(g);
        } else if (g.state === 'gameover') {
          startRound(g); // retry: new word, same level
        }
      }
    }

    // ------------------------------------------------------------------
    // Layout: logical canvas 640×700. Gallows on top, word slots below,
    // on-screen A–Z keyboard at the bottom.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 700;
    const HUD_H = 44;

    // Gallows geometry.
    const GX = 180; // post x
    const G_TOP = 78; // beam y
    const G_GROUND = 336; // base y
    const BEAM_END = 330; // beam right end x
    const ROPE_BOTTOM = 100; // rope end y
    const HEAD_CY = ROPE_BOTTOM + 24; // head center y (r = 24)
    const HEAD_R = 24;
    const BODY_TOP = HEAD_CY + HEAD_R; // 148
    const BODY_BOTTOM = 222;
    const ARM_Y = 166;
    const ARM_REACH_X = 36;
    const ARM_REACH_Y = 44;
    const LEG_REACH_X = 32;
    const LEG_REACH_Y = 56;

    // Word slot area.
    const SLOT_LINE_Y = 420;

    // On-screen keyboard: rows of 10 / 9 / 7 keys.
    const KB_ROWS = ['ABCDEFGHIJ', 'KLMNOPQRS', 'TUVWXYZ'];
    const KW = 54;
    const KH = 46;
    const KGAP = 8;
    const KB_TOP = 486;
    const KSTEP = KH + 12;

    const KEYS = [];
    KB_ROWS.forEach((row, ri) => {
      const y = KB_TOP + ri * KSTEP;
      const width = row.length * KW + (row.length - 1) * KGAP;
      const x0 = (W - width) / 2;
      for (let i = 0; i < row.length; i++) {
        KEYS.push({
          ch: row[i],
          x: x0 + i * (KW + KGAP),
          y: y,
          w: KW,
          h: KH,
        });
      }
    });

    function keyAt(x, y) {
      for (const k of KEYS) {
        if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) {
          return k;
        }
      }
      return null;
    }

    // ------------------------------------------------------------------
    // Canvas drawing (pure Canvas 2D).
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + hh - r);
      ctx.arcTo(x + w, y + hh, x + w - r, y + hh, r);
      ctx.lineTo(x + r, y + hh);
      ctx.arcTo(x, y + hh, x, y + hh - r, r);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x, y + r, r);
      ctx.closePath();
    }

    const FONT_MONO = '"Courier New", Courier, monospace';

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 184, 77, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = 'bold 14px ' + FONT_MONO;
      ctx.fillStyle = '#ffb84d';
      ctx.fillText(tk('level') + ' ' + g.level, 14, HUD_H / 2 + 1);

      // Lives as pips on the right.
      const lives = MAX_WRONG - g.wrong;
      for (let i = 0; i < MAX_WRONG; i++) {
        const px = W - 20 - (MAX_WRONG - 1 - i) * 18;
        ctx.beginPath();
        ctx.arc(px, HUD_H / 2, 6, 0, Math.PI * 2);
        if (i < lives) {
          ctx.fillStyle = '#ff5560';
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(159, 179, 209, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.textAlign = 'right';
      ctx.font = 'bold 12px ' + FONT_MONO;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('lives'), W - 20 - MAX_WRONG * 18 - 8, HUD_H / 2 + 1);
    }

    function drawGallows(ctx, g) {
      const shaking = g.shake > 0;
      const ox = shaking ? Math.sin(g.frame * 0.9) * 3 * (g.shake / 20) : 0;
      ctx.save();
      ctx.translate(ox, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Frame (post, beam, base, rope) in light gray; red while shaking.
      ctx.strokeStyle = shaking ? '#ff6b6b' : '#aab6ca';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(GX, G_GROUND);
      ctx.lineTo(GX, G_TOP);
      ctx.lineTo(BEAM_END, G_TOP);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(GX - 45, G_GROUND);
      ctx.lineTo(GX + 45, G_GROUND);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(BEAM_END, G_TOP);
      ctx.lineTo(BEAM_END, ROPE_BOTTOM);
      ctx.stroke();

      // Figure pieces, chalk-white strokes, one per wrong guess.
      ctx.strokeStyle = '#e8ecf4';
      ctx.lineWidth = 5;
      const p = g.wrong;
      if (p >= 1) {
        // head
        ctx.beginPath();
        ctx.arc(BEAM_END, HEAD_CY, HEAD_R, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p >= 2) {
        // body
        ctx.beginPath();
        ctx.moveTo(BEAM_END, BODY_TOP);
        ctx.lineTo(BEAM_END, BODY_BOTTOM);
        ctx.stroke();
      }
      if (p >= 3) {
        // left arm
        ctx.beginPath();
        ctx.moveTo(BEAM_END, ARM_Y);
        ctx.lineTo(BEAM_END - ARM_REACH_X, ARM_Y + ARM_REACH_Y);
        ctx.stroke();
      }
      if (p >= 4) {
        // right arm
        ctx.beginPath();
        ctx.moveTo(BEAM_END, ARM_Y);
        ctx.lineTo(BEAM_END + ARM_REACH_X, ARM_Y + ARM_REACH_Y);
        ctx.stroke();
      }
      if (p >= 5) {
        // left leg
        ctx.beginPath();
        ctx.moveTo(BEAM_END, BODY_BOTTOM);
        ctx.lineTo(BEAM_END - LEG_REACH_X, BODY_BOTTOM + LEG_REACH_Y);
        ctx.stroke();
      }
      if (p >= 6) {
        // right leg
        ctx.beginPath();
        ctx.moveTo(BEAM_END, BODY_BOTTOM);
        ctx.lineTo(BEAM_END + LEG_REACH_X, BODY_BOTTOM + LEG_REACH_Y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWord(ctx, g) {
      if (!g.word) return;
      const n = g.word.length;
      const spacing = Math.min(56, 560 / n);
      const x0 = (W - spacing * (n - 1)) / 2;
      ctx.lineCap = 'round';
      ctx.font = 'bold 34px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      for (let i = 0; i < n; i++) {
        const x = x0 + i * spacing;
        const ch = g.word[i];
        const guessed = g.guessed.has(ch);
        // slot underline
        ctx.strokeStyle = guessed
          ? 'rgba(255, 184, 77, 0.6)'
          : 'rgba(159, 179, 209, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - spacing * 0.35, SLOT_LINE_Y);
        ctx.lineTo(x + spacing * 0.35, SLOT_LINE_Y);
        ctx.stroke();
        if (guessed) {
          ctx.fillStyle = g.slotFlash > 0 ? '#5dff8a' : '#ffb84d';
          ctx.fillText(ch, x, SLOT_LINE_Y - 12);
        }
      }
    }

    function drawKeyboard(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const k of KEYS) {
        const guessed = g.guessed.has(k.ch);
        const inWord = guessed && g.word && g.word.indexOf(k.ch) >= 0;
        const hovered =
          g.hover === k.ch && !guessed && g.state === 'playing';
        rr(ctx, k.x, k.y, k.w, k.h, 8);
        ctx.fillStyle = guessed
          ? inWord
            ? 'rgba(61, 220, 104, 0.14)'
            : 'rgba(255, 85, 96, 0.12)'
          : hovered
            ? '#3c4a63'
            : '#2a3346';
        ctx.fill();
        ctx.strokeStyle = guessed
          ? inWord
            ? 'rgba(61, 220, 104, 0.5)'
            : 'rgba(255, 85, 96, 0.45)'
          : 'rgba(159, 179, 209, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.font = 'bold 18px ' + FONT_MONO;
        ctx.fillStyle = guessed
          ? inWord
            ? '#57d977'
            : '#ff7078'
          : '#dfe7f5';
        ctx.fillText(k.ch, k.x + k.w / 2, k.y + k.h / 2 + 1);
        if (guessed && !inWord) {
          // struck through
          ctx.strokeStyle = 'rgba(255, 112, 120, 0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(k.x + 10, k.y + k.h / 2);
          ctx.lineTo(k.x + k.w - 10, k.y + k.h / 2);
          ctx.stroke();
        }
      }
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function dimOverlay(ctx) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
    }

    function drawMenu(ctx, g) {
      dimOverlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 36px ' + FONT_MONO;
      ctx.fillStyle = '#ffb84d';
      ctx.fillText(tk('title'), W / 2, 250);
      ctx.font = '13px ' + FONT_MONO;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        302,
      );
      if (blinkOn(g)) {
        ctx.font = 'bold 15px ' + FONT_MONO;
        ctx.fillStyle = '#5dff8a';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          360,
        );
      }
    }

    function drawWin(ctx, g) {
      dimOverlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 32px ' + FONT_MONO;
      ctx.fillStyle = '#5dff8a';
      ctx.fillText(tk('youWin'), W / 2, 270);
      ctx.font = '14px ' + FONT_MONO;
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk('level') + ' ' + g.level + ' · ' + tk('lives') + ' ' +
          (MAX_WRONG - g.wrong),
        W / 2,
        322,
      );
      if (blinkOn(g)) {
        ctx.font = 'bold 15px ' + FONT_MONO;
        ctx.fillStyle = '#ffb84d';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          380,
        );
      }
    }

    function drawGameOver(ctx, g) {
      dimOverlay(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 32px ' + FONT_MONO;
      ctx.fillStyle = '#ff5560';
      ctx.fillText(tk('gameOver'), W / 2, 258);
      // reveal the word
      ctx.font = 'bold 26px ' + FONT_MONO;
      ctx.fillStyle = '#ffb84d';
      ctx.fillText(g.word, W / 2, 312);
      if (blinkOn(g)) {
        ctx.font = 'bold 15px ' + FONT_MONO;
        ctx.fillStyle = '#5dff8a';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          372,
        );
      }
    }

    function draw(ctx, g) {
      // dark slate background
      ctx.fillStyle = '#141a26';
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);
      drawGallows(ctx, g);
      drawWord(ctx, g);
      drawKeyboard(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win') drawWin(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Panel component.
    // ------------------------------------------------------------------
    function HangmanGame() {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + tap-anywhere
      // overlay start (input model unchanged).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = newGame();
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        let scale = 1;
        let dpr = 1;
        // Fallback logical size if the wrapper rect is 0 at first observe.
        let vw = 640;
        let vh = 700;

        function resize() {
          const rect = wrap.getBoundingClientRect();
          vw = rect.width;
          vh = rect.height;
          if (vw === 0 || vh === 0) {
            vw = 640;
            vh = 700;
          }
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / W, ah / H);
          const cw = Math.max(1, Math.round(W * scale));
          const ch = Math.max(1, Math.round(H * scale));
          canvas.style.width = cw + 'px';
          canvas.style.height = ch + 'px';
          canvas.width = Math.round(cw * dpr);
          canvas.height = Math.round(ch * dpr);
        }

        function frame(now) {
          raf = requestAnimationFrame(frame);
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

        function canvasPos(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
            y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
          };
        }

        const onPointerDown = (e) => {
          e.preventDefault();
          // Tap anywhere on the menu/win/gameover overlays starts
          // or continues (previously keyboard-only). During play,
          // taps hit the on-screen keyboard.
          if (g.state !== 'playing') {
            g.pressed.enter = true;
            return;
          }
          const pos = canvasPos(e);
          const k = keyAt(pos.x, pos.y);
          if (k) guessLetter(g, k.ch);
        };
        const onPointerMove = (e) => {
          const pos = canvasPos(e);
          const k = keyAt(pos.x, pos.y);
          g.hover =
            k && g.state === 'playing' && !g.guessed.has(k.ch)
              ? k.ch
              : -1;
        };
        const onPointerLeave = () => {
          g.hover = -1;
        };
        const onKeyDown = (e) => {
          if (e.repeat) return;
          const m = /^Key([A-Z])$/.exec(e.code);
          if (m) {
            e.preventDefault();
            guessLetter(g, m[1]);
            return;
          }
          if (
            e.code === 'Enter' ||
            e.code === 'NumpadEnter' ||
            e.code === 'Space'
          ) {
            e.preventDefault();
            g.pressed.enter = true;
          }
        };

        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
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
            width: '100%',
            background: 'var(--dsw-alias-bg-layer-1, #10141f)',
            color: 'var(--dsw-alias-label-primary, #e8eefc)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 12px',
              borderBottom:
                '1px solid var(--dsw-alias-border-l1, rgba(120, 140, 180, 0.25))',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: '0.02em',
              },
            },
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary, #9fb3d1)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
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
              flex: '1 1 auto',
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
            'aria-label': tk('panel.label'),
            style: { touchAction: 'none', cursor: 'pointer' },
          }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Sidebar icon: inline SVG, no external file references.
    // ------------------------------------------------------------------
    function HangmanIcon(props) {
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
          stroke: 'rgba(255, 184, 77, 0.45)',
          strokeWidth: 2,
        }),
        h('path', {
          d: 'M18 46 V14 H40 V20',
          fill: 'none',
          stroke: '#c9d3e4',
          strokeWidth: 3,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('line', {
          x1: 12,
          y1: 46,
          x2: 26,
          y2: 46,
          stroke: '#c9d3e4',
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
        h('circle', {
          cx: 40,
          cy: 26,
          r: 6,
          fill: 'none',
          stroke: '#ffb84d',
          strokeWidth: 3,
        }),
        h('line', {
          x1: 14,
          y1: 54,
          x2: 22,
          y2: 54,
          stroke: '#ffb84d',
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
        h('line', {
          x1: 28,
          y1: 54,
          x2: 36,
          y2: 54,
          stroke: '#ffb84d',
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
        h('line', {
          x1: 42,
          y1: 54,
          x2: 50,
          y2: 54,
          stroke: '#ffb84d',
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'hangman: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 64,
              locale: NS,
              label: () => t('panel.label'),
            },
            HangmanIcon,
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
            HangmanGame,
          ),
        );
      },
    };
  },
});