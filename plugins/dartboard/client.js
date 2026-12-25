// Dartboard — client panel plugin: pure Canvas 2D score-attack game.
// Loaded via the module loader; requires only react (CommonJS style, no ESM).
window.__ModuleLoader__.load({
  id: '@local/dartboard',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'dartboard.panel';
    const PANEL_ID = 'dartboard';

    const DICTS = {
      en: {
        'panel.label': 'Dartboard',
        title: 'Dartboard',
        controls: 'Hold to charge · Release to throw · Start: Enter',
        controlsTouch: 'Hold to charge · Release to throw · Start: tap',
        score: 'SCORE',
        darts: 'DARTS',
        round: 'ROUND',
        bull: 'BULL',
        best: 'BEST',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
        ratingPro: 'PRO',
        ratingGreat: 'GREAT',
        ratingGood: 'GOOD',
        ratingKeep: 'KEEP PRACTICING',
      },
      zh: {
        'panel.label': '飞镖',
        title: '飞镖',
        controls: '按住蓄力 · 松开投掷 · 开始：回车',
        controlsTouch: '按住蓄力 · 松开投掷 · 开始：点击',
        score: '分数',
        darts: '飞镖',
        round: '回合',
        bull: '靶心',
        best: '最佳',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
        ratingPro: '职业水准',
        ratingGreat: '表现出色',
        ratingGood: '不错',
        ratingKeep: '继续练习',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: hold-to-charge / release-to-throw and
    // tap-to-start already follow pointer events (touchAction
    // none pre-existing). The wave adds (a) per-pointerId
    // tracking so an extra finger cannot throw the dart early or
    // hijack the aim while charging (hover aim preserved), and
    // (b) touch wording variants. Keyboard start (Enter/Space)
    // is never gated. Auto-detected via ontouchstart /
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

    // ---- board geometry ----------------------------------------------------
    const W = 640;
    const H = 480;
    const HUD_H = 30;
    const CX = 400;
    const CY = 240;
    const R = 190;
    // ring boundaries, outside in: single-outer 190-130, triple 130-112,
    // single-inner 112-55, double 55-40, outer bull 40-16, bull 16-0.
    const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
    const SEG = Math.PI / 10;
    const TOTAL_ROUNDS = 3;
    const DARTS_PER_ROUND = 3;
    const CHARGE_FRAMES = 54; // ~0.9s to full power
    const BAND_LO = 70;
    const BAND_HI = 85;
    const FLIGHT_FRAMES = 14;
    const STUCK_FRAMES = 26;
    const THROW_ORIGIN = { x: 92, y: 340 };

    const COL = {
      black: '#15151c',
      cream: '#e9dfc4',
      red: '#cf3a3a',
      green: '#2f9e50',
      wire: 'rgba(214, 222, 240, 0.45)',
      gold: '#ffd23e',
    };

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    // ---- scoring ------------------------------------------------------------
    function scoreAt(x, y) {
      const dx = x - CX;
      const dy = y - CY;
      const r = Math.hypot(dx, dy);
      if (r > R) return { miss: true, value: 0, label: '', sector: -1 };
      if (r <= 16) return { miss: false, value: 50, label: tk('bull'), sector: 0 };
      if (r <= 40) return { miss: false, value: 25, label: tk('bull'), sector: 0 };
      let a = Math.atan2(dy, dx) + Math.PI / 2; // 0 at the top, clockwise
      if (a < 0) a += Math.PI * 2;
      const idx = Math.floor((a + SEG / 2) / SEG) % 20;
      const num = SECTORS[idx];
      let mult = 1;
      if (r > 112 && r <= 130) mult = 3;
      else if (r > 40 && r <= 55) mult = 2;
      const prefix = mult === 3 ? 'T' : mult === 2 ? 'D' : '';
      return { miss: false, value: num * mult, label: prefix + num, sector: num };
    }

    function ratingOf(score) {
      if (score >= 300) return tk('ratingPro');
      if (score >= 200) return tk('ratingGreat');
      if (score >= 120) return tk('ratingGood');
      return tk('ratingKeep');
    }

    // ---- game state ----------------------------------------------------------
    function createGame() {
      return {
        frame: 0,
        screen: 'menu', // menu | play | roundend | gameover
        phase: 'ready', // ready | charging | flying | stuck
        score: 0,
        round: 1,
        roundScore: 0,
        dartsThisRound: 0,
        power: 0,
        aim: { x: CX, y: CY },
        flying: null,
        stuck: [],
        falling: [],
        floats: [],
        flash: 0,
        prevSector: -1,
        lastLabel: '',
        bestValue: 0,
        bestLabel: '—',
        pressed: { start: false },
      };
    }

    function startGame(g) {
      g.screen = 'play';
      g.phase = 'ready';
      g.score = 0;
      g.round = 1;
      g.roundScore = 0;
      g.dartsThisRound = 0;
      g.power = 0;
      g.flying = null;
      g.stuck = [];
      g.falling = [];
      g.floats = [];
      g.flash = 0;
      g.prevSector = -1;
      g.lastLabel = '';
      g.bestValue = 0;
      g.bestLabel = '—';
    }

    function nextRound(g) {
      g.round += 1;
      g.dartsThisRound = 0;
      g.roundScore = 0;
      g.stuck = [];
      g.falling = [];
      g.flying = null;
      g.phase = 'ready';
      g.screen = 'play';
    }

    function throwDart(g) {
      const p = g.power;
      let d = 0;
      if (p < BAND_LO) d = BAND_LO - p;
      else if (p > BAND_HI) d = p - BAND_HI;
      const spread = d <= 0 ? 4 : 4 + Math.min(1, d / 30) * 18;
      const ax = clamp(g.aim.x, CX - R - 16, CX + R + 16);
      const ay = clamp(g.aim.y, CY - R - 16, CY + R + 16);
      const lx = ax + (Math.random() * 2 - 1) * spread;
      const ly = ay + (Math.random() * 2 - 1) * spread;
      g.flying = { x0: THROW_ORIGIN.x, y0: THROW_ORIGIN.y, tx: lx, ty: ly, t: 0 };
      g.phase = 'flying';
      g.power = 0;
    }

    function landDart(g, lx, ly) {
      const res = scoreAt(lx, ly);
      g.dartsThisRound += 1;
      if (res.miss) {
        g.lastLabel = '';
        g.prevSector = -1;
        g.phase = 'stuck';
        g.stuckTimer = STUCK_FRAMES;
        g.falling.push({
          x: lx,
          y: ly,
          vx: lx < CX ? -0.6 : 0.6,
          vy: 0,
          rot: Math.atan2(THROW_ORIGIN.y - ly, THROW_ORIGIN.x - lx) + Math.PI,
          vr: lx < CX ? -0.08 : 0.08,
          hold: 18,
        });
        return;
      }
      let bonus = 0;
      if (g.prevSector !== -1 && res.sector === g.prevSector) {
        bonus = 10;
        g.flash = 30;
        g.floats.push({ x: lx, y: ly - 14, t: 0 });
      }
      g.prevSector = res.sector;
      g.score += res.value + bonus;
      g.roundScore += res.value + bonus;
      g.lastLabel = res.label;
      if (res.value > g.bestValue) {
        g.bestValue = res.value;
        g.bestLabel = res.label;
      }
      g.stuck.push({
        x: lx,
        y: ly,
        back: Math.atan2(THROW_ORIGIN.y - ly, THROW_ORIGIN.x - lx),
      });
      g.phase = 'stuck';
      g.stuckTimer = STUCK_FRAMES;
    }

    function update(g) {
      g.frame += 1;
      if (g.flash > 0) g.flash -= 1;
      g.floats = g.floats.filter((f) => {
        f.t += 1;
        return f.t < 45;
      });
      for (const d of g.falling) {
        if (d.hold > 0) {
          d.hold -= 1;
          continue;
        }
        d.vy += 0.5;
        d.x += d.vx;
        d.y += d.vy;
        d.rot += d.vr;
      }
      g.falling = g.falling.filter((d) => d.y < H + 40);

      if (g.pressed.start) {
        if (g.screen === 'menu' || g.screen === 'gameover') startGame(g);
        else if (g.screen === 'roundend') nextRound(g);
        g.pressed.start = false;
      }

      if (g.screen !== 'play') return;

      if (g.phase === 'charging') {
        g.power = Math.min(100, g.power + 100 / CHARGE_FRAMES);
      } else if (g.phase === 'flying') {
        const d = g.flying;
        d.t += 1;
        if (d.t >= FLIGHT_FRAMES) {
          g.flying = null;
          landDart(g, d.tx, d.ty);
        }
      } else if (g.phase === 'stuck') {
        g.stuckTimer -= 1;
        if (g.stuckTimer <= 0) {
          if (g.dartsThisRound >= DARTS_PER_ROUND) {
            g.screen = g.round >= TOTAL_ROUNDS ? 'gameover' : 'roundend';
          } else {
            g.phase = 'ready';
          }
        }
      }
    }

    // ---- drawing -------------------------------------------------------------
    function sectorAngle(i) {
      return -Math.PI / 2 + i * SEG;
    }

    function wedge(ctx, r0, r1, a0, a1, fill) {
      ctx.beginPath();
      ctx.arc(CX, CY, r1, a0, a1);
      ctx.arc(CX, CY, r0, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function drawBoard(ctx) {
      // number ring backing
      ctx.beginPath();
      ctx.arc(CX, CY, 208, 0, Math.PI * 2);
      ctx.fillStyle = '#0e1424';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 140, 180, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // numbers
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f2f5ff';
      for (let i = 0; i < 20; i += 1) {
        const a = sectorAngle(i);
        ctx.fillText(
          String(SECTORS[i]),
          CX + Math.cos(a) * 199,
          CY + Math.sin(a) * 199,
        );
      }

      // board base (fills wire gaps)
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0a0e';
      ctx.fill();

      // sectors and rings
      for (let i = 0; i < 20; i += 1) {
        const a = sectorAngle(i);
        const a0 = a - SEG / 2;
        const a1 = a + SEG / 2;
        const base = i % 2 === 0 ? COL.black : COL.cream;
        const ring = i % 2 === 0 ? COL.red : COL.green;
        wedge(ctx, 130, R, a0, a1, base); // single outer
        wedge(ctx, 112, 130, a0, a1, ring); // triple ring
        wedge(ctx, 55, 112, a0, a1, base); // single inner
        wedge(ctx, 40, 55, a0, a1, ring); // double ring
      }

      // bulls
      ctx.beginPath();
      ctx.arc(CX, CY, 40, 0, Math.PI * 2);
      ctx.fillStyle = COL.green;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(CX, CY, 16, 0, Math.PI * 2);
      ctx.fillStyle = COL.red;
      ctx.fill();

      // shading: subtle radial gradient over the whole board
      const shade = ctx.createRadialGradient(CX, CY, 20, CX, CY, R);
      shade.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
      shade.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
      shade.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fillStyle = shade;
      ctx.fill();

      // wires: ring circles
      ctx.strokeStyle = COL.wire;
      ctx.lineWidth = 1;
      const rings = [R, 130, 112, 55, 40, 16];
      for (const r of rings) {
        ctx.beginPath();
        ctx.arc(CX, CY, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // wires: radial spider lines between sectors
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = 'rgba(214, 222, 240, 0.32)';
      for (let i = 0; i < 20; i += 1) {
        const a = sectorAngle(i) + SEG / 2;
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(a) * 16, CY + Math.sin(a) * 16);
        ctx.lineTo(CX + Math.cos(a) * R, CY + Math.sin(a) * R);
        ctx.stroke();
      }
      // outer rim
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(160, 175, 205, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    function drawDartShape(ctx, x, y, back) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(back);
      // tip embedded at (0, 0), body extends along +x (back toward thrower)
      ctx.fillStyle = '#e8eefc';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, -1.8);
      ctx.lineTo(-4, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9aa3b8';
      ctx.fillRect(0, -1.6, 8, 3.2); // barrel
      ctx.fillStyle = '#d7dce8';
      ctx.fillRect(8, -1.2, 14, 2.4); // shaft
      ctx.fillStyle = '#ff5555';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(30, -6);
      ctx.lineTo(28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(30, 6);
      ctx.lineTo(28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawThrowZone(ctx, g) {
      // arm and hand
      ctx.strokeStyle = '#3b466b';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(6, 396);
      ctx.lineTo(74, 352);
      ctx.stroke();
      ctx.fillStyle = '#c9a27a';
      ctx.beginPath();
      ctx.arc(84, 344, 9, 0, Math.PI * 2);
      ctx.fill();

      // nocked dart (ready / charging only)
      if (g.phase === 'ready' || g.phase === 'charging') {
        const ang = Math.atan2(CY - 344, CX - 84);
        const pull = (g.power / 100) * 10;
        const tipX = 84 + Math.cos(ang) * (22 - pull);
        const tipY = 344 + Math.sin(ang) * (22 - pull);
        drawDartShape(ctx, tipX, tipY, ang + Math.PI);
      }
    }

    function drawPowerBar(ctx, g) {
      const x = 36;
      const y = 120;
      const w = 16;
      const h = 230;
      ctx.fillStyle = '#0d1322';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#3a4258';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      // sweet band 70-85
      const bandTop = y + h * (1 - BAND_HI / 100);
      const bandBot = y + h * (1 - BAND_LO / 100);
      ctx.fillStyle = 'rgba(61, 220, 104, 0.22)';
      ctx.fillRect(x + 1, bandTop, w - 2, bandBot - bandTop);
      ctx.strokeStyle = 'rgba(61, 220, 104, 0.8)';
      ctx.beginPath();
      ctx.moveTo(x, bandTop);
      ctx.lineTo(x + w, bandTop);
      ctx.moveTo(x, bandBot);
      ctx.lineTo(x + w, bandBot);
      ctx.stroke();

      // fill
      const fh = (h - 2) * (g.power / 100);
      let fill = COL.gold;
      if (g.power > BAND_HI) fill = '#ff5555';
      else if (g.power >= BAND_LO) fill = '#3ddc68';
      if (fh > 0) {
        ctx.fillStyle = fill;
        ctx.fillRect(x + 1, y + h - 1 - fh, w - 2, fh);
      }
    }

    function drawAim(ctx, g) {
      const ax = clamp(g.aim.x, CX - R - 16, CX + R + 16);
      const ay = clamp(g.aim.y, CY - R - 16, CY + R + 16);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.moveTo(ax - 11, ay);
      ctx.lineTo(ax - 4, ay);
      ctx.moveTo(ax + 4, ay);
      ctx.lineTo(ax + 11, ay);
      ctx.moveTo(ax, ay - 11);
      ctx.lineTo(ax, ay - 4);
      ctx.moveTo(ax, ay + 4);
      ctx.lineTo(ax, ay + 11);
      ctx.stroke();
    }

    function drawDartGlyph(ctx, x, y, on) {
      ctx.fillStyle = on ? COL.gold : '#39415c';
      ctx.beginPath();
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x - 4, y - 4);
      ctx.lineTo(x - 2, y);
      ctx.lineTo(x - 4, y + 4);
      ctx.closePath();
      ctx.fill();
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#05070d';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 140, 180, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      const cy = HUD_H / 2 + 1;
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      ctx.fillStyle = COL.gold;
      ctx.fillText(tk('score') + ' ' + String(g.score).padStart(4, '0'), 10, cy);

      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(
        tk('round') + ' ' + Math.min(g.round, TOTAL_ROUNDS) + '/' + TOTAL_ROUNDS,
        150,
        cy,
      );

      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('darts'), 250, cy);
      const remaining = DARTS_PER_ROUND - g.dartsThisRound;
      for (let i = 0; i < DARTS_PER_ROUND; i += 1) {
        drawDartGlyph(ctx, 300 + i * 16, cy, i < remaining);
      }

      if (g.lastLabel) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(g.lastLabel, W - 105, cy);
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(
        tk('best') + ' ' + (g.bestValue > 0 ? g.bestLabel + ' = ' + g.bestValue : '—'),
        W - 10,
        cy,
      );
    }

    function blinkOn(g) {
      return (g.frame >> 4) % 2 === 0;
    }

    function centerText(ctx, text, y, font, fill) {
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fill;
      ctx.fillText(text, W / 2, y);
    }

    function drawOverlays(ctx, g) {
      if (g.screen === 'play') return;
      ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);

      if (g.screen === 'menu') {
        centerText(ctx, tk('title'), 170, 'bold 30px "Courier New", monospace', '#e8eefc');
        centerText(
          ctx,
          touchUIFlag ? tk('controlsTouch') : tk('controls'),
          218,
          '11px "Courier New", monospace',
          '#9fb3d1',
        );
        if (blinkOn(g)) {
          centerText(
          ctx,
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          272,
          'bold 13px "Courier New", monospace',
          COL.gold,
        );
        }
        return;
      }
      if (g.screen === 'roundend') {
        centerText(
          ctx,
          tk('round') + ' ' + g.round + ' · ' + tk('score') + ' ' + g.roundScore,
          200,
          'bold 18px "Courier New", monospace',
          '#e8eefc',
        );
        if (blinkOn(g)) {
          centerText(
          ctx,
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          258,
          'bold 13px "Courier New", monospace',
          COL.gold,
        );
        }
        return;
      }
      // gameover
      centerText(ctx, tk('gameOver'), 150, 'bold 26px "Courier New", monospace', '#ff5560');
      centerText(
        ctx,
        tk('score') + ' ' + g.score,
        198,
        'bold 18px "Courier New", monospace',
        COL.gold,
      );
      centerText(
        ctx,
        tk('best') + ' ' + (g.bestValue > 0 ? g.bestLabel + ' = ' + g.bestValue : '—'),
        226,
        '12px "Courier New", monospace',
        '#9fb3d1',
      );
      centerText(ctx, ratingOf(g.score), 258, 'bold 16px "Courier New", monospace', '#7ec8ff');
      if (blinkOn(g)) {
        centerText(
          ctx,
          touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
          306,
          'bold 13px "Courier New", monospace',
          COL.gold,
        );
      }
    }

    function draw(ctx, g) {
      // wall background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0d1326');
      bg.addColorStop(1, '#070a14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(0, H - 36, W, 36);

      drawBoard(ctx);

      if (g.screen === 'play') {
        drawThrowZone(ctx, g);
        drawPowerBar(ctx, g);
        if (g.phase === 'ready' || g.phase === 'charging') drawAim(ctx, g);
      }

      for (const d of g.stuck) drawDartShape(ctx, d.x, d.y, d.back);
      for (const d of g.falling) drawDartShape(ctx, d.x, d.y, d.rot);
      if (g.flying) {
        const d = g.flying;
        const u = Math.min(1, d.t / FLIGHT_FRAMES);
        const fx = d.x0 + (d.tx - d.x0) * u;
        const fy = d.y0 + (d.ty - d.y0) * u - 46 * Math.sin(Math.PI * u);
        drawDartShape(ctx, fx, fy, Math.atan2(d.y0 - fy, d.x0 - fx) + Math.PI);
      }

      if (g.flash > 0) {
        const a = g.flash / 30;
        ctx.strokeStyle = 'rgba(255, 210, 62, ' + (0.7 * a).toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(CX, CY, R + 6 + (30 - g.flash) * 1.2, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const f of g.floats) {
        const a = 1 - f.t / 45;
        ctx.font = 'bold 13px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 210, 62, ' + a.toFixed(3) + ')';
        ctx.fillText('+10', f.x, f.y - f.t * 0.6);
      }

      drawHUD(ctx, g);
      drawOverlays(ctx, g);
    }

    // ---- icon ----------------------------------------------------------------
    function DartboardIcon(props) {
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
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(212, 90, 90, 0.4)', strokeWidth: 2 }),
        h('circle', { cx: 28, cy: 37, r: 18, fill: '#161c30', stroke: 'rgba(200, 210, 235, 0.5)', strokeWidth: 1.5 }),
        h('circle', { cx: 28, cy: 37, r: 12, fill: 'none', stroke: '#cf3a3a', strokeWidth: 2.5 }),
        h('circle', { cx: 28, cy: 37, r: 6.5, fill: '#2f9e50' }),
        h('circle', { cx: 28, cy: 37, r: 2.6, fill: '#cf3a3a' }),
        h('line', { x1: 52, y1: 10, x2: 38, y2: 27, stroke: '#d7dce8', strokeWidth: 2 }),
        h('polygon', { points: '52,10 58.5,8.5 54.5,16.5', fill: '#ff5555' }),
        h('polygon', { points: '38,27 33.5,31.5 39.5,30.5', fill: '#9aa3b8' }),
      );
    }

    // ---- panel -----------------------------------------------------------------
    function DartboardGame(props) {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const t = props && props.t ? props.t : (key) => key;
      // Touch device auto-detection: wording variants +
      // pointerId tracking (input model unchanged).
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
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / W, ah / H);
          dpr = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = Math.round(W * scale * dpr);
          canvas.height = Math.round(H * scale * dpr);
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        }

        function resize() {
          const rect = wrap.getBoundingClientRect();
          vw = rect.width || 680;
          vh = rect.height || 520;
          applySize();
        }

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();

        function toLocal(e) {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) / scale,
            y: (e.clientY - r.top) / scale,
          };
        }

        // Per-pointerId tracking: the charging finger owns the
        // throw and the aim; extra fingers are ignored while
        // charging (hover aim when idle is preserved).
        let chargePointerId = null;
        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLocal(e);
          if (g.screen !== 'play') {
            g.aim.x = p.x;
            g.aim.y = p.y;
            g.pressed.start = true;
            return;
          }
          if (g.phase === 'ready') {
            if (chargePointerId !== null) return;
            chargePointerId = e.pointerId;
            g.aim.x = p.x;
            g.aim.y = p.y;
            g.phase = 'charging';
            g.power = 0;
          }
        };
        const onPointerMove = (e) => {
          if (
            g.phase === 'charging' &&
            chargePointerId !== null &&
            e.pointerId !== chargePointerId
          ) {
            return;
          }
          const p = toLocal(e);
          g.aim.x = clamp(p.x, 0, W);
          g.aim.y = clamp(p.y, 0, H);
        };
        const onPointerUp = (e) => {
          if (chargePointerId === null || e.pointerId !== chargePointerId) {
            return;
          }
          chargePointerId = null;
          if (g.screen === 'play' && g.phase === 'charging') throwDart(g);
        };
        const onKeyDown = (e) => {
          if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space') return;
          e.preventDefault();
          if (e.repeat) return;
          g.pressed.start = true;
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('keydown', onKeyDown);

        const STEP = 1000 / 60;
        let last = performance.now();
        let acc = 0;
        let raf = 0;

        function frame(now) {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            update(g);
            acc -= STEP;
            steps += 1;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        }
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
          ref: wrapRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            background: 'var(--dsw-alias-bg-layer-0)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '6px 10px',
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
              padding: 8,
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              touchAction: 'none',
              cursor: 'crosshair',
              userSelect: 'none',
              borderRadius: 8,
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
          'dartboard: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 52,
              locale: NS,
              label: () => t('panel.label'),
            },
            DartboardIcon,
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
            DartboardGame,
          ),
        );
      },
    };
  },
});