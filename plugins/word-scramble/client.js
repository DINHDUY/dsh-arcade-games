// Word Scramble — a client panel plugin: rearrange scrambled letter tiles
// into English words across ten rounds. Everything (game loop, rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 107) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/word-scramble',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'word-scramble.panel';
    const PANEL_ID = 'word-scramble';

    // Locale dictionaries for en and zh. The browser locale package falls
    // back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Word Scramble',
        title: 'Word Scramble',
        controls:
          'Click or type letters · Enter: submit · Backspace: undo · Tab: skip · Shift+S: shuffle · Shift+R: restart',
        controlsTouch:
          'Tap letters to place · Tap placed letters to undo · Tap SKIP or SHUFFLE · Tap to start',
        score: 'SCORE',
        round: 'ROUND',
        shuffle: 'SHUFFLE',
        skip: 'SKIP',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP OR PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '单词重组',
        title: '单词重组',
        controls:
          '点击或输入字母 · 回车：提交 · 退格：撤销 · Tab：跳过 · Shift+S：重排 · Shift+R：重开',
        controlsTouch:
          '点按字母放置 · 点按已放字母撤销 · 点按跳过或重排 · 点按开始',
        score: '得分',
        round: '回合',
        shuffle: '重排',
        skip: '跳过',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点按或按回车开始',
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
    // Touch / device detection. The game is fully playable with a pointer
    // (taps fire pointerdown); these helpers only pick wording variants.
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
    // Game constants and word pool.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 520;
    const ROUNDS = 10;
    const WIN_SCORE = 7;
    const TILE = 44;
    const GAP = 12;
    const ROW_Y = 150; // scrambled letter pool row
    const SLOT_Y = 272; // answer slot row
    const BTN_Y = H - 54;
    const BTN_H = 34;
    const SHUFFLE_BTN = { x: 16, y: BTN_Y, w: 140, h: BTN_H };
    const SKIP_BTN = { x: 170, y: BTN_Y, w: 110, h: BTN_H };

    // ~60 common English words, length 4–8. Game content only; the letters
    // shown are locale-neutral English.
    const WORDS = [
      'garden', 'bridge', 'planet', 'castle', 'rocket',
      'forest', 'candle', 'mirror', 'thunder', 'anchor',
      'basket', 'bottle', 'circle', 'dragon', 'engine',
      'frozen', 'garage', 'island', 'jungle', 'kitten',
      'lantern', 'marble', 'napkin', 'orange', 'pencil',
      'pirate', 'pocket', 'purple', 'rabbit', 'ribbon',
      'saddle', 'silver', 'summer', 'teacher', 'timber',
      'tunnel', 'umbrella', 'velvet', 'wallet', 'window',
      'winter', 'yellow', 'zebra', 'flower', 'guitar',
      'hammer', 'jacket', 'kettle', 'meadow', 'pepper',
      'quartz', 'shrimp', 'sponge', 'sunset', 'ticket',
      'tomato', 'tower', 'whale', 'wheat', 'zephyr', 'falcon',
    ];

    function shuffleInPlace(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }

    // Scramble a word's letters, guaranteeing scramble !== original.
    function scrambleLetters(word) {
      const target = word.toUpperCase();
      const letters = target.split('');
      let tries = 0;
      do {
        shuffleInPlace(letters);
        tries++;
      } while (letters.join('') === target && tries < 50);
      if (letters.join('') === target && letters.length > 1) {
        const tmp = letters[0];
        letters[0] = letters[1];
        letters[1] = tmp;
      }
      return letters;
    }

    function pickWords() {
      const pool = WORDS.slice();
      shuffleInPlace(pool);
      return pool.slice(0, ROUNDS);
    }

    // ------------------------------------------------------------------
    // Game state helpers. State: 'menu' | 'playing' | 'correct' |
    // 'wrong' | 'win' | 'lose'.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu',
        frame: 0,
        score: 0,
        round: 0, // 0-based; rounds played = round
        words: [],
        word: '',
        tiles: [], // [{ ch, slot }] slot === -1 means still in the pool
        slots: [], // answer row: tile index or -1
        shuffleUsed: false,
        correctT: 0, // frames of the green flash (500ms = 30 frames)
        shakeT: 0, // frames of the red shake (400ms = 24 frames)
      };
    }

    function startRound(g) {
      g.word = g.words[g.round];
      const letters = scrambleLetters(g.word);
      g.tiles = letters.map((ch) => ({ ch, slot: -1 }));
      g.slots = new Array(letters.length).fill(-1);
      g.shuffleUsed = false;
      g.correctT = 0;
      g.shakeT = 0;
    }

    function startGame(g) {
      g.words = pickWords();
      g.score = 0;
      g.round = 0;
      g.state = 'playing';
      startRound(g);
    }

    function advance(g) {
      g.round++;
      if (g.round >= ROUNDS) {
        g.state = g.score >= WIN_SCORE ? 'win' : 'lose';
      } else {
        startRound(g);
      }
    }

    function placeTile(g, tileIdx) {
      const slotIdx = g.slots.indexOf(-1);
      if (slotIdx === -1) return;
      g.tiles[tileIdx].slot = slotIdx;
      g.slots[slotIdx] = tileIdx;
    }

    function removeTile(g, slotIdx) {
      const tileIdx = g.slots[slotIdx];
      if (tileIdx < 0) return;
      g.tiles[tileIdx].slot = -1;
      g.slots[slotIdx] = -1;
    }

    function typeLetter(g, ch) {
      for (let i = 0; i < g.tiles.length; i++) {
        if (g.tiles[i].slot === -1 && g.tiles[i].ch === ch) {
          placeTile(g, i);
          return;
        }
      }
    }

    function removeLast(g) {
      for (let i = g.slots.length - 1; i >= 0; i--) {
        if (g.slots[i] >= 0) {
          removeTile(g, i);
          return;
        }
      }
    }

    function shuffleRound(g) {
      if (g.shuffleUsed) return;
      g.shuffleUsed = true;
      const free = [];
      for (let i = 0; i < g.tiles.length; i++) {
        if (g.tiles[i].slot === -1) free.push(i);
      }
      const letters = free.map((i) => g.tiles[i].ch);
      shuffleInPlace(letters);
      free.forEach((tileIdx, j) => {
        g.tiles[tileIdx].ch = letters[j];
      });
    }

    function submit(g) {
      if (g.state !== 'playing') return;
      let full = true;
      let answer = '';
      for (let i = 0; i < g.slots.length; i++) {
        if (g.slots[i] < 0) {
          full = false;
          break;
        }
        answer += g.tiles[g.slots[i]].ch;
      }
      if (!full) return;
      if (answer === g.word.toUpperCase()) {
        g.score++;
        g.state = 'correct';
        g.correctT = 30; // 500ms at 60Hz
      } else {
        g.state = 'wrong';
        g.shakeT = 24; // 400ms at 60Hz
      }
    }

    function skipRound(g) {
      if (g.state !== 'playing') return;
      advance(g);
    }

    function update(g) {
      g.frame++;
      if (g.state === 'correct') {
        g.correctT--;
        if (g.correctT <= 0) advance(g);
      } else if (g.state === 'wrong') {
        g.shakeT--;
        if (g.shakeT <= 0) g.state = 'playing';
      }
    }

    // ------------------------------------------------------------------
    // Layout helpers and canvas drawing (pure Canvas 2D).
    // ------------------------------------------------------------------
    function rowX(n, i) {
      const total = n * TILE + (n - 1) * GAP;
      return (W - total) / 2 + i * (TILE + GAP);
    }

    function inRect(x, y, r) {
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    function rr(ctx, x, y, w, hh, radius) {
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.arcTo(x + w, y, x + w, y + radius, radius);
      ctx.lineTo(x + w, y + hh - radius);
      ctx.arcTo(x + w, y + hh, x + w - radius, y + hh, radius);
      ctx.lineTo(x + radius, y + hh);
      ctx.arcTo(x, y + hh, x, y + hh - radius, radius);
      ctx.lineTo(x, y + radius);
      ctx.arcTo(x, y, x + radius, y, radius);
      ctx.closePath();
    }

    function drawTile(ctx, x, y, ch, shakeOffset) {
      rr(ctx, x + shakeOffset, y, TILE, TILE, 8);
      ctx.fillStyle = '#2a3040';
      ctx.fill();
      ctx.strokeStyle = 'rgba(170, 190, 230, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 20px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, x + TILE / 2 + shakeOffset, y + TILE / 2 + 1);
    }

    function drawEmptySlot(ctx, x, y, shakeOffset) {
      ctx.setLineDash([5, 4]);
      rr(ctx, x + shakeOffset + 1, y + 1, TILE - 2, TILE - 2, 7);
      ctx.strokeStyle = 'rgba(160, 180, 220, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawButton(ctx, rect, label, enabled) {
      rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fillStyle = enabled ? '#2a3040' : '#20242f';
      ctx.fill();
      ctx.strokeStyle = enabled ? 'rgba(170, 190, 230, 0.55)' : 'rgba(120, 130, 150, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = enabled ? '#e8eefc' : 'rgba(160, 170, 190, 0.45)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    }

    function draw(ctx, g) {
      // Calm parchment-dark background.
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#171a24');
      grad.addColorStop(1, '#10131c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const shakeOffset =
        g.state === 'wrong'
          ? Math.sin(g.shakeT * 0.9) * 6 * (g.shakeT / 24)
          : 0;

      // HUD: round top-left, score top-right.
      ctx.font = 'bold 13px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(200, 210, 235, 0.85)';
      ctx.textAlign = 'left';
      ctx.fillText(
        tk('round') + ' ' + Math.min(g.round + 1, ROUNDS) + '/' + ROUNDS,
        16,
        24,
      );
      ctx.textAlign = 'right';
      ctx.fillText(tk('score') + ' ' + g.score, W - 16, 24);

      if (g.state === 'menu') {
        drawOverlay(ctx, g, tk('title'), touchUIFlag ? tk('controlsTouch') : tk('controls'), null);
        return;
      }

      // Scrambled letter pool.
      for (let i = 0; i < g.tiles.length; i++) {
        const x = rowX(g.tiles.length, i);
        if (g.tiles[i].slot === -1) {
          drawTile(ctx, x, ROW_Y, g.tiles[i].ch, shakeOffset);
        } else {
          drawEmptySlot(ctx, x, ROW_Y, shakeOffset);
        }
      }

      // Answer row.
      for (let i = 0; i < g.slots.length; i++) {
        const x = rowX(g.slots.length, i);
        if (g.slots[i] >= 0) {
          drawTile(ctx, x, SLOT_Y, g.tiles[g.slots[i]].ch, shakeOffset);
        } else {
          drawEmptySlot(ctx, x, SLOT_Y, shakeOffset);
        }
      }

      // Buttons: shuffle (bottom-left) and skip.
      drawButton(ctx, SHUFFLE_BTN, tk('shuffle'), !g.shuffleUsed && g.state === 'playing');
      drawButton(ctx, SKIP_BTN, tk('skip'), g.state === 'playing');

      // Correct flash: green tint plus the solved word.
      if (g.state === 'correct') {
        ctx.fillStyle = 'rgba(70, 200, 120, 0.16)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#7de8a0';
        ctx.font = 'bold 22px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(g.word.toUpperCase(), W / 2, SLOT_Y + TILE + 44);
      }

      if (g.state === 'win') {
        drawOverlay(ctx, g, tk('youWin'), null, g.score + '/10');
      } else if (g.state === 'lose') {
        drawOverlay(ctx, g, tk('gameOver'), null, g.score + '/10');
      }
    }

    function drawOverlay(ctx, g, headline, subLine, scoreLine) {
      ctx.fillStyle = 'rgba(10, 12, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(headline, W / 2, 200);
      let y = 250;
      if (subLine) {
        ctx.font = '13px sans-serif';
        ctx.fillStyle = 'rgba(200, 210, 235, 0.8)';
        ctx.fillText(subLine, W / 2, y);
        y += 36;
      }
      if (scoreLine) {
        ctx.font = 'bold 20px sans-serif';
        ctx.fillStyle = '#aee8c4';
        ctx.fillText(tk('score') + ' ' + scoreLine, W / 2, y);
        y += 44;
      }
      // Blinking pressStart prompt.
      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.font = 'bold 14px sans-serif';
        ctx.fillStyle = '#7ec8ff';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, y + 20);
      }
    }

    // ------------------------------------------------------------------
    // Input handling.
    // ------------------------------------------------------------------
    function handleTap(g, x, y) {
      if (g.state === 'menu' || g.state === 'win' || g.state === 'lose') {
        startGame(g); // Tap anywhere starts/restarts (touch parity with Enter/Space).
        return;
      }
      if (g.state !== 'playing') return;
      // Buttons.
      if (inRect(x, y, SHUFFLE_BTN)) {
        shuffleRound(g);
        return;
      }
      if (inRect(x, y, SKIP_BTN)) {
        skipRound(g);
        return;
      }
      // Scrambled pool tiles.
      for (let i = 0; i < g.tiles.length; i++) {
        const r = { x: rowX(g.tiles.length, i), y: ROW_Y, w: TILE, h: TILE };
        if (g.tiles[i].slot === -1 && inRect(x, y, r)) {
          placeTile(g, i);
          return;
        }
      }
      // Filled answer slots return their tile.
      for (let i = 0; i < g.slots.length; i++) {
        const r = { x: rowX(g.slots.length, i), y: SLOT_Y, w: TILE, h: TILE };
        if (g.slots[i] >= 0 && inRect(x, y, r)) {
          removeTile(g, i);
          return;
        }
      }
    }

    function handleKey(g, e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (g.state === 'menu' || g.state === 'win' || g.state === 'lose') {
        if (k === 'Enter' || k === ' ') {
          e.preventDefault();
          startGame(g);
        }
        return;
      }
      if (g.state !== 'playing') return; // feedback frames ignore input
      if (k === 'Tab') {
        e.preventDefault();
        skipRound(g);
        return;
      }
      if (k === 'Backspace') {
        e.preventDefault();
        removeLast(g);
        return;
      }
      if (k === 'Enter') {
        e.preventDefault();
        submit(g);
        return;
      }
      if (/^[a-zA-Z]$/.test(k)) {
        e.preventDefault();
        if (k === 'S') {
          shuffleRound(g); // Shift+S shuffles; plain s types a letter
        } else if (k === 'R') {
          startGame(g); // Shift+R restarts; plain r types a letter
        } else {
          typeLetter(g, k.toUpperCase());
        }
      }
    }

    // ------------------------------------------------------------------
    // Sidebar icon: inline SVG in the snake icon style — dark rounded tile
    // with scrambled letter tiles and an arrow reordering them.
    // ------------------------------------------------------------------
    function WordScrambleIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: props.size || 20,
          height: props.size || 20,
        },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(130, 160, 220, 0.4)', strokeWidth: 2 }),
        h('rect', { x: 8, y: 26, width: 14, height: 14, rx: 3, fill: '#2a3040', stroke: 'rgba(170, 190, 230, 0.55)', strokeWidth: 1.5 }),
        h('rect', { x: 25, y: 26, width: 14, height: 14, rx: 3, fill: '#2a3040', stroke: 'rgba(170, 190, 230, 0.55)', strokeWidth: 1.5 }),
        h('rect', { x: 42, y: 26, width: 14, height: 14, rx: 3, fill: '#2a3040', stroke: 'rgba(170, 190, 230, 0.55)', strokeWidth: 1.5 }),
        h('text', { x: 15, y: 36.5, fontFamily: 'Courier New, monospace', fontSize: 10, fontWeight: 'bold', fill: '#e8eefc', textAnchor: 'middle' }, 'G'),
        h('text', { x: 32, y: 36.5, fontFamily: 'Courier New, monospace', fontSize: 10, fontWeight: 'bold', fill: '#e8eefc', textAnchor: 'middle' }, 'A'),
        h('text', { x: 49, y: 36.5, fontFamily: 'Courier New, monospace', fontSize: 10, fontWeight: 'bold', fill: '#e8eefc', textAnchor: 'middle' }, 'D'),
        h('path', { d: 'M 15 20 Q 32 8 49 20', fill: 'none', stroke: '#7ec8ff', strokeWidth: 2.5, strokeLinecap: 'round' }),
        h('polygon', { points: '45,14 53,21 43,23', fill: '#7ec8ff' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component: header bar + canvas wrapper + game loop,
    // mirroring the Snake panel structure.
    // ------------------------------------------------------------------
    function WordScrambleGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const gameRef = useRef(createGame());
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        const g = gameRef.current;
        if (!wrap || !canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        let rafId = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;
        let vw = 0;
        let vh = 0;

        function applySize() {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const aw = Math.max(0, vw - 16);
          const ah = Math.max(0, vh - 16);
          const scale = Math.min(aw / W, ah / H);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.dataset.scale = String(scale);
        }

        const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
            vw = entry.contentRect.width;
            vh = entry.contentRect.height;
          }
          if (vw === 0 || vh === 0) {
            // Fallback logical size when the wrapper has no rect yet.
            vw = 640;
            vh = 520;
          }
          applySize();
        });
        ro.observe(wrap);

        const onPointer = (e) => {
          e.preventDefault();
          const r = canvas.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const x = ((e.clientX - r.left) / r.width) * W;
          const y = ((e.clientY - r.top) / r.height) * H;
          handleTap(g, x, y);
        };
        const onKeyDown = (e) => handleKey(g, e);

        canvas.addEventListener('pointerdown', onPointer);
        window.addEventListener('keydown', onKeyDown);

        function frame(now) {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          const scale = Number(canvas.dataset.scale) || 1;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          rafId = requestAnimationFrame(frame);
        }
        rafId = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(rafId);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointer);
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
            minHeight: 0,
            background: 'var(--dsw-alias-bg-layer-0, #14161f)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, #2a2e3c)',
              background: 'var(--dsw-alias-bg-layer-1, #1a1d28)',
            },
          },
          h(
            'span',
            {
              style: {
                fontWeight: 700,
                fontSize: 15,
                color: 'var(--dsw-alias-label-primary, #e8ecf6)',
              },
            },
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                marginLeft: 'auto',
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary, #9aa2b8)',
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
            style: {
              touchAction: 'none',
              borderRadius: 4,
              background: '#10131c',
            },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'word-scramble: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 107,
              locale: NS,
              label: () => t('panel.label'),
            },
            WordScrambleIcon,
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
            WordScrambleGame,
          ),
        );
      },
    };
  },
});