// 2048 — a client panel plugin: the classic number-merging puzzle as a
// native Harness Web UI panel. Everything (game logic, canvas rendering,
// input) runs in the browser; the host side of this bundle is a stub.
// Left-nav entry (sidebar.panellist, order 27) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/2048',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = '2048.panel';
    const PANEL_ID = '2048';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': '2048',
        title: '2048',
        controls: 'Move: ← ↑ ↓ → / WASD · Swipe works too · Restart: R',
        controlsTouch: 'Move: swipe · Restart: tap',
        keepGoingTouch: 'TAP OR SWIPE TO KEEP GOING',
        restartTouch: 'TAP TO RESTART',
        score: 'SCORE',
        highScore: 'HIGH',
        gameOver: 'GAME OVER',
        youWin: 'YOU WIN!',
        keepGoing: 'PRESS ANY ARROW KEY TO KEEP GOING',
        restart: 'PRESS R TO RESTART',
      },
      zh: {
        'panel.label': '2048',
        title: '2048',
        controls: '移动：← ↑ ↓ → / WASD · 也可滑动 · 重开：R',
        controlsTouch: '移动：滑动 · 重开：点击',
        keepGoingTouch: '点击或滑动继续',
        restartTouch: '点击重新开始',
        score: '分数',
        highScore: '最高分',
        gameOver: '游戏结束',
        youWin: '你赢了！',
        keepGoing: '按任意方向键继续',
        restart: '按 R 重新开始',
      },
      ja: {
        'panel.label': '2048',
        title: '2048',
        controls: '移動：← ↑ ↓ → / WASD ・スワイプも可能 ・再開：R',
        controlsTouch: '移動：スワイプ · 再開：タップ',
        keepGoingTouch: 'タップまたはスワイプで続行',
        restartTouch: 'タップで再開',
        score: 'スコア',
        highScore: 'ハイスコア',
        gameOver: 'ゲームオーバー',
        youWin: '勝利！',
        keepGoing: '方向キーで続行',
        restart: 'R キーでリスタート',
      },
      es: {
        'panel.label': '2048',
        title: '2048',
        controls: 'Mover: ← ↑ ↓ → / WASD · También se puede deslizar · Reiniciar: R',
        controlsTouch: 'Mover: desliza · Reiniciar: toca',
        keepGoingTouch: 'TOCA O DESLIZA PARA CONTINUAR',
        restartTouch: 'TOCA PARA REINICIAR',
        score: 'PUNTOS',
        highScore: 'RÉCORD',
        gameOver: 'FIN DEL JUEGO',
        youWin: '¡HAS GANADO!',
        keepGoing: 'PULSA UNA FLECHA PARA SEGUIR',
        restart: 'PULSA R PARA REINICIAR',
      },
      fr: {
        'panel.label': '2048',
        title: '2048',
        controls: 'Déplacer : ← ↑ ↓ → / WASD · Le glissement fonctionne aussi · Rejouer : R',
        controlsTouch: 'Bouger : glissez · Rejouer : appui',
        keepGoingTouch: 'APPUYEZ OU GLISSEZ POUR CONTINUER',
        restartTouch: 'APPUYEZ POUR REJOUER',
        score: 'SCORE',
        highScore: 'RECORD',
        gameOver: 'PARTIE TERMINÉE',
        youWin: 'VOUS AVEZ GAGNÉ !',
        keepGoing: 'APPUYEZ SUR UNE FLÈCHE POUR CONTINUER',
        restart: 'APPUYEZ SUR R POUR REJOUER',
      },
      de: {
        'panel.label': '2048',
        title: '2048',
        controls: 'Bewegen: ← ↑ ↓ → / WASD · Wischen funktioniert auch · Neustart: R',
        controlsTouch: 'Bewegen: wischen · Neustart: Tippen',
        keepGoingTouch: 'TIPPEN ODER WISCHEN ZUM FORTSETZEN',
        restartTouch: 'ZUM NEUSTARTEN TIPPEN',
        score: 'PUNKTE',
        highScore: 'REKORD',
        gameOver: 'SPIEL VORBEI',
        youWin: 'DU HAST GEWONNEN!',
        keepGoing: 'DRÜCKE EINE PFEILTASTE, UM WEITERZUSPIELEN',
        restart: 'DRÜCKE R FÜR NEUSTART',
      },
      ru: {
        'panel.label': '2048',
        title: '2048',
        controls: 'Движение: ← ↑ ↓ → / WASD · также свайп · Заново: R',
        controlsTouch: 'Движение: свайп · Заново: касание',
        keepGoingTouch: 'КОСНИТЕСЬ ИЛИ СВАЙП, ЧТОБЫ ПРОДОЛЖИТЬ',
        restartTouch: 'КОСНИТЕСЬ, ЧТОБЫ НАЧАТЬ ЗАНОВО',
        score: 'ОЧКИ',
        highScore: 'РЕКОРД',
        gameOver: 'ИГРА ОКОНЧЕНА',
        youWin: 'ПОБЕДА!',
        keepGoing: 'НАЖМИТЕ СТРЕЛКУ, ЧТОБЫ ПРОДОЛЖИТЬ',
        restart: 'НАЖМИТЕ R, ЧТОБЫ НАЧАТЬ ЗАНОВО',
      },
      pt: {
        'panel.label': '2048',
        title: '2048',
        controls: 'Mover: ← ↑ ↓ → / WASD · Também funciona deslizar · Reiniciar: R',
        controlsTouch: 'Mover: deslize · Reiniciar: toque',
        keepGoingTouch: 'TOQUE OU DESLIZE PARA CONTINUAR',
        restartTouch: 'TOQUE PARA REINICIAR',
        score: 'PONTOS',
        highScore: 'RECORDE',
        gameOver: 'FIM DE JOGO',
        youWin: 'VOCÊ VENCEU!',
        keepGoing: 'PRESSIONE UMA SETA PARA CONTINUAR',
        restart: 'PRESSIONE R PARA REINICIAR',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: this game already handles pointer swipes + taps on
    // every device; the auto-detection below only switches the hint
    // wording on touch devices (phones / tablets) so they see swipe /
    // tap instructions instead of key names. Keyboard input (arrows /
    // WASD / R / Enter) always stays active. Re-checks on resize /
    // orientation / pointer changes.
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
    // Set by the component render when touch UI is active; read by the
    // draw functions to pick swipe/tap wording for hints. (Declared
    // outside the DOM-free logic block below.)
    let touchUIFlag = false;

    // == LOGIC START (DOM-free; the Node test extracts this block) ==
    const SIZE = 4;
    const WIN_VALUE = 2048;

    let nextTileId = 1;

    // A fresh SIZE x SIZE grid of empty cells.
    function emptyGrid() {
      const grid = [];
      for (let r = 0; r < SIZE; r++) {
        const row = [];
        for (let c = 0; c < SIZE; c++) row.push(null);
        grid.push(row);
      }
      return grid;
    }

    // New tiles are 2 with 90% probability, 4 with 10%.
    function randTileValue(rng) {
      return rng() < 0.9 ? 2 : 4;
    }

    function emptyCells(grid) {
      const cells = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (!grid[r][c]) cells.push({ r, c });
        }
      }
      return cells;
    }

    // Place one random tile (2 or 4) on a random empty cell; returns the
    // tile, or null when the grid is full.
    function addRandomTile(grid, rng) {
      const cells = emptyCells(grid);
      if (cells.length === 0) return null;
      const cell = cells[Math.floor(rng() * cells.length)];
      const tile = {
        id: nextTileId++,
        value: randTileValue(rng),
        r: cell.r,
        c: cell.c,
      };
      grid[cell.r][cell.c] = tile;
      return tile;
    }

    // The four cells of one line, ordered from the edge tiles move toward.
    function linesFor(dir) {
      const lines = [];
      for (let i = 0; i < SIZE; i++) {
        const line = [];
        for (let j = 0; j < SIZE; j++) {
          let r;
          let c;
          if (dir === 'left') {
            r = i;
            c = j;
          } else if (dir === 'right') {
            r = i;
            c = SIZE - 1 - j;
          } else if (dir === 'up') {
            r = j;
            c = i;
          } else {
            r = SIZE - 1 - j;
            c = i;
          }
          line.push([r, c]);
        }
        lines.push(line);
      }
      return lines;
    }

    // Slide one line toward its first cell and merge equal neighbours.
    // Each tile merges at most once per move. Records everything the
    // animation layer needs: moved tiles, merges with their consumed
    // "ghost" tile, and the score gained.
    function slideLine(grid, line, res) {
      const tiles = [];
      for (const [r, c] of line) {
        const tile = grid[r][c];
        if (tile) tiles.push(tile);
      }
      for (const [r, c] of line) grid[r][c] = null;

      const out = [];
      for (let i = 0; i < tiles.length; ) {
        if (i + 1 < tiles.length && tiles[i + 1].value === tiles[i].value) {
          const kept = tiles[i];
          const consumed = tiles[i + 1];
          kept.value *= 2;
          res.scoreGained += kept.value;
          out.push({ tile: kept, consumed });
          i += 2;
        } else {
          out.push({ tile: tiles[i], consumed: null });
          i += 1;
        }
      }

      for (let k = 0; k < out.length; k++) {
        const [r, c] = line[k];
        const tile = out[k].tile;
        if (tile.r !== r || tile.c !== c) {
          res.moves.push({
            tile,
            fromR: tile.r,
            fromC: tile.c,
            toR: r,
            toC: c,
          });
        }
        tile.r = r;
        tile.c = c;
        grid[r][c] = tile;
        if (out[k].consumed) {
          res.merges.push({
            tile,
            value: tile.value,
            r,
            c,
            ghost: {
              tile: out[k].consumed,
              fromR: out[k].consumed.r,
              fromC: out[k].consumed.c,
              toR: r,
              toC: c,
            },
          });
        }
      }
    }

    // Apply one move to the grid in place. Returns the move result; when
    // nothing moved, no tile spawns.
    function applyMove(grid, dir, rng) {
      const res = {
        moved: false,
        scoreGained: 0,
        moves: [],
        merges: [],
        spawned: null,
      };
      for (const line of linesFor(dir)) slideLine(grid, line, res);
      res.moved = res.moves.length > 0 || res.merges.length > 0;
      if (res.moved) res.spawned = addRandomTile(grid, rng);
      return res;
    }

    // True while any move is still possible: an empty cell or two equal
    // orthogonal neighbours.
    function hasMoves(grid) {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const tile = grid[r][c];
          if (!tile) return true;
          if (
            c + 1 < SIZE &&
            grid[r][c + 1] &&
            grid[r][c + 1].value === tile.value
          ) {
            return true;
          }
          if (
            r + 1 < SIZE &&
            grid[r + 1][c] &&
            grid[r + 1][c].value === tile.value
          ) {
            return true;
          }
        }
      }
      return false;
    }

    function maxValue(grid) {
      let max = 0;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const tile = grid[r][c];
          if (tile && tile.value > max) max = tile.value;
        }
      }
      return max;
    }

    // A fresh game state: empty grid plus the two opening tiles.
    function newGameState(rng) {
      const grid = emptyGrid();
      addRandomTile(grid, rng);
      addRandomTile(grid, rng);
      return { grid, score: 0 };
    }
    // == LOGIC END ==

    // ------------------------------------------------------------------
    // Canvas geometry (design pixels; the view is letterboxed to fit).
    // A 4x4 board of 100px cells with 12px gaps gives a 460x460 board;
    // a 68px-tall top bar holds the logo and the score / high boxes.
    // The whole canvas is 484x564 logical pixels.
    // ------------------------------------------------------------------
    const SLIDE_MS = 110;
    const POP_MS = 150;
    const SPAWN_MS = 170;
    const FLOAT_MS = 600;
    const PAD = 12;
    const GAP = 12;
    const CELL = 100;
    const BOARD = SIZE * CELL + (SIZE + 1) * GAP; // 460
    const TOP_H = 68;
    const VIEW_W = BOARD + PAD * 2; // 484
    const BOARD_Y = PAD + TOP_H + GAP; // 92
    const VIEW_H = BOARD_Y + BOARD + PAD; // 564

    // Classic 2048 tile palette.
    const TILE_COLORS = {
      2: '#eee4da',
      4: '#ede0c8',
      8: '#f2b17e',
      16: '#f59563',
      32: '#f67c5f',
      64: '#f65e3b',
      128: '#edcf72',
      256: '#edcc61',
      512: '#edc850',
      1024: '#edc53f',
      2048: '#edc22e',
    };
    const SUPER_COLOR = '#3c3a32'; // tiles beyond 2048
    const PAGE_BG = '#faf8ef';
    const BOARD_BG = '#bbada0';
    const CELL_BG = 'rgba(238, 228, 218, 0.35)';
    const TEXT_DARK = '#776e65';
    const TEXT_LIGHT = '#f9f6f2';
    const HIGH_KEY = 'dsh.game2048.highScore';

    function easeOutQuad(t) {
      return 1 - (1 - t) * (1 - t);
    }
    function easeOutBack(t) {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    function loadHigh() {
      try {
        const v = Number(window.localStorage.getItem(HIGH_KEY));
        return Number.isFinite(v) && v > 0 ? v : 0;
      } catch {
        return 0;
      }
    }
    function saveHigh(value) {
      try {
        window.localStorage.setItem(HIGH_KEY, String(value));
      } catch {
        // Storage can be unavailable (private mode); the high score then
        // only lives for this session.
      }
    }

    // ------------------------------------------------------------------
    // Game object: owns the grid, score, phase and animation state. The
    // logic block above stays DOM-free; everything here only animates
    // and draws what the logic produced.
    // ------------------------------------------------------------------
    function createGame() {
      const game = {
        grid: emptyGrid(),
        score: 0,
        high: loadHigh(),
        phase: 'playing', // 'playing' | 'won' | 'over'
        won: false,
        keepGoing: false,
        ghosts: [], // consumed merge tiles still sliding
        floats: [], // "+value" popups
        rng: Math.random,
      };
      resetGame(game);
      return game;
    }

    function resetGame(game) {
      const state = newGameState(game.rng);
      game.grid = state.grid;
      game.score = 0;
      game.phase = 'playing';
      game.won = false;
      game.keepGoing = false;
      game.ghosts = [];
      game.floats = [];
      const now = performance.now();
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const tile = game.grid[r][c];
          if (tile) tile.spawnStart = now;
        }
      }
    }

    function doMove(game, dir) {
      if (game.phase !== 'playing') return;
      const res = applyMove(game.grid, dir, game.rng);
      if (!res.moved) return;
      const now = performance.now();

      game.score += res.scoreGained;
      if (game.score > game.high) {
        game.high = game.score;
        saveHigh(game.high);
      }

      // Sliding tiles: animate from the old cell; a fresh animation
      // cancels any pending pop or spawn on that tile.
      for (const m of res.moves) {
        m.tile.anim = { fromR: m.fromR, fromC: m.fromC, start: now };
        m.tile.popStart = null;
        m.tile.spawnStart = null;
      }
      // Merges: the kept tile pops once the slide finishes; the consumed
      // tile becomes a ghost that slides into it; a "+value" floats up.
      for (const merge of res.merges) {
        merge.tile.popStart = now + SLIDE_MS;
        game.ghosts.push({
          tile: merge.ghost.tile,
          fromR: merge.ghost.fromR,
          fromC: merge.ghost.fromC,
          toR: merge.ghost.toR,
          toC: merge.ghost.toC,
          start: now,
        });
        game.floats.push({
          value: merge.value,
          r: merge.r,
          c: merge.c,
          start: now,
        });
      }
      if (res.spawned) res.spawned.spawnStart = now + SLIDE_MS;

      if (!game.won && maxValue(game.grid) >= WIN_VALUE) {
        game.won = true;
        game.phase = 'won';
      } else if (!hasMoves(game.grid)) {
        game.phase = 'over';
      }
    }

    // Direction keys dismiss the win overlay and keep the game going;
    // the same keypress then performs the move.
    function handleDir(game, dir) {
      if (game.phase === 'won') {
        game.keepGoing = true;
        game.phase = 'playing';
      }
      if (game.phase !== 'playing') return;
      doMove(game, dir);
    }

    // ------------------------------------------------------------------
    // Drawing helpers.
    // ------------------------------------------------------------------
    function cellX(c) {
      return PAD + GAP + c * (CELL + GAP);
    }
    function cellY(r) {
      return BOARD_Y + GAP + r * (CELL + GAP);
    }

    function roundedRect(ctx, x, y, w, h, radius) {
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }

    function tileFill(value) {
      return TILE_COLORS[value] || SUPER_COLOR;
    }
    function tileTextColor(value) {
      return value >= 8 ? TEXT_LIGHT : TEXT_DARK;
    }
    function tileFontSize(value) {
      const digits = String(value).length;
      if (digits <= 1) return 46;
      if (digits === 2) return 42;
      if (digits === 3) return 34;
      if (digits === 4) return 28;
      return 22;
    }

    // One tile at a fractional cell position with a uniform scale.
    function drawTile(ctx, tile, r, c, scale) {
      if (scale <= 0) return;
      const size = CELL * scale;
      const off = (CELL - size) / 2;
      ctx.fillStyle = tileFill(tile.value);
      roundedRect(ctx, cellX(c) + off, cellY(r) + off, size, size, 6);
      ctx.fill();
      if (scale > 0.55) {
        ctx.fillStyle = tileTextColor(tile.value);
        ctx.font =
          '800 ' +
          Math.round(tileFontSize(tile.value) * Math.min(1, scale)) +
          'px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          String(tile.value),
          cellX(c) + CELL / 2,
          cellY(r) + CELL / 2 + 1,
        );
      }
    }

    // Interpolated cell position of a tile mid-slide.
    function tileRenderPos(tile, now) {
      let r = tile.r;
      let c = tile.c;
      if (tile.anim) {
        const p = (now - tile.anim.start) / SLIDE_MS;
        if (p < 1) {
          const e = easeOutQuad(Math.max(0, p));
          r = tile.anim.fromR + (tile.r - tile.anim.fromR) * e;
          c = tile.anim.fromC + (tile.c - tile.anim.fromC) * e;
        }
      }
      return { r, c };
    }

    // Uniform scale of a tile: spawn pop-in, merge pop, or resting.
    function tileScale(tile, now) {
      if (tile.spawnStart != null) {
        const p = (now - tile.spawnStart) / SPAWN_MS;
        if (p < 0) return 0; // waiting for the slide to finish
        if (p < 1) return Math.max(0, easeOutBack(p));
      }
      if (tile.popStart != null) {
        const p = (now - tile.popStart) / POP_MS;
        if (p >= 0 && p < 1) return 1 + 0.18 * Math.sin(Math.PI * p);
      }
      return 1;
    }

    function drawScoreBox(ctx, x, y, w, h, label, value) {
      ctx.fillStyle = BOARD_BG;
      roundedRect(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#eee4da';
      ctx.font = '700 13px Arial, sans-serif';
      ctx.fillText(label, x + w / 2, y + 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 24px Arial, sans-serif';
      ctx.fillText(String(value), x + w / 2, y + 42);
    }

    function drawTopBar(ctx, game) {
      ctx.fillStyle = TEXT_DARK;
      ctx.font = '800 44px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('2048', PAD + 2, PAD + TOP_H / 2 + 2);

      const boxW = 140;
      const boxH = 60;
      const boxY = PAD + (TOP_H - boxH) / 2;
      const x2 = VIEW_W - PAD - boxW;
      const x1 = x2 - GAP - boxW;
      drawScoreBox(ctx, x1, boxY, boxW, boxH, tk('score'), game.score);
      drawScoreBox(ctx, x2, boxY, boxW, boxH, tk('highScore'), game.high);
    }

    function drawOverlay(ctx, game) {
      if (game.phase !== 'won' && game.phase !== 'over') return;
      ctx.fillStyle = 'rgba(250, 248, 239, 0.82)';
      roundedRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 8);
      ctx.fill();
      const cx = PAD + BOARD / 2;
      let cy = BOARD_Y + BOARD / 2 - 30;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = game.phase === 'won' ? '#edc22e' : TEXT_DARK;
      ctx.font = '800 44px Arial, sans-serif';
      ctx.fillText(
        game.phase === 'won' ? tk('youWin') : tk('gameOver'),
        cx,
        cy,
      );
      const lines =
        game.phase === 'won'
          ? [
              touchUIFlag ? tk('keepGoingTouch') : tk('keepGoing'),
              touchUIFlag ? tk('restartTouch') : tk('restart'),
            ]
          : [touchUIFlag ? tk('restartTouch') : tk('restart')];
      ctx.fillStyle = TEXT_DARK;
      ctx.font = '600 16px Arial, sans-serif';
      cy += 42;
      for (const line of lines) {
        ctx.fillText(line, cx, cy);
        cy += 28;
      }
    }

    function drawFloat(ctx, float, now) {
      const p = Math.min(1, Math.max(0, (now - float.start) / FLOAT_MS));
      const x = cellX(float.c) + CELL / 2;
      const y = cellY(float.r) + CELL / 2 - 26 * easeOutQuad(p);
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = TEXT_DARK;
      ctx.font = '800 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+' + float.value, x, y);
      ctx.globalAlpha = 1;
    }

    function draw(ctx, game, now) {
      ctx.fillStyle = PAGE_BG;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      drawTopBar(ctx, game);

      ctx.fillStyle = BOARD_BG;
      roundedRect(ctx, PAD, BOARD_Y, BOARD, BOARD, 8);
      ctx.fill();

      ctx.fillStyle = CELL_BG;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          roundedRect(ctx, cellX(c), cellY(r), CELL, CELL, 6);
          ctx.fill();
        }
      }

      // Consumed merge tiles slide under the live tiles, then vanish.
      game.ghosts = game.ghosts.filter((ghost) => now - ghost.start < SLIDE_MS);
      for (const ghost of game.ghosts) {
        const p = Math.min(1, Math.max(0, (now - ghost.start) / SLIDE_MS));
        const e = easeOutQuad(p);
        drawTile(
          ctx,
          ghost.tile,
          ghost.fromR + (ghost.toR - ghost.fromR) * e,
          ghost.fromC + (ghost.toC - ghost.fromC) * e,
          1,
        );
      }

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const tile = game.grid[r][c];
          if (!tile) continue;
          const pos = tileRenderPos(tile, now);
          drawTile(ctx, tile, pos.r, pos.c, tileScale(tile, now));
        }
      }

      game.floats = game.floats.filter(
        (float) => now - float.start < FLOAT_MS,
      );
      for (const float of game.floats) drawFloat(ctx, float, now);

      drawOverlay(ctx, game);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: the classic 2048 tile grid.
    // ------------------------------------------------------------------
    function Game2048Icon(props) {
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
          stroke: 'rgba(237, 194, 46, 0.5)',
          strokeWidth: 2,
        }),
        // 2x2 grid of classic 2048 tiles.
        h('rect', { x: 12, y: 12, width: 18, height: 18, rx: 3, fill: '#eee4da' }),
        h('rect', { x: 34, y: 12, width: 18, height: 18, rx: 3, fill: '#f2b17e' }),
        h('rect', { x: 12, y: 34, width: 18, height: 18, rx: 3, fill: '#f67c5f' }),
        h('rect', { x: 34, y: 34, width: 18, height: 18, rx: 3, fill: '#edc22e' }),
      );
    }

    // ------------------------------------------------------------------
    // Panel component: header bar + letterboxed canvas.
    // ------------------------------------------------------------------
    function Game2048(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: only switches hint wording; the
      // pointer swipe/tap handlers below serve every device.
      const dev = useDeviceInfo();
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
          scale = Math.min(aw / VIEW_W, ah / VIEW_H);
          const cw = Math.max(1, Math.round(VIEW_W * scale));
          const ch = Math.max(1, Math.round(VIEW_H * scale));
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

        // Keyboard input: arrows / WASD slide, R restarts, Enter leaves
        // the win overlay or restarts after game over. All game keys are
        // preventDefault'ed so the page never scrolls while playing.
        const DIR_KEYS = {
          ArrowLeft: 'left',
          ArrowRight: 'right',
          ArrowUp: 'up',
          ArrowDown: 'down',
          KeyA: 'left',
          KeyD: 'right',
          KeyW: 'up',
          KeyS: 'down',
        };
        const GAME_KEYS = new Set([...Object.keys(DIR_KEYS), 'KeyR', 'Enter']);
        const onKeyDown = (e) => {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'KeyR') {
            if (!e.repeat) resetGame(g);
            return;
          }
          if (e.code === 'Enter') {
            if (e.repeat) return;
            if (g.phase === 'won') {
              g.keepGoing = true;
              g.phase = 'playing';
            } else if (g.phase === 'over') {
              resetGame(g);
            }
            return;
          }
          // Direction keys repeat: holding one keeps sliding.
          handleDir(g, DIR_KEYS[e.code]);
        };

        // Pointer input: swipes in the four canonical directions; a tap
        // stands in for Enter on touch screens.
        let pointerStart = null;
        const onPointerDown = (e) => {
          pointerStart = { x: e.clientX, y: e.clientY };
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // Capture can fail; the window-level up handler still fires.
          }
        };
        const onPointerUp = (e) => {
          const start = pointerStart;
          pointerStart = null;
          if (!start) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          const ax = Math.abs(dx);
          const ay = Math.abs(dy);
          if (Math.max(ax, ay) < 24) {
            if (g.phase === 'won') {
              g.keepGoing = true;
              g.phase = 'playing';
            } else if (g.phase === 'over') {
              resetGame(g);
            }
            return;
          }
          const dir =
            ax > ay ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
          handleDir(g, dir);
        };
        const onPointerCancel = () => {
          pointerStart = null;
        };

        // Rendering happens once per animation frame; the logic block is
        // purely event-driven, so the loop only interpolates animations.
        let raf = 0;
        const loop = (now) => {
          raf = requestAnimationFrame(loop);
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g, now);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        if (vw === 0) {
          // Panel not laid out yet; a fallback keeps the first frames
          // sane until the observer fires.
          vw = 480;
          vh = 560;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerCancel);
        };
      }, []);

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
            t(dev.touchUI ? 'controlsTouch' : 'controls'),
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
              background: '#faf8ef',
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
          '2048: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 27,
              locale: NS,
              label: () => t('panel.label'),
            },
            Game2048Icon,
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
            Game2048,
          ),
        );
      },
    };
  },
});