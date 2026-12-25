// Archer — a client panel plugin: a hold-to-draw archery range presented as
// a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 47) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/archer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'archer.panel';
    const PANEL_ID = 'archer';

    // Locale dictionaries for en and zh. The browser locale package falls
    // back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Archer',
        title: 'Archer',
        controls: 'Hold pointer / Space to draw · Release to fire · Enter: start',
        controlsTouch: 'Hold to draw · Release to fire · Tap to start',
        score: 'SCORE',
        arrows: 'ARROWS',
        wind: 'WIND',
        round: 'ROUND',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER OR SPACE TO START',
        pressStartTouch: 'TAP TO START',
      },
      zh: {
        'panel.label': '弓箭手',
        title: '弓箭手',
        controls: '按住指针 / 空格键拉弓 · 松开放箭 · 回车：开始',
        controlsTouch: '按住屏幕拉弓 · 松开放箭 · 点击开始',
        score: '分数',
        arrows: '箭数',
        wind: '风力',
        round: '回合',
        gameOver: '游戏结束',
        pressStart: '按回车或空格键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: drawing / firing already follow pointer events
    // (hold to draw, release to fire; touchAction none pre-existing).
    // The wave adds (a) tap-to-start on menu / round summary /
    // game-over (previously only Enter / Space started, leaving
    // touch-only users stuck), (b) per-pointerId aim tracking so
    // extra fingers cannot hijack the bow or release a shot, and
    // (c) touch wording variants. Keyboard input (Space draw,
    // Enter/Space start) is never gated. Auto-detected via
    // ontouchstart / maxTouchPoints / (pointer: coarse), re-checked
    // on resize / orientation / pointer changes.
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
    // World geometry and physics constants. Logical canvas 640x480 with a
    // 34px HUD strip; the grass strip starts at y=372 and the archer
    // stands on it at x≈60.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 480;
    const HUD_H = 34;
    const GRASS_Y = 372;
    const BOW_X = 72; // bow anchor; arrows spawn here
    const BOW_Y = 330;
    const ROUNDS = 3;
    const ARROWS_PER_ROUND = 4;
    const GRAVITY = 0.28; // px/frame^2
    const WIND_ACCEL = 0.012; // px/frame^2 per wind unit (-3..+3)
    const DRAW_FRAMES = 72; // ~1.2 s at 60 Hz to reach full power
    const MIN_AIM = (-80 * Math.PI) / 180; // screen angles; up is negative
    const MAX_AIM = (10 * Math.PI) / 180;
    const RING_RADII = [40, 30, 20, 10];
    const RING_SCORES = [25, 50, 75, 100]; // outer ring -> bullseye

    function createGame() {
      const g = {
        state: 'menu', // menu | playing | roundSummary | gameover
        frame: 0,
        pressed: false,
        round: 1,
        arrowsLeft: ARROWS_PER_ROUND,
        totalScore: 0,
        roundScore: 0,
        hits: 0,
        shots: 0,
        drawing: false,
        power: 0,
        aim: -Math.PI / 4,
        pointer: { x: 0, y: 0, active: false },
        pointerHeld: false,
        spaceHeld: false,
        wind: 0,
        arrow: null,
        targets: [],
        stuck: [],
        popups: [],
      };
      newRound(g, 1);
      g.state = 'menu'; // round 1 is armed; sit on the menu first
      return g;
    }

    function newRound(g, n) {
      g.round = n;
      g.arrowsLeft = ARROWS_PER_ROUND;
      g.roundScore = 0;
      g.arrow = null;
      g.drawing = false;
      g.power = 0;
      spawnTargets(g);
      rollWind(g);
      g.state = 'playing';
    }

    function startGame(g) {
      g.totalScore = 0;
      g.hits = 0;
      g.shots = 0;
      g.stuck = [];
      g.popups = [];
      newRound(g, 1);
    }

    function rollWind(g) {
      // -3..+3 with one decimal; horizontal accel is wind * WIND_ACCEL.
      g.wind = Math.round((Math.random() * 6 - 3) * 10) / 10;
    }

    function spawnTargets(g) {
      const xs = [380, 480, 580];
      const count = Math.random() < 0.5 ? 2 : 3;
      const targets = [];
      for (let i = 0; i < count; i++) {
        // From round 2 some targets slide vertically ±40px.
        const moving = g.round >= 2 && Math.random() < 0.6;
        const baseY = 120 + Math.random() * 170;
        targets.push({
          x: xs[i],
          baseY,
          y: baseY,
          moving,
          phase: Math.random() * Math.PI * 2,
          speed: 0.018 + Math.random() * 0.014,
          amp: 40,
          flash: 0,
        });
      }
      g.targets = targets;
    }

    function fire(g) {
      const speed = 6 + g.power * 0.12;
      const ang = g.aim;
      g.arrow = {
        x: BOW_X,
        y: BOW_Y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        trail: [],
        age: 0,
      };
      g.drawing = false;
      g.power = 0;
      g.arrowsLeft--;
      g.shots++;
    }

    function ringScore(d) {
      for (let i = RING_RADII.length - 1; i >= 0; i--) {
        if (d <= RING_RADII[i]) return RING_SCORES[i];
      }
      return 0;
    }

    function afterShot(g) {
      rollWind(g); // wind changes each shot
      if (g.arrowsLeft <= 0) {
        g.state = g.round >= ROUNDS ? 'gameover' : 'roundSummary';
      }
    }

    function updateArrow(g) {
      const a = g.arrow;
      if (!a) return;
      a.trail.push({ x: a.x, y: a.y });
      if (a.trail.length > 28) a.trail.shift();
      a.age++;
      a.vx += g.wind * WIND_ACCEL;
      a.vy += GRAVITY;
      a.x += a.vx;
      a.y += a.vy;
      // Target hit test: the tip point within a target radius scores.
      for (let i = 0; i < g.targets.length; i++) {
        const tg = g.targets[i];
        const d = Math.hypot(a.x - tg.x, a.y - tg.y);
        if (d <= RING_RADII[0]) {
          const pts = ringScore(d);
          g.totalScore += pts;
          g.roundScore += pts;
          g.hits++;
          tg.flash = 12;
          g.stuck.push({
            x: a.x,
            y: a.y,
            ox: a.x - tg.x,
            oy: a.y - tg.y,
            ang: Math.atan2(a.vy, a.vx),
            target: i,
            life: 90,
            maxLife: 90,
          });
          g.popups.push({ x: a.x, y: a.y - 14, text: '+' + pts, life: 60 });
          g.arrow = null;
          afterShot(g);
          return;
        }
      }
      // Ground: sticks briefly, counts as a miss.
      if (a.y >= GRASS_Y) {
        g.stuck.push({
          x: a.x,
          y: GRASS_Y,
          ang: Math.atan2(a.vy, a.vx),
          target: null,
          life: 50,
          maxLife: 50,
        });
        g.arrow = null;
        afterShot(g);
        return;
      }
      // Off the edges (or absurdly old): plain miss.
      if (a.x > W + 40 || a.x < -40 || a.age > 900) {
        g.arrow = null;
        afterShot(g);
      }
    }

    function update(g) {
      g.frame++;
      for (const tg of g.targets) {
        if (tg.moving && g.state === 'playing') {
          tg.y = tg.baseY + Math.sin(g.frame * tg.speed + tg.phase) * tg.amp;
        }
        if (tg.flash > 0) tg.flash--;
      }
      for (const p of g.popups) {
        p.y -= 0.8;
        p.life--;
      }
      g.popups = g.popups.filter((p) => p.life > 0);
      for (const s of g.stuck) s.life--;
      g.stuck = g.stuck.filter((s) => s.life > 0);

      if (g.state === 'playing') {
        // Aim follows the pointer, clamped to -80°..+10°.
        if (g.pointer.active) {
          let ang = Math.atan2(g.pointer.y - BOW_Y, g.pointer.x - BOW_X);
          if (ang > MAX_AIM) ang = MAX_AIM;
          else if (ang < MIN_AIM) ang = MIN_AIM;
          g.aim = ang;
        }
        const hold = g.pointerHeld || g.spaceHeld;
        if (!g.arrow && !g.drawing && hold && g.arrowsLeft > 0) {
          g.drawing = true;
          g.power = 0;
        }
        if (g.drawing) {
          if (hold) g.power = Math.min(100, g.power + 100 / DRAW_FRAMES);
          else fire(g);
        }
        updateArrow(g);
      } else if (g.pressed) {
        if (g.state === 'roundSummary') newRound(g, g.round + 1);
        else startGame(g); // menu or gameover
      }
      g.pressed = false;
    }

    // ------------------------------------------------------------------
    // Drawing. Pure Canvas 2D; no DOM-based rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function drawScenery(ctx) {
      const sky = ctx.createLinearGradient(0, 0, 0, GRASS_Y);
      sky.addColorStop(0, '#7fb8ec');
      sky.addColorStop(0.72, '#b9ddf6');
      sky.addColorStop(1, '#e6f4fd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, GRASS_Y);
      // distant hills
      ctx.fillStyle = 'rgba(126, 170, 140, 0.5)';
      ctx.beginPath();
      ctx.moveTo(-20, GRASS_Y);
      ctx.quadraticCurveTo(150, 278, 330, GRASS_Y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(104, 152, 122, 0.45)';
      ctx.beginPath();
      ctx.moveTo(250, GRASS_Y);
      ctx.quadraticCurveTo(460, 268, 660, GRASS_Y);
      ctx.closePath();
      ctx.fill();
      // grass strip
      ctx.fillStyle = '#4ca45a';
      ctx.fillRect(0, GRASS_Y, W, H - GRASS_Y);
      ctx.fillStyle = '#3c8a49';
      ctx.fillRect(0, GRASS_Y, W, 4);
    }

    function drawTarget(ctx, tg) {
      // support pole down to the grass
      ctx.strokeStyle = 'rgba(110, 84, 58, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tg.x, tg.y + 30);
      ctx.lineTo(tg.x, GRASS_Y);
      ctx.stroke();
      // rings: white / black / blue / red outside in
      const colors = ['#f4f6f8', '#23262e', '#2e6fbb', '#d43d3d'];
      for (let i = 0; i < RING_RADII.length; i++) {
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, RING_RADII[i], 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, RING_RADII[0], 0, Math.PI * 2);
      ctx.stroke();
      // gold bullseye center
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, 4, 0, Math.PI * 2);
      ctx.fill();
      if (tg.flash > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + ((tg.flash / 12) * 0.55).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, 42, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawArrowShape(ctx, tipX, tipY, ang, alpha) {
      const len = 24;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const tailX = tipX - ca * len;
      const tailY = tipY - sa * len;
      ctx.save();
      ctx.globalAlpha = alpha;
      // shaft
      ctx.strokeStyle = '#e8eefc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(tipX - ca * 4, tipY - sa * 4);
      ctx.stroke();
      // head
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - ca * 7 - sa * 3.5, tipY - sa * 7 + ca * 3.5);
      ctx.lineTo(tipX - ca * 7 + sa * 3.5, tipY - sa * 7 - ca * 3.5);
      ctx.closePath();
      ctx.fill();
      // fletching
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(tailX - ca * 2 - sa * 4, tailY - sa * 2 + ca * 4);
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(tailX - ca * 2 + sa * 4, tailY - sa * 2 - ca * 4);
      ctx.stroke();
      ctx.restore();
    }

    function drawFlyingArrow(ctx, g) {
      const a = g.arrow;
      if (!a) return;
      if (a.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        ctx.moveTo(a.trail[0].x, a.trail[0].y);
        for (let i = 1; i < a.trail.length; i++) ctx.lineTo(a.trail[i].x, a.trail[i].y);
        ctx.stroke();
        ctx.restore();
      }
      drawArrowShape(ctx, a.x, a.y, Math.atan2(a.vy, a.vx), 1);
    }

    function drawStuck(ctx, g) {
      for (const s of g.stuck) {
        let x = s.x;
        let y = s.y;
        if (s.target != null && g.targets[s.target]) {
          const tg = g.targets[s.target];
          x = tg.x + s.ox;
          y = tg.y + s.oy;
        }
        drawArrowShape(ctx, x, y, s.ang, Math.max(0, s.life / s.maxLife));
      }
    }

    function drawArcher(ctx, g) {
      const x = 58;
      ctx.strokeStyle = '#2c3e50';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      // legs, torso, arm to the bow
      ctx.beginPath();
      ctx.moveTo(x, 350);
      ctx.lineTo(x - 8, GRASS_Y);
      ctx.moveTo(x, 350);
      ctx.lineTo(x + 9, GRASS_Y);
      ctx.moveTo(x, 322);
      ctx.lineTo(x, 350);
      ctx.moveTo(x, 328);
      ctx.lineTo(BOW_X - 3, BOW_Y + 1);
      ctx.stroke();
      // head
      ctx.fillStyle = '#e8b88a';
      ctx.beginPath();
      ctx.arc(x, 312, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // bow arc facing the aim angle
      const ang = g.aim;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      ctx.strokeStyle = '#8b5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(BOW_X, BOW_Y, 18, ang - 1.15, ang + 1.15);
      ctx.stroke();
      // string pulled back with draw strength
      const t1x = BOW_X + Math.cos(ang - 1.15) * 18;
      const t1y = BOW_Y + Math.sin(ang - 1.15) * 18;
      const t2x = BOW_X + Math.cos(ang + 1.15) * 18;
      const t2y = BOW_Y + Math.sin(ang + 1.15) * 18;
      const pull = 3 + (g.power / 100) * 15;
      const nx = BOW_X - ca * pull;
      const ny = BOW_Y - sa * pull;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(t1x, t1y);
      ctx.lineTo(nx, ny);
      ctx.lineTo(t2x, t2y);
      ctx.stroke();
      // nocked arrow while drawing
      if (g.drawing) {
        drawArrowShape(ctx, BOW_X + ca * 22, BOW_Y + sa * 22, ang, 1);
      }
    }

    function drawPowerBar(ctx, g) {
      const bx = 14;
      const bw = 10;
      const by = 244;
      const bh = GRASS_Y - 12 - by;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
      const frac = g.power / 100;
      const fh = bh * frac;
      ctx.fillStyle = 'hsl(' + Math.round(120 - 120 * frac) + ', 85%, 52%)';
      ctx.fillRect(bx, by + bh - fh, bw, fh);
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(8, 12, 24, 0.82)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('score') + ' ' + g.totalScore, 10, cy);
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('round') + ' ' + g.round + '/' + ROUNDS, 130, cy);
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('arrows') + ' ' + g.arrowsLeft, 240, cy);
      // wind indicator: label + value, with a directional arrow
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8eefc';
      const wtxt = tk('wind') + ' ' + (g.wind > 0 ? '+' : '') + g.wind.toFixed(1);
      ctx.fillText(wtxt, W - 10, cy);
      const tw = ctx.measureText(wtxt).width;
      const cx0 = W - 22 - tw;
      const dir = g.wind >= 0 ? 1 : -1;
      const hl = g.wind === 0 ? 0 : 5 + Math.abs(g.wind) * 4;
      ctx.strokeStyle = '#7ec8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx0 - hl * dir, cy);
      ctx.lineTo(cx0 + hl * dir, cy);
      ctx.stroke();
      if (hl > 0) {
        ctx.beginPath();
        ctx.moveTo(cx0 + hl * dir, cy);
        ctx.lineTo(cx0 + hl * dir - 5 * dir, cy - 3.5);
        ctx.moveTo(cx0 + hl * dir, cy);
        ctx.lineTo(cx0 + hl * dir - 5 * dir, cy + 3.5);
        ctx.stroke();
      }
    }

    function drawPopups(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      for (const p of g.popups) {
        ctx.fillStyle = 'rgba(255, 210, 62, ' + Math.min(1, p.life / 40).toFixed(3) + ')';
        ctx.fillText(p.text, p.x, p.y);
      }
    }

    function overlay(ctx, alpha) {
      ctx.fillStyle = 'rgba(4, 8, 18, ' + alpha + ')';
      ctx.fillRect(0, 0, W, H);
    }

    function drawMenu(ctx, g) {
      overlay(ctx, 0.72);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title'), W / 2, 170);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        215,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          275,
        );
      }
    }

    function drawRoundSummary(ctx, g) {
      overlay(ctx, 0.7);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 22px "Courier New", Courier, monospace';
      ctx.fillText(tk('round') + ' ' + g.round, W / 2, 180);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + g.roundScore, W / 2, 218);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + g.totalScore, W / 2, 244);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          290,
        );
      }
    }

    function drawGameOver(ctx, g) {
      overlay(ctx, 0.78);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5560';
      ctx.font = 'bold 24px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, 155);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 15px "Courier New", Courier, monospace';
      ctx.fillText(tk('score') + ' ' + g.totalScore, W / 2, 200);
      const acc = Math.round((g.hits / Math.max(1, g.shots)) * 100);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(g.hits + ' / ' + g.shots + '  ·  ' + acc + '%', W / 2, 228);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          280,
        );
      }
    }

    function draw(ctx, g) {
      drawScenery(ctx);
      for (const tg of g.targets) drawTarget(ctx, tg);
      drawStuck(ctx, g);
      drawFlyingArrow(ctx, g);
      drawArcher(ctx, g);
      if (g.state === 'playing') drawPowerBar(ctx, g);
      drawHUD(ctx, g);
      drawPopups(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'roundSummary') drawRoundSummary(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Left-nav entry: a small inline SVG icon (bow and arrow on a dark
    // rounded tile, matching the snake panel's icon style).
    // ------------------------------------------------------------------
    function ArcherIcon() {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: '1em',
          height: '1em',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(126, 200, 255, 0.45)',
          'stroke-width': 2,
        }),
        h('path', {
          d: 'M 40 12 A 24 24 0 0 1 40 52',
          fill: 'none',
          stroke: '#c98a4b',
          'stroke-width': 3.5,
          'stroke-linecap': 'round',
        }),
        h('path', {
          d: 'M 40 12 L 27 32 L 40 52',
          fill: 'none',
          stroke: 'rgba(255, 255, 255, 0.85)',
          'stroke-width': 1.5,
        }),
        h('line', {
          x1: 27,
          y1: 32,
          x2: 50,
          y2: 32,
          stroke: '#e8eefc',
          'stroke-width': 2.5,
        }),
        h('polygon', { points: '58,32 49,27.5 49,36.5', fill: '#ffd23e' }),
        h('line', { x1: 27, y1: 32, x2: 23, y2: 28, stroke: '#ff6b6b', 'stroke-width': 2 }),
        h('line', { x1: 27, y1: 32, x2: 23, y2: 36, stroke: '#ff6b6b', 'stroke-width': 2 }),
      );
    }

    // ------------------------------------------------------------------
    // Main-area game panel: fixed 60 Hz accumulator loop, DPR-aware
    // letterboxed canvas, pointer + keyboard input, full cleanup.
    // ------------------------------------------------------------------
    function ArcherGame({ t }) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-to-start + wording
      // variants. Measures through wrapRef (the root element).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();
        let scale = 1;
        let dpr = 1;
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const STEP = 1000 / 60;

        const applySize = () => {
          const r = wrap.getBoundingClientRect();
          // Fallback viewport when the wrapper has no layout yet.
          const vw = r.width > 0 ? r.width : 680;
          const vh = r.height > 0 ? r.height : 480;
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = Math.round(W * scale) + 'px';
          canvas.style.height = Math.round(H * scale) + 'px';
        };
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        // Client coords -> logical canvas coords.
        const toLocal = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
            y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
          };
        };

        // Per-pointerId aim tracking: one finger draws the bow;
        // extra touches must not hijack aim or release the shot.
        let aimPointerId = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          if (aimPointerId !== null) return;
          if (g.state !== 'playing') {
            // Touch: tapping starts from the menu / round summary /
            // game-over screens (Enter / Space still work anywhere).
            g.pressed = true;
            return;
          }
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // capture is best-effort
          }
          aimPointerId = e.pointerId;
          const p = toLocal(e);
          g.pointer.x = p.x;
          g.pointer.y = p.y;
          g.pointer.active = true;
          g.pointerHeld = true;
        };
        const onPointerMove = (e) => {
          e.preventDefault();
          if (aimPointerId === null || e.pointerId !== aimPointerId) return;
          const p = toLocal(e);
          g.pointer.x = p.x;
          g.pointer.y = p.y;
          g.pointer.active = true;
        };
        const onPointerUp = (e) => {
          e.preventDefault();
          if (aimPointerId === null || e.pointerId !== aimPointerId) return;
          g.pointerHeld = false;
          aimPointerId = null;
        };
        const onPointerLeave = (e) => {
          if (aimPointerId !== null && e.pointerId !== aimPointerId) return;
          g.pointer.active = false;
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointercancel', onPointerUp);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('pointerup', onPointerUp);

        const onKeyDown = (e) => {
          if (e.code === 'Space') {
            e.preventDefault();
            if (e.repeat) return;
            if (g.state === 'playing') g.spaceHeld = true;
            else g.pressed = true;
          } else if (e.code === 'Enter') {
            e.preventDefault();
            if (e.repeat) return;
            if (g.state !== 'playing') g.pressed = true;
          }
        };
        const onKeyUp = (e) => {
          if (e.code === 'Space') {
            e.preventDefault();
            g.spaceHeld = false;
          }
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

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
          if (steps === 5) acc = 0;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointercancel', onPointerUp);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
        };
      }, []);

      return h(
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
            minWidth: 0,
            minHeight: 0,
          },
        },
        h('canvas', {
          ref: canvasRef,
          role: 'img',
          'aria-label': t('title'),
          style: {
            touchAction: 'none',
            cursor: 'crosshair',
            background: '#7fb8ec',
            borderRadius: 6,
            boxShadow: '0 4px 24px rgba(0, 0, 0, 0.45)',
          },
        }),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'archer: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 47,
              locale: NS,
              label: () => t('panel.label'),
            },
            ArcherIcon,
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
            ArcherGame,
          ),
        );
      },
    };
  },
});