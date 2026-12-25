// Ant Farm — a client panel plugin: an underground colony-sim presented as a
// native Harness Web UI panel. Everything (game loop, rendering, input) runs
// in the browser on a Canvas 2D surface; the host side is a stub. Left-nav
// entry (sidebar.panellist, order 99) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/ant-farm',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'ant-farm.panel';
    const PANEL_ID = 'ant-farm';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Both locales share identical keys.
    const DICTS = {
      en: {
        'panel.label': 'Ant Farm',
        title: 'Ant Farm',
        controls: 'Drop food: Space / click surface · Restart: R',
        controlsTouch: 'Drop food: tap surface · Tap to restart',
        ants: 'ANTS',
        food: 'FOOD',
        dropFood: 'Drop Food',
        youWin: 'YOU WIN!',
        gameOver: 'GAME OVER',
        pressStart: 'PRESS ENTER TO START',
        pressStartTouch: 'TAP TO START',
      },
      zh: {
        'panel.label': '蚂蚁农场',
        title: '蚂蚁农场',
        controls: '投放食物：空格 / 点击地表 · 重新开始：R',
        controlsTouch: '投放食物：点按地表 · 点击重开',
        ants: '蚂蚁',
        food: '食物',
        dropFood: '投放食物',
        youWin: '你赢了！',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
        pressStartTouch: '点击开始',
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
    // Touch support: drop-food surface taps already existed; the
    // wave adds tap-to-start/restart on the menu/won/gameover
    // overlays (all pointer types) and wording variants. Auto-
    // detected via ontouchstart / maxTouchPoints / (pointer:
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
    // Game constants
    // ------------------------------------------------------------------
    const W = 760;
    const H = 560;
    const GY = Math.round(H * 0.2); // grass line y (~112)
    const STEP = 1000 / 60; // fixed simulation step
    const ROUND_TICKS = 180 * 60; // 3-minute round
    const BEETLE_EVERY = 25 * 60; // beetle spawn cadence (ticks)
    const MAX_ANTS = 30;
    const START_FOOD = 15;

    const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

    // ------------------------------------------------------------------
    // Colony graph: tunnels branching from the queen chamber up to the
    // surface entrances, with cross-links between adjacent branches.
    // ------------------------------------------------------------------
    function buildColony(g) {
      const nodes = [];
      const adj = [];
      const edges = [];
      const addNode = (x, y) => {
        nodes.push({ x, y });
        adj.push([]);
        return nodes.length - 1;
      };
      const link = (a, b) => {
        adj[a].push(b);
        adj[b].push(a);
        edges.push([a, b]);
      };

      const queen = addNode(W / 2, H - 110);
      g.queen = queen;
      const entrances = [];
      let prevM1 = -1;
      for (let i = 0; i < 6; i++) {
        const ex = 70 + (i * (W - 140)) / 5;
        const e = addNode(ex, GY + 4);
        entrances.push(e);
        const m1 = addNode(clamp(ex + rnd(-30, 30), 30, W - 30), GY + 74);
        link(e, m1);
        const m2 = addNode(clamp(m1.x + rnd(-46, 46), 30, W - 30), GY + 168);
        link(m1, m2);
        link(m2, queen);
        if (prevM1 >= 0) link(prevM1, m1);
        prevM1 = m1;
      }
      // Extra cross-links for loopier corridors.
      link(entrances[1], entrances[2]);
      link(entrances[3], entrances[4]);

      g.nodes = nodes;
      g.adj = adj;
      g.edges = edges;
      g.entrances = entrances;
    }

    function findPath(g, from, to) {
      if (from === to) return [from];
      const prev = new Map();
      prev.set(from, null);
      const q = [from];
      while (q.length) {
        const n = q.shift();
        if (n === to) break;
        for (const m of g.adj[n]) {
          if (!prev.has(m)) {
            prev.set(m, n);
            q.push(m);
          }
        }
      }
      if (!prev.has(to)) return [];
      const path = [];
      let c = to;
      while (c !== null && c !== undefined) {
        path.push(c);
        c = prev.get(c);
      }
      path.reverse();
      return path;
    }

    function nearestEntrance(g, x) {
      let best = g.entrances[0];
      let bd = Infinity;
      for (const e of g.entrances) {
        const d = Math.abs(g.nodes[e].x - x);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      return best;
    }

    function setPath(g, a, targetNode) {
      a.path = findPath(g, a.ni, targetNode);
      a.pi = 0;
    }

    function walkToward(a, tx, ty, speed) {
      const dx = tx - a.x;
      const dy = ty - a.y;
      const d = Math.hypot(dx, dy);
      if (d <= speed || d === 0) {
        a.x = tx;
        a.y = ty;
        return true;
      }
      a.dir = Math.atan2(dy, dx);
      a.x += (dx / d) * speed;
      a.y += (dy / d) * speed;
      return false;
    }

    // Walks the current path; true when the whole path is done.
    function stepPath(g, a, speed) {
      while (a.pi < a.path.length) {
        const n = g.nodes[a.path[a.pi]];
        if (walkToward(a, n.x, n.y, speed)) {
          a.ni = a.path[a.pi];
          a.pi++;
        } else {
          return false;
        }
      }
      return true;
    }

    // ------------------------------------------------------------------
    // Round lifecycle
    // ------------------------------------------------------------------
    function makeAnt(g) {
      const q = g.nodes[g.queen];
      return {
        x: q.x + rnd(-10, 10),
        y: q.y + rnd(-8, 8),
        dir: rnd(0, Math.PI * 2),
        wig: rnd(0, 6),
        state: 'idle',
        path: [],
        pi: 0,
        ni: g.queen,
        crumb: null,
        carrying: false,
        homeNode: g.queen,
        repath: 0,
        huntNode: -1,
        soldier: g.ants.length % 5 === 4,
      };
    }

    function resetRound(g) {
      g.state = 'menu';
      g.frame = 0;
      g.time = 0;
      g.food = START_FOOD;
      g.totalDeposits = 0;
      g.ants = [];
      for (let i = 0; i < 5; i++) g.ants.push(makeAnt(g));
      g.crumbs = [];
      g.beetles = [];
      g.particles = [];
      g.nextBeetle = BEETLE_EVERY;
      g.hatchTimer = 45;
      g.warn = 0;
    }

    function startRound(g) {
      resetRound(g);
      g.state = 'playing';
    }

    function spawnParticles(g, x, y, n, color, sparkle) {
      for (let i = 0; i < n; i++) {
        g.particles.push({
          x,
          y,
          vx: rnd(-0.8, 0.8),
          vy: sparkle ? rnd(-1.2, 0.2) : rnd(-0.6, 0.1),
          life: rnd(18, 36),
          max: 36,
          color,
          r: sparkle ? rnd(1, 2.2) : rnd(1.5, 3),
        });
      }
    }

    function dropFood(g, x) {
      if (g.state !== 'playing') return;
      const cx = clamp(x === null || x === undefined ? rnd(60, W - 60) : x, 40, W - 40);
      const c = { x: cx, y: GY - 3, amount: 1 };
      g.crumbs.push(c);
      spawnParticles(g, cx, c.y, 5, '#d99a3d', true);
      // Assign the nearest free ant.
      let best = null;
      let bd = Infinity;
      for (const a of g.ants) {
        if (a.carrying || a.state === 'toFood' || a.state === 'pickup') continue;
        const d = Math.abs(a.x - cx) + Math.abs(a.y - c.y) * 0.2;
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best) {
        best.state = 'toFood';
        best.crumb = c;
        best.homeNode = nearestEntrance(g, cx);
        setPath(g, best, best.homeNode);
      }
    }

    function spawnBeetle(g) {
      const e = g.entrances[g.entrances.length - 1]; // rightmost tunnel
      const n = g.nodes[e];
      g.beetles.push({
        x: n.x,
        y: n.y,
        dir: Math.PI,
        wig: 0,
        path: findPath(g, e, g.queen),
        pi: 0,
        ni: e,
      });
      g.warn = 110;
      g.nextBeetle = BEETLE_EVERY + Math.round(rnd(-3 * 60, 3 * 60));
      // Soldiers intercept.
      for (const a of g.ants) {
        if (a.soldier) {
          a.state = 'hunt';
          a.repath = 0;
        }
      }
    }

    // ------------------------------------------------------------------
    // Per-tick simulation
    // ------------------------------------------------------------------
    function updateAnt(g, a) {
      const speed = a.soldier ? 1.15 : 1.05;
      a.wig += 0.35;
      if (Math.random() < 0.04 && (a.state !== 'idle' || Math.random() < 0.3)) {
        spawnParticles(g, a.x, a.y, 1, '#5a4230', false); // dirt puff
      }

      switch (a.state) {
        case 'idle': {
          if (g.crumbs.length > 0 && Math.random() < 0.02) {
            // Head for an existing crumb.
            const c = g.crumbs[0];
            a.state = 'toFood';
            a.crumb = c;
            a.homeNode = nearestEntrance(g, c.x);
            setPath(g, a, a.homeNode);
          } else if (Math.random() < 0.006) {
            const e = g.entrances[(Math.random() * g.entrances.length) | 0];
            a.homeNode = e;
            setPath(g, a, e);
            a.state = 'forage';
          }
          break;
        }
        case 'forage': {
          if (stepPath(g, a, speed)) {
            if (Math.random() < 0.3) {
              // Finds a scrap on the surface.
              const c = {
                x: clamp(a.x + rnd(-24, 24), 30, W - 30),
                y: GY - 3,
                amount: 1,
              };
              g.crumbs.push(c);
              a.crumb = c;
              a.state = 'pickup';
            } else {
              a.state = 'idle';
            }
          }
          break;
        }
        case 'toFood': {
          if (!a.crumb || a.crumb.amount <= 0) {
            a.crumb = null;
            a.state = 'idle';
            break;
          }
          if (stepPath(g, a, speed)) a.state = 'pickup';
          break;
        }
        case 'pickup': {
          const c = a.crumb;
          if (!c || c.amount <= 0) {
            a.crumb = null;
            a.state = 'idle';
            break;
          }
          if (walkToward(a, c.x, c.y, speed)) {
            c.amount--;
            if (c.amount <= 0) {
              const i = g.crumbs.indexOf(c);
              if (i >= 0) g.crumbs.splice(i, 1);
            }
            a.carrying = true;
            a.state = 'returnHome';
          }
          break;
        }
        case 'returnHome': {
          const hn = g.nodes[a.homeNode];
          if (walkToward(a, hn.x, hn.y, speed)) {
            setPath(g, a, g.queen);
            a.state = 'home';
          }
          break;
        }
        case 'home': {
          if (stepPath(g, a, speed)) {
            g.food++;
            g.totalDeposits++;
            const q = g.nodes[g.queen];
            spawnParticles(g, q.x, q.y, 6, '#ffd77a', true);
            a.carrying = false;
            a.crumb = null;
            a.state = 'idle';
          }
          break;
        }
        case 'hunt': {
          const b = g.beetles[0];
          if (!b) {
            a.state = 'idle';
            break;
          }
          if (a.repath <= 0 || a.huntNode !== b.ni) {
            a.repath = 45;
            a.huntNode = b.ni;
            setPath(g, a, b.ni);
          }
          a.repath--;
          stepPath(g, a, speed);
          if (Math.hypot(a.x - b.x, a.y - b.y) < 12) {
            g.beetles.shift();
            spawnParticles(g, b.x, b.y, 10, '#ff6b5e', true);
            a.state = 'idle';
          }
          break;
        }
        default:
          break;
      }
    }

    function updateBeetle(g, b) {
      b.wig += 0.25;
      if (stepPath(g, b, 0.85)) {
        // Beetle reached the queen chamber.
        g.food = Math.max(0, g.food - 5);
        const q = g.nodes[g.queen];
        spawnParticles(g, q.x, q.y, 12, '#ff5555', false);
        b.dead = true;
        for (const a of g.ants) {
          if (a.state === 'hunt') a.state = 'idle';
        }
        if (g.food <= 0) g.state = 'gameover';
      }
    }

    function update(g) {
      g.frame++;
      if (g.state !== 'playing') return;
      g.time++;
      if (g.time >= ROUND_TICKS) {
        g.state = 'won';
        return;
      }
      if (g.warn > 0) g.warn--;

      // Beetle cadence.
      g.nextBeetle--;
      if (g.nextBeetle <= 0) spawnBeetle(g);

      // Hatching: every 10 deposits -> +1 ant (max 30).
      const target = Math.min(MAX_ANTS, 5 + Math.floor(g.totalDeposits / 10));
      if (g.ants.length < target) {
        g.hatchTimer--;
        if (g.hatchTimer <= 0) {
          g.ants.push(makeAnt(g));
          g.hatchTimer = 45;
          const q = g.nodes[g.queen];
          spawnParticles(g, q.x, q.y, 8, '#ffe9a8', true);
        }
      }

      for (const a of g.ants) updateAnt(g, a);
      for (const b of g.beetles) updateBeetle(g, b);
      g.beetles = g.beetles.filter((b) => !b.dead);

      // Particles.
      for (const p of g.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.02;
        p.life--;
      }
      g.particles = g.particles.filter((p) => p.life > 0);
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------
    function drawAntBody(ctx, x, y, dir, wig, size, color) {
      const cx = Math.cos(dir);
      const cy = Math.sin(dir);
      const px = -cy;
      const py = cx;
      // Legs (wiggle).
      ctx.strokeStyle = 'rgba(18, 12, 6, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        const bx = x - cx * i * size * 0.9;
        const by = y - cy * i * size * 0.9;
        const wob = Math.sin(wig + i * 2.1) * size * 0.55;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + px * size * 1.7 + cx * wob, by + py * size * 1.7 + cy * wob);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - px * size * 1.7 - cx * wob, by - py * size * 1.7 - cy * wig);
      }
      ctx.stroke();
      // Three body segments.
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + cx * size * 0.9, y + cy * size * 0.9, size * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, size * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - cx * size * 1.1, y - cy * size * 1.1, size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    function draw(ctx, g) {
      ctx.clearRect(0, 0, W, H);

      // Sky (top 20%).
      const sky = ctx.createLinearGradient(0, 0, 0, GY);
      sky.addColorStop(0, '#7ec8ff');
      sky.addColorStop(1, '#d8ecff');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, GY);
      // Sun.
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(W - 70, 34, 18, 0, Math.PI * 2);
      ctx.fill();

      // Grass line.
      ctx.fillStyle = '#4f9e3f';
      ctx.fillRect(0, GY - 4, W, 8);
      ctx.fillStyle = '#3c7c30';
      ctx.fillRect(0, GY + 2, W, 3);

      // Anthill above ground (decorative, above the queen shaft).
      ctx.fillStyle = '#5a4230';
      ctx.beginPath();
      ctx.moveTo(W / 2 - 84, GY + 2);
      ctx.quadraticCurveTo(W / 2, GY - 52, W / 2 + 84, GY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1c130d';
      ctx.beginPath();
      ctx.ellipse(W / 2, GY - 8, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soil body.
      ctx.fillStyle = '#4a3524';
      ctx.fillRect(0, GY + 5, W, H - GY - 5);

      // Tunnels: rounded corridors (dark strokes over the soil).
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#33241a';
      ctx.lineWidth = 13;
      ctx.beginPath();
      for (const [ai, bi] of g.edges) {
        const a = g.nodes[ai];
        const b = g.nodes[bi];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#241a12';
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (const [ai, bi] of g.edges) {
        const a = g.nodes[ai];
        const b = g.nodes[bi];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Queen chamber.
      const q = g.nodes[g.queen];
      const pulse = 1 + 0.08 * Math.sin(g.frame * 0.08);
      ctx.fillStyle = '#1c130d';
      ctx.beginPath();
      ctx.arc(q.x, q.y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(217, 154, 61, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 26 + 3 * Math.sin(g.frame * 0.08), 0, Math.PI * 2);
      ctx.stroke();
      drawAntBody(ctx, q.x, q.y, -Math.PI / 2, g.frame * 0.1, 7 * pulse, '#e8a944');

      // Food crumbs: amber clusters.
      for (const c of g.crumbs) {
        ctx.fillStyle = '#d99a3d';
        ctx.beginPath();
        ctx.arc(c.x - 3, c.y, 2.4, 0, Math.PI * 2);
        ctx.arc(c.x + 2, c.y - 2, 2, 0, Math.PI * 2);
        ctx.arc(c.x + 3, c.y + 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ants.
      for (const a of g.ants) {
        drawAntBody(
          ctx,
          a.x,
          a.y,
          a.dir,
          a.wig,
          a.soldier ? 4.6 : 3.6,
          a.soldier ? '#3dbfb0' : '#d99a3d',
        );
        if (a.carrying) {
          ctx.fillStyle = '#ffd77a';
          ctx.beginPath();
          ctx.arc(a.x + Math.cos(a.dir) * 6, a.y + Math.sin(a.dir) * 6, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Beetles: red, larger.
      for (const b of g.beetles) {
        drawAntBody(ctx, b.x, b.y, b.dir, b.wig, 6.5, '#c93a30');
        ctx.fillStyle = '#7e1f18';
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(b.dir) * 7, b.y + Math.sin(b.dir) * 7, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles.
      for (const p of g.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // HUD.
      ctx.font = 'bold 13px monospace';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('ants') + ': ' + g.ants.length, 12, 10);
      ctx.fillStyle = '#ffd77a';
      ctx.fillText(tk('food') + ': ' + g.food, 12, 28);
      const remain = Math.max(0, ROUND_TICKS - g.time);
      const mm = Math.floor(remain / 3600);
      const ss = Math.floor((remain % 3600) / 60);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(
        String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'),
        W - 12,
        10,
      );

      // Beetle warning flash.
      if (g.warn > 0 && (g.warn >> 3) % 2 === 0) {
        ctx.strokeStyle = 'rgba(255, 70, 60, 0.85)';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, W - 6, H - 6);
      }

      // Overlays.
      const blink = (g.frame >> 4) % 2 === 0;
      if (g.state !== 'playing') {
        ctx.fillStyle = 'rgba(8, 10, 18, 0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        if (g.state === 'won') {
          ctx.fillStyle = '#7dff9b';
          ctx.font = 'bold 34px monospace';
          ctx.fillText(tk('youWin'), W / 2, H / 2 - 46);
        } else if (g.state === 'gameover') {
          ctx.fillStyle = '#ff6b5e';
          ctx.font = 'bold 34px monospace';
          ctx.fillText(tk('gameOver'), W / 2, H / 2 - 46);
        } else {
          ctx.fillStyle = '#ffd77a';
          ctx.font = 'bold 34px monospace';
          ctx.fillText(tk('title'), W / 2, H / 2 - 60);
        }
        ctx.fillStyle = '#c7d2ea';
        ctx.font = '14px monospace';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, H / 2 + 4);
        if (blink) {
          ctx.fillStyle = '#e8eefc';
          ctx.font = 'bold 16px monospace';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, H / 2 + 40);
        }
      }
    }

    // ------------------------------------------------------------------
    // Sidebar icon (inline SVG, no external assets).
    // ------------------------------------------------------------------
    function AntFarmIcon() {
      return h(
        'svg',
        { viewBox: '0 0 64 64', width: '100%', height: '100%', 'aria-hidden': true },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(217, 154, 61, 0.5)',
          strokeWidth: 2,
        }),
        h('path', { d: 'M14 42 Q32 14 50 42 Z', fill: '#5a4230' }),
        h('ellipse', { cx: 32, cy: 38, rx: 6, ry: 4, fill: '#1c130d' }),
        h('line', {
          x1: 12,
          y1: 52,
          x2: 52,
          y2: 52,
          stroke: '#33241a',
          strokeWidth: 3,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 17, cy: 51, r: 2.4, fill: '#d99a3d' }),
        h('circle', { cx: 21, cy: 51, r: 1.9, fill: '#c8892f' }),
        h('circle', { cx: 25, cy: 51, r: 2.7, fill: '#d99a3d' }),
        h('circle', { cx: 39, cy: 51, r: 2.4, fill: '#3dbfb0' }),
        h('circle', { cx: 43, cy: 51, r: 1.9, fill: '#2fa396' }),
        h('circle', { cx: 47, cy: 51, r: 2.7, fill: '#3dbfb0' }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel component
    // ------------------------------------------------------------------
    const GAME_KEYS = new Set(['Space', 'Enter', 'KeyR']);

    function AntFarmGame(props) {
      const t = (props && props.t) || ((key) => key);
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const gameRef = useRef(null);
      // Touch device auto-detection: tap-based wording. Drop-food
      // surface taps already existed; the wave adds tap-to-
      // start/restart on overlays (all pointer types) plus wording
      // variants.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = { frame: 0 };
        buildColony(g);
        resetRound(g);
        gameRef.current = g;

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        let scale = 1;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        const applySize = () => {
          const rect = wrap.getBoundingClientRect();
          let aw = rect.width;
          let ah = rect.height;
          if (aw <= 0 || ah <= 0) {
            aw = W;
            ah = H;
          }
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(aw * dpr));
          canvas.height = Math.max(1, Math.round(ah * dpr));
          canvas.style.width = aw + 'px';
          canvas.style.height = ah + 'px';
          scale = Math.min(aw / W, ah / H);
        };
        applySize();

        const ro = new ResizeObserver(() => applySize());
        ro.observe(wrap);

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
          if (acc >= STEP) acc = 0;
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };
        raf = requestAnimationFrame(frame);

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyR') {
            startRound(g);
            return;
          }
          if (g.state === 'playing') {
            if (e.code === 'Space') dropFood(g, null);
          } else if (e.code === 'Enter' || e.code === 'Space') {
            startRound(g);
          }
        };
        window.addEventListener('keydown', onKeyDown);

        const onPointerDown = (e) => {
          if (g.state !== 'playing') { startRound(g); return; }
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0) return;
          const x = ((e.clientX - rect.left) / rect.width) * W;
          dropFood(g, x);
        };
        canvas.addEventListener('pointerdown', onPointerDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          gameRef.current = null;
        };
      }, []);

      const headerStyle = {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 14px',
        borderBottom: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        flexShrink: 0,
      };
      const titleStyle = {
        fontWeight: 'bold',
        fontSize: 15,
        color: 'var(--dsw-alias-fg-default, inherit)',
      };
      const controlsStyle = {
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
        textAlign: 'right',
      };
      const buttonStyle = {
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 6,
        background: 'transparent',
        color: 'inherit',
        fontSize: 12,
        padding: '4px 10px',
        cursor: 'pointer',
        flexShrink: 0,
      };
      const wrapStyle = {
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        padding: 8,
        minHeight: 0,
      };

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minHeight: 0,
          },
        },
        h(
          'div',
          { style: headerStyle },
          h('span', { style: titleStyle }, t('panel.label')),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h(
              'button',
              {
                type: 'button',
                style: buttonStyle,
                onClick: () => {
                  const g = gameRef.current;
                  if (g) dropFood(g, null);
                },
              },
              t('dropFood'),
            ),
            h('span', { style: controlsStyle }, touchUIFlag ? tk('controlsTouch') : t('controls')),
          ),
        ),
        h(
          'div',
          { ref: wrapRef, style: wrapStyle },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: { touchAction: 'none', display: 'block' },
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'ant-farm: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 99,
              locale: NS,
              label: () => t('panel.label'),
            },
            AntFarmIcon,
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
            AntFarmGame,
          ),
        );
      },
    };
  },
});