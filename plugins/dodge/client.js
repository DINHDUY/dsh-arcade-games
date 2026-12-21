// Dodge — a client panel plugin: a survival dodging game as a native
// Harness Web UI panel. Everything (game logic, canvas rendering, input)
// runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 33) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/dodge',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef } = React;

    const NS = 'dodge.panel';
    const PANEL_ID = 'dodge';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Dodge',
        title: 'DODGE',
        controls: 'Move: ← ↑ ↓ → / WASD · Drag or touch to move · Restart: R',
        score: 'SCORE',
        time: 'TIME',
        best: 'BEST',
        shield: 'SHIELD',
        start: 'PRESS ANY KEY OR TAP TO START',
        restart: 'PRESS R OR TAP TO RESTART',
        gameOver: 'GAME OVER',
        paused: 'PAUSED',
        newRecord: 'NEW RECORD!',
      },
      zh: {
        'panel.label': '躲避',
        title: '躲避',
        controls: '移动：← ↑ ↓ → / WASD · 也可拖动或触摸移动 · 重开：R',
        score: '分数',
        time: '时间',
        best: '最高分',
        shield: '护盾',
        start: '按任意键或点击屏幕开始',
        restart: '按 R 或点击屏幕重新开始',
        gameOver: '游戏结束',
        paused: '已暂停',
        newRecord: '新纪录！',
      },
      ja: {
        'panel.label': 'よけろ！',
        title: 'よけろ！',
        controls: '移動：← ↑ ↓ → / WASD ・ドラッグやタッチでも移動 ・再開：R',
        score: 'スコア',
        time: 'タイム',
        best: 'ベスト',
        shield: 'シールド',
        start: 'キーを押すかタップでスタート',
        restart: 'R キーまたはタップでリスタート',
        gameOver: 'ゲームオーバー',
        paused: 'ポーズ中',
        newRecord: '自己ベスト更新！',
      },
      es: {
        'panel.label': 'Esquiva',
        title: 'ESQUIVA',
        controls: 'Mover: ← ↑ ↓ → / WASD · También se puede arrastrar · Reiniciar: R',
        score: 'PUNTOS',
        time: 'TIEMPO',
        best: 'RÉCORD',
        shield: 'ESCUDO',
        start: 'PULSA UNA TECLA O TOCA PARA EMPEZAR',
        restart: 'PULSA R O TOCA PARA REINICIAR',
        gameOver: 'FIN DEL JUEGO',
        paused: 'EN PAUSA',
        newRecord: '¡NUEVO RÉCORD!',
      },
      fr: {
        'panel.label': 'Esquive',
        title: 'ESQUIVE',
        controls: 'Déplacer : ← ↑ ↓ → / WASD · Le glissement fonctionne aussi · Rejouer : R',
        score: 'SCORE',
        time: 'TEMPS',
        best: 'RECORD',
        shield: 'BOUCLIER',
        start: 'APPUYEZ SUR UNE TOUCHE OU TOUCHEZ POUR COMMENCER',
        restart: 'APPUYEZ SUR R OU TOUCHEZ POUR REJOUER',
        gameOver: 'PARTIE TERMINÉE',
        paused: 'EN PAUSE',
        newRecord: 'NOUVEAU RECORD !',
      },
      de: {
        'panel.label': 'Ausweichen',
        title: 'AUSWEICHEN',
        controls: 'Bewegen: ← ↑ ↓ → / WASD · Auch Ziehen funktioniert · Neustart: R',
        score: 'PUNKTE',
        time: 'ZEIT',
        best: 'REKORD',
        shield: 'SCHILD',
        start: 'DRÜCKE EINE TASTE ODER TIPP ZUM STARTEN',
        restart: 'DRÜCKE R ODER TIPP ZUM NEUSTART',
        gameOver: 'SPIEL VORBEI',
        paused: 'PAUSIERT',
        newRecord: 'NEUER REKORD!',
      },
      ru: {
        'panel.label': 'Уклонение',
        title: 'УКЛОНЕНИЕ',
        controls: 'Движение: ← ↑ ↓ → / WASD · также перетаскивание · Заново: R',
        score: 'ОЧКИ',
        time: 'ВРЕМЯ',
        best: 'РЕКОРД',
        shield: 'ЩИТ',
        start: 'НАЖМИТЕ ЛЮБУЮ КЛАВИШУ ИЛИ КОСНИТЕСЬ ЭКРАНА',
        restart: 'НАЖМИТЕ R ИЛИ КОСНИТЕСЬ, ЧТОБЫ НАЧАТЬ ЗАНОВО',
        gameOver: 'ИГРА ОКОНЧЕНА',
        paused: 'ПАУЗА',
        newRecord: 'НОВЫЙ РЕКОРД!',
      },
      pt: {
        'panel.label': 'Desvie',
        title: 'DESVIE',
        controls: 'Mover: ← ↑ ↓ → / WASD · Também funciona arrastar · Reiniciar: R',
        score: 'PONTOS',
        time: 'TEMPO',
        best: 'RECORDE',
        shield: 'ESCUDO',
        start: 'PRESSIONE UMA TECLA OU TOQUE PARA COMEÇAR',
        restart: 'PRESSIONE R OU TOQUE PARA REINICIAR',
        gameOver: 'FIM DE JOGO',
        paused: 'EM PAUSA',
        newRecord: 'NOVO RECORDE!',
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

    // == LOGIC START (DOM-free; pure game simulation) ======================
    // The field is a fixed 480x640 design space that the renderer
    // letterboxes into the available panel size.

    const VIEW_W = 480;
    const VIEW_H = 640;
    const HUD_H = 40;
    const PLAYER_R = 11;
    const PLAYER_SPEED = 300;
    const PLAY_TOP = HUD_H + PLAYER_R + 4;
    const PLAY_BOTTOM = VIEW_H - PLAYER_R - 4;
    const PLAY_LEFT = PLAYER_R + 4;
    const PLAY_RIGHT = VIEW_W - PLAYER_R - 4;
    const SHIELD_SECONDS = 6;
    const SHIELD_R = 26;
    const DODGE_POINTS = 10;
    const SMASH_POINTS = 15;
    const SHIELD_PICKUP_POINTS = 20;

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function rand(lo, hi) {
      return lo + Math.random() * (hi - lo);
    }

    // Difficulty ramps with survived time: faster obstacles, shorter
    // spawn gaps, and side-entering obstacles after 25 seconds.
    function obstacleSpeed(time) {
      return 130 + Math.min(280, time * 3.4);
    }

    function spawnInterval(time) {
      return Math.max(0.3, 0.95 - time * 0.0075);
    }

    function createState(high) {
      return {
        phase: 'ready', // 'ready' | 'playing' | 'over'
        paused: false,
        time: 0,
        scoreAcc: 0,
        score: 0,
        high,
        prevHigh: high,
        newRecord: false,
        dodged: 0,
        shield: 0,
        player: { x: VIEW_W / 2, y: VIEW_H - 90 },
        keys: { up: false, down: false, left: false, right: false },
        pointer: { active: false, x: 0, y: 0 },
        obstacles: [],
        powerups: [],
        bursts: [],
        spawnTimer: 1.0,
        nextPowerupAt: rand(10, 16),
        gameOverAt: 0,
      };
    }

    function resetGame(st) {
      st.phase = 'playing';
      st.paused = false;
      st.time = 0;
      st.scoreAcc = 0;
      st.score = 0;
      st.prevHigh = st.high;
      st.newRecord = false;
      st.dodged = 0;
      st.shield = 0;
      st.player.x = VIEW_W / 2;
      st.player.y = VIEW_H - 90;
      st.keys.up = st.keys.down = st.keys.left = st.keys.right = false;
      st.pointer.active = false;
      st.obstacles.length = 0;
      st.powerups.length = 0;
      st.bursts.length = 0;
      st.spawnTimer = 1.0;
      st.nextPowerupAt = rand(10, 16);
      st.gameOverAt = 0;
    }

    // One obstacle: 'block' (falling rect), 'orb' (bouncing circle) or
    // 'spike' (spinning triangle). 'orb' may enter sideways later on.
    function spawnObstacle(st, fromSide) {
      const speed = obstacleSpeed(st.time);
      const roll = Math.random();
      const o = { type: roll < 0.45 ? 'block' : roll < 0.75 ? 'orb' : 'spike' };
      if (o.type === 'block') {
        o.w = rand(26, 70);
        o.h = rand(18, 40);
        o.x = rand(8, VIEW_W - 8 - o.w);
        o.y = -o.h - 6;
        o.vx = rand(-24, 24);
        o.vy = speed * rand(0.85, 1.25);
        o.rot = 0;
      } else if (o.type === 'orb') {
        o.r = rand(8, 16);
        o.x = fromSide
          ? (Math.random() < 0.5 ? -o.r - 8 : VIEW_W + o.r + 8)
          : rand(o.r + 8, VIEW_W - o.r - 8);
        o.y = fromSide
          ? rand(HUD_H + 30, VIEW_H * 0.6)
          : -o.r - 6;
        o.vx = fromSide
          ? (o.x < 0 ? 1 : -1) * rand(100, 100 + speed * 0.5)
          : rand(-70, 70);
        o.vy = fromSide ? rand(-30, 30) : speed * rand(0.9, 1.4);
        o.rot = 0;
      } else {
        o.size = rand(16, 30);
        o.x = rand(o.size, VIEW_W - o.size);
        o.y = -o.size - 6;
        o.vx = rand(-16, 16);
        o.vy = speed * rand(1.0, 1.4);
        o.rot = rand(0, Math.PI);
        o.spin = rand(-2.5, 2.5);
      }
      st.obstacles.push(o);
    }

    function spawnPowerup(st) {
      st.powerups.push({
        x: rand(24, VIEW_W - 24),
        y: -14,
        r: 12,
        vy: 85,
        phase: rand(0, Math.PI * 2),
      });
    }

    // Circle vs axis-aligned rectangle overlap test.
    function circleRectHit(cx, cy, r, rx, ry, rw, rh) {
      const nx = clamp(cx, rx, rx + rw);
      const ny = clamp(cy, ry, ry + rh);
      const dx = cx - nx;
      const dy = cy - ny;
      return dx * dx + dy * dy < r * r;
    }

    // Collision radius per obstacle type (spike approximated by a circle).
    function obstacleHitRadius(o) {
      return o.type === 'orb' ? o.r : o.size * 0.55;
    }

    function obstacleDistanceToPlayer(o, st) {
      const dx = o.x - st.player.x;
      const dy = o.y - st.player.y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    function addScore(st, n) {
      st.score += n;
      if (st.score > st.high) st.high = st.score;
    }

    function gameOver(st, nowMs) {
      st.phase = 'over';
      st.gameOverAt = nowMs;
      st.newRecord = st.score > st.prevHigh && st.score > 0;
    }

    // Advance the simulation by dt seconds. Returns nothing; the render
    // layer reads st directly.
    function update(st, dt, nowMs) {
      if (st.phase !== 'playing' || st.paused) return;

      st.time += dt;
      st.scoreAcc += dt;
      while (st.scoreAcc >= 1) {
        st.scoreAcc -= 1;
        addScore(st, 1);
      }
      if (st.shield > 0) st.shield = Math.max(0, st.shield - dt);

      // --- player movement ------------------------------------------------
      const k = st.keys;
      let dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      let dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
      if (dx === 0 && dy === 0 && st.pointer.active) {
        const px = st.pointer.x - st.player.x;
        const py = st.pointer.y - st.player.y;
        const d = Math.sqrt(px * px + py * py);
        if (d > 3) {
          dx = px / d;
          dy = py / d;
        }
      }
      if (dx !== 0 || dy !== 0) {
        const d = Math.sqrt(dx * dx + dy * dy);
        st.player.x += (dx / d) * PLAYER_SPEED * dt;
        st.player.y += (dy / d) * PLAYER_SPEED * dt;
      }
      st.player.x = clamp(st.player.x, PLAY_LEFT, PLAY_RIGHT);
      st.player.y = clamp(st.player.y, PLAY_TOP, PLAY_BOTTOM);

      // --- spawning ---------------------------------------------------------
      st.spawnTimer -= dt;
      if (st.spawnTimer <= 0) {
        const fromSide = st.time > 25 && Math.random() < 0.2;
        spawnObstacle(st, fromSide);
        st.spawnTimer = spawnInterval(st.time) * rand(0.7, 1.3);
      }
      if (st.time >= st.nextPowerupAt) {
        spawnPowerup(st);
        st.nextPowerupAt = st.time + rand(14, 24);
      }

      // --- obstacles --------------------------------------------------------
      const kept = [];
      for (const o of st.obstacles) {
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        if (o.type === 'spike') o.rot += o.spin * dt;
        // Sideways-entering orbs bounce off the side walls.
        if (o.type === 'orb' && o.vy !== 0) {
          if (o.x < o.r && o.vx < 0) o.vx = -o.vx;
          else if (o.x > VIEW_W - o.r && o.vx > 0) o.vx = -o.vx;
        }
        // Collision with the player.
        const hit =
          o.type === 'block'
            ? circleRectHit(st.player.x, st.player.y, PLAYER_R, o.x, o.y, o.w, o.h)
            : obstacleDistanceToPlayer(o, st) < PLAYER_R + obstacleHitRadius(o);
        if (hit) {
          if (st.shield > 0) {
            addScore(st, SMASH_POINTS);
            st.bursts.push({ x: o.x, y: o.y, t: 0 });
            continue; // obstacle destroyed by the shield
          }
          gameOver(st, nowMs);
          return;
        }
        // Off the bottom (or far off the sides): counted as dodged.
        if (o.y > VIEW_H + 40 || o.x < -80 || o.x > VIEW_W + 80) {
          st.dodged += 1;
          addScore(st, DODGE_POINTS);
          continue;
        }
        kept.push(o);
      }
      st.obstacles = kept;

      // --- power-ups --------------------------------------------------------
      const keptPowerups = [];
      for (const p of st.powerups) {
        p.y += p.vy * dt;
        p.phase += dt * 4;
        const d = obstacleDistanceToPlayer(p, st);
        if (d < PLAYER_R + p.r + 2) {
          st.shield = SHIELD_SECONDS;
          addScore(st, SHIELD_PICKUP_POINTS);
          st.bursts.push({ x: p.x, y: p.y, t: 0 });
          continue;
        }
        if (p.y > VIEW_H + 30) continue;
        keptPowerups.push(p);
      }
      st.powerups = keptPowerups;

      // --- visual bursts -----------------------------------------------------
      const keptBursts = [];
      for (const b of st.bursts) {
        b.t += dt;
        if (b.t < 0.4) keptBursts.push(b);
      }
      st.bursts = keptBursts;
    }
    // == LOGIC END ==========================================================

    const HIGH_KEY = 'dsh.gameDodge.highScore';

    function loadHigh() {
      try {
        return parseInt(localStorage.getItem(HIGH_KEY), 10) || 0;
      } catch {
        return 0;
      }
    }

    function saveHigh(value) {
      try {
        localStorage.setItem(HIGH_KEY, String(value));
      } catch {
        // Storage unavailable (private mode, etc.) — scores just won't persist.
      }
    }

    // Deterministic star field for the background (rendering only).
    const STARS = (() => {
      let seed = 20240613;
      const next = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      const stars = [];
      for (let i = 0; i < 42; i++) {
        stars.push({
          x: next() * VIEW_W,
          y: next() * VIEW_H,
          r: 0.6 + next() * 1.4,
          drift: 6 + next() * 18,
          a: 0.12 + next() * 0.3,
        });
      }
      return stars;
    })();

    function roundedRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function formatTime(seconds) {
      const s = Math.floor(seconds);
      const m = Math.floor(s / 60);
      const r = s % 60;
      return m + ':' + String(r).padStart(2, '0');
    }

    // ------------------------------------------------------------------
    // Rendering (canvas 2d, design space VIEW_W x VIEW_H).
    // ------------------------------------------------------------------
    function drawBackground(ctx, nowMs) {
      const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      grad.addColorStop(0, '#0b1020');
      grad.addColorStop(1, '#141a33');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      for (const star of STARS) {
        const y = (star.y + (nowMs / 1000) * star.drift) % VIEW_H;
        ctx.globalAlpha = star.a;
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawObstacle(ctx, o) {
      if (o.type === 'block') {
        ctx.fillStyle = '#f87171';
        roundedRect(ctx, o.x, o.y, o.w, o.h, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (o.type === 'orb') {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 237, 213, 0.55)';
        ctx.beginPath();
        ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate(o.rot);
        const s = o.size;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.6);
        ctx.lineTo(s * 0.55, s * 0.45);
        ctx.lineTo(-s * 0.55, s * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 237, 213, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawPowerup(ctx, p) {
      const pulse = 1 + Math.sin(p.phase) * 0.15;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * pulse * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawPlayer(ctx, st, nowMs) {
      const { x, y } = st.player;
      // Soft glow.
      const glow = ctx.createRadialGradient(x, y, 2, x, y, PLAYER_R * 2.4);
      glow.addColorStop(0, 'rgba(94, 234, 212, 0.5)');
      glow.addColorStop(1, 'rgba(94, 234, 212, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER_R * 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Body.
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.arc(x, y, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240, 253, 250, 0.8)';
      ctx.beginPath();
      ctx.arc(x - PLAYER_R * 0.3, y - PLAYER_R * 0.3, PLAYER_R * 0.35, 0, Math.PI * 2);
      ctx.fill();
      // Shield ring.
      if (st.shield > 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((nowMs / 1000) * 2);
        ctx.strokeStyle =
          st.shield < 1.5 && Math.floor(nowMs / 120) % 2 === 0
            ? 'rgba(103, 232, 249, 0.35)'
            : '#67e8f9';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, SHIELD_R, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    function drawBursts(ctx, st) {
      for (const b of st.bursts) {
        const p = b.t / 0.4;
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 6 + p * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawHud(ctx, st) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
      ctx.fillRect(0, 0, VIEW_W, HUD_H);
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(VIEW_W, HUD_H + 0.5);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.font = '700 13px monospace';
      const midY = HUD_H / 2;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(tk('score'), 12, midY - 8);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 15px monospace';
      ctx.fillText(String(st.score), 12, midY + 9);

      ctx.textAlign = 'center';
      ctx.font = '700 13px monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(tk('time'), VIEW_W / 2, midY - 8);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 15px monospace';
      ctx.fillText(formatTime(st.time), VIEW_W / 2, midY + 9);

      ctx.textAlign = 'right';
      ctx.font = '700 13px monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(tk('best'), VIEW_W - 12, midY - 8);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 15px monospace';
      ctx.fillText(String(st.high), VIEW_W - 12, midY + 9);

      if (st.shield > 0 && st.phase === 'playing') {
        ctx.textAlign = 'center';
        ctx.font = '700 11px monospace';
        ctx.fillStyle = '#67e8f9';
        ctx.fillText(tk('shield') + ' ' + st.shield.toFixed(1) + 's', VIEW_W / 2, HUD_H + 14);
      }
    }

    function drawOverlay(ctx, st, nowMs) {
      if (st.phase === 'playing' && !st.paused) return;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.74)';
      ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
      const cx = VIEW_W / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (st.paused && st.phase === 'playing') {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '800 34px Arial, sans-serif';
        ctx.fillText(tk('paused'), cx, VIEW_H / 2);
        return;
      }

      if (st.phase === 'ready') {
        ctx.fillStyle = '#5eead4';
        ctx.font = '800 46px Arial, sans-serif';
        ctx.fillText(tk('title'), cx, VIEW_H / 2 - 70);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 14px Arial, sans-serif';
        ctx.fillText(tk('controls'), cx, VIEW_H / 2 - 10);
        const blink = 0.55 + 0.45 * Math.sin(nowMs / 280);
        ctx.globalAlpha = blink;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 16px Arial, sans-serif';
        ctx.fillText(tk('start'), cx, VIEW_H / 2 + 44);
        ctx.globalAlpha = 1;
        return;
      }

      // Game over.
      ctx.fillStyle = '#f87171';
      ctx.font = '800 40px Arial, sans-serif';
      ctx.fillText(tk('gameOver'), cx, VIEW_H / 2 - 80);
      if (st.newRecord) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 20px Arial, sans-serif';
        ctx.fillText(tk('newRecord'), cx, VIEW_H / 2 - 38);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 18px Arial, sans-serif';
      ctx.fillText(tk('score') + ': ' + st.score, cx, VIEW_H / 2 + 4);
      ctx.fillText(tk('time') + ': ' + formatTime(st.time), cx, VIEW_H / 2 + 32);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 16px Arial, sans-serif';
      ctx.fillText(tk('best') + ': ' + st.high, cx, VIEW_H / 2 + 62);
      const blink = 0.55 + 0.45 * Math.sin(nowMs / 280);
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText(tk('restart'), cx, VIEW_H / 2 + 108);
      ctx.globalAlpha = 1;
    }

    function draw(ctx, st, nowMs) {
      drawBackground(ctx, nowMs);
      for (const p of st.powerups) drawPowerup(ctx, p);
      for (const o of st.obstacles) drawObstacle(ctx, o);
      drawBursts(ctx, st);
      drawPlayer(ctx, st, nowMs);
      drawHud(ctx, st);
      drawOverlay(ctx, st, nowMs);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: the player orb dodging falling obstacles.
    // ------------------------------------------------------------------
    function DodgeIcon(props) {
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
          stroke: 'rgba(94, 234, 212, 0.45)',
          strokeWidth: 2,
        }),
        h('rect', { x: 12, y: 10, width: 14, height: 12, rx: 2, fill: '#f87171' }),
        h('path', { d: 'M40 10 L47 24 L33 24 Z', fill: '#fb923c' }),
        h('rect', {
          x: 46,
          y: 30,
          width: 10,
          height: 10,
          rx: 2,
          fill: '#f87171',
          transform: 'rotate(18 51 35)',
        }),
        h('circle', { cx: 22, cy: 34, r: 6, fill: '#fb923c' }),
        h('line', {
          x1: 16,
          y1: 28,
          x2: 16,
          y2: 38,
          stroke: 'rgba(248, 250, 252, 0.35)',
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        h('line', {
          x1: 40,
          y1: 28,
          x2: 40,
          y2: 38,
          stroke: 'rgba(248, 250, 252, 0.35)',
          strokeWidth: 2,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 38, cy: 50, r: 8, fill: '#5eead4' }),
        h('circle', {
          cx: 38,
          cy: 50,
          r: 11.5,
          fill: 'none',
          stroke: 'rgba(94, 234, 212, 0.4)',
          strokeWidth: 2,
        }),
      );
    }

    // ------------------------------------------------------------------
    // Game component.
    // ------------------------------------------------------------------
    function GameDodge(props) {
      const t =
        typeof (props && props.t) === 'function' ? props.t : (key) => key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const stateRef = useRef(null);
      if (!stateRef.current) stateRef.current = createState(loadHigh());

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d');
        const st = stateRef.current;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        let scale = 1;
        let vw = 0;
        let vh = 0;

        // Letterbox the fixed design space into the available area.
        function applySize() {
          canvas.style.width = VIEW_W * scale + 'px';
          canvas.style.height = VIEW_H * scale + 'px';
          canvas.width = Math.max(1, Math.round(VIEW_W * scale * dpr));
          canvas.height = Math.max(1, Math.round(VIEW_H * scale * dpr));
        }

        function resize() {
          const rect = wrap.getBoundingClientRect();
          vw = Math.max(0, rect.width);
          vh = Math.max(0, rect.height);
          if (vw === 0 || vh === 0) return;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          scale = Math.min(vw / VIEW_W, vh / VIEW_H);
          applySize();
        }

        // Convert a pointer event into design-space coordinates.
        function toDesign(event) {
          const rect = canvas.getBoundingClientRect();
          return {
            x: (event.clientX - rect.left) / scale,
            y: (event.clientY - rect.top) / scale,
          };
        }

        // Any key press or tap starts / restarts the game.
        function tryStart(nowMs) {
          if (st.phase === 'ready') {
            resetGame(st);
            return true;
          }
          if (st.phase === 'over' && nowMs - st.gameOverAt > 700) {
            saveHigh(st.high);
            resetGame(st);
            return true;
          }
          return false;
        }

        function isEditableTarget(el) {
          if (!el || !el.tagName) return false;
          const tag = el.tagName;
          return (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            el.isContentEditable === true
          );
        }

        function onKeyDown(event) {
          if (isEditableTarget(event.target)) return;
          let handled = true;
          switch (event.key) {
            case 'ArrowUp':
            case 'w':
            case 'W':
              st.keys.up = true;
              break;
            case 'ArrowDown':
            case 's':
            case 'S':
              st.keys.down = true;
              break;
            case 'ArrowLeft':
            case 'a':
            case 'A':
              st.keys.left = true;
              break;
            case 'ArrowRight':
            case 'd':
            case 'D':
              st.keys.right = true;
              break;
            case 'r':
            case 'R':
              if (st.phase === 'over' || st.phase === 'ready') {
                saveHigh(st.high);
                resetGame(st);
              }
              break;
            case 'p':
            case 'P':
              if (st.phase === 'playing') st.paused = !st.paused;
              break;
            case ' ':
            case 'Enter':
              tryStart(performance.now());
              break;
            default:
              // Any other key also starts the game from the ready screen.
              if (st.phase === 'ready') tryStart(performance.now());
              else handled = false;
          }
          if (handled) event.preventDefault();
        }

        function onKeyUp(event) {
          switch (event.key) {
            case 'ArrowUp':
            case 'w':
            case 'W':
              st.keys.up = false;
              break;
            case 'ArrowDown':
            case 's':
            case 'S':
              st.keys.down = false;
              break;
            case 'ArrowLeft':
            case 'a':
            case 'A':
              st.keys.left = false;
              break;
            case 'ArrowRight':
            case 'd':
            case 'D':
              st.keys.right = false;
              break;
            default:
              break;
          }
        }

        function onPointerDown(event) {
          event.preventDefault();
          const p = toDesign(event);
          st.pointer.active = true;
          st.pointer.x = p.x;
          st.pointer.y = p.y;
          tryStart(performance.now());
          if (canvas.setPointerCapture) {
            try {
              canvas.setPointerCapture(event.pointerId);
            } catch {
              // Ignore capture failures; plain pointermove still works.
            }
          }
        }

        function onPointerMove(event) {
          if (!st.pointer.active) return;
          const p = toDesign(event);
          st.pointer.x = p.x;
          st.pointer.y = p.y;
        }

        function onPointerUp() {
          st.pointer.active = false;
        }

        function onVisibility() {
          if (document.hidden && st.phase === 'playing') st.paused = true;
        }

        // --- main loop -------------------------------------------------------
        let last = performance.now();
        let raf = 0;
        function frame(now) {
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          update(st, dt, now);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, st, now);
          raf = requestAnimationFrame(frame);
        }

        // --- wire up ---------------------------------------------------------
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 480;
          vh = 640;
          scale = 1;
          applySize();
        }
        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        document.addEventListener('visibilitychange', onVisibility);
        raf = requestAnimationFrame(frame);

        return () => {
          saveHigh(st.high);
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          document.removeEventListener('visibilitychange', onVisibility);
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
              background: '#0b1020',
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
          'dodge: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 33,
              locale: NS,
              label: () => t('panel.label'),
            },
            DodgeIcon,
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
            GameDodge,
          ),
        );
      },
    };
  },
});