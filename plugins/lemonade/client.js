// Lemonade Stand — a client panel plugin: a canvas tycoon-lite presented
// as a native Harness Web UI panel. Everything (game loop, rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 97) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/lemonade',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'lemonade.panel';
    const PANEL_ID = 'lemonade';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Lemonade Stand',
        title: 'Lemonade Stand',
        controls: 'Price: \u2190 / \u2192 \u00b7 Next day: Enter \u00b7 Restart: R',
        controlsTouch: 'Price: tap - / + · Next day: tap NEXT DAY · Tap to restart',
        cash: 'CASH',
        day: 'DAY',
        price: 'PRICE',
        nextDay: 'NEXT DAY',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO PLAY AGAIN',
        pressStartTouch: 'TAP TO PLAY AGAIN',
      },

      zh: {
        'panel.label': '\u67e0\u6aac\u6c34\u5c0f\u644a',
        title: '\u67e0\u6aac\u6c34\u5c0f\u644a',
        controls: '\u5b9a\u4ef7\uff1a\u2190 / \u2192 \u00b7 \u4e0b\u4e00\u5929\uff1a\u56de\u8f66 \u00b7 \u91cd\u5f00\uff1aR',
        controlsTouch: '定价：点按 - / + · 下一天：点按 NEXT DAY · 点击重开',
        cash: '\u73b0\u91d1',
        day: '\u5929\u6570',
        price: '\u5b9a\u4ef7',
        nextDay: '\u5f00\u59cb\u65b0\u7684\u4e00\u5929',
        youWin: '\u4f60\u8d62\u4e86\uff01',
        gameOver: '\u6e38\u620f\u7ed3\u675f',
        pressStart: '\u6309\u56de\u8f66\u952e\u518d\u6765\u4e00\u5c40',
        pressStartTouch: '点击再来一局',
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
    // Touch support: -/+ price button taps, NEXT DAY button taps and
    // end-overlay taps (restart) already existed; the wave adds
    // wording variants only. Auto-detected via ontouchstart /
    // maxTouchPoints / (pointer: coarse), re-checked on resize /
    // orientation changes.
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
    // Scene geometry and game constants.
    // ------------------------------------------------------------------
    const W = 760;
    const H = 600;
    const SKY_H = 440; // sky/scene horizon; sidewalk below
    const DAY_LEN = 180; // ~3s of simulation at 60 Hz
    const TOTAL_DAYS = 30;
    const GOAL = 200;
    const START_CASH = 10;
    const P_MIN = 0.25;
    const P_MAX = 3.0;
    const P_STEP = 0.25;
    const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

    const WEATHERS = ['hot', 'sunny', 'cloudy', 'rainy'];
    const WEATHER_INFO = {
      hot: { traffic: 0.5, bias: 2.2, sky: ['#ff8c42', '#ffd166'] },
      sunny: { traffic: 0.34, bias: 1.8, sky: ['#66b8ff', '#c8e6ff'] },
      cloudy: { traffic: 0.2, bias: 1.4, sky: ['#7f8fa3', '#b9c4cf'] },
      rainy: { traffic: 0.09, bias: 0.95, sky: ['#4f5d6e', '#7e8b99'] },
    };

    // Button hit rectangles (logical canvas coordinates).
    const BTN_W = 38;
    const BTN_MINUS = { x: W / 2 - 118, y: 30, w: BTN_W, h: BTN_W };
    const BTN_PLUS = { x: W / 2 + 80, y: 30, w: BTN_W, h: BTN_W };
    const BTN_NEXT = { x: W / 2 - 92, y: 342, w: 184, h: 44 };

    const r2 = (v) => Math.round(v * 100) / 100;
    const clampPrice = (v) =>
      Math.min(P_MAX, Math.max(P_MIN, Math.round(v / P_STEP) * P_STEP));
    const fmt = (v) => '$' + v.toFixed(2);

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function rollDay(g) {
      g.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
      g.supply = {
        lemon: r2(0.05 + Math.random() * 0.1),
        sugar: r2(0.03 + Math.random() * 0.07),
        cup: r2(0.02 + Math.random() * 0.06),
      };
      g.dayTimer = DAY_LEN;
      g.customers = [];
      g.cupsSold = 0;
    }

    function createGame() {
      const g = {
        state: 'morning', // morning | day | youwin | gameover
        frame: 0,
        day: 1,
        cash: START_CASH,
        price: 1.0,
        weather: 'sunny',
        supply: { lemon: 0.08, sugar: 0.05, cup: 0.04 },
        customers: [],
        floaters: [],
        dayTimer: DAY_LEN,
        cupsSold: 0,
        pressed: { left: false, right: false, confirm: false, restart: false },
      };
      rollDay(g);
      return g;
    }

    function spawnCustomer(g) {
      const w = WEATHER_INFO[g.weather];
      const fromLeft = Math.random() < 0.5;
      g.customers.push({
        x: fromLeft ? -12 : W + 12,
        y: 458 + Math.random() * 36,
        speed: 1.8 + Math.random() * 1.2,
        target: 320 + Math.random() * 120,
        fromLeft,
        color:
          'hsl(' +
          Math.floor(Math.random() * 360) +
          ', 65%, ' +
          (52 + Math.floor(Math.random() * 16)) +
          '%)',
        state: 'walk', // walk | buy | leave
        timer: 0,
        willing: Math.max(P_MIN, w.bias + (Math.random() - 0.5) * 1.3),
        bob: Math.random() * Math.PI * 2,
        dead: false,
      });
    }

    function updateCustomers(g) {
      for (const c of g.customers) {
        if (c.state === 'walk') {
          const dx = c.target - c.x;
          if (Math.abs(dx) < 3) {
            c.state = 'buy';
            c.timer = 14 + Math.floor(Math.random() * 10);
          } else {
            c.x += Math.sign(dx) * c.speed;
          }
        } else if (c.state === 'buy') {
          c.timer--;
          if (c.timer <= 0) {
            if (c.willing >= g.price && Math.random() < 0.92) {
              g.cash = r2(g.cash + g.price);
              g.cupsSold++;
              g.floaters.push({
                x: 350 + Math.random() * 60,
                y: 318,
                text: fmt(g.price),
                life: 48,
              });
            }
            c.state = 'leave';
            c.target = c.fromLeft ? -24 : W + 24;
          }
        } else {
          const dx = c.target - c.x;
          if (Math.abs(dx) < 14) c.dead = true;
          else c.x += Math.sign(dx) * c.speed * 1.4;
        }
      }
      g.customers = g.customers.filter((c) => !c.dead);
    }

    function endDay(g) {
      const unit = g.supply.lemon + g.supply.sugar + g.supply.cup;
      g.cash = r2(g.cash - g.cupsSold * unit);
      if (g.cash < 0) {
        g.state = 'gameover';
        return;
      }
      if (g.day >= TOTAL_DAYS) {
        g.state = g.cash >= GOAL ? 'youwin' : 'gameover';
        return;
      }
      g.day++;
      g.state = 'morning';
      rollDay(g);
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.pressed.restart) {
        Object.assign(g, createGame());
        g.pressed = { left: false, right: false, confirm: false, restart: false };
        return;
      }
      if (g.state === 'morning') {
        if (g.pressed.left) g.price = clampPrice(g.price - P_STEP);
        if (g.pressed.right) g.price = clampPrice(g.price + P_STEP);
        if (g.pressed.confirm) {
          g.state = 'day';
          g.dayTimer = DAY_LEN;
        }
      } else if (g.state === 'day') {
        const w = WEATHER_INFO[g.weather];
        if (g.dayTimer > DAY_LEN * 0.3 && Math.random() < w.traffic) {
          spawnCustomer(g);
        }
        updateCustomers(g);
        g.dayTimer--;
        if (g.dayTimer <= 0) endDay(g);
      } else if (g.pressed.confirm) {
        Object.assign(g, createGame());
      }
      for (const f of g.floaters) {
        f.y -= 0.8;
        f.life--;
      }
      g.floaters = g.floaters.filter((f) => f.life > 0);
      g.pressed.left = false;
      g.pressed.right = false;
      g.pressed.confirm = false;
      g.pressed.restart = false;
    }

    // ------------------------------------------------------------------
    // Rendering helpers.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;

    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // kind: 'hot' | 'sunny' | 'cloudy' | 'rainy'
    function drawWeatherIcon(ctx, kind, x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      if (kind === 'cloudy' || kind === 'rainy') {
        ctx.fillStyle = kind === 'rainy' ? '#aeb9c6' : '#e8edf3';
        ctx.beginPath();
        ctx.arc(-s * 0.35, 0, s * 0.4, 0, Math.PI * 2);
        ctx.arc(0, -s * 0.18, s * 0.45, 0, Math.PI * 2);
        ctx.arc(s * 0.38, 0.02 * s, s * 0.36, 0, Math.PI * 2);
        ctx.fill();
        if (kind === 'rainy') {
          ctx.strokeStyle = '#6fc3ff';
          ctx.lineWidth = Math.max(1.5, s * 0.09);
          ctx.beginPath();
          for (let i = -1; i <= 1; i++) {
            ctx.moveTo(i * s * 0.35, s * 0.45);
            ctx.lineTo(i * s * 0.35 - s * 0.14, s * 0.85);
          }
          ctx.stroke();
        }
      } else {
        // hot and sunny both read as a bright sun.
        ctx.fillStyle = kind === 'hot' ? '#ff9f2e' : '#ffd93b';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = kind === 'hot' ? '#ff9f2e' : '#ffd93b';
        ctx.lineWidth = Math.max(1.5, s * 0.09);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.moveTo(Math.cos(a) * s * 0.58, Math.sin(a) * s * 0.58);
          ctx.lineTo(Math.cos(a) * s * 0.82, Math.sin(a) * s * 0.82);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawSupplyRow(ctx, g, y) {
      const items = [
        { v: g.supply.lemon, kind: 'lemon' },
        { v: g.supply.sugar, kind: 'sugar' },
        { v: g.supply.cup, kind: 'cup' },
      ];
      ctx.font = '12px ' + FONT;
      ctx.textBaseline = 'middle';
      const cellW = 96;
      let x = W / 2 - cellW * 1.5;
      for (const it of items) {
        if (it.kind === 'lemon') {
          ctx.fillStyle = '#ffd93b';
          ctx.beginPath();
          ctx.ellipse(x, y, 7, 6, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.kind === 'sugar') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 5, y - 5, 10, 10);
          ctx.strokeStyle = '#c9d2dd';
          ctx.lineWidth = 1;
          ctx.strokeRect(x - 5, y - 5, 10, 10);
        } else {
          ctx.fillStyle = '#ffe14d';
          ctx.beginPath();
          ctx.moveTo(x - 5, y - 6);
          ctx.lineTo(x + 5, y - 6);
          ctx.lineTo(x + 3.5, y + 6);
          ctx.lineTo(x - 3.5, y + 6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#e8eefc';
        ctx.textAlign = 'left';
        ctx.fillText(fmt(it.v), x + 12, y);
        x += cellW;
      }
    }

    function drawScene(ctx, g) {
      const info = WEATHER_INFO[g.weather];
      // Sky.
      const grad = ctx.createLinearGradient(0, 0, 0, SKY_H);
      grad.addColorStop(0, info.sky[0]);
      grad.addColorStop(1, info.sky[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, SKY_H);
      if (g.weather === 'rainy') {
        ctx.strokeStyle = 'rgba(220, 235, 255, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 40; i++) {
          const rx = (i * 97 + g.frame * 3) % W;
          const ry = (i * 53 + g.frame * 7) % SKY_H;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 12);
        }
        ctx.stroke();
      }
      // Sidewalk.
      ctx.fillStyle = '#9aa0a8';
      ctx.fillRect(0, SKY_H, W, H - SKY_H);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const sx = 40 + i * 100;
        ctx.moveTo(sx, SKY_H);
        ctx.lineTo(sx - 30, H);
      }
      ctx.stroke();

      // Stand shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(380, 438, 110, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Poles.
      ctx.fillStyle = '#7c4f2a';
      ctx.fillRect(298, 250, 9, 96);
      ctx.fillRect(453, 250, 9, 96);

      // Counter.
      ctx.fillStyle = '#a9713f';
      ctx.fillRect(302, 342, 156, 88);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(302, 342, 156, 10);
      ctx.fillStyle = '#8a5a30';
      ctx.fillRect(292, 330, 176, 14);

      // Striped awning.
      const awnY = 236;
      const awnH = 42;
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f4c542' : '#fff8e6';
        ctx.fillRect(284 + i * 24, awnY, 24, awnH);
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.fillRect(284, awnY + awnH - 5, 192, 5);

      // Lemon-yellow cups on the counter.
      for (let i = 0; i < 3; i++) {
        const cx = 330 + i * 30;
        ctx.fillStyle = '#ffe14d';
        ctx.beginPath();
        ctx.moveTo(cx - 7, 306);
        ctx.lineTo(cx + 7, 306);
        ctx.lineTo(cx + 5, 328);
        ctx.lineTo(cx - 5, 328);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ff8c42';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + 3, 306);
        ctx.lineTo(cx + 7, 294);
        ctx.stroke();
      }

      // Customers.
      for (const c of g.customers) {
        const bobY =
          c.state === 'buy' ? 0 : Math.sin(g.frame * 0.25 + c.bob) * 2;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 9, 7, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(c.x, c.y + bobY, 8, 0, Math.PI * 2);
        ctx.fill();
        if (c.state === 'buy') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(c.x, c.y - 14 + bobY, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sale floaters.
      ctx.font = 'bold 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const f of g.floaters) {
        ctx.fillStyle = 'rgba(255, 225, 77, ' + Math.min(1, f.life / 30) + ')';
        ctx.fillText(f.text, f.x, f.y);
      }
    }

    function drawButton(ctx, rect, label, active) {
      ctx.globalAlpha = active ? 1 : 0.45;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 197, 66, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 22px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
      ctx.globalAlpha = 1;
    }

    function drawHUD(ctx, g) {
      ctx.textBaseline = 'middle';
      // Cash, top-left.
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8bff5e';
      ctx.fillText(tk('cash') + '  ' + fmt(g.cash), 16, 26);
      // Day, top-right.
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('day') + '  ' + g.day + ' / ' + TOTAL_DAYS, W - 16, 26);
      // Weather icon + supply costs, left side under cash.
      drawWeatherIcon(ctx, g.weather, 36, 68, 24);
      // Big price, center, with -/+ buttons.
      const morning = g.state === 'morning';
      drawButton(ctx, BTN_MINUS, '\u2212', morning);
      drawButton(ctx, BTN_PLUS, '+', morning);
      ctx.textAlign = 'center';
      ctx.font = '11px ' + FONT;
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('price'), W / 2, 24);
      ctx.font = 'bold 30px ' + FONT;
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(fmt(g.price), W / 2, 52);
      drawSupplyRow(ctx, g, 96);
      // Day progress bar.
      const frac =
        g.state === 'day' ? (DAY_LEN - g.dayTimer) / DAY_LEN : 0;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      roundRect(ctx, 16, H - 22, W - 32, 10, 5);
      ctx.fill();
      if (frac > 0) {
        ctx.fillStyle = '#ffe14d';
        roundRect(ctx, 16, H - 22, Math.max(10, (W - 32) * frac), 10, 5);
        ctx.fill();
      }
    }

    function drawMorning(ctx, g) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.55)';
      ctx.fillRect(0, 120, W, H - 120);
      roundRect(ctx, W / 2 - 230, 150, 460, 260, 14);
      ctx.fillStyle = 'rgba(10, 15, 30, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 197, 66, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(tk('title'), W / 2, 186);
      ctx.font = '14px ' + FONT;
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('day') + '  ' + g.day + ' / ' + TOTAL_DAYS, W / 2, 220);
      // Forecast hint: weather icon.
      drawWeatherIcon(ctx, g.weather, W / 2, 268, 30);
      // NEXT DAY button.
      roundRect(ctx, BTN_NEXT.x, BTN_NEXT.y, BTN_NEXT.w, BTN_NEXT.h, 10);
      ctx.fillStyle = '#f4c542';
      ctx.fill();
      ctx.fillStyle = '#1a1408';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText(tk('nextDay'), W / 2, BTN_NEXT.y + BTN_NEXT.h / 2 + 1);
    }

    function drawEndOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const win = g.state === 'youwin';
      ctx.font = 'bold 38px ' + FONT;
      ctx.fillStyle = win ? '#8bff5e' : '#ff5560';
      ctx.fillText(tk(win ? 'youWin' : 'gameOver'), W / 2, 230);
      ctx.font = '16px ' + FONT;
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('cash') + '  ' + fmt(g.cash), W / 2, 285);
      if (blinkOn(g)) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 14px ' + FONT;
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, 340);
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      drawScene(ctx, g);
      if (g.state === 'morning') drawMorning(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'youwin' || g.state === 'gameover') drawEndOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: rounded dark tile with a glass of lemonade and a
    // lemon slice.
    // ------------------------------------------------------------------
    function LemonadeIcon(props) {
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
          stroke: 'rgba(244, 197, 66, 0.45)',
          strokeWidth: 2,
        }),
        // Glass body.
        h('path', {
          d: 'M20 16 L40 16 L37 50 L23 50 Z',
          fill: '#ffe14d',
        }),
        // Glass rim highlight.
        h('rect', { x: 19, y: 14, width: 22, height: 3, rx: 1.5, fill: '#fff8e6' }),
        // Straw.
        h('rect', {
          x: 33,
          y: 6,
          width: 3,
          height: 16,
          rx: 1.5,
          fill: '#ff6b6b',
          transform: 'rotate(14 34 14)',
        }),
        // Bubbles.
        h('circle', { cx: 27, cy: 26, r: 2, fill: 'rgba(255, 255, 255, 0.7)' }),
        h('circle', { cx: 32, cy: 36, r: 1.5, fill: 'rgba(255, 255, 255, 0.7)' }),
        // Lemon slice.
        h('circle', { cx: 47, cy: 45, r: 9, fill: '#ffd93b', stroke: '#fff8e6', strokeWidth: 2 }),
        h('path', {
          d: 'M47 37 L47 53 M39 45 L55 45 M41.5 39.5 L52.5 50.5 M52.5 39.5 L41.5 50.5',
          stroke: '#fff8e6',
          strokeWidth: 1.5,
        }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function LemonadeGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: tap-based wording. -/+ price
      // button taps, NEXT DAY button taps and end-overlay taps
      // (restart) already existed; only wording changes here.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        let game = createGame();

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

        // Keyboard input: arrows adjust the price, Enter/Space confirms,
        // R restarts. All game keys are preventDefault'ed so the page
        // never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'Enter',
          'Space',
          'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'ArrowLeft') game.pressed.left = true;
          else if (e.code === 'ArrowRight') game.pressed.right = true;
          else if (e.code === 'KeyR') game.pressed.restart = true;
          else game.pressed.confirm = true;
        };

        // Pointer input: -/+ price buttons, NEXT DAY, and tap-to-restart
        // on end overlays. Canvas logical coordinates are recovered from
        // the letterboxed bounding rect.
        const inRect = (x, y, r) =>
          x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
        const onPointerDown = (e) => {
          const r = canvas.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const x = (e.clientX - r.left) * (W / r.width);
          const y = (e.clientY - r.top) * (H / r.height);
          if (game.state === 'morning') {
            if (inRect(x, y, BTN_MINUS)) game.pressed.left = true;
            else if (inRect(x, y, BTN_PLUS)) game.pressed.right = true;
            else if (inRect(x, y, BTN_NEXT)) game.pressed.confirm = true;
          } else if (game.state === 'youwin' || game.state === 'gameover') {
            game.pressed.confirm = true;
          }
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
            update(game);
            acc -= STEP;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, game);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; the fallback logical size keeps the
          // first frames sane until the observer fires.
          vw = W;
          vh = H;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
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
          'lemonade: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 97,
              locale: NS,
              label: () => t('panel.label'),
            },
            LemonadeIcon,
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
            LemonadeGame,
          ),
        );
      },
    };
  },
});