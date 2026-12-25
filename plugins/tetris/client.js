// Tetris — a client panel plugin: the stack-and-clear block puzzler as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 25) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/tetris',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'tetris.panel';
    const PANEL_ID = 'tetris';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Tetris',
        title: 'Tetris',
        controls: 'Move: ← → · Rotate: ↑ / X / Z · Soft drop: ↓ · Hard drop: Space',
        controlsTouch: 'Move: ◀ ▶ · Rotate: ↻ · Soft drop: ▼ · Hard drop: DROP',
        pressStartTouch: 'TAP TO START',
        playAgainTouch: 'TAP TO PLAY AGAIN',
        startBtn: 'START',
        dropBtn: 'DROP',
        score: 'SCORE',
        highScore: 'HIGH',
        level: 'LV',
        lines: 'LINES',
        next: 'NEXT',
        pressStart: 'PRESS ENTER TO START',
        gameOver: 'GAME OVER',
        playAgain: 'PRESS ENTER TO PLAY AGAIN',
      },

      zh: {
        'panel.label': '俄罗斯方块',
        title: '俄罗斯方块',
        controls: '移动：← → · 旋转：↑ / X / Z · 软降：↓ · 硬降：空格',
        controlsTouch: '移动：◀ ▶ · 旋转：↻ · 软降：▼ · 硬降：速降',
        pressStartTouch: '点击开始',
        playAgainTouch: '点击再来一局',
        startBtn: '开始',
        dropBtn: '速降',
        score: '分数',
        highScore: '最高分',
        level: '关卡',
        lines: '行数',
        next: '下一个',
        pressStart: '按回车键开始',
        gameOver: '游戏结束',
        playAgain: '按回车键再来一局',
      },

      ja: {
        'panel.label': 'テトリス',
        title: 'テトリス',
        controls: '移動：← → · 回転：↑ / X / Z · ソフトドロップ：↓ · ハードドロップ：スペース',
        controlsTouch: '移動：◀ ▶ · 回転：↻ · ソフトドロップ：▼ · ハードドロップ：ボタン',
        pressStartTouch: 'タップでスタート',
        playAgainTouch: 'タップでもう一度プレイ',
        startBtn: 'スタート',
        dropBtn: '落とす',
        score: 'スコア',
        highScore: 'ハイスコア',
        level: 'レベル',
        lines: '列数',
        next: 'つぎ',
        pressStart: 'Enterキーでスタート',
        gameOver: 'ゲームオーバー',
        playAgain: 'Enterキーでもう一度プレイ',
      },

      es: {
        'panel.label': 'Tetris',
        title: 'Tetris',
        controls: 'Mover: ← → · Girar: ↑ / X / Z · Bajar: ↓ · Soltar: Espacio',
        controlsTouch: 'Mover: ◀ ▶ · Girar: ↻ · Bajada suave: ▼ · Soltar: SOLTAR',
        pressStartTouch: 'TOCA PARA EMPEZAR',
        playAgainTouch: 'TOCA PARA JUGAR DE NUEVO',
        startBtn: 'EMPEZAR',
        dropBtn: 'SOLTAR',
        score: 'PUNTOS',
        highScore: 'RÉCORD',
        level: 'NIV',
        lines: 'LÍNEAS',
        next: 'SIGUIENTE',
        pressStart: 'PULSA INTRO PARA EMPEZAR',
        gameOver: 'FIN DE LA PARTIDA',
        playAgain: 'PULSA INTRO PARA JUGAR DE NUEVO',
      },

      fr: {
        'panel.label': 'Tetris',
        title: 'Tetris',
        controls: 'Déplacer : ← → · Rotation : ↑ / X / Z · Descente : ↓ · Chute : Espace',
        controlsTouch: 'Bouger : ◀ ▶ · Pivoter : ↻ · Descente douce : ▼ · Chute : CHUTE',
        pressStartTouch: 'APPUYEZ POUR COMMENCER',
        playAgainTouch: 'APPUYEZ POUR REJOUER',
        startBtn: 'DÉMARRER',
        dropBtn: 'CHUTE',
        score: 'SCORE',
        highScore: 'RECORD',
        level: 'NIV',
        lines: 'LIGNES',
        next: 'SUIVANT',
        pressStart: 'APPUYEZ SUR ENTRÉE POUR COMMENCER',
        gameOver: 'FIN DE PARTIE',
        playAgain: 'APPUYEZ SUR ENTRÉE POUR REJOUER',
      },

      de: {
        'panel.label': 'Tetris',
        title: 'Tetris',
        controls: 'Bewegen: ← → · Drehen: ↑ / X / Z · Soft-Drop: ↓ · Hard-Drop: Leertaste',
        controlsTouch: 'Bewegen: ◀ ▶ · Drehen: ↻ · Soft-Drop: ▼ · Hard-Drop: TASTE',
        pressStartTouch: 'Zum Starten tippen',
        playAgainTouch: 'Zum Neustart tippen',
        startBtn: 'START',
        dropBtn: 'FALLEN',
        score: 'PUNKTE',
        highScore: 'REKORD',
        level: 'LEVEL',
        lines: 'REIHEN',
        next: 'NÄCHSTES',
        pressStart: 'DRÜCKE ENTER ZUM STARTEN',
        gameOver: 'GAME OVER',
        playAgain: 'DRÜCKE ENTER FÜR EINE NEUE RUNDE',
      },

      ru: {
        'panel.label': 'Тетрис',
        title: 'Тетрис',
        controls: 'Движение: ← → · Поворот: ↑ / X / Z · Ускорение: ↓ · Сброс: пробел',
        controlsTouch: 'Движение: ◀ ▶ · Поворот: ↻ · Мягкое падение: ▼ · Жёсткое падение: КНОПКА',
        pressStartTouch: 'КОСНИТЕСЬ, ЧТОБЫ НАЧАТЬ',
        playAgainTouch: 'КОСНИТЕСЬ, ЧТОБЫ СЫГРАТЬ СНОВА',
        startBtn: 'СТАРТ',
        dropBtn: 'БРОСИТЬ',
        score: 'ОЧКИ',
        highScore: 'РЕКОРД',
        level: 'УР.',
        lines: 'ЛИНИИ',
        next: 'СЛЕД.',
        pressStart: 'НАЖМИТЕ ENTER, ЧТОБЫ НАЧАТЬ',
        gameOver: 'ИГРА ОКОНЧЕНА',
        playAgain: 'НАЖМИТЕ ENTER, ЧТОБЫ ИГРАТЬ СНОВА',
      },

      pt: {
        'panel.label': 'Tetris',
        title: 'Tetris',
        controls: 'Mover: ← → · Rodar: ↑ / X / Z · Descer: ↓ · Soltar: Espaço',
        controlsTouch: 'Mover: ◀ ▶ · Girar: ↻ · Queda suave: ▼ · Soltar: SOLTAR',
        pressStartTouch: 'TOQUE PARA COMEÇAR',
        playAgainTouch: 'TOQUE PARA JOGAR DE NOVO',
        startBtn: 'INICIAR',
        dropBtn: 'SOLTAR',
        score: 'PONTOS',
        highScore: 'RECORDE',
        level: 'NV',
        lines: 'LINHAS',
        next: 'PRÓXIMA',
        pressStart: 'PREMA ENTER PARA COMEÇAR',
        gameOver: 'FIM DE JOGO',
        playAgain: 'PREMA ENTER PARA JOGAR DE NOVO',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect touch devices (phones / tablets). On
    // touch devices an on-screen control bar (◀ ▼ ▶ move / soft drop,
    // ↻ rotate, DROP hard drop, START) appears and hints switch to tap
    // wording; keyboard input always stays active. Re-checks on resize /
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
    // Board geometry. A 10x20 field of 26px cells gives a 260x520
    // playfield; a 104px side panel on the right holds the next-piece
    // preview and the score / high / level / lines readouts. The whole
    // canvas is 396x540 logical pixels, letterboxed by the host panel.
    // ------------------------------------------------------------------
    const CELL = 26;
    const COLS = 10;
    const ROWS = 20;
    const FIELD_W = COLS * CELL; // 260
    const FIELD_H = ROWS * CELL; // 520
    const PAD = 10;
    const GAP = 12;
    const SIDE_W = 104;
    const FIELD_X = PAD;
    const FIELD_Y = PAD;
    const SIDE_X = PAD + FIELD_W + GAP; // 282
    const W = SIDE_X + SIDE_W + PAD; // 396
    const H = FIELD_Y + FIELD_H + PAD; // 540

    // Gravity starts at one cell per 48 ticks (0.8 s) and speeds up four
    // ticks per level, down to a hard floor of six ticks per cell. Soft
    // drop runs eight times faster; hard drop lands the piece instantly.
    const BASE_DROP = 48;
    const DROP_STEP_PER_LEVEL = 4;
    const MIN_DROP = 6;
    const SOFT_FACTOR = 8;
    const SOFT_DROP_POINTS = 1;
    const HARD_DROP_POINTS = 2;

    // Line-clear scores for 1..4 rows, multiplied by (level + 1).
    const LINE_SCORES = [0, 100, 300, 500, 800];

    // High-score persistence. Guarded: private-mode browsers throw on
    // access, so failures degrade to a session-only high score.
    const HIGH_KEY = 'dsh.tetris.highScore';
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
    // Tetromino definitions. Each piece is a square matrix in its spawn
    // orientation; the three remaining rotations are derived by repeated
    // clockwise rotation. Colors follow the classic palette.
    // ------------------------------------------------------------------
    const SHAPES = {
      I: { color: '#2fd6e8', matrix: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
      O: { color: '#ffd23e', matrix: [[1, 1], [1, 1]] },
      T: { color: '#b45cff', matrix: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
      S: { color: '#3ddc68', matrix: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
      Z: { color: '#ff4d5a', matrix: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
      J: { color: '#4d7dff', matrix: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
      L: { color: '#ff9f2e', matrix: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
    };

    function rotateMatrixCW(m) {
      const n = m.length;
      const out = [];
      for (let y = 0; y < n; y++) out.push(new Array(n).fill(0));
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) out[x][n - 1 - y] = m[y][x];
      return out;
    }

    // ROTATIONS[type][r] — four rotation states per piece.
    const ROTATIONS = {};
    for (const type of Object.keys(SHAPES)) {
      const states = [SHAPES[type].matrix];
      for (let r = 1; r < 4; r++) states.push(rotateMatrixCW(states[r - 1]));
      ROTATIONS[type] = states;
    }

    // Wall-kick offsets tried in order when a rotation collides: plain
    // shift, one cell left/right, one cell up, then the wider two-cell
    // sideways kicks that cover the I piece against walls.
    const KICKS = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, -1],
      [2, 0],
      [-2, 0],
    ];

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        score: 0,
        high: loadHigh(),
        level: 1,
        lines: 0,
        board: [], // ROWS x COLS grid of color strings or null
        bag: [], // remaining pieces of the current 7-bag
        nextType: null,
        current: null, // { type, rot, x, y }
        dropTimer: 0,
        downHeld: false,
        pressed: { enter: false },
      };
      resetGame(g);
      return g;
    }

    function resetGame(g) {
      g.board = [];
      for (let y = 0; y < ROWS; y++) g.board.push(new Array(COLS).fill(null));
      g.bag = [];
      g.score = 0;
      g.level = 1;
      g.lines = 0;
      g.downHeld = false;
      g.nextType = drawType(g);
      spawnNext(g);
    }

    function startGame(g) {
      resetGame(g);
      g.state = 'playing';
    }

    // 7-bag randomizer: a shuffled permutation of all seven pieces is
    // dealt before a new bag is drawn, so piece droughts stay bounded.
    function refillBag(g) {
      const types = Object.keys(SHAPES);
      for (let i = types.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = types[i];
        types[i] = types[j];
        types[j] = tmp;
      }
      for (const type of types) g.bag.push(type);
    }

    function drawType(g) {
      if (!g.bag.length) refillBag(g);
      return g.bag.shift();
    }

    function spawnNext(g) {
      const type = g.nextType;
      g.nextType = drawType(g);
      const size = SHAPES[type].matrix.length;
      // The I piece spawns one row higher so its bar sits on the top row.
      g.current = {
        type,
        rot: 0,
        x: Math.floor((COLS - size) / 2),
        y: type === 'I' ? -1 : 0,
      };
      g.dropTimer = dropInterval(g);
      if (collides(g.board, g.current)) endGame(g);
    }

    function dropInterval(g) {
      return Math.max(
        MIN_DROP,
        BASE_DROP - (g.level - 1) * DROP_STEP_PER_LEVEL,
      );
    }

    // Cells above the top of the field (y < 0) are allowed; anything
    // outside the columns or below the floor is a collision.
    function collides(board, piece, dx = 0, dy = 0, rot = piece.rot) {
      const m = ROTATIONS[piece.type][rot];
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m.length; x++) {
          if (!m[y][x]) continue;
          const bx = piece.x + x + dx;
          const by = piece.y + y + dy;
          if (bx < 0 || bx >= COLS || by >= ROWS) return true;
          if (by >= 0 && board[by][bx]) return true;
        }
      }
      return false;
    }

    function movePiece(g, dx) {
      if (!collides(g.board, g.current, dx, 0)) g.current.x += dx;
    }

    function rotatePiece(g, dir) {
      const rot = (g.current.rot + dir + 4) % 4;
      for (const [dx, dy] of KICKS) {
        if (!collides(g.board, g.current, dx, dy, rot)) {
          g.current.rot = rot;
          g.current.x += dx;
          g.current.y += dy;
          return;
        }
      }
      // No kick position fits: the rotation is cancelled.
    }

    function hardDrop(g) {
      let dist = 0;
      while (!collides(g.board, g.current, 0, dist + 1)) dist++;
      g.current.y += dist;
      g.score += dist * HARD_DROP_POINTS;
      lockPiece(g);
    }

    // Where the current piece would land — used for the ghost piece.
    function ghostY(g) {
      let gy = g.current.y;
      while (!collides(g.board, g.current, 0, gy - g.current.y + 1)) gy++;
      return gy;
    }

    function lockPiece(g) {
      const m = ROTATIONS[g.current.type][g.current.rot];
      const color = SHAPES[g.current.type].color;
      let toppedOut = false;
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m.length; x++) {
          if (!m[y][x]) continue;
          const bx = g.current.x + x;
          const by = g.current.y + y;
          if (by < 0) {
            toppedOut = true;
            continue;
          }
          g.board[by][bx] = color;
        }
      }
      if (toppedOut) {
        endGame(g);
        return;
      }
      const cleared = clearLines(g.board);
      if (cleared > 0) {
        g.score += LINE_SCORES[cleared] * (g.level + 1);
        g.lines += cleared;
        g.level = 1 + Math.floor(g.lines / 10);
      }
      spawnNext(g);
    }

    // Removes full rows and shifts everything above them down. Returns
    // the number of cleared rows.
    function clearLines(board) {
      let cleared = 0;
      for (let y = ROWS - 1; y >= 0; y--) {
        let full = true;
        for (let x = 0; x < COLS; x++) {
          if (!board[y][x]) {
            full = false;
            break;
          }
        }
        if (full) {
          board.splice(y, 1);
          board.unshift(new Array(COLS).fill(null));
          cleared++;
          y++; // Re-check the row that shifted into this index.
        }
      }
      return cleared;
    }

    function gravityStep(g) {
      if (!collides(g.board, g.current, 0, 1)) {
        g.current.y++;
        if (g.downHeld) g.score += SOFT_DROP_POINTS;
      } else {
        lockPiece(g);
      }
    }

    function endGame(g) {
      g.state = 'gameover';
      if (g.score > g.high) {
        g.high = g.score;
        saveHigh(g.high);
      }
    }

    // One 60 Hz simulation tick.
    function update(g) {
      g.frame++;
      if (g.state !== 'playing') {
        if (g.pressed.enter) {
          g.pressed.enter = false;
          startGame(g);
        }
        return;
      }
      g.dropTimer--;
      if (g.dropTimer <= 0) {
        gravityStep(g);
        if (g.state === 'playing') {
          const base = dropInterval(g);
          g.dropTimer = g.downHeld
            ? Math.max(2, Math.floor(base / SOFT_FACTOR))
            : base;
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function blinkOn(g) {
      return Math.floor(g.frame / 30) % 2 === 0;
    }

    // A filled cell: base color with a light top/left bevel and a dark
    // bottom/right edge, leaving a 1px seam that reads as a grid.
    function drawBlock(ctx, px, py, color, s) {
      ctx.fillStyle = color;
      ctx.fillRect(px + 1, py + 1, s - 1, s - 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.fillRect(px + 1, py + 1, s - 1, 2);
      ctx.fillRect(px + 1, py + 1, 2, s - 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(px + 1, py + s - 3, s - 1, 2);
      ctx.fillRect(px + s - 3, py + 1, 2, s - 1);
    }

    function drawGrid(ctx) {
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < COLS; x++) {
        ctx.moveTo(FIELD_X + x * CELL + 0.5, FIELD_Y);
        ctx.lineTo(FIELD_X + x * CELL + 0.5, FIELD_Y + FIELD_H);
      }
      for (let y = 1; y < ROWS; y++) {
        ctx.moveTo(FIELD_X, FIELD_Y + y * CELL + 0.5);
        ctx.lineTo(FIELD_X + FIELD_W, FIELD_Y + y * CELL + 0.5);
      }
      ctx.stroke();
    }

    function drawBoardCells(ctx, g) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const c = g.board[y][x];
          if (c) drawBlock(ctx, FIELD_X + x * CELL, FIELD_Y + y * CELL, c, CELL);
        }
      }
    }

    function drawCurrent(ctx, g) {
      const p = g.current;
      if (!p) return;
      const m = ROTATIONS[p.type][p.rot];
      const color = SHAPES[p.type].color;
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m.length; x++) {
          if (!m[y][x]) continue;
          const by = p.y + y;
          if (by < 0) continue;
          drawBlock(
            ctx,
            FIELD_X + (p.x + x) * CELL,
            FIELD_Y + by * CELL,
            color,
            CELL,
          );
        }
      }
    }

    // Translucent preview of where the piece will land.
    function drawGhost(ctx, g) {
      const p = g.current;
      if (!p) return;
      const gy = ghostY(g);
      if (gy === p.y) return;
      const m = ROTATIONS[p.type][p.rot];
      const color = SHAPES[p.type].color;
      ctx.save();
      ctx.globalAlpha = 0.22;
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m.length; x++) {
          if (!m[y][x]) continue;
          drawBlock(
            ctx,
            FIELD_X + (p.x + x) * CELL,
            FIELD_Y + (gy + y) * CELL,
            color,
            CELL,
          );
        }
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m.length; x++) {
          if (!m[y][x]) continue;
          ctx.strokeRect(
            FIELD_X + (p.x + x) * CELL + 1.5,
            FIELD_Y + (gy + y) * CELL + 1.5,
            CELL - 3,
            CELL - 3,
          );
        }
      }
      ctx.restore();
    }

    function drawPreview(ctx, type) {
      const m = SHAPES[type].matrix;
      let minX = 9;
      let maxX = -1;
      let minY = 9;
      let maxY = -1;
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m.length; x++) {
          if (!m[y][x]) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      if (maxX < 0) return;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const boxY = FIELD_Y + 20;
      const s = Math.max(
        6,
        Math.min(
          14,
          Math.floor((SIDE_W - 16) / bw),
          Math.floor((66 - 14) / bh),
        ),
      );
      const ox = SIDE_X + Math.round((SIDE_W - bw * s) / 2);
      const oy = boxY + Math.round((66 - bh * s) / 2);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (!m[y][x]) continue;
          drawBlock(
            ctx,
            ox + (x - minX) * s,
            oy + (y - minY) * s,
            SHAPES[type].color,
            s,
          );
        }
      }
    }

    function drawSidePanel(ctx, g) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#8fa3c8';
      ctx.font = '10px "Courier New", Courier, monospace';
      ctx.fillText(tk('next'), SIDE_X + 2, FIELD_Y + 4);
      ctx.fillStyle = 'rgba(18, 28, 52, 0.6)';
      ctx.fillRect(SIDE_X, FIELD_Y + 20, SIDE_W, 66);
      ctx.strokeStyle = 'rgba(120, 150, 200, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(SIDE_X + 0.5, FIELD_Y + 20.5, SIDE_W - 1, 65);
      if (g.nextType) drawPreview(ctx, g.nextType);
      const stats = [
        [tk('score'), String(g.score).padStart(6, '0'), '#e8eefc'],
        [tk('highScore'), String(g.high).padStart(6, '0'), '#ffd23e'],
        [tk('level'), String(g.level), '#7ec8ff'],
        [tk('lines'), String(g.lines), '#8bff5e'],
      ];
      let sy = FIELD_Y + 108;
      for (const [label, value, color] of stats) {
        ctx.fillStyle = '#8fa3c8';
        ctx.font = '10px "Courier New", Courier, monospace';
        ctx.fillText(label, SIDE_X + 2, sy);
        ctx.fillStyle = color;
        ctx.font = 'bold 15px "Courier New", Courier, monospace';
        ctx.fillText(value, SIDE_X + 2, sy + 14);
        sy += 52;
      }
    }

    // Wraps `text` into lines no wider than `maxWidth` at the current
    // font, so the controls hint fits the field in every locale.
    function wrapLines(ctx, text, maxWidth) {
      const words = text.split(' ');
      const lines = [];
      let line = '';
      for (const word of words) {
        const test = line ? line + ' ' + word : word;
        if (line && ctx.measureText(test).width > maxWidth) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      return lines;
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(FIELD_X, FIELD_Y, FIELD_W, FIELD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cx = FIELD_X + FIELD_W / 2;
      ctx.fillStyle = '#4dd8ff';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title').toUpperCase(), cx, FIELD_Y + 160);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px "Courier New", Courier, monospace';
      const lines = wrapLines(
        ctx,
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        FIELD_W - 30,
      );
      lines.forEach((line, i) => {
        ctx.fillText(line, cx, FIELD_Y + 224 + i * 18);
      });
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          cx,
          FIELD_Y + 330,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(FIELD_X, FIELD_Y, FIELD_W, FIELD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cx = FIELD_X + FIELD_W / 2;
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 24px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), cx, FIELD_Y + 150);
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk('score') + ' ' + String(g.score).padStart(6, '0'),
        cx,
        FIELD_Y + 200,
      );
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(
        tk('highScore') + ' ' + String(g.high).padStart(6, '0'),
        cx,
        FIELD_Y + 226,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#4dd8ff';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('playAgainTouch') : tk('playAgain'),
          cx,
          FIELD_Y + 290,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      // Playfield backdrop.
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(FIELD_X, FIELD_Y, FIELD_W, FIELD_H);
      drawGrid(ctx);
      drawBoardCells(ctx, g);
      if (g.state === 'playing' && g.current) {
        drawGhost(ctx, g);
        drawCurrent(ctx, g);
      }
      ctx.strokeStyle = 'rgba(80, 190, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(FIELD_X + 1, FIELD_Y + 1, FIELD_W - 2, FIELD_H - 2);
      drawSidePanel(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a purple T piece and a cyan
    // I bar — the classic tetromino silhouette.
    // ------------------------------------------------------------------
    function TetrisIcon(props) {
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
          stroke: 'rgba(90, 190, 255, 0.45)',
          strokeWidth: 2,
        }),
        // T tetromino.
        h('rect', { x: 14, y: 16, width: 36, height: 12, fill: '#b45cff' }),
        h('rect', { x: 26, y: 28, width: 12, height: 12, fill: '#b45cff' }),
        // I bar accent.
        h('rect', { x: 14, y: 44, width: 36, height: 8, fill: '#2fd6e8' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function TetrisGame(props) {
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

        // Keyboard input: arrows move and soft-drop, Up/X rotate
        // clockwise, Z rotates counter-clockwise, Space hard-drops, and
        // Enter starts and restarts. All game keys are preventDefault'ed
        // so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'KeyX',
          'KeyZ',
          'Space',
          'Enter',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state !== 'playing') {
            if (e.code === 'Enter') g.pressed.enter = true;
            return;
          }
          switch (e.code) {
            case 'ArrowLeft':
              movePiece(g, -1);
              break;
            case 'ArrowRight':
              movePiece(g, 1);
              break;
            case 'ArrowUp':
            case 'KeyX':
              rotatePiece(g, 1);
              break;
            case 'KeyZ':
              rotatePiece(g, -1);
              break;
            case 'ArrowDown':
              g.downHeld = true;
              break;
            case 'Space':
              hardDrop(g);
              break;
            default:
              break; // Enter during play is a no-op.
          }
        };
        const onKeyUp = (e) => {
          if (e.code === 'ArrowDown') g.downHeld = false;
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
          vh = 560;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
        };
      }, []);

      // --- touch-only on-screen controls ---------------------------------
      // Each button mirrors exactly what the matching key does: ◀ ▶ move,
      // ▼ soft drop (hold), ↻ rotate, DROP hard drop. Play-phase gating
      // matches the keyboard handler; START / canvas tap act like Enter.
      // Every button tracks its own pointer events, so holding ▼ while
      // tapping ◀ with another finger works.
      const capturePtr = (e) => {
        const el = e.currentTarget;
        if (el.setPointerCapture) {
          try {
            el.setPointerCapture(e.pointerId);
          } catch (err) {
            // capture unsupported; pointerup/cancel still release
          }
        }
      };
      const playing = (g) => g && g.state === 'playing';
      const tapAction = (fn) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (playing(g)) fn(g);
        },
      });
      const softDropProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          capturePtr(e);
          const g = gameRef.current;
          if (playing(g)) g.downHeld = true;
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.downHeld = false;
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.downHeld = false;
        },
      };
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
      const ctlBtn = (label, aria, props) =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': aria || label,
            ...props,
            style: ctlBtnStyle,
          },
          label,
        );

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
        // Touch-only control bar: ◀ ▼ ▶ + ↻ / DROP / START. Hidden on
        // desktop (arrows / Z X / Space / Enter remain the only inputs).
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
                  flexWrap: 'wrap',
                },
              },
              h(
                'div',
                { style: { display: 'flex', gap: 8 } },
                ctlBtn('◀', '◀', tapAction((g) => movePiece(g, -1))),
                ctlBtn('▼', '▼', softDropProps),
                ctlBtn('▶', '▶', tapAction((g) => movePiece(g, 1))),
              ),
              h(
                'div',
                { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
                ctlBtn('↻', '↻', tapAction((g) => rotatePiece(g, 1))),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('dropBtn'),
                    ...tapAction((g) => hardDrop(g)),
                    style: { ...ctlBtnStyle, minWidth: 64, fontWeight: 700 },
                  },
                  t('dropBtn'),
                ),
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
                    style: { ...ctlBtnStyle, minWidth: 64, fontWeight: 700 },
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
          'tetris: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 25,
              locale: NS,
              label: () => t('panel.label'),
            },
            TetrisIcon,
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
            TetrisGame,
          ),
        );
      },
    };
  },
});