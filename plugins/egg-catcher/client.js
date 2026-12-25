// Egg Catcher — a client panel plugin: a canvas arcade game where a hen
// drops eggs over a moving basket. Everything (game loop, rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 43) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/egg-catcher',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'egg-catcher.panel';
    const PANEL_ID = 'egg-catcher';

    // Locale dictionaries for the built-in locales we ship. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Egg Catcher',
        title: 'Egg Catcher',
        controls: 'Move: arrows / A-D or mouse · Start: Enter',
        controlsTouch: 'Drag to move · Tap to start',
        score: 'SCORE',
        lives: 'LIVES',
        level: 'LEVEL',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '接鸡蛋',
        title: '接鸡蛋',
        controls: '移动：方向键 / A-D 或鼠标 · 开始：回车键',
        controlsTouch: '拖动移动 · 点击开始',
        score: '分数',
        lives: '生命',
        level: '关卡',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: the basket already follows pointer drags (mouse
    // or touch) and taps start the game, so the only touch-specific
    // pieces are the wording variants ("Drag to move · Tap to start"
    // hint, "TAP TO START" prompt) on touch-capable devices.
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation / pointer
    // changes. Keyboard input is never gated.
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
    // Board geometry: a 560x480 logical canvas. A 30px HUD strip sits
    // across the top; the playfield (sky, hen, grass) is below it.
    // ------------------------------------------------------------------
    const W = 560;
    const H = 480;
    const HUD_H = 30;
    const GRASS_H = 22;

    // Basket geometry (logical px).
    const BASKET_W = 72; // top width
    const BASKET_BOT = 52; // bottom width
    const BASKET_H = 26;
    const BASKET_Y = H - GRASS_H - BASKET_H + 2; // top edge of the basket
    const BASKET_SPEED = 7; // px per simulation tick (keyboard)

    // Hen patrol band near the top of the playfield.
    const HEN_Y = HUD_H + 46; // ≈ y 60 in logical coordinates
    const HEN_MARGIN = 70;

    // Scoring and pacing.
    const EGG_SCORE = 10;
    const GOLD_SCORE = 50;
    const LEVEL_STEP = 150; // points per level
    const BASE_SPAWN_TICKS = 55; // ticks between drops at level 1
    const MIN_SPAWN_TICKS = 18;
    const BASE_FALL_SPEED = 2.1; // px per tick at level 1
    const FALL_GROWTH = 1.12; // +12% fall speed per level
    const START_LIVES = 3;

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        score: 0,
        lives: START_LIVES,
        combo: 0, // consecutive egg catches (bonus multiplier)
        basketX: W / 2,
        henX: W / 2,
        henDir: 1,
        items: [], // falling {kind, x, y, vy, spin}
        spawnTimer: BASE_SPAWN_TICKS,
        shake: 0, // screen-shake ticks left after a bomb hit
        flash: 0, // red flash alpha ticks left
        pointerX: null, // logical x from pointer control, or null
        keys: { left: false, right: false },
        pressed: { enter: false },
      };
      return g;
    }

    function startGame(g) {
      g.state = 'playing';
      g.score = 0;
      g.lives = START_LIVES;
      g.combo = 0;
      g.basketX = W / 2;
      g.henX = W / 2;
      g.henDir = 1;
      g.items = [];
      g.spawnTimer = BASE_SPAWN_TICKS;
      g.shake = 0;
      g.flash = 0;
    }

    function levelOf(g) {
      return 1 + Math.floor(g.score / LEVEL_STEP);
    }

    function fallSpeed(g) {
      return BASE_FALL_SPEED * Math.pow(FALL_GROWTH, levelOf(g) - 1);
    }

    function spawnInterval(g) {
      return Math.max(
        MIN_SPAWN_TICKS,
        BASE_SPAWN_TICKS - (levelOf(g) - 1) * 6,
      );
    }

    // Drop one item under the hen. Golden eggs are rare; bombs are a real
    // threat but never spawn back-to-back to keep things fair.
    function spawnItem(g) {
      const r = Math.random();
      let kind = 'egg';
      if (r > 0.87) kind = 'bomb';
      else if (r > 0.74) kind = 'golden';
      const last = g.items.length ? g.items[g.items.length - 1] : null;
      if (kind === 'bomb' && last && last.kind === 'bomb') kind = 'egg';
      g.items.push({
        kind,
        x: g.henX + (Math.random() * 24 - 12),
        y: HEN_Y + 18,
        vy: fallSpeed(g) * (0.9 + Math.random() * 0.25),
        spin: Math.random() * Math.PI,
      });
    }

    function breakCombo(g) {
      g.combo = 0;
    }

    function catchItem(g, it) {
      if (it.kind === 'bomb') {
        g.lives -= 1;
        g.shake = 22;
        g.flash = 14;
        breakCombo(g);
        if (g.lives <= 0) g.state = 'gameover';
        return;
      }
      g.combo += 1;
      // Consecutive catches multiply the base score; every 5th streak
      // step also pays a flat +25 bonus.
      const base = it.kind === 'golden' ? GOLD_SCORE : EGG_SCORE;
      const mult = 1 + Math.floor(g.combo / 5);
      let gained = base * mult;
      if (g.combo % 5 === 0) gained += 25;
      g.score += gained;
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.shake > 0) g.shake--;
      if (g.flash > 0) g.flash--;

      if (g.state === 'menu' || g.state === 'gameover') {
        // The hen keeps patrolling behind the overlay for a lively menu.
        g.henX += g.henDir * 1.6;
        if (g.henX > W - HEN_MARGIN) g.henDir = -1;
        if (g.henX < HEN_MARGIN) g.henDir = 1;
        if (g.pressed.enter) startGame(g);
        g.pressed.enter = false;
        return;
      }

      // --- Hen patrol (faster with level) ---
      const henSpeed = 1.8 + levelOf(g) * 0.35;
      g.henX += g.henDir * henSpeed;
      if (g.henX > W - HEN_MARGIN) {
        g.henX = W - HEN_MARGIN;
        g.henDir = -1;
      }
      if (g.henX < HEN_MARGIN) {
        g.henX = HEN_MARGIN;
        g.henDir = 1;
      }

      // --- Basket control: pointer follows first, keys always work ---
      if (g.pointerX !== null) {
        const half = BASKET_W / 2;
        g.basketX += (g.pointerX - g.basketX) * 0.35;
        g.basketX = Math.min(W - half, Math.max(half, g.basketX));
      }
      if (g.keys.left) {
        g.basketX -= BASKET_SPEED;
      }
      if (g.keys.right) {
        g.basketX += BASKET_SPEED;
      }
      const half = BASKET_W / 2;
      g.basketX = Math.min(W - half, Math.max(half, g.basketX));

      // --- Spawning ---
      g.spawnTimer--;
      if (g.spawnTimer <= 0) {
        spawnItem(g);
        g.spawnTimer = spawnInterval(g);
      }

      // --- Falling items, collisions, misses ---
      const speed = fallSpeed(g);
      const kept = [];
      for (const it of g.items) {
        it.vy = Math.max(it.vy, speed * 0.8);
        it.y += it.vy;
        it.spin += 0.05;
        // Caught when the item center crosses the basket rim inside the
        // mouth of the basket.
        if (
          it.y >= BASKET_Y - 2 &&
          it.y <= BASKET_Y + BASKET_H &&
          Math.abs(it.x - g.basketX) <= BASKET_W / 2 + 4
        ) {
          catchItem(g, it);
          continue;
        }
        if (it.y > H + 16) {
          // Missed: eggs/golden cost points-free but break the combo.
          if (it.kind === 'egg' || it.kind === 'golden') breakCombo(g);
          continue;
        }
        kept.push(it);
      }
      g.items = kept;

      g.pressed.enter = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawSky(ctx) {
      const grad = ctx.createLinearGradient(0, HUD_H, 0, H);
      grad.addColorStop(0, '#8ecdf5');
      grad.addColorStop(0.7, '#c9e8fb');
      grad.addColorStop(1, '#e8f6ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      // A couple of soft clouds.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      const drift = (0.15 * 0) | 0; // clouds are static; keep it simple
      ctx.beginPath();
      ctx.ellipse(110 + drift, 120, 42, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(145 + drift, 112, 30, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(430 - drift, 165, 48, 15, 0, 0, Math.PI * 2);
      ctx.ellipse(470 - drift, 156, 32, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawGrass(ctx) {
      ctx.fillStyle = '#5cb850';
      ctx.fillRect(0, H - GRASS_H, W, GRASS_H);
      ctx.fillStyle = '#4aa341';
      ctx.fillRect(0, H - GRASS_H, W, 4);
      ctx.fillStyle = '#3c8f35';
      for (let x = 6; x < W; x += 26) {
        ctx.fillRect(x, H - GRASS_H + 8, 3, 7);
      }
    }

    // Hen: white body, orange beak, two flapping wings (arcs alternating
    // with the animation phase), little legs tucked while flying.
    function drawHen(ctx, g) {
      const x = g.henX;
      const y = HEN_Y;
      const flap = ((g.frame >> 3) & 1) === 0;
      ctx.save();
      ctx.translate(x, y);
      if (g.henDir < 0) ctx.scale(-1, 1);
      // Wings (behind body).
      ctx.strokeStyle = '#e8e2d4';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (flap) {
        ctx.arc(-2, -4, 14, Math.PI * 1.15, Math.PI * 1.85);
        ctx.arc(6, -4, 14, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.arc(-2, 2, 14, Math.PI * 0.15, Math.PI * 0.85);
        ctx.arc(6, 2, 14, Math.PI * 0.15, Math.PI * 0.85);
      }
      ctx.stroke();
      // Tail.
      ctx.fillStyle = '#f3ede0';
      ctx.beginPath();
      ctx.moveTo(-16, -2);
      ctx.lineTo(-26, -10);
      ctx.lineTo(-24, 2);
      ctx.closePath();
      ctx.fill();
      // Body.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head.
      ctx.beginPath();
      ctx.arc(14, -10, 8, 0, Math.PI * 2);
      ctx.fill();
      // Comb.
      ctx.fillStyle = '#ff5a5a';
      ctx.beginPath();
      ctx.arc(12, -17, 3, 0, Math.PI * 2);
      ctx.arc(16, -18, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Beak.
      ctx.fillStyle = '#f5a623';
      ctx.beginPath();
      ctx.moveTo(21, -10);
      ctx.lineTo(29, -7);
      ctx.lineTo(21, -5);
      ctx.closePath();
      ctx.fill();
      // Eye.
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(16, -11, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Brown woven trapezoid basket with cross-hatch lines.
    function drawBasketShape(ctx, x, y, topW, botW, height) {
      const left = x - topW / 2;
      const right = x + topW / 2;
      const bLeft = x - botW / 2;
      const bRight = x + botW / 2;
      const bottom = y + height;
      // Body.
      ctx.fillStyle = '#9a6a3a';
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.lineTo(bRight, bottom);
      ctx.lineTo(bLeft, bottom);
      ctx.closePath();
      ctx.fill();
      // Cross-hatch weave.
      ctx.strokeStyle = 'rgba(60, 36, 14, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const rows = 3;
      for (let i = 1; i <= rows; i++) {
        const t = i / (rows + 1);
        const ry = y + height * t;
        const lx = left + (bLeft - left) * t;
        const rx = right + (bRight - right) * t;
        ctx.moveTo(lx, ry);
        ctx.lineTo(rx, ry);
      }
      const cols = 5;
      for (let i = 1; i <= cols; i++) {
        const t = i / (cols + 1);
        ctx.moveTo(left + (right - left) * t, y);
        ctx.lineTo(bLeft + (bRight - bLeft) * t, bottom);
      }
      ctx.stroke();
      // Rim.
      ctx.strokeStyle = '#6d4522';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }

    function drawItems(ctx, g) {
      for (const it of g.items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        if (it.kind === 'bomb') {
          // Black bomb body with a lit fuse spark.
          ctx.rotate(Math.sin(it.spin) * 0.15);
          ctx.fillStyle = '#1a1a1a';
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.beginPath();
          ctx.arc(-3.5, -3.5, 3, 0, Math.PI * 2);
          ctx.fill();
          // Fuse.
          ctx.strokeStyle = '#8a6d3b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(4, -8);
          ctx.quadraticCurveTo(9, -14, 7, -17);
          ctx.stroke();
          // Spark, flickering.
          const spark = ((g.frame >> 2) & 1) === 0;
          ctx.fillStyle = spark ? '#ffd23e' : '#ff8a3e';
          ctx.beginPath();
          ctx.arc(7, -18, spark ? 3.5 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Egg (white or golden oval) with simple shading.
          const golden = it.kind === 'golden';
          ctx.rotate(Math.sin(it.spin) * 0.2);
          ctx.fillStyle = golden ? '#ffcf3e' : '#fdfdf6';
          ctx.beginPath();
          ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = golden
            ? 'rgba(160, 110, 0, 0.5)'
            : 'rgba(120, 120, 110, 0.4)';
          ctx.lineWidth = 1;
          ctx.stroke();
          // Shading + highlight.
          ctx.fillStyle = golden
            ? 'rgba(200, 140, 0, 0.35)'
            : 'rgba(160, 160, 150, 0.3)';
          ctx.beginPath();
          ctx.ellipse(2.5, 3, 5, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.ellipse(-2.5, -4, 2.5, 3.5, -0.4, 0, Math.PI * 2);
          ctx.fill();
          if (golden) {
            // Tiny sparkle to advertise the rare egg.
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = 1.5;
            const s = 1 + Math.sin(it.spin * 3) * 0.5;
            ctx.beginPath();
            ctx.moveTo(9 - 3 * s, -9);
            ctx.lineTo(9 + 3 * s, -9);
            ctx.moveTo(9, -9 - 3 * s);
            ctx.lineTo(9, -9 + 3 * s);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 210, 62, 0.35)';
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
      ctx.fillText(tk('score') + ' ' + g.score, 10, cy);
      // Combo, when active.
      if (g.combo > 1) {
        ctx.fillStyle = '#ffd23e';
        ctx.fillText('COMBO x' + g.combo, 120, cy);
      }
      // Lives as small basket icons.
      ctx.fillStyle = '#e8eefc';
      ctx.textAlign = 'center';
      ctx.fillText(tk('lives'), W / 2 + 40, cy);
      for (let i = 0; i < g.lives; i++) {
        const lx = W / 2 + 78 + i * 22;
        drawBasketShape(ctx, lx, cy - 5, 14, 10, 10);
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + levelOf(g), W - 10, cy);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.7)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, HUD_H + 150);
      ctx.fillStyle = '#cfe0f5';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        HUD_H + 195,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 250,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 140);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '13px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + g.score, W / 2, HUD_H + 185);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 235,
        );
      }
    }

    function draw(ctx, g) {
      ctx.save();
      if (g.shake > 0) {
        const s = 3;
        ctx.translate(
          Math.round(Math.random() * s * 2 - s),
          Math.round(Math.random() * s * 2 - s),
        );
      }
      drawSky(ctx);
      drawGrass(ctx);
      drawItems(ctx, g);
      drawHen(ctx, g);
      drawBasketShape(
        ctx,
        g.basketX,
        BASKET_Y,
        BASKET_W,
        BASKET_BOT,
        BASKET_H,
      );
      if (g.flash > 0) {
        ctx.fillStyle = 'rgba(255, 60, 60, ' + (g.flash / 14) * 0.35 + ')';
        ctx.fillRect(0, HUD_H, W, H - HUD_H);
      }
      ctx.restore();
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a woven basket and an egg
    // falling into it.
    // ------------------------------------------------------------------
    function EggCatcherIcon(props) {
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
          stroke: 'rgba(255, 210, 62, 0.45)',
          strokeWidth: 2,
        }),
        // Falling egg with a highlight.
        h('ellipse', { cx: 32, cy: 18, rx: 7, ry: 9.5, fill: '#fdfdf6' }),
        h('ellipse', {
          cx: 29.5,
          cy: 14.5,
          rx: 2.2,
          ry: 3,
          fill: 'rgba(255, 255, 255, 0.9)',
        }),
        // Basket: woven trapezoid.
        h('path', {
          d: 'M18 34 L46 34 L42 52 L22 52 Z',
          fill: '#9a6a3a',
          stroke: '#6d4522',
          strokeWidth: 2,
        }),
        h('line', {
          x1: 20,
          y1: 40,
          x2: 44,
          y2: 40,
          stroke: 'rgba(60, 36, 14, 0.7)',
          strokeWidth: 1.5,
        }),
        h('line', {
          x1: 21,
          y1: 46,
          x2: 43,
          y2: 46,
          stroke: 'rgba(60, 36, 14, 0.7)',
          strokeWidth: 1.5,
        }),
        h('line', {
          x1: 27,
          y1: 34,
          x2: 29,
          y2: 52,
          stroke: 'rgba(60, 36, 14, 0.5)',
          strokeWidth: 1.5,
        }),
        h('line', {
          x1: 37,
          y1: 34,
          x2: 35,
          y2: 52,
          stroke: 'rgba(60, 36, 14, 0.5)',
          strokeWidth: 1.5,
        }),
        // Motion dots under the egg.
        h('circle', { cx: 32, cy: 30, r: 1.6, fill: 'rgba(255, 255, 255, 0.7)' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function EggCatcherGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants only (drag /
      // tap controls already work via pointer events).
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

        // Keyboard input: Left/Right (or A/D) move the basket, Enter (or
        // Space) starts and restarts. Only game keys are preventDefault'ed
        // so the rest of the page keeps working.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'KeyA',
          'KeyD',
          'Enter',
          'Space',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') g.keys.left = true;
          if (e.code === 'ArrowRight' || e.code === 'KeyD') g.keys.right = true;
          if (e.code === 'Enter' || e.code === 'Space') g.pressed.enter = true;
        };
        const onKeyUp = (e) => {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') g.keys.left = false;
          if (e.code === 'ArrowRight' || e.code === 'KeyD') g.keys.right = false;
        };
        const onBlur = () => {
          g.keys.left = false;
          g.keys.right = false;
        };

        // Pointer input: while the pointer is over the canvas, the basket
        // follows its x position (mouse or touch).
        const toLogicalX = (clientX) => {
          const r = canvas.getBoundingClientRect();
          if (r.width <= 0) return g.basketX;
          return ((clientX - r.left) * W) / r.width;
        };
        const onPointerMove = (e) => {
          g.pointerX = toLogicalX(e.clientX);
        };
        const onPointerDown = (e) => {
          g.pointerX = toLogicalX(e.clientX);
          if (g.state === 'menu' || g.state === 'gameover') {
            g.pressed.enter = true;
          }
        };
        const onPointerLeave = () => {
          g.pointerX = null;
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
        window.addEventListener('blur', onBlur);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerleave', onPointerLeave);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onBlur);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerleave', onPointerLeave);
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
              background: '#000',
              borderRadius: 4,
              touchAction: 'none',
              cursor: 'crosshair',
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
          'egg-catcher: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 43,
              locale: NS,
              label: () => t('panel.label'),
            },
            EggCatcherIcon,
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
            EggCatcherGame,
          ),
        );
      },
    };
  },
});