/**
 * Minesweeper — a client panel plugin for DeepSeek Harness.
 *
 * The plugin is fully self-contained:
 *  - a `sidebar.panellist` entry (left-nav icon + label), order 28
 *  - a `main` slot panel page rendering a canvas Minesweeper board
 *
 * Classic rules: three difficulty tiers (beginner 9x10/10 mines,
 * intermediate 16x16/40, expert 16x30/99), first-click safety,
 * flood-fill cascades, right-click flagging, a mine counter, a timer,
 * chord-revealing on numbered cells, and win/lose detection.
 *
 * Pure game-rule functions live between the LOGIC markers below and
 * never touch the DOM, so a Node test can extract and exercise them.
 */
window.__ModuleLoader__.load({
  id: '@local/minesweeper',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'minesweeper.panel';
    const PANEL_ID = 'minesweeper';

    // ------------------------------------------------------------------
    // Locale dictionaries (same key set for every locale).
    // ------------------------------------------------------------------
    const DICTS = {
      en: {
        'panel.label': 'Minesweeper',
        title: 'Minesweeper',
        controls:
          'Left-click: reveal · Right-click: flag · Click a revealed number to chord · R: new game',
        controlsTouch: 'Tap: reveal · Hold: flag · Tap a revealed number to chord · Face: new game',
        playAgainTouch: 'Tap the face to play again',
        mines: 'MINES',
        time: 'TIME',
        won: 'YOU WIN!',
        lost: 'GAME OVER',
        playAgain: 'Press R or click the face to play again',
        newGame: 'New game',
        difficulty: 'Difficulty',
        beginner: 'Beginner',
        intermediate: 'Intermediate',
        expert: 'Expert',
      },
      zh: {
        'panel.label': '扫雷',
        title: '扫雷',
        controls:
          '左键：翻开 · 右键：插旗 · 点击已翻开的数字可快速翻开周围 · R：新游戏',
        controlsTouch: '点按：翻开 · 长按：插旗 · 点按已翻开的数字可快速翻开周围 · 笑脸：新游戏',
        playAgainTouch: '点击笑脸再来一局',
        mines: '地雷',
        time: '时间',
        won: '你赢了！',
        lost: '游戏结束',
        playAgain: '按 R 键或点击笑脸再来一局',
        newGame: '新游戏',
        difficulty: '难度',
        beginner: '初级',
        intermediate: '中级',
        expert: '高级',
      },
      ja: {
        'panel.label': 'マインスイーパー',
        title: 'マインスイーパー',
        controls:
          '左クリック：開ける ・ 右クリック：旗 ・ 開いた数字のクリックで周囲を一括開け ・ R：新しいゲーム',
        controlsTouch: 'タップ：開く · 長押し：旗 · 開いた数字をタップで周囲を開放 · 顔：新しいゲーム',
        playAgainTouch: '顔をタップしてもう一度プレイ',
        mines: '地雷',
        time: 'タイム',
        won: '勝利！',
        lost: 'ゲームオーバー',
        playAgain: 'Rキーまたは顔マークで再挑戦',
        newGame: '新しいゲーム',
        difficulty: '難易度',
        beginner: '初級',
        intermediate: '中級',
        expert: '上級',
      },
      es: {
        'panel.label': 'Buscaminas',
        title: 'Buscaminas',
        controls:
          'Clic izquierdo: revelar · Clic derecho: bandera · Clic en un número revelado: revelación rápida · R: nueva partida',
        controlsTouch: 'Toque: revelar · Mantén: bandera · Toca un número revelado para despejar · Cara: nueva partida',
        playAgainTouch: 'Toca la cara para volver a jugar',
        mines: 'MINAS',
        time: 'TIEMPO',
        won: '¡HAS GANADO!',
        lost: 'FIN DEL JUEGO',
        playAgain: 'Pulsa R o haz clic en la cara para jugar de nuevo',
        newGame: 'Nueva partida',
        difficulty: 'Dificultad',
        beginner: 'Principiante',
        intermediate: 'Intermedio',
        expert: 'Experto',
      },
      fr: {
        'panel.label': 'Démineur',
        title: 'Démineur',
        controls:
          'Clic gauche : révéler · Clic droit : drapeau · Clic sur un chiffre révélé : révélation rapide · R : nouvelle partie',
        controlsTouch: 'Appui : révéler · Appui long : drapeau · Appuyez sur un chiffre révélé pour despeiner · Visage : nouvelle partie',
        playAgainTouch: 'Appuyez sur le visage pour rejouer',
        mines: 'MINES',
        time: 'TEMPS',
        won: 'VOUS AVEZ GAGNÉ !',
        lost: 'PARTIE TERMINÉE',
        playAgain:
          'Appuyez sur R ou cliquez sur la face pour rejouer',
        newGame: 'Nouvelle partie',
        difficulty: 'Difficulté',
        beginner: 'Débutant',
        intermediate: 'Intermédiaire',
        expert: 'Expert',
      },
      de: {
        'panel.label': 'Minesweeper',
        title: 'Minesweeper',
        controls:
          'Linksklick: aufdecken · Rechtsklick: Flagge · Klick auf eine aufgedeckte Zahl: Schnellauflösung · R: neues Spiel',
        controlsTouch: 'Tippen: aufdecken · Halten: Flagge · Tippen auf eine aufgedeckte Zahl: Schnellauflösung · Gesicht: neues Spiel',
        playAgainTouch: 'Tippe auf das Gesicht für eine neue Runde',
        mines: 'MINEN',
        time: 'ZEIT',
        won: 'DU HAST GEWONNEN!',
        lost: 'SPIEL VORBEI',
        playAgain:
          'Drücke R oder klicke auf das Gesicht für eine neue Runde',
        newGame: 'Neues Spiel',
        difficulty: 'Schwierigkeit',
        beginner: 'Anfänger',
        intermediate: 'Fortgeschritten',
        expert: 'Experte',
      },
      ru: {
        'panel.label': 'Сапёр',
        title: 'Сапёр',
        controls:
          'ЛКМ: открыть · ПКМ: флаг · Клик по открытой цифре: быстрое открытие соседей · R: новая игра',
        controlsTouch: 'Касание: открыть · Удержание: флаг · Касание открытой цифры — быстрое открытие · Смайлик: новая игра',
        playAgainTouch: 'Коснитесь смайлика, чтобы сыграть снова',
        mines: 'МИНЫ',
        time: 'ВРЕМЯ',
        won: 'ПОБЕДА!',
        lost: 'ИГРА ОКОНЧЕНА',
        playAgain:
          'Нажмите R или кликните по смайлику, чтобы начать заново',
        newGame: 'Новая игра',
        difficulty: 'Сложность',
        beginner: 'Новичок',
        intermediate: 'Любитель',
        expert: 'Эксперт',
      },
      pt: {
        'panel.label': 'Campo Minado',
        title: 'Campo Minado',
        controls:
          'Clique esquerdo: revelar · Clique direito: bandeira · Clique num número revelado: revelação rápida · R: novo jogo',
        controlsTouch: 'Toque: revelar · Segure: bandeira · Toque em um número revelado para limpar · Cara: novo jogo',
        playAgainTouch: 'Toque na cara para jogar de novo',
        mines: 'MINAS',
        time: 'TEMPO',
        won: 'VOCÊ VENCEU!',
        lost: 'FIM DE JOGO',
        playAgain: 'Pressione R ou clique na cara para jogar de novo',
        newGame: 'Novo jogo',
        difficulty: 'Dificuldade',
        beginner: 'Iniciante',
        intermediate: 'Intermediário',
        expert: 'Especialista',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: auto-detect touch devices (phones / tablets). On
    // touch devices a tap reveals, a long-press flags (right-click has
    // no touch equivalent), and hints switch to tap/hold wording. The
    // face button, difficulty buttons and the R key keep working.
    // Re-checks on resize / orientation / pointer changes.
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

    // Filled in by apply() once the locale service is available.
    let T = (key) => DICTS.en[key] || key;
    const tk = (key) => T(key);
    // Set by the component render when touch UI is active; read by the
    // draw functions to pick tap/hold wording for hints. (Declared
    // outside the pure-rules logic block below.)
    let touchUIFlag = false;

    // == LOGIC START (pure game rules; no DOM access — the Node test
    // extracts this block) ==
    const DIFFICULTIES = {
      beginner: { rows: 9, cols: 10, mines: 10 },
      intermediate: { rows: 16, cols: 16, mines: 40 },
      expert: { rows: 16, cols: 30, mines: 99 },
    };
    const DEFAULT_LEVEL = 'beginner';

    function createState(level, rng) {
      const d = DIFFICULTIES[level] || DIFFICULTIES[DEFAULT_LEVEL];
      const cells = [];
      for (let r = 0; r < d.rows; r++) {
        for (let c = 0; c < d.cols; c++) {
          cells.push({
            r,
            c,
            mine: false,
            adj: 0,
            revealed: false,
            flagged: false,
            exploded: false,
          });
        }
      }
      return {
        level: DIFFICULTIES[level] ? level : DEFAULT_LEVEL,
        rows: d.rows,
        cols: d.cols,
        mines: d.mines,
        cells,
        phase: 'ready', // ready | playing | won | lost
        flags: 0,
        rng: rng || Math.random,
      };
    }

    function indexOf(state, r, c) {
      return r * state.cols + c;
    }

    function cellAt(state, r, c) {
      if (r < 0 || c < 0 || r >= state.rows || c >= state.cols) return null;
      return state.cells[indexOf(state, r, c)];
    }

    function neighborsOf(state, r, c) {
      const out = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const cell = cellAt(state, r + dr, c + dc);
          if (cell) out.push(cell);
        }
      }
      return out;
    }

    function computeAdjacency(state) {
      for (const cell of state.cells) {
        let n = 0;
        for (const nb of neighborsOf(state, cell.r, cell.c)) if (nb.mine) n++;
        cell.adj = n;
      }
    }

    function placeMines(state, safeR, safeC) {
      const total = state.rows * state.cols;
      // Classic first-click safety: the clicked cell is never a mine and,
      // while there is room, its neighbourhood stays mine-free too so the
      // opening click always cascades. Boards too dense for that only
      // protect the clicked cell itself.
      let forbidden = new Set([indexOf(state, safeR, safeC)]);
      for (const nb of neighborsOf(state, safeR, safeC)) {
        forbidden.add(indexOf(state, nb.r, nb.c));
      }
      if (state.mines > total - forbidden.size) {
        forbidden = new Set([indexOf(state, safeR, safeC)]);
      }
      const candidates = [];
      for (let i = 0; i < total; i++) if (!forbidden.has(i)) candidates.push(i);
      // Partial Fisher-Yates shuffle driven by the injected rng.
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(state.rng() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }
      for (let i = 0; i < state.mines && i < candidates.length; i++) {
        state.cells[candidates[i]].mine = true;
      }
      computeAdjacency(state);
    }

    function floodReveal(state, start) {
      const stack = [start];
      while (stack.length) {
        const cell = stack.pop();
        if (cell.revealed || cell.flagged || cell.mine) continue;
        cell.revealed = true;
        if (cell.adj === 0) {
          for (const nb of neighborsOf(state, cell.r, cell.c)) {
            if (!nb.revealed && !nb.flagged && !nb.mine) stack.push(nb);
          }
        }
      }
    }

    function hasWon(state) {
      for (const cell of state.cells) {
        if (!cell.mine && !cell.revealed) return false;
      }
      return true;
    }

    function finishIfWon(state) {
      if (state.phase !== 'playing') return;
      if (!hasWon(state)) return;
      state.phase = 'won';
      // Classic behaviour: auto-flag every remaining mine.
      for (const cell of state.cells) {
        if (cell.mine && !cell.flagged) {
          cell.flagged = true;
          state.flags++;
        }
      }
    }

    function revealAllMines(state) {
      for (const cell of state.cells) if (cell.mine) cell.revealed = true;
    }

    function reveal(state, r, c) {
      if (state.phase !== 'ready' && state.phase !== 'playing') return false;
      const cell = cellAt(state, r, c);
      if (!cell || cell.revealed || cell.flagged) return false;
      if (state.phase === 'ready') {
        placeMines(state, r, c);
        state.phase = 'playing';
      }
      if (cell.mine) {
        cell.exploded = true;
        cell.revealed = true;
        revealAllMines(state);
        state.phase = 'lost';
        return true;
      }
      floodReveal(state, cell);
      finishIfWon(state);
      return true;
    }

    function toggleFlag(state, r, c) {
      if (state.phase !== 'ready' && state.phase !== 'playing') return false;
      const cell = cellAt(state, r, c);
      if (!cell || cell.revealed) return false;
      cell.flagged = !cell.flagged;
      state.flags += cell.flagged ? 1 : -1;
      return true;
    }

    function chord(state, r, c) {
      if (state.phase !== 'playing') return false;
      const cell = cellAt(state, r, c);
      if (!cell || !cell.revealed || cell.adj === 0) return false;
      const nbs = neighborsOf(state, r, c);
      let flagCount = 0;
      for (const nb of nbs) if (nb.flagged) flagCount++;
      if (flagCount !== cell.adj) return false;
      // A wrong flag next to the number detonates a mine on chord.
      let boom = false;
      for (const nb of nbs) {
        if (nb.mine && !nb.flagged && !nb.revealed) {
          boom = true;
          nb.exploded = true;
        }
      }
      if (boom) {
        revealAllMines(state);
        state.phase = 'lost';
        return true;
      }
      for (const nb of nbs) {
        if (!nb.flagged && !nb.revealed && !nb.mine) floodReveal(state, nb);
      }
      finishIfWon(state);
      return true;
    }
    // == LOGIC END ==

    // ------------------------------------------------------------------
    // Canvas geometry & palette. Cell size is fixed; the canvas logical
    // size follows the board, and the view letterboxes it into the panel.
    // ------------------------------------------------------------------
    const CELL = 30;
    const PAD = 10;
    const TOP_H = 52; // header strip (mine counter / face / timer)
    const FACE = 36;

    const NUM_COLORS = {
      1: '#0000ff',
      2: '#008000',
      3: '#ff0000',
      4: '#000080',
      5: '#800000',
      6: '#008080',
      7: '#000000',
      8: '#808080',
    };

    const COL = {
      bg: '#0b1020',
      frame: '#3c4560',
      coverFace: '#c2c6cf',
      coverHover: '#d0d4dc',
      bevelLight: '#eef0f4',
      bevelDark: '#78808f',
      openFace: '#cdd1d9',
      grid: '#a6adbb',
      mine: '#16181d',
      flagRed: '#e04b4b',
      flagDark: '#2b2f38',
      boom: '#d24a4a',
      ledBg: '#0d0f14',
      ledEdge: '#2a2f3d',
      ledText: '#ff4d4d',
      label: '#78829a',
    };

    function geomOf(state) {
      return {
        w: PAD * 2 + state.cols * CELL,
        h: PAD * 2 + TOP_H + state.rows * CELL,
        boardX: PAD,
        boardY: PAD + TOP_H,
        boardW: state.cols * CELL,
        boardH: state.rows * CELL,
      };
    }

    function faceRect(g) {
      return { x: PAD + (g.boardW - FACE) / 2, y: PAD + 10, s: FACE };
    }

    function rr(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, hh, r);
      else ctx.rect(x, y, w, hh);
    }

    function padCounter(v) {
      if (v < 0) return '-' + String(Math.abs(v)).padStart(2, '0');
      return String(Math.min(999, v)).padStart(3, '0');
    }

    function elapsedOf(view, now) {
      const s = view.state;
      if (s.phase === 'ready' || !view.startAt) return 0;
      if (s.phase === 'playing') {
        return Math.min(999, Math.floor((now - view.startAt) / 1000));
      }
      return view.endElapsed;
    }

    // ------------------------------------------------------------------
    // Drawing.
    // ------------------------------------------------------------------
    function drawCoveredCell(ctx, x, y, hovered) {
      ctx.fillStyle = hovered ? COL.coverHover : COL.coverFace;
      ctx.fillRect(x, y, CELL, CELL);
      ctx.fillStyle = COL.bevelLight;
      ctx.fillRect(x, y, CELL, 2);
      ctx.fillRect(x, y, 2, CELL);
      ctx.fillStyle = COL.bevelDark;
      ctx.fillRect(x, y + CELL - 2, CELL, 2);
      ctx.fillRect(x + CELL - 2, y, 2, CELL);
    }

    function drawMine(ctx, cx, cy, R) {
      ctx.strokeStyle = COL.mine;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.moveTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8);
        ctx.lineTo(cx + Math.cos(a) * R * 1.5, cy + Math.sin(a) * R * 1.5);
      }
      ctx.stroke();
      ctx.fillStyle = COL.mine;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(cx - R * 0.35, cy - R * 0.35, R * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawFlag(ctx, x, y) {
      const cx = x + CELL / 2 + 2;
      ctx.strokeStyle = COL.flagDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, y + 4);
      ctx.lineTo(cx, y + CELL - 6);
      ctx.stroke();
      ctx.fillStyle = COL.flagRed;
      ctx.beginPath();
      ctx.moveTo(cx, y + 4);
      ctx.lineTo(cx, y + CELL * 0.52);
      ctx.lineTo(cx - CELL * 0.34, y + CELL * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COL.flagDark;
      ctx.fillRect(cx - CELL * 0.32, y + CELL - 8, CELL * 0.64, 4);
      ctx.fillRect(cx - 4, y + CELL - 12, 8, 4);
    }

    function drawCross(ctx, x, y) {
      ctx.strokeStyle = COL.boom;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 5);
      ctx.lineTo(x + CELL - 5, y + CELL - 5);
      ctx.moveTo(x + CELL - 5, y + 5);
      ctx.lineTo(x + 5, y + CELL - 5);
      ctx.stroke();
    }

    function drawLedBox(ctx, x, y, w, h, text) {
      ctx.fillStyle = COL.ledBg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = COL.ledEdge;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = COL.ledText;
      ctx.font = '700 16px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + w / 2, y + h / 2 + 1);
    }

    function drawFace(ctx, fr, phase) {
      ctx.fillStyle = COL.coverFace;
      ctx.fillRect(fr.x, fr.y, fr.s, fr.s);
      ctx.fillStyle = COL.bevelLight;
      ctx.fillRect(fr.x, fr.y, fr.s, 2);
      ctx.fillRect(fr.x, fr.y, 2, fr.s);
      ctx.fillStyle = COL.bevelDark;
      ctx.fillRect(fr.x, fr.y + fr.s - 2, fr.s, 2);
      ctx.fillRect(fr.x + fr.s - 2, fr.y, 2, fr.s);
      const face = phase === 'lost' ? '😵' : phase === 'won' ? '😎' : '🙂';
      ctx.font =
        '18px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      ctx.fillText(face, fr.x + fr.s / 2, fr.y + fr.s / 2 + 1);
    }

    function drawHeader(ctx, g, view, now) {
      const s = view.state;
      ctx.textBaseline = 'alphabetic';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = COL.label;
      const ledY = PAD + 22;
      const ledH = 22;
      const ledW = 88;
      ctx.textAlign = 'left';
      ctx.fillText(tk('mines'), g.boardX + 8, PAD + 16);
      ctx.textAlign = 'right';
      ctx.fillText(tk('time'), g.boardX + g.boardW - 8, PAD + 16);
      drawLedBox(
        ctx,
        g.boardX + 6,
        ledY,
        ledW,
        ledH,
        padCounter(s.mines - s.flags),
      );
      drawLedBox(
        ctx,
        g.boardX + g.boardW - 6 - ledW,
        ledY,
        ledW,
        ledH,
        padCounter(elapsedOf(view, now)),
      );
      drawFace(ctx, faceRect(g), s.phase);
    }

    function drawBanner(ctx, g, view) {
      const s = view.state;
      const won = s.phase === 'won';
      const main = won ? tk('won') : tk('lost');
      const sub = touchUIFlag ? tk('playAgainTouch') : tk('playAgain');
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      const wMain = ctx.measureText(main).width;
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      const wSub = ctx.measureText(sub).width;
      const bw = Math.min(g.boardW - 16, Math.max(wMain, wSub) + 40);
      const bh = 60;
      const bx = g.boardX + (g.boardW - bw) / 2;
      const by = g.boardY + (g.boardH - bh) / 2;
      rr(ctx, bx, by, bw, bh, 10);
      ctx.fillStyle = 'rgba(10, 13, 24, 0.9)';
      ctx.fill();
      ctx.strokeStyle = won ? 'rgba(76, 217, 100, 0.55)' : 'rgba(255, 91, 91, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = won ? '#4cd964' : '#ff5b5b';
      ctx.fillText(main, bx + bw / 2, by + 26);
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9aa3b8';
      ctx.fillText(sub, bx + bw / 2, by + 46);
    }

    function draw(ctx, g, view, now) {
      const s = view.state;
      ctx.fillStyle = COL.bg;
      ctx.fillRect(0, 0, g.w, g.h);
      drawHeader(ctx, g, view, now);

      // Board frame.
      ctx.strokeStyle = COL.frame;
      ctx.lineWidth = 2;
      ctx.strokeRect(g.boardX - 3, g.boardY - 3, g.boardW + 6, g.boardH + 6);

      const hover = view.hover;
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          const cell = s.cells[indexOf(s, r, c)];
          const x = g.boardX + c * CELL;
          const y = g.boardY + r * CELL;
          if (cell.revealed) {
            ctx.fillStyle = cell.exploded ? COL.boom : COL.openFace;
            ctx.fillRect(x, y, CELL, CELL);
            ctx.strokeStyle = COL.grid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + CELL - 0.5, y);
            ctx.lineTo(x + CELL - 0.5, y + CELL);
            ctx.moveTo(x, y + CELL - 0.5);
            ctx.lineTo(x + CELL, y + CELL - 0.5);
            ctx.stroke();
            if (cell.mine) {
              drawMine(ctx, x + CELL / 2, y + CELL / 2, CELL * 0.3);
            } else if (cell.adj > 0) {
              ctx.fillStyle = NUM_COLORS[cell.adj] || '#000';
              ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(cell.adj), x + CELL / 2, y + CELL / 2 + 1);
            }
          } else {
            const hovered =
              !!hover &&
              hover.r === r &&
              hover.c === c &&
              (s.phase === 'ready' || s.phase === 'playing');
            drawCoveredCell(ctx, x, y, hovered);
            if (cell.flagged) {
              drawFlag(ctx, x, y);
              if (s.phase === 'lost' && !cell.mine) drawCross(ctx, x, y);
            }
          }
        }
      }

      if (s.phase === 'won' || s.phase === 'lost') drawBanner(ctx, g, view);
    }

    // ------------------------------------------------------------------
    // Sidebar icon (inline SVG, original art).
    // ------------------------------------------------------------------
    function GameMinesweeperIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 64 64',
          width: 18,
          height: 18,
          'aria-hidden': 'true',
          ...props,
        },
        h('rect', {
          x: 2,
          y: 2,
          width: 60,
          height: 60,
          rx: 10,
          fill: '#0b1020',
          stroke: 'rgba(255, 91, 91, 0.45)',
          strokeWidth: 2,
        }),
        // Dark tiles.
        h('rect', { x: 12, y: 12, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 26, y: 12, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 40, y: 12, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 12, y: 26, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 40, y: 26, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 12, y: 40, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 26, y: 40, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        h('rect', { x: 40, y: 40, width: 12, height: 12, rx: 2, fill: '#232b40' }),
        // Revealed centre tile with a mine.
        h('rect', { x: 26, y: 26, width: 12, height: 12, rx: 2, fill: '#c2c6cf' }),
        h('circle', { cx: 32, cy: 32, r: 3.4, fill: '#16181d' }),
        h('line', { x1: 32, y1: 27.2, x2: 32, y2: 36.8, stroke: '#16181d', strokeWidth: 1.4 }),
        h('line', { x1: 27.2, y1: 32, x2: 36.8, y2: 32, stroke: '#16181d', strokeWidth: 1.4 }),
        h('line', { x1: 28.6, y1: 28.6, x2: 35.4, y2: 35.4, stroke: '#16181d', strokeWidth: 1.4 }),
        h('line', { x1: 35.4, y1: 28.6, x2: 28.6, y2: 35.4, stroke: '#16181d', strokeWidth: 1.4 }),
        h('circle', { cx: 30.8, cy: 30.8, r: 0.9, fill: '#ffffff' }),
        // Small flag on the top-right tile.
        h('line', { x1: 48, y1: 14, x2: 48, y2: 22, stroke: '#e04b4b', strokeWidth: 1.6 }),
        h('polygon', { points: '48,14 48,18 44.5,16', fill: '#e04b4b' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function Minesweeper(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      const apiRef = useRef(null);
      const [level, setLevel] = useState(DEFAULT_LEVEL);
      // Touch device auto-detection: switches hint wording and enables
      // the long-press-to-flag gesture inside the canvas effect.
      const dev = useDeviceInfo();
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const view = {
          state: createState(DEFAULT_LEVEL, Math.random),
          startAt: 0,
          endElapsed: 0,
          hover: null,
        };
        let geomNow = geomOf(view.state);

        let vw = 0;
        let vh = 0;
        let dpr = 1;
        let scale = 1;
        function applySize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          const aw = Math.max(10, vw - 16);
          const ah = Math.max(10, vh - 16);
          scale = Math.min(aw / geomNow.w, ah / geomNow.h);
          const cw = Math.max(1, Math.round(geomNow.w * scale));
          const ch = Math.max(1, Math.round(geomNow.h * scale));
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

        function newGame(lv) {
          view.state = createState(lv, Math.random);
          view.startAt = 0;
          view.endElapsed = 0;
          view.hover = null;
          geomNow = geomOf(view.state);
          applySize();
        }

        // Freeze the clock when the run ends.
        function syncClock() {
          const s = view.state;
          if (s.phase === 'playing') {
            if (!view.startAt) view.startAt = performance.now();
          } else if ((s.phase === 'won' || s.phase === 'lost') && view.startAt) {
            view.endElapsed = Math.min(
              999,
              Math.floor((performance.now() - view.startAt) / 1000),
            );
          }
        }

        function toLogical(e) {
          const rect = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - rect.left) / scale,
            y: (e.clientY - rect.top) / scale,
          };
        }

        function cellFromPoint(x, y) {
          const s = view.state;
          const c = Math.floor((x - geomNow.boardX) / CELL);
          const r = Math.floor((y - geomNow.boardY) / CELL);
          if (r < 0 || c < 0 || r >= s.rows || c >= s.cols) return null;
          return { r, c };
        }

        // Touch input: tap reveals (like left-click), hold flags (right
        // click has no touch equivalent). Each pointer gets its own
        // press entry so several fingers can hold different cells at
        // the same time; moving past MOVE_TOL cancels the press (drag =
        // hover only). Mouse input keeps its immediate pointerdown
        // behavior untouched.
        const HOLD_MS = 450;
        const MOVE_TOL = 12;
        const touchPresses = new Map();

        const doRevealOrChord = (s, pos) => {
          const cell = cellAt(s, pos.r, pos.c);
          if (cell && cell.revealed) chord(s, pos.r, pos.c);
          else reveal(s, pos.r, pos.c);
        };

        const clearTouchPress = (pointerId) => {
          const entry = touchPresses.get(pointerId);
          if (entry) {
            clearTimeout(entry.timer);
            touchPresses.delete(pointerId);
          }
        };

        const onPointerDown = (e) => {
          const { x, y } = toLogical(e);
          const fr = faceRect(geomNow);
          if (x >= fr.x && x <= fr.x + fr.s && y >= fr.y && y <= fr.y + fr.s) {
            newGame(view.state.level);
            return;
          }
          const pos = cellFromPoint(x, y);
          if (!pos) return;
          const s = view.state;
          if (e.button === 2) {
            toggleFlag(s, pos.r, pos.c);
            syncClock();
            return;
          }
          if (e.button !== 0) return;
          if (e.pointerType === 'touch') {
            // Deferred tap: a quick release reveals, a hold flags.
            const entry = { r: pos.r, c: pos.c, x, y, timer: 0 };
            entry.timer = setTimeout(() => {
              touchPresses.delete(e.pointerId);
              // Read state fresh: newGame (face / R) may have replaced it.
              const cur = view.state;
              const cell = cellAt(cur, entry.r, entry.c);
              if (cell && !cell.revealed) {
                toggleFlag(cur, entry.r, entry.c);
                syncClock();
              }
            }, HOLD_MS);
            touchPresses.set(e.pointerId, entry);
            return;
          }
          doRevealOrChord(s, pos);
          syncClock();
        };

        const onContextMenu = (e) => e.preventDefault();

        const onPointerUpTouch = (e) => {
          const entry = touchPresses.get(e.pointerId);
          if (!entry) return;
          clearTimeout(entry.timer);
          touchPresses.delete(e.pointerId);
          const { x, y } = toLogical(e);
          if (
            Math.abs(x - entry.x) > MOVE_TOL ||
            Math.abs(y - entry.y) > MOVE_TOL
          ) {
            return; // dragged away; hover only, no cell action
          }
          const s = view.state;
          doRevealOrChord(s, { r: entry.r, c: entry.c });
          syncClock();
        };

        const onPointerCancelTouch = (e) => {
          clearTouchPress(e.pointerId);
        };

        const onPointerMove = (e) => {
          const { x, y } = toLogical(e);
          view.hover = cellFromPoint(x, y);
          const entry = touchPresses.get(e.pointerId);
          if (
            entry &&
            (Math.abs(x - entry.x) > MOVE_TOL ||
              Math.abs(y - entry.y) > MOVE_TOL)
          ) {
            clearTimeout(entry.timer);
            touchPresses.delete(e.pointerId);
          }
        };
        const onPointerLeave = (e) => {
          view.hover = null;
          clearTouchPress(e.pointerId);
        };

        // Keyboard: R starts a fresh game at the current difficulty.
        const GAME_KEYS = new Set(['KeyR']);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          newGame(view.state.level);
        };

        let raf = 0;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, geomNow, view, now);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 520;
          vh = 560;
          applySize();
        }
        raf = requestAnimationFrame(loop);

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerup', onPointerUpTouch);
        canvas.addEventListener('pointercancel', onPointerCancelTouch);
        canvas.addEventListener('contextmenu', onContextMenu);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('keydown', onKeyDown);

        apiRef.current = { newGame };

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerup', onPointerUpTouch);
          canvas.removeEventListener('pointercancel', onPointerCancelTouch);
          canvas.removeEventListener('contextmenu', onContextMenu);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('keydown', onKeyDown);
          for (const entry of touchPresses.values()) {
            clearTimeout(entry.timer);
          }
          touchPresses.clear();
          apiRef.current = null;
        };
      }, []);

      const chooseLevel = (lv) => {
        setLevel(lv);
        if (apiRef.current) apiRef.current.newGame(lv);
      };

      const btnStyle = (active) => ({
        padding: '3px 10px',
        borderRadius: 6,
        border: '1px solid ' +
          (active
            ? 'var(--dsw-alias-accent, #4f7cff)'
            : 'var(--dsw-alias-border-l1)'),
        background: active
          ? 'var(--dsw-alias-bg-layer-2)'
          : 'transparent',
        color: active
          ? 'var(--dsw-alias-text-l1)'
          : 'var(--dsw-alias-text-l2)',
        fontSize: 12,
        lineHeight: '16px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      });

      return h(
        'div',
        {
          ref: dev.rootRef,
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minWidth: 0,
            minHeight: 0,
          },
        },
        // Header bar.
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              padding: '10px 12px',
              borderBottom: '1px solid var(--dsw-alias-border-l1)',
            },
          },
          h(
            'span',
            {
              style: {
                fontWeight: 700,
                fontSize: 14,
                letterSpacing: '0.04em',
                color: 'var(--dsw-alias-text-l1)',
              },
            },
            t('title'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 11,
                color: 'var(--dsw-alias-text-l3)',
                marginLeft: 6,
              },
            },
            t('difficulty'),
          ),
          ...['beginner', 'intermediate', 'expert'].map((lv) =>
            h(
              'button',
              {
                key: lv,
                type: 'button',
                style: btnStyle(level === lv),
                onClick: () => chooseLevel(lv),
              },
              t(lv),
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              style: btnStyle(false),
              onClick: () => {
                if (apiRef.current) apiRef.current.newGame(level);
              },
            },
            t('newGame'),
          ),
          h(
            'span',
            {
              style: {
                marginLeft: 'auto',
                fontSize: 11,
                color: 'var(--dsw-alias-text-l3)',
              },
            },
            t(dev.touchUI ? 'controlsTouch' : 'controls'),
          ),
        ),
        // Canvas area.
        h(
          'div',
          {
            ref: wrapRef,
            style: {
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 8,
              background: 'var(--dsw-alias-bg-l0)',
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: { touchAction: 'none' },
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
          'minesweeper: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 28,
              locale: NS,
              label: () => t('panel.label'),
            },
            GameMinesweeperIcon,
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
            Minesweeper,
          ),
        );
      },
    };
  },
});