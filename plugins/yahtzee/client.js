// Yahtzee — a client panel plugin: the classic five-dice game presented as
// a native Harness Web UI panel. Everything (game loop, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 88) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/yahtzee',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'yahtzee.panel';
    const PANEL_ID = 'yahtzee';

    // Locale dictionaries (en / zh). The browser locale package falls
    // back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Yahtzee',
        title: 'Yahtzee',
        controls: 'Roll: Space · Hold: click a die or keys 1–5 · Restart: R',
        controlsTouch: 'Tap a die to hold · Tap ROLL to roll · Tap to restart',
        turn: 'TURN',
        score: 'SCORE',
        youWin: 'YOU WIN',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
        roll: 'ROLL',
        catOnes: 'Ones',
        catTwos: 'Twos',
        catThrees: 'Threes',
        catFours: 'Fours',
        catFives: 'Fives',
        catSixes: 'Sixes',
        catBonus: 'Bonus',
        catThreeKind: '3 of a Kind',
        catFourKind: '4 of a Kind',
        catFullHouse: 'Full House',
        catSmallStraight: 'Small Straight',
        catLargeStraight: 'Large Straight',
        catChance: 'Chance',
        catYahtzee: 'Yahtzee',
      },

      zh: {
        'panel.label': '雅zee',
        title: '雅zee',
        controls: '掷骰：空格 · 保留：点击骰子或数字键 1–5 · 重开：R',
        controlsTouch: '点按骰子保留 · 点按掷骰按钮 · 点击重开',
        turn: '回合',
        score: '总分',
        youWin: '你赢了',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
        roll: '掷骰',
        catOnes: '一点',
        catTwos: '二点',
        catThrees: '三点',
        catFours: '四点',
        catFives: '五点',
        catSixes: '六点',
        catBonus: '奖励',
        catThreeKind: '三条',
        catFourKind: '四条',
        catFullHouse: '葫芦',
        catSmallStraight: '小顺',
        catLargeStraight: '大顺',
        catChance: '机会',
        catYahtzee: '雅zee',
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
    // Touch support: die-hold taps, the ROLL-button tap and
    // scorecard-row taps already existed, and menu/over taps
    // start/restart natively; the wave adds wording variants only.
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation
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

    // Logical canvas size (letterbox-scaled to fit the wrapper).
    const W = 860;
    const H = 620;
    const STEP = 1000 / 60;

    // Layout.
    const HUD_H = 40;
    const LEFT_W = 540;
    const DICE_SIZE = 78;
    const DICE_GAP = 16;
    const DICE_ROW_W = DICE_SIZE * 5 + DICE_GAP * 4; // 454
    const DICE_X0 = Math.round((LEFT_W - DICE_ROW_W) / 2); // 43
    const DICE_Y = 170;
    const DICE_LIFT = 8;
    const ROLL_BTN = { x: 180, y: 330, w: 180, h: 52 };
    const SCORE_X = 556;
    const SCORE_W = W - SCORE_X - 16; // 288
    const ROW_H = 36;
    const ROWS_Y0 = 64;
    const BONUS_Y = ROWS_Y0 + ROW_H * 6 + 8; // 288
    const LOWER_Y0 = BONUS_Y + ROW_H + 8; // 332
    const PANEL_Y0 = ROWS_Y0 - 12;
    const PANEL_Y1 = LOWER_Y0 + ROW_H * 7 + 12;

    const UPPER_KEYS = [
      'catOnes',
      'catTwos',
      'catThrees',
      'catFours',
      'catFives',
      'catSixes',
    ];
    const LOWER_KEYS = [
      'catThreeKind',
      'catFourKind',
      'catFullHouse',
      'catSmallStraight',
      'catLargeStraight',
      'catChance',
      'catYahtzee',
    ];

    // Pip layouts per face, in fractional die coordinates.
    const PIPS = {
      1: [[0.5, 0.5]],
      2: [
        [0.28, 0.28],
        [0.72, 0.72],
      ],
      3: [
        [0.25, 0.25],
        [0.5, 0.5],
        [0.75, 0.75],
      ],
      4: [
        [0.28, 0.28],
        [0.72, 0.28],
        [0.28, 0.72],
        [0.72, 0.72],
      ],
      5: [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.5, 0.5],
        [0.25, 0.75],
        [0.75, 0.75],
      ],
      6: [
        [0.28, 0.22],
        [0.72, 0.22],
        [0.28, 0.5],
        [0.72, 0.5],
        [0.28, 0.78],
        [0.72, 0.78],
      ],
    };

    // ---- Game rules ----------------------------------------------------

    function diceSum(dice) {
      let s = 0;
      for (const d of dice) s += d;
      return s;
    }

    function faceSum(dice, face) {
      let s = 0;
      for (const d of dice) if (d === face) s += face;
      return s;
    }

    function maxCount(dice) {
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (const d of dice) counts[d]++;
      return Math.max(...counts.slice(1));
    }

    function kindSum(dice, k) {
      return maxCount(dice) >= k ? diceSum(dice) : 0;
    }

    function isFullHouse(dice) {
      const counts = [0, 0, 0, 0, 0, 0, 0];
      for (const d of dice) counts[d]++;
      const sorted = counts
        .slice(1)
        .filter((c) => c > 0)
        .sort((a, b) => b - a)
        .join(',');
      return sorted === '3,2' || sorted === '2,2,1';
    }

    function hasRun(dice, len) {
      const uniq = [...new Set(dice)].sort((a, b) => a - b);
      let run = 1;
      for (let i = 1; i < uniq.length; i++) {
        if (uniq[i] === uniq[i - 1] + 1) {
          run++;
          if (run >= len) return true;
        } else {
          run = 1;
        }
      }
      return uniq.length >= len && run >= len;
    }

    function categoryValue(key, dice) {
      switch (key) {
        case 'catOnes':
          return faceSum(dice, 1);
        case 'catTwos':
          return faceSum(dice, 2);
        case 'catThrees':
          return faceSum(dice, 3);
        case 'catFours':
          return faceSum(dice, 4);
        case 'catFives':
          return faceSum(dice, 5);
        case 'catSixes':
          return faceSum(dice, 6);
        case 'catThreeKind':
          return kindSum(dice, 3);
        case 'catFourKind':
          return kindSum(dice, 4);
        case 'catFullHouse':
          return isFullHouse(dice) ? 25 : 0;
        case 'catSmallStraight':
          return hasRun(dice, 4) ? 30 : 0;
        case 'catLargeStraight':
          return hasRun(dice, 5) ? 40 : 0;
        case 'catChance':
          return diceSum(dice);
        case 'catYahtzee':
          return dice.every((d) => d === dice[0]) ? 50 : 0;
        default:
          return 0;
      }
    }

    function createGame() {
      return {
        frame: 0,
        phase: 'menu', // menu | playing | over
        win: false,
        turn: 1,
        dice: [1, 1, 1, 1, 1],
        held: [false, false, false, false, false],
        rollsLeft: 3,
        rolledThisTurn: false,
        tumble: 0, // frames of tumble animation remaining
        scores: {}, // category key -> locked value
        yahtzeeBonus: false, // +100 already awarded this game
      };
    }

    function startGame(g) {
      const fresh = createGame();
      Object.assign(g, fresh, { phase: 'playing' });
    }

    function upperSubtotal(g) {
      let s = 0;
      for (const k of UPPER_KEYS) s += g.scores[k] || 0;
      return s;
    }

    function totalScore(g) {
      let s = upperSubtotal(g);
      for (const k of LOWER_KEYS) s += g.scores[k] || 0;
      if (upperSubtotal(g) >= 63) s += 35;
      if (g.yahtzeeBonus) s += 100;
      return s;
    }

    function doRoll(g) {
      if (g.phase !== 'playing' || g.tumble > 0 || g.rollsLeft <= 0) return;
      for (let i = 0; i < 5; i++) {
        if (!g.held[i]) g.dice[i] = 1 + Math.floor(Math.random() * 6);
      }
      g.rollsLeft--;
      g.rolledThisTurn = true;
      g.tumble = 18; // ~300ms at 60Hz
    }

    function finishRoll(g) {
      g.tumble = 0;
      // Yahtzee bonus: rolled another Yahtzee after scoring the category.
      if (
        g.dice.every((d) => d === g.dice[0]) &&
        g.scores.catYahtzee !== undefined &&
        !g.yahtzeeBonus
      ) {
        g.yahtzeeBonus = true;
      }
    }

    function scoreCategory(g, key) {
      if (
        g.phase !== 'playing' ||
        g.tumble > 0 ||
        !g.rolledThisTurn ||
        g.scores[key] !== undefined
      ) {
        return;
      }
      g.scores[key] = categoryValue(key, g.dice);
      g.turn++;
      g.held = [false, false, false, false, false];
      g.rollsLeft = 3;
      g.rolledThisTurn = false;
      if (g.turn > 13) {
        g.phase = 'over';
        g.win = totalScore(g) >= 300;
      }
    }

    function updateGame(g) {
      g.frame++;
      if (g.tumble > 0) {
        g.tumble--;
        if (g.tumble === 0) finishRoll(g);
      }
    }

    // ---- Drawing helpers ------------------------------------------------

    function rr(ctx, x, y, w, hgt, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hgt, r);
      ctx.arcTo(x + w, y + hgt, x, y + hgt, r);
      ctx.arcTo(x, y + hgt, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawDie(ctx, x, y, face, held) {
      const s = DICE_SIZE;
      ctx.save();
      if (held) {
        ctx.shadowColor = 'rgba(255, 184, 77, 0.85)';
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = held ? '#ffd98a' : '#f5f7fa';
      rr(ctx, x, y, s, s, 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = held ? 'rgba(160, 100, 20, 0.6)' : 'rgba(20, 30, 50, 0.35)';
      ctx.lineWidth = 1.5;
      rr(ctx, x, y, s, s, 10);
      ctx.stroke();
      // Pips.
      ctx.fillStyle = '#1c2430';
      const pips = PIPS[face] || PIPS[1];
      const pr = s * 0.07;
      for (const [fx, fy] of pips) {
        ctx.beginPath();
        ctx.arc(x + fx * s, y + fy * s, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // Small bracket glyph above held dice.
      if (held) {
        ctx.strokeStyle = '#ffb84d';
        ctx.lineWidth = 2;
        const by = y - 10;
        ctx.beginPath();
        ctx.moveTo(x + 8, by - 6);
        ctx.lineTo(x + 2, by - 6);
        ctx.lineTo(x + 2, by);
        ctx.moveTo(x + s - 8, by - 6);
        ctx.lineTo(x + s - 2, by - 6);
        ctx.lineTo(x + s - 2, by);
        ctx.stroke();
      }
    }

    function drawButton(ctx, b, label, enabled) {
      ctx.save();
      ctx.fillStyle = enabled ? '#e8b23a' : 'rgba(232, 178, 58, 0.25)';
      rr(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.strokeStyle = enabled ? 'rgba(90, 55, 0, 0.5)' : 'rgba(90, 55, 0, 0.2)';
      ctx.lineWidth = 1.5;
      rr(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.stroke();
      ctx.fillStyle = enabled ? '#241a05' : 'rgba(36, 26, 5, 0.4)';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
      ctx.restore();
    }

    function drawScorecard(ctx, g) {
      // Panel.
      ctx.save();
      ctx.fillStyle = 'rgba(6, 18, 12, 0.72)';
      rr(ctx, SCORE_X, PANEL_Y0, SCORE_W, PANEL_Y1 - PANEL_Y0, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      rr(ctx, SCORE_X, PANEL_Y0, SCORE_W, PANEL_Y1 - PANEL_Y0, 10);
      ctx.stroke();

      const nameX = SCORE_X + 12;
      const previewX = SCORE_X + SCORE_W - 76;
      const valueX = SCORE_X + SCORE_W - 12;
      const dice = g.dice;

      const drawRow = (key, y) => {
        const used = g.scores[key] !== undefined;
        ctx.font = '13px system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = used ? 'rgba(232, 238, 252, 0.35)' : '#e8eefc';
        ctx.fillText(tk(key), nameX, y + ROW_H / 2);
        if (used) {
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillStyle = 'rgba(232, 238, 252, 0.75)';
          ctx.fillText(String(g.scores[key]), valueX, y + ROW_H / 2);
        } else if (g.rolledThisTurn) {
          // Live preview of the value this category would take.
          ctx.font = '12px system-ui, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillStyle = 'rgba(138, 160, 184, 0.8)';
          ctx.fillText(String(categoryValue(key, dice)), previewX, y + ROW_H / 2);
        }
      };

      UPPER_KEYS.forEach((k, i) => drawRow(k, ROWS_Y0 + i * ROW_H));

      // Bonus row (potential: +35 when upper subtotal >= 63).
      const sub = upperSubtotal(g);
      const bonusEarned = g.scores.catBonus !== undefined || sub >= 63;
      ctx.font = '13px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = bonusEarned ? '#8be28b' : '#e8eefc';
      ctx.fillText(tk('catBonus'), nameX, BONUS_Y + ROW_H / 2);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = sub >= 63 ? '#8be28b' : 'rgba(138, 160, 184, 0.8)';
      ctx.fillText(sub >= 63 ? '35' : '0', valueX, BONUS_Y + ROW_H / 2);

      // Divider between upper (incl. bonus) and lower sections.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.beginPath();
      ctx.moveTo(SCORE_X + 10, BONUS_Y + ROW_H + 4);
      ctx.lineTo(SCORE_X + SCORE_W - 10, BONUS_Y + ROW_H + 4);
      ctx.stroke();

      LOWER_KEYS.forEach((k, i) => drawRow(k, LOWER_Y0 + i * ROW_H));
      ctx.restore();
    }

    function drawHud(ctx, g) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        tk('turn') + ' ' + Math.min(g.turn, 13) + '/13',
        14,
        HUD_H / 2,
      );
      ctx.textAlign = 'right';
      ctx.fillText(tk('score') + ' ' + totalScore(g), W - 14, HUD_H / 2);
      ctx.restore();
    }

    function drawOverlay(ctx, g) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 10, 7, 0.85)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cx = W / 2;
      if (g.phase === 'menu') {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 36px system-ui, sans-serif';
        ctx.fillText(tk('title'), cx, 240);
        ctx.fillStyle = 'rgba(232, 238, 252, 0.75)';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), cx, 292);
      } else {
        ctx.fillStyle = g.win ? '#ffd23e' : '#ff6b6b';
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.fillText(g.win ? tk('youWin') : tk('gameOver'), cx, 220);
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText(tk('score') + ' ' + totalScore(g), cx, 278);
      }
      // Blinking prompt.
      if (Math.floor(g.frame / 30) % 2 === 0) {
        ctx.fillStyle = 'rgba(232, 238, 252, 0.9)';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), cx, 350);
      }
      ctx.restore();
    }

    function draw(ctx, g) {
      // Dark felt background.
      ctx.fillStyle = '#123524';
      ctx.fillRect(0, 0, W, H);

      drawHud(ctx, g);

      if (g.phase !== 'menu') {
        // Dice (center-left).
        for (let i = 0; i < 5; i++) {
          const x = DICE_X0 + i * (DICE_SIZE + DICE_GAP);
          const y = DICE_Y - (g.held[i] ? DICE_LIFT : 0);
          const face =
            g.tumble > 0
              ? 1 + ((g.frame * 7 + i * 3 + Math.floor(g.frame / 2)) % 6)
              : g.dice[i];
          drawDie(ctx, x, y, face, g.held[i] && g.tumble === 0);
        }

        // Roll button + rolls-remaining dots.
        const canRoll =
          g.phase === 'playing' && g.tumble === 0 && g.rollsLeft > 0;
        drawButton(ctx, ROLL_BTN, tk('roll'), canRoll);
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(
            W / 2 - 24 + i * 24,
            ROLL_BTN.y + ROLL_BTN.h + 22,
            5,
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = i < g.rollsLeft ? '#e8b23a' : 'rgba(255,255,255,0.15)';
          ctx.fill();
        }

        drawScorecard(ctx, g);
      }

      if (g.phase === 'menu' || g.phase === 'over') {
        drawOverlay(ctx, g);
      }
    }

    // ---- Components -----------------------------------------------------

    function YahtzeeIcon(props) {
      return h('svg', {
        viewBox: '0 0 64 64',
        width: props.size || 20,
        height: props.size || 20,
        'aria-hidden': true,
      }, [
        h('rect', {
          key: 'tile',
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(240, 180, 60, 0.45)',
          'stroke-width': 2,
        }),
        h('rect', { key: 'd1', x: 7, y: 30, width: 16, height: 16, rx: 3, fill: '#f0b429' }),
        h('rect', { key: 'd2', x: 24, y: 16, width: 16, height: 16, rx: 3, fill: '#2dd4bf' }),
        h('rect', { key: 'd3', x: 41, y: 30, width: 16, height: 16, rx: 3, fill: '#a78bfa' }),
        h('circle', { key: 'p1a', cx: 11, cy: 34, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p1b', cx: 19, cy: 42, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p2a', cx: 28, cy: 20, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p2b', cx: 36, cy: 28, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p2c', cx: 32, cy: 24, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p3a', cx: 45, cy: 34, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p3b', cx: 53, cy: 34, r: 1.8, fill: '#0b1020' }),
        h('circle', { key: 'p3c', cx: 49, cy: 42, r: 1.8, fill: '#0b1020' }),
      ]);
    }

    function YahtzeeGame(props) {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const gameRef = useRef(createGame());
      // Touch device auto-detection: tap-based wording. Die-hold,
      // ROLL-button and scorecard taps already existed and
      // menu/over taps start/restart natively; only wording
      // changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        const g = gameRef.current;

        let scale = 1;
        let dpr = 1;

        const wrapper = canvas.parentElement;
        const applySize = () => {
          const rect = wrapper ? wrapper.getBoundingClientRect() : null;
          const vw = rect && rect.width > 0 ? rect.width : W;
          const vh = rect && rect.height > 0 ? rect.height : H;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(vw / W, vh / H);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };
        applySize();
        const ro = new ResizeObserver(applySize);
        if (wrapper) ro.observe(wrapper);

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const loop = (now) => {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP && steps < 5) {
            updateGame(g);
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        const onKeyDown = (e) => {
          const code = e.code;
          const isGame =
            code === 'Space' ||
            code === 'Enter' ||
            code === 'KeyR' ||
            /^Digit[1-5]$/.test(code) ||
            /^Numpad[1-5]$/.test(code);
          if (!isGame) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.phase === 'menu' || g.phase === 'over') {
            if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
              startGame(g);
            }
            return;
          }
          if (code === 'KeyR') {
            startGame(g); // restart anytime
            return;
          }
          if (code === 'Space') {
            doRoll(g);
            return;
          }
          const m = code.match(/^(?:Digit|Numpad)([1-5])$/);
          if (m && g.tumble === 0) {
            const i = Number(m[1]) - 1;
            g.held[i] = !g.held[i];
          }
        };
        window.addEventListener('keydown', onKeyDown);

        const onPointer = (e) => {
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const lx = (e.clientX - rect.left) * (W / rect.width);
          const ly = (e.clientY - rect.top) * (H / rect.height);
          if (g.phase === 'menu' || g.phase === 'over') {
            startGame(g);
            return;
          }
          if (g.tumble > 0) return;
          // Dice: toggle hold.
          for (let i = 0; i < 5; i++) {
            const x = DICE_X0 + i * (DICE_SIZE + DICE_GAP);
            const y = DICE_Y - (g.held[i] ? DICE_LIFT : 0);
            if (lx >= x && lx <= x + DICE_SIZE && ly >= y && ly <= y + DICE_SIZE) {
              g.held[i] = !g.held[i];
              return;
            }
          }
          // Roll button.
          if (
            lx >= ROLL_BTN.x &&
            lx <= ROLL_BTN.x + ROLL_BTN.w &&
            ly >= ROLL_BTN.y &&
            ly <= ROLL_BTN.y + ROLL_BTN.h
          ) {
            doRoll(g);
            return;
          }
          // Scorecard rows.
          if (lx >= SCORE_X && lx <= SCORE_X + SCORE_W) {
            const rowAt = (y0) =>
              ly >= y0 && ly < y0 + ROW_H
                ? Math.floor((ly - y0) / ROW_H)
                : -1;
            const ui = rowAt(ROWS_Y0);
            if (ui >= 0 && ui < 6) {
              scoreCategory(g, UPPER_KEYS[ui]);
              return;
            }
            const li = rowAt(LOWER_Y0);
            if (li >= 0 && li < 7) {
              scoreCategory(g, LOWER_KEYS[li]);
            }
          }
        };
        canvas.addEventListener('pointerdown', onPointer);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointer);
        };
      }, []);

      return h('div', {
        ref: wrapRef,
        style: {
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
          background: 'var(--dsw-alias-bg-layer-1, #101418)',
        },
      }, [
        h('div', {
          key: 'header',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '8px 12px',
            borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.08))',
          },
        }, [
          h('span', {
            key: 'label',
            style: {
              fontSize: 15,
              fontWeight: 700,
              color: 'var(--dsw-alias-label, #e8eefc)',
            },
          }, props.t ? props.t('panel.label') : 'Yahtzee'),
          h('span', {
            key: 'controls',
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary, rgba(232,238,252,0.55))',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            },
          }, touchUIFlag ? tk('controlsTouch') : (props.t ? props.t('controls') : '')),
        ]),
        h('div', {
          key: 'board',
          style: {
            flex: 1,
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: 8,
          },
        }, h('canvas', {
          ref: canvasRef,
          role: 'img',
          'aria-label': props.t ? props.t('title') : 'Yahtzee',
          style: { touchAction: 'none', cursor: 'pointer' },
        })),
      ]);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'yahtzee: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 88,
              locale: NS,
              label: () => t('panel.label'),
            },
            YahtzeeIcon,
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
            YahtzeeGame,
          ),
        );
      },
    };
  },
});