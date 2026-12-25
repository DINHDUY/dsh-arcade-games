// Bowling — a client panel plugin: a canvas bowling alley presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 50) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/bowling',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'bowling.panel';
    const PANEL_ID = 'bowling';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing; `tk` below falls back to the key.
    const DICTS = {
      en: {
        'panel.label': 'Bowling',
        title: 'Bowling',
        controls: 'Aim: pointer / ← → · Charge: hold pointer / Space / ↑ · Release: roll',
        controlsTouch: 'Aim: drag · Charge: hold · Release: lift to roll',
        score: 'SCORE',
        frame: 'FRAME',
        roll: 'ROLL',
        strike: 'STRIKE!',
        spare: 'SPARE',
        gutter: 'GUTTER',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
        ratingTop: 'LEGENDARY!',
        ratingMid: 'GREAT GAME!',
        ratingOk: 'NICE ROLLING!',
        ratingLow: 'KEEP PRACTICING!',
      },

      zh: {
        'panel.label': '保龄球',
        title: '保龄球',
        controls: '瞄准：指针 / ← → · 蓄力：按住指针 / 空格 / ↑ · 松开投球',
        controlsTouch: '瞄准：拖动 · 蓄力：按住 · 松开投球',
        score: '得分',
        frame: '局数',
        roll: '投球',
        strike: '全中！',
        spare: '补中',
        gutter: '洗沟',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
        ratingTop: '传奇水准！',
        ratingMid: '表现出色！',
        ratingOk: '不错哦！',
        ratingLow: '继续练习！',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: aim-drag / hold-to-charge / lift-to-roll and
    // tap-to-start already follow pointer events (touchAction none
    // pre-existing). The wave adds (a) per-pointerId tracking so an
    // extra finger cannot release the ball early, and (b) touch
    // wording variants. Keyboard input (arrows steer, Space/↑
    // charge/release, Enter/Space start) is never gated; mouse
    // hover aiming is preserved. Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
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
    // Geometry. A 520x640 logical portrait canvas: a 220px wooden lane
    // centered at x=260 with 30px gutters on both sides, a 36px HUD strip
    // on top, and a 10-pin rack at the far end.
    // ------------------------------------------------------------------
    const W = 520;
    const H = 640;
    const HUD_H = 36;

    const LANE_L = 150;
    const LANE_R = 370;
    const LANE_CX = (LANE_L + LANE_R) / 2; // 260
    const GUT_W = 30;
    const GUT_L = LANE_L - GUT_W; // 120
    const GUT_R = LANE_R + GUT_W; // 400
    const GUT_L_C = (GUT_L + LANE_L) / 2; // 135
    const GUT_R_C = (LANE_R + GUT_R) / 2; // 385

    const FOUL_Y = 600;
    const BALL_R = 13;
    const PIN_R = 8;
    const MAX_AIM = (12 * Math.PI) / 180; // ±12°
    const FRAMES = 5;
    const STEP = 1000 / 60;

    // Pin rack: rows of 4-3-2-1 from the top of the deck down; the single
    // head pin (apex) faces the bowler. Row gap ≈ 26 · sin(60°) ≈ 22.5.
    const PIN_SPACING = 26;
    const ROW_GAP = PIN_SPACING * Math.sin(Math.PI / 3);
    const ROW_Y = [
      90,
      90 + ROW_GAP,
      90 + ROW_GAP * 2,
      90 + ROW_GAP * 3,
    ];
    const ROW_DX = [
      [-1.5, -0.5, 0.5, 1.5],
      [-1, 0, 1],
      [-0.5, 0.5],
      [0],
    ].map((row) => row.map((k) => k * PIN_SPACING));

    function makeRack() {
      const pins = [];
      for (let r = 0; r < ROW_Y.length; r++) {
        for (const dx of ROW_DX[r]) {
          pins.push({
            x: LANE_CX + dx,
            y: ROW_Y[r],
            vx: 0,
            vy: 0,
            spin: 0,
            spinV: 0,
            alpha: 1,
            standing: true,
          });
        }
      }
      return pins;
    }

    // ------------------------------------------------------------------
    // Game state.
    //   menu → aim → charge → rolling → settle → (aim | roll2 | frame…)
    //   → gameover
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'menu', // menu | aim | charge | rolling | settle | gameover
        frame: 0, // 0-based
        roll: 0, // 0 | 1
        score: 0,
        strikes: 0,
        spares: 0,
        ballX: LANE_CX,
        aimAngle: 0,
        power: 0,
        chargeSource: null, // 'pointer' | 'key'
        keys: { left: false, right: false },
        ball: null,
        pins: makeRack(),
        knockedThisRoll: 0,
        framePins: 0,
        rollTimer: 0,
        settleTimer: 0,
        next: null, // 'frame' | 'roll2'
        popup: null, // { key, t }
        flash: 0,
      };
    }

    function clampBallX(x) {
      return Math.max(LANE_L + BALL_R, Math.min(LANE_R - BALL_R, x));
    }

    function startGame(g) {
      g.state = 'aim';
      g.frame = 0;
      g.roll = 0;
      g.score = 0;
      g.strikes = 0;
      g.spares = 0;
      g.ballX = LANE_CX;
      g.aimAngle = 0;
      g.power = 0;
      g.chargeSource = null;
      g.keys.left = false;
      g.keys.right = false;
      g.ball = null;
      g.pins = makeRack();
      g.knockedThisRoll = 0;
      g.framePins = 0;
      g.rollTimer = 0;
      g.settleTimer = 0;
      g.next = null;
      g.popup = null;
      g.flash = 0;
    }

    function beginCharge(g, source) {
      if (g.state !== 'aim') return;
      g.state = 'charge';
      g.power = 0;
      g.chargeSource = source;
    }

    function releaseBall(g) {
      if (g.state !== 'charge') return;
      const speed = 8 + g.power * 0.10; // 8..18 px/frame
      g.ball = {
        x: g.ballX,
        y: FOUL_Y,
        vx: Math.sin(g.aimAngle) * speed * 0.5,
        vy: -speed,
        spin: 0,
        spinV: 0.08 + speed * 0.012,
        inGutter: false,
      };
      g.state = 'rolling';
      g.rollTimer = 0;
      g.knockedThisRoll = 0;
      g.chargeSource = null;
    }

    function knockPin(p, dx, dy, speed) {
      const d = Math.hypot(dx, dy) || 1;
      p.standing = false;
      p.vx = (dx / d) * speed * 0.8;
      p.vy = (dy / d) * speed * 0.8;
      p.spinV = (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.3);
    }

    // ------------------------------------------------------------------
    // Physics. One step per 60 Hz tick while the ball is rolling.
    // ------------------------------------------------------------------
    function stepRoll(g) {
      const b = g.ball;
      b.spin += b.spinV;
      if (b.inGutter) {
        b.y += b.vy;
        b.vy *= 0.995;
      } else {
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.995;
        b.vy *= 0.995;
        // Gutter: the ball center crosses a lane edge.
        if (b.x < LANE_L || b.x > LANE_R) {
          b.inGutter = true;
          b.x = b.x < LANE_L ? GUT_L_C : GUT_R_C;
          b.vx = 0;
          b.vy *= 0.85;
        } else {
          // Circle-circle collisions, only at speed > 2.
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > 2) {
            const rr = BALL_R + PIN_R;
            for (const p of g.pins) {
              if (!p.standing) continue;
              const dx = p.x - b.x;
              const dy = p.y - b.y;
              if (dx * dx + dy * dy < rr * rr) {
                knockPin(p, dx, dy, sp);
                g.knockedThisRoll++;
                b.vx *= 0.9;
                b.vy *= 0.9;
              }
            }
          }
        }
      }
      g.rollTimer++;
      const speed = Math.hypot(b.vx, b.vy);
      if (b.y < 60 || speed < 0.5 || g.rollTimer > 240) endRoll(g);
    }

    function stepPins(g) {
      for (let i = g.pins.length - 1; i >= 0; i--) {
        const p = g.pins[i];
        if (p.standing) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.spin += p.spinV;
        p.alpha = Math.max(0, p.alpha - 0.015);
        // Chain reaction: a moving knocked pin transfers to a standing one.
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 1.5) {
          const rr = PIN_R * 2;
          for (const q of g.pins) {
            if (q === p || !q.standing) continue;
            const dx = q.x - p.x;
            const dy = q.y - p.y;
            if (dx * dx + dy * dy < rr * rr) {
              knockPin(q, dx, dy, sp);
              p.vx *= 0.7;
              p.vy *= 0.7;
              if (g.state === 'rolling') g.knockedThisRoll++;
              break;
            }
          }
        }
        // Removed once it leaves the deck area or fades out.
        if (p.alpha <= 0 || p.y < 40 || p.y > 230 || p.x < 100 || p.x > 420) {
          g.pins.splice(i, 1);
        }
      }
    }

    // ------------------------------------------------------------------
    // Scoring: 5 frames × 2 rolls. Strike = 15 (10 + 5 bonus), spare = 12
    // (10 + 2), otherwise the pin sum. Maximum possible: 75.
    // ------------------------------------------------------------------
    function endRoll(g) {
      const gutter = !!(g.ball && g.ball.inGutter);
      const pins = g.knockedThisRoll;
      let next = 'roll2';
      let wait = 45;
      if (g.roll === 0) {
        if (pins === 10) {
          g.score += 15;
          g.strikes++;
          g.popup = { key: 'strike', t: 0 };
          g.flash = 1;
          next = 'frame';
          wait = 90;
        } else {
          g.framePins = pins;
          g.roll = 1;
        }
      } else {
        const total = g.framePins + pins;
        if (total === 10) {
          g.score += 12;
          g.spares++;
          g.popup = { key: 'spare', t: 0 };
          wait = 90;
        } else {
          g.score += total;
          wait = 60;
        }
        next = 'frame';
      }
      if (gutter) {
        g.popup = { key: 'gutter', t: 0 };
        wait = 70;
      }
      g.next = next;
      g.settleTimer = wait;
      g.state = 'settle';
    }

    function advance(g) {
      const toFrame = g.next === 'frame';
      g.popup = null;
      g.knockedThisRoll = 0;
      g.power = 0;
      g.ball = null;
      g.next = null;
      if (toFrame) {
        g.frame++;
        if (g.frame >= FRAMES) {
          g.state = 'gameover';
          return;
        }
        g.roll = 0;
        g.framePins = 0;
        g.pins = makeRack();
      }
      g.state = 'aim';
    }

    function update(g) {
      if (g.state === 'menu' || g.state === 'gameover') return;

      if (g.state === 'aim') {
        if (g.keys.left) g.ballX = clampBallX(g.ballX - 3);
        if (g.keys.right) g.ballX = clampBallX(g.ballX + 3);
        return;
      }

      if (g.state === 'charge') {
        g.power = Math.min(100, g.power + 100 / 60); // ~1s to full
        return;
      }

      if (g.state === 'rolling') {
        stepRoll(g);
        stepPins(g);
        if (g.popup) g.popup.t++;
        if (g.flash > 0) g.flash = Math.max(0, g.flash - 0.04);
        return;
      }

      // settle: let the ball and pins coast while the popup plays out.
      const b = g.ball;
      if (b) {
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.995;
        b.vy *= 0.995;
        b.spin += b.spinV;
      }
      stepPins(g);
      if (g.popup) g.popup.t++;
      if (g.flash > 0) g.flash = Math.max(0, g.flash - 0.04);
      g.settleTimer--;
      if (g.settleTimer <= 0) advance(g);
    }

    function ratingKey(score) {
      if (score >= 70) return 'ratingTop';
      if (score >= 45) return 'ratingMid';
      if (score >= 20) return 'ratingOk';
      return 'ratingLow';
    }

    // ------------------------------------------------------------------
    // Rendering. All drawing happens on the 2D context in logical units;
    // the caller applies the letterbox transform first.
    // ------------------------------------------------------------------
    function drawPin(ctx, p) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      // shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x + 2, p.y + 3, PIN_R, PIN_R * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // body
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.beginPath();
      ctx.arc(0, 0, PIN_R, 0, Math.PI * 2);
      ctx.fillStyle = '#f5f2e9';
      ctx.fill();
      // red neck stripe, clipped to the body
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#d43d3d';
      ctx.fillRect(-PIN_R, -2.5, PIN_R * 2, 5);
      ctx.restore();
      ctx.restore();
    }

    function drawBall(ctx, b) {
      if (!b || b.y < -20) return;
      // shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(b.x + 2, b.y + 3, BALL_R, BALL_R * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      // dark marble body
      const grad = ctx.createRadialGradient(b.x - 4, b.y - 5, 2, b.x, b.y, BALL_R);
      grad.addColorStop(0, '#4a5878');
      grad.addColorStop(1, '#141a2e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      // highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(b.x - 4.5, b.y - 5, 3, 0, Math.PI * 2);
      ctx.fill();
      // spinning finger-hole dots
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      for (let i = 0; i < 3; i++) {
        const a = b.spin + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * 6.5, b.y + Math.sin(a) * 6.5, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawAim(ctx, g) {
      if (g.state !== 'aim' && g.state !== 'charge') return;
      const dx = Math.sin(g.aimAngle);
      const dy = -Math.cos(g.aimAngle);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 214, 110, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(g.ballX + dx * (BALL_R + 4), FOUL_Y + dy * (BALL_R + 4));
      ctx.lineTo(g.ballX + dx * 150, FOUL_Y + dy * 150);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawPowerBar(ctx, g) {
      if (g.state !== 'aim' && g.state !== 'charge') return;
      const x = 460;
      const y = 220;
      const w = 22;
      const h = 380;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(x, y, w, h);
      const fh = (g.power / 100) * h;
      const hue = 120 - g.power * 1.2; // green → red
      ctx.fillStyle = 'hsl(' + hue + ', 85%, 55%)';
      ctx.fillRect(x, y + h - fh, w, fh);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
    }

    function drawHud(ctx, g) {
      ctx.fillStyle = 'rgba(6, 9, 18, 0.95)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      const cy = HUD_H / 2;
      ctx.font = 'bold 13px ui-monospace, Menlo, Consolas, monospace';

      // score (left)
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('score') + ' ' + g.score, 10, cy);

      // frame (center)
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8fd0ff';
      ctx.fillText(
        tk('frame') + ' ' + Math.min(g.frame + 1, FRAMES) + '/' + FRAMES,
        W / 2,
        cy,
      );

      // roll (right): label + two indicator circles
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c9d4ea';
      ctx.fillText(
        tk('roll') + ' ' + (Math.min(g.roll, 1) + 1),
        W - 34,
        cy,
      );
      for (let i = 0; i < 2; i++) {
        const cx = W - 24 + i * 13;
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        if (i < g.roll) {
          ctx.fillStyle = '#ffd23e';
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    function drawPopup(ctx, g) {
      if (g.flash > 0) {
        ctx.fillStyle = 'rgba(255, 226, 130, ' + (g.flash * 0.4).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (!g.popup) return;
      const t = g.popup.t;
      const life = 60;
      let a = 1;
      if (t < 8) a = t / 8;
      else if (t > life - 12) a = Math.max(0, (life - t) / 12);
      const s = t < 8 ? 0.6 + (t / 8) * 0.4 : 1;
      const strike = g.popup.key === 'strike';
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(W / 2, 330);
      ctx.scale(s, s);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = strike
        ? 'bold 42px ui-monospace, Menlo, Consolas, monospace'
        : 'bold 32px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle =
        g.popup.key === 'strike'
          ? '#ffd23e'
          : g.popup.key === 'spare'
            ? '#9dffb0'
            : '#ff9d9d';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
      ctx.shadowBlur = 8;
      ctx.fillText(tk(g.popup.key), 0, 0);
      ctx.restore();
    }

    function drawMenu(ctx, g, tick) {
      ctx.fillStyle = 'rgba(4, 6, 14, 0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 44px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(tk('title'), W / 2, 220);
      ctx.fillStyle = '#c9d4ea';
      ctx.font = '13px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        290,
      );
      if (Math.floor(tick / 30) % 2 === 0) {
        ctx.fillStyle = '#8fd0ff';
        ctx.font = 'bold 16px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          380,
        );
      }
    }

    function drawGameOver(ctx, g, tick) {
      ctx.fillStyle = 'rgba(4, 6, 14, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff8f8f';
      ctx.font = 'bold 38px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(tk('gameOver'), W / 2, 190);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 26px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(tk('score') + ' ' + g.score, W / 2, 250);
      ctx.fillStyle = '#c9d4ea';
      ctx.font = '15px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(
        tk('strike') + ' ×' + g.strikes + '   ' + tk('spare') + ' ×' + g.spares,
        W / 2,
        300,
      );
      ctx.fillStyle = '#9dffb0';
      ctx.font = 'bold 20px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(tk(ratingKey(g.score)), W / 2, 350);
      if (Math.floor(tick / 30) % 2 === 0) {
        ctx.fillStyle = '#8fd0ff';
        ctx.font = 'bold 16px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          430,
        );
      }
    }

    function draw(ctx, g, tick) {
      // backdrop
      ctx.fillStyle = '#05070f';
      ctx.fillRect(0, 0, W, H);
      // side floors
      ctx.fillStyle = '#0a0e1a';
      ctx.fillRect(0, HUD_H, GUT_L, H - HUD_H);
      ctx.fillRect(GUT_R, HUD_H, W - GUT_R, H - HUD_H);
      // gutters
      ctx.fillStyle = '#161d31';
      ctx.fillRect(GUT_L, HUD_H, GUT_W, H - HUD_H);
      ctx.fillRect(LANE_R, HUD_H, GUT_W, H - HUD_H);
      // wooden lane
      const grad = ctx.createLinearGradient(LANE_L, 0, LANE_R, 0);
      grad.addColorStop(0, '#7a4a22');
      grad.addColorStop(0.5, '#9a6330');
      grad.addColorStop(1, '#7a4a22');
      ctx.fillStyle = grad;
      ctx.fillRect(LANE_L, HUD_H, LANE_R - LANE_L, H - HUD_H);
      // plank seams
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        const x = LANE_L + (i * (LANE_R - LANE_L)) / 8;
        ctx.beginPath();
        ctx.moveTo(x, HUD_H);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      // pin pit + deck shading
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(LANE_L, HUD_H, LANE_R - LANE_L, 26);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(LANE_L, 62, LANE_R - LANE_L, 128);
      // range arrows
      ctx.fillStyle = 'rgba(255, 214, 110, 0.55)';
      const arrowBase = 205;
      const arrowXs = [
        LANE_CX - 65,
        LANE_CX - 32.5,
        LANE_CX,
        LANE_CX + 32.5,
        LANE_CX + 65,
      ];
      for (const ax of arrowXs) {
        ctx.beginPath();
        ctx.moveTo(ax, arrowBase - 11);
        ctx.lineTo(ax - 5, arrowBase);
        ctx.lineTo(ax + 5, arrowBase);
        ctx.closePath();
        ctx.fill();
      }
      // guide dots
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      for (const dy of [260, 470]) {
        for (const dx of [-65, -32.5, 0, 32.5, 65]) {
          ctx.beginPath();
          ctx.arc(LANE_CX + dx, dy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // foul line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(LANE_L, FOUL_Y);
      ctx.lineTo(LANE_R, FOUL_Y);
      ctx.stroke();

      // pins: knocked ones under standing ones
      for (const p of g.pins) if (!p.standing) drawPin(ctx, p);
      for (const p of g.pins) if (p.standing) drawPin(ctx, p);

      drawAim(ctx, g);

      if (g.state === 'aim' || g.state === 'charge') {
        drawBall(ctx, { x: g.ballX, y: FOUL_Y, spin: 0 });
      } else if (g.ball) {
        drawBall(ctx, g.ball);
      }

      drawPowerBar(ctx, g);
      drawHud(ctx, g);
      drawPopup(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g, tick);
      else if (g.state === 'gameover') drawGameOver(ctx, g, tick);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark tile, lane strip, pins, and a bowling ball.
    // ------------------------------------------------------------------
    function BowlingIcon(props) {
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
          stroke: 'rgba(255, 196, 92, 0.45)',
          strokeWidth: 2,
        }),
        // Lane strip.
        h('rect', {
          x: 28,
          y: 10,
          width: 10,
          height: 44,
          rx: 2,
          fill: 'rgba(150, 96, 46, 0.6)',
        }),
        // Pins with red neck stripes.
        h('circle', { cx: 46, cy: 16, r: 5, fill: '#f5f2e9' }),
        h('rect', {
          x: 42.5,
          y: 14.6,
          width: 7,
          height: 2.6,
          rx: 1.2,
          fill: '#d43d3d',
        }),
        h('circle', { cx: 54, cy: 28, r: 5, fill: '#f5f2e9' }),
        h('rect', {
          x: 50.5,
          y: 26.6,
          width: 7,
          height: 2.6,
          rx: 1.2,
          fill: '#d43d3d',
        }),
        h('circle', { cx: 44, cy: 30, r: 5, fill: '#f5f2e9' }),
        h('rect', {
          x: 40.5,
          y: 28.6,
          width: 7,
          height: 2.6,
          rx: 1.2,
          fill: '#d43d3d',
        }),
        // Ball with finger holes.
        h('circle', { cx: 20, cy: 46, r: 10, fill: '#2c3a5c' }),
        h('circle', {
          cx: 16.5,
          cy: 42.5,
          r: 3,
          fill: 'rgba(255, 255, 255, 0.25)',
        }),
        h('circle', { cx: 17.5, cy: 49, r: 1.7, fill: '#0b1020' }),
        h('circle', { cx: 22.5, cy: 47, r: 1.7, fill: '#0b1020' }),
        h('circle', { cx: 20, cy: 42, r: 1.7, fill: '#0b1020' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function BowlingGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + pointerId
      // tracking (input model unchanged).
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

        // Pointer input: move to aim, hold to charge, release to roll.
        function toLogical(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) / scale,
            y: (e.clientY - r.top) / scale,
          };
        }
        const onPointerMove = (e) => {
          e.preventDefault();
          if (g.state !== 'aim') return;
          const pt = toLogical(e);
          g.ballX = clampBallX(pt.x);
          const dx = pt.x - g.ballX;
          const dy = pt.y - FOUL_Y;
          if (dy < -20) {
            const ang = Math.atan2(dx, -dy);
            g.aimAngle = Math.max(-MAX_AIM, Math.min(MAX_AIM, ang));
          }
        };
        // Per-pointerId tracking: the charging finger owns the
        // release; an extra finger must not roll the ball early.
        let chargePointerId = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state === 'menu' || g.state === 'gameover') {
            startGame(g);
            return;
          }
          if (g.state === 'aim') {
            if (chargePointerId !== null) return;
            chargePointerId = e.pointerId;
            beginCharge(g, 'pointer');
          }
        };
        const onPointerUp = (e) => {
          e.preventDefault();
          if (chargePointerId === null || e.pointerId !== chargePointerId) {
            return;
          }
          chargePointerId = null;
          if (g.state === 'charge' && g.chargeSource === 'pointer') {
            releaseBall(g);
          }
        };

        // Keyboard input: arrows steer the start position, Space/↑ charge,
        // Enter/Space start and restart. All game keys are preventDefault'ed
        // so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'Enter',
          'Space',
          'ArrowUp',
          'ArrowLeft',
          'ArrowRight',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'ArrowLeft') g.keys.left = true;
          if (e.code === 'ArrowRight') g.keys.right = true;
          if (e.repeat) return;
          if (g.state === 'menu' || g.state === 'gameover') {
            if (e.code === 'Enter' || e.code === 'Space') startGame(g);
            return;
          }
          if (g.state === 'aim' && (e.code === 'Space' || e.code === 'ArrowUp')) {
            beginCharge(g, 'key');
          }
        };
        const onKeyUp = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          if (e.code === 'ArrowLeft') g.keys.left = false;
          if (e.code === 'ArrowRight') g.keys.right = false;
          if (
            g.state === 'charge' &&
            g.chargeSource === 'key' &&
            (e.code === 'Space' || e.code === 'ArrowUp')
          ) {
            releaseBall(g);
          }
        };

        // Fixed 60 Hz simulation step with a frame accumulator; rendering
        // happens once per animation frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let tick = 0;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            tick++;
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g, tick);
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

        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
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
            t('controls'),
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
          'bowling: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 50,
              locale: NS,
              label: () => t('panel.label'),
            },
            BowlingIcon,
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
            BowlingGame,
          ),
        );
      },
    };
  },
});