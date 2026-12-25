// Air Hockey — a client panel plugin: a canvas air-hockey duel presented
// as a native Harness Web UI panel. Everything (game loop, rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 108) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/air-hockey',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'air-hockey.panel';
    const PANEL_ID = 'air-hockey';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Air Hockey',
        title: 'Air Hockey',
        controls: 'Move: mouse / touch · Start: Enter · Restart: R',
        controlsTouch: 'Move: drag · Start: tap · Restart: tap',
        goal: 'GOAL!',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP OR PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '气垫球',
        title: '气垫球',
        controls: '移动：鼠标 / 触摸 · 开始：回车 · 重开：R',
        controlsTouch: '移动：拖动 · 开始：点按 · 重开：点按',
        goal: '进球！',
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
    // Touch / device detection. The mallet already follows touch drags;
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
    // Table geometry. A 560x720 logical vertical rink: a 16px wood frame
    // surrounds light ice, with 160px goal mouths centred on the top and
    // bottom edges. You defend the bottom, the AI defends the top.
    // ------------------------------------------------------------------
    const W = 560;
    const H = 720;
    const FR = 16; // wood frame thickness
    const GOAL_W = 160;
    const MOUTH_L = (W - GOAL_W) / 2; // 200
    const MOUTH_R = (W + GOAL_W) / 2; // 360
    const PUCK_R = 14;
    const MALLET_R = 26;

    // Puck physics.
    const FRICTION = 0.995; // per-frame glide damping
    const REST = 0.98; // wall restitution
    const PADDLE_REST = 0.92; // mallet bounce restitution
    const MAX_PUCK = 16; // speed cap in logical px per tick
    const AI_SPEED = 5.2; // AI mallet max travel per tick
    const WIN_SCORE = 7;
    const STEP = 1000 / 60; // fixed 60 Hz simulation step

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    // Deterministic ice speckle so the texture is stable across frames.
    const SPECKLES = (() => {
      let seed = 20261214;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const out = [];
      for (let i = 0; i < 110; i++) {
        out.push({
          x: FR + 8 + rnd() * (W - 2 * FR - 16),
          y: FR + 8 + rnd() * (H - 2 * FR - 16),
          r: 0.6 + rnd() * 1.3,
          a: 0.05 + rnd() * 0.09,
        });
      }
      return out;
    })();

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // menu | playing | goal | over
        frame: 0,
        scoreP: 0,
        scoreA: 0,
        winner: null, // null | 'you' | 'ai'
        lastGoal: null, // 'you' | 'ai' — who scored the last goal
        conceded: 'player', // which side the puck heads toward after a goal
        flashTimer: 0,
        puck: { x: W / 2, y: H / 2, vx: 0, vy: 0, r: PUCK_R },
        trail: [],
        player: { x: W / 2, y: H - 120, vx: 0, vy: 0, r: MALLET_R },
        ai: {
          x: W / 2,
          y: 110,
          vx: 0,
          vy: 0,
          r: MALLET_R,
          tx: W / 2,
          ty: 110,
          tick: 0,
        },
        pointer: { x: W / 2, y: H - 120, active: false },
      };
    }

    function resetPuck(g, toward) {
      const puck = g.puck;
      puck.x = W / 2;
      puck.y = H / 2;
      puck.vx = (Math.random() * 2 - 1) * 1.5;
      puck.vy = toward === 'up' ? -4.5 : 4.5;
      g.trail = [];
    }

    function startMatch(g) {
      g.scoreP = 0;
      g.scoreA = 0;
      g.winner = null;
      g.lastGoal = null;
      g.flashTimer = 0;
      g.ai.x = W / 2;
      g.ai.y = 110;
      g.ai.vx = 0;
      g.ai.vy = 0;
      g.ai.tx = W / 2;
      g.ai.ty = 110;
      g.ai.tick = 0;
      resetPuck(g, Math.random() < 0.5 ? 'up' : 'down');
      g.state = 'playing';
    }

    function scoreGoal(g, side) {
      if (side === 'you') g.scoreP++;
      else g.scoreA++;
      g.lastGoal = side;
      // The puck is served toward the side that just conceded.
      g.conceded = side === 'you' ? 'ai' : 'player';
      g.flashTimer = 900;
      g.trail = [];
      if (g.scoreP >= WIN_SCORE) g.winner = 'you';
      else if (g.scoreA >= WIN_SCORE) g.winner = 'ai';
      g.state = 'goal';
    }

    function capSpeed(puck) {
      const sp = Math.hypot(puck.vx, puck.vy);
      if (sp > MAX_PUCK) {
        const k = MAX_PUCK / sp;
        puck.vx *= k;
        puck.vy *= k;
      }
    }

    // Circle-circle elastic impulse; the mallet's own velocity adds to
    // the puck so a hard swipe sends it flying.
    function collide(pad, puck) {
      const dx = puck.x - pad.x;
      const dy = puck.y - pad.y;
      const rr = pad.r + puck.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      const d = Math.sqrt(d2) || 0.001;
      const nx = dx / d;
      const ny = dy / d;
      // Depenetrate along the contact normal.
      puck.x = pad.x + nx * (rr + 0.5);
      puck.y = pad.y + ny * (rr + 0.5);
      const rvx = puck.vx - pad.vx;
      const rvy = puck.vy - pad.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const j = -(1 + PADDLE_REST) * vn;
        puck.vx += j * nx;
        puck.vy += j * ny;
      }
      // Momentum transfer from the mallet's motion.
      puck.vx += pad.vx * 0.35;
      puck.vy += pad.vy * 0.35;
      capSpeed(puck);
    }

    function stepPlayer(g) {
      const p = g.player;
      const ptr = g.pointer;
      const minX = FR + p.r;
      const maxX = W - FR - p.r;
      const minY = H / 2 + 4; // stay in the bottom half
      const maxY = H - FR - p.r;
      if (ptr.active) {
        const tx = clamp(ptr.x, minX, maxX);
        const ty = clamp(ptr.y, minY, maxY);
        // Velocity is whatever the pointer demanded this tick; on
        // release that velocity carries the mallet onward.
        p.vx = tx - p.x;
        p.vy = ty - p.y;
        p.x = tx;
        p.y = ty;
      } else {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.9;
        p.vy *= 0.9;
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
        if (Math.abs(p.vy) < 0.05) p.vy = 0;
        p.x = clamp(p.x, minX, maxX);
        p.y = clamp(p.y, minY, maxY);
      }
    }

    function stepAI(g) {
      const a = g.ai;
      const puck = g.puck;
      a.tick++;
      // Reaction lag: the AI re-plans every 7 ticks, not every tick.
      if (a.tick % 7 === 0) {
        const inAiHalf = puck.y < H * 0.52;
        const incoming = puck.vy < -1.5;
        if (inAiHalf || (incoming && puck.y < H * 0.65)) {
          // Commit to the attack: line up behind the puck and drive it
          // toward the player's goal.
          a.tx = clamp(
            puck.x + puck.vx * 3,
            FR + a.r,
            W - FR - a.r,
          );
          a.ty = clamp(puck.y - (a.r + puck.r) * 0.6, FR + a.r, H / 2 - 4);
          if (Math.random() < 0.25) {
            // Occasionally go for the straight shove.
            a.tx = clamp(puck.x, FR + a.r, W - FR - a.r);
            a.ty = clamp(puck.y - a.r - puck.r + 8, FR + a.r, H / 2 - 4);
          }
        } else {
          // Defend: shade toward the mouth while holding the crease.
          a.tx = clamp(
            W / 2 + (puck.x - W / 2) * 0.55,
            FR + a.r,
            W - FR - a.r,
          );
          a.ty = FR + a.r + 24;
        }
      }
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001) {
        const s = Math.min(AI_SPEED, dist);
        a.vx = (dx / dist) * s;
        a.vy = (dy / dist) * s;
        a.x += a.vx;
        a.y += a.vy;
      } else {
        a.vx = 0;
        a.vy = 0;
      }
      a.x = clamp(a.x, FR + a.r, W - FR - a.r);
      a.y = clamp(a.y, FR + a.r, H / 2 - 4);
    }

    function stepPuck(g) {
      const puck = g.puck;
      puck.vx *= FRICTION;
      puck.vy *= FRICTION;
      puck.x += puck.vx;
      puck.y += puck.vy;

      // Fading trail while gliding.
      const sp = Math.hypot(puck.vx, puck.vy);
      if (sp > 1.2) {
        g.trail.push({ x: puck.x, y: puck.y });
        if (g.trail.length > 12) g.trail.shift();
      } else if (g.trail.length) {
        g.trail.shift();
      }

      // Side walls always bounce.
      if (puck.x - puck.r < FR) {
        puck.x = FR + puck.r;
        puck.vx = Math.abs(puck.vx) * REST;
      } else if (puck.x + puck.r > W - FR) {
        puck.x = W - FR - puck.r;
        puck.vx = -Math.abs(puck.vx) * REST;
      }

      const inMouth = puck.x > MOUTH_L && puck.x < MOUTH_R;
      if (!inMouth) {
        // Top/bottom walls bounce except across the goal mouths.
        if (puck.y - puck.r < FR) {
          puck.y = FR + puck.r;
          puck.vy = Math.abs(puck.vy) * REST;
        } else if (puck.y + puck.r > H - FR) {
          puck.y = H - FR - puck.r;
          puck.vy = -Math.abs(puck.vy) * REST;
        }
      } else {
        // Inside a mouth: a goal counts once the puck fully crosses the
        // line (small tolerance for fast steps), with a slow-drift guard.
        if (puck.y + puck.r < FR + 2) {
          scoreGoal(g, 'you');
          return;
        }
        if (puck.y - puck.r > H - FR - 2) {
          scoreGoal(g, 'ai');
          return;
        }
        if (puck.y < FR && sp < 0.4) {
          scoreGoal(g, 'you');
          return;
        }
        if (puck.y > H - FR && sp < 0.4) {
          scoreGoal(g, 'ai');
          return;
        }
      }

      collide(g.player, puck);
      collide(g.ai, puck);
      capSpeed(puck);
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        stepPlayer(g);
        stepAI(g);
        stepPuck(g);
      } else if (g.state === 'goal') {
        g.flashTimer -= STEP;
        if (g.flashTimer <= 0) {
          if (g.winner !== null) {
            g.state = 'over';
          } else {
            resetPuck(g, g.conceded === 'ai' ? 'up' : 'down');
            g.state = 'playing';
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const FONT = 'system-ui, sans-serif';

    function roundRectPath(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawFrame(ctx) {
      // Wood frame with a hint of grain.
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 8; i++) {
        const y = (H / 8) * i + (i % 2 === 0 ? 3 : -2);
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
    }

    function drawGoals(ctx) {
      // Mouth notches cut into the frame.
      ctx.fillStyle = '#10151f';
      ctx.fillRect(MOUTH_L, 0, GOAL_W, FR);
      ctx.fillRect(MOUTH_L, H - FR, GOAL_W, FR);
      // Glowing goal frames: teal for the AI's top goal, rose for yours.
      ctx.save();
      ctx.lineWidth = 3;
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#3fd0c9';
      ctx.strokeStyle = 'rgba(63, 208, 201, 0.95)';
      ctx.beginPath();
      ctx.moveTo(MOUTH_L, 0);
      ctx.lineTo(MOUTH_L, FR - 1);
      ctx.lineTo(MOUTH_R, FR - 1);
      ctx.lineTo(MOUTH_R, 0);
      ctx.stroke();
      ctx.shadowColor = '#e05a6d';
      ctx.strokeStyle = 'rgba(224, 90, 109, 0.95)';
      ctx.beginPath();
      ctx.moveTo(MOUTH_L, H);
      ctx.lineTo(MOUTH_L, H - FR + 1);
      ctx.lineTo(MOUTH_R, H - FR + 1);
      ctx.lineTo(MOUTH_R, H);
      ctx.stroke();
      ctx.restore();
    }

    function drawIce(ctx) {
      const grad = ctx.createLinearGradient(0, FR, 0, H - FR);
      grad.addColorStop(0, '#e9f2f8');
      grad.addColorStop(0.5, '#dfe8f0');
      grad.addColorStop(1, '#d6e3ee');
      roundRectPath(ctx, FR, FR, W - 2 * FR, H - 2 * FR, 18);
      ctx.fillStyle = grad;
      ctx.fill();
      // Subtle speckle.
      for (const s of SPECKLES) {
        ctx.fillStyle = 'rgba(90, 130, 180, ' + s.a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Markings: centre line, centre circle, goal creases.
      ctx.strokeStyle = 'rgba(70, 110, 160, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(FR + 6, H / 2);
      ctx.lineTo(W - FR - 6, H / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(63, 208, 201, 0.4)';
      ctx.beginPath();
      ctx.arc(W / 2, FR, 95, 0, Math.PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(224, 90, 109, 0.4)';
      ctx.beginPath();
      ctx.arc(W / 2, H - FR, 95, Math.PI, Math.PI * 2);
      ctx.stroke();
      // Inner edge of the frame.
      roundRectPath(ctx, FR, FR, W - 2 * FR, H - 2 * FR, 18);
      ctx.strokeStyle = 'rgba(40, 60, 90, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    function drawTrail(ctx, g) {
      const n = g.trail.length;
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n;
        ctx.fillStyle = 'rgba(28, 34, 48, ' + (t * 0.22).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(
          g.trail[i].x,
          g.trail[i].y,
          g.puck.r * (0.4 + 0.55 * t),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    function drawPuck(ctx, g) {
      if (g.state === 'menu' || g.state === 'over') return;
      const p = g.puck;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.arc(p.x + 2, p.y + 3, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c2230';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r - 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawPaddle(ctx, x, y, r, color) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.beginPath();
      ctx.arc(x + 2, y + 3, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawScores(ctx, g) {
      ctx.textBaseline = 'alphabetic';
      // Big numerals in the top corners: AI left (teal), you right (rose).
      ctx.font = 'bold 34px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(15, 118, 110, 0.85)';
      ctx.fillText(String(g.scoreA), FR + 16, FR + 42);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(178, 58, 78, 0.85)';
      ctx.fillText(String(g.scoreP), W - FR - 16, FR + 42);
      // Your score, big and low, centred on the bottom half.
      ctx.textAlign = 'center';
      ctx.font = 'bold 52px ' + FONT;
      ctx.fillStyle = 'rgba(224, 90, 109, 0.3)';
      ctx.fillText(String(g.scoreP), W / 2, H - FR - 20);
    }

    function drawGoalFlash(ctx, g) {
      if (g.state !== 'goal' || g.flashTimer <= 0) return;
      const alpha = clamp(g.flashTimer / 350, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 46px ' + FONT;
      ctx.fillStyle = g.lastGoal === 'you' ? '#e05a6d' : '#0f766e';
      ctx.fillText(tk('goal'), W / 2, H / 2);
      ctx.restore();
    }

    function drawOverlay(ctx, g) {
      if (g.state === 'menu') {
        ctx.fillStyle = 'rgba(8, 13, 26, 0.74)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 36px ' + FONT;
        ctx.fillText(tk('title'), W / 2, H / 2 - 80);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '14px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 - 30);
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 16px ' + FONT;
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 30);
        }
      } else if (g.state === 'over') {
        ctx.fillStyle = 'rgba(8, 13, 26, 0.8)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = g.winner === 'you' ? '#7be08a' : '#ff5560';
        ctx.font = 'bold 34px ' + FONT;
        ctx.fillText(g.winner === 'you' ? tk('youWin') : tk('gameOver'), W / 2, H / 2 - 70);
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 26px ' + FONT;
        ctx.fillText(
          String(g.scoreA) + '  :  ' + String(g.scoreP),
          W / 2,
          H / 2 - 15,
        );
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 15px ' + FONT;
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 45);
        }
      }
    }

    function draw(ctx, g) {
      drawFrame(ctx);
      drawGoals(ctx);
      drawIce(ctx);
      drawScores(ctx, g);
      drawTrail(ctx, g);
      drawPuck(ctx, g);
      drawPaddle(ctx, g.ai.x, g.ai.y, g.ai.r, '#3fd0c9');
      drawPaddle(ctx, g.player.x, g.player.y, g.player.r, '#e05a6d');
      drawGoalFlash(ctx, g);
      drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a rink, two mallets, a puck.
    // ------------------------------------------------------------------
    function AirHockeyIcon(props) {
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
          stroke: 'rgba(63, 208, 201, 0.45)',
          strokeWidth: 2,
        }),
        // Rink.
        h('rect', {
          x: 10,
          y: 10,
          width: 44,
          height: 44,
          rx: 7,
          fill: '#dfe8f0',
        }),
        h('line', {
          x1: 10,
          y1: 32,
          x2: 54,
          y2: 32,
          stroke: 'rgba(70, 110, 160, 0.5)',
          strokeWidth: 2,
        }),
        h('circle', {
          cx: 32,
          cy: 32,
          r: 7,
          fill: 'none',
          stroke: 'rgba(70, 110, 160, 0.5)',
          strokeWidth: 2,
        }),
        // Goal mouths.
        h('rect', { x: 24, y: 8, width: 16, height: 4, fill: '#3fd0c9' }),
        h('rect', { x: 24, y: 52, width: 16, height: 4, fill: '#e05a6d' }),
        // Mallets and puck.
        h('circle', { cx: 32, cy: 20, r: 7, fill: '#3fd0c9' }),
        h('circle', { cx: 32, cy: 44, r: 7, fill: '#e05a6d' }),
        h('circle', { cx: 32, cy: 32, r: 4, fill: '#1c2230' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function AirHockeyGame(props) {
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

        // Pointer input: the mallet follows the pointer inside the
        // bottom half. Touch drags steer; releasing hands the mallet's
        // current velocity back to the glide physics.
        const ptr = g.pointer;
        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) * (W / Math.max(1, r.width)),
            y: (e.clientY - r.top) * (H / Math.max(1, r.height)),
          };
        };
        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          ptr.x = p.x;
          ptr.y = p.y;
          ptr.active = true;
          if (g.state === 'menu' || g.state === 'over') {
            startMatch(g); // Tap anywhere starts/restarts (touch parity with Enter/Space).
          }
          if (typeof canvas.setPointerCapture === 'function') {
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch {
              // Capture is a nicety; ignore failures.
            }
          }
        };
        const onPointerMove = (e) => {
          const p = toLogical(e);
          ptr.x = p.x;
          ptr.y = p.y;
          ptr.active = true;
        };
        const onPointerUp = (e) => {
          // Mouse keeps steering on hover; touch releases momentum.
          if (e.pointerType !== 'mouse') ptr.active = false;
        };
        const onPointerLeave = () => {
          ptr.active = false;
        };

        // Keyboard: Enter/Space start, R restarts at any time. Game
        // keys are preventDefault'ed so the page never scrolls.
        const GAME_KEYS = new Set(['Enter', 'Space', 'KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startMatch(g);
          } else if (g.state === 'menu' || g.state === 'over') {
            startMatch(g);
          }
        };

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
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
          vw = 560;
          vh = 720;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerUp);
        canvas.addEventListener('pointerleave', onPointerLeave);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerUp);
          canvas.removeEventListener('pointerleave', onPointerLeave);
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
              borderRadius: 6,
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
          'air-hockey: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 108,
              locale: NS,
              label: () => t('panel.label'),
            },
            AirHockeyIcon,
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
            AirHockeyGame,
          ),
        );
      },
    };
  },
});