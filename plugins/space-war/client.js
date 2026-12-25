// Space War — a client panel plugin: a 1973-style two-ship canvas
// dogfight against an escalating AI, presented as a native Harness Web UI
// panel. Everything (game loop, rendering, input) runs in the browser;
// the host side of this bundle is a stub. Left-nav entry (sidebar.panellist,
// order 40) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/space-war',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'space-war.panel';
    const PANEL_ID = 'space-war';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both dictionaries carry the same keys.
    const DICTS = {
      en: {
        'panel.label': 'Space War',
        title: 'Space War',
        controls:
          'Rotate: ← / → or A / D · Thrust: ↑ / W · Fire: Space · Start: Enter',
        controlsTouch: 'Hold ◀ ▶ to turn · Hold ▲ to thrust · FIRE to shoot / start',
        score: 'SCORE',
        fuel: 'FUEL',
        wave: 'WAVE',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP FIRE TO START',
        fireBtn: 'FIRE',
      },

      zh: {
        'panel.label': '太空战争',
        title: '太空战争',
        controls: '转向：← / → 或 A / D · 推进：↑ / W · 开火：空格 · 开始：回车',
        controlsTouch: '按住 ◀ ▶ 转向 · 按住 ▲ 推进 · FIRE 开火或开始',
        score: '分数',
        fuel: '燃料',
        wave: '波次',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击「开火」开始',
        fireBtn: '开火',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect tablets/phones and show an on-screen
    // control bar (◀ ▶ turn holds + ▲ thrust hold writing the same
    // g.held codes the keyboard adds + a FIRE button that holds to
    // shoot and taps to start), make the canvas tappable to start
    // from the menu / game-over screens, and switch hint wording.
    // Keyboard input is never gated. Re-checks on resize / orientation
    // / pointer changes.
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

    // --- geometry: logical canvas is 720×480, with a HUD strip on top.
    const W = 720;
    const HUD_H = 28;
    const H = 480;
    const FIELD_H = H - HUD_H; // playfield height below the HUD strip

    // --- physics and rules
    const ROT_SPEED = 0.07; // rad per tick
    const THRUST_ACC = 0.12; // px per tick^2
    const MAX_SPEED = 3.6; // px per tick cap (no friction; inertia only)
    const SHIP_R = 12; // ship collision radius
    const BOLT_SPEED = 7; // px per tick
    const BOLT_LEN = 10; // drawn bolt length
    const BOLT_LIFE = 90; // ticks before a bolt fizzles
    const FIRE_COOLDOWN = 15; // ticks between player bolts
    const MAX_BOLTS = 6; // max bolts on screen per side
    const WINS_TO_TAKE_MATCH = 3; // first side to win 3 rounds takes it
    const HIT_SCORE = 100; // points for destroying the enemy ship
    const ROUND_PAUSE = 110; // ticks of explosion time between rounds
    const FUEL_MAX = 100;
    const FUEL_BURN = 0.6; // per tick while thrusting
    const FUEL_REGEN = 0.25; // per tick while not thrusting

    const PLAYER_COLOR = '#4dd8ff';
    const ENEMY_COLOR = '#ff5a5a';

    // Static starfield, generated once per game instance.
    function makeStars() {
      const stars = [];
      for (let i = 0; i < 110; i++) {
        const a = 0.25 + Math.random() * 0.6;
        stars.push({
          x: Math.random() * W,
          y: HUD_H + Math.random() * FIELD_H,
          r: Math.random() < 0.85 ? 1 : 2,
          c: 'rgba(255, 255, 255, ' + a.toFixed(2) + ')',
        });
      }
      return stars;
    }

    function makeShip(side) {
      const playerSide = side === 'player';
      return {
        side,
        // Player starts bottom-left facing up-right; enemy top-right.
        x: playerSide ? 90 : W - 90,
        y: playerSide ? H - 60 : HUD_H + 60,
        angle: playerSide ? -Math.PI / 4 : (3 * Math.PI) / 4,
        vx: 0,
        vy: 0,
        fuel: FUEL_MAX,
        thrusting: false,
        fireCooldown: 0,
      };
    }

    function makeAI() {
      return {
        fireCooldown: 0,
        dodgeTimer: 60 + Math.floor(Math.random() * 90),
        dodgeLeft: 0,
        dodgeTurn: 0,
      };
    }

    function createGame() {
      return {
        state: 'menu', // menu | playing | roundover | gameover
        frame: 0,
        score: 0,
        wave: 1,
        playerWins: 0,
        enemyWins: 0,
        stars: makeStars(),
        bolts: [],
        explosions: [],
        particles: [],
        pauseTimer: 0,
        player: makeShip('player'),
        enemy: makeShip('enemy'),
        ai: makeAI(),
        held: new Set(),
        pressed: { start: false },
      };
    }

    function resetRound(g) {
      g.player = makeShip('player');
      g.enemy = makeShip('enemy');
      g.ai = makeAI();
      g.bolts = [];
      g.particles = [];
      // Explosions keep animating into the next round on their own.
    }

    function startMatch(g) {
      g.score = 0;
      g.wave = 1;
      g.playerWins = 0;
      g.enemyWins = 0;
      g.explosions = [];
      resetRound(g);
      g.state = 'playing';
    }

    // --- AI difficulty scales with the wave number
    function aiTurnRate(g) {
      return 0.04 + 0.012 * Math.min(6, g.wave - 1);
    }
    function aiThrustAcc(g) {
      return 0.08 + 0.015 * Math.min(6, g.wave - 1);
    }
    function aiFireCooldown(g) {
      return Math.max(16, 40 - 6 * (g.wave - 1));
    }

    // Wrap-aware shortest delta between two points in the playfield.
    function fieldDelta(ax, ay, bx, by) {
      let dx = bx - ax;
      let dy = by - ay;
      if (dx > W / 2) dx -= W;
      else if (dx < -W / 2) dx += W;
      if (dy > FIELD_H / 2) dy -= FIELD_H;
      else if (dy < -FIELD_H / 2) dy += FIELD_H;
      return { dx, dy };
    }

    function normAngle(a) {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    }

    function wrapPos(p) {
      if (p.x < 0) p.x += W;
      else if (p.x >= W) p.x -= W;
      if (p.y < HUD_H) p.y += FIELD_H;
      else if (p.y >= H) p.y -= FIELD_H;
    }

    function boltsOf(g, side) {
      let n = 0;
      for (const b of g.bolts) if (b.owner === side) n++;
      return n;
    }

    function fireBolt(g, ship) {
      const nose = 14;
      g.bolts.push({
        x: ship.x + Math.cos(ship.angle) * nose,
        y: ship.y + Math.sin(ship.angle) * nose,
        vx: Math.cos(ship.angle) * BOLT_SPEED + ship.vx * 0.5,
        vy: Math.sin(ship.angle) * BOLT_SPEED + ship.vy * 0.5,
        owner: ship.side,
        life: BOLT_LIFE,
      });
      ship.fireCooldown = FIRE_COOLDOWN;
    }

    // Integrate one ship: rotate, optional thrust with speed cap, wrap.
    function flyShip(ship, thrustOn, turn, acc) {
      ship.angle += turn;
      ship.thrusting = thrustOn;
      if (thrustOn) {
        ship.vx += Math.cos(ship.angle) * acc;
        ship.vy += Math.sin(ship.angle) * acc;
        const sp = Math.hypot(ship.vx, ship.vy);
        if (sp > MAX_SPEED) {
          ship.vx = (ship.vx / sp) * MAX_SPEED;
          ship.vy = (ship.vy / sp) * MAX_SPEED;
        }
      }
      ship.x += ship.vx;
      ship.y += ship.vy;
      wrapPos(ship);
    }

    function explode(g, x, y, color) {
      g.explosions.push({ x, y, frame: 0, color });
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.6 + Math.random() * 2.4;
        const pick = Math.random();
        g.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 30 + Math.floor(Math.random() * 25),
          color: pick < 0.5 ? color : pick < 0.8 ? '#ffb03e' : '#ffffff',
        });
      }
    }

    // A ship was hit by a bolt fired by the opposing side.
    function hitShip(g, ship) {
      const bySide = ship.side === 'player' ? 'enemy' : 'player';
      explode(
        g,
        ship.x,
        ship.y,
        ship.side === 'player' ? PLAYER_COLOR : ENEMY_COLOR,
      );
      if (bySide === 'player') {
        g.score += HIT_SCORE; // destroying the enemy ship scores points
        g.playerWins++;
      } else {
        g.enemyWins++;
      }
      if (g.playerWins >= WINS_TO_TAKE_MATCH || g.enemyWins >= WINS_TO_TAKE_MATCH) {
        g.state = 'gameover';
      } else {
        g.state = 'roundover';
        g.pauseTimer = ROUND_PAUSE;
      }
    }

    function updateAI(g) {
      const e = g.enemy;
      const p = g.player;
      const ai = g.ai;
      const d = fieldDelta(e.x, e.y, p.x, p.y);
      const dist = Math.hypot(d.dx, d.dy);
      const target = Math.atan2(d.dy, d.dx);
      const diff = normAngle(target - e.angle);

      let turn = 0;
      let thrustOn = false;

      if (ai.dodgeLeft > 0) {
        // Occasional random dodge: a burst of thrust with a random turn.
        ai.dodgeLeft--;
        turn = ai.dodgeTurn;
        thrustOn = true;
      } else {
        ai.dodgeTimer--;
        if (ai.dodgeTimer <= 0) {
          ai.dodgeTimer = 70 + Math.floor(Math.random() * 110);
          ai.dodgeLeft = 14 + Math.floor(Math.random() * 14);
          ai.dodgeTurn =
            (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.05);
        }
        // Align with the player, capped turn rate that scales with wave.
        const rate = aiTurnRate(g);
        turn = Math.max(-rate, Math.min(rate, diff));
        // Chase when far away.
        if (dist > 200) thrustOn = true;
        // Fire when roughly aligned and within range.
        if (ai.fireCooldown > 0) ai.fireCooldown--;
        if (
          Math.abs(diff) < 0.2 &&
          dist < 350 &&
          ai.fireCooldown <= 0 &&
          boltsOf(g, 'enemy') < MAX_BOLTS
        ) {
          fireBolt(g, e);
          ai.fireCooldown = aiFireCooldown(g);
        }
      }
      flyShip(e, thrustOn, turn, aiThrustAcc(g));
    }

    function updateBolts(g, hitsEnabled) {
      for (let i = g.bolts.length - 1; i >= 0; i--) {
        const b = g.bolts[i];
        b.x += b.vx;
        b.y += b.vy;
        wrapPos(b);
        b.life--;
        if (b.life <= 0) {
          g.bolts.splice(i, 1);
          continue;
        }
        if (!hitsEnabled) continue;
        // Bolts only ever hit the opposing ship.
        const target = b.owner === 'player' ? g.enemy : g.player;
        const d = fieldDelta(b.x, b.y, target.x, target.y);
        if (Math.hypot(d.dx, d.dy) < SHIP_R) {
          g.bolts.splice(i, 1);
          hitShip(g, target);
          return; // the round ended; stop processing this tick
        }
      }
    }

    function updateEffects(g) {
      for (let i = g.explosions.length - 1; i >= 0; i--) {
        const ex = g.explosions[i];
        ex.frame++;
        if (ex.frame > 45) g.explosions.splice(i, 1);
      }
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const pt = g.particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vx *= 0.97;
        pt.vy *= 0.97;
        pt.life--;
        if (pt.life <= 0) g.particles.splice(i, 1);
      }
    }

    // One fixed 60 Hz simulation tick.
    function update(g) {
      g.frame++;
      updateEffects(g); // explosions and particles animate in every state

      if (g.state === 'menu' || g.state === 'gameover') {
        if (g.pressed.start) startMatch(g);
        g.pressed.start = false;
        return;
      }

      if (g.state === 'roundover') {
        g.pauseTimer--;
        updateBolts(g, false); // stray bolts keep flying, but no more hits
        if (g.pauseTimer <= 0) {
          g.wave++;
          resetRound(g);
          g.state = 'playing';
        }
        g.pressed.start = false;
        return;
      }

      // state === 'playing'
      const p = g.player;
      const held = g.held;

      // Player controls: rotate, thrust (fuel-limited), fire.
      let turn = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) turn -= ROT_SPEED;
      if (held.has('ArrowRight') || held.has('KeyD')) turn += ROT_SPEED;
      let thrustOn = held.has('ArrowUp') || held.has('KeyW');
      if (thrustOn) {
        if (p.fuel > 0) {
          p.fuel = Math.max(0, p.fuel - FUEL_BURN);
        } else {
          thrustOn = false; // tank dry: no thrust until it regenerates
        }
      } else {
        p.fuel = Math.min(FUEL_MAX, p.fuel + FUEL_REGEN);
      }
      flyShip(p, thrustOn, turn, THRUST_ACC);

      if (p.fireCooldown > 0) p.fireCooldown--;
      if (held.has('Space') && p.fireCooldown <= 0 && boltsOf(g, 'player') < MAX_BOLTS) {
        fireBolt(g, p);
      }

      updateAI(g);
      updateBolts(g, true);
      g.pressed.start = false;
    }

    // --- rendering -------------------------------------------------------

    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const MONO = '"Courier New", Courier, monospace';

    function drawStars(ctx, g) {
      for (const s of g.stars) {
        ctx.fillStyle = s.c;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
    }

    function drawShip(ctx, ship) {
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.angle);
      // Flickering thrust flame behind the ship.
      if (ship.thrusting) {
        const len = 8 + Math.random() * 8;
        ctx.strokeStyle = Math.random() < 0.5 ? '#ffb03e' : '#ff7a3e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9, -4);
        ctx.lineTo(-9 - len, 0);
        ctx.lineTo(-9, 4);
        ctx.stroke();
      }
      // Hull: outlined triangle with a notched tail.
      ctx.strokeStyle = ship.side === 'player' ? PLAYER_COLOR : ENEMY_COLOR;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    function drawBolts(ctx, g) {
      ctx.lineWidth = 2;
      for (const b of g.bolts) {
        const sp = Math.hypot(b.vx, b.vy) || 1;
        ctx.strokeStyle = b.owner === 'player' ? '#9ff2ff' : '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - (b.vx / sp) * BOLT_LEN, b.y - (b.vy / sp) * BOLT_LEN);
        ctx.stroke();
      }
    }

    function drawExplosions(ctx, g) {
      for (const ex of g.explosions) {
        const t = ex.frame / 45;
        ctx.globalAlpha = Math.max(0, 1 - t);
        // Expanding ring.
        ctx.strokeStyle = ex.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, 4 + t * 36, 0, Math.PI * 2);
        ctx.stroke();
        // Early white flash.
        if (ex.frame < 8) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex.x, ex.y, 10 - ex.frame, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Debris particles.
      for (const pt of g.particles) {
        ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / 40));
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - 1, pt.y - 1, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(90, 160, 255, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2;
      // Round-win pips: player on the left (cyan), enemy on the right (red).
      for (let i = 0; i < WINS_TO_TAKE_MATCH; i++) {
        ctx.fillStyle =
          i < g.playerWins ? PLAYER_COLOR : 'rgba(77, 216, 255, 0.2)';
        ctx.beginPath();
        ctx.arc(16 + i * 16, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          i < g.enemyWins ? ENEMY_COLOR : 'rgba(255, 90, 90, 0.2)';
        ctx.beginPath();
        ctx.arc(W - 16 - i * 16, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Wave number, centered.
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 12px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tk('wave') + ' ' + g.wave, W / 2, cy);
    }

    // Fuel bar (bottom-left) and score (bottom-right), overlaid on the field.
    function drawStatus(ctx, g) {
      const y = H - 14;
      ctx.font = 'bold 11px ' + MONO;
      ctx.textBaseline = 'middle';
      // Fuel.
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('fuel'), 10, y);
      const bx = 52;
      const bw = 80;
      ctx.strokeStyle = 'rgba(159, 179, 209, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, y - 5.5, bw, 11);
      const frac = g.player.fuel / FUEL_MAX;
      ctx.fillStyle = frac > 0.25 ? PLAYER_COLOR : ENEMY_COLOR;
      ctx.fillRect(bx + 2, y - 4, (bw - 4) * frac, 8);
      // Score.
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(
        tk('score') + ' ' + String(g.score).padStart(6, '0'),
        W - 10,
        y,
      );
    }

    function drawMenu(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
      ctx.fillRect(0, HUD_H, W, FIELD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PLAYER_COLOR;
      ctx.font = 'bold 30px ' + MONO;
      ctx.fillText(tk('title').toUpperCase(), W / 2, HUD_H + 150);
      ctx.fillStyle = '#9fb3d1';
      ctx.font = '11px ' + MONO;
      ctx.fillText(tk('controls'), W / 2, HUD_H + 195);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px ' + MONO;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 250,
        );
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, HUD_H, W, FIELD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const playerWon = g.playerWins >= WINS_TO_TAKE_MATCH;
      ctx.fillStyle = playerWon ? PLAYER_COLOR : ENEMY_COLOR;
      ctx.font = 'bold 24px ' + MONO;
      ctx.fillText(tk('gameOver'), W / 2, HUD_H + 140);
      // Match score and the round tally.
      ctx.font = '13px ' + MONO;
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk('score') + ' ' + String(g.score).padStart(6, '0'),
        W / 2,
        HUD_H + 185,
      );
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(g.playerWins + ' — ' + g.enemyWins, W / 2, HUD_H + 210);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 12px ' + MONO;
        ctx.fillText(
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          W / 2,
          HUD_H + 255,
        );
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#050810';
      ctx.fillRect(0, HUD_H, W, FIELD_H);
      drawStars(ctx, g);
      if (g.state !== 'menu') drawBolts(ctx, g);
      if (g.state === 'playing') {
        drawShip(ctx, g.player);
        drawShip(ctx, g.enemy);
      }
      drawExplosions(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'playing') drawStatus(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // --- sidebar icon ----------------------------------------------------

    function SpaceWarIcon(props) {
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
          stroke: 'rgba(90, 190, 255, 0.4)',
          strokeWidth: 2,
        }),
        // Two crossing starfighters (cyan up-right, red down-left).
        h('polygon', {
          points: '38,20 24,28 30,40',
          fill: 'none',
          stroke: PLAYER_COLOR,
          strokeWidth: 2.5,
          strokeLinejoin: 'round',
        }),
        h('polygon', {
          points: '26,44 40,36 34,24',
          fill: 'none',
          stroke: ENEMY_COLOR,
          strokeWidth: 2.5,
          strokeLinejoin: 'round',
        }),
        // Laser bolts flying out of their noses.
        h('line', {
          x1: 38,
          y1: 20,
          x2: 50,
          y2: 10,
          stroke: '#9ff2ff',
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        h('line', {
          x1: 26,
          y1: 44,
          x2: 14,
          y2: 54,
          stroke: '#ffd23e',
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        // A few stars.
        h('circle', { cx: 14, cy: 16, r: 1.5, fill: 'rgba(255,255,255,0.8)' }),
        h('circle', { cx: 50, cy: 46, r: 1.5, fill: 'rgba(255,255,255,0.6)' }),
        h('circle', { cx: 20, cy: 52, r: 1, fill: 'rgba(255,255,255,0.5)' }),
        h('circle', { cx: 48, cy: 24, r: 1, fill: 'rgba(255,255,255,0.5)' }),
      );
    }

    // --- panel component -------------------------------------------------

    function SpaceWarGame(props) {
      // Resolve the locale function from whichever props shape the host
      // provides (spread inject(), nested inject, or none), falling
      // back to the built-in English dictionary.
      const t =
        (props && props.inject && typeof props.inject.t === 'function' && props.inject.t) ||
        (props && typeof props.t === 'function' && props.t) ||
        ((key) => DICTS.en[key] || key);
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Bridge from the on-screen touch controls into the game state.
      const gameRef = useRef(null);
      // Touch device auto-detection: control bar + hint wording.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();
        gameRef.current = g;
        // Keys the game consumes; everything else is left to the browser.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'KeyA',
          'KeyD',
          'KeyW',
          'Space',
          'Enter',
        ]);

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          g.held.add(e.code);
          // One-shot actions ignore key repeat; held keys are tracked below.
          if (e.code === 'Enter' && !e.repeat) g.pressed.start = true;
        };
        const onKeyUp = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          g.held.delete(e.code);
        };
        // A window blur can swallow keyup events; drop all held keys.
        const onBlur = () => g.held.clear();

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
        // Touch: tapping the canvas starts from the menu / game-over
        // screens (same as Enter). During play the on-screen FIRE
        // button shoots, so canvas taps are ignored then.
        const onCanvasPointerDown = (e) => {
          if (g.state === 'menu' || g.state === 'gameover') {
            e.preventDefault();
            g.pressed.start = true;
          }
        };
        canvas.addEventListener('pointerdown', onCanvasPointerDown);

        // Letterbox the 720×480 scene into the wrapper, DPR-aware.
        let scale = 1;
        let dpr = 1;
        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          let vw = rect.width;
          let vh = rect.height;
          if (vw === 0 || vh === 0) {
            vw = 680; // fallback until the layout settles
            vh = 480;
          }
          vw = Math.max(0, vw - 16);
          vh = Math.max(0, vh - 16);
          scale = Math.min(vw / W, vh / H);
          if (!isFinite(scale) || scale <= 0) scale = 0.5;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);

        // Fixed 60 Hz simulation with an accumulator; render every frame.
        const STEP = 1000 / 60;
        let last = performance.now();
        let acc = 0;
        let raf = 0;
        const loop = (now) => {
          acc += Math.min(now - last, 100); // clamp long stalls
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (steps === 5) acc = 0; // still behind: drop the backlog
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onBlur);
          canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        };
      }, []);

      // ◀ ▶ ▲ are hold buttons adding/removing the same g.held codes
      // the keyboard adds/removes (pointer capture keeps the hold alive
      // when a finger slides off). FIRE holds 'Space' (the game fires
      // while Space is held, with its own cooldown) and additionally
      // taps-to-start on the menu / game-over screens. Keyboard input
      // is never gated.
      const holdProps = (keyCode) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          if (el.setPointerCapture) {
            try {
              el.setPointerCapture(e.pointerId);
            } catch (err) {
              // capture unsupported; pointerup/cancel still release
            }
          }
          const g = gameRef.current;
          if (g) g.held.add(keyCode);
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.held.delete(keyCode);
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.held.delete(keyCode);
        },
      });
      const fireProps = {
        onPointerDown: (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          if (el.setPointerCapture) {
            try {
              el.setPointerCapture(e.pointerId);
            } catch (err) {
              // capture unsupported; pointerup/cancel still release
            }
          }
          const g = gameRef.current;
          if (!g) return;
          g.held.add('Space');
          if (g.state === 'menu' || g.state === 'gameover') {
            g.pressed.start = true;
          }
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.held.delete('Space');
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.held.delete('Space');
        },
      };
      const ctlBtnStyle = {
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

      return h(
        'div',
        {
          ref: dev.rootRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
          },
        },
        // Header bar: panel title plus the controls hint.
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--dsw-alias-label-primary)',
              },
            },
            t('panel.label'),
          ),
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
            touchUIFlag ? t('controlsTouch') : t('controls'),
          ),
        ),
        // Canvas wrapper: fills the remaining space, canvas letterboxed.
        h(
          'div',
          {
            ref: wrapRef,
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
              display: 'block',
              background: '#000000',
              borderRadius: 4,
              // Touch-only: tap-to-start on the menu / game-over
              // screens; keep page gestures from double-tap-zooming.
              touchAction: 'manipulation',
            },
          }),
        ),
        // Touch-only control bar: ◀ ▶ turn holds + ▲ thrust hold +
        // FIRE (hold to shoot, tap to start). Hidden on desktop
        // (arrows / WASD / Space / Enter remain the only inputs
        // there). Keyboard input is never gated.
        dev.touchUI
          ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 16px',
                  paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))',
                  borderTop: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  flexShrink: 0,
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                },
              },
              h(
                'div',
                { style: { display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '◀',
                    ...holdProps('ArrowLeft'),
                    style: ctlBtnStyle,
                  },
                  '◀',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▶',
                    ...holdProps('ArrowRight'),
                    style: ctlBtnStyle,
                  },
                  '▶',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': '▲',
                    ...holdProps('ArrowUp'),
                    style: ctlBtnStyle,
                  },
                  '▲',
                ),
              ),
              h(
                'div',
                { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('fireBtn'),
                    ...fireProps,
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  t('fireBtn'),
                ),
              ),
            )
          : null,
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'space-war: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 40,
              locale: NS,
              label: () => t('panel.label'),
            },
            SpaceWarIcon,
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
            SpaceWarGame,
          ),
        );
      },
    };
  },
});