// Whack-a-Mole — a client panel plugin: the classic mole-banging arcade
// game as a native Harness Web UI panel. Everything (game logic, canvas
// rendering, input) runs in the browser; the host side of this bundle is a
// stub. Left-nav entry (sidebar.panellist, order 31) plus a main-area
// panel page.
window.__ModuleLoader__.load({
  id: '@local/whack-a-mole',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'whack-a-mole.panel';
    const PANEL_ID = 'whack-a-mole';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Whack-a-Mole',
        title: 'Whack-a-Mole',
        controls:
          'Click or tap a mole before it hides · Misses break your streak · Enter starts a round',
        controlsTouch: 'Tap a mole before it hides · Misses break your streak · Tap START to begin',
        score: 'SCORE',
        time: 'TIME',
        highScore: 'BEST',
        start: 'START',
        playAgain: 'PLAY AGAIN',
        gameOver: "TIME'S UP!",
        newBest: 'NEW BEST!',
      },
      zh: {
        'panel.label': '打地鼠',
        title: '打地鼠',
        controls:
          '在地鼠缩回去之前点击或触摸它 · 失误会中断连击 · 按回车键开始回合',
        controlsTouch: '在黄鼠狼躲回洞里前点击它 · 落空会中断连击 · 点击开始进入一局',
        score: '分数',
        time: '时间',
        highScore: '最高分',
        start: '开始',
        playAgain: '再来一局',
        gameOver: '时间到！',
        newBest: '新纪录！',
      },
      ja: {
        'panel.label': 'モグラたたき',
        title: 'モグラたたき',
        controls:
          'もぐる前にクリックまたはタップ ・ ハズレで連続ボーナスがリセット ・ Enterでラウンド開始',
        controlsTouch: 'モグラが隠れる前にタップ · ハズレは連続記録をリセット · スタートタップで開始',
        score: 'スコア',
        time: 'タイム',
        highScore: 'ベスト',
        start: 'スタート',
        playAgain: 'もう一度',
        gameOver: 'タイムアップ！',
        newBest: '新記録！',
      },
      es: {
        'panel.label': 'Golpea al Topo',
        title: 'Golpea al Topo',
        controls:
          'Haz clic o toca un topo antes de que se esconda · Los fallos rompen la racha · Enter para empezar',
        controlsTouch: 'Toca un topo antes de que se esconda · Los fallos rompen la racha · Toca EMPEZAR para empezar',
        score: 'PUNTOS',
        time: 'TIEMPO',
        highScore: 'RÉCORD',
        start: 'EMPEZAR',
        playAgain: 'JUGAR OTRA VEZ',
        gameOver: '¡SE ACABÓ EL TIEMPO!',
        newBest: '¡NUEVO RÉCORD!',
      },
      fr: {
        'panel.label': 'Tape-taupe',
        title: 'Tape-taupe',
        controls:
          "Cliquez ou touchez une taupe avant qu'elle ne se cache · Les ratales coupent la série · Entrée pour commencer",
        controlsTouch: 'Touchez une taupe avant sa disparition · Les ratés rompent la série · Appuyez sur COMMENCER pour jouer',
        score: 'SCORE',
        time: 'TEMPS',
        highScore: 'RECORD',
        start: 'COMMENCER',
        playAgain: 'REJOUER',
        gameOver: 'TEMPS ÉCOULÉ !',
        newBest: 'NOUVEAU RECORD !',
      },
      de: {
        'panel.label': 'Maulwurf klopfen',
        title: 'Maulwurf klopfen',
        controls:
          'Klicke oder tippe den Maulwurf an, bevor er verschwindet · Patzer beendet die Serie · Enter startet eine Runde',
        controlsTouch: 'Tippe einen Maulwurf, bevor er verschwindet · Patzer beenden die Serie · Zum Starten auf START tippen',
        score: 'PUNKTE',
        time: 'ZEIT',
        highScore: 'REKORD',
        start: 'START',
        playAgain: 'NOCHMAL',
        gameOver: 'ZEIT UM!',
        newBest: 'NEUER REKORD!',
      },
      ru: {
        'panel.label': 'Бей крота',
        title: 'Бей крота',
        controls:
          'Кликайте или нажимайте по кроту, пока он не спрятался · Промахи сбивают серию · Enter начинает раунд',
        controlsTouch: 'Коснитесь крота, пока он не спрятался · Промахи обрывают серию · Коснитесь СТАРТ, чтобы начать',
        score: 'ОЧКИ',
        time: 'ВРЕМЯ',
        highScore: 'РЕКОРД',
        start: 'СТАРТ',
        playAgain: 'ЕЩЁ РАЗ',
        gameOver: 'ВРЕМЯ ВЫШЛО!',
        newBest: 'НОВЫЙ РЕКОРД!',
      },
      pt: {
        'panel.label': 'Bate na Toupeira',
        title: 'Bate na Toupeira',
        controls:
          'Clique ou toque numa toupeira antes que ela se esconda · Errar quebra a sequência · Enter começa uma rodada',
        controlsTouch: 'Toque uma toupeira antes que ela se esconda · Erros quebram a sequência · Toque em INICIAR para começar',
        score: 'PONTOS',
        time: 'TEMPO',
        highScore: 'RECORDE',
        start: 'COMEÇAR',
        playAgain: 'JOGAR NOVAMENTE',
        gameOver: 'O TEMPO ACABOU!',
        newBest: 'NOVO RECORDE!',
      },
    };

    // Locale text is looked up lazily so it renders in the browser
    // locale once the dictionary is registered.
    // ------------------------------------------------------------------
    // Touch support: this game is tap-native (tap holes / tap START,
    // touch-action: none); auto-detection only switches the hint
    // wording on touch devices so it says "tap START" instead of
    // mentioning the Enter key. Keyboard (Enter / Space) always stays
    // active. Re-checks on resize / orientation / pointer changes.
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

    // == LOGIC START (DOM-free) ==========================================
    // Board geometry and round tuning. Pure data — no DOM access.

    const COLS = 3;
    const ROWS = 3;
    const HOLES = COLS * ROWS;
    const ROUND_MS = 45000; // each round lasts 45 seconds
    const RISE_MS = 180; // mole pop-up duration
    const RETREAT_MS = 220; // mole hide duration
    const HIT_MS = 320; // whacked-mole celebration duration
    const COOLDOWN_MS = 650; // a hole stays empty this long after a mole
    const MAX_ACTIVE = 4; // most moles up at once
    const FIRST_SPAWN_MS = 400; // delay before the first mole of a round
    const FLOAT_MS = 600; // "+N" popup lifetime

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    // Difficulty ramps: as the round progresses, moles appear more
    // frequently and stay up for less time.
    function spawnGapFor(progress) {
      return lerp(950, 380, progress);
    }
    function stayFor(progress) {
      return lerp(1500, 700, progress);
    }

    // Moles currently visible (rising or fully up).
    function activeMoles(holes) {
      let n = 0;
      for (const hole of holes) {
        const m = hole.mole;
        if (m && (m.phase === 'rising' || m.phase === 'up')) n++;
      }
      return n;
    }

    // Pick a random hole that has no mole and is off cooldown; null if none.
    function pickHole(holes, rng, now) {
      const free = [];
      for (let i = 0; i < holes.length; i++) {
        const hole = holes[i];
        if (!hole.mole && now >= hole.cooldownUntil) free.push(i);
      }
      if (!free.length) return null;
      return free[Math.floor(rng() * free.length)];
    }

    function newHoles() {
      const holes = [];
      for (let i = 0; i < HOLES; i++) {
        holes.push({ mole: null, cooldownUntil: 0 });
      }
      return holes;
    }

    // Points for one whack: 1, plus a streak bonus (up to +4) once the
    // player chains consecutive hits without a miss.
    function whackPoints(streak) {
      return 1 + Math.min(4, Math.floor(streak / 5));
    }

    function clamp01(v) {
      return v < 0 ? 0 : v > 1 ? 1 : v;
    }
    function easeOutQuad(t) {
      return 1 - (1 - t) * (1 - t);
    }
    function easeOutBack(t) {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    // == LOGIC END ========================================================

    // Canvas geometry (logical units; the RAF loop letterbox-scales).
    const PAD = 12;
    const GAP = 12;
    const CELL = 120;
    const BOARD = COLS * CELL + (COLS + 1) * GAP; // 408
    const TOP_H = 68;
    const VIEW_W = BOARD + PAD * 2; // 432
    const BOARD_Y = PAD + TOP_H + GAP; // 92
    const VIEW_H = BOARD_Y + BOARD + PAD; // 512
    const HOLE_R = 42;

    const HIGH_KEY = 'dsh.gameWhackAMole.high';

    // Artwork colors (the canvas artwork keeps its own palette; only the
    // panel chrome follows the host theme).
    const FIELD_BG = '#8bc34a';
    const BOARD_BG = '#689f38';
    const HOLE_BG = '#26140e';
    const BOX_BG = '#4e342e';
    const BOX_LABEL = '#d7ccc8';
    const BOX_VALUE = '#ffffff';
    const TITLE_COLOR = '#33691e';
    const MOLE_FUR = '#8d6e63';
    const MOLE_EAR = '#bcaaa4';
    const MOLE_MUZZLE = '#d7ccc8';
    const MOLE_NOSE = '#f06292';
    const MOLE_DARK = '#26140e';
    const OVERLAY_BG = 'rgba(38, 20, 14, 0.62)';
    const BTN_BG = '#f9a825';
    const BTN_TEXT = '#3e2723';
    const TEXT_LIGHT = '#fff8e1';
    const TEXT_GOLD = '#ffd54f';
    const TEXT_DIM = '#ffe082';
    const FLOAT_COLOR = '#fff59d';

    function loadHigh() {
      try {
        const raw = window.localStorage.getItem(HIGH_KEY);
        const n = raw == null ? 0 : parseInt(raw, 10);
        return Number.isFinite(n) && n > 0 ? n : 0;
      } catch {
        return 0;
      }
    }
    function saveHigh(n) {
      try {
        window.localStorage.setItem(HIGH_KEY, String(n));
      } catch {
        // Storage unavailable — keep playing without persistence.
      }
    }

    function createGame() {
      return {
        phase: 'idle', // 'idle' | 'playing' | 'over'
        holes: newHoles(),
        score: 0,
        streak: 0,
        elapsed: 0,
        spawnIn: 0,
        high: loadHigh(),
        startBest: 0,
        newBest: false,
        floats: [],
        buttonRect: null,
        rng: Math.random,
      };
    }

    function startRound(g) {
      g.holes = newHoles();
      g.score = 0;
      g.streak = 0;
      g.elapsed = 0;
      g.spawnIn = FIRST_SPAWN_MS;
      g.startBest = g.high;
      g.newBest = false;
      g.floats = [];
      g.phase = 'playing';
    }

    function holeCenter(i) {
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      return {
        cx: PAD + GAP + c * (CELL + GAP) + CELL / 2,
        cy: BOARD_Y + GAP + r * (CELL + GAP) + CELL / 2,
      };
    }

    // Advance the simulation by dt milliseconds (RAF timestamps are ms).
    function updateGame(g, dt, now) {
      // Mole phase transitions run in every phase so retreating and
      // whacked moles finish their animation after the round ends.
      for (const hole of g.holes) {
        const m = hole.mole;
        if (!m) continue;
        if (m.phase === 'rising' && now - m.upStart >= RISE_MS) {
          m.phase = 'up';
        } else if (m.phase === 'up' && now - m.upStart >= m.stay) {
          m.phase = 'retreating';
          m.retreatStart = now;
        } else if (
          m.phase === 'retreating' &&
          now - m.retreatStart >= RETREAT_MS
        ) {
          hole.mole = null;
          hole.cooldownUntil = now + COOLDOWN_MS;
        } else if (m.phase === 'hit' && now - m.hitStart >= HIT_MS) {
          hole.mole = null;
          hole.cooldownUntil = now + COOLDOWN_MS;
        }
      }
      if (g.phase !== 'playing') return;
      g.elapsed += dt;
      if (g.elapsed >= ROUND_MS) {
        // Time is up: stop spawning, let any visible moles retreat.
        g.elapsed = ROUND_MS;
        g.phase = 'over';
        g.newBest = g.score > g.startBest && g.score > 0;
        for (const hole of g.holes) {
          const m = hole.mole;
          if (m && (m.phase === 'rising' || m.phase === 'up')) {
            m.phase = 'retreating';
            m.retreatStart = now;
          }
        }
        return;
      }
      const progress = Math.min(1, g.elapsed / ROUND_MS);
      g.spawnIn -= dt;
      if (g.spawnIn <= 0) {
        if (activeMoles(g.holes) < MAX_ACTIVE) {
          const idx = pickHole(g.holes, g.rng, now);
          if (idx != null) {
            g.holes[idx].mole = {
              phase: 'rising',
              upStart: now,
              stay: stayFor(progress),
            };
          }
        }
        g.spawnIn = spawnGapFor(progress) * (0.75 + g.rng() * 0.5);
      }
    }

    // Whack the mole in hole i. Only visible moles count.
    function whack(g, i, m, now) {
      const pts = whackPoints(g.streak);
      g.streak += 1;
      g.score += pts;
      if (g.score > g.high) {
        g.high = g.score;
        saveHigh(g.high);
      }
      m.phase = 'hit';
      m.hitStart = now;
      const { cx, cy } = holeCenter(i);
      g.floats.push({ value: pts, x: cx, y: cy - HOLE_R * 0.6, start: now });
    }

    // How far the mole has popped out (0 = hidden, 1 = fully up).
    function moleRise(m, now) {
      switch (m.phase) {
        case 'rising':
          return easeOutBack(clamp01((now - m.upStart) / RISE_MS));
        case 'up':
          return 1;
        case 'retreating':
          return (
            1 - easeOutQuad(clamp01((now - m.retreatStart) / RETREAT_MS))
          );
        case 'hit':
          return Math.max(
            0,
            1 - clamp01((now - m.hitStart) / (HIT_MS * 0.7)),
          );
        default:
          return 0;
      }
    }

    // -- drawing ----------------------------------------------------------

    function roundedRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawStar(ctx, x, y, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawXEye(ctx, x, y) {
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.moveTo(x + 4, y - 4);
      ctx.lineTo(x - 4, y + 4);
      ctx.stroke();
    }

    function drawMole(ctx, cx, cy, rise, m, now) {
      if (rise <= 0.03) return;
      ctx.save();
      // Clip to the hole opening so the mole appears to come out of it.
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, HOLE_R - 1, HOLE_R * 0.72 - 1, 0, 0, Math.PI * 2);
      ctx.clip();
      const dy = (1 - rise) * HOLE_R * 2.2;
      const bx = cx;
      const by = cy + HOLE_R * 0.5 + dy;
      // body
      ctx.fillStyle = MOLE_FUR;
      ctx.beginPath();
      ctx.ellipse(bx, by, 24, 29, 0, 0, Math.PI * 2);
      ctx.fill();
      // ears
      ctx.beginPath();
      ctx.arc(bx - 17, by - 22, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx + 17, by - 22, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = MOLE_EAR;
      ctx.beginPath();
      ctx.arc(bx - 17, by - 22, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx + 17, by - 22, 3, 0, Math.PI * 2);
      ctx.fill();
      // muzzle
      ctx.fillStyle = MOLE_MUZZLE;
      ctx.beginPath();
      ctx.ellipse(bx, by + 9, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // eyes
      if (m.phase === 'hit') {
        ctx.strokeStyle = MOLE_DARK;
        ctx.lineWidth = 2;
        drawXEye(ctx, bx - 9, by - 7);
        drawXEye(ctx, bx + 9, by - 7);
      } else {
        ctx.fillStyle = MOLE_DARK;
        ctx.beginPath();
        ctx.arc(bx - 9, by - 7, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx + 9, by - 7, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // nose
      ctx.fillStyle = MOLE_NOSE;
      ctx.beginPath();
      ctx.ellipse(bx, by + 5, 5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // impact flash while the mole is being whacked
      if (m.phase === 'hit') {
        const p = clamp01((now - m.hitStart) / HIT_MS);
        drawStar(
          ctx,
          cx,
          cy - HOLE_R * 0.4,
          10 + 14 * p,
          'rgba(255, 213, 79, ' + (1 - p).toFixed(3) + ')',
        );
      }
    }

    function drawFloat(ctx, f, now) {
      const p = clamp01((now - f.start) / FLOAT_MS);
      const y = f.y - 30 * easeOutQuad(p);
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = FLOAT_COLOR;
      ctx.font = '800 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+' + f.value, f.x, y);
      ctx.globalAlpha = 1;
    }

    function drawTopBar(ctx, g) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = TITLE_COLOR;
      ctx.font = '800 24px Arial, sans-serif';
      ctx.fillText(tk('panel.label'), PAD + 2, PAD + TOP_H / 2);

      const boxes = [
        { w: 70, label: tk('score'), value: String(g.score) },
        {
          w: 70,
          label: tk('time'),
          value:
            g.phase === 'playing'
              ? String(
                  Math.max(0, Math.ceil((ROUND_MS - g.elapsed) / 1000)),
                )
              : '—',
        },
        { w: 76, label: tk('highScore'), value: String(g.high) },
      ];
      let x = VIEW_W - PAD;
      for (let i = boxes.length - 1; i >= 0; i--) {
        const b = boxes[i];
        x -= b.w;
        const y = PAD + (TOP_H - 56) / 2;
        ctx.fillStyle = BOX_BG;
        roundedRect(ctx, x, y, b.w, 56, 8);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = BOX_LABEL;
        ctx.font = '700 11px Arial, sans-serif';
        ctx.fillText(b.label, x + b.w / 2, y + 16);
        ctx.fillStyle = BOX_VALUE;
        ctx.font = '800 20px Arial, sans-serif';
        ctx.fillText(b.value, x + b.w / 2, y + 38);
        x -= 6;
      }
    }

    function drawButton(ctx, g, label) {
      const bw = 200;
      const bh = 50;
      const cx = PAD + BOARD / 2;
      const cy = BOARD_Y + BOARD / 2;
      const bx = cx - bw / 2;
      const by = cy + 62;
      ctx.fillStyle = BTN_BG;
      roundedRect(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.fillStyle = BTN_TEXT;
      ctx.font = '800 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, by + bh / 2 + 1);
      g.buttonRect = { x: bx, y: by, w: bw, h: bh };
    }

    function drawOverlay(ctx, g) {
      if (g.phase === 'playing') {
        g.buttonRect = null;
        return;
      }
      ctx.fillStyle = OVERLAY_BG;
      roundedRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 10);
      ctx.fill();
      const cx = PAD + BOARD / 2;
      const cy = BOARD_Y + BOARD / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = [];
      if (g.phase === 'idle') {
        ctx.fillStyle = TEXT_LIGHT;
        ctx.font = '800 32px Arial, sans-serif';
        ctx.fillText(tk('title'), cx, cy - 80);
        lines.push({
          text: tk('highScore') + ': ' + g.high,
          color: TEXT_DIM,
          size: 16,
        });
      } else {
        ctx.fillStyle = TEXT_LIGHT;
        ctx.font = '800 32px Arial, sans-serif';
        ctx.fillText(tk('gameOver'), cx, cy - 96);
        lines.push({
          text: tk('score') + ': ' + g.score,
          color: '#ffffff',
          size: 20,
        });
        if (g.newBest) {
          lines.push({ text: tk('newBest'), color: TEXT_GOLD, size: 18 });
        } else {
          lines.push({
            text: tk('highScore') + ': ' + g.high,
            color: TEXT_DIM,
            size: 14,
          });
        }
      }
      let y = cy - 30;
      for (const line of lines) {
        ctx.fillStyle = line.color;
        ctx.font = '700 ' + line.size + 'px Arial, sans-serif';
        ctx.fillText(line.text, cx, y);
        y += line.size + 16;
      }
      drawButton(ctx, g, g.phase === 'idle' ? tk('start') : tk('playAgain'));
    }

    function draw(ctx, g, now) {
      // background
      ctx.fillStyle = FIELD_BG;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawTopBar(ctx, g);
      // board
      ctx.fillStyle = BOARD_BG;
      roundedRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 10);
      ctx.fill();
      // holes (rim first, then the dark opening, then any mole inside)
      for (let i = 0; i < HOLES; i++) {
        const { cx, cy } = holeCenter(i);
        ctx.fillStyle = BOARD_BG;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy + 4,
          HOLE_R + 6,
          HOLE_R * 0.72 + 6,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.fillStyle = HOLE_BG;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 4, HOLE_R, HOLE_R * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        const m = g.holes[i].mole;
        if (m) drawMole(ctx, cx, cy, moleRise(m, now), m, now);
      }
      // floating score popups
      g.floats = g.floats.filter((f) => now - f.start < FLOAT_MS);
      for (const f of g.floats) drawFloat(ctx, f, now);
      drawOverlay(ctx, g);
    }

    // -- React component ----------------------------------------------------

    const WhackAMoleIcon = () =>
      h('img', {
        src: './icon.svg',
        alt: '',
        width: 20,
        height: 20,
        style: {
          display: 'block',
          width: 20,
          height: 20,
          borderRadius: 4,
          flexShrink: 0,
        },
      });

    const WhackAMole = () => {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      // Touch device auto-detection: hint wording only.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const g = createGame();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        let scale = 1;
        let raf = 0;

        const fit = () => {
          const rect = wrap.getBoundingClientRect();
          const cw = Math.max(0, rect.width);
          const ch = Math.max(0, rect.height);
          if (!cw || !ch) return;
          scale = Math.min(cw / VIEW_W, ch / VIEW_H);
          const dw = Math.max(1, Math.round(VIEW_W * scale));
          const dh = Math.max(1, Math.round(VIEW_H * scale));
          canvas.style.width = dw + 'px';
          canvas.style.height = dh + 'px';
          canvas.width = Math.round(dw * dpr);
          canvas.height = Math.round(dh * dpr);
        };

        let last = 0;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
          const dt = last ? Math.min(100, now - last) : 16;
          last = now;
          updateGame(g, dt, now);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g, now);
        };

        // Click/tap a visible mole to whack it. Canvas coordinates are
        // mapped through the letterbox-scaled CSS rect to logical units.
        const onPointerDown = (e) => {
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
          const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
          if (g.phase !== 'playing') {
            const b = g.buttonRect;
            if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
              startRound(g);
            }
            return;
          }
          const now = performance.now();
          for (let i = 0; i < HOLES; i++) {
            const { cx, cy } = holeCenter(i);
            const dx = x - cx;
            const dy = y - (cy + 4);
            const r = HOLE_R + 6;
            if (dx * dx + dy * dy <= r * r) {
              const m = g.holes[i].mole;
              if (m && (m.phase === 'rising' || m.phase === 'up')) {
                whack(g, i, m, now);
              } else {
                g.streak = 0; // a miss breaks the streak
              }
              return;
            }
          }
        };

        // Enter / Space starts a round from the idle or game-over screen.
        const onKeyDown = (e) => {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (e.code !== 'Enter' && e.code !== 'Space') return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.phase !== 'playing') startRound(g);
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(wrap);
        raf = requestAnimationFrame(loop);
        return () => {
          cancelAnimationFrame(raf);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('keydown', onKeyDown);
          ro.disconnect();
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
            background: 'var(--dsw-color-bg-elevated, #161b22)',
            color: 'var(--dsw-color-text, #e6e6e6)',
            overflow: 'hidden',
          },
        },
        // Header bar.
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 12px',
              borderBottom: '1px solid var(--dsw-color-border, #2a2f3a)',
              flexShrink: 0,
            },
          },
          h(
            'div',
            {
              style: {
                fontSize: 15,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              },
            },
            tk('title'),
          ),
          h(
            'div',
            {
              style: {
                fontSize: 12,
                opacity: 0.7,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              },
            },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        // Canvas stage.
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: 1,
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: FIELD_BG,
            },
          },
          h('canvas', {
            ref: canvasRef,
            style: { display: 'block', touchAction: 'none' },
            'aria-label': tk('title'),
          }),
        ),
      );
    };

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'whack-a-mole: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 31,
              locale: NS,
              label: () => t('panel.label'),
            },
            WhackAMoleIcon,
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
            WhackAMole,
          ),
        );
      },
    };
  },
});