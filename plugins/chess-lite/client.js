// Chess Lite — a client panel plugin: a simplified chess game (player =
// white vs AI = black) presented as a native Harness Web UI panel.
// Everything (game loop, rules, AI, rendering, input) runs in the browser
// on a Canvas 2D surface; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 76) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/chess-lite',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef } = React;

    const NS = 'chess-lite.panel';
    const PANEL_ID = 'chess-lite';

    // Locale dictionaries. The browser locale package falls back to `en`
    // when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Chess Lite',
        title: 'Chess Lite',
        controls: 'Click a piece, then a destination · Arrows move · Space/Enter select · R restart',
        yourTurn: 'Your turn',
        check: 'CHECK',
        youWin: 'You win — checkmate!',
        gameOver: 'Game over',
        pressStart: 'PRESS ENTER TO START',
      },

      zh: {
        'panel.label': '国际象棋',
        title: '国际象棋',
        controls: '点击棋子，再点击目标格 · 方向键移动 · 空格/回车选择 · R 重新开始',
        yourTurn: '你的回合',
        check: '将军',
        youWin: '你赢了 — 将杀！',
        gameOver: '游戏结束',
        pressStart: '按回车键开始',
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
    // Board geometry. 8x8 cells of 56px give a 448x448 board; a 44px HUD
    // strip sits above it on the same canvas.
    // ------------------------------------------------------------------
    const CELL = 56;
    const N = 8;
    const BOARD = N * CELL; // 448
    const HUD_H = 44;
    const W = BOARD; // 448
    const H = HUD_H + BOARD; // 492

    const AI_DELAY_TICKS = 24; // ~400ms think delay at 60 Hz
    const ANIM_TICKS = 15; // ~250ms sliding animation

    // Unicode glyphs (filled set renders well in both colors).
    const GLYPHS = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
    const VALUE = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };
    const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };

    const FILES = 'abcdefgh';

    // ------------------------------------------------------------------
    // Chess rules engine. Uppercase = white, lowercase = black.
    // Board is a length-64 array, index = y * 8 + x, y = 0 is black's side.
    // ------------------------------------------------------------------
    function startBoard() {
      const b = new Array(64).fill(null);
      const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      for (let x = 0; x < N; x++) {
        b[x] = back[x]; // black back rank (y = 0)
        b[8 + x] = 'p'; // black pawns (y = 1)
        b[48 + x] = 'P'; // white pawns (y = 6)
        b[56 + x] = back[x].toUpperCase(); // white back rank (y = 7)
      }
      return b;
    }

    function colorOf(piece) {
      return piece === piece.toUpperCase() ? 'w' : 'b';
    }

    const KNIGHT_DELTAS = [
      [1, 2], [2, 1], [2, -1], [1, -2],
      [-1, -2], [-2, -1], [-2, 1], [-1, 2],
    ];
    const KING_DELTAS = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
    const BISHOP_RAYS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const ROOK_RAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    const inBounds = (x, y) => x >= 0 && x < N && y >= 0 && y < N;

    // Pseudo-legal moves for every piece of `color` (may leave king in check).
    function pseudoMoves(board, color) {
      const moves = [];
      const isOwn = (x, y) => {
        const p = board[y * N + x];
        return p !== null && colorOf(p) === color;
      };
      const isEnemy = (x, y) => {
        const p = board[y * N + x];
        return p !== null && colorOf(p) !== color;
      };
      const push = (fx, fy, tx, ty) => {
        const target = board[ty * N + tx];
        moves.push({
          fx, fy, tx, ty,
          capture: target !== null,
          promo: false,
        });
      };
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const piece = board[y * N + x];
          if (piece === null || colorOf(piece) !== color) continue;
          const t = piece.toLowerCase();
          if (t === 'p') {
            const dir = color === 'w' ? -1 : 1;
            const home = color === 'w' ? 6 : 1;
            const oneY = y + dir;
            if (inBounds(x, oneY) && board[oneY * N + x] === null) {
              const promo = oneY === 0 || oneY === N - 1;
              const mv = { fx: x, fy: y, tx: x, ty: oneY, capture: false, promo };
              moves.push(mv);
              const twoY = y + 2 * dir;
              if (y === home && board[twoY * N + x] === null) {
                moves.push({ fx: x, fy: y, tx: x, ty: twoY, capture: false, promo: false });
              }
            }
            for (const dx of [-1, 1]) {
              const cx2 = x + dx;
              if (inBounds(cx2, oneY) && isEnemy(cx2, oneY)) {
                moves.push({
                  fx: x, fy: y, tx: cx2, ty: oneY,
                  capture: true,
                  promo: oneY === 0 || oneY === N - 1,
                });
              }
            }
          } else if (t === 'n') {
            for (const [dx, dy] of KNIGHT_DELTAS) {
              const tx2 = x + dx;
              const ty2 = y + dy;
              if (inBounds(tx2, ty2) && !isOwn(tx2, ty2)) push(x, y, tx2, ty2);
            }
          } else if (t === 'k') {
            for (const [dx, dy] of KING_DELTAS) {
              const tx2 = x + dx;
              const ty2 = y + dy;
              if (inBounds(tx2, ty2) && !isOwn(tx2, ty2)) push(x, y, tx2, ty2);
            }
          } else {
            const rays = t === 'b' ? BISHOP_RAYS : t === 'r' ? ROOK_RAYS : BISHOP_RAYS.concat(ROOK_RAYS);
            for (const [dx, dy] of rays) {
              let tx2 = x + dx;
              let ty2 = y + dy;
              while (inBounds(tx2, ty2)) {
                if (isOwn(tx2, ty2)) break;
                push(x, y, tx2, ty2);
                if (isEnemy(tx2, ty2)) break;
                tx2 += dx;
                ty2 += dy;
              }
            }
          }
        }
      }
      return moves;
    }

    function applyMove(board, m) {
      const nb = board.slice();
      const piece = nb[m.fy * N + m.fx];
      nb[m.ty * N + m.tx] = m.promo ? (colorOf(piece) === 'w' ? 'Q' : 'q') : piece;
      nb[m.fy * N + m.fx] = null;
      return nb;
    }

    // Is square (x, y) attacked by `by` ('w' or 'b')?
    function attacked(board, x, y, by) {
      // Pawns.
      const pawnDir = by === 'w' ? 1 : -1; // attacker sits one row "behind" relative to target
      for (const dx of [-1, 1]) {
        const px = x + dx;
        const py = y + pawnDir;
        if (inBounds(px, py)) {
          const p = board[py * N + px];
          if (p !== null && colorOf(p) === by && p.toLowerCase() === 'p') return true;
        }
      }
      // Knights.
      for (const [dx, dy] of KNIGHT_DELTAS) {
        const px = x + dx;
        const py = y + dy;
        if (inBounds(px, py)) {
          const p = board[py * N + px];
          if (p !== null && colorOf(p) === by && p.toLowerCase() === 'n') return true;
        }
      }
      // King adjacency.
      for (const [dx, dy] of KING_DELTAS) {
        const px = x + dx;
        const py = y + dy;
        if (inBounds(px, py)) {
          const p = board[py * N + px];
          if (p !== null && colorOf(p) === by && p.toLowerCase() === 'k') return true;
        }
      }
      // Sliding rays.
      const scan = (rays, types) => {
        for (const [dx, dy] of rays) {
          let px = x + dx;
          let py = y + dy;
          while (inBounds(px, py)) {
            const p = board[py * N + px];
            if (p !== null) {
              if (colorOf(p) === by && types.includes(p.toLowerCase())) return true;
              break;
            }
            px += dx;
            py += dy;
          }
        }
        return false;
      };
      if (scan(BISHOP_RAYS, ['b', 'q'])) return true;
      if (scan(ROOK_RAYS, ['r', 'q'])) return true;
      return false;
    }

    function findKing(board, color) {
      const king = color === 'w' ? 'K' : 'k';
      for (let i = 0; i < 64; i++) {
        if (board[i] === king) return { x: i % N, y: Math.floor(i / N) };
      }
      return null;
    }

    function inCheck(board, color) {
      const king = findKing(board, color);
      if (!king) return false;
      return attacked(board, king.x, king.y, color === 'w' ? 'b' : 'w');
    }

    // Fully legal moves (never leaves own king in check).
    function legalMoves(board, color) {
      return pseudoMoves(board, color).filter((m) => !inCheck(applyMove(board, m), color));
    }

    function hasLegalMove(board, color) {
      return legalMoves(board, color).length > 0;
    }

    // ------------------------------------------------------------------
    // AI: 2-ply minimax (black moves, white replies best) over material +
    // simple piece-square tables. Evaluation is white-positive.
    // ------------------------------------------------------------------
    function pst(piece, x, y) {
      const t = piece.toLowerCase();
      const color = colorOf(piece);
      // Rows advanced from the piece's own home edge (0..7).
      const advance = color === 'w' ? 7 - y : y;
      const center = 3.5 - Math.abs(x - 3.5);
      const center2 = 3.5 - Math.abs(y - 3.5);
      const mid = (center + center2) * 0.5; // 0..3.5, higher = more central
      if (t === 'p') {
        return advance * 0.06 + mid * 0.08;
      }
      if (t === 'n') {
        return mid * 0.12 - (advance === 0 ? 0.1 : 0);
      }
      if (t === 'b') {
        return mid * 0.08;
      }
      return 0;
    }

    function evalBoard(board) {
      let score = 0;
      for (let i = 0; i < 64; i++) {
        const p = board[i];
        if (p === null) continue;
        const t = p.toLowerCase();
        const s = VALUE[t] + pst(p, i % N, Math.floor(i / N));
        score += colorOf(p) === 'w' ? s : -s;
      }
      return score;
    }

    function aiChooseMove(g) {
      const moves = legalMoves(g.board, 'b');
      if (!moves.length) return null;
      let best = null;
      let bestScore = Infinity;
      for (const m of moves) {
        const nb = applyMove(g.board, m);
        const whiteMoves = legalMoves(nb, 'w');
        let score;
        if (!whiteMoves.length) {
          // White is stalemated or mated.
          score = inCheck(nb, 'w') ? -1000 : 0;
        } else {
          score = Infinity;
          for (const wm of whiteMoves) {
            score = Math.min(score, evalBoard(applyMove(nb, wm)));
          }
        }
        score += Math.random() * 0.01; // tie-break jitter
        if (score < bestScore) {
          bestScore = score;
          best = m;
        }
      }
      return best;
    }

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function createGame() {
      const g = {
        state: 'menu', // menu | playing | over
        result: null, // 'win' | 'lose' | 'draw'
        frame: 0,
        board: startBoard(),
        phase: 'white', // white (player) | black (AI)
        sel: null, // {x, y} selected player piece
        legal: [], // legal destination moves for the selected piece
        lastMove: null,
        anim: null, // {fx, fy, tx, ty, piece, t}
        aiTimer: null,
        cursor: { x: 3, y: 4 },
        pressed: { start: false },
      };
      return g;
    }

    function startGame(g) {
      g.state = 'playing';
      g.result = null;
      g.board = startBoard();
      g.phase = 'white';
      g.sel = null;
      g.legal = [];
      g.lastMove = null;
      g.anim = null;
      g.aiTimer = null;
      g.cursor = { x: 3, y: 4 };
    }

    function selectAt(g, x, y) {
      const piece = g.board[y * N + x];
      if (piece === null || colorOf(piece) !== 'w') {
        g.sel = null;
        g.legal = [];
        return;
      }
      g.sel = { x, y };
      g.legal = legalMoves(g.board, 'w').filter(
        (m) => m.fx === x && m.fy === y,
      );
    }

    function tryMoveTo(g, x, y) {
      const m = g.legal.find((mv) => mv.tx === x && mv.ty === y);
      if (!m) return false;
      doMove(g, m);
      return true;
    }

    function doMove(g, m) {
      const piece = g.board[m.fy * N + m.fx];
      g.board[m.ty * N + m.tx] = m.promo
        ? colorOf(piece) === 'w' ? 'Q' : 'q'
        : piece;
      g.board[m.fy * N + m.fx] = null;
      g.lastMove = m;
      g.anim = { fx: m.fx, fy: m.fy, tx: m.tx, ty: m.ty, piece, t: 0 };
      g.sel = null;
      g.legal = [];
      const opp = g.phase === 'white' ? 'black' : 'white';
      const oppColor = opp === 'white' ? 'w' : 'b';
      if (!hasLegalMove(g.board, oppColor)) {
        g.state = 'over';
        if (inCheck(g.board, oppColor)) {
          g.result = g.phase === 'white' ? 'win' : 'lose';
        } else {
          g.result = 'draw';
        }
        return;
      }
      g.phase = opp;
      if (oppColor === 'b') g.aiTimer = AI_DELAY_TICKS;
    }

    function update(g) {
      g.frame++;
      if (g.state === 'playing') {
        if (g.anim) {
          g.anim.t++;
          if (g.anim.t >= ANIM_TICKS) g.anim = null;
        } else if (g.phase === 'black') {
          if (g.aiTimer === null) g.aiTimer = AI_DELAY_TICKS;
          g.aiTimer--;
          if (g.aiTimer <= 0) {
            g.aiTimer = null;
            const m = aiChooseMove(g);
            if (m) doMove(g, m);
          }
        }
      } else if (g.pressed.start) {
        startGame(g);
      }
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Captured material.
    // ------------------------------------------------------------------
    // Material points lost by each side (diff > 0 favors white).
    function capturedInfo(g) {
      let whiteLost = 0;
      let blackLost = 0;
      for (const t of ['q', 'r', 'b', 'n', 'p']) {
        let blackOnBoard = 0;
        let whiteOnBoard = 0;
        for (const p of g.board) {
          if (p === null || p.toLowerCase() !== t) continue;
          if (colorOf(p) === 'b') blackOnBoard++;
          else whiteOnBoard++;
        }
        blackLost += (START_COUNT[t] - blackOnBoard) * VALUE[t];
        whiteLost += (START_COUNT[t] - whiteOnBoard) * VALUE[t];
      }
      return { whiteLost, blackLost, diff: blackLost - whiteLost };
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    const blinkOn = (g) => (g.frame >> 4) % 2 === 0;
    const checkBlinkOn = (g) => (g.frame >> 3) % 2 === 0;

    function drawBoardCells(ctx, g) {
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const light = (x + y) % 2 === 0;
          ctx.fillStyle = light ? '#2a3448' : '#1a2233';
          ctx.fillRect(x * CELL, HUD_H + y * CELL, CELL, CELL);
        }
      }
      // Last-move highlight.
      if (g.lastMove) {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.16)';
        ctx.fillRect(g.lastMove.fx * CELL, HUD_H + g.lastMove.fy * CELL, CELL, CELL);
        ctx.fillRect(g.lastMove.tx * CELL, HUD_H + g.lastMove.ty * CELL, CELL, CELL);
      }
      // Selected piece glow.
      if (g.sel) {
        ctx.fillStyle = 'rgba(90, 200, 250, 0.22)';
        ctx.fillRect(g.sel.x * CELL, HUD_H + g.sel.y * CELL, CELL, CELL);
      }
      // Check indicator: flashing red border on the king's square.
      if (g.state === 'playing') {
        const side = g.phase === 'white' ? 'w' : 'b';
        if (inCheck(g.board, side)) {
          const king = findKing(g.board, side);
          if (king && checkBlinkOn(g)) {
            ctx.strokeStyle = '#ff4d5a';
            ctx.lineWidth = 3;
            ctx.strokeRect(
              king.x * CELL + 1.5,
              HUD_H + king.y * CELL + 1.5,
              CELL - 3,
              CELL - 3,
            );
          }
        }
      }
      // Legal destination dots / capture rings.
      for (const m of g.legal) {
        const cx = m.tx * CELL + CELL / 2;
        const cy = HUD_H + m.ty * CELL + CELL / 2;
        if (m.capture) {
          ctx.strokeStyle = 'rgba(255, 120, 120, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, CELL / 2 - 5, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(140, 220, 160, 0.75)';
          ctx.beginPath();
          ctx.arc(cx, cy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Keyboard cursor.
      if (g.state === 'playing' && g.phase === 'white') {
        ctx.strokeStyle = 'rgba(232, 234, 240, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          g.cursor.x * CELL + 1,
          HUD_H + g.cursor.y * CELL + 1,
          CELL - 2,
          CELL - 2,
        );
      }
    }

    function drawPiece(ctx, piece, x, y) {
      const white = colorOf(piece) === 'w';
      const cx = x * CELL + CELL / 2;
      const cy = HUD_H + y * CELL + CELL / 2 + 2;
      ctx.font = '40px "Segoe UI Symbol", "Noto Sans Symbols 2", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1.4;
      if (white) {
        ctx.fillStyle = '#e8eaf0';
        ctx.strokeStyle = 'rgba(13, 17, 23, 0.7)';
      } else {
        ctx.fillStyle = '#0d1117';
        ctx.strokeStyle = 'rgba(190, 205, 230, 0.6)';
      }
      const glyph = GLYPHS[piece.toLowerCase()];
      ctx.strokeText(glyph, cx, cy);
      ctx.fillText(glyph, cx, cy);
    }

    function drawPieces(ctx, g) {
      const anim = g.anim;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const piece = g.board[y * N + x];
          if (piece === null) continue;
          if (anim && x === anim.tx && y === anim.ty) continue; // drawn sliding
          drawPiece(ctx, piece, x, y);
        }
      }
      if (anim) {
        const k = Math.min(1, anim.t / ANIM_TICKS);
        const ease = k * (2 - k); // ease-out
        const x = anim.fx + (anim.tx - anim.fx) * ease;
        const y = anim.fy + (anim.ty - anim.fy) * ease;
        drawPiece(ctx, anim.piece, x, y);
      }
    }

    function drawLabels(ctx) {
      ctx.font = '9px "Segoe UI", system-ui, sans-serif';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(159, 179, 209, 0.5)';
      ctx.textAlign = 'right';
      for (let x = 0; x < N; x++) {
        ctx.fillText(FILES[x], (x + 1) * CELL - 3, H - 4);
      }
      ctx.textAlign = 'left';
      for (let y = 0; y < N; y++) {
        ctx.fillText(String(8 - y), 3, HUD_H + y * CELL + 12);
      }
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      const cy = HUD_H / 2 + 1;
      ctx.textBaseline = 'middle';
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';

      // Turn indicator: localized text + side glyph.
      ctx.textAlign = 'left';
      const white = g.phase === 'white';
      ctx.fillStyle = white ? '#e8eaf0' : '#9fb3d1';
      ctx.fillText(tk('yourTurn'), 10, cy);
      const turnW = textWidth(ctx, tk('yourTurn'));
      ctx.font = '16px "Segoe UI Symbol", serif';
      ctx.fillStyle = white ? '#e8eaf0' : '#8fa3c4';
      ctx.fillText(white ? '♔' : '♚', 18 + turnW, cy);

      // Check indicator.
      if (g.state === 'playing') {
        const side = g.phase === 'white' ? 'w' : 'b';
        if (inCheck(g.board, side) && checkBlinkOn(g)) {
          ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillStyle = '#ff4d5a';
          ctx.textAlign = 'center';
          ctx.fillText(tk('check'), W / 2, cy);
        }
      }

      // Captured material advantage.
      const info = capturedInfo(g);
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd23e';
      const diffTxt = info.diff > 0 ? '+' + formatPts(info.diff) : info.diff < 0 ? formatPts(info.diff) : '±0';
      ctx.fillText(diffTxt, W - 8, cy);
      const diffW = textWidth(ctx, diffTxt);
      // Small glyphs of pieces white has captured.
      ctx.font = '13px "Segoe UI Symbol", serif';
      ctx.fillStyle = 'rgba(232, 234, 240, 0.6)';
      ctx.fillText(lostGlyphs(g, 'b'), W - 12 - diffW, cy);
    }

    function textWidth(ctx, s) {
      return ctx.measureText(s).width;
    }

    function formatPts(v) {
      const r = Math.round(v * 10) / 10;
      return Number.isInteger(r) ? String(r) : r.toFixed(1);
    }

    // Glyphs for pieces of `color` missing from the board.
    function lostGlyphs(g, color) {
      const byType = { p: [0, 0], n: [0, 0], b: [0, 0], r: [0, 0], q: [0, 0] };
      for (const p of g.board) {
        if (p === null) continue;
        const t = p.toLowerCase();
        if (!(t in byType)) continue;
        byType[t][color === 'b' ? 0 : 1]++;
      }
      const idx = color === 'b' ? 0 : 1;
      let out = '';
      for (const t of ['q', 'r', 'b', 'n', 'p']) {
        const gone = START_COUNT[t] - byType[t][idx];
        for (let i = 0; i < gone; i++) out += GLYPHS[t];
      }
      return out;
    }

    function drawOverlay(ctx, g) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.8)';
      ctx.fillRect(0, HUD_H, W, H - HUD_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (g.state === 'menu') {
        ctx.fillStyle = '#e8eaf0';
        ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(tk('title'), W / 2, HUD_H + 150);
        ctx.fillStyle = '#9fb3d1';
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(tk('controls'), W / 2, HUD_H + 195);
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('pressStart'), W / 2, HUD_H + 250);
        }
      } else if (g.state === 'over') {
        const won = g.result === 'win';
        ctx.fillStyle = won ? '#3ddc68' : '#ff5560';
        ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(g.result === 'win' ? tk('youWin') : tk('gameOver'), W / 2, HUD_H + 160);
        if (blinkOn(g)) {
          ctx.fillStyle = '#ffd23e';
          ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
          ctx.fillText(tk('pressStart'), W / 2, HUD_H + 215);
        }
      }
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#0d1322';
      ctx.fillRect(0, 0, W, H);
      drawBoardCells(ctx, g);
      drawPieces(ctx, g);
      drawLabels(ctx);
      ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, HUD_H + 1, W - 2, H - HUD_H - 2);
      drawHUD(ctx, g);
      if (g.state !== 'playing') drawOverlay(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: dark rounded tile, checkerboard corner, knight glyph.
    // ------------------------------------------------------------------
    function ChessLiteIcon(props) {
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
          stroke: 'rgba(120, 160, 220, 0.45)',
          strokeWidth: 2,
        }),
        // Checkerboard corner (top-left 2x2).
        h('rect', { x: 10, y: 10, width: 10, height: 10, fill: '#3a4660' }),
        h('rect', { x: 20, y: 10, width: 10, height: 10, fill: '#1a2233' }),
        h('rect', { x: 10, y: 20, width: 10, height: 10, fill: '#1a2233' }),
        h('rect', { x: 20, y: 20, width: 10, height: 10, fill: '#3a4660' }),
        // Knight glyph.
        h(
          'text',
          {
            x: 40,
            y: 50,
            fontSize: 34,
            fill: '#e8eaf0',
            textAnchor: 'middle',
            style: { fontFamily: '"Segoe UI Symbol", serif' },
          },
          '♞',
        ),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function ChessLiteGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);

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

        // Keyboard: arrows move the cell cursor, Space/Enter select/move
        // (and start/restart on menus), R restarts. Game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const GAME_KEYS = new Set([
          'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
          'Enter', 'Space', 'KeyR',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat && e.code !== 'ArrowUp' && e.code !== 'ArrowDown' &&
              e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
          if (g.state !== 'playing') {
            if (e.code === 'Enter' || e.code === 'Space') g.pressed.start = true;
            if (e.code === 'KeyR') g.pressed.start = true;
            return;
          }
          if (e.code === 'KeyR') {
            startGame(g);
            return;
          }
          if (e.code === 'ArrowUp') g.cursor.y = Math.max(0, g.cursor.y - 1);
          else if (e.code === 'ArrowDown') g.cursor.y = Math.min(7, g.cursor.y + 1);
          else if (e.code === 'ArrowLeft') g.cursor.x = Math.max(0, g.cursor.x - 1);
          else if (e.code === 'ArrowRight') g.cursor.x = Math.min(7, g.cursor.x + 1);
          else if (e.code === 'Enter' || e.code === 'Space') {
            if (g.phase !== 'white' || g.anim) return;
            const { x, y } = g.cursor;
            if (g.sel && g.legal.some((m) => m.tx === x && m.ty === y)) {
              tryMoveTo(g, x, y);
            } else {
              selectAt(g, x, y);
            }
          }
        };

        // Pointer: click/tap own piece to select, destination to move.
        const onPointer = (e) => {
          e.preventDefault();
          if (g.state !== 'playing' || g.phase !== 'white' || g.anim) return;
          const rect = canvas.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const lx = (e.clientX - rect.left) * (W / rect.width);
          const ly = (e.clientY - rect.top) * (H / rect.height);
          const x = Math.floor(lx / CELL);
          const y = Math.floor((ly - HUD_H) / CELL);
          if (!inBounds(x, y)) {
            g.sel = null;
            g.legal = [];
            return;
          }
          g.cursor = { x, y };
          if (g.sel && g.legal.some((m) => m.tx === x && m.ty === y)) {
            tryMoveTo(g, x, y);
            return;
          }
          selectAt(g, x, y);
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
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 640;
          vh = 700;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointer);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointer);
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
              touchAction: 'none',
            },
          },
          h('canvas', {
            ref: canvasRef,
            role: 'img',
            'aria-label': t('title'),
            style: {
              display: 'block',
              background: '#0d1322',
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
          'chess-lite: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 76,
              locale: NS,
              label: () => t('panel.label'),
            },
            ChessLiteIcon,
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
            ChessLiteGame,
          ),
        );
      },
    };
  },
});