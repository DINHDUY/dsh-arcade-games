// Unblock Me — a client panel plugin: a sliding-block escape puzzle
// presented as a native Harness Web UI panel. Everything (game loop,
// rendering, input) runs in the browser; the host side of this bundle is
// a stub. Left-nav entry (sidebar.panellist, order 70) plus a main-area
// panel page.
window.__ModuleLoader__.load({
  id: '@local/unblock-me',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'unblock-me.panel';
    const PANEL_ID = 'unblock-me';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing. Key sets are identical per locale.
    const DICTS = {
      en: {
        'panel.label': 'Unblock Me',
        title: 'Unblock Me',
        controls: 'Drag: blocks · Keys: arrows + Space · Undo: Z · Reset: R',
        controlsTouch: 'Drag: blocks · Tap to continue',
        level: 'LEVEL',
        moves: 'MOVES',
        best: 'BEST',
        youWin: 'YOU WIN!',
        gameOver: 'ALL LEVELS COMPLETE',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '滑块逃生',
        title: '滑块逃生',
        controls: '拖动：方块 · 按键：方向键 + 空格 · 撤销：Z · 重置：R',
        controlsTouch: '拖动：方块 · 点击继续',
        level: '关卡',
        moves: '步数',
        best: '最佳',
        youWin: '你赢了！',
        gameOver: '全部关卡完成',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },

      ja: {
        'panel.label': 'ブロック脱出',
        title: 'ブロック脱出',
        controls: 'ドラッグ：ブロック · キー：矢印 + スペース · 元に戻す：Z · リセット：R',
        controlsTouch: 'ドラッグ：ブロック · タップで続行',
        level: 'レベル',
        moves: '手数',
        best: 'ベスト',
        youWin: '胜利！',
        gameOver: '全レベルクリア',
        pressStart: 'Enterキーで続行',
        pressStartTouch: 'タップで続行',
      },

      es: {
        'panel.label': 'Unblock Me',
        title: 'Unblock Me',
        controls: 'Arrastrar: bloques · Teclas: flechas + Espacio · Deshacer: Z · Reiniciar: R',
        controlsTouch: 'Arrastra: bloques · Toca para continuar',
        level: 'NIV',
        moves: 'MOVIM',
        best: 'RÉCORD',
        youWin: '¡GANASTE!',
        gameOver: 'TODOS LOS NIVELES COMPLETADOS',
        pressStart: 'PULSA INTRO PARA CONTINUAR',
        pressStartTouch: 'TOCA PARA CONTINUAR',
      },

      fr: {
        'panel.label': 'Unblock Me',
        title: 'Unblock Me',
        controls: 'Glisser : blocs · Touches : flèches + Espace · Annuler : Z · Réinitialiser : R',
        controlsTouch: 'Glisser : blocs · Appuyez pour continuer',
        level: 'NIV',
        moves: 'COUPS',
        best: 'RECORD',
        youWin: 'VOUS AVEZ GAGNÉ !',
        gameOver: 'TOUS LES NIVEAUX TERMINÉS',
        pressStart: 'APPUYEZ SUR ENTRÉE POUR CONTINUER',
        pressStartTouch: 'APPUYEZ POUR CONTINUER',
      },

      de: {
        'panel.label': 'Unblock Me',
        title: 'Unblock Me',
        controls: 'Ziehen: Blöcke · Tasten: Pfeile + Leertaste · Rückgängig: Z · Neustart: R',
        controlsTouch: 'Ziehen: Blöcke · Tippen zum Fortfahren',
        level: 'LEVEL',
        moves: 'ZÜGE',
        best: 'REKORD',
        youWin: 'DU HAST GEWONNEN!',
        gameOver: 'ALLE LEVEL ABSOLVIERT',
        pressStart: 'DRÜCKE ENTER, UM FORTZUF AHREN',
        pressStartTouch: 'ZUM FORTFAHREN TIPPE',
      },

      ru: {
        'panel.label': 'Выход из плена',
        title: 'Выход из плена',
        controls: 'Перетаскивание: блоки · Клавиши: стрелки + Пробел · Отмена: Z · Сброс: R',
        controlsTouch: 'Перетаскивание: блоки · Коснитесь для продолжения',
        level: 'УР.',
        moves: 'ХОДЫ',
        best: 'РЕКОРД',
        youWin: 'ПОБЕДА!',
        gameOver: 'ВСЕ УРОВНИ ПРОЙДЕНЫ',
        pressStart: 'НАЖМИТЕ ENTER, ЧТОБЫ ПРОДОЛЖИТЬ',
        pressStartTouch: 'КОСНИТЕСЬ ЧТОБЫ ПРОДОЛЖИТЬ',
      },

      pt: {
        'panel.label': 'Unblock Me',
        title: 'Unblock Me',
        controls: 'Arrastar: blocos · Teclas: setas + Espaço · Desfazer: Z · Reiniciar: R',
        controlsTouch: 'Arraste: blocos · Toque para continuar',
        level: 'NV',
        moves: 'MOVIM',
        best: 'RECORDE',
        youWin: 'VOCÊ VENCEU!',
        gameOver: 'TODOS OS NÍVEIS COMPLETOS',
        pressStart: 'PREMA ENTER PARA CONTINUAR',
        pressStartTouch: 'TOQUE PARA CONTINUAR',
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
    // Touch support: blocks already drag via pointer events; the wave
    // adds tap-to-start/continue on menu / won / done screens
    // (previously keyboard-only) and wording variants. Multi-touch:
    // drag state is a single slot, so a second finger's pointerdown
    // is ignored while one drag is active (ownership gating) and
    // move/release events are matched by pointerId. Auto-detected
    // via ontouchstart / maxTouchPoints / (pointer: coarse),
    // re-checked on resize / orientation changes.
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

    // Geometry. Logical canvas space is fixed; the view transform scales
    // it to fit the panel, so drawing code never touches device pixels.
    const CELL = 56;
    const COLS = 6;
    const ROWS = 6;
    const HUD_H = 34;
    const W = COLS * CELL;
    const H = HUD_H + ROWS * CELL;
    const EXIT_ROW = 2; // the hero block's row; exit gap is on the right edge
    const HERO_WIN_X = 4; // hero (w=2) wins when it occupies columns 4-5
    const EXIT_MS = 400; // exit slide animation duration
    const STEP_MS = 1000 / 60; // fixed simulation step

    function B(x, y, w, hh, hero) {
      const b = { x, y, w, h: hh };
      if (hero) b.hero = true;
      return b;
    }

    // Twelve handcrafted presets of increasing difficulty. The hero is
    // always the 2x1 horizontal red block at row 2, columns 0-1; the exit
    // is the gap on the right edge of row 2. Other blocks are 1x2 vertical
    // or 2x1 horizontal obstacles that slide only along their long axis.
    const PRESETS = [
      // 1 — one vertical blocker in the exit lane.
      [B(0, 2, 2, 1, true), B(4, 1, 1, 2)],
      // 2 — two blockers, one escapes up, one down.
      [B(0, 2, 2, 1, true), B(3, 1, 1, 2), B(5, 2, 1, 2)],
      // 3 — blocker plus harmless decoys.
      [B(0, 2, 2, 1, true), B(2, 2, 1, 2), B(0, 4, 2, 1), B(4, 0, 1, 2)],
      // 4 — stacked column: bottom blocker must duck downward.
      [B(0, 2, 2, 1, true), B(3, 0, 1, 2), B(3, 2, 1, 2), B(4, 4, 2, 1)],
      // 5 — three lanes to clear.
      [B(0, 2, 2, 1, true), B(5, 1, 1, 2), B(3, 2, 1, 2), B(1, 3, 1, 2)],
      // 6 — choose the escape direction.
      [B(0, 2, 2, 1, true), B(2, 1, 1, 2), B(4, 2, 1, 2), B(0, 5, 2, 1)],
      // 7 — three blockers sitting right in the lane.
      [B(0, 2, 2, 1, true), B(2, 2, 1, 2), B(3, 2, 1, 2), B(5, 2, 1, 2), B(1, 0, 1, 2)],
      // 8 — upward escape blocked; the downward one is the only way.
      [B(0, 2, 2, 1, true), B(4, 0, 1, 2), B(4, 2, 1, 2), B(2, 4, 2, 1)],
      // 9 — four-lane traffic.
      [B(0, 2, 2, 1, true), B(2, 2, 1, 2), B(3, 2, 1, 2), B(4, 1, 1, 2), B(5, 3, 1, 2)],
      // 10 — stacked pair at the exit column.
      [B(0, 2, 2, 1, true), B(5, 0, 1, 2), B(5, 2, 1, 2), B(3, 2, 1, 2), B(1, 4, 1, 2)],
      // 11 — four blockers across the whole lane.
      [B(0, 2, 2, 1, true), B(2, 1, 1, 2), B(3, 2, 1, 2), B(4, 2, 1, 2), B(5, 1, 1, 2), B(1, 4, 1, 2)],
      // 12 — chained: slide the horizontal out of the way first, then the
      // vertical above it can rise, and the last blocker ducks downward.
      [B(0, 2, 2, 1, true), B(3, 0, 2, 1), B(4, 1, 1, 2), B(2, 2, 1, 2), B(5, 2, 1, 2)],
    ];

    // ------------------------------------------------------------------
    // Game logic
    // ------------------------------------------------------------------

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function createGame() {
      return {
        state: 'menu', // menu | playing | exiting | won | done
        frame: 0,
        level: 1,
        moves: 0,
        best: {}, // level number -> best (fewest) moves, kept in memory
        blocks: [],
        history: [], // snapshots of block positions, one per move
        selected: -1,
        cursor: { x: 1, y: 2 },
        drag: null, // { i, axis, start, off, neg, pos }
        shake: { i: -1, t: 0 },
        exitT: 0,
        winMoves: 0,
      };
    }

    function loadLevel(g, level) {
      g.blocks = PRESETS[(level - 1) % PRESETS.length].map((b) => ({ ...b }));
      g.moves = 0;
      g.history = [];
      g.selected = -1;
      g.cursor = { x: 1, y: 2 };
      g.drag = null;
      g.shake = { i: -1, t: 0 };
      g.exitT = 0;
      g.state = 'playing';
    }

    function blockAt(g, cx, cy) {
      for (let i = 0; i < g.blocks.length; i++) {
        const b = g.blocks[i];
        if (cx >= b.x && cx < b.x + b.w && cy >= b.y && cy < b.y + b.h) return i;
      }
      return -1;
    }

    // How many cells block i can travel in direction (dx, dy) before
    // hitting a wall or another block.
    function freeSteps(blocks, i, dx, dy) {
      const occ = new Set();
      blocks.forEach((b, j) => {
        if (j === i) return;
        for (let ax = 0; ax < b.w; ax++) {
          for (let ay = 0; ay < b.h; ay++) occ.add(b.x + ax + ',' + (b.y + ay));
        }
      });
      const b = blocks[i];
      let n = 0;
      for (let s = 1; s <= 8; s++) {
        const nx = b.x + dx * s;
        const ny = b.y + dy * s;
        let ok = true;
        for (let ax = 0; ax < b.w && ok; ax++) {
          for (let ay = 0; ay < b.h && ok; ay++) {
            const cx = nx + ax;
            const cy = ny + ay;
            if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS || occ.has(cx + ',' + cy)) {
              ok = false;
            }
          }
        }
        if (!ok) break;
        n = s;
      }
      return n;
    }

    function applyMove(g, i, dx, dy) {
      g.history.push(g.blocks.map((b) => ({ x: b.x, y: b.y })));
      g.blocks[i].x += dx;
      g.blocks[i].y += dy;
      g.moves++;
      const hero = g.blocks.find((b) => b.hero);
      if (hero && hero.x === HERO_WIN_X) {
        g.state = 'exiting';
        g.exitT = 0;
        g.winMoves = g.moves;
        const prev = g.best[g.level];
        if (prev == null || g.moves < prev) g.best[g.level] = g.moves;
      }
    }

    function slideSelected(g, dx, dy) {
      const b = g.blocks[g.selected];
      if (!b) return;
      const axis = b.w > b.h ? 'x' : 'y';
      // Blocks slide only along their long axis; perpendicular presses
      // are ignored.
      if ((axis === 'x' && dy !== 0) || (axis === 'y' && dx !== 0)) return;
      const steps = freeSteps(g.blocks, g.selected, dx, dy);
      if (steps >= 1) {
        applyMove(g, g.selected, dx, dy);
      } else {
        g.shake = { i: g.selected, t: 14 };
      }
    }

    function undo(g) {
      if (!g.history.length) return;
      const snap = g.history.pop();
      snap.forEach((p, i) => {
        g.blocks[i].x = p.x;
        g.blocks[i].y = p.y;
      });
      g.moves = Math.max(0, g.moves - 1);
      g.selected = -1;
      g.drag = null;
    }

    // Advance past the win overlay: next level, or the completion screen
    // after the final preset level.
    function progress(g) {
      if (g.level >= PRESETS.length) {
        g.state = 'done';
      } else {
        g.level++;
        loadLevel(g, g.level);
      }
    }

    function update(g) {
      g.frame++;
      if (g.shake.t > 0) g.shake.t--;
      if (g.state === 'exiting') {
        g.exitT += STEP_MS;
        if (g.exitT >= EXIT_MS) g.state = 'won';
      }
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------

    function rr(ctx, x, y, w, hh, r) {
      const rad = Math.min(r, w / 2, hh / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + hh, rad);
      ctx.arcTo(x + w, y + hh, x, y + hh, rad);
      ctx.arcTo(x, y + hh, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function drawBoard(ctx, g) {
      // Board backdrop.
      ctx.fillStyle = '#131a28';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);

      // Grid cells with a subtle outline.
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < COLS; c++) {
        ctx.moveTo(c * CELL + 0.5, HUD_H);
        ctx.lineTo(c * CELL + 0.5, H);
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.moveTo(0, HUD_H + r * CELL + 0.5);
        ctx.lineTo(W, HUD_H + r * CELL + 0.5);
      }
      ctx.stroke();

      // Board frame with a gap on the right edge at the exit row.
      const gapTop = HUD_H + EXIT_ROW * CELL;
      const gapBottom = gapTop + CELL;
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(1, 1 + HUD_H);
      ctx.lineTo(W - 1, 1 + HUD_H); // top
      ctx.lineTo(W - 1, gapTop); // right, upper part
      ctx.moveTo(W - 1, gapBottom); // right, lower part (gap between)
      ctx.lineTo(W - 1, H - 1);
      ctx.lineTo(1, H - 1); // bottom
      ctx.lineTo(1, 1 + HUD_H); // left
      ctx.stroke();

      // Amber chevrons marking the exit direction at the gap.
      const cy = gapTop + CELL / 2;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(W - 18, cy - 6);
      ctx.lineTo(W - 12, cy);
      ctx.lineTo(W - 18, cy + 6);
      ctx.moveTo(W - 10, cy - 6);
      ctx.lineTo(W - 4, cy);
      ctx.lineTo(W - 10, cy + 6);
      ctx.stroke();
    }

    function drawBlock(ctx, g, i) {
      const b = g.blocks[i];
      let px = b.x * CELL;
      let py = HUD_H + b.y * CELL;
      const bw = b.w * CELL;
      const bh = b.h * CELL;

      if (g.drag && g.drag.i === i) {
        if (g.drag.axis === 'x') px += g.drag.off * CELL;
        else py += g.drag.off * CELL;
      }
      if (g.shake.i === i && g.shake.t > 0) {
        px += Math.sin(g.shake.t * 1.2) * 2.5;
      }
      if (g.state === 'exiting' && b.hero) {
        const p = Math.min(1, g.exitT / EXIT_MS);
        px += p * p * CELL * 3; // accelerate off the board through the exit
      }

      const inset = 3;
      const x = px + inset;
      const y = py + inset;
      const w = bw - inset * 2;
      const hh = bh - inset * 2;

      ctx.save();
      if (b.hero) {
        ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
        ctx.shadowBlur = 14;
      }
      const grad = ctx.createLinearGradient(0, y, 0, y + hh);
      if (b.hero) {
        grad.addColorStop(0, '#f87171');
        grad.addColorStop(1, '#c22633');
      } else {
        grad.addColorStop(0, '#4a5872');
        grad.addColorStop(1, '#333e54');
      }
      ctx.fillStyle = grad;
      rr(ctx, x, y, w, hh, 8);
      ctx.fill();
      ctx.restore();

      // Top highlight.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x + 4, y + 3, w - 8, 3);

      // Grip lines: horizontal blocks get horizontal grips, vertical
      // blocks get vertical grips.
      ctx.strokeStyle = 'rgba(8, 12, 22, 0.4)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (b.w > b.h) {
        const gy = y + hh / 2;
        ctx.moveTo(x + w * 0.3, gy - 4);
        ctx.lineTo(x + w * 0.7, gy - 4);
        ctx.moveTo(x + w * 0.3, gy + 4);
        ctx.lineTo(x + w * 0.7, gy + 4);
      } else {
        const gx = x + w / 2;
        ctx.moveTo(gx - 4, y + hh * 0.3);
        ctx.lineTo(gx - 4, y + hh * 0.7);
        ctx.moveTo(gx + 4, y + hh * 0.3);
        ctx.lineTo(gx + 4, y + hh * 0.7);
      }
      ctx.stroke();

      // Selection outline.
      if (g.selected === i && g.state === 'playing') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        rr(ctx, x - 1.5, y - 1.5, w + 3, hh + 3, 9);
        ctx.stroke();
      }
    }

    function drawCursor(ctx, g) {
      if (g.state !== 'playing') return;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        g.cursor.x * CELL + 2.5,
        HUD_H + g.cursor.y * CELL + 2.5,
        CELL - 5,
        CELL - 5,
      );
      ctx.setLineDash([]);
    }

    function drawHud(ctx, g) {
      ctx.fillStyle = '#0a0e18';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(125, 150, 190, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H + 0.5);
      ctx.lineTo(W, HUD_H + 0.5);
      ctx.stroke();

      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.textBaseline = 'middle';
      const cy = HUD_H / 2 + 1;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7ec8ff';
      ctx.fillText(tk('level') + ' ' + g.level, 10, cy);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(tk('moves') + ' ' + g.moves, W / 2, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      const best = g.best[g.level];
      ctx.fillText(tk('best') + ' ' + (best == null ? '-' : best), W - 10, cy);
    }

    function drawOverlay(ctx, g) {
      const blink = (g.frame >> 4) % 2 === 0;
      ctx.fillStyle = 'rgba(6, 10, 20, 0.82)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const midY = HUD_H + (H - HUD_H) / 2;

      if (g.state === 'menu') {
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 26px "Courier New", monospace';
        ctx.fillText(tk('title'), W / 2, midY - 60);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '11px "Courier New", monospace';
        ctx.fillText(touchUIFlag ? tk('controlsTouch') : tk('controls'), W / 2, midY - 10);
        if (blink) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px "Courier New", monospace';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, midY + 50);
        }
      } else if (g.state === 'won') {
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 26px "Courier New", monospace';
        ctx.fillText(tk('youWin'), W / 2, midY - 70);
        ctx.font = '12px "Courier New", monospace';
        ctx.fillStyle = '#e8eefc';
        ctx.fillText(tk('level') + ' ' + g.level, W / 2, midY - 20);
        ctx.fillText(tk('moves') + ' ' + g.winMoves, W / 2, midY + 5);
        ctx.fillStyle = '#ffd23e';
        const best = g.best[g.level];
        ctx.fillText(tk('best') + ' ' + (best == null ? '-' : best), W / 2, midY + 30);
        if (blink) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px "Courier New", monospace';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, midY + 85);
        }
      } else if (g.state === 'done') {
        ctx.fillStyle = '#ffd23e';
        ctx.font = 'bold 20px "Courier New", monospace';
        ctx.fillText(tk('gameOver'), W / 2, midY - 30);
        if (blink) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px "Courier New", monospace';
          ctx.fillText(touchUIFlag ? tk('pressStartTouch') : tk('pressStart'), W / 2, midY + 40);
        }
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, W, H);
      drawBoard(ctx, g);
      for (let i = 0; i < g.blocks.length; i++) drawBlock(ctx, g, i);
      drawCursor(ctx, g);
      drawHud(ctx, g);
      if (g.state === 'menu' || g.state === 'won' || g.state === 'done') {
        drawOverlay(ctx, g);
      }
    }

    // ------------------------------------------------------------------
    // Sidebar icon (inline SVG, same pattern as the template)
    // ------------------------------------------------------------------

    function UnblockMeIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          width: props.width,
          height: props.height,
          style: props.style,
          className: props.className,
        },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(125, 150, 190, 0.4)', strokeWidth: 2 }),
        // 6x6 grid (8px cells inside the tile).
        h('g', { stroke: 'rgba(125, 150, 190, 0.18)', strokeWidth: 1 },
          h('line', { x1: 16, y1: 8, x2: 16, y2: 56 }),
          h('line', { x1: 24, y1: 8, x2: 24, y2: 56 }),
          h('line', { x1: 32, y1: 8, x2: 32, y2: 56 }),
          h('line', { x1: 40, y1: 8, x2: 40, y2: 56 }),
          h('line', { x1: 48, y1: 8, x2: 48, y2: 56 }),
          h('line', { x1: 8, y1: 16, x2: 56, y2: 16 }),
          h('line', { x1: 8, y1: 24, x2: 56, y2: 24 }),
          h('line', { x1: 8, y1: 32, x2: 56, y2: 32 }),
          h('line', { x1: 8, y1: 40, x2: 56, y2: 40 }),
          h('line', { x1: 8, y1: 48, x2: 56, y2: 48 })),
        // Red hero block, row 2, columns 0-1.
        h('rect', { x: 8, y: 24, width: 16, height: 8, rx: 2, fill: '#ef4444' }),
        // Vertical amber obstacles.
        h('rect', { x: 24, y: 8, width: 8, height: 16, rx: 2, fill: '#f59e0b' }),
        h('rect', { x: 32, y: 40, width: 8, height: 16, rx: 2, fill: '#f59e0b' }),
        // A red block escaping through the gap on the right edge.
        h('rect', { x: 40, y: 24, width: 20, height: 8, rx: 2, fill: '#ef4444' }),
        // Amber chevrons at the exit gap.
        h('path', { d: 'M55 25 L59 28.5 L55 32', fill: 'none', stroke: '#fbbf24', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component
    // ------------------------------------------------------------------

    const ARROWS = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
    };
    const HANDLED_KEYS = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'Enter',
      'KeyZ',
      'KeyR',
      'KeyN',
    ]);

    function UnblockMeGame() {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + tap-to-continue.
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const g = createGame();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        let scale = 1;
        let cssW = W;
        let cssH = H;

        const applySize = () => {
          const rect = wrap.getBoundingClientRect();
          let vw = rect.width;
          let vh = rect.height;
          if (vw === 0 || vh === 0) {
            vw = 640;
            vh = 700;
          }
          scale = Math.max(
            0.1,
            Math.min((vw - 16) / W, (vh - 16) / H),
          );
          cssW = Math.max(1, Math.round(W * scale));
          cssH = Math.max(1, Math.round(H * scale));
          canvas.style.width = cssW + 'px';
          canvas.style.height = cssH + 'px';
          canvas.width = Math.max(1, Math.round(cssW * dpr));
          canvas.height = Math.max(1, Math.round(cssH * dpr));
        };

        // Fixed 60Hz simulation; rendering happens once per frame.
        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const loop = (now) => {
          acc += Math.min(now - last, 100);
          last = now;
          let steps = 0;
          while (acc >= STEP_MS && steps < 5) {
            update(g);
            acc -= STEP_MS;
            steps++;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
          raf = requestAnimationFrame(loop);
        };

        const onKeyDown = (e) => {
          if (!HANDLED_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && !ARROWS[e.code]) return;

          if (g.state === 'menu') {
            if (e.code === 'Enter' || e.code === 'Space') loadLevel(g, g.level);
            return;
          }
          if (g.state === 'won') {
            if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyN') {
              progress(g);
            }
            return;
          }
          if (g.state === 'done') {
            if (e.code === 'Enter' || e.code === 'Space') {
              g.level = 1;
              loadLevel(g, 1);
            }
            return;
          }

          // Playing (the exiting state briefly ignores input).
          if (g.state !== 'playing') return;

          const dir = ARROWS[e.code];
          if (dir) {
            if (g.selected >= 0) {
              slideSelected(g, dir.x, dir.y);
            } else {
              g.cursor.x = clamp(g.cursor.x + dir.x, 0, COLS - 1);
              g.cursor.y = clamp(g.cursor.y + dir.y, 0, ROWS - 1);
            }
            return;
          }
          if (e.code === 'Space' || e.code === 'Enter') {
            if (g.selected >= 0) {
              g.selected = -1;
            } else {
              g.selected = blockAt(g, g.cursor.x, g.cursor.y);
            }
            return;
          }
          if (e.code === 'KeyZ') {
            undo(g);
          } else if (e.code === 'KeyR') {
            loadLevel(g, g.level);
          }
          // KeyN only advances a level on a win, handled above.
        };

        // Map a pointer event to logical canvas coordinates.
        const toLogical = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
            y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
          };
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          // Tap-to-start/continue on menu / won / done screens (all
          // pointer types — wave convention; previously keyboard-only).
          if (g.state === 'menu') {
            loadLevel(g, g.level);
            return;
          }
          if (g.state === 'won') {
            progress(g);
            return;
          }
          if (g.state === 'done') {
            g.level = 1;
            loadLevel(g, 1);
            return;
          }
          if (g.state !== 'playing') return;
          // One drag at a time: ignore extra fingers while a drag is
          // active (single-slot drag state — ownership gating).
          if (g.drag) return;
          const p = toLogical(e);
          const cx = Math.floor(p.x / CELL);
          const cy = Math.floor((p.y - HUD_H) / CELL);
          if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return;
          const i = blockAt(g, cx, cy);
          if (i < 0) return;
          const b = g.blocks[i];
          const axis = b.w > b.h ? 'x' : 'y';
          const neg =
            axis === 'x'
              ? freeSteps(g.blocks, i, -1, 0)
              : freeSteps(g.blocks, i, 0, -1);
          const pos =
            axis === 'x'
              ? freeSteps(g.blocks, i, 1, 0)
              : freeSteps(g.blocks, i, 0, 1);
          g.drag = {
            i,
            axis,
            start: axis === 'x' ? p.x : p.y,
            off: 0,
            neg,
            pos,
            pid: e.pointerId,
          };
          g.selected = i;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // Capture is best-effort; window-level fallbacks are not needed
            // because pointer events keep firing on the canvas.
          }
        };

        const onPointerMove = (e) => {
          e.preventDefault();
          if (!g.drag || e.pointerId !== g.drag.pid) return;
          const p = toLogical(e);
          const cur = g.drag.axis === 'x' ? p.x : p.y;
          const off = (cur - g.drag.start) / CELL;
          // The block follows the pointer, clamped to free cells.
          g.drag.off = clamp(off, -g.drag.neg, g.drag.pos);
        };

        const endDrag = (e) => {
          e.preventDefault();
          if (!g.drag || e.pointerId !== g.drag.pid) return;
          const snap = Math.round(g.drag.off);
          const i = g.drag.i;
          const axis = g.drag.axis;
          g.drag = null;
          // One drag-release counts as one move, regardless of distance.
          if (snap !== 0 && g.state === 'playing') {
            applyMove(g, i, axis === 'x' ? snap : 0, axis === 'y' ? snap : 0);
          }
        };

        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);
        raf = requestAnimationFrame(loop);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', endDrag);
          canvas.removeEventListener('pointercancel', endDrag);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            color: 'var(--dsw-alias-text-primary)',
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
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              flex: '0 0 auto',
            },
          },
          h('strong', { style: { fontSize: 15 } }, tk('panel.label')),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-label-secondary)',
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
            style: {
              display: 'block',
              touchAction: 'none',
              borderRadius: 4,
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
          'unblock-me: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 70,
              locale: NS,
              label: () => t('panel.label'),
            },
            UnblockMeIcon,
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
            UnblockMeGame,
          ),
        );
      },
    };
  },
});