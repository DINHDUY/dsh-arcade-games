// Billiards — a client panel plugin: a canvas potting game presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 109) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/billiards',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'billiards.panel';
    const PANEL_ID = 'billiards';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share one key set.
    const DICTS = {
      en: {
        'panel.label': 'Billiards',
        title: 'Billiards',
        controls:
          'Aim: drag or arrow keys · Power: drag or up/down · Shoot: release or Enter · Restart: R',
        controlsTouch:
          'Aim: drag · Power: drag · Shoot: release · Restart: tap',
        shots: 'SHOTS',
        ballsLeft: 'BALLS',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP OR PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '台球',
        title: '台球',
        controls:
          '瞄准：拖拽或方向键 · 力度：拖拽或上下键 · 击球：松开或回车 · 重开：R',
        controlsTouch:
          '瞄准：拖拽 · 力度：拖拽 · 击球：松开 · 重开：点按',
        shots: '剩余杆数',
        ballsLeft: '剩余球',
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
    // Touch / device detection. Drag-to-aim already works on touch;
    // these helpers only pick wording variants.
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
    // Table geometry and physics constants (logical canvas space).
    // ------------------------------------------------------------------
    const W = 760;
    const H = 480;
    const RAIL = 22;
    const FELT_L = RAIL;
    const FELT_T = RAIL;
    const FELT_R = W - RAIL;
    const FELT_B = H - RAIL;
    const MID_Y = H / 2;
    const HEAD_X = W / 4; // head string
    const FOOT_X = (W * 3) / 4; // rack apex spot
    const BALL_R = 11;
    const POCKET_R = 18;
    const MAX_SHOTS = 30;
    const FRICTION = 0.988; // rolling friction per 60Hz step
    const STOP_SPEED = 0.02;
    const BALL_RESTITUTION = 0.96;
    const CUSHION_RESTITUTION = 0.9;
    const MIN_SHOT = 4;
    const MAX_SHOT = 17;
    const MAX_DRAG = 150; // drag length (px) that maps to full power
    const STEP_MS = 1000 / 60;

    const COLORS = ['#e8a33d', '#2aa79b', '#8d5bd6', '#e05a7a'];

    const POCKETS = [
      { x: FELT_L, y: FELT_T },
      { x: W / 2, y: FELT_T },
      { x: FELT_R, y: FELT_T },
      { x: FELT_L, y: FELT_B },
      { x: W / 2, y: FELT_B },
      { x: FELT_R, y: FELT_B },
    ];

    // Sparse deterministic felt specks (seeded LCG so they never flicker).
    const SPECKS = (() => {
      let seed = 7;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const out = [];
      for (let i = 0; i < 150; i++) {
        out.push({
          x: FELT_L + 6 + rnd() * (FELT_R - FELT_L - 12),
          y: FELT_T + 6 + rnd() * (FELT_B - FELT_T - 12),
          r: 0.6 + rnd() * 1.2,
        });
      }
      return out;
    })();

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function rackBalls() {
      const balls = [];
      // Cue ball on the head spot.
      balls.push({
        x: HEAD_X, y: MID_Y, vx: 0, vy: 0,
        color: '#f5f2e8', stripe: false, cue: true,
        alive: true, potted: false, shrink: 0,
      });
      // Triangle rack of 10 balls, apex at the foot spot, pointing left.
      const sp = 23.5;
      for (let row = 0; row < 4; row++) {
        for (let j = 0; j <= row; j++) {
          balls.push({
            x: FOOT_X + row * sp * 0.87,
            y: MID_Y + (j - row / 2) * sp,
            vx: 0, vy: 0,
            color: COLORS[(row * 2 + j) % COLORS.length],
            stripe: (row + j) % 2 === 1,
            cue: false,
            alive: true, potted: false, shrink: 0,
          });
        }
      }
      return balls;
    }

    function createGame() {
      return {
        state: 'menu', // menu | playing | win | gameover
        phase: 'aim', // aim | rolling
        frame: 0,
        shots: 0,
        balls: rackBalls(),
        flashes: [],
        aim: {
          angle: 0, // radians; 0 points right, toward the rack
          power: 0.6,
          dragging: false,
          kb: false,
          dragLen: 0,
        },
      };
    }

    function startGame(g) {
      g.balls = rackBalls();
      g.flashes = [];
      g.shots = 0;
      g.state = 'playing';
      g.phase = 'aim';
      g.aim.angle = 0;
      g.aim.power = 0.6;
      g.aim.dragging = false;
      g.aim.kb = false;
      g.aim.dragLen = 0;
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function shoot(g) {
      if (g.state !== 'playing' || g.phase !== 'aim') return;
      const cue = g.balls[0];
      if (!cue.alive) return;
      const speed = MIN_SHOT + g.aim.power * (MAX_SHOT - MIN_SHOT);
      cue.vx = Math.cos(g.aim.angle) * speed;
      cue.vy = Math.sin(g.aim.angle) * speed;
      g.shots++;
      g.phase = 'rolling';
      g.aim.dragging = false;
    }

    function potBall(g, b, p) {
      b.alive = false;
      b.potted = true;
      b.shrink = 1;
      b.vx = 0;
      b.vy = 0;
      g.flashes.push({ x: p.x, y: p.y, t: 0 });
    }

    function allStopped(g) {
      for (const b of g.balls) {
        if (b.alive && (b.vx !== 0 || b.vy !== 0)) return false;
      }
      return true;
    }

    function respotCue(g) {
      const cue = g.balls[0];
      const occupied = (x, y) =>
        g.balls.some(
          (b) =>
            b !== cue && b.alive && Math.hypot(b.x - x, b.y - y) < BALL_R * 2 + 2,
        );
      let x = HEAD_X;
      let y = MID_Y;
      for (let k = 0; k < 40 && occupied(x, y); k++) {
        const rad = k === 0 ? 0 : 14 + (k - 1) * 3;
        const ang = k * 0.9;
        x = clamp(HEAD_X + Math.cos(ang) * rad, FELT_L + BALL_R + 2, FELT_R - BALL_R - 2);
        y = clamp(MID_Y + Math.sin(ang) * rad, FELT_T + BALL_R + 2, FELT_B - BALL_R - 2);
      }
      cue.alive = true;
      cue.potted = false;
      cue.shrink = 0;
      cue.x = x;
      cue.y = y;
      cue.vx = 0;
      cue.vy = 0;
    }

    function settleShot(g) {
      const cue = g.balls[0];
      if (cue.potted) respotCue(g); // scratch: cue resets, shot already counted
      const left = g.balls.filter((b) => !b.cue && b.alive).length;
      if (left === 0) {
        g.state = 'win';
        return;
      }
      if (g.shots >= MAX_SHOTS) {
        g.state = 'gameover';
        return;
      }
      g.phase = 'aim';
      g.aim.dragging = false;
    }

    function collideBalls(a, c) {
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = BALL_R * 2;
      if (d >= min) return;
      let nx;
      let ny;
      if (d < 0.0001) {
        nx = 1;
        ny = 0;
      } else {
        nx = dx / d;
        ny = dy / d;
      }
      const overlap = (min - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      c.x += nx * overlap;
      c.y += ny * overlap;
      const approach = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (approach <= 0) return;
      const j = ((1 + BALL_RESTITUTION) * approach) / 2; // equal masses
      a.vx -= j * nx;
      a.vy -= j * ny;
      c.vx += j * nx;
      c.vy += j * ny;
    }

    function update(g) {
      g.frame++;
      // Pocket flash rings and pot-shrink animations always run.
      g.flashes = g.flashes.filter((f) => ++f.t <= 22);
      for (const b of g.balls) {
        if (b.potted && b.shrink > 0) b.shrink = Math.max(0, b.shrink - 1 / 14);
      }
      if (g.state !== 'playing' || g.phase !== 'rolling') return;

      // Rolling friction + stop threshold.
      for (const b of g.balls) {
        if (!b.alive) continue;
        b.vx *= FRICTION;
        b.vy *= FRICTION;
        if (Math.hypot(b.vx, b.vy) < STOP_SPEED) {
          b.vx = 0;
          b.vy = 0;
        }
      }

      // Two half-speed substeps keep fast balls from tunneling.
      for (let s = 0; s < 2; s++) {
        for (const b of g.balls) {
          if (!b.alive) continue;
          b.x += b.vx / 2;
          b.y += b.vy / 2;
        }
        for (const b of g.balls) {
          if (!b.alive) continue;
          for (const p of POCKETS) {
            if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R) {
              potBall(g, b, p);
              break;
            }
          }
          if (!b.alive) continue;
          if (b.x < FELT_L + BALL_R) {
            b.x = FELT_L + BALL_R;
            b.vx = Math.abs(b.vx) * CUSHION_RESTITUTION;
          } else if (b.x > FELT_R - BALL_R) {
            b.x = FELT_R - BALL_R;
            b.vx = -Math.abs(b.vx) * CUSHION_RESTITUTION;
          }
          if (b.y < FELT_T + BALL_R) {
            b.y = FELT_T + BALL_R;
            b.vy = Math.abs(b.vy) * CUSHION_RESTITUTION;
          } else if (b.y > FELT_B - BALL_R) {
            b.y = FELT_B - BALL_R;
            b.vy = -Math.abs(b.vy) * CUSHION_RESTITUTION;
          }
        }
        for (let i = 0; i < g.balls.length; i++) {
          const a = g.balls[i];
          if (!a.alive) continue;
          for (let j = i + 1; j < g.balls.length; j++) {
            const c = g.balls[j];
            if (!c.alive) continue;
            collideBalls(a, c);
          }
        }
      }

      if (allStopped(g)) settleShot(g);
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawTable(ctx) {
      // Wood rail.
      rr(ctx, 0, 0, W, H, 18);
      ctx.fillStyle = '#6b4a2f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Felt.
      rr(ctx, FELT_L, FELT_T, FELT_R - FELT_L, FELT_B - FELT_T, 10);
      ctx.fillStyle = '#123524';
      ctx.fill();
      // Sparse darker specks.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
      for (const s of SPECKS) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Head string line + head/foot spots.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(HEAD_X, FELT_T + 2);
      ctx.lineTo(HEAD_X, FELT_B - 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (const sx of [HEAD_X, FOOT_X]) {
        ctx.beginPath();
        ctx.arc(sx, MID_Y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Pockets with highlighted rims.
      for (const p of POCKETS) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
        ctx.fillStyle = '#04060b';
        ctx.fill();
        ctx.strokeStyle = 'rgba(190, 160, 120, 0.40)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R + 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_R - 2, Math.PI * 0.9, Math.PI * 1.6);
        ctx.stroke();
      }
    }

    function drawFlashes(ctx, g) {
      for (const f of g.flashes) {
        const k = f.t / 22;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - k) * 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, POCKET_R + k * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawBall(ctx, b) {
      if (!b.alive && b.shrink <= 0.02) return;
      const r = b.alive ? BALL_R : BALL_R * b.shrink;
      const alpha = b.alive ? 1 : b.shrink;
      // Offset shadow.
      ctx.fillStyle = `rgba(0, 0, 0, ${0.32 * alpha})`;
      ctx.beginPath();
      ctx.ellipse(b.x + 3, b.y + 4, r * 1.05, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Body.
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fillStyle = b.stripe ? '#f2efe4' : b.color;
      ctx.fill();
      if (b.stripe) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x - r, b.y - r * 0.5, r * 2, r);
        ctx.restore();
      }
      // Highlight + rim.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(b.x - r * 0.35, b.y - r * 0.35, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function rayContact(g, cue) {
      const dx = Math.cos(g.aim.angle);
      const dy = Math.sin(g.aim.angle);
      let best = null;
      for (const b of g.balls) {
        if (!b.alive || b.cue) continue;
        const ox = b.x - cue.x;
        const oy = b.y - cue.y;
        const proj = ox * dx + oy * dy;
        if (proj <= 0) continue;
        const perp2 = ox * ox + oy * oy - proj * proj;
        const rad = BALL_R * 2;
        if (perp2 > rad * rad) continue;
        const t = proj - Math.sqrt(rad * rad - perp2);
        if (t > 0 && (best === null || t < best.t)) best = { t, ball: b };
      }
      let tw = Infinity;
      if (dx > 0) tw = Math.min(tw, (FELT_R - BALL_R - cue.x) / dx);
      if (dx < 0) tw = Math.min(tw, (FELT_L + BALL_R - cue.x) / dx);
      if (dy > 0) tw = Math.min(tw, (FELT_B - BALL_R - cue.y) / dy);
      if (dy < 0) tw = Math.min(tw, (FELT_T + BALL_R - cue.y) / dy);
      return { best, wallT: Math.max(0, tw === Infinity ? 0 : tw) };
    }

    function drawAim(ctx, g) {
      const cue = g.balls[0];
      if (!cue.alive) return;
      const dx = Math.cos(g.aim.angle);
      const dy = Math.sin(g.aim.angle);
      const { best, wallT } = rayContact(g, cue);
      const endT = best ? best.t : wallT;
      // Guide line from cue ball edge to the contact point.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cue.x + dx * (BALL_R + 2), cue.y + dy * (BALL_R + 2));
      ctx.lineTo(cue.x + dx * endT, cue.y + dy * endT);
      ctx.stroke();
      // Ghost circle at the projected first contact + target deflection tick.
      if (best) {
        const gx = cue.x + dx * best.t;
        const gy = cue.y + dy * best.t;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.arc(gx, gy, BALL_R, 0, Math.PI * 2);
        ctx.stroke();
        const tx = best.ball.x - gx;
        const ty = best.ball.y - gy;
        const tl = Math.hypot(tx, ty) || 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.moveTo(best.ball.x, best.ball.y);
        ctx.lineTo(best.ball.x + (tx / tl) * 30, best.ball.y + (ty / tl) * 30);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // Power meter arc near the cue ball.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cue.x, cue.y, BALL_R + 7, -Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = `hsl(${120 - 110 * g.aim.power}, 75%, 52%)`;
      ctx.beginPath();
      ctx.arc(cue.x, cue.y, BALL_R + 7, -Math.PI / 2, -Math.PI / 2 + g.aim.power * Math.PI * 1.5);
      ctx.stroke();
      // Tapered cue stick, pulled back with power.
      if (g.aim.dragging || g.aim.kb) {
        const tipDist = BALL_R + 6 + g.aim.power * 34;
        const tipX = cue.x - dx * tipDist;
        const tipY = cue.y - dy * tipDist;
        const buttX = cue.x - dx * (tipDist + 130);
        const buttY = cue.y - dy * (tipDist + 130);
        const px = -dy;
        const py = dx;
        const grad = ctx.createLinearGradient(tipX, tipY, buttX, buttY);
        grad.addColorStop(0, '#d9c9a8');
        grad.addColorStop(1, '#5f3d22');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tipX + px * 1.6, tipY + py * 1.6);
        ctx.lineTo(buttX + px * 4.5, buttY + py * 4.5);
        ctx.lineTo(buttX - px * 4.5, buttY - py * 4.5);
        ctx.lineTo(tipX - px * 1.6, tipY - py * 1.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8fc7e8';
        ctx.beginPath();
        ctx.arc(tipX, tipY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawHUD(ctx, g) {
      const shotsLeft = MAX_SHOTS - g.shots;
      const left = g.balls.filter((b) => !b.cue && b.alive).length;
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ead9b8';
      ctx.textAlign = 'right';
      ctx.fillText(tk('shots') + ' ' + shotsLeft, W / 2 - 26, 12);
      ctx.textAlign = 'left';
      ctx.fillText(tk('ballsLeft') + ' ' + left, W / 2 + 26, 12);
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function overlayPanel(ctx) {
      ctx.fillStyle = 'rgba(4, 8, 14, 0.8)';
      ctx.fillRect(FELT_L, FELT_T, FELT_R - FELT_L, FELT_B - FELT_T);
    }

    function drawOverlays(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        overlayPanel(ctx);
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(tk('title'), W / 2, MID_Y - 44);
        ctx.fillStyle = 'rgba(232, 238, 252, 0.75)';
        ctx.font = '12px sans-serif';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, MID_Y + 2);
        if (blinkOn(g)) {
          ctx.fillStyle = '#8bff5e';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, MID_Y + 48);
        }
      } else if (g.state === 'win') {
        overlayPanel(ctx);
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(tk('youWin'), W / 2, MID_Y - 50);
        ctx.fillStyle = '#e8eefc';
        ctx.font = '14px sans-serif';
        ctx.fillText(tk('shots') + ' ' + g.shots, W / 2, MID_Y - 8);
        if (blinkOn(g)) {
          ctx.fillStyle = '#8bff5e';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, MID_Y + 44);
        }
      } else if (g.state === 'gameover') {
        overlayPanel(ctx);
        ctx.fillStyle = '#ff5560';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(tk('gameOver'), W / 2, MID_Y - 30);
        if (blinkOn(g)) {
          ctx.fillStyle = '#8bff5e';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, MID_Y + 28);
        }
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      drawTable(ctx);
      drawFlashes(ctx, g);
      for (const b of g.balls) drawBall(ctx, b);
      if (g.state === 'playing' && g.phase === 'aim') drawAim(ctx, g);
      if (g.state === 'playing') drawHUD(ctx, g);
      drawOverlays(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon (inline SVG, no external assets).
    // ------------------------------------------------------------------
    function BilliardsIcon(props) {
      const size = props.size || 24;
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: size,
          height: size,
          'aria-hidden': true,
          focusable: false,
        },
        h('rect', {
          x: 2, y: 2, width: 60, height: 60, rx: 10,
          fill: '#0b1020', stroke: 'rgba(110, 200, 160, 0.45)', 'stroke-width': 2,
        }),
        h('rect', {
          x: 8, y: 26, width: 48, height: 30, rx: 7,
          fill: '#123524', stroke: '#6b4a2f', 'stroke-width': 3,
        }),
        h('circle', {
          cx: 49, cy: 33, r: 6,
          fill: '#04060b', stroke: 'rgba(255, 255, 255, 0.25)', 'stroke-width': 1.5,
        }),
        h('clipPath', { id: 'billiardsIconStripe' },
          h('circle', { cx: 37, cy: 41, r: 6 })),
        h('circle', { cx: 37, cy: 41, r: 6, fill: '#f2efe4' }),
        h('rect', {
          x: 31, y: 38.4, width: 12, height: 5.2, fill: '#e8a33d',
          clipPath: 'url(#billiardsIconStripe)',
        }),
        h('circle', { cx: 19, cy: 45, r: 5.5, fill: '#f5f2e8' }),
        h('circle', { cx: 17, cy: 43, r: 1.5, fill: 'rgba(255, 255, 255, 0.85)' }),
      );
    }

    // ------------------------------------------------------------------
    // Main-area panel.
    // ------------------------------------------------------------------
    function BilliardsGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const g = createGame();
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let dpr = 1;
        let vw = wrap.clientWidth || W + 16;
        let vh = wrap.clientHeight || H + 16;

        const applySize = () => {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          const rw = wrap.clientWidth;
          const rh = wrap.clientHeight;
          vw = rw > 0 ? rw : W + 16;
          vh = rh > 0 ? rh : H + 16;
          canvas.width = Math.max(1, Math.round(vw * dpr));
          canvas.height = Math.max(1, Math.round(vh * dpr));
          canvas.style.width = vw + 'px';
          canvas.style.height = vh + 'px';
        };
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        const toLocal = (e) => {
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
          return {
            x: ((e.clientX - rect.left) * W) / rect.width,
            y: ((e.clientY - rect.top) * H) / rect.height,
          };
        };

        const applyDrag = (p) => {
          const cue = g.balls[0];
          const dx = p.x - cue.x;
          const dy = p.y - cue.y;
          const len = Math.hypot(dx, dy);
          g.aim.dragLen = len;
          if (len > 4) g.aim.angle = Math.atan2(dy, dx) + Math.PI; // slingshot
          g.aim.power = Math.min(1, len / MAX_DRAG);
          g.aim.kb = false;
        };

        const onPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'win' || g.state === 'gameover') {
            e.preventDefault();
            startGame(g); // Tap anywhere starts/restarts (touch parity with Enter/Space).
            return;
          }
          if (g.state !== 'playing' || g.phase !== 'aim') return;
          if (!g.balls[0].alive) return;
          e.preventDefault();
          g.aim.dragging = true;
          applyDrag(toLocal(e));
        };
        const onPointerMove = (e) => {
          if (!g.aim.dragging) return;
          applyDrag(toLocal(e));
        };
        const onPointerUp = () => {
          if (!g.aim.dragging) return;
          const len = g.aim.dragLen;
          g.aim.dragging = false;
          if (len >= 10) shoot(g);
        };

        const onKeyDown = (e) => {
          const code = e.code;
          const handled =
            code === 'ArrowLeft' || code === 'ArrowRight' ||
            code === 'ArrowUp' || code === 'ArrowDown' ||
            code === 'Enter' || code === 'Space' || code === 'KeyR';
          if (!handled) return;
          e.preventDefault();
          if (code === 'KeyR') {
            if (!e.repeat) startGame(g);
            return;
          }
          if (code === 'Enter' || code === 'Space') {
            if (e.repeat) return;
            if (g.state === 'menu' || g.state === 'win' || g.state === 'gameover') {
              startGame(g);
            } else if (g.state === 'playing' && g.phase === 'aim') {
              shoot(g);
            }
            return;
          }
          if (g.state !== 'playing' || g.phase !== 'aim') return;
          if (code === 'ArrowLeft') g.aim.angle -= 0.0075;
          else if (code === 'ArrowRight') g.aim.angle += 0.0075;
          else if (code === 'ArrowUp') g.aim.power = Math.min(1, g.aim.power + 0.03);
          else if (code === 'ArrowDown') g.aim.power = Math.max(0.05, g.aim.power - 0.03);
          g.aim.kb = true;
          g.aim.dragging = false;
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('keydown', onKeyDown);

        const frame = (now) => {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP_MS && steps < 5) {
            update(g);
            acc -= STEP_MS;
            steps++;
          }
          if (steps === 5) acc = 0;
          const scale = Math.min(vw / W, vh / H);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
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
            background: 'var(--dsw-alias-bg-layer-1)',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
            },
          },
          h('span', { style: { fontWeight: 700, fontSize: 15 } }, tk('panel.label')),
          h(
            'span',
            {
              style: {
                fontSize: 11,
                color: 'var(--dsw-alias-label-secondary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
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
              borderRadius: 10,
              touchAction: 'none',
              cursor: 'crosshair',
              boxShadow: '0 8px 30px rgba(0, 0, 0, 0.35)',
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
          'billiards: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 109,
              locale: NS,
              label: () => t('panel.label'),
            },
            BilliardsIcon,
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
            BilliardsGame,
          ),
        );
      },
    };
  },
});