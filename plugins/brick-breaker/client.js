// Brick Breaker — a client panel plugin: a canvas arcade classic presented
// as a native Harness Web UI panel. Everything (game loop, rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 26) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/brick-breaker',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'brickBreaker.panel';
    const PANEL_ID = 'brick-breaker';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Brick Breaker',
        title: 'Brick Breaker',
        controls:
          'Move: arrows / A D · Launch: Space or Up · Start: Enter',
        controlsTouch: 'Move: ◀ ▶ · Launch: LAUNCH · Start: tap',
        pressStartTouch: 'TAP TO START',
        playAgainTouch: 'TAP TO PLAY AGAIN',
        launchTouch: 'TAP LAUNCH TO SERVE',
        startBtn: 'START',
        launchBtn: 'LAUNCH',
        score: 'SCORE',
        highScore: 'HIGH',
        level: 'LV',
        lives: 'LIVES',
        pressStart: 'PRESS ENTER TO START',
        launch: 'PRESS SPACE OR UP TO LAUNCH',
        gameOver: 'GAME OVER',
        playAgain: 'PRESS ENTER TO PLAY AGAIN',
        levelCleared: 'LEVEL CLEAR',
      },

      zh: {
        'panel.label': '打砖块',
        title: '打砖块',
        controls: '移动：方向键 / A D · 发射：空格 或 上 · 开始：回车',
        controlsTouch: '移动：◀ ▶ · 发射：发射键 · 开始：点击',
        pressStartTouch: '点击开始',
        playAgainTouch: '点击再来一局',
        launchTouch: '点击发射键发球',
        startBtn: '开始',
        launchBtn: '发射',
        score: '分数',
        highScore: '最高分',
        level: '关卡',
        lives: '生命',
        pressStart: '按回车键开始',
        launch: '按空格 或 上 键发射',
        gameOver: '游戏结束',
        playAgain: '按回车键再来一局',
        levelCleared: '过关！',
      },

      ja: {
        'panel.label': 'ブロック崩し',
        title: 'ブロック崩し',
        controls: '移動：矢印キー / A D ・ 発射：スペース または 上 ・ スタート：Enter',
        controlsTouch: '移動：◀ ▶ · ボール発射：発射 · スタート：タップ',
        pressStartTouch: 'タップでスタート',
        playAgainTouch: 'タップでもう一度プレイ',
        launchTouch: '発射をタップでボール発射',
        startBtn: 'スタート',
        launchBtn: '発射',
        score: 'スコア',
        highScore: 'ハイスコア',
        level: 'レベル',
        lives: '残機',
        pressStart: 'Enterキーでスタート',
        launch: 'スペース または 上で発射',
        gameOver: 'ゲームオーバー',
        playAgain: 'Enterキーでもう一度プレイ',
        levelCleared: 'レベルクリア！',
      },

      es: {
        'panel.label': 'Rompeladrillos',
        title: 'Rompeladrillos',
        controls:
          'Mover: flechas / A D · Lanzar: Espacio o Arriba · Empezar: Intro',
        controlsTouch: 'Mover: ◀ ▶ · Lanzar: LANZAR · Empezar: toque',
        pressStartTouch: 'TOCA PARA EMPEZAR',
        playAgainTouch: 'TOCA PARA JUGAR DE NUEVO',
        launchTouch: 'Toca LANZAR para servir',
        startBtn: 'EMPEZAR',
        launchBtn: 'LANZAR',
        score: 'PUNTOS',
        highScore: 'RÉCORD',
        level: 'NIV',
        lives: 'VIDAS',
        pressStart: 'PULSA INTRO PARA EMPEZAR',
        launch: 'PULSA ESPACIO O ARRIBA PARA LANZAR',
        gameOver: 'FIN DE LA PARTIDA',
        playAgain: 'PULSA INTRO PARA JUGAR DE NUEVO',
        levelCleared: 'NIVEL SUPERADO',
      },

      fr: {
        'panel.label': 'Casse-briques',
        title: 'Casse-briques',
        controls:
          'Déplacer : flèches / A D · Lancer : Espace ou Haut · Commencer : Entrée',
        controlsTouch: 'Bouger : ◀ ▶ · Lancer : LANCER · Démarrer : appui',
        pressStartTouch: 'APPUYEZ POUR COMMENCER',
        playAgainTouch: 'APPUYEZ POUR REJOUER',
        launchTouch: 'Appuyez sur LANCER pour servir',
        startBtn: 'DÉMARRER',
        launchBtn: 'LANCER',
        score: 'SCORE',
        highScore: 'RECORD',
        level: 'NIV',
        lives: 'VIES',
        pressStart: 'APPUYEZ SUR ENTRÉE POUR COMMENCER',
        launch: 'APPUYEZ SUR ESPACE OU HAUT POUR LANCER',
        gameOver: 'FIN DE PARTIE',
        playAgain: 'APPUYEZ SUR ENTRÉE POUR REJOUER',
        levelCleared: 'NIVEAU TERMINÉ',
      },

      de: {
        'panel.label': 'Breakout',
        title: 'Breakout',
        controls:
          'Bewegen: Pfeiltasten / A D · Start: Leertaste oder Hoch · Beginnen: Enter',
        controlsTouch: 'Bewegen: ◀ ▶ · Abschuss: ABSCHUSS · Start: Tippen',
        pressStartTouch: 'Zum Starten tippen',
        playAgainTouch: 'Zum Neustart tippen',
        launchTouch: 'Zum Abschlagen auf ABSCHUSS tippen',
        startBtn: 'START',
        launchBtn: 'ABSCHUSS',
        score: 'PUNKTE',
        highScore: 'REKORD',
        level: 'LEVEL',
        lives: 'LEBEN',
        pressStart: 'DRÜCKE ENTER ZUM STARTEN',
        launch: 'DRÜCKE LEERTASTE ODER HOCH ZUM ABFEUERN',
        gameOver: 'GAME OVER',
        playAgain: 'DRÜCKE ENTER FÜR EINE NEUE RUNDE',
        levelCleared: 'LEVEL SCHAFFEN',
      },

      ru: {
        'panel.label': 'Арканоид',
        title: 'Арканоид',
        controls:
          'Движение: стрелки / A D · Запуск: пробел или вверх · Старт: Enter',
        controlsTouch: 'Движение: ◀ ▶ · Подача: ПОДАЧА · Старт: касание',
        pressStartTouch: 'КОСНИТЕСЬ, ЧТОБЫ НАЧАТЬ',
        playAgainTouch: 'КОСНИТЕСЬ, ЧТОБЫ СЫГРАТЬ СНОВА',
        launchTouch: 'Коснитесь ПОДАЧА для подачи мяча',
        startBtn: 'СТАРТ',
        launchBtn: 'ПОДАЧА',
        score: 'ОЧКИ',
        highScore: 'РЕКОРД',
        level: 'УР.',
        lives: 'ЖИЗНИ',
        pressStart: 'НАЖМИТЕ ENTER, ЧТОБЫ НАЧАТЬ',
        launch: 'НАЖМИТЕ ПРОБЕЛ ИЛИ ВВЕРХ ДЛЯ ЗАПУСКА',
        gameOver: 'ИГРА ОКОНЧЕНА',
        playAgain: 'НАЖМИТЕ ENTER, ЧТОБЫ ИГРАТЬ СНОВА',
        levelCleared: 'УРОВЕНЬ ПРОЙДЕН',
      },

      pt: {
        'panel.label': 'Quebra-Blocos',
        title: 'Quebra-Blocos',
        controls:
          'Mover: setas / A D · Lançar: Espaço ou Cima · Iniciar: Enter',
        controlsTouch: 'Mover: ◀ ▶ · Lançar: LANÇAR · Iniciar: toque',
        pressStartTouch: 'TOQUE PARA COMEÇAR',
        playAgainTouch: 'TOQUE PARA JOGAR DE NOVO',
        launchTouch: 'Toque em LANÇAR para servir',
        startBtn: 'INICIAR',
        launchBtn: 'LANÇAR',
        score: 'PONTOS',
        highScore: 'RECORDE',
        level: 'NV',
        lives: 'VIDAS',
        pressStart: 'PREMA ENTER PARA COMEÇAR',
        launch: 'PREMA ESPAÇO OU CIMA PARA LANÇAR',
        gameOver: 'FIM DE JOGO',
        playAgain: 'PREMA ENTER PARA JOGAR DE NOVO',
        levelCleared: 'NÍVEL CONCLUÍDO',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect touch devices (phones / tablets). On
    // touch devices an on-screen control bar (◀ ▶ paddle hold buttons +
    // LAUNCH + START) appears and hints switch to tap wording; keyboard
    // input (arrows / A D / Space / Up / Enter) always stays active.
    // Re-checks on resize / orientation / pointer changes.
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
    // Arena geometry. A 600x440 landscape canvas: a 36px HUD strip on
    // top, the playfield below it. The brick wall is 14 columns x 6 rows
    // of 40x16px bricks; the paddle slides along the bottom.
    // ------------------------------------------------------------------
    const W = 600;
    const H = 440;
    const HUD_H = 36;

    const BRICK_COLS = 14;
    const BRICK_ROWS = 6;
    const BRICK_W = 40;
    const BRICK_H = 16;
    const BRICK_X0 = (W - BRICK_COLS * BRICK_W) / 2; // 20
    const BRICK_Y0 = HUD_H + 36; // 72

    const PADDLE_W = 92;
    const PADDLE_H = 12;
    const PADDLE_Y = H - 28; // top edge of the paddle
    const PADDLE_SPEED = 7; // px per simulation tick

    const BALL_R = 6;
    const BASE_SPEED = 4.6; // px per tick at level 1
    const SPEED_PER_LEVEL = 0.35;
    const MAX_SPEED = 7.4;
    const MAX_BOUNCE_ANGLE = Math.PI / 3; // 60 degrees from vertical
    const LAUNCH_ANGLE = Math.PI / 3; // 60 degrees above horizontal
    const CLEAR_TICKS = 90; // 1.5s interlude between levels

    // Row palette: rainbow bricks, rotated each level for a fresh look.
    const ROW_COLORS = [
      { fill: '#ff4d5a', shade: '#a82833' }, // red
      { fill: '#ff9838', shade: '#b56518' }, // orange
      { fill: '#ffd23e', shade: '#bd9a12' }, // yellow
      { fill: '#41d96e', shade: '#20984a' }, // green
      { fill: '#3fa9ff', shade: '#1f6cb5' }, // blue
      { fill: '#b06cff', shade: '#7440b5' }, // purple
    ];
    // Multi-hit bricks are metallic silver so they read as "tougher".
    const TOUGH_COLORS = { fill: '#c9d4e4', shade: '#77839a' };

    // High-score persistence. Guarded: private-mode browsers throw on
    // access, so failures degrade to a session-only high score.
    const HIGH_KEY = 'dsh.brickBreaker.highScore';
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
        state: 'menu', // menu | playing | levelclear | gameover
        frame: 0,
        score: 0,
        high: loadHigh(),
        lives: 3,
        level: 1,
        bricks: [], // [{x, y, hp, tough}, ...]
        paddle: { x: W / 2 }, // center x
        ball: { x: W / 2, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, attached: true },
        clearTimer: 0,
        keys: { left: false, right: false },
        pressed: { enter: false, launch: false },
      };
      buildBricks(g);
      resetBall(g);
      return g;
    }

    // Wall layout per level. The pattern cycles through a full wall, a
    // holed checker pattern, and a pyramid; from level 2 the top row(s)
    // become multi-hit metallic bricks.
    function buildBricks(g) {
      const pattern = (g.level - 1) % 3;
      const toughRows = g.level >= 4 ? 2 : g.level >= 2 ? 1 : 0;
      g.bricks = [];
      for (let r = 0; r < BRICK_ROWS; r++) {
        for (let c = 0; c < BRICK_COLS; c++) {
          if (pattern === 1 && (r + c) % 5 === 2) continue; // holes
          if (pattern === 2) {
            // Pyramid: outer columns drop away row by row.
            const edge = Math.min(c, BRICK_COLS - 1 - c);
            if (edge < r) continue;
          }
          g.bricks.push({
            x: BRICK_X0 + c * BRICK_W,
            y: BRICK_Y0 + r * BRICK_H,
            hp: r < toughRows ? 2 : 1,
            tough: r < toughRows,
          });
        }
      }
    }

    function resetBall(g) {
      g.ball.attached = true;
      g.ball.vx = 0;
      g.ball.vy = 0;
      g.ball.x = g.paddle.x;
      g.ball.y = PADDLE_Y - BALL_R - 1;
    }

    function startGame(g) {
      g.score = 0;
      g.lives = 3;
      g.level = 1;
      g.paddle.x = W / 2;
      buildBricks(g);
      resetBall(g);
      g.state = 'playing';
    }

    function ballSpeed(g) {
      return Math.min(MAX_SPEED, BASE_SPEED + (g.level - 1) * SPEED_PER_LEVEL);
    }

    // Higher rows are worth more; tough bricks pay double.
    function brickPoints(brick) {
      const row = Math.round((brick.y - BRICK_Y0) / BRICK_H);
      return (BRICK_ROWS - row) * 10 * (brick.tough ? 2 : 1);
    }

    function rowColor(g, brick) {
      if (brick.tough) return TOUGH_COLORS;
      const row = Math.round((brick.y - BRICK_Y0) / BRICK_H);
      return ROW_COLORS[(row + g.level - 1) % ROW_COLORS.length];
    }

    function updatePaddle(g) {
      let dx = 0;
      if (g.keys.left) dx -= PADDLE_SPEED;
      if (g.keys.right) dx += PADDLE_SPEED;
      const half = PADDLE_W / 2;
      g.paddle.x = Math.max(half, Math.min(W - half, g.paddle.x + dx));
    }

    // Launch direction follows the held arrow key when there is one, so
    // players can aim the first shot; otherwise it picks a side at random.
    function launchBall(g) {
      if (!g.ball.attached) return;
      const s = ballSpeed(g);
      const dir = g.keys.left
        ? -1
        : g.keys.right
          ? 1
          : Math.random() < 0.5
            ? -1
            : 1;
      g.ball.attached = false;
      g.ball.vx = Math.cos(LAUNCH_ANGLE) * s * dir;
      g.ball.vy = -Math.sin(LAUNCH_ANGLE) * s;
    }

    // Paddle physics: the contact offset from the paddle center maps to
    // an outgoing angle (center = straight up, edges = 60 degrees out),
    // while the speed magnitude is preserved. A small epsilon keeps the
    // ball from ever travelling perfectly vertically.
    function bounceOffPaddle(g) {
      const b = g.ball;
      const offset = Math.max(
        -1,
        Math.min(1, (b.x - g.paddle.x) / (PADDLE_W / 2)),
      );
      let angle = offset * MAX_BOUNCE_ANGLE;
      if (Math.abs(angle) < 0.08) {
        angle = (Math.random() < 0.5 ? -1 : 1) * 0.08;
      }
      const s = Math.hypot(b.vx, b.vy);
      b.vx = Math.sin(angle) * s;
      b.vy = -Math.cos(angle) * s;
      b.y = PADDLE_Y - BALL_R;
    }

    // One brick per sub-step: reflect off the axis of least penetration
    // and push the ball back out of the overlap.
    function hitBricks(g) {
      const b = g.ball;
      for (let i = 0; i < g.bricks.length; i++) {
        const k = g.bricks[i];
        const dx = b.x - (k.x + BRICK_W / 2);
        const dy = b.y - (k.y + BRICK_H / 2);
        const ox = BRICK_W / 2 + BALL_R - Math.abs(dx);
        const oy = BRICK_H / 2 + BALL_R - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) {
          b.vx = dx < 0 ? -Math.abs(b.vx) : Math.abs(b.vx);
          b.x += dx < 0 ? -ox : ox;
        } else {
          b.vy = dy < 0 ? -Math.abs(b.vy) : Math.abs(b.vy);
          b.y += dy < 0 ? -oy : oy;
        }
        k.hp--;
        if (k.hp <= 0) {
          g.score += brickPoints(k);
          g.bricks.splice(i, 1);
          if (!g.bricks.length) levelCleared(g);
        }
        return;
      }
    }

    function updateBall(g) {
      const b = g.ball;
      // Two sub-steps keep the ball from tunnelling through thin bricks
      // or the paddle at the fastest level speeds.
      for (let i = 0; i < 2; i++) {
        if (g.state !== 'playing') return;
        b.x += b.vx / 2;
        b.y += b.vy / 2;

        // Side and top walls.
        if (b.x - BALL_R < 0) {
          b.x = BALL_R;
          b.vx = Math.abs(b.vx);
        } else if (b.x + BALL_R > W) {
          b.x = W - BALL_R;
          b.vx = -Math.abs(b.vx);
        }
        if (b.y - BALL_R < HUD_H) {
          b.y = HUD_H + BALL_R;
          b.vy = Math.abs(b.vy);
        }

        // Paddle: only when falling and still level with the deck.
        if (
          b.vy > 0 &&
          b.y + BALL_R >= PADDLE_Y &&
          b.y < PADDLE_Y + PADDLE_H &&
          Math.abs(b.x - g.paddle.x) <= PADDLE_W / 2 + BALL_R
        ) {
          bounceOffPaddle(g);
        }

        hitBricks(g);

        // Below the floor: lose a life.
        if (b.y - BALL_R > H) {
          loseLife(g);
          return;
        }
      }
    }

    function loseLife(g) {
      g.lives--;
      if (g.lives <= 0) {
        g.state = 'gameover';
        if (g.score > g.high) {
          g.high = g.score;
          saveHigh(g.score);
        }
      } else {
        resetBall(g);
      }
    }

    function levelCleared(g) {
      g.state = 'levelclear';
      g.clearTimer = CLEAR_TICKS;
      if (g.score > g.high) {
        g.high = g.score;
        saveHigh(g.score);
      }
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        updatePaddle(g);
        if (g.ball.attached) {
          // The ball rides the paddle until launched.
          g.ball.x = g.paddle.x;
          g.ball.y = PADDLE_Y - BALL_R - 1;
          if (g.pressed.launch) launchBall(g);
        } else {
          updateBall(g);
        }
      } else if (g.state === 'levelclear') {
        g.clearTimer--;
        if (g.clearTimer <= 0) {
          g.level++;
          buildBricks(g);
          resetBall(g);
          g.state = 'playing';
        }
      } else if (g.pressed.enter) {
        startGame(g);
      }
      g.pressed.enter = false;
      g.pressed.launch = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function pad6(n) {
      return String(n).padStart(6, '0');
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function drawGrid(ctx) {
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 40; x < W; x += 40) {
        ctx.moveTo(x + 0.5, HUD_H);
        ctx.lineTo(x + 0.5, H);
      }
      for (let y = HUD_H + 40; y < H; y += 40) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
      }
      ctx.stroke();
    }

    function drawBricks(ctx, g) {
      for (let i = 0; i < g.bricks.length; i++) {
        const k = g.bricks[i];
        const col = rowColor(g, k);
        // Body with a light top edge and dark bottom edge for depth.
        ctx.fillStyle = col.fill;
        ctx.fillRect(k.x + 1, k.y + 1, BRICK_W - 2, BRICK_H - 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(k.x + 1, k.y + 1, BRICK_W - 2, 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(k.x + 1, k.y + BRICK_H - 3, BRICK_W - 2, 2);
        // Cracks once a tough brick has taken its first hit.
        if (k.tough && k.hp === 1) {
          ctx.strokeStyle = 'rgba(16, 22, 36, 0.75)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(k.x + 9, k.y + 3);
          ctx.lineTo(k.x + 16, k.y + 9);
          ctx.lineTo(k.x + 12, k.y + 14);
          ctx.moveTo(k.x + 27, k.y + 2);
          ctx.lineTo(k.x + 31, k.y + 8);
          ctx.stroke();
        }
      }
    }

    function drawPaddle(ctx, g) {
      const x = g.paddle.x - PADDLE_W / 2;
      ctx.fillStyle = '#dfe8f8';
      ctx.fillRect(x, PADDLE_Y, PADDLE_W, PADDLE_H);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(x, PADDLE_Y, PADDLE_W, 2);
      ctx.fillStyle = 'rgba(70, 90, 130, 0.9)';
      ctx.fillRect(x, PADDLE_Y + PADDLE_H - 3, PADDLE_W, 3);
      // Center marker shows where the ball rebounds straight up.
      ctx.fillStyle = '#3fa9ff';
      ctx.fillRect(g.paddle.x - 2, PADDLE_Y + 3, 4, PADDLE_H - 6);
    }

    function drawBall(ctx, g) {
      const b = g.ball;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 180, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R + 1, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.font = 'bold 12px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('score') + ' ' + pad6(g.score), 12, HUD_H / 2 + 1);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('highScore') + ' ' + pad6(g.high), 160, HUD_H / 2 + 1);
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('level') + ' ' + g.level, 340, HUD_H / 2 + 1);

      // Lives as small paddle glyphs on the right.
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fb2d8';
      ctx.fillText(tk('lives'), W - 78, HUD_H / 2 + 1);
      ctx.fillStyle = '#dfe8f8';
      for (let i = 0; i < g.lives; i++) {
        ctx.fillRect(W - 64 + i * 14, HUD_H / 2 - 2, 10, 4);
      }
    }

    function drawLaunchHint(ctx, g) {
      if (g.state !== 'playing' || !g.ball.attached) return;
      const pulse = 0.55 + 0.35 * Math.sin(g.frame * 0.08);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(159, 178, 216, ' + pulse.toFixed(3) + ')';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('launchTouch') : tk('launch'),
        W / 2,
        H - 52,
      );
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.84)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Miniature rainbow brick wall as decoration.
      const bw = 24;
      const bh = 8;
      const gap = 2;
      const cols = 7;
      const x0 = (W - (cols * bw + (cols - 1) * gap)) / 2;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = ROW_COLORS[(r + c) % ROW_COLORS.length].fill;
          ctx.fillRect(x0 + c * (bw + gap), HUD_H + 64 + r * (bh + 2), bw, bh);
        }
      }

      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, HUD_H + 140);
      ctx.fillStyle = '#9fb2d8';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        HUD_H + 185,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 235,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.84)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 120);
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('score') + ' ' + pad6(g.score), W / 2, HUD_H + 165);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('highScore') + ' ' + pad6(g.high), W / 2, HUD_H + 190);
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('playAgainTouch') : tk('playAgain'),
          W / 2,
          HUD_H + 235,
        );
      }
    }

    function drawLevelClear(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.6)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 24px "Courier New", Courier, monospace';
      ctx.fillText(tk('levelCleared'), W / 2, HUD_H + 150);
      ctx.fillStyle = '#9fb2d8';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(tk('level') + ' ' + (g.level + 1), W / 2, HUD_H + 185);
    }

    function draw(ctx, g) {
      // Playfield background.
      ctx.fillStyle = '#070c18';
      ctx.fillRect(0, 0, W, H);
      drawGrid(ctx);
      drawBricks(ctx, g);
      drawPaddle(ctx, g);
      drawBall(ctx, g);

      // Arena border.
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);

      drawHUD(ctx, g);
      drawLaunchHint(ctx, g);

      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
      else if (g.state === 'levelclear') drawLevelClear(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: brick wall, ball, and paddle on a dark tile.
    // ------------------------------------------------------------------
    function BrickBreakerIcon(props) {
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
          stroke: 'rgba(110, 160, 255, 0.45)',
          strokeWidth: 2,
        }),
        // Two rainbow brick rows.
        h('rect', { x: 8, y: 12, width: 14, height: 8, fill: '#ff4d5a' }),
        h('rect', { x: 25, y: 12, width: 14, height: 8, fill: '#ff9838' }),
        h('rect', { x: 42, y: 12, width: 14, height: 8, fill: '#ffd23e' }),
        h('rect', { x: 8, y: 23, width: 14, height: 8, fill: '#41d96e' }),
        h('rect', { x: 25, y: 23, width: 14, height: 8, fill: '#3fa9ff' }),
        h('rect', { x: 42, y: 23, width: 14, height: 8, fill: '#b06cff' }),
        // Ball with a faint trail.
        h('circle', { cx: 30, cy: 40, r: 4, fill: '#ffffff' }),
        h('circle', {
          cx: 24,
          cy: 37,
          r: 1.5,
          fill: 'rgba(255, 255, 255, 0.4)',
        }),
        // Paddle.
        h('rect', { x: 20, y: 50, width: 24, height: 6, rx: 3, fill: '#dfe8f8' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function BrickBreakerGame(props) {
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

        // Keyboard input: arrows / A D slide the paddle, Space or Up
        // launches, Enter starts and restarts. All game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Space',
          'KeyA',
          'KeyD',
          'Enter',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          switch (e.code) {
            case 'ArrowLeft':
            case 'KeyA':
              g.keys.left = true;
              break;
            case 'ArrowRight':
            case 'KeyD':
              g.keys.right = true;
              break;
            case 'Space':
            case 'ArrowUp':
              g.pressed.launch = true;
              break;
            case 'Enter':
              g.pressed.enter = true;
              break;
            default:
              break;
          }
        };
        const onKeyUp = (e) => {
          switch (e.code) {
            case 'ArrowLeft':
            case 'KeyA':
              g.keys.left = false;
              break;
            case 'ArrowRight':
            case 'KeyD':
              g.keys.right = false;
              break;
            default:
              break;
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
          vh = 460;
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
      // ◀ ▶ are hold buttons writing the same g.keys flags the keyboard
      // sets (pointer capture keeps the hold alive when a finger slides
      // off; each button tracks its own pointerId). LAUNCH / START taps
      // set the same g.pressed flags Space/Up/Enter set. Keyboard input
      // is never gated.
      const holdProps = (keyName) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          if (el.setPointerCapture) {
            try {
              el.setPointerCapture(e.pointerId);
            } catch (err) {
              // capture unsupported; pointerup/cancel still release
            }
          }
          const g = gameRef.current;
          if (g) g.keys[keyName] = true;
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.keys[keyName] = false;
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.keys[keyName] = false;
        },
      });
      const tapProps = (flagName) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (g) g.pressed[flagName] = true;
        },
      });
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
        // Touch-only control bar: ◀ ▶ hold + LAUNCH + START. Hidden on
        // desktop (arrows / A D / Space / Up / Enter remain the only
        // inputs there).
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
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '◀',
                    ...holdProps('left'),
                    style: ctlBtnStyle,
                  },
                  '◀',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▶',
                    ...holdProps('right'),
                    style: ctlBtnStyle,
                  },
                  '▶',
                ),
              ),
              h(
                'div',
                { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('launchBtn'),
                    ...tapProps('launch'),
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  t('launchBtn'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('startBtn'),
                    ...tapProps('enter'),
                    style: ctlBtnStyle,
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
          'brick-breaker: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 26,
              locale: NS,
              label: () => t('panel.label'),
            },
            BrickBreakerIcon,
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
            BrickBreakerGame,
          ),
        );
      },
    };
  },
});