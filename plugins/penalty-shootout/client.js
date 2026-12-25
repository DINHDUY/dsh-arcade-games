// Penalty Shootout — a client panel plugin: a canvas penalty shootout
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle is
// a stub. Left-nav entry (sidebar.panellist, order 56) plus a main-area
// panel page. The pointer is the core input: aim and charge shots as the
// striker, then click goal zones to dive as the keeper.
window.__ModuleLoader__.load({
  id: '@local/penalty-shootout',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'penalty-shootout.panel';
    const PANEL_ID = 'penalty-shootout';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing; `en` and `zh` share one key set.
    const DICTS = {
      en: {
        'panel.label': 'Penalty Shootout',
        title: 'Penalty Shootout',
        controls:
          'Aim: mouse · Shoot: hold & release (or Space) · Save: click a goal zone',
        controlsTouch: 'Aim: drag · Shoot: hold & release · Save: tap a goal zone',
        score: 'GOALS',
        round: 'ROUND',
        saves: 'SAVES',
        goals: 'GOALS',
        gameOver: 'FULL TIME',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
        shootPhase: 'YOUR SHOT',
        divePhase: 'YOUR SAVE',
        saved: 'SAVED!',
        goal: 'GOAL!',
        miss: 'WIDE!',
        win: 'YOU WIN THE SHOOTOUT!',
        lose: 'YOU LOSE THE SHOOTOUT',
        draw: 'IT IS A DRAW',
        you: 'YOU',
        ai: 'AI',
      },

      zh: {
        'panel.label': '点球大战',
        title: '点球大战',
        controls:
          '瞄准：鼠标 · 射门：按住并松开（或空格）· 扑救：点击球门区域',
        controlsTouch: '瞄准：拖动 · 射门：按住并松开 · 扑救：点击球门区域',
        score: '进球',
        round: '轮次',
        saves: '扑救',
        goals: '进球',
        gameOver: '全场结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
        shootPhase: '你的射门',
        divePhase: '你的扑救',
        saved: '扑出了！',
        goal: '进球！',
        miss: '射偏了！',
        win: '你赢得了点球大战！',
        lose: '你输掉了点球大战',
        draw: '战成平局',
        you: '你',
        ai: 'AI',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: aiming / shooting / diving / starting already
    // follow pointer events (tap a goal zone to dive; touchAction
    // none pre-existing). The wave adds (a) per-pointerId tracking
    // so extra fingers cannot hijack the aim, reset the charge, or
    // release the shot early, and (b) touch wording variants.
    // Keyboard input (Enter/Space start, Space charge/release) is
    // never gated; mouse hover zone preview is preserved.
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
    // Board geometry. Logical canvas 640x480 with a 36px HUD strip. The
    // goal mouth spans x=170..470 with the crossbar at y=140 and the goal
    // line (ground at the goal) at y=300; the penalty spot is (320, 420).
    // The mouth splits into 3 columns x 2 rows of dive zones.
    // ------------------------------------------------------------------
    const W = 640;
    const H = 480;
    const HUD_H = 36;
    const GOAL_L = 170;
    const GOAL_R = 470;
    const GOAL_T = 140; // crossbar
    const GOAL_B = 300; // goal line
    const SPOT = { x: 320, y: 420 };
    const ZONE_COLS = 3;
    const ZONE_ROWS = 2;
    const ZONE_W = (GOAL_R - GOAL_L) / ZONE_COLS; // 100
    const ZONE_H = (GOAL_B - GOAL_T) / ZONE_ROWS; // 80
    const CENTER_ZONE = 4; // middle column, lower row
    const ROUNDS = 5;
    const CHARGE_FRAMES = 54; // ~0.9 s from zero power to full
    const DIVE_WINDOW = 48; // 0.8 s to pick a dive zone
    const KEEPER_X = 320;
    const KEEPER_Y = 268;

    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
    const easeOut = (t) => t * (2 - t);

    // Zone index (row-major, row 0 on top) containing a point, or -1 when
    // the point lies outside the goal mouth.
    function zoneOf(x, y) {
      if (x < GOAL_L || x > GOAL_R || y < GOAL_T || y > GOAL_B) return -1;
      const col = clamp(Math.floor((x - GOAL_L) / ZONE_W), 0, ZONE_COLS - 1);
      const row = clamp(Math.floor((y - GOAL_T) / ZONE_H), 0, ZONE_ROWS - 1);
      return row * ZONE_COLS + col;
    }

    function zoneCenter(z) {
      const col = z % ZONE_COLS;
      const row = Math.floor(z / ZONE_COLS);
      return {
        x: GOAL_L + col * ZONE_W + ZONE_W / 2,
        y: GOAL_T + row * ZONE_H + ZONE_H / 2,
      };
    }

    function zoneRect(z) {
      const col = z % ZONE_COLS;
      const row = Math.floor(z / ZONE_COLS);
      return {
        x: GOAL_L + col * ZONE_W,
        y: GOAL_T + row * ZONE_H,
        w: ZONE_W,
        h: ZONE_H,
      };
    }

    // The crosshair may leave the frame slightly: shots wide are allowed
    // and simply miss.
    function clampAim(x, y) {
      return {
        x: clamp(x, GOAL_L - 30, GOAL_R + 30),
        y: clamp(y, GOAL_T - 30, GOAL_B + 30),
      };
    }

    function bezier(a, c, b, t) {
      const u = 1 - t;
      return {
        x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
        y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
      };
    }

    function flightCurve(from, to) {
      return {
        x: (from.x + to.x) / 2,
        y: Math.min(from.y, to.y) - 55,
      };
    }

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | aim | flight | result | over
        phase: 'shoot', // shoot | dive
        frame: 0,
        round: 1,
        youGoals: 0,
        aiGoals: 0,
        saves: 0,
        takenShoot: 0,
        takenDive: 0,
        aim: { x: 320, y: 220 },
        charging: false,
        power: 0,
        flight: null, // {t, frames, from, cp, to, kind, power}
        keeper: {
          x: KEEPER_X,
          y: KEEPER_Y,
          sx: KEEPER_X,
          sy: KEEPER_Y,
          tx: KEEPER_X,
          ty: KEEPER_Y,
          rot: 0,
          diveT: 0,
          diving: false,
          zone: -1,
        },
        diveTimer: 0,
        diveZone: null,
        hoverZone: -1,
        aiZone: -1,
        aiAim: null,
        playerDiveZone: -1,
        resultKind: '',
        resultT: 0,
        ripple: null, // {x, y, t}
        flash: 0,
      };
      return g;
    }

    function resetKeeper(g) {
      const k = g.keeper;
      k.x = KEEPER_X;
      k.y = KEEPER_Y;
      k.sx = KEEPER_X;
      k.sy = KEEPER_Y;
      k.tx = KEEPER_X;
      k.ty = KEEPER_Y;
      k.rot = 0;
      k.diveT = 0;
      k.diving = false;
      k.zone = -1;
    }

    function startGame(g) {
      g.state = 'aim';
      g.phase = 'shoot';
      g.round = 1;
      g.youGoals = 0;
      g.aiGoals = 0;
      g.saves = 0;
      g.takenShoot = 0;
      g.takenDive = 0;
      g.aim = { x: 320, y: 220 };
      g.charging = false;
      g.power = 0;
      g.flight = null;
      g.diveTimer = 0;
      g.diveZone = null;
      g.hoverZone = -1;
      g.aiZone = -1;
      g.aiAim = null;
      g.playerDiveZone = -1;
      g.resultKind = '';
      g.resultT = 0;
      g.ripple = null;
      g.flash = 0;
      resetKeeper(g);
    }

    function startDiveRound(g) {
      g.diveTimer = DIVE_WINDOW;
      g.diveZone = null;
      g.hoverZone = -1;
      g.flight = null;
      resetKeeper(g);
      // The AI picks its spot: mostly uniform, slightly corner-biased.
      let z;
      if (Math.random() < 0.35) {
        const corners = [0, 2, 3, 5];
        z = corners[Math.floor(Math.random() * corners.length)];
      } else {
        z = Math.floor(Math.random() * ZONE_COLS * ZONE_ROWS);
      }
      g.aiZone = z;
      const c = zoneCenter(z);
      g.aiAim = {
        x: c.x + (Math.random() * 2 - 1) * (ZONE_W / 2 - 12),
        y: c.y + (Math.random() * 2 - 1) * (ZONE_H / 2 - 10),
      };
    }

    function startKeeperDive(g, zone) {
      const k = g.keeper;
      const c = zoneCenter(zone);
      k.sx = k.x;
      k.sy = k.y;
      k.tx = c.x;
      k.ty = c.y;
      k.zone = zone;
      k.diveT = 0;
      k.diving = true;
      const dx = c.x - KEEPER_X;
      const dy = c.y - KEEPER_Y;
      k.rot = clamp((Math.atan2(dy, dx) + Math.PI / 2) * 0.7, -1.1, 1.1);
    }

    function updateKeeper(g) {
      const k = g.keeper;
      if (!k.diving) return;
      const p = easeOut(clamp(k.diveT / 12, 0, 1));
      k.x = k.sx + (k.tx - k.sx) * p;
      k.y = k.sy + (k.ty - k.sy) * p;
    }

    // Release the striker's shot: overpowered shots drift, the keeper
    // starts reading the shooter from round 2 onwards.
    function releaseShot(g) {
      let ax = g.aim.x;
      let ay = g.aim.y;
      if (g.power > 85) {
        ax += (Math.random() * 2 - 1) * 25;
        ay += (Math.random() * 2 - 1) * 25;
      }
      const land = clampAim(ax, ay);
      const landingZone = zoneOf(land.x, land.y);
      const readChance =
        g.round === 1 ? 0 : Math.min(0.6, g.round * 0.12);
      let kz;
      if (landingZone >= 0 && Math.random() < readChance) kz = landingZone;
      else kz = Math.floor(Math.random() * ZONE_COLS * ZONE_ROWS);
      startKeeperDive(g, kz);
      const frames = Math.max(8, Math.round(18 - 9 * (g.power / 100)));
      g.flight = {
        t: 0,
        frames,
        from: { x: SPOT.x, y: SPOT.y },
        cp: flightCurve(SPOT, land),
        to: land,
        kind: 'shoot',
        power: g.power,
      };
      g.takenShoot++;
      g.charging = false;
      g.state = 'flight';
    }

    // The AI shot is kicked once the dive window closes.
    function kickAiShot(g) {
      g.playerDiveZone = g.diveZone == null ? CENTER_ZONE : g.diveZone;
      startKeeperDive(g, g.playerDiveZone);
      g.flight = {
        t: 0,
        frames: 14,
        from: { x: SPOT.x, y: SPOT.y },
        cp: flightCurve(SPOT, g.aiAim),
        to: { x: g.aiAim.x, y: g.aiAim.y },
        kind: 'dive',
        power: 70,
      };
      g.takenDive++;
      g.state = 'flight';
    }

    function resolveFlight(g) {
      const f = g.flight;
      const z = zoneOf(f.to.x, f.to.y);
      let kind;
      if (f.kind === 'shoot') {
        if (z < 0) kind = 'miss';
        else if (z === g.keeper.zone && f.power < 90) kind = 'saved';
        else {
          kind = 'goal';
          g.youGoals++;
          g.ripple = { x: f.to.x, y: f.to.y, t: 0 };
          g.flash = 1;
        }
      } else {
        if (z === g.playerDiveZone) {
          kind = 'saved';
          g.saves++;
        } else {
          kind = 'goal';
          g.aiGoals++;
          g.ripple = { x: f.to.x, y: f.to.y, t: 0 };
          g.flash = 0.6;
        }
      }
      g.resultKind = kind;
      g.resultT = 0;
      g.state = 'result';
    }

    function advance(g) {
      if (g.phase === 'shoot') {
        if (g.round < ROUNDS) {
          g.round++;
          g.power = 0;
          g.charging = false;
          g.flight = null;
          resetKeeper(g);
          g.state = 'aim';
        } else {
          g.phase = 'dive';
          g.round = 1;
          startDiveRound(g);
          g.state = 'aim';
        }
      } else {
        if (g.round < ROUNDS) {
          g.round++;
          startDiveRound(g);
          g.state = 'aim';
        } else {
          g.state = 'over';
        }
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.flash > 0) g.flash = Math.max(0, g.flash - 0.04);
      if (g.ripple) {
        g.ripple.t++;
        if (g.ripple.t > 45) g.ripple = null;
      }
      if (g.state === 'aim') {
        if (g.phase === 'shoot') {
          if (g.charging) {
            g.power = Math.min(100, g.power + 100 / CHARGE_FRAMES);
          }
        } else {
          g.diveTimer--;
          if (g.diveTimer <= 0) kickAiShot(g);
        }
      } else if (g.state === 'flight') {
        const f = g.flight;
        f.t++;
        if (g.keeper.diving) {
          g.keeper.diveT = Math.min(12, g.keeper.diveT + 1);
          updateKeeper(g);
        }
        if (f.t >= f.frames) resolveFlight(g);
      } else if (g.state === 'result') {
        if (g.keeper.diving) {
          g.keeper.diveT = Math.min(12, g.keeper.diveT + 1);
          updateKeeper(g);
        }
        g.resultT++;
        if (g.resultT > 70) advance(g);
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function ballPos(g) {
      if (g.state === 'flight' && g.flight) {
        const f = g.flight;
        return bezier(f.from, f.cp, f.to, clamp(f.t / f.frames, 0, 1));
      }
      if (g.state === 'result' && g.flight) return g.flight.to;
      if (g.state === 'aim' && g.phase === 'dive') {
        // Wind-up: the ball trembles on the spot before the AI kicks.
        const amp = 0.5 + 2.5 * clamp(g.frame % DIVE_WINDOW / DIVE_WINDOW, 0, 1);
        return {
          x: SPOT.x + Math.sin(g.frame * 0.9) * amp,
          y: SPOT.y,
        };
      }
      return SPOT;
    }

    function ballRadius(g) {
      if (g.state === 'flight' && g.flight) {
        return 10 - 2.5 * clamp(g.flight.t / g.flight.frames, 0, 1);
      }
      return 10;
    }

    function ballSpin(g) {
      if (g.flight && (g.state === 'flight' || g.state === 'result')) {
        return g.flight.t * 0.35;
      }
      return 0;
    }

    function pentagonPath(ctx, x, y, r, rot) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = rot - Math.PI / 2 + (i * Math.PI * 2) / 5;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    function drawField(ctx) {
      // Night-stadium backdrop above the grass.
      const sky = ctx.createLinearGradient(0, HUD_H, 0, 260);
      sky.addColorStop(0, '#0a1122');
      sky.addColorStop(1, '#1a2a48');
      ctx.fillStyle = sky;
      ctx.fillRect(0, HUD_H, W, 260 - HUD_H);
      // Grass with mowing stripes.
      const grass = ctx.createLinearGradient(0, 250, 0, H);
      grass.addColorStop(0, '#37a556');
      grass.addColorStop(1, '#1c6f3c');
      ctx.fillStyle = grass;
      ctx.fillRect(0, 250, W, H - 250);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      for (let y = 250; y < H; y += 46) {
        ctx.fillRect(0, y, W, 23);
      }
      // Goal line.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(90, GOAL_B);
      ctx.lineTo(W - 90, GOAL_B);
      ctx.stroke();
      // Penalty arc and spot.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.ellipse(SPOT.x, SPOT.y, 95, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(SPOT.x, SPOT.y, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawGoal(ctx) {
      // Perspective back frame behind the mouth.
      const bx0 = GOAL_L + 26;
      const bx1 = GOAL_R - 26;
      const by0 = GOAL_T + 12;
      const by1 = GOAL_B - 12;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(220, 230, 245, 0.18)';
      ctx.beginPath();
      ctx.moveTo(bx0, by0);
      ctx.lineTo(bx1, by0);
      ctx.lineTo(bx1, by1);
      ctx.lineTo(bx0, by1);
      ctx.closePath();
      ctx.moveTo(GOAL_L, GOAL_T);
      ctx.lineTo(bx0, by0);
      ctx.moveTo(GOAL_R, GOAL_T);
      ctx.lineTo(bx1, by0);
      ctx.moveTo(GOAL_L, GOAL_B);
      ctx.lineTo(bx0, by1);
      ctx.moveTo(GOAL_R, GOAL_B);
      ctx.lineTo(bx1, by1);
      ctx.stroke();
      // Net grid on the back frame plus side netting converging on it.
      ctx.beginPath();
      for (let i = 1; i < 6; i++) {
        const x = bx0 + ((bx1 - bx0) * i) / 6;
        ctx.moveTo(x, by0);
        ctx.lineTo(x, by1);
      }
      for (let j = 1; j < 4; j++) {
        const y = by0 + ((by1 - by0) * j) / 4;
        ctx.moveTo(bx0, y);
        ctx.lineTo(bx1, y);
      }
      for (let j = 1; j < 4; j++) {
        const fy = GOAL_T + ((GOAL_B - GOAL_T) * j) / 4;
        const ny = by0 + ((by1 - by0) * j) / 4;
        ctx.moveTo(GOAL_L, fy);
        ctx.lineTo(bx0, ny);
        ctx.moveTo(GOAL_R, fy);
        ctx.lineTo(bx1, ny);
      }
      ctx.stroke();
      // Faint grid across the mouth itself.
      ctx.strokeStyle = 'rgba(220, 230, 245, 0.10)';
      ctx.beginPath();
      for (let i = 1; i < 10; i++) {
        const x = GOAL_L + ((GOAL_R - GOAL_L) * i) / 10;
        ctx.moveTo(x, GOAL_T);
        ctx.lineTo(x, GOAL_B);
      }
      for (let j = 1; j < 5; j++) {
        const y = GOAL_T + ((GOAL_B - GOAL_T) * j) / 5;
        ctx.moveTo(GOAL_L, y);
        ctx.lineTo(GOAL_R, y);
      }
      ctx.stroke();
      // Posts and crossbar.
      ctx.strokeStyle = '#f2f6ff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(GOAL_L, GOAL_T);
      ctx.lineTo(GOAL_L, GOAL_B);
      ctx.moveTo(GOAL_R, GOAL_T);
      ctx.lineTo(GOAL_R, GOAL_B);
      ctx.moveTo(GOAL_L, GOAL_T);
      ctx.lineTo(GOAL_R, GOAL_T);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    function drawRipple(ctx, g) {
      if (!g.ripple) return;
      const r = g.ripple;
      const p = clamp(r.t / 45, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(GOAL_L, GOAL_T, GOAL_R - GOAL_L, GOAL_B - GOAL_T);
      ctx.clip();
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const rad = 6 + p * 46 + k * 11;
        ctx.strokeStyle =
          'rgba(255, 255, 255, ' + (0.5 * (1 - p) * (1 - k * 0.3)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawFlash(ctx, g) {
      if (g.flash <= 0) return;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (g.flash * 0.3).toFixed(3) + ')';
      ctx.fillRect(0, HUD_H, W, 250 - HUD_H);
    }

    function drawKeeper(ctx, g) {
      const k = g.keeper;
      const jersey = g.phase === 'shoot' ? '#e8564e' : '#3f8fe8';
      const skin = '#f0c493';
      const shorts = '#1c2436';
      const stretch = k.diving ? clamp(k.diveT / 12, 0, 1) : 0;
      const armLen = 13 + 16 * stretch;
      const torsoH = 30 + 10 * stretch;
      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.rotate(k.rot);
      // Arms stretched toward the dive.
      ctx.fillStyle = jersey;
      ctx.fillRect(-13 - armLen, -18, armLen, 7);
      ctx.fillRect(13, -18, armLen, 7);
      ctx.fillStyle = skin;
      ctx.fillRect(-13 - armLen - 5, -19, 6, 9);
      ctx.fillRect(13 + armLen, -19, 6, 9);
      // Torso and head.
      ctx.fillStyle = jersey;
      ctx.fillRect(-13, -torsoH / 2 - 4, 26, torsoH);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(0, -torsoH / 2 - 12, 8, 0, Math.PI * 2);
      ctx.fill();
      // Legs.
      ctx.fillStyle = shorts;
      ctx.fillRect(-11, torsoH / 2 - 4, 9, 14 + 6 * stretch);
      ctx.fillRect(2, torsoH / 2 - 4, 9, 14 + 6 * stretch);
      ctx.restore();
    }

    function drawBall(ctx, x, y, r, spin) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin);
      ctx.fillStyle = '#f6f8ff';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 26, 38, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#141a26';
      pentagonPath(ctx, 0, 0, r * 0.42, 0);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 + Math.PI / 5;
        pentagonPath(
          ctx,
          Math.cos(a) * r * 0.66,
          Math.sin(a) * r * 0.66,
          r * 0.16,
          a,
        );
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBallAndShadow(ctx, g) {
      const p = ballPos(g);
      const r = ballRadius(g);
      // Ground shadow only while the ball sits on the grass.
      if (g.state !== 'flight') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + r + 3, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawBall(ctx, p.x, p.y, r, ballSpin(g));
    }

    function drawCrosshair(ctx, g) {
      const a = g.aim;
      const col = g.charging ? '#ffd23e' : '#ff5560';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(a.x - 17, a.y);
      ctx.lineTo(a.x - 6, a.y);
      ctx.moveTo(a.x + 6, a.y);
      ctx.lineTo(a.x + 17, a.y);
      ctx.moveTo(a.x, a.y - 17);
      ctx.lineTo(a.x, a.y - 6);
      ctx.moveTo(a.x, a.y + 6);
      ctx.lineTo(a.x, a.y + 17);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawPowerBar(ctx, g) {
      const bx = 240;
      const by = 448;
      const bw = 160;
      const bh = 10;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 2.5, by - 2.5, bw + 5, bh + 5);
      const p = g.power / 100;
      ctx.fillStyle = 'hsl(' + Math.round(120 - 120 * p) + ', 85%, 50%)';
      ctx.fillRect(bx, by, bw * p, bh);
      // Marker at the 85% scatter threshold.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(bx + bw * 0.85 - 1, by - 2, 2, bh + 4);
    }

    function drawDiveUI(ctx, g) {
      // Countdown bar above the crossbar.
      const rem = clamp(g.diveTimer / DIVE_WINDOW, 0, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(GOAL_L, 124, GOAL_R - GOAL_L, 8);
      ctx.fillStyle = rem > 0.35 ? '#ffd23e' : '#ff5560';
      ctx.fillRect(GOAL_L, 124, (GOAL_R - GOAL_L) * rem, 8);
      // Hovered dive zone highlight.
      if (g.hoverZone >= 0) {
        const r = zoneRect(g.hoverZone);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      }
      // Chosen zone marker.
      if (g.diveZone != null && g.diveZone >= 0) {
        const c = zoneCenter(g.diveZone);
        ctx.strokeStyle = '#8bff5e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();
      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "Courier New", Courier, monospace';
      // Round with five ball glyphs (filled = taken this phase).
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(
        tk('round') + ' ' + Math.min(g.round, ROUNDS) + '/' + ROUNDS,
        10,
        cy,
      );
      const taken = g.phase === 'shoot' ? g.takenShoot : g.takenDive;
      for (let i = 0; i < ROUNDS; i++) {
        const gx = 104 + i * 17;
        ctx.beginPath();
        ctx.arc(gx, cy, 4.5, 0, Math.PI * 2);
        if (i < taken) {
          ctx.fillStyle = '#e8eefc';
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(160, 180, 210, 0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('score') + ' ' + g.youGoals, 205, cy);
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('saves') + ' ' + g.saves, 300, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk(g.phase === 'shoot' ? 'shootPhase' : 'divePhase'),
        W - 10,
        cy,
      );
    }

    function drawResultText(ctx, g) {
      if (g.state !== 'result' || !g.resultKind) return;
      let text;
      let color;
      if (g.resultKind === 'saved') {
        text = tk('saved');
        color = '#7ec8ff';
      } else if (g.resultKind === 'goal') {
        text = g.phase === 'dive' ? tk('ai') + ' ' + tk('goal') : tk('goal');
        color = '#8bff5e';
      } else {
        text = tk('miss');
        color = '#ffd23e';
      }
      ctx.font = 'bold 24px "Courier New", Courier, monospace';
      const tw = ctx.measureText(text).width;
      const cx = W / 2;
      const cy = 92;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
      ctx.fillRect(cx - tw / 2 - 14, cy - 18, tw + 28, 36);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, cx, cy);
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk('title').toUpperCase(), W / 2, HUD_H + 140);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px "Courier New", Courier, monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        HUD_H + 185,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 245,
        );
      }
    }

    function drawOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 24px "Courier New", Courier, monospace';
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 110);
      const verdict =
        g.youGoals > g.aiGoals
          ? { text: tk('win'), color: '#8bff5e' }
          : g.youGoals < g.aiGoals
            ? { text: tk('lose'), color: '#ff5560' }
            : { text: tk('draw'), color: '#ffd23e' };
      ctx.fillStyle = verdict.color;
      ctx.font = 'bold 16px "Courier New", Courier, monospace';
      ctx.fillText(verdict.text, W / 2, HUD_H + 150);
      ctx.fillStyle = '#e8eefc';
      ctx.font = 'bold 14px "Courier New", Courier, monospace';
      ctx.fillText(
        tk('you') + ' ' + g.youGoals + ' – ' + g.aiGoals + ' ' + tk('ai'),
        W / 2,
        HUD_H + 185,
      );
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '12px "Courier New", Courier, monospace';
      ctx.fillText(
        tk('goals') + ' ' + g.youGoals + ' · ' + tk('saves') + ' ' + g.saves,
        W / 2,
        HUD_H + 210,
      );
      if (blinkOn(g)) {
        ctx.fillStyle = '#8bff5e';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 260,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      drawField(ctx);
      drawGoal(ctx);
      drawRipple(ctx, g);
      drawFlash(ctx, g);
      drawKeeper(ctx, g);
      drawBallAndShadow(ctx, g);
      if (g.state === 'aim') {
        if (g.phase === 'shoot') {
          drawCrosshair(ctx, g);
          drawPowerBar(ctx, g);
        } else {
          drawDiveUI(ctx, g);
        }
      }
      drawHUD(ctx, g);
      drawResultText(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'over') drawOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a goal, net grid and a ball.
    // ------------------------------------------------------------------
    function PenaltyShootoutIcon(props) {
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
          stroke: 'rgba(126, 200, 255, 0.45)',
          strokeWidth: 2,
        }),
        // Goal frame.
        h('rect', { x: 12, y: 12, width: 40, height: 3, fill: '#e8eefc' }),
        h('rect', { x: 12, y: 12, width: 3, height: 32, fill: '#e8eefc' }),
        h('rect', { x: 49, y: 12, width: 3, height: 32, fill: '#e8eefc' }),
        // Net grid.
        h('line', { x1: 20, y1: 15, x2: 20, y2: 44, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        h('line', { x1: 28, y1: 15, x2: 28, y2: 44, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        h('line', { x1: 36, y1: 15, x2: 36, y2: 44, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        h('line', { x1: 44, y1: 15, x2: 44, y2: 44, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        h('line', { x1: 15, y1: 23, x2: 49, y2: 23, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        h('line', { x1: 15, y1: 31, x2: 49, y2: 31, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        h('line', { x1: 15, y1: 39, x2: 49, y2: 39, stroke: 'rgba(232, 238, 252, 0.4)', strokeWidth: 1 }),
        // Ball.
        h('circle', { cx: 32, cy: 47, r: 8, fill: '#f4f7ff' }),
        h('circle', { cx: 32, cy: 47, r: 2.6, fill: '#0b1020' }),
        h('circle', { cx: 27.5, cy: 43.5, r: 1.4, fill: '#0b1020' }),
        h('circle', { cx: 36.5, cy: 43.5, r: 1.4, fill: '#0b1020' }),
        h('circle', { cx: 28.5, cy: 50.5, r: 1.4, fill: '#0b1020' }),
        h('circle', { cx: 35.5, cy: 50.5, r: 1.4, fill: '#0b1020' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function PenaltyShootoutGame(props) {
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

        // Pointer input: aim and charge shots, click goal zones to dive.
        // Enter / Space start and restart from the menu and result screens.
        function toLocal(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        }

        // Per-pointerId tracking: one finger aims/charges or taps
        // a dive zone; extra touches must not hijack the aim,
        // reset the charge, or release the shot early.
        let activePointerId = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state === 'menu' || g.state === 'over') {
            startGame(g);
            return;
          }
          if (g.state !== 'aim') return;
          if (activePointerId !== null) return;
          const p = toLocal(e);
          if (g.phase === 'shoot') {
            activePointerId = e.pointerId;
            g.aim = clampAim(p.x, p.y);
            g.charging = true;
            g.power = 0;
          } else {
            const z = zoneOf(p.x, p.y);
            if (z >= 0) {
              activePointerId = e.pointerId;
              g.diveZone = z;
            }
          }
        };

        const onPointerMove = (e) => {
          if (g.state !== 'aim') return;
          const p = toLocal(e);
          if (g.phase === 'shoot') {
            if (activePointerId === null || e.pointerId !== activePointerId) {
              return;
            }
            g.aim = clampAim(p.x, p.y);
          } else {
            // Hover preview: mouse movement without a press still
            // highlights the zone; a pressed finger owns the move.
            if (activePointerId !== null && e.pointerId !== activePointerId) {
              return;
            }
            g.hoverZone = zoneOf(p.x, p.y);
          }
        };

        function tryRelease() {
          if (g.state === 'aim' && g.phase === 'shoot' && g.charging) {
            g.charging = false;
            releaseShot(g);
          }
        }

        const onPointerUp = (e) => {
          if (e.cancelable) e.preventDefault();
          if (activePointerId === null || e.pointerId !== activePointerId) {
            return;
          }
          activePointerId = null;
          tryRelease();
        };
        const onPointerCancel = (e) => {
          if (activePointerId === null || e.pointerId !== activePointerId) {
            return;
          }
          activePointerId = null;
          tryRelease();
        };

        const GAME_KEYS = new Set(['Enter', 'Space']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state === 'menu' || g.state === 'over') {
            startGame(g);
            return;
          }
          if (
            e.code === 'Space' &&
            g.state === 'aim' &&
            g.phase === 'shoot' &&
            !g.charging
          ) {
            g.charging = true;
            g.power = 0;
          }
        };
        const onKeyUp = (e) => {
          if (e.code !== 'Space') return;
          e.preventDefault();
          tryRelease();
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
          vh = 520;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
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
          'penalty-shootout: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 49,
              locale: NS,
              label: () => t('panel.label'),
            },
            PenaltyShootoutIcon,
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
            PenaltyShootoutGame,
          ),
        );
      },
    };
  },
});