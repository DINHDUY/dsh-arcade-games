// Balloon Pop — a client panel plugin: a pointer-only arcade popping game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser on an HTML5 canvas; the host side
// of this bundle is a stub. Left-nav entry (sidebar.panellist, order 45)
// plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/balloon-pop',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'balloon-pop.panel';
    const PANEL_ID = 'balloon-pop';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share an identical key set.
    const DICTS = {
      en: {
        'panel.label': 'Balloon Pop',
        title: 'Balloon Pop',
        controls: 'Pop: click / tap balloons · Start: Enter',
        controlsTouch: 'Pop: tap balloons · Start: tap',
        score: 'SCORE',
        lives: 'LIVES',
        level: 'LV',
        combo: 'COMBO',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },

      zh: {
        'panel.label': '戳气球',
        title: '戳气球',
        controls: '戳气球：点击 / 触摸 · 开始：回车键',
        controlsTouch: '戳气球：点击气球 · 开始：点击屏幕',
        score: '分数',
        lives: '生命',
        level: '关卡',
        combo: '连击',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: popping already follows pointer taps (touchAction
    // none pre-existing). The wave adds (a) tap-to-start on the menu /
    // game-over screens (previously only Enter / Space started,
    // leaving touch-only users stuck), (b) touch wording variants.
    // Keyboard input (Enter / Space start) is never gated.
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation / pointer
    // changes.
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

    // ------------------------------------------------------------- constants
    const W = 560; // logical canvas width
    const H = 480; // logical canvas height
    const HUD_H = 34; // top HUD strip height
    const STEP = 1000 / 60; // fixed 60Hz simulation step (ms)
    const MAX_LIVES = 5;
    const COMBO_WINDOW = 72; // 1.2s at 60Hz
    const BASE_SPAWN = 120; // base spawn interval in ticks
    const MIN_SPAWN = 35; // fastest spawn interval
    const BALLOON_COLORS = [
      ['#ff8087', '#ff4d5a', '#c22736'], // red
      ['#ffc37e', '#ff9f43', '#cc6a12'], // orange
      ['#8def9f', '#3ddc68', '#1a9e3f'], // green
      ['#9ecbff', '#4aa8ff', '#1f6cc4'], // blue
      ['#d7a6ff', '#b06cf0', '#7a3cc0'], // purple
      ['#ffa9d2', '#ff6cb5', '#cc3a85'], // pink
    ];
    const GOLD_COLORS = ['#fff3b0', '#ffd23e', '#c98a00'];

    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[(Math.random() * arr.length) | 0];

    function levelOf(g) {
      return 1 + Math.floor(g.pops / 15);
    }
    function spawnInterval(g) {
      return Math.max(MIN_SPAWN, BASE_SPAWN - (levelOf(g) - 1) * 12);
    }

    // --------------------------------------------------------------- game state
    function makeClouds() {
      const clouds = [];
      for (let i = 0; i < 5; i++) {
        clouds.push({
          x: rand(-60, W),
          y: rand(20, H * 0.55),
          s: rand(0.55, 1.3),
          v: rand(0.12, 0.4),
        });
      }
      return clouds;
    }

    function createGame() {
      return {
        state: 'menu', // 'menu' | 'playing' | 'gameover'
        frame: 0,
        score: 0,
        lives: 3,
        pops: 0,
        combo: 0,
        comboTimer: 0,
        spawnTimer: 40,
        balloons: [],
        shards: [],
        rings: [],
        texts: [],
        clouds: makeClouds(),
        flash: 0,
        shake: 0,
        pressed: { start: false },
      };
    }

    function startGame(g) {
      g.state = 'playing';
      g.frame = 0;
      g.score = 0;
      g.lives = 3;
      g.pops = 0;
      g.combo = 0;
      g.comboTimer = 0;
      g.spawnTimer = 40;
      g.balloons = [];
      g.shards = [];
      g.rings = [];
      g.texts = [];
      g.flash = 0;
      g.shake = 0;
    }

    function loseLife(g) {
      g.lives -= 1;
      g.combo = 0;
      g.comboTimer = 0;
      g.flash = Math.max(g.flash, 12);
      g.shake = Math.max(g.shake, 10);
      if (g.lives <= 0) {
        g.lives = 0;
        g.state = 'gameover';
      }
    }

    function spawnBalloon(g) {
      const r = rand(14, 34);
      const level = levelOf(g);
      const bombChance = Math.min(0.2, 0.08 + (level - 1) * 0.02);
      const roll = Math.random();
      let kind = 'normal';
      if (roll < bombChance) kind = 'bomb';
      else if (roll < bombChance + 0.05) kind = 'gold';
      else if (roll < bombChance + 0.09) kind = 'heart';
      // smaller balloons float faster
      const vy = (0.5 + (34 - r) * 0.035) * (1 + 0.1 * (level - 1));
      g.balloons.push({
        x: 0,
        baseX: rand(34, W - 34),
        y: H + r + 8,
        r,
        vy,
        wobAmp: rand(8, 30),
        wobSpeed: rand(0.02, 0.05),
        wobPhase: rand(0, Math.PI * 2),
        kind,
        color: pick(BALLOON_COLORS),
      });
    }

    function scoreForSize(r) {
      if (r < 20) return 25; // small — hardest to hit
      if (r < 28) return 15; // medium
      return 10; // large
    }

    function spawnBurst(g, b, color, sparkly) {
      const n = 8 + ((Math.random() * 5) | 0); // 8–12 shards
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
        const sp = rand(1.2, 3.4);
        g.shards.push({
          x: b.x,
          y: b.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 0.6,
          rot: rand(0, Math.PI),
          vr: rand(-0.3, 0.3),
          size: rand(2, 4.5),
          life: 34,
          max: 34,
          color,
          sparkly: !!sparkly,
        });
      }
      g.rings.push({ x: b.x, y: b.y, r: b.r * 0.55, vr: 2.4, life: 16, max: 16, color });
    }

    function popBalloon(g, b) {
      if (b.kind === 'bomb') {
        // popping a bomb costs a life
        spawnBurst(g, b, '#3a3f4a', false);
        g.texts.push({ x: b.x, y: b.y - b.r, life: 42, str: '-1', color: '#ff3b3b', big: true });
        loseLife(g);
        return;
      }
      g.pops += 1;
      g.combo = g.comboTimer > 0 ? g.combo + 1 : 1;
      g.comboTimer = COMBO_WINDOW;
      let pts = 0;
      let str = '';
      let color = '#1c2b4a';
      if (b.kind === 'gold') {
        pts = 50;
        str = '+50';
        color = '#b8860b';
      } else if (b.kind === 'heart') {
        g.lives = Math.min(MAX_LIVES, g.lives + 1);
        str = '+1';
        color = '#e0356b';
      } else {
        pts = scoreForSize(b.r);
        str = '+' + pts;
      }
      if (g.combo >= 3) pts += 5 * g.combo;
      if (pts > 0) g.score += pts;
      g.texts.push({
        x: b.x,
        y: b.y - b.r * 0.6,
        life: 45,
        str: g.combo >= 3 ? str + ' ×' + g.combo : str,
        color,
        big: g.combo >= 3,
      });
      spawnBurst(g, b, b.kind === 'gold' ? '#ffd23e' : b.color[1], b.kind === 'gold');
    }

    // topmost matching balloon under (x, y)
    function popAt(g, x, y) {
      for (let i = g.balloons.length - 1; i >= 0; i--) {
        const b = g.balloons[i];
        const dx = x - b.x;
        const dy = y - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) {
          g.balloons.splice(i, 1);
          popBalloon(g, b);
          return true;
        }
      }
      return false;
    }

    // ----------------------------------------------------------- update (60Hz)
    function update(g) {
      g.frame++;
      for (const c of g.clouds) {
        c.x += c.v;
        if (c.x > W + 90) c.x = -90;
      }
      if (g.state !== 'playing') {
        if (g.pressed.start) {
          g.pressed.start = false;
          startGame(g);
        }
        return;
      }
      g.pressed.start = false;

      if (g.comboTimer > 0) {
        g.comboTimer--;
        if (g.comboTimer === 0) g.combo = 0;
      }
      if (g.flash > 0) g.flash--;
      if (g.shake > 0) g.shake--;

      g.spawnTimer--;
      if (g.spawnTimer <= 0) {
        spawnBalloon(g);
        g.spawnTimer = spawnInterval(g);
      }

      const kept = [];
      for (const b of g.balloons) {
        b.y -= b.vy;
        b.x = b.baseX + Math.sin(g.frame * b.wobSpeed + b.wobPhase) * b.wobAmp;
        if (b.y + b.r * 1.5 < 0) {
          // escaped off the top
          if (b.kind === 'normal') loseLife(g);
          continue;
        }
        kept.push(b);
      }
      g.balloons = kept;

      const shards = [];
      for (const p of g.shards) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.07;
        p.rot += p.vr;
        p.life--;
        if (p.life > 0) shards.push(p);
      }
      g.shards = shards;

      const rings = [];
      for (const r of g.rings) {
        r.r += r.vr;
        r.life--;
        if (r.life > 0) rings.push(r);
      }
      g.rings = rings;

      const texts = [];
      for (const t of g.texts) {
        t.y -= 0.8;
        t.life--;
        if (t.life > 0) texts.push(t);
      }
      g.texts = texts;
    }

    // ---------------------------------------------------------------- drawing
    function drawCloud(ctx, c) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.s, c.s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.arc(18, -6, 13, 0, Math.PI * 2);
      ctx.arc(36, 0, 15, 0, Math.PI * 2);
      ctx.arc(18, 7, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawStar(ctx, x, y, r, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r);
      ctx.fill();
      ctx.restore();
    }

    function heartPath(ctx, x, y, r) {
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.9);
      ctx.bezierCurveTo(x - r * 1.5, y + r * 0.05, x - r * 0.75, y - r * 1.05, x, y - r * 0.35);
      ctx.bezierCurveTo(x + r * 0.75, y - r * 1.05, x + r * 1.5, y + r * 0.05, x, y + r * 0.9);
      ctx.closePath();
    }

    function drawBalloon(ctx, b, frame) {
      const rx = b.r * 0.88;
      const ry = b.r;
      const sway = Math.sin(frame * b.wobSpeed + b.wobPhase);

      // wavy string (quadratic curve) from the knot
      const knotY = b.y + ry + 6;
      ctx.strokeStyle = 'rgba(60, 72, 96, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(b.x, knotY);
      ctx.quadraticCurveTo(b.x + sway * 7, knotY + 16, b.x - sway * 5, knotY + 30);
      ctx.stroke();

      if (b.kind === 'heart') {
        heartPath(ctx, b.x, b.y, b.r * 0.95);
        const hg = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r * 1.15);
        hg.addColorStop(0, '#ff9db8');
        hg.addColorStop(0.55, '#ff4d6d');
        hg.addColorStop(1, '#b81f44');
        ctx.fillStyle = hg;
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.ellipse(b.x - b.r * 0.38, b.y - b.r * 0.42, b.r * 0.22, b.r * 0.13, -0.6, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // body: shaded ellipse
      const colors = b.kind === 'bomb' ? ['#6a6f7a', '#181b22', '#000000'] : b.kind === 'gold' ? GOLD_COLORS : b.color;
      const bg = ctx.createRadialGradient(b.x - rx * 0.35, b.y - ry * 0.4, rx * 0.12, b.x, b.y, ry * 1.15);
      bg.addColorStop(0, colors[0]);
      bg.addColorStop(0.55, colors[1]);
      bg.addColorStop(1, colors[2]);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(b.x - rx * 0.38, b.y - ry * 0.42, rx * 0.28, ry * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // knot triangle
      ctx.fillStyle = colors[2];
      ctx.beginPath();
      ctx.moveTo(b.x - 4.5, knotY);
      ctx.lineTo(b.x + 4.5, knotY);
      ctx.lineTo(b.x, b.y + ry - 2);
      ctx.closePath();
      ctx.fill();

      if (b.kind === 'bomb') {
        // fuse + spark
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - ry + 1);
        ctx.quadraticCurveTo(b.x + 8, b.y - ry - 8, b.x + 4, b.y - ry - 14);
        ctx.stroke();
        const flick = 1.6 + Math.sin(frame * 0.6) * 0.8;
        ctx.fillStyle = '#ffb020';
        ctx.beginPath();
        ctx.arc(b.x + 4, b.y - ry - 15, flick, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff2a8';
        ctx.beginPath();
        ctx.arc(b.x + 4, b.y - ry - 15, flick * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      if (b.kind === 'gold') {
        // orbiting sparkles
        for (let i = 0; i < 3; i++) {
          const a = frame * 0.07 + i * 2.1;
          drawStar(ctx, b.x + Math.cos(a) * b.r * 1.35, b.y + Math.sin(a) * b.r * 1.35, 3.2, '#ffe27a');
        }
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(110, 145, 190, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.font = 'bold 12px system-ui, "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';

      // score — left
      ctx.fillStyle = '#1c2b4a';
      ctx.textAlign = 'left';
      ctx.fillText(tk('score') + ' ' + g.score, 10, HUD_H / 2 + 1);

      // lives — center: small balloon glyphs
      ctx.textAlign = 'left';
      const label = tk('lives');
      const lw = ctx.measureText(label).width;
      const glyphW = 15;
      const totalW = lw + 6 + g.lives * glyphW;
      const startX = (W - totalW) / 2;
      ctx.fillStyle = '#1c2b4a';
      ctx.fillText(label, startX, HUD_H / 2 + 1);
      for (let i = 0; i < g.lives; i++) {
        const gx = startX + lw + 10 + i * glyphW + 5;
        const gy = HUD_H / 2;
        ctx.fillStyle = '#ff4d5a';
        ctx.beginPath();
        ctx.ellipse(gx, gy - 1, 4.2, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c22736';
        ctx.beginPath();
        ctx.moveTo(gx - 1.8, gy + 4.6);
        ctx.lineTo(gx + 1.8, gy + 4.6);
        ctx.lineTo(gx, gy + 3);
        ctx.closePath();
        ctx.fill();
      }

      // level — right
      ctx.fillStyle = '#1c2b4a';
      ctx.textAlign = 'right';
      ctx.fillText(tk('level') + ' ' + levelOf(g), W - 10, HUD_H / 2 + 1);

      // combo — below the HUD when active
      if (g.comboTimer > 0 && g.combo >= 2) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 15px system-ui, "Segoe UI", sans-serif';
        ctx.fillStyle = '#e07b00';
        ctx.fillText(tk('combo') + ' ×' + g.combo, W / 2, HUD_H + 18);
      }
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(238, 247, 255, 0.88)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      const blink = (g.frame >> 4) % 2 === 0;
      if (g.state === 'menu') {
        ctx.fillStyle = '#1c2b4a';
        ctx.font = 'bold 30px system-ui, "Segoe UI", sans-serif';
        ctx.fillText(tk('title'), W / 2, H / 2 - 48);
        ctx.font = '13px system-ui, "Segoe UI", sans-serif';
        ctx.fillStyle = '#4a5b7c';
        ctx.fillText(
          touchUIFlag ? tk('controlsTouch') : tk('controls'),
          W / 2,
          H / 2 - 12,
        );
        if (blink) {
          ctx.fillStyle = '#e0455a';
          ctx.font = 'bold 15px system-ui, "Segoe UI", sans-serif';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 34,
          );
        }
      } else if (g.state === 'gameover') {
        ctx.fillStyle = '#e0455a';
        ctx.font = 'bold 30px system-ui, "Segoe UI", sans-serif';
        ctx.fillText(tk('gameOver'), W / 2, H / 2 - 48);
        ctx.fillStyle = '#1c2b4a';
        ctx.font = 'bold 18px system-ui, "Segoe UI", sans-serif';
        ctx.fillText(tk('score') + ' ' + g.score, W / 2, H / 2 - 8);
        if (blink) {
          ctx.fillStyle = '#e0455a';
          ctx.font = 'bold 15px system-ui, "Segoe UI", sans-serif';
          ctx.fillText(
            touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
            W / 2,
            H / 2 + 34,
          );
        }
      }
    }

    function draw(ctx, g) {
      ctx.save();
      if (g.shake > 0) {
        ctx.translate(rand(-g.shake * 0.5, g.shake * 0.5), rand(-g.shake * 0.5, g.shake * 0.5));
      }
      // sky gradient: light blue → white
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#8ec9f5');
      sky.addColorStop(1, '#ffffff');
      ctx.fillStyle = sky;
      ctx.fillRect(-12, -12, W + 24, H + 24);

      for (const c of g.clouds) drawCloud(ctx, c);
      for (const b of g.balloons) drawBalloon(ctx, b, g.frame);

      // burst rings
      for (const r of g.rings) {
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = Math.max(0, r.life / r.max) * 0.8;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // shards
      for (const p of g.shards) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        if (p.sparkly) {
          drawStar(ctx, p.x, p.y, p.size + 1.5, p.color);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
      // floating score texts
      ctx.textAlign = 'center';
      for (const t of g.texts) {
        ctx.globalAlpha = Math.max(0, Math.min(1, t.life / 20));
        ctx.fillStyle = t.color;
        ctx.font = (t.big ? 'bold 15px' : 'bold 13px') + ' system-ui, "Segoe UI", sans-serif';
        ctx.fillText(t.str, t.x, t.y);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      drawHUD(ctx, g);

      if (g.flash > 0) {
        ctx.fillStyle = 'rgba(255, 42, 42, ' + (0.38 * (g.flash / 12)).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (g.state === 'menu' || g.state === 'gameover') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------- icon
    function BalloonPopIcon(props) {
      return h(
        'svg',
        { viewBox: '0 0 64 64', 'aria-hidden': true, width: props && props.size ? props.size : 20, height: props && props.size ? props.size : 20 },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(255, 99, 110, 0.45)', 'stroke-width': 2 }),
        h('ellipse', { cx: 28, cy: 27, rx: 12.5, ry: 15.5, fill: '#ff4d5a' }),
        h('ellipse', { cx: 23.5, cy: 20.5, rx: 3.8, ry: 5.6, fill: 'rgba(255,255,255,0.7)', transform: 'rotate(-25 23.5 20.5)' }),
        h('path', { d: 'M23.5 42.5 L32.5 42.5 L28 38.5 Z', fill: '#c22736' }),
        h('path', { d: 'M28 42.5 Q32 49 26 55', stroke: '#9fb3d1', 'stroke-width': 1.5, fill: 'none' }),
        h('path', {
          d: 'M46 12 L51 7 M50 17 L56 15.5 M43.5 9 L43.5 3.5',
          stroke: '#ffd23e',
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
          fill: 'none',
        }),
        h('circle', { cx: 52, cy: 24, r: 2, fill: '#ffd23e' }),
      );
    }

    // ------------------------------------------------------------------- game
    function BalloonPopGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: tap-to-start + wording variants.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        const g = createGame();
        let scale = 1;
        let raf = 0;
        let last = performance.now();
        let acc = 0;

        function resize() {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (!aw || !ah) {
            aw = window.innerWidth * 0.6;
            ah = window.innerHeight * 0.6;
            if (!aw || !ah) {
              aw = 680;
              ah = 480;
            }
          }
          aw = Math.max(10, aw);
          ah = Math.max(10, ah);
          scale = Math.min(aw / W, ah / H);
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(W * scale * dpr);
          canvas.height = Math.round(H * scale * dpr);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        }

        function onPointerDown(e) {
          e.preventDefault();
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (g.state !== 'playing') {
            // Touch: tapping the canvas starts from the menu /
            // game-over screens (Enter / Space still work everywhere).
            if (g.state === 'menu' || g.state === 'gameover') {
              g.pressed.start = true;
            }
            return;
          }
          if (scale <= 0) return;
          const rect = canvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / scale;
          const y = (e.clientY - rect.top) / scale;
          popAt(g, x, y);
        }

        function onKeyDown(e) {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            g.pressed.start = true;
          }
        }

        function frame(now) {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps++;
          }
          if (acc > STEP * 5) acc = 0;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          ctx.clearRect(0, 0, W, H);
          draw(ctx, g);
          raf = requestAnimationFrame(frame);
        }

        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
        window.addEventListener('keydown', onKeyDown);
        raf = requestAnimationFrame(frame);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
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
            background: 'var(--dsw-alias-bg-layer-1, #fff)',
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
              padding: '8px 12px',
              borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(0,0,0,0.12))',
              background: 'var(--dsw-alias-bg-layer-1, #fff)',
              flex: '0 0 auto',
            },
          },
          h(
            'span',
            { style: { fontWeight: 700, fontSize: 15, color: 'var(--dsw-alias-label, inherit)' } },
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary, rgba(0,0,0,0.55))',
                textAlign: 'right',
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
            'aria-label': tk('title'),
            style: { touchAction: 'none', cursor: 'pointer', background: '#8ec9f5' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'balloon-pop: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 45,
              locale: NS,
              label: () => t('panel.label'),
            },
            BalloonPopIcon,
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
            BalloonPopGame,
          ),
        );
      },
    };
  },
});