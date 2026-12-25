// Tower Defense — a client panel plugin: a canvas tower-defense game
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side is a stub.
// Left-nav entry (sidebar.panellist, order 106) plus a main-area panel.
window.__ModuleLoader__.load({
  id: '@local/tower-defense',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'tower-defense.panel';
    const PANEL_ID = 'tower-defense';

    const DICTS = {
      en: {
        'panel.label': 'Tower Defense',
        title: 'Tower Defense',
        controls: '1/2/3: select tower · Click: build · Enter: start wave · R: restart',
        controlsTouch: 'Tap shop to select tower · Tap map to build · Tap START WAVE to begin · Tap to restart',
        wave: 'WAVE',
        gold: 'GOLD',
        lives: 'LIVES',
        build: 'BUILD',
        startWave: 'START WAVE',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER OR CLICK TO PLAY AGAIN',
        pressStartTouch: 'TAP OR PRESS ENTER TO PLAY AGAIN',
      },

      zh: {
        'panel.label': '塔防',
        title: '塔防',
        controls: '1/2/3：选择炮塔 · 点击：建造 · 回车：开始波次 · R：重新开始',
        controlsTouch: '点按商店选择炮塔 · 点按地图建造 · 点按开始波次 · 点按重开',
        wave: '波次',
        gold: '金币',
        lives: '生命',
        build: '建造',
        startWave: '开始波次',
        youWin: '胜利！',
        gameOver: '游戏结束',
        pressStart: '按回车或点击再来一局',
        pressStartTouch: '点按或按回车再来一局',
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
    // Touch support: the shop/build/START-WAVE interactions already work
    // via the pointerdown handler (taps fire pointerdown), and the
    // won/lost overlay already restarts on a tap anywhere. The wave adds
    // wording variants for the DOM controls hint and the restart prompt.
    // Auto-detected via ontouchstart / maxTouchPoints / (pointer:
    // coarse), re-checked on resize / orientation changes.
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
    // Map geometry. 760x560 logical canvas; a fixed S-shaped path from
    // the left edge to the right edge. A 20px cell grid underlies the
    // buildable-cell bookkeeping.
    // ------------------------------------------------------------------
    const W = 760;
    const H = 560;
    const CELL = 20;
    const COLS = W / CELL;
    const ROWS = H / CELL;
    const SHOP_H = 64;
    const ROAD_W = 26;

    const PATH = [
      { x: -30, y: 110 },
      { x: 580, y: 110 },
      { x: 580, y: 270 },
      { x: 180, y: 270 },
      { x: 180, y: 430 },
      { x: 790, y: 430 },
    ];

    const TOWERS = [
      // 1) Blaster: fast, weak shots.
      { cost: 30, range: 90, color: '#2dd4bf', dmg: 6, rate: 12, speed: 420, splash: 0 },
      // 2) Cannon: slow splash damage.
      { cost: 60, range: 80, color: '#f59e0b', dmg: 12, rate: 55, speed: 260, splash: 30 },
      // 3) Frost: low damage, slows enemies 50% for 1.5s.
      { cost: 45, range: 85, color: '#a78bfa', dmg: 3, rate: 35, speed: 320, splash: 0 },
    ];
    const SLOW_TICKS = 90; // 1.5s at 60 Hz

    const MAX_WAVE = 10;
    const START_GOLD = 90;
    const START_LIVES = 10;
    const SPAWN_GAP = 42; // 0.7s at 60 Hz
    const IDLE_TICKS = 4 * 60; // auto-start next wave after 4s idle

    // Segment table for the path.
    const SEGS = [];
    let TOTAL_LEN = 0;
    for (let i = 0; i < PATH.length - 1; i++) {
      const a = PATH[i];
      const b = PATH[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      SEGS.push({ a, b, len, start: TOTAL_LEN });
      TOTAL_LEN += len;
    }

    function posAt(dist) {
      const d = Math.max(0, Math.min(dist, TOTAL_LEN));
      for (const s of SEGS) {
        if (d <= s.start + s.len) {
          const t = s.len === 0 ? 0 : (d - s.start) / s.len;
          return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
        }
      }
      const last = PATH[PATH.length - 1];
      return { x: last.x, y: last.y };
    }

    function distToPath(px, py) {
      let best = Infinity;
      for (const s of SEGS) {
        const dx = s.b.x - s.a.x;
        const dy = s.b.y - s.a.y;
        const l2 = dx * dx + dy * dy;
        let t = l2 === 0 ? 0 : ((px - s.a.x) * dx + (py - s.a.y) * dy) / l2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.a.x + dx * t;
        const cy = s.a.y + dy * t;
        const d = Math.hypot(px - cx, py - cy);
        if (d < best) best = d;
      }
      return best;
    }

    // Buildable cells: off-road cells orthogonally adjacent to the road,
    // kept clear of the shop strip. Computed once at module load.
    const BUILDABLE = (() => {
      const onRoad = new Set();
      for (let cy = 0; cy < ROWS; cy++) {
        for (let cx = 0; cx < COLS; cx++) {
          const x = cx * CELL + CELL / 2;
          const y = cy * CELL + CELL / 2;
          if (distToPath(x, y) <= ROAD_W / 2 + 4) onRoad.add(cx + ',' + cy);
        }
      }
      const set = new Set();
      for (let cy = 1; cy < ROWS - 1; cy++) {
        for (let cx = 1; cx < COLS - 1; cx++) {
          if (onRoad.has(cx + ',' + cy)) continue;
          if (cy * CELL + CELL / 2 > H - SHOP_H - 4) continue;
          const near =
            onRoad.has(cx - 1 + ',' + cy) ||
            onRoad.has(cx + 1 + ',' + cy) ||
            onRoad.has(cx + ',' + (cy - 1)) ||
            onRoad.has(cx + ',' + (cy + 1));
          if (near) set.add(cx + ',' + cy);
        }
      }
      return set;
    })();

    // Canvas-space hit rects for shop cards and the start button.
    function shopRect(i) {
      return { x: 12 + i * 94, y: H - SHOP_H + 20, w: 84, h: 38 };
    }
    const START_BTN = { x: W - 130 - 12, y: H - SHOP_H + 15, w: 130, h: 34 };

    // ------------------------------------------------------------------
    // Game state and simulation.
    // ------------------------------------------------------------------
    function createGame() {
      return {
        state: 'idle', // idle | wave | won | lost
        wave: 0,
        gold: START_GOLD,
        lives: START_LIVES,
        frame: 0,
        idleTimer: IDLE_TICKS,
        selected: -1,
        hover: null,
        enemies: [],
        towers: [],
        shots: [],
        rings: [],
        spawnLeft: 0,
        spawnTimer: 0,
        waveHp: 0,
        waveSpeed: 0,
      };
    }

    function startWave(g) {
      if (g.state !== 'idle') return;
      g.wave++;
      g.state = 'wave';
      g.spawnLeft = 5 + 3 * g.wave;
      g.spawnTimer = 0;
      g.waveHp = 20 + 12 * g.wave;
      g.waveSpeed = 40 + 4 * g.wave;
    }

    function spawnEnemy(g) {
      g.enemies.push({
        dist: 0,
        hp: g.waveHp,
        maxHp: g.waveHp,
        speed: g.waveSpeed,
        slowT: 0,
        x: PATH[0].x,
        y: PATH[0].y,
      });
    }

    function towerAt(g, cx, cy) {
      for (const t of g.towers) {
        if (t.cx === cx && t.cy === cy) return t;
      }
      return null;
    }

    function hitEnemy(g, s, def, tx, ty) {
      if (def.splash > 0) {
        g.rings.push({ x: tx, y: ty, r: 4, max: def.splash, color: def.color });
        for (const e of g.enemies) {
          if (Math.hypot(e.x - tx, e.y - ty) <= def.splash) e.hp -= def.dmg;
        }
      } else if (s.target && s.target.hp > 0) {
        s.target.hp -= def.dmg;
        if (s.type === 2) s.target.slowT = SLOW_TICKS;
      }
    }

    // Fixed 60 Hz simulation tick; rendering happens once per frame.
    function update(g) {
      g.frame++;
      if (g.state === 'won' || g.state === 'lost') return;

      if (g.state === 'idle') {
        g.idleTimer--;
        if (g.idleTimer <= 0) startWave(g);
        return;
      }

      // Spawning.
      if (g.spawnLeft > 0) {
        g.spawnTimer--;
        if (g.spawnTimer <= 0) {
          spawnEnemy(g);
          g.spawnLeft--;
          g.spawnTimer = SPAWN_GAP;
        }
      }

      // Enemies march along the path.
      for (let i = g.enemies.length - 1; i >= 0; i--) {
        const e = g.enemies[i];
        if (e.slowT > 0) e.slowT--;
        const sp = (e.speed * (e.slowT > 0 ? 0.5 : 1)) / 60;
        e.dist += sp;
        const p = posAt(e.dist);
        e.x = p.x;
        e.y = p.y;
        if (e.dist >= TOTAL_LEN) {
          g.enemies.splice(i, 1);
          g.lives--;
          if (g.lives <= 0) {
            g.lives = 0;
            g.state = 'lost';
            return;
          }
        }
      }

      // Towers aim and fire.
      for (const tw of g.towers) {
        if (tw.cd > 0) tw.cd--;
        const def = TOWERS[tw.type];
        let best = null;
        for (const e of g.enemies) {
          const d = Math.hypot(e.x - tw.x, e.y - tw.y);
          if (d <= def.range && (!best || e.dist > best.dist)) best = e;
        }
        tw.target = best;
        if (best) {
          tw.angle = Math.atan2(best.y - tw.y, best.x - tw.x);
          if (tw.cd <= 0) {
            tw.cd = def.rate;
            g.shots.push({
              x: tw.x,
              y: tw.y,
              target: best,
              lx: best.x,
              ly: best.y,
              type: tw.type,
            });
          }
        }
      }

      // Projectiles fly toward their target (or its last known spot).
      for (let i = g.shots.length - 1; i >= 0; i--) {
        const s = g.shots[i];
        const def = TOWERS[s.type];
        const alive = s.target && s.target.hp > 0;
        const tx = alive ? s.target.x : s.lx;
        const ty = alive ? s.target.y : s.ly;
        s.lx = tx;
        s.ly = ty;
        const dx = tx - s.x;
        const dy = ty - s.y;
        const d = Math.hypot(dx, dy);
        const step = def.speed / 60;
        if (d <= step + 6) {
          hitEnemy(g, s, def, tx, ty);
          g.shots.splice(i, 1);
        } else {
          s.x += (dx / d) * step;
          s.y += (dy / d) * step;
        }
      }

      // Expanding splash rings.
      for (let i = g.rings.length - 1; i >= 0; i--) {
        const r = g.rings[i];
        r.r += 2.5;
        if (r.r > r.max) g.rings.splice(i, 1);
      }

      // Remove dead enemies; each kill pays 5 + wave gold.
      for (let i = g.enemies.length - 1; i >= 0; i--) {
        if (g.enemies[i].hp <= 0) {
          g.gold += 5 + g.wave;
          g.enemies.splice(i, 1);
        }
      }

      // Wave cleared?
      if (g.spawnLeft === 0 && g.enemies.length === 0) {
        if (g.wave >= MAX_WAVE) g.state = 'won';
        else {
          g.state = 'idle';
          g.idleTimer = IDLE_TICKS;
        }
      }
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawMap(ctx, g) {
      // Grass.
      ctx.fillStyle = '#1e3325';
      ctx.fillRect(0, 0, W, H);
      // Sparse texture specks (deterministic).
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      for (let i = 0; i < 90; i++) {
        ctx.fillRect((i * 97) % W, (i * 53) % (H - SHOP_H), 2, 2);
      }
      // Dirt road.
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = ROAD_W;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(PATH[0].x, PATH[0].y);
      for (let i = 1; i < PATH.length; i++) ctx.lineTo(PATH[i].x, PATH[i].y);
      ctx.stroke();
      // Center dashes.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawBuildOverlay(ctx, g) {
      if (g.selected < 0) return;
      const def = TOWERS[g.selected];
      // Faint dots on empty buildable cells.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (const k of BUILDABLE) {
        const parts = k.split(',');
        const cx = Number(parts[0]);
        const cy = Number(parts[1]);
        if (towerAt(g, cx, cy)) continue;
        ctx.beginPath();
        ctx.arc(cx * CELL + CELL / 2, cy * CELL + CELL / 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Hover highlight + range preview.
      const hv = g.hover;
      if (hv) {
        const key = hv.x + ',' + hv.y;
        const buildable = BUILDABLE.has(key) && !towerAt(g, hv.x, hv.y);
        const affordable = g.gold >= def.cost;
        const cx = hv.x * CELL + CELL / 2;
        const cy = hv.y * CELL + CELL / 2;
        ctx.fillStyle = buildable && affordable ? 'rgba(120, 255, 170, 0.22)' : 'rgba(255, 90, 90, 0.22)';
        ctx.fillRect(hv.x * CELL, hv.y * CELL, CELL, CELL);
        if (buildable) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, def.range, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    function drawTowers(ctx, g) {
      for (const tw of g.towers) {
        const def = TOWERS[tw.type];
        const x = tw.x;
        const y = tw.y;
        // Base shadow.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        roundRect(ctx, x - 10, y - 7, 20, 20, 5);
        ctx.fill();
        // Rounded-square body.
        ctx.fillStyle = def.color;
        roundRect(ctx, x - 9, y - 9, 18, 18, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        roundRect(ctx, x - 9, y - 9, 18, 8, 5);
        ctx.fill();
        // Rotating barrel.
        ctx.strokeStyle = '#0b1020';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(tw.angle) * 13, y + Math.sin(tw.angle) * 13);
        ctx.stroke();
      }
    }

    function drawEnemies(ctx, g) {
      for (const e of g.enemies) {
        const slowed = e.slowT > 0;
        // Body.
        ctx.fillStyle = slowed ? '#c084fc' : '#f43f5e';
        ctx.beginPath();
        ctx.arc(e.x, e.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(e.x - 2.5, e.y - 2.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        // HP bar.
        const bw = 18;
        const pct = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(e.x - bw / 2, e.y - 16, bw, 3);
        ctx.fillStyle = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#f87171';
        ctx.fillRect(e.x - bw / 2, e.y - 16, bw * pct, 3);
      }
    }

    function drawShotsAndRings(ctx, g) {
      for (const s of g.shots) {
        ctx.fillStyle = TOWERS[s.type].color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.type === 1 ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const r of g.rings) {
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = Math.max(0, 1 - r.r / r.max);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    function drawHUD(ctx, g) {
      const curWave = g.state === 'wave' ? g.wave : Math.min(g.wave + 1, MAX_WAVE);
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 13px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('wave') + ' ' + curWave + '/' + MAX_WAVE, 10, 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(tk('gold') + ' ' + g.gold, W / 2, 16);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('lives') + ' ' + g.lives, W - 12 - g.lives * 12, 16);
      for (let i = 0; i < g.lives; i++) {
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(W - 14 - i * 12, 16, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawShop(ctx, g) {
      const sy = H - SHOP_H;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
      ctx.fillRect(0, sy, W, SHOP_H);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, sy + 0.5);
      ctx.lineTo(W, sy + 0.5);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "Courier New", Courier, monospace';
      ctx.fillStyle = '#9fb3d1';
      ctx.fillText(tk('build'), 12, sy + 12);

      for (let i = 0; i < 3; i++) {
        const r = shopRect(i);
        const def = TOWERS[i];
        const sel = g.selected === i;
        ctx.fillStyle = sel ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.06)';
        roundRect(ctx, r.x, r.y, r.w, r.h, 6);
        ctx.fill();
        if (sel) {
          ctx.strokeStyle = def.color;
          ctx.lineWidth = 2;
          roundRect(ctx, r.x, r.y, r.w, r.h, 6);
          ctx.stroke();
        }
        ctx.fillStyle = def.color;
        roundRect(ctx, r.x + 6, r.y + 8, 22, 22, 5);
        ctx.fill();
        ctx.fillStyle = '#e8eefc';
        ctx.font = 'bold 11px "Courier New", Courier, monospace';
        ctx.fillText(String(i + 1), r.x + 36, r.y + 11);
        ctx.fillStyle = g.gold >= def.cost ? '#ffd23e' : '#f87171';
        ctx.fillText(def.cost + 'g', r.x + 36, r.y + 27);
      }

      // Start-wave button, bottom-right, only between waves.
      if (g.state === 'idle') {
        const pulse = 0.75 + 0.25 * Math.sin(g.frame * 0.1);
        ctx.fillStyle = 'rgba(74, 222, 128, ' + (0.1 + 0.12 * pulse).toFixed(3) + ')';
        roundRect(ctx, START_BTN.x, START_BTN.y, START_BTN.w, START_BTN.h, 8);
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1.5;
        roundRect(ctx, START_BTN.x, START_BTN.y, START_BTN.w, START_BTN.h, 8);
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.textAlign = 'center';
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        ctx.fillText(tk('startWave'), START_BTN.x + START_BTN.w / 2, START_BTN.y + START_BTN.h / 2);
      }
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = g.state === 'won' ? '#4ade80' : '#f87171';
      ctx.font = 'bold 30px "Courier New", Courier, monospace';
      ctx.fillText(tk(g.state === 'won' ? 'youWin' : 'gameOver'), W / 2, H / 2 - 24);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 13px "Courier New", Courier, monospace';
        ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 28);
      }
    }

    function draw(ctx, g) {
      drawMap(ctx, g);
      drawBuildOverlay(ctx, g);
      drawTowers(ctx, g);
      drawEnemies(ctx, g);
      drawShotsAndRings(ctx, g);
      drawHUD(ctx, g);
      drawShop(ctx, g);
      if (g.state === 'won' || g.state === 'lost') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile with a tower on a path and a red
    // enemy dot.
    // ------------------------------------------------------------------
    function TdIcon(props) {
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
          stroke: 'rgba(90, 220, 130, 0.45)',
          strokeWidth: 2,
        }),
        // S-shaped path.
        h('path', {
          d: 'M 8 46 H 34 V 26 H 56',
          fill: 'none',
          stroke: '#5a4632',
          strokeWidth: 8,
          strokeLinejoin: 'round',
          strokeLinecap: 'round',
        }),
        // Tower beside the path.
        h('rect', { x: 12, y: 12, width: 14, height: 14, rx: 4, fill: '#2dd4bf' }),
        h('rect', { x: 17, y: 5, width: 4, height: 9, rx: 2, fill: '#2dd4bf' }),
        // Enemy dot marching the lower path.
        h('circle', { cx: 46, cy: 46, r: 5, fill: '#f43f5e' }),
        h('circle', { cx: 44.5, cy: 44.5, r: 1.5, fill: 'rgba(255, 255, 255, 0.8)' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function TdGame(props) {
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

        // Pointer input: select/build via clicks, mapped through the
        // letterbox scale into logical canvas coordinates.
        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
        };
        const inRect = (p, r) =>
          p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

        const onPointerDown = (e) => {
          e.preventDefault();
          const p = toLogical(e);
          if (g.state === 'won' || g.state === 'lost') {
            Object.assign(g, createGame());
            return;
          }
          if (g.state === 'idle' && inRect(p, START_BTN)) {
            startWave(g);
            return;
          }
          for (let i = 0; i < 3; i++) {
            if (inRect(p, shopRect(i))) {
              g.selected = g.selected === i ? -1 : i;
              return;
            }
          }
          if (g.selected >= 0) {
            const cx = Math.floor(p.x / CELL);
            const cy = Math.floor(p.y / CELL);
            if (
              cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS &&
              BUILDABLE.has(cx + ',' + cy) &&
              !towerAt(g, cx, cy) &&
              g.gold >= TOWERS[g.selected].cost
            ) {
              g.gold -= TOWERS[g.selected].cost;
              g.towers.push({
                cx,
                cy,
                x: cx * CELL + CELL / 2,
                y: cy * CELL + CELL / 2,
                type: g.selected,
                cd: 0,
                angle: 0,
                target: null,
              });
            }
          }
        };
        const onPointerMove = (e) => {
          const p = toLogical(e);
          g.hover = { x: Math.floor(p.x / CELL), y: Math.floor(p.y / CELL) };
        };
        const onPointerLeave = () => {
          g.hover = null;
        };

        // Keyboard input: 1/2/3 select towers, Enter/Space start a wave
        // (or restart after the game ends), R restarts, Escape deselects.
        // All game keys are preventDefault'ed.
        const GAME_KEYS = new Set([
          'Digit1',
          'Digit2',
          'Digit3',
          'Enter',
          'Space',
          'KeyR',
          'Escape',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'Digit1') g.selected = g.selected === 0 ? -1 : 0;
          else if (e.code === 'Digit2') g.selected = g.selected === 1 ? -1 : 1;
          else if (e.code === 'Digit3') g.selected = g.selected === 2 ? -1 : 2;
          else if (e.code === 'KeyR') Object.assign(g, createGame());
          else if (e.code === 'Escape') g.selected = -1;
          else if (g.state === 'won' || g.state === 'lost') Object.assign(g, createGame());
          else if (g.state === 'idle') startWave(g);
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
          // Panel not laid out yet; fall back to the logical canvas size
          // until the observer fires.
          vw = W;
          vh = H;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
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
              background: '#1e3325',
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
          'tower-defense: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 106,
              locale: NS,
              label: () => t('panel.label'),
            },
            TdIcon,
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
            TdGame,
          ),
        );
      },
    };
  },
});