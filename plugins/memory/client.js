// Memory — a client panel plugin: the classic card-matching (concentration)
// game as a native Harness Web UI panel. Everything (game logic, canvas
// rendering, input) runs in the browser; the host side of this bundle is a
// stub. Left-nav entry (sidebar.panellist, order 29) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/memory',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef } = React;

    const NS = 'memory.panel';
    const PANEL_ID = 'memory';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Memory',
        title: 'Memory',
        controls: 'Tap cards to flip them · match all pairs to win',
        moves: 'MOVES',
        time: 'TIME',
        best: 'BEST',
        difficulty: 'Difficulty',
        newGame: 'NEW GAME',
        youWin: 'YOU WIN!',
        winMoves: 'Moves',
        winTime: 'Time',
        playAgain: 'NEW GAME TO PLAY AGAIN',
      },
      zh: {
        'panel.label': '记忆翻牌',
        title: '记忆翻牌',
        controls: '点击卡片翻转 · 找出所有配对即可获胜',
        moves: '步数',
        time: '时间',
        best: '最佳',
        difficulty: '难度',
        newGame: '新游戏',
        youWin: '你赢了！',
        winMoves: '步数',
        winTime: '用时',
        playAgain: '点击“新游戏”再来一局',
      },
      ja: {
        'panel.label': 'メモリー',
        title: 'メモリー',
        controls: 'カードをタップしてめくる・ペアをすべて見つけよう',
        moves: '手数',
        time: 'タイム',
        best: 'ベスト',
        difficulty: '難易度',
        newGame: '新しいゲーム',
        youWin: '勝利！',
        winMoves: '手数',
        winTime: '所要時間',
        playAgain: '新しいゲームでもう一度',
      },
      es: {
        'panel.label': 'Memory',
        title: 'Memory',
        controls: 'Toca las cartas para girarlas · encuentra todas las parejas',
        moves: 'JUGADAS',
        time: 'TIEMPO',
        best: 'RÉCORD',
        difficulty: 'Dificultad',
        newGame: 'NUEVO JUEGO',
        youWin: '¡HAS GANADO!',
        winMoves: 'Jugadas',
        winTime: 'Tiempo',
        playAgain: 'NUEVO JUEGO PARA JUGAR DE NUEVO',
      },
      fr: {
        'panel.label': 'Memory',
        title: 'Memory',
        controls: 'Touchez les cartes pour les retourner · trouvez toutes les paires',
        moves: 'COUPS',
        time: 'TEMPS',
        best: 'RECORD',
        difficulty: 'Difficulté',
        newGame: 'NOUVEAU JEU',
        youWin: 'VOUS AVEZ GAGNÉ !',
        winMoves: 'Coups',
        winTime: 'Temps',
        playAgain: 'NOUVEAU JEU POUR REJOUER',
      },
      de: {
        'panel.label': 'Memory',
        title: 'Memory',
        controls: 'Karten antippen, um sie umzudrehen · finde alle Paare',
        moves: 'ZÜGE',
        time: 'ZEIT',
        best: 'REKORD',
        difficulty: 'Schwierigkeit',
        newGame: 'NEUES SPIEL',
        youWin: 'DU HAST GEWONNEN!',
        winMoves: 'Züge',
        winTime: 'Zeit',
        playAgain: 'NEUES SPIEL FÜR NEUSTART',
      },
      ru: {
        'panel.label': 'Память',
        title: 'Память',
        controls: 'Нажимайте на карты, чтобы перевернуть их · найдите все пары',
        moves: 'ХОДЫ',
        time: 'ВРЕМЯ',
        best: 'РЕКОРД',
        difficulty: 'Сложность',
        newGame: 'НОВАЯ ИГРА',
        youWin: 'ПОБЕДА!',
        winMoves: 'Ходы',
        winTime: 'Время',
        playAgain: 'НОВАЯ ИГРА, ЧТОБЫ СЫГРАТЬ СНОВА',
      },
      pt: {
        'panel.label': 'Memory',
        title: 'Memory',
        controls: 'Toque nas cartas para virá-las · encontre todos os pares',
        moves: 'JOGADAS',
        time: 'TEMPO',
        best: 'RECORDE',
        difficulty: 'Dificuldade',
        newGame: 'NOVO JOGO',
        youWin: 'VOCÊ VENCEU!',
        winMoves: 'Jogadas',
        winTime: 'Tempo',
        playAgain: 'NOVO JOGO PARA JOGAR DE NOVO',
      },
    };

    // Locale translation helper bound once the locale service is injected.
    let T = (key) => key;
    const tk = (key) => T(key);

    // -----------------------------------------------------------------
    // Pure game logic (no rendering, no DOM) — kept separate below.
    // -----------------------------------------------------------------

    // 18 clearly-distinguishable symbols; the 6×6 board uses all of them,
    // the 4×4 board uses the first 8.
    const SYMBOLS = [
      '🍎', '🍌', '🍇', '🍉', '🍓', '🍒',
      '🥝', '🍍', '🥕', '🌽', '🍄', '🌸',
      '🌻', '⭐', '🌙', '⚡', '🔥', '💎',
    ];

    const SIZES = {
      small: { n: 4, pairs: 8 },
      large: { n: 6, pairs: 18 },
    };

    // Fisher–Yates shuffle (in place on a copy), pure apart from rng.
    function shuffle(arr, rng) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    }

    // Build a deck of `pairs` pairs of symbols, shuffled.
    function buildDeck(pairs, rng) {
      const half = SYMBOLS.slice(0, pairs);
      return shuffle(half.concat(half), rng);
    }

    // Create a fresh game state for a board size key ('small' | 'large').
    function createGame(sizeKey, rng) {
      const size = SIZES[sizeKey];
      const symbols = buildDeck(size.pairs, rng);
      const cards = symbols.map((sym) => ({
        sym,
        faceUp: false,
        matched: false,
        flipStart: -Infinity, // timestamp of last face change (flip anim)
      }));
      return {
        sizeKey,
        n: size.n,
        cards,
        flipped: [], // indices of face-up, unmatched cards this turn
        pending: null, // { a, b, backAt } mismatch flip-back timer
        moves: 0,
        startTime: performance.now(),
        phase: 'playing', // 'playing' | 'won'
        winMoves: 0,
        winTime: 0,
      };
    }

    // Flip a card and restart its flip animation.
    function setFaceUp(g, index, faceUp) {
      const card = g.cards[index];
      if (card.faceUp === faceUp) return;
      card.faceUp = faceUp;
      card.flipStart = performance.now();
    }

    // Handle a click on card `i`. Returns nothing; mutates state.
    function clickCard(g, i) {
      if (g.phase !== 'playing' || g.pending) return;
      const card = g.cards[i];
      if (card.matched || card.faceUp) return;
      setFaceUp(g, i, true);
      g.flipped.push(i);
      if (g.flipped.length < 2) return;
      g.moves++; // one move = one pair attempt
      const [a, b] = g.flipped;
      if (g.cards[a].sym === g.cards[b].sym) {
        g.cards[a].matched = true;
        g.cards[b].matched = true;
        g.flipped = [];
        if (g.cards.every((c) => c.matched)) {
          g.phase = 'won';
          g.winMoves = g.moves;
          g.winTime = performance.now() - g.startTime;
        }
      } else {
        g.pending = { a, b, backAt: performance.now() + FLIP_BACK_MS };
        g.flipped = [];
      }
    }

    // Advance the mismatch flip-back timer; returns true if it fired.
    function tickPending(g) {
      if (!g.pending) return false;
      if (performance.now() < g.pending.backAt) return false;
      setFaceUp(g, g.pending.a, false);
      setFaceUp(g, g.pending.b, false);
      g.pending = null;
      return true;
    }

    const FLIP_MS = 240; // half-flip animation duration
    const FLIP_BACK_MS = 800; // delay before a mismatch flips back

    function formatTime(ms) {
      const total = Math.max(0, Math.floor(ms / 1000));
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    }

    // -----------------------------------------------------------------
    // Persistence (fewest moves to win), same localStorage pattern as
    // the other bundled games.
    // -----------------------------------------------------------------

    const BEST_KEY = 'dsh.memory.bestMoves';

    function loadBest() {
      try {
        const v = parseInt(localStorage.getItem(BEST_KEY) || '0', 10);
        return Number.isFinite(v) && v > 0 ? v : 0;
      } catch {
        return 0;
      }
    }

    function saveBest(moves) {
      try {
        localStorage.setItem(BEST_KEY, String(moves));
      } catch {
        // storage unavailable — silently skip
      }
    }

    function recordBest(g) {
      const best = loadBest();
      if (g.winMoves > 0 && (best === 0 || g.winMoves < best)) saveBest(g.winMoves);
    }

    // -----------------------------------------------------------------
    // Canvas layout constants (logical pixels; letterbox fit-scaled).
    // -----------------------------------------------------------------

    const PAD = 12;
    const TOP_H = 64; // title + stat chips row
    const CHIP_W = 88;
    const CHIP_H = 44;
    const CHIP_GAP = 6;
    const DIFF_Y = PAD + TOP_H + 6; // difficulty row
    const DIFF_H = 32;
    const BOARD_Y = DIFF_Y + DIFF_H + 8;
    const VIEW_W = 520;
    const BOARD = VIEW_W - PAD * 2; // square board area
    const VIEW_H = BOARD_Y + BOARD + PAD;
    const GAP = 10;

    function cellSize(n) {
      return (BOARD - (n + 1) * GAP) / n;
    }

    // Button rects (logical px) — shared by drawing and hit-testing.
    function chipRects() {
      const rects = [];
      for (let i = 0; i < 3; i++) {
        rects.push({
          x: VIEW_W - PAD - CHIP_W - (2 - i) * (CHIP_W + CHIP_GAP),
          y: PAD + (TOP_H - CHIP_H) / 2,
          w: CHIP_W,
          h: CHIP_H,
        });
      }
      return rects;
    }

    function sizeButtonRects() {
      const x0 = PAD + 100;
      return [
        { x: x0, y: DIFF_Y + 2, w: 56, h: DIFF_H - 4 },
        { x: x0 + 64, y: DIFF_Y + 2, w: 56, h: DIFF_H - 4 },
      ];
    }

    function newGameRect() {
      const x0 = sizeButtonRects()[1].x + sizeButtonRects()[1].w + 12;
      return { x: x0, y: DIFF_Y + 2, w: 116, h: DIFF_H - 4 };
    }

    function cardRect(n, index) {
      const cell = cellSize(n);
      const row = Math.floor(index / n);
      const col = index % n;
      return {
        x: PAD + GAP + col * (cell + GAP),
        y: BOARD_Y + GAP + row * (cell + GAP),
        w: cell,
        h: cell,
      };
    }

    function inRect(x, y, r) {
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    // Rounded-rectangle path helper.
    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // -----------------------------------------------------------------
    // React components.
    // -----------------------------------------------------------------

    // Sidebar icon: two tilted cards, one face-down, one with a star.
    function MemoryIcon() {
      return h(
        'svg',
        { width: 20, height: 20, viewBox: '0 0 64 64', 'aria-hidden': 'true' },
        h('g', { transform: 'rotate(-8 19 32)' },
          h('rect', { x: 6, y: 13, width: 26, height: 38, rx: 4, fill: 'none', stroke: 'currentColor', strokeWidth: 3 }),
        ),
        h('g', { transform: 'rotate(6 43 33)' },
          h('rect', { x: 30, y: 14, width: 26, height: 38, rx: 4, fill: 'none', stroke: 'currentColor', strokeWidth: 3 }),
          h('circle', { cx: 43, cy: 33, r: 6, fill: 'currentColor' }),
        ),
      );
    }

    // Draw one card with a horizontal flip animation (scaleX 1→0→1).
    function drawCard(ctx, g, index, now) {
      const card = g.cards[index];
      const { x, y, w } = cardRect(g.n, index);
      const cell = cellSize(g.n);
      const cx = x + w / 2;
      const cy = y + cell / 2;

      // Flip progress: 0..1 over FLIP_MS since last face change.
      const p = Math.min(1, Math.max(0, (now - card.flipStart) / FLIP_MS));
      const sx = Math.abs(Math.cos(Math.PI * p)); // 1 → 0 → 1
      const showFront = p >= 0.5 ? card.faceUp : !card.faceUp;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.02, sx), 1);
      ctx.translate(-cx, -cy);

      roundRect(ctx, x, y, w, cell, Math.max(6, cell * 0.09));
      if (showFront) {
        ctx.fillStyle = card.matched ? '#2e4d3a' : '#f6f7fb';
        ctx.fill();
        ctx.strokeStyle = card.matched ? '#4caf7d' : '#c8cede';
      } else {
        const grad = ctx.createLinearGradient(x, y, x, y + cell);
        grad.addColorStop(0, '#33406e');
        grad.addColorStop(1, '#232c52');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = '#8ea2ff';
      }
      ctx.lineWidth = 2;
      ctx.stroke();

      if (showFront) {
        // Symbol face.
        ctx.fillStyle = card.matched ? '#a9e6c5' : '#222';
        ctx.font =
          Math.floor(cell * 0.52) +
          'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(card.sym, cx, cy + cell * 0.03);
      } else {
        // Card back: small inner frame + dot motif.
        ctx.strokeStyle = 'rgba(142, 162, 255, 0.65)';
        ctx.lineWidth = 1.5;
        roundRect(ctx, x + cell * 0.14, y + cell * 0.14, w - cell * 0.28, cell - cell * 0.28, Math.max(4, cell * 0.06));
        ctx.stroke();
        ctx.fillStyle = 'rgba(142, 162, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.5, cell * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw a small stat chip (label above value).
    function drawChip(ctx, rect, label, value, accent) {
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(142, 162, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8ea2ff';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + 12);
      ctx.fillStyle = accent || '#f2f5ff';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(value, rect.x + rect.w / 2, rect.y + 30);
    }

    // Draw a text button; `active` highlights selected sizes.
    function drawButton(ctx, r, text, active) {
      roundRect(ctx, r.x, r.y, r.w, r.h, 7);
      ctx.fillStyle = active ? '#3b4d8f' : 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = active ? '#8ea2ff' : 'rgba(142, 162, 255, 0.4)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#ffffff' : '#c9d3f5';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, r.x + r.w / 2, r.y + r.h / 2 + 0.5);
    }

    function GameMemory() {
      const canvasRef = useRef(null);
      const stateRef = useRef(null);

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');

        // Mutable UI/game state kept out of React render.
        const st = {
          game: createGame('small', Math.random),
          best: loadBest(),
          dpr: Math.min(2, window.devicePixelRatio || 1),
          scale: 1,
          raf: 0,
        };
        stateRef.current = st;

        // --- sizing: letterbox fit-scaling, DPR capped at 2 -------------
        function resize() {
          const parent = canvas.parentElement;
          const availW = Math.max(200, (parent ? parent.clientWidth : VIEW_W) - 8);
          const availH = Math.max(200, (parent ? parent.clientHeight : VIEW_H) - 8);
          const scale = Math.min(availW / VIEW_W, availH / VIEW_H, 1.6);
          st.scale = scale;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          st.dpr = dpr;
          canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
          canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
          canvas.width = Math.floor(VIEW_W * scale * dpr);
          canvas.height = Math.floor(VIEW_H * scale * dpr);
        }

        // --- input -------------------------------------------------------
        function toLogical(e) {
          const rect = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - rect.left) / st.scale,
            y: (e.clientY - rect.top) / st.scale,
          };
        }

        function onPointerDown(e) {
          const { x, y } = toLogical(e);
          const g = st.game;

          // Difficulty + new-game buttons.
          const sizeBtns = sizeButtonRects();
          if (inRect(x, y, sizeBtns[0])) {
            st.game = createGame('small', Math.random);
            return;
          }
          if (inRect(x, y, sizeBtns[1])) {
            st.game = createGame('large', Math.random);
            return;
          }
          if (inRect(x, y, newGameRect())) {
            st.game = createGame(g.sizeKey, Math.random);
            return;
          }
          if (g.phase === 'won') return; // only buttons remain clickable

          // Cards.
          for (let i = 0; i < g.cards.length; i++) {
            if (inRect(x, y, cardRect(g.n, i))) {
              clickCard(g, i);
              return;
            }
          }
        }

        // --- drawing -----------------------------------------------------
        function draw(now) {
          const g = st.game;
          ctx.setTransform(st.scale * st.dpr, 0, 0, st.scale * st.dpr, 0, 0);

          // Background.
          ctx.fillStyle = '#0b1020';
          ctx.fillRect(0, 0, VIEW_W, VIEW_H);

          // Title.
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#f2f5ff';
          ctx.font = '800 28px system-ui, sans-serif';
          ctx.fillText(tk('title'), PAD + 2, PAD + TOP_H / 2);

          // Stat chips: moves / time / best.
          const chips = chipRects();
          const timeText =
            g.phase === 'won'
              ? formatTime(g.winTime)
              : formatTime(now - g.startTime);
          drawChip(ctx, chips[0], tk('moves'), String(g.moves));
          drawChip(ctx, chips[1], tk('time'), timeText, '#ffd479');
          drawChip(ctx, chips[2], tk('best'), st.best > 0 ? String(st.best) : '—');

          // Difficulty row.
          ctx.fillStyle = '#8ea2ff';
          ctx.font = '700 13px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(tk('difficulty'), PAD + 2, DIFF_Y + DIFF_H / 2);
          const sizeBtns = sizeButtonRects();
          drawButton(ctx, sizeBtns[0], '4×4', g.sizeKey === 'small');
          drawButton(ctx, sizeBtns[1], '6×6', g.sizeKey === 'large');
          drawButton(ctx, newGameRect(), tk('newGame'), false);

          // Board panel.
          roundRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 12);
          ctx.fillStyle = '#111834';
          ctx.fill();
          ctx.strokeStyle = 'rgba(142, 162, 255, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Cards.
          for (let i = 0; i < g.cards.length; i++) drawCard(ctx, g, i, now);

          // Win overlay.
          if (g.phase === 'won') {
            roundRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 12);
            ctx.fillStyle = 'rgba(8, 12, 28, 0.82)';
            ctx.fill();
            const cy = BOARD_Y + BOARD / 2;
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffd479';
            ctx.font = '800 34px system-ui, sans-serif';
            ctx.fillText(tk('youWin'), VIEW_W / 2, cy - 52);
            ctx.fillStyle = '#f2f5ff';
            ctx.font = '600 18px system-ui, sans-serif';
            ctx.fillText(
              `${tk('winMoves')}: ${g.winMoves}   ·   ${tk('winTime')}: ${formatTime(g.winTime)}`,
              VIEW_W / 2,
              cy,
            );
            ctx.fillStyle = '#8ea2ff';
            ctx.font = '700 14px system-ui, sans-serif';
            ctx.fillText(tk('playAgain'), VIEW_W / 2, cy + 40);
          }
        }

        // --- RAF loop ------------------------------------------------------
        function frame(now) {
          tickPending(st.game);
          if (st.game.phase === 'won' && !st.bestRecorded) {
            recordBest(st.game);
            st.best = loadBest();
            st.bestRecorded = true;
          }
          if (st.game.phase !== 'won') st.bestRecorded = false;
          draw(now);
          st.raf = requestAnimationFrame(frame);
        }

        resize();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
        if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
        window.addEventListener('resize', resize);
        canvas.addEventListener('pointerdown', onPointerDown);
        st.raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(st.raf);
          if (ro) ro.disconnect();
          window.removeEventListener('resize', resize);
          canvas.removeEventListener('pointerdown', onPointerDown);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            gap: 8,
            padding: 8,
          },
        },
        h('canvas', {
          ref: canvasRef,
          style: {
            borderRadius: 12,
            touchAction: 'manipulation',
            cursor: 'pointer',
          },
        }),
        h(
          'div',
          {
            style: {
              fontSize: 12,
              opacity: 0.65,
              textAlign: 'center',
              color: 'inherit',
            },
          },
          tk('controls'),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'memory: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 29,
              locale: NS,
              label: () => t('panel.label'),
            },
            MemoryIcon,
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
            GameMemory,
          ),
        );
      },
    };
  },
});