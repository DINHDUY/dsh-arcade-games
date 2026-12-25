// Snake — a client panel plugin: a canvas arcade classic presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 24) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/snake',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'snake.panel';
    const PANEL_ID = 'snake';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Snake',
        title: 'Snake',
        controls: 'Move: arrows / WASD · Start: Enter',
        controlsTouch: 'Move: D-pad · Start: tap',
        pressStartTouch: 'TAP TO START',
        playAgainTouch: 'TAP TO PLAY AGAIN',
        startBtn: 'START',
        score: 'SCORE',
        highScore: 'HIGH',
        level: 'LV',
        pressStart: 'PRESS ENTER TO START',
        gameOver: 'GAME OVER',
        playAgain: 'PRESS ENTER TO PLAY AGAIN',
      },

      zh: {
        'panel.label': '贪吃蛇',
        title: '贪吃蛇',
        controls: '移动：方向键 / WASD · 开始：回车键',
        controlsTouch: '移动：方向按钮 · 开始：点击',
        pressStartTouch: '点击开始',
        playAgainTouch: '点击再来一局',
        startBtn: '开始',
        score: '分数',
        highScore: '最高分',
        level: '关卡',
        pressStart: '按回车键开始',
        gameOver: '游戏结束',
        playAgain: '按回车键再来一局',
      },

      ja: {
        'panel.label': 'スネーク',
        title: 'スネーク',
        controls: '移動：矢印キー / WASD ・ スタート：Enter',
        controlsTouch: '移動：十字ボタン · スタート：タップ',
        pressStartTouch: 'タップでスタート',
        playAgainTouch: 'タップでもう一度プレイ',
        startBtn: 'スタート',
        score: 'スコア',
        highScore: 'ハイスコア',
        level: 'レベル',
        pressStart: 'Enterキーでスタート',
        gameOver: 'ゲームオーバー',
        playAgain: 'Enterキーでもう一度プレイ',
      },

      es: {
        'panel.label': 'Snake',
        title: 'Snake',
        controls: 'Mover: flechas / WASD · Empezar: Intro',
        controlsTouch: 'Mover: cruceta · Empezar: toque',
        pressStartTouch: 'TOCA PARA EMPEZAR',
        playAgainTouch: 'TOCA PARA JUGAR DE NUEVO',
        startBtn: 'EMPEZAR',
        score: 'PUNTOS',
        highScore: 'RÉCORD',
        level: 'NIV',
        pressStart: 'PULSA INTRO PARA EMPEZAR',
        gameOver: 'FIN DE LA PARTIDA',
        playAgain: 'PULSA INTRO PARA JUGAR DE NUEVO',
      },

      fr: {
        'panel.label': 'Snake',
        title: 'Snake',
        controls: 'Déplacer : flèches / WASD · Commencer : Entrée',
        controlsTouch: 'Bouger : croix directionnelle · Démarrer : appui',
        pressStartTouch: 'APPUYEZ POUR COMMENCER',
        playAgainTouch: 'APPUYEZ POUR REJOUER',
        startBtn: 'DÉMARRER',
        score: 'SCORE',
        highScore: 'RECORD',
        level: 'NIV',
        pressStart: 'APPUYEZ SUR ENTRÉE POUR COMMENCER',
        gameOver: 'FIN DE PARTIE',
        playAgain: 'APPUYEZ SUR ENTRÉE POUR REJOUER',
      },

      de: {
        'panel.label': 'Snake',
        title: 'Snake',
        controls: 'Steuern: Pfeiltasten / WASD · Start: Enter',
        controlsTouch: 'Bewegen: D-Pad · Start: Tippen',
        pressStartTouch: 'Zum Starten tippen',
        playAgainTouch: 'Zum Neustart tippen',
        startBtn: 'START',
        score: 'PUNKTE',
        highScore: 'REKORD',
        level: 'LEVEL',
        pressStart: 'DRÜCKE ENTER ZUM STARTEN',
        gameOver: 'GAME OVER',
        playAgain: 'DRÜCKE ENTER FÜR EINE NEUE RUNDE',
      },

      ru: {
        'panel.label': 'Змейка',
        title: 'Змейка',
        controls: 'Движение: стрелки / WASD · Старт: Enter',
        controlsTouch: 'Движение: D-pad · Старт: касание',
        pressStartTouch: 'КОСНИТЕСЬ, ЧТОБЫ НАЧАТЬ',
        playAgainTouch: 'КОСНИТЕСЬ, ЧТОБЫ СЫГРАТЬ СНОВА',
        startBtn: 'СТАРТ',
        score: 'ОЧКИ',
        highScore: 'РЕКОРД',
        level: 'УР.',
        pressStart: 'НАЖМИТЕ ENTER, ЧТОБЫ НАЧАТЬ',
        gameOver: 'ИГРА ОКОНЧЕНА',
        playAgain: 'НАЖМИТЕ ENTER, ЧТОБЫ ИГРАТЬ СНОВА',
      },

      pt: {
        'panel.label': 'Snake',
        title: 'Snake',
        controls: 'Mover: setas / WASD · Iniciar: Enter',
        controlsTouch: 'Mover: D-pad · Iniciar: toque',
        pressStartTouch: 'TOQUE PARA COMEÇAR',
        playAgainTouch: 'TOQUE PARA JOGAR DE NOVO',
        startBtn: 'INICIAR',
        score: 'PONTOS',
        highScore: 'RECORDE',
        level: 'NV',
        pressStart: 'PREMA ENTER PARA COMEÇAR',
        gameOver: 'FIM DE JOGO',
        playAgain: 'PREMA ENTER PARA JOGAR DE NOVO',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect touch devices (phones / tablets). On
    // touch devices an on-screen D-pad + START control bar appears and
    // hints switch to tap wording; keyboard input (arrows / WASD /
    // Enter) always stays active. Re-checks on resize / orientation /
    // pointer changes.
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

    function useDeviceInfo() {
      const rootRef = useRef(null);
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
    // Set by the component render when touch UI is active; read by the
    // draw functions to pick tap wording for hints.
    let touchUIFlag = false;

    // ------------------------------------------------------------------
    // Board geometry. A 20x20 grid of 22px cells gives a 440x440
    // playfield; a 30px HUD strip sits above it on the same canvas.
    // ------------------------------------------------------------------
    const CELL = 22;
    const COLS = 20;
    const ROWS = 20;
    const HUD_H = 30;
    const W = COLS * CELL; // 440
    const H = HUD_H + ROWS * CELL; // 470

    // Snake moves one cell every `stepInterval` simulation ticks (60 Hz).
    // It starts at 5 cells/second and speeds up with every apple eaten.
    const BASE_INTERVAL = 12;
    const MIN_INTERVAL = 5; // 12 cells/second hard cap
    const SPEEDUP_PER_FOOD = 0.5;
    const FOOD_SCORE = 10;

    // High-score persistence. Guarded: private-mode browsers throw on
    // access, so failures degrade to a session-only high score.
    const HIGH_KEY = 'dsh.snake.highScore';
    function loadHigh() {
      try {
        const v = parseInt(window.localStorage.getItem(HIGH_KEY), 10);
        return Number.isFinite(v) && v > 0 ? v : 0;
      } catch {
        return 0;
      }
    }
    function saveHigh(value) {
      try {
        window.localStorage.setItem(HIGH_KEY, String(value));
      } catch {
        // Storage unavailable; keep the high score in memory only.
      }
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        score: 0,
        high: loadHigh(),
        eaten: 0,
        snake: [], // [{x, y}, ...] head first
        dir: { x: 1, y: 0 },
        queue: [], // buffered direction changes, max 3
        food: null,
        stepTimer: BASE_INTERVAL,
        pressed: { enter: false },
      };
      resetBoard(g);
      return g;
    }

    function resetBoard(g) {
      g.snake = [
        { x: 11, y: 10 },
        { x: 10, y: 10 },
        { x: 9, y: 10 },
      ];
      g.dir = { x: 1, y: 0 };
      g.queue = [];
      g.score = 0;
      g.eaten = 0;
      g.stepTimer = BASE_INTERVAL;
      spawnFood(g);
    }

    function startGame(g) {
      resetBoard(g);
      g.state = 'playing';
    }

    function stepInterval(g) {
      return Math.max(MIN_INTERVAL, BASE_INTERVAL - g.eaten * SPEEDUP_PER_FOOD);
    }

    function levelOf(g) {
      return 1 + Math.min(8, Math.floor(g.eaten / 5));
    }

    // Pick a random unoccupied cell for the next apple. The board is big
    // enough that running out of space is effectively unreachable, but the
    // guard keeps the game bug-free if the snake ever fills the grid.
    function spawnFood(g) {
      const occupied = new Set(g.snake.map((s) => s.x + ',' + s.y));
      const free = [];
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (!occupied.has(x + ',' + y)) free.push({ x, y });
        }
      }
      if (!free.length) {
        g.food = null;
        return false;
      }
      g.food = free[Math.floor(Math.random() * free.length)];
      return true;
    }

    // Buffer a steering input. Relative to the last queued direction (or
    // the current one) we reject 180-degree reversals and duplicates so
    // fast double-taps inside one tick can never fold the snake into
    // itself. The queue caps at 3 to keep turns responsive.
    function queueDirection(g, d) {
      const last = g.queue.length ? g.queue[g.queue.length - 1] : g.dir;
      if (d.x === last.x && d.y === last.y) return;
      if (d.x === -last.x && d.y === -last.y) return;
      if (g.queue.length < 3) g.queue.push({ x: d.x, y: d.y });
    }

    function endGame(g) {
      g.state = 'gameover';
      if (g.score > g.high) {
        g.high = g.score;
        saveHigh(g.score);
      }
    }

    function stepSnake(g) {
      if (g.queue.length) g.dir = g.queue.shift();
      const head = g.snake[0];
      const nx = head.x + g.dir.x;
      const ny = head.y + g.dir.y;
      // Walls end the run.
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
        endGame(g);
        return;
      }
      const eats = g.food !== null && nx === g.food.x && ny === g.food.y;
      // When eating, the tail stays put, so the whole body is solid;
      // otherwise the tail cell is vacated this very step and is safe.
      const limit = eats ? g.snake.length : g.snake.length - 1;
      for (let i = 0; i < limit; i++) {
        if (g.snake[i].x === nx && g.snake[i].y === ny) {
          endGame(g);
          return;
        }
      }
      g.snake.unshift({ x: nx, y: ny });
      if (eats) {
        g.score += FOOD_SCORE;
        g.eaten++;
        if (!spawnFood(g)) endGame(g); // board full: the impossible win
      } else {
        g.snake.pop();
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        g.stepTimer--;
        if (g.stepTimer <= 0) {
          stepSnake(g);
          if (g.state === 'playing') g.stepTimer = stepInterval(g);
        }
      } else if (g.pressed.enter) {
        startGame(g);
      }
      g.pressed.enter = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawGrid(ctx) {
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < COLS; i++) {
        const x = i * CELL + 0.5;
        ctx.moveTo(x, HUD_H);
        ctx.lineTo(x, H);
      }
      for (let j = 1; j < ROWS; j++) {
        const y = HUD_H + j * CELL + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
    }

    function drawFood(ctx, g) {
      if (!g.food) return;
      const fx = g.food.x * CELL + CELL / 2;
      const fy = HUD_H + g.food.y * CELL + CELL / 2;
      const pulse = 1 + 0.07 * Math.sin(g.frame * 0.12);
      const r = (CELL / 2 - 3) * pulse;
      // Apple body.
      ctx.fillStyle = '#ff4d5a';
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
      // Stem.
      ctx.fillStyle = '#3ddc68';
      ctx.fillRect(fx - 1, fy - r - 3, 2, 4);
      // Highlight.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(fx - r * 0.35, fy - r * 0.35, Math.max(1.2, r * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }

    function drawSnake(ctx, g) {
      // Body, tail first, alternating shades for a pixel-scale look.
      for (let i = g.snake.length - 1; i >= 1; i--) {
        const s = g.snake[i];
        const x = s.x * CELL;
        const y = HUD_H + s.y * CELL;
        ctx.fillStyle = i % 2 === 0 ? '#25b04c' : '#1d9440';
        ctx.fillRect(x, y, CELL, CELL);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.fillRect(x + 3, y + 3, CELL - 6, CELL - 6);
      }
      // Head, brighter, with eyes oriented along the travel direction.
      const head = g.snake[0];
      const hx = head.x * CELL;
      const hy = HUD_H + head.y * CELL;
      ctx.fillStyle = '#8bff5e';
      ctx.fillRect(hx, hy, CELL, CELL);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(hx + 2, hy + 2, CELL - 4, 3);
      const d = g.dir;
      const px = -d.y; // perpendicular axis for the two eyes
      const py = d.x;
      const cx = hx + CELL / 2 + d.x * 4;
      const cy = hy + CELL / 2 + d.y * 4;
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(Math.round(cx + px * 5 - 2), Math.round(cy + py * 5 - 2), 4, 4);
      ctx.fillRect(Math.round(cx - px * 5 - 2), Math.round(cy - py * 5 - 2), 4, 4);
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(90, 220, 130, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(
        tk('score') + ' ' + String(g.score).padStart(6, '0'),
        10,
        cy,
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(
        tk('highScore') + ' ' + String(g.high).padStart(6, '0'),
        W / 2,
        cy,
      );
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + levelOf(g), W - 10, cy);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title').toUpperCase(), W / 2, HUD_H + 140);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        HUD_H + 185,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 245,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 24px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 130);
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk('score') + ' ' + String(g.score).padStart(6, '0'),
        W / 2,
        HUD_H + 175,
      );
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(
        tk('highScore') + ' ' + String(g.high).padStart(6, '0'),
        W / 2,
        HUD_H + 200,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('playAgainTouch') : tk('playAgain'),
          W / 2,
          HUD_H + 250,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      // Playfield backdrop.
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      drawGrid(ctx);
      drawFood(ctx, g);
      drawSnake(ctx, g);
      // Playfield border doubles as the "walls" the snake must avoid.
      ctx.strokeStyle = 'rgba(90, 220, 130, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a pixel snake and an apple.
    // ------------------------------------------------------------------
    function SnakeIcon(props) {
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
          stroke: 'rgba(90, 220, 130, 0.45)',
          strokeWidth: 2,
        }),
        // Snake body: a zigzag S made of pixel blocks.
        h('rect', { x: 12, y: 12, width: 28, height: 8, fill: '#28c050' }),
        h('rect', { x: 32, y: 20, width: 8, height: 12, fill: '#28c050' }),
        h('rect', { x: 12, y: 32, width: 28, height: 8, fill: '#28c050' }),
        h('rect', { x: 12, y: 40, width: 8, height: 8, fill: '#28c050' }),
        h('rect', { x: 12, y: 48, width: 28, height: 8, fill: '#28c050' }),
        // Head.
        h('rect', { x: 40, y: 46, width: 14, height: 12, fill: '#8bff5e' }),
        h('rect', { x: 48, y: 49, width: 3, height: 3, fill: '#0b1020' }),
        // Apple.
        h('circle', { cx: 48, cy: 16, r: 5, fill: '#ff5555' }),
        h('circle', {
          cx: 46.5,
          cy: 14.5,
          r: 1.5,
          fill: 'rgba(255, 255, 255, 0.8)',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function SnakeGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection + bridge so the touch-only control
      // bar can reach the game object.
      const dev = useDeviceInfo();
      const gameRef = useRef(null);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();
        gameRef.current = g;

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

        // Keyboard input: arrows / WASD steer, Enter (or Space) starts
        // and restarts. All game keys are preventDefault'ed so the page
        // never scrolls while playing.
        const DIR_CODES = {
          ArrowUp: { x: 0, y: -1 },
          KeyW: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 },
          KeyS: { x: 0, y: 1 },
          ArrowLeft: { x: -1, y: 0 },
          KeyA: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 },
          KeyD: { x: 1, y: 0 },
        };
        const GAME_KEYS = new Set([
          ...Object.keys(DIR_CODES),
          'Enter',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          const dir = DIR_CODES[e.code];
          if (dir) queueDirection(g, dir);
          else g.pressed.enter = true;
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
          vw = 480;
          vh = 520;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      // --- touch-only on-screen controls ---------------------------------
      // D-pad taps queue one direction each (same queue the keyboard
      // uses, up to 3 buffered turns); START / canvas tap act like the
      // Enter key. Each button handles its own pointer event, so
      // steering with one finger and tapping START with another works.
      const dirBtn = (label, dx, dy) =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': label,
            onPointerDown: (e) => {
              e.preventDefault();
              const g = gameRef.current;
              if (g) queueDirection(g, { x: dx, y: dy });
            },
            style: ctlBtnStyle,
          },
          label,
        );
      const ctlBtnStyle = {
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'transparent',
        color: 'inherit',
        borderRadius: 8,
        minWidth: 44,
        minHeight: 44,
        fontSize: 15,
        cursor: 'pointer',
        touchAction: 'manipulation',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        padding: '0 10px',
      };

      return h(
        'div',
        {
          ref: dev.rootRef,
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
            t(dev.touchUI ? 'controlsTouch' : 'controls'),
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
            // Touch-only: tapping the canvas acts like Enter.
            onPointerDown: dev.touchUI
              ? (e) => {
                  e.preventDefault();
                  const g = gameRef.current;
                  if (g) g.pressed.enter = true;
                }
              : undefined,
            style: {
              display: 'block',
              background: '#000',
              borderRadius: 4,
              imageRendering: 'pixelated',
              // Keep page gestures from stealing taps on the game surface.
              touchAction: 'none',
            },
          }),
        ),
        // Touch-only control bar: D-pad + START. Hidden on desktop
        // (arrows / WASD / Enter remain the only inputs there).
        dev.touchUI
          ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 16px',
                  paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))',
                  borderTop: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  flexShrink: 0,
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                },
              },
              h(
                'div',
                { style: { display: 'flex', gap: 8 } },
                dirBtn('◀', -1, 0),
                dirBtn('▲', 0, -1),
                dirBtn('▼', 0, 1),
                dirBtn('▶', 1, 0),
              ),
              h(
                'div',
                { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('startBtn'),
                    onPointerDown: (e) => {
                      e.preventDefault();
                      const g = gameRef.current;
                      if (g) g.pressed.enter = true;
                    },
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  t('startBtn'),
                ),
              ),
            )
          : null,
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
          'snake: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 24,
              locale: NS,
              label: () => t('panel.label'),
            },
            SnakeIcon,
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
            SnakeGame,
          ),
        );
      },
    };
  },
});