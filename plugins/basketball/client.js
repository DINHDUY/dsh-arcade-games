// Basketball — a client panel plugin: a charge-and-release free-throw
// arcade game presented as a native Harness Web UI panel. Everything
// (game loop, rendering, input) runs in the browser; the host side of
// this bundle is a stub. Left-nav entry (sidebar.panellist, order 48)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/basketball',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'basketball.panel';
    const PANEL_ID = 'basketball';

    const DICTS = {
      en: {
        'panel.label': 'Basketball',
        title: 'Basketball',
        controls: 'Hold to charge · Move to aim · Release to shoot · Enter starts',
        controlsTouch: 'Hold to charge · Drag to aim · Release to shoot · Tap to start',
        score: 'SCORE',
        streak: 'STREAK',
        shots: 'SHOTS',
        swish: 'SWISH!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER OR TAP TO START',
        pressStartTouch: 'TAP TO START',
      },
      zh: {
        'panel.label': '篮球',
        title: '篮球',
        controls: '按住蓄力 · 移动瞄准 · 松开出手 · 回车开始',
        controlsTouch: '按住蓄力 · 拖动瞄准 · 松开出手 · 点击开始',
        score: '分数',
        streak: '连击',
        shots: '剩余球',
        swish: '空心球!',
        gameOver: '游戏结束',
        pressStart: '按回车或点按开始',
        pressStartTouch: '点击开始',
      },
    };

    // Translation state; rebound to ctx.locale.bind(NS) in apply().
    let T = (key) => key;

    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }

    // ------------------------------------------------------------------
    // Touch support: hold-to-charge / drag-to-aim / release-to-shoot
    // and tap-to-start already follow pointer events (touchAction
    // none pre-existing). The wave adds (a) per-pointerId tracking
    // so extra fingers cannot hijack the aim or release the shot
    // early, and (b) touch wording variants. Keyboard input
    // (Space/Enter start, Space charge/release) is never gated.
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation /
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
    // Game constants (logical canvas space)
    // ------------------------------------------------------------------
    const W = 640;
    const H = 480;
    const HUD_H = 36;
    const FLOOR_Y = 430; // top of the wooden floor band
    const STEP = 1000 / 60; // fixed 60Hz timestep

    const GRAVITY = 0.32; // px per frame^2
    const BALL_R = 9;
    const START_X = 120;
    const START_Y = 380;

    const RIM_W = 60; // rim opening width
    const RIM_END_R = 5; // rim-end collision circle radius
    const BB_W = 8; // backboard thickness
    const BB_H = 100; // backboard height

    const TOTAL_SHOTS = 10;
    const AIM_LO = (-85 * Math.PI) / 180; // steepest allowed aim
    const AIM_HI = (-5 * Math.PI) / 180; // flattest allowed aim
    const DEFAULT_AIM = (-41 * Math.PI) / 180;
    const MOVE_EVERY = 3; // hoop relocates every N baskets

    const FONT = '"Courier New", Courier, monospace';

    function makeHoop(x1, y) {
      return { x1, x2: x1 + RIM_W, y };
    }

    function defaultHoop() {
      return makeHoop(500, 220);
    }

    function resetShot(g) {
      g.ball.x = START_X;
      g.ball.y = START_Y;
      g.ball.vx = 0;
      g.ball.vy = 0;
      g.ball.spin = 0;
      g.phase = 'ready';
      g.power = 0;
      g.touched = false;
      g.scored = false;
      g.flightTicks = 0;
      g.prevY = START_Y;
    }

    function createGame() {
      const g = {
        state: 'menu', // menu | playing | gameover
        frame: 0,
        score: 0,
        shotsLeft: TOTAL_SHOTS,
        streak: 0,
        bestStreak: 0,
        made: 0,
        swishes: 0,
        basketsSinceMove: 0,
        hoop: defaultHoop(),
        ball: { x: START_X, y: START_Y, vx: 0, vy: 0, r: BALL_R, spin: 0 },
        phase: 'ready', // ready | charging | flying
        power: 0,
        aimAngle: DEFAULT_AIM,
        pointer: { x: START_X, y: START_Y },
        pressed: { start: false },
        popup: null,
        touched: false,
        scored: false,
        prevY: START_Y,
        flightTicks: 0,
      };
      resetShot(g);
      return g;
    }

    function startGame(g) {
      g.state = 'playing';
      g.score = 0;
      g.shotsLeft = TOTAL_SHOTS;
      g.streak = 0;
      g.bestStreak = 0;
      g.made = 0;
      g.swishes = 0;
      g.basketsSinceMove = 0;
      g.hoop = defaultHoop();
      g.popup = null;
      resetShot(g);
    }

    function moveHoop(g) {
      // Rim x between 440 and 540, rim y between 170 and 260.
      g.hoop = makeHoop(440 + Math.random() * 100, 170 + Math.random() * 90);
    }

    function updateAim(g, p) {
      g.pointer.x = p.x;
      g.pointer.y = p.y;
      let a = Math.atan2(p.y - g.ball.y, p.x - g.ball.x);
      if (a > AIM_HI) a = AIM_HI;
      else if (a < AIM_LO) a = AIM_LO;
      g.aimAngle = a;
    }

    function releaseShot(g) {
      const b = g.ball;
      const speed = 7 + g.power * 0.09;
      b.vx = Math.cos(g.aimAngle) * speed;
      b.vy = Math.sin(g.aimAngle) * speed;
      g.phase = 'flying';
      g.shotsLeft--;
      g.touched = false;
      g.scored = false;
      g.flightTicks = 0;
      g.prevY = b.y;
    }

    function onBasket(g) {
      g.scored = true;
      g.made++;
      g.streak++;
      if (g.streak > g.bestStreak) g.bestStreak = g.streak;
      const swish = !g.touched; // clean swish is worth +3, rim/board contact +2
      const base = swish ? 3 : 2;
      const bonus = g.streak - 1; // +1 per consecutive basket
      g.score += base + bonus;
      if (swish) g.swishes++;
      g.popup = {
        text: swish ? tk('swish') : '+' + (base + bonus),
        x: (g.hoop.x1 + g.hoop.x2) / 2,
        y: g.hoop.y - 26,
        life: 55,
      };
      g.basketsSinceMove++;
      if (g.basketsSinceMove >= MOVE_EVERY) {
        g.basketsSinceMove = 0;
        moveHoop(g);
      }
    }

    function endShot(g) {
      if (!g.scored) g.streak = 0; // a miss resets the streak
      if (g.shotsLeft <= 0) {
        g.state = 'gameover';
      } else {
        resetShot(g);
      }
    }

    function stepFlight(g) {
      const b = g.ball;
      const h = g.hoop;
      g.flightTicks++;
      const prevX = b.x;
      g.prevY = b.y;
      b.vy += GRAVITY;
      b.x += b.vx;
      b.y += b.vy;
      b.spin += b.vx * 0.02;

      // Backboard: vertical rectangle at x2, from rimY-BB_H to rimY.
      const bbX = h.x2;
      const bbTop = h.y - BB_H;
      const bbBot = h.y;
      if (
        b.vx > 0 &&
        prevX + b.r <= bbX + 2 &&
        b.x + b.r > bbX &&
        b.y > bbTop - b.r &&
        b.y < bbBot + b.r
      ) {
        b.x = bbX - b.r;
        b.vx = -b.vx * 0.55; // reflect vx * 0.55, keep vy
        g.touched = true;
      } else if (
        b.vx < 0 &&
        prevX - b.r >= bbX + BB_W - 2 &&
        b.x - b.r < bbX + BB_W &&
        b.y > bbTop - b.r &&
        b.y < bbBot + b.r
      ) {
        b.x = bbX + BB_W + b.r;
        b.vx = -b.vx * 0.55;
        g.touched = true;
      }

      // Rim-end circles: point collisions, reflect * 0.6 + slight randomness.
      const ends = [h.x1, h.x2];
      for (let i = 0; i < 2; i++) {
        const ex = ends[i];
        const dx = b.x - ex;
        const dy = b.y - h.y;
        const dist = Math.hypot(dx, dy);
        const min = b.r + RIM_END_R;
        if (dist > 0 && dist < min) {
          const nx = dx / dist;
          const ny = dy / dist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 2 * dot * nx;
            b.vy -= 2 * dot * ny;
            b.vx *= 0.6;
            b.vy *= 0.6;
            b.vx += (Math.random() - 0.5) * 0.8;
            b.vy += (Math.random() - 0.5) * 0.8;
          }
          b.x = ex + nx * (min + 0.5);
          b.y = h.y + ny * (min + 0.5);
          g.touched = true;
        }
      }

      // Score: ball center passes downward through the rim opening.
      if (
        !g.scored &&
        g.prevY < h.y &&
        b.y >= h.y &&
        b.vy > 0 &&
        b.x > h.x1 + 6 &&
        b.x < h.x2 - 6
      ) {
        onBasket(g);
      }

      // Floor, off-screen, or timeout ends the shot.
      if (b.y + b.r >= FLOOR_Y) {
        b.y = FLOOR_Y - b.r;
        endShot(g);
        return;
      }
      if (b.x < -40 || b.x > W + 40 || b.y > H + 40 || g.flightTicks > 480) {
        endShot(g);
      }
    }

    function update(g) {
      g.frame++;
      if (g.state === 'menu' || g.state === 'gameover') {
        if (g.pressed.start) startGame(g);
        g.pressed.start = false;
        return;
      }
      // playing
      if (g.phase === 'charging') {
        g.power = Math.min(100, g.power + 100 / 60); // ~1s to full
      }
      if (g.phase === 'flying') stepFlight(g);
      if (g.popup) {
        g.popup.life--;
        if (g.popup.life <= 0) g.popup = null;
      }
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Drawing
    // ------------------------------------------------------------------
    function drawCourt(ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0d1424');
      grad.addColorStop(1, '#182642');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Wooden floor band.
      ctx.fillStyle = '#96612f';
      ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 24; x < W; x += 48) {
        ctx.moveTo(x, FLOOR_Y);
        ctx.lineTo(x, H);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, FLOOR_Y + 0.5);
      ctx.lineTo(W, FLOOR_Y + 0.5);
      ctx.stroke();
    }

    function drawHoop(ctx, g) {
      const h = g.hoop;
      const bbX = h.x2;
      const bbTop = h.y - BB_H;
      const bbBot = h.y;

      // Backboard.
      ctx.fillStyle = 'rgba(226, 236, 252, 0.92)';
      ctx.fillRect(bbX, bbTop, BB_W, bbBot - bbTop);
      ctx.strokeStyle = 'rgba(120, 140, 170, 0.9)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bbX + 0.5, bbTop + 0.5, BB_W - 1, bbBot - bbTop - 1);
      // Square target on the backboard.
      ctx.strokeStyle = 'rgba(30, 40, 60, 0.8)';
      ctx.strokeRect(bbX + 1.5, h.y - 68, BB_W - 3, 32);

      // Net: short converging lines below the rim.
      const cx = (h.x1 + h.x2) / 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const N = 7;
      const topW = RIM_W - 8;
      for (let i = 0; i < N; i++) {
        const tx = h.x1 + 4 + (topW * i) / (N - 1);
        const bx = cx - 13 + (26 * i) / (N - 1);
        ctx.moveTo(tx, h.y + 2);
        ctx.lineTo(bx, h.y + 34);
      }
      ctx.stroke();

      // Rim.
      ctx.strokeStyle = '#ff7f24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(h.x1, h.y);
      ctx.lineTo(h.x2, h.y);
      ctx.stroke();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(h.x1, h.y, RIM_END_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(h.x2, h.y, RIM_END_R, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawPlayer(ctx, g) {
      const px = START_X;
      ctx.strokeStyle = '#3c4c6e';
      ctx.fillStyle = '#3c4c6e';
      ctx.lineCap = 'round';
      // Legs.
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(px, 396);
      ctx.lineTo(px - 10, FLOOR_Y);
      ctx.moveTo(px, 396);
      ctx.lineTo(px + 10, FLOOR_Y);
      ctx.stroke();
      // Torso.
      ctx.beginPath();
      ctx.moveTo(px, 396);
      ctx.lineTo(px, 366);
      ctx.stroke();
      // Head.
      ctx.beginPath();
      ctx.arc(px, 356, 9, 0, Math.PI * 2);
      ctx.fill();
      // Arms: hold the ball while ready/charging, follow through in flight.
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (g.phase === 'flying') {
        ctx.moveTo(px, 372);
        ctx.lineTo(px + 16, 350);
        ctx.moveTo(px, 374);
        ctx.lineTo(px + 11, 355);
      } else {
        ctx.moveTo(px, 372);
        ctx.lineTo(g.ball.x - 6, g.ball.y + 4);
        ctx.moveTo(px, 374);
        ctx.lineTo(g.ball.x + 2, g.ball.y + 8);
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    function drawBall(ctx, g) {
      const b = g.ball;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);
      ctx.fillStyle = '#f07c1f';
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      const grad = ctx.createRadialGradient(-3, -3, 2, 0, 0, b.r);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.15)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      // Seam lines: two arcs.
      ctx.strokeStyle = 'rgba(101, 47, 12, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-b.r, 0);
      ctx.quadraticCurveTo(0, -b.r * 0.62, b.r, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-b.r, 0);
      ctx.quadraticCurveTo(0, b.r * 0.62, b.r, 0);
      ctx.stroke();
      ctx.restore();
    }

    function drawPowerBar(ctx, g) {
      const x = START_X - 34;
      const yTop = 336;
      const yBot = FLOOR_Y;
      const w = 10;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(x, yTop, w, yBot - yTop);
      const frac = g.power / 100;
      const grad = ctx.createLinearGradient(0, yBot, 0, yTop);
      grad.addColorStop(0, '#3ddc68');
      grad.addColorStop(0.6, '#ffd23e');
      grad.addColorStop(1, '#ff4d5a');
      ctx.fillStyle = grad;
      const hgt = (yBot - yTop) * frac;
      ctx.fillRect(x, yBot - hgt, w, hgt);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, yTop + 0.5, w - 1, yBot - yTop - 1);
    }

    function drawAimPreview(ctx, g) {
      if (g.phase !== 'charging') return;
      const speed = 7 + g.power * 0.09;
      let x = START_X;
      let y = START_Y;
      let vx = Math.cos(g.aimAngle) * speed;
      let vy = Math.sin(g.aimAngle) * speed;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      for (let i = 0; i < 20; i++) {
        vy += GRAVITY;
        x += vx;
        y += vy;
        if (y > FLOOR_Y - 4) break;
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawPopup(ctx, g) {
      if (!g.popup) return;
      const p = g.popup;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 18));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(p.text, p.x, p.y - (55 - p.life) * 0.6);
      ctx.globalAlpha = 1;
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(5, 9, 20, 0.92)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 140, 40, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 12px ' + FONT;

      // Score.
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('score') + ' ' + g.score, 10, cy);

      // Shots remaining as ball glyphs.
      let sx = 130;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('shots'), sx, cy);
      sx += ctx.measureText(tk('shots')).width + 8;
      ctx.fillStyle = '#f07c1f';
      for (let i = 0; i < g.shotsLeft; i++) {
        ctx.beginPath();
        ctx.arc(sx + i * 13, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Streak and swish count on the right.
      const streakTxt = tk('streak') + ' ' + g.streak;
      const swishTxt = tk('swish') + ' ' + g.swishes;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(streakTxt, W - 10, cy);
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(swishTxt, W - 10 - ctx.measureText(streakTxt).width - 18, cy);
    }

    function blinkOn(g) {
      return Math.floor(g.frame / 30) % 2 === 0;
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f07c1f';
      ctx.font = 'bold 32px ' + FONT;
      ctx.fillText(tk('title').toUpperCase(), W / 2, 170);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px ' + FONT;
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        215,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          270,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.85)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillText(tk('gameOver'), W / 2, 150);
      ctx.font = '13px ' + FONT;
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('score') + ' ' + g.score, W / 2, 200);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('streak') + ' ' + g.bestStreak, W / 2, 228);
      const taken = TOTAL_SHOTS - g.shotsLeft;
      const acc = taken > 0 ? Math.round((g.made / taken) * 100) : 0;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('shots') + ' ' + g.made + '/' + taken + ' · ' + acc + '%', W / 2, 256);
      if (blinkOn(g)) {
        ctx.fillStyle = '#f07c1f';
        ctx.font = 'bold 13px ' + FONT;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          305,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      drawCourt(ctx);
      drawHoop(ctx, g);
      drawPlayer(ctx, g);
      drawAimPreview(ctx, g);
      drawBall(ctx, g);
      if (g.phase === 'charging') drawPowerBar(ctx, g);
      drawPopup(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon (inline SVG, mirrors icon.svg)
    // ------------------------------------------------------------------
    function BasketballIcon(props) {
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
          stroke: 'rgba(255, 140, 60, 0.45)',
          strokeWidth: 2,
        }),
        h('rect', { x: 54, y: 8, width: 4, height: 24, fill: '#e2ecfc' }),
        h('line', { x1: 36, y1: 26, x2: 54, y2: 26, stroke: '#ff7f24', strokeWidth: 3 }),
        h('circle', { cx: 36, cy: 26, r: 2.5, fill: '#ff9a3c' }),
        h('circle', { cx: 54, cy: 26, r: 2.5, fill: '#ff9a3c' }),
        h('path', {
          d: 'M38 27 L42 38 M45 27 L45 38 M52 27 L48 38',
          stroke: 'rgba(255, 255, 255, 0.7)',
          strokeWidth: 1,
          fill: 'none',
        }),
        h('circle', { cx: 20, cy: 44, r: 10, fill: '#f07c1f' }),
        h('path', { d: 'M10 44 Q20 38 30 44', stroke: '#8a4510', strokeWidth: 1.5, fill: 'none' }),
        h('path', { d: 'M10 44 Q20 50 30 44', stroke: '#8a4510', strokeWidth: 1.5, fill: 'none' }),
        h('line', { x1: 20, y1: 34, x2: 20, y2: 54, stroke: '#8a4510', strokeWidth: 1.5 }),
        h('circle', { cx: 17, cy: 40.5, r: 2, fill: 'rgba(255, 255, 255, 0.5)' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component
    // ------------------------------------------------------------------
    function BasketballGame(props) {
      const t = (props && props.t) || tk;
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + pointerId
      // tracking (input model unchanged).
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();
        let raf = 0;
        let scale = 1;
        let vw = 680;
        let vh = 480;

        const applySize = () => {
          const rect = canvas.parentElement.getBoundingClientRect();
          vw = rect.width || 680;
          vh = rect.height || 480;
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / W, ah / H);
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };

        const toLocal = (e) => ({
          x: (e.clientX - canvas.getBoundingClientRect().left) / scale,
          y: (e.clientY - canvas.getBoundingClientRect().top) / scale,
        });

        const ro = new ResizeObserver(applySize);
        ro.observe(canvas.parentElement);
        applySize();

        const onKeyDown = (e) => {
          if (e.code !== 'Space' && e.code !== 'Enter') return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          if (e.code === 'Space' && g.phase === 'ready') {
            g.phase = 'charging';
            g.power = 0;
          }
        };
        const onKeyUp = (e) => {
          if (e.code !== 'Space') return;
          e.preventDefault();
          if (g.state === 'playing' && g.phase === 'charging') releaseShot(g);
        };
        // Per-pointerId tracking: one finger charges/aims; extra
        // touches must not hijack the aim or release the shot.
        let aimPointerId = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          if (aimPointerId !== null) return;
          const p = toLocal(e);
          updateAim(g, p);
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          if (g.phase === 'ready') {
            aimPointerId = e.pointerId;
            g.phase = 'charging';
            g.power = 0;
          }
        };
        const onPointerMove = (e) => {
          e.preventDefault();
          if (aimPointerId === null || e.pointerId !== aimPointerId) return;
          updateAim(g, toLocal(e));
        };
        const onPointerUp = (e) => {
          e.preventDefault();
          if (aimPointerId === null || e.pointerId !== aimPointerId) return;
          aimPointerId = null;
          if (g.state === 'playing' && g.phase === 'charging') releaseShot(g);
        };
        const onPointerCancel = (e) => {
          e.preventDefault();
          if (aimPointerId === null || e.pointerId !== aimPointerId) return;
          aimPointerId = null;
          if (g.phase === 'charging') {
            g.phase = 'ready';
            g.power = 0;
          }
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        let last = performance.now();
        let acc = 0;
        const frame = (now) => {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerCancel);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
        };
      }, []);

      return h(
        'div',
        {
          ref: dev.rootRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            background: 'var(--color-bg-sunken, #0a0e1a)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--color-border, rgba(255,255,255,0.08))',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--color-text, #e8ecf4)',
                letterSpacing: '0.02em',
              },
            },
            t('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--color-text-muted, #8b93a7)',
                textAlign: 'right',
              },
            },
            t('controls'),
          ),
        ),
        h(
          'div',
          {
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
            'aria-label': t('title'),
            style: {
              touchAction: 'none',
              borderRadius: 4,
              background: '#000',
              cursor: 'crosshair',
            },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'basketball: dictionaries');
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 48,
              locale: NS,
              label: () => t('panel.label'),
            },
            BasketballIcon,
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
            BasketballGame,
          ),
        );
      },
    };
  },
});