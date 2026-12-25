// Game of Life — a client panel plugin: Conway's cellular automaton on a
// toroidal grid, presented as a native Harness Web UI panel. Everything
// (simulation, rendering, input) runs in the browser; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 104) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/life-game',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'life-game.panel';
    const PANEL_ID = 'life-game';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Game of Life',
        title: 'Conway\'s Game of Life',
        controls: 'Paint: click / drag · Erase: right-click or shift-click · Play/Pause: Space · Step: N or → · Clear: C · Random: R · Speed: + / −',
        controlsTouch: 'Paint: tap / drag · Erase: hold, then drag · Sim: buttons below',
        generation: 'GEN',
        population: 'POP',
        play: 'PLAY',
        step: 'STEP',
        random: 'RANDOM',
        clear: 'CLEAR',
        youWin: 'MILESTONE REACHED',
        gameOver: 'EXTINCTION',
        pressStart: 'PRESS R FOR A NEW RANDOM WORLD',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '生命游戏',
        title: '康威生命游戏',
        controls: '绘制：点击 / 拖动 · 擦除：右键或 Shift+点击 · 播放/暂停：空格 · 单步：N 或 → · 清空：C · 随机：R · 速度：+ / −',
        controlsTouch: '绘制：点击 / 拖动 · 擦除：按住后拖动 · 模拟：下方按钮',
        generation: '代数',
        population: '种群',
        play: '播放',
        step: '步进',
        random: '随机',
        clear: '清空',
        youWin: '达成里程碑',
        gameOver: '种群灭绝',
        pressStart: '按 R 开始新的随机世界',
        pressStartTouch: '点击继续',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: paint-on-tap/drag and the win-overlay tap
    // dismiss already follow pointer events (touchAction none
    // pre-existing). The wave adds (a) touch gesture semantics
    // (quick tap paints, hold-then-drag erases — replacing
    // right-click/shift), (b) per-pointerId tracking so fingers
    // stay independent, (c) tap-to-restart on the EXTINCTION
    // overlay (no R key on a phone), (d) an on-screen control
    // bar (play/pause, step, clear, random) because the sim
    // controls were keyboard-only, and (e) touch wording
    // variants. Keyboard input is never gated. Auto-detected via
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
    // Board geometry. A 72x56 grid of 10px cells fills a 720x560 logical
    // canvas. Edges wrap around (toroidal universe).
    // ------------------------------------------------------------------
    const CELL = 10;
    const COLS = 72;
    const ROWS = 56;
    const W = COLS * CELL; // 720
    const H = ROWS * CELL; // 560
    const N = COLS * ROWS;

    const RANDOM_DENSITY = 0.18; // random-soup cell probability
    const WIN_GENERATION = 250; // milestone: generation to reach
    const SPEED_MIN = 1;
    const SPEED_MAX = 30;
    const SPEED_DEFAULT = 10; // generations per second at default

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'playing', // playing | gameover
        frame: 0,
        cells: new Uint8Array(N),
        next: new Uint8Array(N),
        generation: 0,
        population: 0,
        speed: SPEED_DEFAULT,
        paused: true, // start paused so the player can paint first
        won: false, // milestone already achieved this run
        overlay: null, // null | 'win' | 'gameover'
        genAcc: 0, // fractional generation accumulator (in 60 Hz ticks)
        pressed: { step: false },
      };
      randomize(g);
      return g;
    }

    function randomize(g) {
      for (let i = 0; i < N; i++) {
        g.cells[i] = Math.random() < RANDOM_DENSITY ? 1 : 0;
      }
      g.generation = 0;
      g.genAcc = 0;
      g.won = false;
      g.overlay = null;
      g.state = 'playing';
      g.paused = true;
      recount(g);
    }

    function clearBoard(g) {
      g.cells.fill(0);
      g.generation = 0;
      g.genAcc = 0;
      g.won = false;
      g.overlay = null;
      g.state = 'playing';
      g.paused = true;
      recount(g);
    }

    function recount(g) {
      let pop = 0;
      for (let i = 0; i < N; i++) pop += g.cells[i];
      g.population = pop;
    }

    function idx(x, y) {
      return y * COLS + x;
    }

    // One Conway generation: B3/S23 on a torus.
    function stepGeneration(g) {
      const cur = g.cells;
      const nxt = g.next;
      for (let y = 0; y < ROWS; y++) {
        const yUp = ((y - 1 + ROWS) % ROWS) * COLS;
        const yC = y * COLS;
        const yDn = ((y + 1) % ROWS) * COLS;
        for (let x = 0; x < COLS; x++) {
          const xL = (x - 1 + COLS) % COLS;
          const xR = (x + 1) % COLS;
          let n =
            cur[yUp + xL] + cur[yUp + x] + cur[yUp + xR] +
            cur[yC + xL] + cur[yC + xR] +
            cur[yDn + xL] + cur[yDn + x] + cur[yDn + xR];
          const alive = cur[yC + x];
          nxt[yC + x] = alive ? (n === 2 || n === 3 ? 1 : 0) : (n === 3 ? 1 : 0);
        }
      }
      // Swap buffers.
      g.cells = nxt;
      g.next = cur;
      g.generation++;
      recount(g);

      // Milestone check: only while the run is still "competitive"; after
      // the win the board stays in sandbox mode forever.
      if (!g.won && g.generation >= WIN_GENERATION && g.population > 0) {
        g.won = true;
        g.overlay = 'win';
        g.paused = true;
        return;
      }
      // Extinction: population hit zero while the world was running.
      if (g.population === 0 && g.generation > 0) {
        g.state = 'gameover';
        g.overlay = 'gameover';
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.overlay) return; // overlays freeze the world
      if (g.pressed.step) {
        g.pressed.step = false;
        stepGeneration(g);
        return;
      }
      if (g.state === 'playing' && !g.paused) {
        g.genAcc += 1;
        const perGen = 60 / g.speed; // ticks between generations
        let guard = 0;
        while (g.genAcc >= perGen && guard < 8 && !g.overlay) {
          g.genAcc -= perGen;
          guard++;
          stepGeneration(g);
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawGrid(ctx) {
      // Dead-cell backdrop.
      ctx.fillStyle = '#10141f';
      ctx.fillRect(0, 0, W, H);
      // Faint grid lines.
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < COLS; i++) {
        const x = i * CELL + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let j = 1; j < ROWS; j++) {
        const y = j * CELL + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
    }

    function drawCells(ctx, g) {
      ctx.shadowColor = '#3fd0c9';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#3fd0c9';
      for (let i = 0; i < N; i++) {
        if (!g.cells[i]) continue;
        const x = (i % COLS) * CELL;
        const y = ((i / COLS) | 0) * CELL;
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
      }
      ctx.shadowBlur = 0;
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'top';
      ctx.font = 'bold 12px "Courier New", Courier, monospace';
      // Top-left: generation + population.
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(63, 208, 201, 0.95)';
      ctx.fillText(tk('generation') + ' ' + g.generation, 8, 6);
      ctx.fillText(tk('population') + ' ' + g.population, 8, 22);
      // Top-right: speed + play state.
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(159, 179, 209, 0.95)';
      ctx.fillText(tk('step') + ' ' + g.speed + '/s', W - 8, 6);
      if (g.paused && !g.overlay) {
        // Blinking PLAY hint while paused.
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.fillText(tk('play'), W - 8, 22);
        }
      } else if (g.overlay !== 'win' && g.overlay !== 'gameover') {
        ctx.fillStyle = 'rgba(63, 208, 201, 0.6)';
        ctx.fillText(tk('play'), W - 8, 22);
      }
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.overlay === 'win') {
        ctx.fillStyle = '#3fd0c9';
        ctx.font = 'bold 26px "Courier New", Courier, monospace';
        ctx.fillText(tk('youWin').toUpperCase(), W / 2, H / 2 - 40);
        ctx.font = '13px "Courier New", Courier, monospace';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(
          tk('generation') + ' ' + g.generation + '  ·  ' +
          tk('population') + ' ' + g.population,
          W / 2, H / 2,
        );
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 13px "Courier New", Courier, monospace';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 46,
          );
        }
      } else if (g.overlay === 'gameover') {
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 26px "Courier New", Courier, monospace';
        ctx.fillText(tk('gameOver').toUpperCase(), W / 2, H / 2 - 20);
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 13px "Courier New", Courier, monospace';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 30,
          );
        }
      }
    }

    function draw(ctx, g) {
      drawGrid(ctx);
      drawCells(ctx, g);
      drawHUD(ctx, g);
      if (g.overlay) drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a teal glider pattern.
    // ------------------------------------------------------------------
    function LifeIcon(props) {
      const size = props && props.size ? props.size : 24;
      const cells = [
        [28, 12], [29, 14], [24, 16], [25, 16], [26, 16],
        [16, 28], [17, 30], [12, 32], [13, 32], [14, 32],
        [44, 44], [45, 46], [40, 48], [41, 48], [42, 48],
      ];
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
          stroke: 'rgba(63, 208, 201, 0.45)',
          strokeWidth: 2,
        }),
        // Three gliders of the classic 5-cell shape, in teal cells.
        ...cells.map((c, i) =>
          h('rect', {
            key: i,
            x: c[0],
            y: c[1],
            width: 5,
            height: 5,
            rx: 1,
            fill: i % 2 === 0 ? '#3fd0c9' : 'rgba(63, 208, 201, 0.75)',
          }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function LifeGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: gesture semantics, control
      // bar and wording variants (input model unchanged).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;
      // The simulation state lives in the canvas effect; the
      // control bar reaches it through this ref.
      const gameRef = useRef(null);
      // Mirrors g.paused so the play/pause button label updates.
      const [simPaused, setSimPaused] = useState(true);
      useEffect(() => {
        const timer = setInterval(() => {
          const g = gameRef.current;
          if (g) setSimPaused(g.paused);
        }, 250);
        return () => clearInterval(timer);
      }, []);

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

        // ------------------------------------------------------------------
        // Pointer input: mouse paints on click/drag and erases with
        // right-click or shift-click (unchanged). On touch devices:
        // a quick tap paints, a hold erases (replacing right-click),
        // and a drag paints from the first move past the tolerance.
        // Per-pointerId tracking keeps fingers independent; a second
        // finger's down/move/up never steals or aborts the painting
        // finger's drag. Painting is blocked while an overlay is
        // showing; the win overlay dismisses on tap and the
        // EXTINCTION overlay restarts on tap (no R key on a phone).
        // ------------------------------------------------------------------
        const HOLD_MS = 450;
        const MOVE_TOL = 12;
        let painting = false;
        let eraseMode = false;
        let paintPointerId = null;
        const touchPresses = new Map();
        function cellFromEvent(e) {
          const r = canvas.getBoundingClientRect();
          const lx = ((e.clientX - r.left) / Math.max(1, r.width)) * W;
          const ly = ((e.clientY - r.top) / Math.max(1, r.height)) * H;
          const cx = Math.floor(lx / CELL);
          const cy = Math.floor(ly / CELL);
          if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return null;
          return { x: cx, y: cy };
        }
        function paint(e, erase) {
          if (g.overlay) return;
          const c = cellFromEvent(e);
          if (!c) return;
          g.cells[idx(c.x, c.y)] = erase ? 0 : 1;
          recount(g);
        }
        function beginPaint(e, erase) {
          painting = true;
          eraseMode = erase;
          paintPointerId = e.pointerId;
          paint(e, erase);
        }
        const onPointerDown = (e) => {
          if (g.overlay === 'win') {
            // Dismiss the win overlay and continue in sandbox mode.
            g.overlay = null;
            g.paused = false;
            return;
          }
          if (g.overlay === 'gameover') {
            // Touch: tap starts a new random world (there is no R
            // key on a phone); mouse/keyboard keep the blocked flow.
            if (e.pointerType === 'touch' && touchUIFlag) randomize(g);
            return;
          }
          e.preventDefault();
          if (canvas.setPointerCapture) {
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch {
              // Capture is best-effort.
            }
          }
          if (e.pointerType === 'touch' && touchUIFlag) {
            // Deferred tap: quick release paints, hold erases,
            // drag paints from the first move past the tolerance.
            const entry = { x: e.clientX, y: e.clientY, timer: 0 };
            entry.timer = setTimeout(() => {
              touchPresses.delete(e.pointerId);
              if (paintPointerId === null) beginPaint(e, true); // hold → erase drag
            }, HOLD_MS);
            touchPresses.set(e.pointerId, entry);
            return;
          }
          if (paintPointerId !== null) return; // drag owned by another pointer
          beginPaint(e, e.button === 2 || e.shiftKey);
        };
        const onPointerMove = (e) => {
          const entry = touchPresses.get(e.pointerId);
          if (entry) {
            const dx = Math.abs(e.clientX - entry.x);
            const dy = Math.abs(e.clientY - entry.y);
            if (dx > MOVE_TOL || dy > MOVE_TOL) {
              clearTimeout(entry.timer);
              touchPresses.delete(e.pointerId);
              if (paintPointerId === null) beginPaint(e, false); // drag → paint
            }
            return;
          }
          if (!painting) return;
          if (paintPointerId !== null && e.pointerId !== paintPointerId) return;
          e.preventDefault();
          paint(e, eraseMode);
        };
        const onPointerUp = (e) => {
          const entry = touchPresses.get(e.pointerId);
          if (entry) {
            clearTimeout(entry.timer);
            touchPresses.delete(e.pointerId);
            const dx = Math.abs(e.clientX - entry.x);
            const dy = Math.abs(e.clientY - entry.y);
            if (
              dx <= MOVE_TOL &&
              dy <= MOVE_TOL &&
              paintPointerId === null
            ) {
              paint(e, false); // quick tap paints the cell
            }
            return;
          }
          if (paintPointerId === null || e.pointerId !== paintPointerId) return;
          paintPointerId = null;
          painting = false;
        };
        const onPointerCancel = (e) => {
          const entry = touchPresses.get(e.pointerId);
          if (entry) {
            clearTimeout(entry.timer);
            touchPresses.delete(e.pointerId);
            return;
          }
          if (paintPointerId === null || e.pointerId !== paintPointerId) return;
          paintPointerId = null;
          painting = false;
        };
        const onContextMenu = (e) => {
          e.preventDefault(); // right-click erases instead of opening a menu
        };

        // ------------------------------------------------------------------
        // Keyboard input: Space play/pause, N / → step, C clear, R random,
        // + / − speed, Enter dismisses the win overlay.
        // ------------------------------------------------------------------
        const GAME_KEYS = new Set([
          'Space', 'KeyN', 'ArrowRight', 'KeyC', 'KeyR', 'Enter',
          'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && e.code !== 'Equal' && e.code !== 'NumpadAdd' &&
              e.code !== 'Minus' && e.code !== 'NumpadSubtract') return;
          if (g.overlay === 'win') {
            if (e.code === 'Enter' || e.code === 'Space') {
              g.overlay = null;
              g.paused = false;
            }
            return;
          }
          if (g.overlay === 'gameover') {
            if (e.code === 'KeyR') randomize(g);
            return;
          }
          switch (e.code) {
            case 'Space':
              g.paused = !g.paused;
              break;
            case 'KeyN':
            case 'ArrowRight':
              if (!g.paused) g.paused = true; // stepping pauses autoplay
              g.pressed.step = true;
              break;
            case 'KeyC':
              clearBoard(g);
              break;
            case 'KeyR':
              randomize(g);
              break;
            case 'Equal':
            case 'NumpadAdd':
              g.speed = Math.min(SPEED_MAX, g.speed + 1);
              break;
            case 'Minus':
            case 'NumpadSubtract':
              g.speed = Math.max(SPEED_MIN, g.speed - 1);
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
          vw = 720;
          vh = 560;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);
        canvas.addEventListener('contextmenu', onContextMenu);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerCancel);
          canvas.removeEventListener('contextmenu', onContextMenu);
        };
      }, []);

      const ctlBtn = {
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
      const pressBtn = (fn) => ({
        type: 'button',
        style: ctlBtn,
        onPointerDown: (e) => {
          e.preventDefault();
          fn();
        },
      });
      const doPlayPause = () => {
        const g = gameRef.current;
        if (!g) return;
        if (g.overlay === 'win') {
          g.overlay = null;
          g.paused = false;
          return;
        }
        if (g.overlay === 'gameover') {
          randomize(g);
          return;
        }
        g.paused = !g.paused;
        setSimPaused(g.paused);
      };
      const doStep = () => {
        const g = gameRef.current;
        if (!g || g.overlay) return;
        if (!g.paused) g.paused = true; // stepping pauses autoplay
        g.pressed.step = true;
      };
      const doClear = () => {
        const g = gameRef.current;
        if (!g || g.overlay) return;
        clearBoard(g);
      };
      const doRandom = () => {
        const g = gameRef.current;
        if (!g || g.overlay === 'win') return;
        randomize(g);
      };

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
            dev.touchUI ? t('controlsTouch') : t('controls'),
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
              background: '#10141f',
              borderRadius: 4,
              touchAction: 'none',
            },
          }),
        ),
        dev.touchUI &&
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 16px',
                paddingBottom:
                  'calc(10px + env(safe-area-inset-bottom, 0px))',
                borderTop: '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-1)',
                flexShrink: 0,
                userSelect: 'none',
                WebkitUserSelect: 'none',
              },
            },
            h(
              'button',
              pressBtn(doPlayPause),
              simPaused ? '▶ ' + t('play') : '❚❚',
            ),
            h('button', pressBtn(doStep), t('step')),
            h('button', pressBtn(doClear), t('clear')),
            h('button', pressBtn(doRandom), t('random')),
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
          'life-game: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 104,
              locale: NS,
              label: () => t('panel.label'),
            },
            LifeIcon,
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
            LifeGame,
          ),
        );
      },
    };
  },
});