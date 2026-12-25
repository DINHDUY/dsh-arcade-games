// Paper Toss — a client panel plugin: a canvas slingshot arcade game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 105) plus a main panel page.
window.__ModuleLoader__.load({
  id: '@local/paper-toss',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'paper-toss.panel';
    const PANEL_ID = 'paper-toss';

    // Locale dictionaries for the two built-in locales with identical key
    // sets. The browser locale package falls back to `en` when missing.
    const DICTS = {
      en: {
        'panel.label': 'Paper Toss',
        title: 'Paper Toss',
        controls: 'Drag back from the ball, release to throw · R restarts',
        controlsTouch: 'Drag back from the ball, release to throw · Tap to restart',
        score: 'SCORE',
        throws: 'THROWS',
        dragHint: 'Drag back from the ball, then release!',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP OR PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '纸团投掷',
        title: '纸团投掷',
        controls: '按住纸团向后拖拽，松开投掷 · R 键重开',
        controlsTouch: '按住纸团向后拖拽，松开投掷 · 点按重开',
        score: '得分',
        throws: '剩余',
        dragHint: '按住纸团向后拖拽，松开即投掷！',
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
    // Touch support: the slingshot drag already works via the
    // pointerdown/touchstart handlers; the wave adds tap-anywhere
    // start on the menu/over overlays plus wording variants.
    // Auto-detected via ontouchstart / maxTouchPoints / (pointer:
    // coarse), re-checked on resize / orientation changes.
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
    // Scene geometry. Logical canvas 640x640, letterboxed into the panel.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 640;
    const FLOOR_Y = 560;
    const DESK = { x: 20, w: 170, top: 470, thick: 14 };
    const BALL_R = 11;
    const BALL_HOME = { x: DESK.x + DESK.w / 2 + 5, y: DESK.top - BALL_R };

    // Throws per game; you need 6 to win.
    const TOTAL_THROWS = 10;
    const WIN_SCORE = 6;

    // Physics tuning (units: px, frames at 60 Hz).
    const GRAVITY = 0.32;
    const AIR_DRAG = 0.996;
    const AIM_K = 0.13; // drag px -> velocity px/frame
    const MAX_SPEED = 17;
    const MIN_DRAG = 8; // smaller drags cancel the throw

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function newBin() {
      // Bin distance and height vary per throw.
      const binX = W * (0.6 + 0.25 * Math.random());
      const binH = 70 + Math.random() * 70; // mouth height above the floor
      return {
        x: binX,
        mouthY: FLOOR_Y - binH,
        mouthHalf: 34, // rim centers sit at ±mouthHalf
        innerHalf: 22, // scoring half-width
        rimR: 4,
      };
    }

    function createGame() {
      const g = {
        state: 'menu', // menu | play | over
        frame: 0,
        score: 0,
        throwsLeft: TOTAL_THROWS,
        throwsTaken: 0,
        bin: newBin(),
        wind: 0, // constant sideways gust acceleration this throw
        ball: { x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0, spin: 0, phase: 'rest' }, // rest | flying | sunk | missed
        missTimer: 0,
        aiming: false,
        aim: { x: 0, y: 0 }, // current pointer position while aiming
        confetti: [],
        flash: 0,
        pressed: { start: false },
      };
      return g;
    }

    function startGame(g) {
      g.state = 'play';
      g.score = 0;
      g.throwsLeft = TOTAL_THROWS;
      g.throwsTaken = 0;
      g.confetti = [];
      g.flash = 0;
      g.ball = { x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0, spin: 0, phase: 'rest' };
      g.bin = newBin();
      g.wind = 0;
      g.aiming = false;
      g.missTimer = 0;
    }

    function nextThrow(g) {
      g.ball = { x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0, spin: 0, phase: 'rest' };
      g.bin = newBin();
      g.wind = 0;
      g.aiming = false;
      g.missTimer = 0;
    }

    function endThrow(g) {
      if (g.throwsLeft <= 0) {
        g.state = 'over';
        return;
      }
      nextThrow(g);
    }

    function launch(g) {
      const b = g.ball;
      // Slingshot: velocity points from the drag point back to the ball.
      let vx = (b.x - g.aim.x) * AIM_K;
      let vy = (b.y - g.aim.y) * AIM_K;
      const sp = Math.hypot(vx, vy);
      if (sp < 0.001) return;
      if (sp > MAX_SPEED) {
        vx = (vx / sp) * MAX_SPEED;
        vy = (vy / sp) * MAX_SPEED;
      }
      b.vx = vx;
      b.vy = vy;
      b.phase = 'flying';
      g.wind = (Math.random() * 2 - 1) * 0.05;
      g.throwsLeft--;
      g.throwsTaken++;
      g.aiming = false;
    }

    function spawnConfetti(g, x, y) {
      const colors = ['#ffd23e', '#7ec8ff', '#8bff5e', '#ff8fb0', '#f2f4f8'];
      for (let i = 0; i < 32; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 3.5;
        g.confetti.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 2.5,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.4,
          life: 45 + Math.random() * 25,
          color: colors[i % colors.length],
        });
      }
      g.flash = 10; // "swish" flash
    }

    function stepBall(g) {
      const b = g.ball;
      const bin = g.bin;
      if (b.phase === 'flying') {
        // Occasional random gust impulse on top of the steady wind.
        if (Math.random() < 0.02) b.vx += (Math.random() * 2 - 1) * 0.8;
        b.vx += g.wind;
        b.vy += GRAVITY;
        b.vx *= AIR_DRAG;
        b.vy *= AIR_DRAG;
        b.x += b.vx;
        b.y += b.vy;
        b.spin += b.vx * 0.06 + 0.02;

        // Rim collisions: reflect off the two rim circles.
        for (const side of [-1, 1]) {
          const rx = bin.x + side * bin.mouthHalf;
          const ry = bin.mouthY;
          const dx = b.x - rx;
          const dy = b.y - ry;
          const dist = Math.hypot(dx, dy);
          const min = BALL_R + bin.rimR;
          if (dist > 0 && dist < min) {
            const nx = dx / dist;
            const ny = dy / dist;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 2 * dot * nx;
              b.vy -= 2 * dot * ny;
              b.vx *= 0.55;
              b.vy *= 0.55;
            }
            b.x = rx + nx * min;
            b.y = ry + ny * min;
          }
        }

        // Scoring: crossing the mouth plane inside the opening, downward.
        if (
          b.vy > 0 &&
          b.y >= bin.mouthY - 4 &&
          b.y <= bin.mouthY + 16 &&
          Math.abs(b.x - bin.x) <= bin.innerHalf
        ) {
          b.phase = 'sunk';
          g.score++;
          spawnConfetti(g, bin.x, bin.mouthY - 6);
          return;
        }

        // Walls and floor = miss.
        if (b.x - BALL_R <= 0 || b.x + BALL_R >= W || b.y + BALL_R >= FLOOR_Y) {
          b.phase = 'missed';
          b.x = Math.min(Math.max(b.x, BALL_R + 2), W - BALL_R - 2);
          b.y = Math.min(b.y, FLOOR_Y - BALL_R);
          b.vx = 0;
          b.vy = 0;
          g.missTimer = 28;
          return;
        }
        // Flown far off-screen.
        if (b.y > H + 60 || b.x < -60 || b.x > W + 60) {
          b.phase = 'missed';
          g.missTimer = 8;
        }
      } else if (b.phase === 'sunk') {
        // Drop into the bin, then end the throw.
        b.y += 3;
        b.x += (bin.x - b.x) * 0.3;
        if (b.y > bin.mouthY + 34) endThrow(g);
      } else if (b.phase === 'missed') {
        g.missTimer--;
        if (g.missTimer <= 0) endThrow(g);
      }
    }

    function updateConfetti(g) {
      for (let i = g.confetti.length - 1; i >= 0; i--) {
        const p = g.confetti[i];
        p.vy += 0.12;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life--;
        if (p.life <= 0 || p.y > H + 20) g.confetti.splice(i, 1);
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'menu' || g.state === 'over') {
        if (g.pressed.start) startGame(g);
      } else if (g.state === 'play') {
        stepBall(g);
      }
      updateConfetti(g);
      if (g.flash > 0) g.flash--;
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawOffice(ctx, g) {
      // Warm office wall gradient.
      const grad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
      grad.addColorStop(0, '#2a2e3d');
      grad.addColorStop(1, '#1d2029');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, FLOOR_Y);
      // Window with dusk sky and frame.
      const wx = 390;
      const wy = 70;
      const ww = 190;
      const wh = 150;
      const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
      sky.addColorStop(0, '#3b4a6b');
      sky.addColorStop(1, '#5d4a63');
      ctx.fillStyle = sky;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(255, 210, 140, 0.18)';
      ctx.fillRect(wx + ww - 56, wy + wh - 46, 26, 26);
      ctx.strokeStyle = '#454b5e';
      ctx.lineWidth = 6;
      ctx.strokeRect(wx - 3, wy - 3, ww + 6, wh + 6);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2);
      ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
      // Floor.
      ctx.fillStyle = '#232733';
      ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, FLOOR_Y + 0.5);
      ctx.lineTo(W, FLOOR_Y + 0.5);
      ctx.stroke();
      // Desk (wood) at bottom-left.
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(DESK.x, DESK.top, DESK.w, DESK.thick);
      ctx.fillStyle = '#57391f';
      ctx.fillRect(DESK.x + 8, DESK.top + DESK.thick, 10, FLOOR_Y - DESK.top - DESK.thick);
      ctx.fillRect(DESK.x + DESK.w - 18, DESK.top + DESK.thick, 10, FLOOR_Y - DESK.top - DESK.thick);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(DESK.x, DESK.top, DESK.w, 3);
    }

    function drawBin(ctx, g) {
      const bin = g.bin;
      const topW = bin.mouthHalf + bin.rimR;
      const botW = 24;
      const bodyY = FLOOR_Y;
      // Trapezoid body.
      ctx.fillStyle = '#6f7889';
      ctx.beginPath();
      ctx.moveTo(bin.x - topW, bin.mouthY);
      ctx.lineTo(bin.x + topW, bin.mouthY);
      ctx.lineTo(bin.x + botW, bodyY);
      ctx.lineTo(bin.x - botW, bodyY);
      ctx.closePath();
      ctx.fill();
      // Vertical ribbing.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 2;
      for (const t of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(bin.x + t * topW * 0.9, bin.mouthY + 6);
        ctx.lineTo(bin.x + t * botW * 0.9, bodyY - 4);
        ctx.stroke();
      }
      // Mouth ellipse (dark opening) + rim highlight.
      ctx.fillStyle = '#2b303c';
      ctx.beginPath();
      ctx.ellipse(bin.x, bin.mouthY, topW, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#aab3c4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(bin.x, bin.mouthY, topW, 8, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      // Wind/gust indicator: animated wavy lines beside the bin.
      const strength = Math.min(1, Math.abs(g.wind) * 14 + 0.25);
      const dir = g.wind >= 0 ? 1 : -1;
      ctx.strokeStyle = 'rgba(160, 200, 255, ' + (0.10 + 0.12 * strength).toFixed(3) + ')';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = bin.mouthY - 26 + i * 14;
        const phase = g.frame * 0.08 + i * 1.7;
        const drift = Math.sin(phase) * 6 * dir;
        const x0 = bin.x - dir * (topW + 46) + drift;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.bezierCurveTo(x0 + dir * 12, y - 4, x0 + dir * 22, y + 4, x0 + dir * 34, y);
        ctx.stroke();
      }
    }

    function drawShadow(ctx, g) {
      const b = g.ball;
      if (b.phase === 'rest' && b.y >= BALL_HOME.y - 1) {
        // Shadow under the ball on the desk.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
        ctx.beginPath();
        ctx.ellipse(b.x, DESK.top + 3, BALL_R * 0.9, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      // Shadow on the floor, scaling (and fading) with height.
      const hFrac = Math.max(0, Math.min(1, (FLOOR_Y - b.y) / 420));
      const r = BALL_R * (1.15 - hFrac * 0.55);
      ctx.fillStyle = 'rgba(0, 0, 0, ' + (0.32 * (1 - hFrac * 0.6)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(b.x, FLOOR_Y + 4, r, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawBall(ctx, g) {
      const b = g.ball;
      if (b.phase === 'sunk' && b.y > g.bin.mouthY + 10) return; // inside the bin
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);
      // Crumpled paper ball.
      ctx.fillStyle = '#f2f4f8';
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      // Crease lines that rotate with the spin.
      ctx.strokeStyle = '#b8bfcc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-BALL_R * 0.7, -BALL_R * 0.25);
      ctx.lineTo(-BALL_R * 0.1, BALL_R * 0.15);
      ctx.lineTo(BALL_R * 0.45, -BALL_R * 0.4);
      ctx.moveTo(-BALL_R * 0.35, BALL_R * 0.6);
      ctx.lineTo(BALL_R * 0.15, BALL_R * 0.35);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.beginPath();
      ctx.arc(-BALL_R * 0.35, -BALL_R * 0.4, BALL_R * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Dotted trajectory preview + power arc while aiming.
    function drawAim(ctx, g) {
      const b = g.ball;
      let vx = (b.x - g.aim.x) * AIM_K;
      let vy = (b.y - g.aim.y) * AIM_K;
      const sp = Math.hypot(vx, vy);
      if (sp < 0.001) return;
      const power = Math.min(1, sp / MAX_SPEED);
      if (sp > MAX_SPEED) {
        vx = (vx / sp) * MAX_SPEED;
        vy = (vy / sp) * MAX_SPEED;
      }
      // Simulated arc (same physics as the flight, wind included).
      let px = b.x;
      let py = b.y;
      let tvx = vx;
      let tvy = vy;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      for (let i = 0; i < 12; i++) {
        for (let k = 0; k < 3; k++) {
          tvx += g.wind;
          tvy += GRAVITY;
          tvx *= AIR_DRAG;
          tvy *= AIR_DRAG;
          px += tvx;
          py += tvy;
        }
        if (py > FLOOR_Y || px < 0 || px > W) break;
        ctx.globalAlpha = 0.65 - i * 0.045;
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Power arc around the ball, sweeping with drag power.
      ctx.strokeStyle = power > 0.85 ? '#ff8f5e' : '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R + 8, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 1.5);
      ctx.stroke();
      // Elastic band from ball toward the drag point.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(g.aim.x, g.aim.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawConfetti(ctx, g) {
      for (const p of g.confetti) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life / 20);
        ctx.fillStyle = p.color;
        ctx.fillRect(-3, -2, 6, 4);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('score') + ' ' + g.score + ' / ' + TOTAL_THROWS, 12, 12);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('throws') + ' ' + g.throwsLeft, 12, 32);
    }

    function drawDragHint(ctx, g) {
      const b = g.ball;
      if (g.state !== 'play' || g.throwsTaken > 0 || b.phase !== 'rest' || g.aiming) return;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillStyle = 'rgba(255, 210, 62, ' + (0.6 + 0.4 * Math.sin(g.frame * 0.1)).toFixed(3) + ')';
      ctx.fillText(tk('dragHint'), b.x + 30, b.y + 24);
    }

    function drawOverlay(ctx, g, title, titleColor) {
      ctx.fillStyle = 'rgba(10, 14, 26, 0.8)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = titleColor;
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk(title).toUpperCase(), W / 2, 250);
      ctx.fillStyle = '#e8eefc';
      ctx.font = '16px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + g.score + ' / ' + TOTAL_THROWS, W / 2, 305);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 370);
      }
    }

    function draw(ctx, g) {
      drawOffice(ctx, g);
      drawBin(ctx, g);
      drawShadow(ctx, g);
      drawBall(ctx, g);
      if (g.aiming && g.ball.phase === 'rest') drawAim(ctx, g);
      drawConfetti(ctx, g);
      if (g.flash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (g.flash / 10 * 0.35).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (g.state === 'play') {
        drawHUD(ctx, g);
        drawDragHint(ctx, g);
      } else if (g.state === 'menu') {
        ctx.fillStyle = 'rgba(10, 14, 26, 0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 30px "Courier New", Courier, monospace';
        ctx.fillText(tk('title').toUpperCase(), W / 2, 230);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '12px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, 280);
        ctx.fillText(tk('score') + ' ' + WIN_SCORE + ' / ' + TOTAL_THROWS + ' → ' + tk('youWin'), W / 2, 305);
        if (blinkOn(g)) {
          ctx.fillStyle = '#8bff5e';
          ctx.font = 'bold 14px "Courier New", Courier, monospace';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 360);
        }
      } else if (g.state === 'over') {
        if (g.score >= WIN_SCORE) drawOverlay(ctx, g, 'youWin', '#8bff5e');
        else drawOverlay(ctx, g, 'gameOver', '#ff5560');
      }
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a paper ball arcing into a bin.
    // ------------------------------------------------------------------
    function PaperTossIcon(props) {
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
          stroke: 'rgba(140, 170, 230, 0.35)',
          strokeWidth: 2,
        }),
        // Trash bin: gray trapezoid with elliptical mouth.
        h('path', { d: 'M40 34 L56 34 L53 54 L43 54 Z', fill: '#8a93a6' }),
        h('ellipse', { cx: 48, cy: 34, rx: 8, ry: 3, fill: '#565e70' }),
        h('ellipse', {
          cx: 48,
          cy: 33.4,
          rx: 8,
          ry: 3,
          fill: 'none',
          stroke: '#c7cede',
          strokeWidth: 1.4,
        }),
        // Arcing dotted trajectory.
        h('path', {
          d: 'M12 44 Q22 14 44 28',
          fill: 'none',
          stroke: 'rgba(255, 255, 255, 0.55)',
          strokeWidth: 2,
          strokeDasharray: '1.5 4.5',
          strokeLinecap: 'round',
        }),
        // Crumpled paper ball with crease lines.
        h('circle', { cx: 13, cy: 45, r: 6, fill: '#f2f4f8' }),
        h('path', {
          d: 'M9.5 43 L13 45.5 L16 42.5 M11 48 L14 46.5',
          stroke: '#b8bfcc',
          strokeWidth: 1.2,
          fill: 'none',
          strokeLinecap: 'round',
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function PaperTossGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const dev = useDeviceInfo(wrapRef);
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

        // Map a pointer event to logical canvas coordinates.
        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
            y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
          };
        }

        // Pointer input: press on/near the ball, drag back (slingshot),
        // release to throw. Touch dragging is kept gesture-free.
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'play') {
            // Tap anywhere starts/restarts from the menu/over
            // overlays (all pointer types).
            g.pressed.start = true;
            return;
          }
          if (g.ball.phase !== 'rest') return;
          const p = toLogical(e);
          if (Math.hypot(p.x - g.ball.x, p.y - g.ball.y) < 52) {
            g.aiming = true;
            g.aim = p;
          }
        };
        const onPointerMove = (e) => {
          if (!g.aiming) return;
          e.preventDefault();
          g.aim = toLogical(e);
        };
        const onPointerUp = (e) => {
          if (!g.aiming) return;
          e.preventDefault();
          g.aim = toLogical(e);
          const drag = Math.hypot(g.ball.x - g.aim.x, g.ball.y - g.aim.y);
          if (drag >= MIN_DRAG) launch(g);
          else g.aiming = false;
        };

        // Keyboard input: Enter/Space start and restart, R restarts
        // anytime. All game keys are preventDefault'ed.
        const GAME_KEYS = new Set(['Enter', 'Space', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') startGame(g);
          else g.pressed.start = true;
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
          vw = W + 16;
          vh = H + 16;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('touchstart', onPointerDown, { passive: false });
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('touchstart', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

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
            touchUIFlag ? tk('controlsTouch') : t('controls'),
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
          'paper-toss: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 105,
              locale: NS,
              label: () => t('panel.label'),
            },
            PaperTossIcon,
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
            PaperTossGame,
          ),
        );
      },
    };
  },
});