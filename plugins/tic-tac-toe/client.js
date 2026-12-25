// Tic-Tac-Toe — a client panel plugin: the classic 3x3 mark game as a
// native Harness Web UI panel. Everything (game logic, canvas rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 30) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/tic-tac-toe',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef } = React;

    const NS = 'tic-tac-toe.panel';
    const PANEL_ID = 'tic-tac-toe';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Tic-Tac-Toe',
        title: 'Tic-Tac-Toe',
        controls:
          'Tap an empty cell to place your mark · X always moves first',
        vsComputer: 'vs Computer',
        vsHuman: 'vs Human',
        turnX: 'X to play',
        turnO: 'O to play',
        xWins: 'X wins!',
        oWins: 'O wins!',
        draw: 'Draw!',
        scoreX: 'X WINS',
        scoreO: 'O WINS',
        draws: 'DRAWS',
        newRound: 'New round',
        resetScore: 'Reset score',
      },
      zh: {
        'panel.label': '井字棋',
        title: '井字棋',
        controls: '点击空格落子 · X 总是先手',
        vsComputer: '人机对战',
        vsHuman: '双人对战',
        turnX: '轮到 X',
        turnO: '轮到 O',
        xWins: 'X 获胜！',
        oWins: 'O 获胜！',
        draw: '平局！',
        scoreX: 'X 胜',
        scoreO: 'O 胜',
        draws: '平局',
        newRound: '下一局',
        resetScore: '重置比分',
      },
      ja: {
        'panel.label': '〇×ゲーム',
        title: '〇×ゲーム',
        controls: '空マスをタップしてマークを置く ・ X が先手',
        vsComputer: 'コンピュータ戦',
        vsHuman: '二人対戦',
        turnX: 'X の番',
        turnO: 'O の番',
        xWins: 'X の勝ち！',
        oWins: 'O の勝ち！',
        draw: '引き分け！',
        scoreX: 'X 勝ち',
        scoreO: 'O 勝ち',
        draws: '引き分け',
        newRound: '次のラウンド',
        resetScore: 'スコアをリセット',
      },
      es: {
        'panel.label': 'Tres en raya',
        title: 'Tres en raya',
        controls:
          'Toca una casilla vacía para colocar tu marca · X siempre empieza',
        vsComputer: 'vs Computadora',
        vsHuman: 'vs Humano',
        turnX: 'Turno de X',
        turnO: 'Turno de O',
        xWins: '¡Gana X!',
        oWins: '¡Gana O!',
        draw: '¡Empate!',
        scoreX: 'X GANA',
        scoreO: 'O GANA',
        draws: 'EMPATES',
        newRound: 'Nueva ronda',
        resetScore: 'Reiniciar marcador',
      },
      fr: {
        'panel.label': 'Morpion',
        title: 'Morpion',
        controls:
          "Touchez une case vide pour poser votre marque · X commence toujours",
        vsComputer: 'vs Ordinateur',
        vsHuman: 'vs Humain',
        turnX: 'Trait à X',
        turnO: 'Trait à O',
        xWins: 'X gagne !',
        oWins: 'O gagne !',
        draw: 'Égalité !',
        scoreX: 'X GAGNE',
        scoreO: 'O GAGNE',
        draws: 'ÉGALITÉS',
        newRound: 'Nouvelle manche',
        resetScore: 'Réinitialiser le score',
      },
      de: {
        'panel.label': 'Tic-Tac-Toe',
        title: 'Tic-Tac-Toe',
        controls:
          'Leeres Feld antippen, um dein Zeichen zu setzen · X beginnt immer',
        vsComputer: 'gegen Computer',
        vsHuman: 'gegen Mensch',
        turnX: 'X ist am Zug',
        turnO: 'O ist am Zug',
        xWins: 'X gewinnt!',
        oWins: 'O gewinnt!',
        draw: 'Unentschieden!',
        scoreX: 'X SIEGE',
        scoreO: 'O SIEGE',
        draws: 'REMIS',
        newRound: 'Neue Runde',
        resetScore: 'Punkte zurücksetzen',
      },
      ru: {
        'panel.label': 'Крестики-нолики',
        title: 'Крестики-нолики',
        controls:
          'Коснитесь пустой клетки, чтобы поставить знак · X всегда ходит первым',
        vsComputer: 'против компьютера',
        vsHuman: 'против человека',
        turnX: 'Ход X',
        turnO: 'Ход O',
        xWins: 'X победил!',
        oWins: 'O победил!',
        draw: 'Ничья!',
        scoreX: 'ПОБЕДЫ X',
        scoreO: 'ПОБЕДЫ O',
        draws: 'НИЧЬИ',
        newRound: 'Новая партия',
        resetScore: 'Сбросить счёт',
      },
      pt: {
        'panel.label': 'Jogo da velha',
        title: 'Jogo da velha',
        controls:
          'Toque em uma célula vazia para colocar sua marca · X sempre começa',
        vsComputer: 'vs Computador',
        vsHuman: 'vs Humano',
        turnX: 'Vez de X',
        turnO: 'Vez de O',
        xWins: 'X venceu!',
        oWins: 'O venceu!',
        draw: 'Empate!',
        scoreX: 'VITÓRIAS X',
        scoreO: 'VITÓRIAS O',
        draws: 'EMPATES',
        newRound: 'Nova rodada',
        resetScore: 'Zerar placar',
      },
    };

    // Locale translation helper, bound at plugin registration time below.
    let T = DICTS.en;
    const tk = (key) => (typeof T === 'function' ? T(key) : T[key] || key);

    // =====================================================================
    // Pure game logic (no rendering, no DOM — testable in isolation).
    // =====================================================================

    // Every winning triple: rows, columns, diagonals.
    const LINES = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];

    /** Returns {player:'X'|'O', line:[a,b,c]} or null if no winner. */
    function winnerOf(board) {
      for (const line of LINES) {
        const [a, b, c] = line;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
          return { player: board[a], line };
        }
      }
      return null;
    }

    /** True when every cell is filled. */
    function isFull(board) {
      return board.every((cell) => cell !== null);
    }

    /** Indices of empty cells. */
    function emptyCells(board) {
      const out = [];
      for (let i = 0; i < 9; i += 1) if (board[i] === null) out.push(i);
      return out;
    }

    // Minimax for the computer opponent (plays O). With the standard
    // depth-adjusted scoring below this is exact for 3x3; among equally
    // good moves one is chosen at random so games do not feel robotic
    // while the computer still never loses and punishes every mistake.
    function minimax(board, turn, depth) {
      const win = winnerOf(board);
      if (win) return win.player === 'O' ? 10 - depth : depth - 10;
      if (isFull(board)) return 0;

      const moves = emptyCells(board);
      if (turn === 'O') {
        let best = -Infinity;
        for (const i of moves) {
          board[i] = 'O';
          const score = minimax(board, 'X', depth + 1);
          board[i] = null;
          if (score > best) best = score;
        }
        return best;
      }
      let best = Infinity;
      for (const i of moves) {
        board[i] = 'X';
        const score = minimax(board, 'O', depth + 1);
        board[i] = null;
        if (score < best) best = score;
      }
      return best;
    }

    /**
     * Best move for `player` ('O' or 'X'). Returns an index.
     * Minimax is exact for 3x3 with depth-adjusted scores, so immediate
     * wins and blocks are always taken; a random tie-break among
     * equal-scoring moves adds variety without weakening play.
     */
    function computerMove(board, player) {
      const moves = emptyCells(board);
      if (moves.length === 0) return -1;
      // Scores are always from O's perspective, so O maximizes and X
      // minimizes.
      const maximizing = player === 'O';
      let bestScore = maximizing ? -Infinity : Infinity;
      let candidates = [];
      for (const i of moves) {
        board[i] = player;
        const score = minimax(board, player === 'O' ? 'X' : 'O', 1);
        board[i] = null;
        if (maximizing ? score > bestScore : score < bestScore) {
          bestScore = score;
          candidates = [i];
        } else if (score === bestScore) {
          candidates.push(i);
        }
      }
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    /** Fresh board state (score kept separately). */
    function newBoard() {
      return Array(9).fill(null);
    }

    // =====================================================================
    // Scoreboard persistence (localStorage, same pattern as other games).
    // =====================================================================
    const SCORE_KEY = 'dsh.gameTictactoe.score';

    function loadScore() {
      try {
        const raw = localStorage.getItem(SCORE_KEY);
        if (!raw) return { x: 0, o: 0, draws: 0 };
        const parsed = JSON.parse(raw);
        return {
          x: Number(parsed.x) || 0,
          o: Number(parsed.o) || 0,
          draws: Number(parsed.draws) || 0,
        };
      } catch {
        return { x: 0, o: 0, draws: 0 };
      }
    }

    function saveScore(score) {
      try {
        localStorage.setItem(SCORE_KEY, JSON.stringify(score));
      } catch {
        // storage unavailable (private mode etc.) — scores just won't persist
      }
    }

    // =====================================================================
    // Canvas layout (logical coordinates; letterbox-scaled to fit).
    // =====================================================================
    const PAD = 12;
    const GAP = 12;
    const TOP_H = 48; // title row + mode buttons
    const SCORE_H = 56; // scoreboard boxes row
    const STATUS_H = 28; // turn / result text row
    const BTN_H = 36; // bottom action buttons
    const CELL = 120;
    const BOARD = 3 * CELL + 4 * GAP; // 408
    const VIEW_W = BOARD + 2 * PAD; // 432
    const BOARD_Y = PAD + TOP_H + GAP + SCORE_H + GAP + STATUS_H + GAP; // 180
    const BUTTONS_Y = BOARD_Y + BOARD + GAP; // 600
    const VIEW_H = BUTTONS_Y + BTN_H + PAD; // 648

    const cellX = (c) => PAD + GAP + c * (CELL + GAP);
    const cellY = (r) => BOARD_Y + GAP + r * (CELL + GAP);
    const cellCenter = (i) => ({
      x: cellX(i % 3) + CELL / 2,
      y: cellY(Math.floor(i / 3)) + CELL / 2,
    });

    // Interactive rectangles (mode toggle + action buttons).
    const MODE_BTN_W = 130;
    const MODE_BTN_H = 32;
    const MODE_BTN_Y = PAD + (TOP_H - MODE_BTN_H) / 2; // 20
    const MODE_COMPUTER_X = VIEW_W - PAD - MODE_BTN_W; // 290
    const MODE_HUMAN_X = MODE_COMPUTER_X - GAP - MODE_BTN_W; // 148
    const ACT_BTN_W = 150;
    const ACT_START_X = (VIEW_W - (2 * ACT_BTN_W + GAP)) / 2; // 60
    const ACT_NEW_X = ACT_START_X; // 60
    const ACT_RESET_X = ACT_START_X + ACT_BTN_W + GAP; // 222

    const SCORE_BOX_W = (VIEW_W - 2 * PAD - 2 * GAP) / 3; // 128
    const SCORE_BOX_Y = PAD + TOP_H + GAP; // 72
    const SCORE_STATUS_Y = SCORE_BOX_Y + SCORE_H + GAP + STATUS_H / 2; // 154

    const inRect = (px, py, x, y, w, hh) =>
      px >= x && px <= x + w && py >= y && py <= y + hh;

    // =====================================================================
    // Canvas colors (the canvas artwork has its own palette; only the
    // surrounding panel chrome uses host theme variables).
    // =====================================================================
    const COLORS = {
      page: '#f6f7fb',
      board: '#e3e8f2',
      gridLine: '#c7cede',
      hover: 'rgba(59, 130, 246, 0.12)',
      winCell: 'rgba(34, 197, 94, 0.18)',
      winLine: '#16a34a',
      xMark: '#e5484d',
      oMark: '#3b82f6',
      text: '#1f2937',
      textDim: '#5b6472',
      box: '#ffffff',
      boxBorder: '#d4dae6',
      button: '#ffffff',
      buttonBorder: '#c3cad8',
      buttonActive: '#3b82f6',
      buttonTextActive: '#ffffff',
    };

    function roundRect(ctx, x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // =====================================================================
    // Game component — React shell + requestAnimationFrame canvas loop.
    // =====================================================================
    function GameTicTacToeIcon(props) {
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
          fill: '#101828',
          stroke: 'rgba(96, 165, 250, 0.45)',
          strokeWidth: 2,
        }),
        h('path', {
          d: 'M24 10 V54 M40 10 V54 M10 24 H54 M10 40 H54',
          stroke: '#8ea0b8',
          strokeWidth: 3,
          strokeLinecap: 'round',
          fill: 'none',
        }),
        h('path', {
          d: 'M13 13 L21 21 M21 13 L13 21',
          stroke: '#f87171',
          strokeWidth: 3.5,
          strokeLinecap: 'round',
          fill: 'none',
        }),
        h('circle', {
          cx: 32,
          cy: 32,
          r: 6.5,
          fill: 'none',
          stroke: '#60a5fa',
          strokeWidth: 3.5,
        }),
        h('path', {
          d: 'M43 43 L51 51 M51 43 L43 51',
          stroke: '#f87171',
          strokeWidth: 3.5,
          strokeLinecap: 'round',
          fill: 'none',
        }),
      );
    }

    function GameTicTacToe() {
      const canvasRef = useRef(null);
      const wrapRef = useRef(null);
      const gameRef = useRef(null);

      if (gameRef.current === null) {
        gameRef.current = {
          board: newBoard(),
          turn: 'X',
          mode: 'computer', // 'computer' | 'human'
          phase: 'playing', // 'playing' | 'won' | 'draw'
          winner: null,
          winLine: null,
          score: loadScore(),
          hoverIdx: -1,
          aiTimer: 0,
        };
      }

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const ctx = canvas.getContext('2d');
        const game = gameRef.current;
        let raf = 0;
        let disposed = false;
        let scale = 1;
        let ox = 0;
        let oy = 0;

        const applySize = () => {
          const cw = wrap.clientWidth || VIEW_W;
          const ch = wrap.clientHeight || VIEW_H;
          scale = Math.min(cw / VIEW_W, ch / VIEW_H);
          if (!Number.isFinite(scale) || scale <= 0) scale = 1;
          ox = (cw - VIEW_W * scale) / 2;
          oy = (ch - VIEW_H * scale) / 2;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(cw * dpr));
          canvas.height = Math.max(1, Math.round(ch * dpr));
          canvas.style.width = `${cw}px`;
          canvas.style.height = `${ch}px`;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        applySize();
        const ro = new ResizeObserver(applySize);
        ro.observe(wrap);

        const cancelAi = () => {
          if (game.aiTimer) {
            clearTimeout(game.aiTimer);
            game.aiTimer = 0;
          }
        };

        const endRoundIfNeeded = () => {
          const win = winnerOf(game.board);
          if (win) {
            game.phase = 'won';
            game.winner = win.player;
            game.winLine = win.line;
            if (win.player === 'X') game.score.x += 1;
            else game.score.o += 1;
            saveScore(game.score);
            return true;
          }
          if (isFull(game.board)) {
            game.phase = 'draw';
            game.score.draws += 1;
            saveScore(game.score);
            return true;
          }
          return false;
        };

        const maybeComputerMove = () => {
          if (game.mode !== 'computer' || game.phase !== 'playing') return;
          if (game.turn !== 'O') return;
          cancelAi();
          game.aiTimer = setTimeout(() => {
            game.aiTimer = 0;
            if (disposed) return;
            if (game.mode !== 'computer' || game.phase !== 'playing') return;
            if (game.turn !== 'O') return;
            const idx = computerMove(game.board.slice(), 'O');
            if (idx >= 0) {
              game.board[idx] = 'O';
              if (!endRoundIfNeeded()) game.turn = 'X';
            }
          }, 420);
        };

        const placeMark = (idx) => {
          if (game.phase !== 'playing') return;
          if (idx < 0 || idx > 8 || game.board[idx] !== null) return;
          if (game.mode === 'computer' && game.turn === 'O') return;
          game.board[idx] = game.turn;
          if (!endRoundIfNeeded()) {
            game.turn = game.turn === 'X' ? 'O' : 'X';
            maybeComputerMove();
          }
        };

        const startNewRound = () => {
          cancelAi();
          game.board = newBoard();
          game.turn = 'X';
          game.phase = 'playing';
          game.winner = null;
          game.winLine = null;
          game.hoverIdx = -1;
          maybeComputerMove();
        };

        const resetScore = () => {
          game.score = { x: 0, o: 0, draws: 0 };
          saveScore(game.score);
          startNewRound();
        };

        const setMode = (mode) => {
          if (game.mode === mode) return;
          game.mode = mode;
          startNewRound();
        };

        // Map a pointer event to logical canvas coordinates.
        const eventPoint = (e) => {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left - ox) / scale,
            y: (e.clientY - r.top - oy) / scale,
          };
        };

        const cellAtPoint = (px, py) => {
          for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 3; c += 1) {
              const x = cellX(c);
              const y = cellY(r);
              if (px >= x && px <= x + CELL && py >= y && py <= y + CELL) {
                return r * 3 + c;
              }
            }
          }
          return -1;
        };

        const handlePointerDown = (e) => {
          const { x, y } = eventPoint(e);
          // Mode toggle buttons.
          if (inRect(x, y, MODE_HUMAN_X, MODE_BTN_Y, MODE_BTN_W, MODE_BTN_H)) {
            setMode('human');
            return;
          }
          if (
            inRect(x, y, MODE_COMPUTER_X, MODE_BTN_Y, MODE_BTN_W, MODE_BTN_H)
          ) {
            setMode('computer');
            return;
          }
          // Bottom action buttons.
          if (
            inRect(x, y, ACT_NEW_X, BUTTONS_Y, ACT_BTN_W, BTN_H)
          ) {
            startNewRound();
            return;
          }
          if (
            inRect(x, y, ACT_RESET_X, BUTTONS_Y, ACT_BTN_W, BTN_H)
          ) {
            resetScore();
            return;
          }
          // Board cell.
          const idx = cellAtPoint(x, y);
          if (idx >= 0) placeMark(idx);
        };

        const handlePointerMove = (e) => {
          const { x, y } = eventPoint(e);
          const idx = cellAtPoint(x, y);
          const playable =
            idx >= 0 &&
            game.phase === 'playing' &&
            game.board[idx] === null &&
            !(game.mode === 'computer' && game.turn === 'O');
          game.hoverIdx = playable ? idx : -1;
          let cursor = 'default';
          if (playable) cursor = 'pointer';
          else if (
            inRect(x, y, MODE_HUMAN_X, MODE_BTN_Y, MODE_BTN_W, MODE_BTN_H) ||
            inRect(
              x,
              y,
              MODE_COMPUTER_X,
              MODE_BTN_Y,
              MODE_BTN_W,
              MODE_BTN_H,
            ) ||
            inRect(x, y, ACT_NEW_X, BUTTONS_Y, ACT_BTN_W, BTN_H) ||
            inRect(x, y, ACT_RESET_X, BUTTONS_Y, ACT_BTN_W, BTN_H)
          ) {
            cursor = 'pointer';
          }
          canvas.style.cursor = cursor;
        };

        const handlePointerLeave = () => {
          game.hoverIdx = -1;
        };

        canvas.addEventListener('pointerdown', handlePointerDown);
        canvas.addEventListener('pointermove', handlePointerMove);
        canvas.addEventListener('pointerleave', handlePointerLeave);

        // -----------------------------------------------------------------
        // Drawing
        // -----------------------------------------------------------------
        const drawX = (cx, cy, size, color, width) => {
          const half = size / 2;
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - half, cy - half);
          ctx.lineTo(cx + half, cy + half);
          ctx.moveTo(cx + half, cy - half);
          ctx.lineTo(cx - half, cy + half);
          ctx.stroke();
        };

        const drawO = (cx, cy, radius, color, width) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();
        };

        const drawButton = (x, y, w, hh, label, active) => {
          roundRect(ctx, x, y, w, hh, 8);
          ctx.fillStyle = active
            ? COLORS.buttonActive
            : COLORS.button;
          ctx.fill();
          ctx.strokeStyle = active
            ? COLORS.buttonActive
            : COLORS.buttonBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = active
            ? COLORS.buttonTextActive
            : COLORS.text;
          ctx.font = '600 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, x + w / 2, y + hh / 2 + 0.5);
        };

        const draw = () => {
          // Clear the full backing surface (includes the letterbox bars).
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.restore();

          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(scale, scale);

          // Page background.
          ctx.fillStyle = COLORS.page;
          ctx.fillRect(0, 0, VIEW_W, VIEW_H);

          // Title.
          ctx.fillStyle = COLORS.text;
          ctx.font = '700 20px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(tk('title'), PAD + 2, PAD + TOP_H / 2);

          // Mode toggle buttons (top right).
          drawButton(
            MODE_HUMAN_X,
            MODE_BTN_Y,
            MODE_BTN_W,
            MODE_BTN_H,
            tk('vsHuman'),
            game.mode === 'human',
          );
          drawButton(
            MODE_COMPUTER_X,
            MODE_BTN_Y,
            MODE_BTN_W,
            MODE_BTN_H,
            tk('vsComputer'),
            game.mode === 'computer',
          );

          // Scoreboard boxes.
          const boxes = [
            { label: tk('scoreX'), value: game.score.x, color: COLORS.xMark },
            { label: tk('scoreO'), value: game.score.o, color: COLORS.oMark },
            {
              label: tk('draws'),
              value: game.score.draws,
              color: COLORS.textDim,
            },
          ];
          boxes.forEach((box, i) => {
            const x = PAD + i * (SCORE_BOX_W + GAP);
            roundRect(ctx, x, SCORE_BOX_Y, SCORE_BOX_W, SCORE_H, 8);
            ctx.fillStyle = COLORS.box;
            ctx.fill();
            ctx.strokeStyle = COLORS.boxBorder;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.textAlign = 'center';
            ctx.fillStyle = box.color;
            ctx.font = '700 18px system-ui, sans-serif';
            ctx.fillText(String(box.value), x + SCORE_BOX_W / 2, SCORE_BOX_Y + 22);
            ctx.fillStyle = COLORS.textDim;
            ctx.font = '600 10px system-ui, sans-serif';
            ctx.fillText(box.label, x + SCORE_BOX_W / 2, SCORE_BOX_Y + 42);
          });

          // Status line (whose turn / result).
          let status;
          if (game.phase === 'won') {
            status = game.winner === 'X' ? tk('xWins') : tk('oWins');
          } else if (game.phase === 'draw') {
            status = tk('draw');
          } else {
            status = game.turn === 'X' ? tk('turnX') : tk('turnO');
          }
          ctx.fillStyle =
            game.phase === 'playing' ? COLORS.text : COLORS.winLine;
          if (game.phase === 'won' && game.winner === 'O') {
            ctx.fillStyle = COLORS.oMark;
          }
          if (game.phase === 'draw') ctx.fillStyle = COLORS.textDim;
          ctx.font = '600 15px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(status, VIEW_W / 2, SCORE_STATUS_Y);

          // Board backdrop.
          roundRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 10);
          ctx.fillStyle = COLORS.board;
          ctx.fill();

          // Winning-line cell highlights.
          if (game.winLine) {
            for (const idx of game.winLine) {
              const c = idx % 3;
              const r = Math.floor(idx / 3);
              roundRect(
                ctx,
                cellX(c) + 2,
                cellY(r) + 2,
                CELL - 4,
                CELL - 4,
                8,
              );
              ctx.fillStyle = COLORS.winCell;
              ctx.fill();
            }
          }

          // Hover highlight.
          if (game.hoverIdx >= 0 && game.phase === 'playing') {
            const c = game.hoverIdx % 3;
            const r = Math.floor(game.hoverIdx / 3);
            roundRect(
              ctx,
              cellX(c) + 2,
              cellY(r) + 2,
              CELL - 4,
              CELL - 4,
              8,
            );
            ctx.fillStyle = COLORS.hover;
            ctx.fill();
          }

          // Grid lines.
          ctx.strokeStyle = COLORS.gridLine;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          for (let i = 1; i <= 2; i += 1) {
            const gx = PAD + GAP + i * CELL + (i - 1) * GAP + GAP / 2;
            ctx.beginPath();
            ctx.moveTo(gx, BOARD_Y + GAP);
            ctx.lineTo(gx, BOARD_Y + BOARD - GAP);
            ctx.stroke();
            const gy = BOARD_Y + GAP + i * CELL + (i - 1) * GAP + GAP / 2;
            ctx.beginPath();
            ctx.moveTo(PAD + GAP, gy);
            ctx.lineTo(PAD + BOARD - GAP, gy);
            ctx.stroke();
          }

          // Marks.
          for (let i = 0; i < 9; i += 1) {
            const mark = game.board[i];
            if (!mark) continue;
            const { x, y } = cellCenter(i);
            if (mark === 'X') {
              drawX(x, y, CELL * 0.42, COLORS.xMark, 9);
            } else {
              drawO(x, y, CELL * 0.3, COLORS.oMark, 9);
            }
          }

          // Winning line overlay.
          if (game.winLine) {
            const a = cellCenter(game.winLine[0]);
            const c = cellCenter(game.winLine[2]);
            const dx = c.x - a.x;
            const dy = c.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const ext = CELL * 0.36;
            ctx.strokeStyle = COLORS.winLine;
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(a.x - (dx / len) * ext, a.y - (dy / len) * ext);
            ctx.lineTo(c.x + (dx / len) * ext, c.y + (dy / len) * ext);
            ctx.stroke();
          }

          // Bottom action buttons.
          drawButton(
            ACT_NEW_X,
            BUTTONS_Y,
            ACT_BTN_W,
            BTN_H,
            tk('newRound'),
            false,
          );
          drawButton(
            ACT_RESET_X,
            BUTTONS_Y,
            ACT_BTN_W,
            BTN_H,
            tk('resetScore'),
            false,
          );

          ctx.restore();
        };

        const loop = () => {
          if (disposed) return;
          draw();
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        // The computer opens as O only when the human picks X; X always
        // starts, so in 'computer' mode the AI waits for the human.
        maybeComputerMove();

        return () => {
          disposed = true;
          cancelAi();
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', handlePointerDown);
          canvas.removeEventListener('pointermove', handlePointerMove);
          canvas.removeEventListener('pointerleave', handlePointerLeave);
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
            background: 'var(--dsw-alias-bg-page-primary)',
          },
        },
        h(
          'div',
          {
            style: {
              flex: '0 0 auto',
              display: 'flex',
              alignItems: 'baseline',
              gap: 10,
              padding: '14px 18px 10px',
            },
          },
          h(
            'span',
            {
              style: {
                fontSize: 16,
                fontWeight: 700,
                color: 'var(--dsw-alias-text-primary)',
              },
            },
            tk('title'),
          ),
          h(
            'span',
            {
              style: {
                fontSize: 12,
                color: 'var(--dsw-alias-text-tertiary)',
              },
            },
            tk('controls'),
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
              padding: '0 12px 12px',
            },
          },
          h('canvas', {
            ref: canvasRef,
            style: {
              display: 'block',
              // Touch-only: keep page scroll/zoom gestures from
              // interfering with board taps. Tap input itself works on
              // every device (pointer events) and needs no detection.
              touchAction: 'manipulation',
            },
          }),
        ),
      );
    }

    // =====================================================================
    // Plugin entry — mirrors the other games in this workspace.
    // =====================================================================
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'tic-tac-toe: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 30,
              locale: NS,
              label: () => t('panel.label'),
            },
            GameTicTacToeIcon,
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
            GameTicTacToe,
          ),
        );
      },
    };
  },
});