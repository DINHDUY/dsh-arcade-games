// Pong — a client panel plugin: the classic paddle duel, rendered on a
// canvas inside the Harness web shell. Steer with W/S, the arrow keys,
// or the mouse; first side to seven points wins.
window.__ModuleLoader__.load({
  id: '@local/pong',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'pong.panel';
    const PANEL_ID = 'pong';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Pong',
        title: 'Pong',
        controls: 'W/S · ↑/↓ · mouse — Space to serve',
        controlsTouch: 'Drag to move · Tap to serve',
        you: 'YOU',
        cpu: 'CPU',
        pressStart: 'PRESS SPACE TO START',
        pressStartTouch: 'TAP TO START',
        gameOver: 'GAME OVER',
        youWin: 'YOU WIN THE MATCH',
        cpuWin: 'CPU WINS THE MATCH',
        playAgain: 'PRESS SPACE TO PLAY AGAIN',
        playAgainTouch: 'TAP TO PLAY AGAIN',
      },
      zh: {
        'panel.label': '乒乓',
        title: '乒乓',
        controls: 'W/S · ↑/↓ · 鼠标 — 空格发球',
        controlsTouch: '拖动球拍移动 · 点击发球',
        you: '你',
        cpu: '电脑',
        pressStart: '按空格键开始',
        pressStartTouch: '点击开始',
        gameOver: '游戏结束',
        youWin: '你赢得了比赛',
        cpuWin: '电脑赢得了比赛',
        playAgain: '按空格键再来一局',
        playAgainTouch: '点击再玩一局',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: the paddle already follows pointer drags and a
    // tap serves (touch-action: none). Auto-detection only switches
    // hint/overlay wording on touch devices ("Tap to serve/start"
    // instead of mouse/Space wording). Keyboard (W/S, ↑/↓, Space)
    // always stays active. Re-checks on resize / orientation /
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
    // Set by the component render when touch UI is active.
    let touchUIFlag = false;

    // ------------------------------------------------------------------
    // Geometry and tuning.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 440;
    const HUD_H = 36; // score strip at the top
    const PADDLE_W = 12;
    const PADDLE_H = 84;
    const BALL = 12;
    const PADDLE_X = 22; // distance of each paddle from its wall
    const WIN_SCORE = 7;

    const BALL_SPEED0 = 5.0;
    const BALL_SPEED_MAX = 10.5;
    const BALL_ACCEL = 0.22; // added per paddle hit
    const PLAYER_SPEED = 7.2;
    const AI_SPEED = 4.8;
    const SERVE_PAUSE = 55; // frames between points
    const MONO =
      'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    // ------------------------------------------------------------------
    // Game state and simulation (60 Hz fixed step).
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | play | over
        frame: 0,
        you: 0,
        cpu: 0,
        winner: '',
        player: { y: H / 2 - PADDLE_H / 2 },
        ai: { y: H / 2 - PADDLE_H / 2 },
        ball: {
          x: W / 2 - BALL / 2,
          y: H / 2 - BALL / 2,
          vx: 0,
          vy: 0,
          speed: BALL_SPEED0,
        },
        serveTimer: 0,
        serveToPlayer: true, // direction of the next serve
        aiErr: 0, // per-rally tracking error, keeps the CPU beatable
        up: false,
        down: false,
        pressStart: false,
      };
      return g;
    }

    function startGame(g) {
      g.you = 0;
      g.cpu = 0;
      g.winner = '';
      g.player.y = H / 2 - PADDLE_H / 2;
      g.ai.y = H / 2 - PADDLE_H / 2;
      g.state = 'play';
      serve(g, Math.random() < 0.5);
    }

    // Park the ball at center court and arm the next serve. `toPlayer`
    // decides whether the ball will be launched toward the human side.
    function serve(g, toPlayer) {
      g.ball.x = W / 2 - BALL / 2;
      g.ball.y = H / 2 - BALL / 2;
      g.ball.vx = 0;
      g.ball.vy = 0;
      g.ball.speed = BALL_SPEED0;
      g.serveTimer = SERVE_PAUSE;
      g.serveToPlayer = toPlayer;
      g.aiErr = (Math.random() - 0.5) * 36;
    }

    function launchBall(g) {
      const angle = (Math.random() - 0.5) * (Math.PI / 3); // ±30°
      const dir = g.serveToPlayer ? -1 : 1;
      g.ball.vx = Math.cos(angle) * g.ball.speed * dir;
      g.ball.vy = Math.sin(angle) * g.ball.speed;
    }

    function scorePoint(g, who) {
      if (who === 'you') g.you += 1;
      else g.cpu += 1;
      if (g.you >= WIN_SCORE || g.cpu >= WIN_SCORE) {
        g.state = 'over';
        g.winner = g.you >= WIN_SCORE ? 'you' : 'cpu';
        return;
      }
      // The conceding side receives the next serve.
      serve(g, who === 'cpu');
    }

    // Reflect the ball off a paddle. The hit position along the paddle
    // sets the return angle; every hit adds a little speed. `dir` is +1
    // when the ball is sent right, -1 when sent left.
    function bounceOffPaddle(g, paddleY, dir) {
      const b = g.ball;
      const offset = clamp(
        (b.y + BALL / 2 - (paddleY + PADDLE_H / 2)) / (PADDLE_H / 2),
        -1,
        1,
      );
      b.speed = Math.min(b.speed + BALL_ACCEL, BALL_SPEED_MAX);
      const angle = offset * (Math.PI / 3.4); // up to ~53°
      b.vx = Math.cos(angle) * b.speed * dir;
      b.vy = Math.sin(angle) * b.speed;
      // Re-roll the CPU error when the ball turns toward it again.
      if (dir === 1) g.aiErr = (Math.random() - 0.5) * 36;
    }

    function update(g) {
      g.frame += 1;

      if (g.state === 'menu' || g.state === 'over') {
        if (g.pressStart) {
          g.pressStart = false;
          startGame(g);
        }
        return;
      }
      g.pressStart = false;

      // --- player paddle -------------------------------------------------
      if (g.up && !g.down) g.player.y -= PLAYER_SPEED;
      else if (g.down && !g.up) g.player.y += PLAYER_SPEED;
      g.player.y = clamp(g.player.y, HUD_H + 2, H - 2 - PADDLE_H);

      // --- CPU paddle ----------------------------------------------------
      const aiTarget =
        g.ball.vx > 0 ? g.ball.y + BALL / 2 + g.aiErr : H / 2;
      const aiCenter = g.ai.y + PADDLE_H / 2;
      const diff = aiTarget - aiCenter;
      if (Math.abs(diff) > 5) {
        g.ai.y += clamp(diff, -AI_SPEED, AI_SPEED);
      }
      g.ai.y = clamp(g.ai.y, HUD_H + 2, H - 2 - PADDLE_H);

      // --- serve pause ---------------------------------------------------
      if (g.serveTimer > 0) {
        g.serveTimer -= 1;
        if (g.serveTimer === 0) launchBall(g);
        return;
      }

      // --- ball -----------------------------------------------------------
      const b = g.ball;
      b.x += b.vx;
      b.y += b.vy;

      const top = HUD_H + 2;
      const bottom = H - 2;
      if (b.y <= top) {
        b.y = top;
        b.vy = Math.abs(b.vy);
      } else if (b.y + BALL >= bottom) {
        b.y = bottom - BALL;
        b.vy = -Math.abs(b.vy);
      }

      // Player paddle collision (ball moving left).
      const px = PADDLE_X + PADDLE_W; // right edge of the player paddle
      if (
        b.vx < 0 &&
        b.x <= px &&
        b.x + BALL >= PADDLE_X &&
        b.y + BALL >= g.player.y &&
        b.y <= g.player.y + PADDLE_H
      ) {
        b.x = px;
        bounceOffPaddle(g, g.player.y, 1);
      }

      // CPU paddle collision (ball moving right).
      const ax = W - PADDLE_X - PADDLE_W; // left edge of the AI paddle
      if (
        b.vx > 0 &&
        b.x + BALL >= ax &&
        b.x <= ax + PADDLE_W &&
        b.y + BALL >= g.ai.y &&
        b.y <= g.ai.y + PADDLE_H
      ) {
        b.x = ax - BALL;
        bounceOffPaddle(g, g.ai.y, -1);
      }

      // Scoring: the ball leaving a side ends the rally.
      if (b.x + BALL < 0) scorePoint(g, 'cpu');
      else if (b.x > W) scorePoint(g, 'you');
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function draw(ctx, g) {
      // Backdrop.
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, W, H);

      // HUD strip.
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 200, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.fillStyle = '#e8ecf5';
      ctx.font = '700 16px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        tk('you') + '  ' + g.you + '  :  ' + g.cpu + '  ' + tk('cpu'),
        W / 2,
        HUD_H / 2 + 1,
      );

      // Playfield border.
      ctx.strokeStyle = 'rgba(120, 200, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);

      // Center dashed line.
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 12]);
      ctx.beginPath();
      ctx.moveTo(W / 2, HUD_H + 6);
      ctx.lineTo(W / 2, H - 6);
      ctx.stroke();
      ctx.restore();

      // Paddles.
      ctx.fillStyle = '#58c8ff';
      ctx.fillRect(PADDLE_X, g.player.y, PADDLE_W, PADDLE_H);
      ctx.fillStyle = '#ff7a6b';
      ctx.fillRect(W - PADDLE_X - PADDLE_W, g.ai.y, PADDLE_W, PADDLE_H);

      // Ball.
      if (g.state === 'play') {
        ctx.fillStyle = '#f5f7ff';
        ctx.fillRect(g.ball.x, g.ball.y, BALL, BALL);
      }

      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'over') drawGameOver(ctx, g);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(5, 8, 15, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const blink = 0.55 + 0.45 * Math.sin(g.frame * 0.09);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8ecf5';
      ctx.font = '700 44px ' + MONO;
      ctx.fillText('PONG', W / 2, H / 2 - 46);

      ctx.fillStyle = 'rgba(232, 236, 245, ' + blink.toFixed(3) + ')';
      ctx.font = '700 16px ' + MONO;
      ctx.fillText(
        touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
        W / 2,
        H / 2 + 8,
      );

      ctx.fillStyle = '#8b93a7';
      ctx.font = '400 13px ' + MONO;
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        H / 2 + 44,
      );
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(5, 8, 15, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      const blink = 0.55 + 0.45 * Math.sin(g.frame * 0.09);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8ecf5';
      ctx.font = '700 30px ' + MONO;
      ctx.fillText(tk('gameOver'), W / 2, H / 2 - 56);

      ctx.fillStyle = g.winner === 'you' ? '#58c8ff' : '#ff7a6b';
      ctx.font = '700 20px ' + MONO;
      ctx.fillText(tk(g.winner === 'you' ? 'youWin' : 'cpuWin'), W / 2, H / 2 - 14);

      ctx.fillStyle = '#e8ecf5';
      ctx.font = '700 22px ' + MONO;
      ctx.fillText(g.you + ' : ' + g.cpu, W / 2, H / 2 + 22);

      ctx.fillStyle = 'rgba(232, 236, 245, ' + blink.toFixed(3) + ')';
      ctx.font = '700 14px ' + MONO;
      ctx.fillText(
        touchUIFlag ? tk('playAgainTouch') : tk('playAgain'),
        W / 2,
        H / 2 + 62,
      );
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with two paddles and a ball.
    // ------------------------------------------------------------------
    function PongIcon(props) {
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
          stroke: 'rgba(120, 200, 255, 0.45)',
          strokeWidth: 2,
        }),
        // Dashed center line.
        h('rect', { x: 31, y: 12, width: 2, height: 7, fill: 'rgba(255, 255, 255, 0.35)' }),
        h('rect', { x: 31, y: 24, width: 2, height: 7, fill: 'rgba(255, 255, 255, 0.35)' }),
        h('rect', { x: 31, y: 36, width: 2, height: 7, fill: 'rgba(255, 255, 255, 0.35)' }),
        // Paddles.
        h('rect', { x: 12, y: 18, width: 6, height: 22, rx: 2, fill: '#58c8ff' }),
        h('rect', { x: 46, y: 26, width: 6, height: 22, rx: 2, fill: '#ff7a6b' }),
        // Ball.
        h('rect', { x: 29, y: 30, width: 6, height: 6, fill: '#f5f7ff' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function PongGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: hint/overlay wording only.
      const dev = useDeviceInfo();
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

        // Keyboard input: W/S and the arrow keys move the paddle, Space
        // (or Enter) starts and restarts. All game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'KeyW',
          'KeyS',
          'ArrowUp',
          'ArrowDown',
          'Space',
          'Enter',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'KeyW' || e.code === 'ArrowUp') {
            g.up = true;
            return;
          }
          if (e.code === 'KeyS' || e.code === 'ArrowDown') {
            g.down = true;
            return;
          }
          if (e.repeat) return;
          g.pressStart = true;
        };
        const onKeyUp = (e) => {
          if (e.code === 'KeyW' || e.code === 'ArrowUp') g.up = false;
          if (e.code === 'KeyS' || e.code === 'ArrowDown') g.down = false;
        };

        // Mouse / touch: the paddle follows the pointer vertically; a
        // press also serves from the menu and game-over screens.
        const onPointerMove = (e) => {
          const r = canvas.getBoundingClientRect();
          if (r.height <= 0) return;
          const y = ((e.clientY - r.top) / r.height) * H;
          g.player.y = clamp(y - PADDLE_H / 2, HUD_H + 2, H - 2 - PADDLE_H);
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          onPointerMove(e);
          g.pressStart = true;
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
          vw = 680;
          vh = 480;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
        };
      }, []);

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
              background: '#05080f',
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
          'pong: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 34,
              locale: NS,
              label: () => t('panel.label'),
            },
            PongIcon,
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
            PongGame,
          ),
        );
      },
    };
  },
});