// Word Search — a client panel plugin: a canvas letter-grid word hunt
// presented as a native Harness Web UI panel. Everything (grid generation,
// game loop, rendering, input) runs in the browser; the host side of this
// bundle is a stub. Left-nav entry (sidebar.panellist, order 63) plus a
// main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/word-search',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'word-search.panel';
    const PANEL_ID = 'word-search';

    // Locale dictionaries for the built-in locales. The browser locale
    // package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Word Search',
        title: 'Word Search',
        controls: 'Drag or arrows + Space: pick a straight line · Enter/Space: start',
        controlsTouch: 'Drag or arrows + Space: pick a straight line · Tap to start',
        level: 'LEVEL',
        time: 'TIME',
        found: 'FOUND',
        youWin: 'YOU WIN!',
        gameOver: 'TIME UP!',
        pressStart: 'PRESS ENTER TO CONTINUE',
        pressStartTouch: 'TAP TO CONTINUE',
      },

      zh: {
        'panel.label': '单词搜索',
        title: '单词搜索',
        controls: '拖拽或方向键 + 空格：选择直线 · 回车/空格：开始',
        controlsTouch: '拖拽或方向键 + 空格：选择直线 · 点击开始',
        level: '关卡',
        time: '时间',
        found: '已找到',
        youWin: '过关！',
        gameOver: '时间到！',
        pressStart: '按回车键继续',
        pressStartTouch: '点击继续',
      },
    };

    // ------------------------------------------------------------------
    // Touch support: drag-to-select letters and tap-anywhere
    // overlays are pointer-native. The wave adds one multi-touch
    // guard: only the finger that started the selection steers it
    // (g.selectPid); a second finger's press/move/up/cancel is
    // ignored until the first lifts. Plus wording variants.
    // Auto-detected via ontouchstart / maxTouchPoints /
    // (pointer: coarse), re-checked on resize / orientation /
    // pointer changes.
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

    // Locale translate; bound in apply(). Falls back to the key itself.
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

    // Logical canvas size; the panel scales it to fit its wrapper.
    const W = 640;
    const H = 740;
    const HUD_H = 44;
    const GRID_MAX_W = 560;
    const STEP = 1000 / 60;
    const TIME_CAP_MS = 5 * 60 * 1000;

    // Six themed word banks (6-9 words each, 4-9 uppercase A-Z letters).
    const BANKS = [
      ['TIGER', 'HORSE', 'MOUSE', 'WHALE', 'EAGLE', 'SNAKE', 'PANDA', 'ZEBRA'],
      ['BREAD', 'CHEESE', 'BANANA', 'NOODLE', 'TOMATO', 'POTATO', 'COOKIE'],
      ['PURPLE', 'YELLOW', 'ORANGE', 'SILVER', 'INDIGO', 'MAROON', 'VIOLET'],
      ['SOCCER', 'TENNIS', 'HOCKEY', 'BOXING', 'SKIING', 'RUGBY', 'ROWING'],
      ['FOREST', 'RIVER', 'CANYON', 'MEADOW', 'ISLAND', 'GLACIER', 'SUNSET'],
      ['ROCKET', 'PLANET', 'COMET', 'GALAXY', 'ORBIT', 'NEBULA', 'SATURN'],
    ];

    // All eight straight-line directions, used by the accidental-word scan.
    const ALL_DIRS = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];

    const GAME_KEYS = new Set([
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter',
    ]);

    const ARROW_DIRS = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };

    // ------------------------------------------------------------------
    // Level generation
    // ------------------------------------------------------------------

    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
      return arr;
    }

    function sizeForLevel(level) {
      if (level <= 2) return 9;
      if (level <= 4) return 11;
      return 13;
    }

    // Levels 1-2: horizontal + vertical only. 3-4: add both diagonals.
    // 5+: add every reversed direction.
    function dirsForLevel(level) {
      if (level <= 2) return [[1, 0], [0, 1]];
      if (level <= 4) return [[1, 0], [0, 1], [1, 1], [-1, 1]];
      return ALL_DIRS.slice();
    }

    function tryPlaceWords(size, words, dirs) {
      const grid = [];
      for (let r = 0; r < size; r++) grid.push(new Array(size).fill(null));
      const placements = {};
      const order = words.slice().sort((a, b) => b.length - a.length);
      for (const word of order) {
        let placed = false;
        for (let attempt = 0; attempt < 300 && !placed; attempt++) {
          const dir = dirs[Math.floor(Math.random() * dirs.length)];
          const dx = dir[0];
          const dy = dir[1];
          const len = word.length;
          const minR = Math.max(0, -dy * (len - 1));
          const maxR = Math.min(size - 1, size - 1 - dy * (len - 1));
          const minC = Math.max(0, -dx * (len - 1));
          const maxC = Math.min(size - 1, size - 1 - dx * (len - 1));
          if (minR > maxR || minC > maxC) continue;
          const r0 = minR + Math.floor(Math.random() * (maxR - minR + 1));
          const c0 = minC + Math.floor(Math.random() * (maxC - minC + 1));
          let ok = true;
          for (let i = 0; i < len; i++) {
            const v = grid[r0 + dy * i][c0 + dx * i];
            if (v !== null && v !== word[i]) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
          const cells = [];
          for (let i = 0; i < len; i++) {
            const r = r0 + dy * i;
            const c = c0 + dx * i;
            grid[r][c] = word[i];
            cells.push({ r, c });
          }
          placements[word] = cells;
          placed = true;
        }
        if (!placed) return null;
      }
      return { grid, placements };
    }

    // Filler letters weighted by the letters actually used by the words.
    function letterPool(words) {
      const counts = {};
      for (const w of words) {
        for (const ch of w) counts[ch] = (counts[ch] || 0) + 1;
      }
      const pool = [];
      for (const ch in counts) {
        for (let i = 0; i < counts[ch]; i++) pool.push(ch);
      }
      if (!pool.length) pool.push('E');
      return pool;
    }

    function fillGrid(grid, size, pool, fillerMask) {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (grid[r][c] === null) {
            grid[r][c] = pool[Math.floor(Math.random() * pool.length)];
            fillerMask[r][c] = true;
          }
        }
      }
    }

    function occurrencesOf(grid, size, word) {
      const res = [];
      const len = word.length;
      for (const dir of ALL_DIRS) {
        const dx = dir[0];
        const dy = dir[1];
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            const er = r + dy * (len - 1);
            const ec = c + dx * (len - 1);
            if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
            let ok = true;
            for (let i = 0; i < len; i++) {
              if (grid[r + dy * i][c + dx * i] !== word[i]) {
                ok = false;
                break;
              }
            }
            if (!ok) continue;
            const cells = [];
            for (let i = 0; i < len; i++) {
              cells.push({ r: r + dy * i, c: c + dx * i });
            }
            res.push(cells);
          }
        }
      }
      return res;
    }

    function keyOf(cells) {
      return cells
        .map((p) => p.r + ',' + p.c)
        .sort()
        .join('|');
    }

    // Reshuffle filler cells wherever a list word shows up somewhere other
    // than its own placement, so every word has exactly one home.
    function fixAccidentalWords(grid, size, words, placements, pool, fillerMask) {
      for (let pass = 0; pass < 24; pass++) {
        let dirty = false;
        for (const word of words) {
          const main = keyOf(placements[word]);
          for (const occ of occurrencesOf(grid, size, word)) {
            if (keyOf(occ) === main) continue;
            for (const p of occ) {
              if (fillerMask[p.r][p.c]) {
                grid[p.r][p.c] = pool[Math.floor(Math.random() * pool.length)];
                dirty = true;
              }
            }
          }
        }
        if (!dirty) break;
      }
    }

    function generateLevel(level) {
      const size = sizeForLevel(level);
      const dirs = dirsForLevel(level);
      let list = BANKS[(level - 1) % BANKS.length].slice();
      // Past level 6 the banks repeat, shuffled for variety.
      if (level > BANKS.length) shuffle(list);
      let attempt = list;
      let result = null;
      for (let round = 0; round < 60 && !result; round++) {
        result = tryPlaceWords(size, attempt, dirs);
        if (!result && attempt.length > 3) {
          // Stuck: shrink the level by dropping the longest word.
          let li = 0;
          for (let i = 1; i < attempt.length; i++) {
            if (attempt[i].length > attempt[li].length) li = i;
          }
          attempt = attempt.filter((_, i) => i !== li);
        }
      }
      if (!result) {
        // Practically unreachable fallback: a letter-only grid ends the
        // level on the time cap instead of hanging generation.
        const grid = [];
        for (let r = 0; r < size; r++) grid.push(new Array(size).fill(null));
        const pool = letterPool(attempt);
        const fillerMask = [];
        for (let r = 0; r < size; r++) fillerMask.push(new Array(size).fill(false));
        fillGrid(grid, size, pool, fillerMask);
        return { size, grid, words: [], placements: {} };
      }
      const pool = letterPool(attempt);
      const fillerMask = [];
      for (let r = 0; r < size; r++) fillerMask.push(new Array(size).fill(false));
      fillGrid(result.grid, size, pool, fillerMask);
      fixAccidentalWords(result.grid, size, attempt, result.placements, pool, fillerMask);
      return { size, grid: result.grid, words: attempt, placements: result.placements };
    }

    // ------------------------------------------------------------------
    // Game state
    // ------------------------------------------------------------------

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function loadLevel(g, level) {
      const data = generateLevel(level);
      g.level = level;
      g.size = data.size;
      g.grid = data.grid;
      g.words = data.words;
      g.placements = data.placements;
      g.found = {};
      g.foundIdx = {};
      g.foundOrder = [];
      g.timeMs = 0;
      g.selecting = false;
      g.anchor = null;
      g.selCells = [];
      g.selectPid = null;
      g.popups = [];
      g.flash = null;
      g.cursor = { r: 0, c: 0 };
      const cell = Math.floor(GRID_MAX_W / data.size);
      g.cell = cell;
      g.gridX = Math.floor((W - cell * data.size) / 2);
      g.gridY = HUD_H + 14;
    }

    function createGame() {
      const g = {
        state: 'menu', // menu | playing | win | gameover
        frame: 0,
        pressed: { start: false },
        popups: [],
      };
      loadLevel(g, 1);
      return g;
    }

    function startLevel(g, level) {
      loadLevel(g, level);
      g.state = 'playing';
    }

    function foundCount(g) {
      return g.foundOrder.length;
    }

    // ------------------------------------------------------------------
    // Selection
    // ------------------------------------------------------------------

    function cellAt(g, x, y) {
      const c = Math.floor((x - g.gridX) / g.cell);
      const r = Math.floor((y - g.gridY) / g.cell);
      if (r < 0 || c < 0 || r >= g.size || c >= g.size) return null;
      return { r, c };
    }

    // Cells of the straight line a→b, or null when a→b is not straight.
    function lineCells(a, b) {
      const dr = b.r - a.r;
      const dc = b.c - a.c;
      if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
      const sr = Math.sign(dr);
      const sc = Math.sign(dc);
      const len = Math.max(Math.abs(dr), Math.abs(dc));
      const cells = [];
      for (let i = 0; i <= len; i++) cells.push({ r: a.r + sr * i, c: a.c + sc * i });
      return cells;
    }

    function selectionString(g, cells) {
      let s = '';
      for (const p of cells) s += g.grid[p.r][p.c];
      return s;
    }

    function validateSelection(g) {
      const cells = g.selCells;
      g.selecting = false;
      g.anchor = null;
      g.selCells = [];
      g.selectPid = null;
      if (!cells || cells.length < 2) return;
      const s = selectionString(g, cells);
      const rev = s.split('').reverse().join('');
      let hit = null;
      for (const w of g.words) {
        if (g.found[w]) continue;
        if (w === s || w === rev) {
          hit = w;
          break;
        }
      }
      if (hit) {
        g.found[hit] = true;
        g.foundIdx[hit] = g.foundOrder.length;
        g.foundOrder.push(hit);
        const mid = cells[Math.floor(cells.length / 2)];
        g.popups.push({
          x: g.gridX + (mid.c + 0.5) * g.cell,
          y: g.gridY + mid.r * g.cell,
          text: hit,
          t: 70,
          max: 70,
        });
        if (g.foundOrder.length === g.words.length) {
          g.state = 'win';
        }
      } else {
        g.flash = { cells: cells.slice(), t: 18, max: 18 };
      }
    }

    // ------------------------------------------------------------------
    // Update
    // ------------------------------------------------------------------

    function update(g) {
      g.frame++;
      if (g.flash) {
        g.flash.t--;
        if (g.flash.t <= 0) g.flash = null;
      }
      for (const p of g.popups) p.t--;
      g.popups = g.popups.filter((p) => p.t > 0);

      if (g.state === 'playing') {
        g.timeMs += STEP;
        if (g.timeMs >= TIME_CAP_MS) {
          g.timeMs = TIME_CAP_MS;
          g.state = 'gameover';
          g.selecting = false;
          g.anchor = null;
          g.selCells = [];
        }
      } else if (g.pressed.start) {
        if (g.state === 'menu') startLevel(g, 1);
        else if (g.state === 'win') startLevel(g, g.level + 1);
        else if (g.state === 'gameover') startLevel(g, g.level);
      }
      g.pressed.start = false;
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------

    function rrect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function fmtTime(ms) {
      const s = Math.floor(ms / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return mm + ':' + ss;
    }

    function foundHue(i) {
      return (i * 137 + 200) % 360;
    }

    function foundFill(i, alpha) {
      return 'hsla(' + foundHue(i) + ', 75%, 60%, ' + alpha + ')';
    }

    function drawHUD(ctx, g) {
      ctx.fillStyle = '#0a0f1e';
      ctx.fillRect(0, 0, W, HUD_H);
      ctx.strokeStyle = 'rgba(126, 200, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(W, HUD_H - 0.5);
      ctx.stroke();

      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#7ec8ff';
      ctx.textAlign = 'left';
      ctx.fillText(tk('level') + ' ' + g.level, 14, HUD_H / 2);
      ctx.fillStyle = '#ffd23e';
      ctx.textAlign = 'center';
      ctx.fillText(tk('time') + ' ' + fmtTime(g.timeMs), W / 2, HUD_H / 2);
      ctx.fillStyle = '#8bff5e';
      ctx.textAlign = 'right';
      ctx.fillText(
        tk('found') + ' ' + foundCount(g) + '/' + g.words.length,
        W - 14,
        HUD_H / 2,
      );
    }

    function drawBoard(ctx, g) {
      const pad = 2;
      const radius = Math.max(3, Math.floor(g.cell * 0.14));
      const fontSize = Math.floor(g.cell * 0.5);
      ctx.font = 'bold ' + fontSize + 'px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < g.size; r++) {
        for (let c = 0; c < g.size; c++) {
          const x = g.gridX + c * g.cell;
          const y = g.gridY + r * g.cell;
          ctx.fillStyle = '#e6ebf7';
          rrect(ctx, x + pad, y + pad, g.cell - pad * 2, g.cell - pad * 2, radius);
          ctx.fill();
          ctx.fillStyle = '#1b2334';
          ctx.fillText(g.grid[r][c], x + g.cell / 2, y + g.cell / 2 + 1);
        }
      }

      // Permanent colored highlights for found words.
      for (const word of g.words) {
        if (!g.found[word]) continue;
        ctx.fillStyle = foundFill(g.foundIdx[word], 0.5);
        const pl = g.placements[word] || [];
        for (const p of pl) {
          const x = g.gridX + p.c * g.cell;
          const y = g.gridY + p.r * g.cell;
          rrect(ctx, x + pad, y + pad, g.cell - pad * 2, g.cell - pad * 2, radius);
          ctx.fill();
        }
      }

      // Translucent amber band over the candidate selection line.
      if (g.selCells && g.selCells.length) {
        ctx.fillStyle = 'rgba(255, 190, 60, 0.4)';
        for (const p of g.selCells) {
          const x = g.gridX + p.c * g.cell;
          const y = g.gridY + p.r * g.cell;
          rrect(ctx, x + pad, y + pad, g.cell - pad * 2, g.cell - pad * 2, radius);
          ctx.fill();
        }
      }

      // Red flash on a wrong selection.
      if (g.flash) {
        const a = (g.flash.t / g.flash.max) * 0.5;
        ctx.fillStyle = 'rgba(255, 80, 90, ' + a.toFixed(3) + ')';
        for (const p of g.flash.cells) {
          const x = g.gridX + p.c * g.cell;
          const y = g.gridY + p.r * g.cell;
          rrect(ctx, x + pad, y + pad, g.cell - pad * 2, g.cell - pad * 2, radius);
          ctx.fill();
        }
      }

      // Keyboard cursor outline.
      if (g.state === 'playing') {
        const x = g.gridX + g.cursor.c * g.cell;
        const y = g.gridY + g.cursor.r * g.cell;
        ctx.strokeStyle = '#3f8cff';
        ctx.lineWidth = 2;
        rrect(ctx, x + 1, y + 1, g.cell - 2, g.cell - 2, radius);
        ctx.stroke();
      }
    }

    function drawWordList(ctx, g) {
      const boardW = g.size * g.cell;
      let y = g.gridY + boardW + 26;
      const rowH = 24;
      const gap = 24;
      ctx.font = 'bold 14px "Courier New", monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      let x = g.gridX;
      for (const word of g.words) {
        const tw = ctx.measureText(word).width;
        if (x > g.gridX && x + tw > g.gridX + boardW) {
          x = g.gridX;
          y += rowH;
        }
        const found = !!g.found[word];
        ctx.fillStyle = found ? foundFill(g.foundIdx[word], 1) : '#8b93a8';
        ctx.fillText(word, x, y);
        if (found) {
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + tw, y);
          ctx.stroke();
        }
        x += tw + gap;
      }
    }

    function drawPopups(ctx, g) {
      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of g.popups) {
        const a = p.t / p.max;
        const rise = (1 - a) * 26;
        ctx.fillStyle = 'rgba(255, 210, 62, ' + a.toFixed(3) + ')';
        ctx.fillText(p.text, p.x, p.y - rise);
      }
    }

    function overlayPanel(ctx) {
      ctx.fillStyle = 'rgba(8, 12, 24, 0.82)';
      ctx.fillRect(0, 0, W, H);
    }

    function blinkingPressStart(ctx, g) {
      if (Math.floor(g.frame / 30) % 2 === 0) return;
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        touchUIFlag ? tk('pressStartTouch') : tk('pressStart'),
        W / 2,
        H / 2 + 90,
      );
    }

    function drawMenu(ctx, g) {
      overlayPanel(ctx);
      ctx.fillStyle = '#e6ebf7';
      ctx.font = 'bold 34px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tk('title'), W / 2, H / 2 - 60);
      ctx.fillStyle = '#8b93a8';
      ctx.font = '14px "Courier New", monospace';
      ctx.fillText(
        touchUIFlag ? tk('controlsTouch') : tk('controls'),
        W / 2,
        H / 2,
      );
      blinkingPressStart(ctx, g);
    }

    function drawWin(ctx, g) {
      overlayPanel(ctx);
      ctx.fillStyle = '#8bff5e';
      ctx.font = 'bold 34px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tk('youWin'), W / 2, H / 2 - 60);
      ctx.fillStyle = '#e6ebf7';
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillText(
        tk('level') + ' ' + g.level + '   ' + tk('time') + ' ' + fmtTime(g.timeMs),
        W / 2,
        H / 2,
      );
      blinkingPressStart(ctx, g);
    }

    function drawGameOver(ctx, g) {
      overlayPanel(ctx);
      ctx.fillStyle = '#ff5555';
      ctx.font = 'bold 34px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tk('gameOver'), W / 2, H / 2 - 60);
      ctx.fillStyle = '#e6ebf7';
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillText(
        tk('found') + ' ' + foundCount(g) + '/' + g.words.length,
        W / 2,
        H / 2,
      );
      blinkingPressStart(ctx, g);
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#131a2c';
      ctx.fillRect(0, 0, W, H);
      drawHUD(ctx, g);
      drawBoard(ctx, g);
      drawWordList(ctx, g);
      drawPopups(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'win') drawWin(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon
    // ------------------------------------------------------------------

    function WordSearchIcon(props) {
      const size = props && props.size ? props.size : 24;
      const tiles = [];
      for (let ry = 0; ry < 4; ry++) {
        for (let cx = 0; cx < 4; cx++) {
          tiles.push(
            h('rect', {
              key: 't' + ry + '-' + cx,
              x: 12 + cx * 11,
              y: 12 + ry * 11,
              width: 9,
              height: 9,
              rx: 2,
              fill: '#2a3550',
            }),
          );
        }
      }
      const letters = [];
      const glyphs = ['W', 'O', 'R', 'D'];
      for (let i = 0; i < 4; i++) {
        letters.push(
          h(
            'text',
            {
              key: 'l' + i,
              x: 16.5 + i * 11,
              y: 19 + i * 11,
              fill: '#cdd7ee',
              fontFamily: 'monospace',
              fontSize: 8,
              fontWeight: 'bold',
              textAnchor: 'middle',
            },
            glyphs[i],
          ),
        );
      }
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
          stroke: 'rgba(126, 200, 255, 0.4)',
          strokeWidth: 2,
        }),
        tiles,
        h('polygon', {
          points: '9,15 15,9 55,49 49,55',
          fill: 'rgba(255, 190, 60, 0.35)',
        }),
        letters,
      );
    }

    // ------------------------------------------------------------------
    // Panel component
    // ------------------------------------------------------------------

    function WordSearchGame() {
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection: wording variants + the
      // one-finger-at-a-time selection guard (input model
      // unchanged).
      const dev = useDeviceInfo(wrapRef);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const wrap = wrapRef.current;
        const canvas = canvasRef.current;
        if (!wrap || !canvas) return undefined;

        const g = createGame();
        const ctx = canvas.getContext('2d');
        let scale = 1;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        let raf = 0;
        let last = performance.now();
        let acc = 0;

        const resize = () => {
          const rect = wrap.getBoundingClientRect();
          const vw = rect.width > 0 ? rect.width : W;
          const vh = rect.height > 0 ? rect.height : H;
          scale = Math.min(vw / W, vh / H);
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.round(W * scale * dpr));
          canvas.height = Math.max(1, Math.round(H * scale * dpr));
          canvas.style.width = W * scale + 'px';
          canvas.style.height = H * scale + 'px';
        };

        const frame = (now) => {
          raf = requestAnimationFrame(frame);
          acc += Math.min(now - last, 250);
          last = now;
          while (acc >= STEP) {
            update(g);
            acc -= STEP;
          }
          ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
          draw(ctx, g);
        };

        const ro = new ResizeObserver(resize);
        ro.observe(wrap);
        resize();
        raf = requestAnimationFrame(frame);

        const toLocal = (e) => {
          const rect = canvas.getBoundingClientRect();
          return {
            x: ((e.clientX - rect.left) / rect.width) * W,
            y: ((e.clientY - rect.top) / rect.height) * H,
          };
        };

        const onPointerDown = (e) => {
          e.preventDefault();
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          const p = toLocal(e);
          const cellPos = cellAt(g, p.x, p.y);
          if (!cellPos) return;
          if (g.selecting) return;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            /* capture is best-effort */
          }
          g.selecting = true;
          g.anchor = cellPos;
          g.selCells = [cellPos];
          g.cursor = cellPos;
          // One finger steers a selection at a time: while a
          // selection is active, additional presses are ignored
          // (multi-touch safe).
          g.selectPid = e.pointerId;
        };

        const onPointerMove = (e) => {
          if (!g.selecting || !g.anchor || e.pointerId !== g.selectPid) return;
          e.preventDefault();
          const p = toLocal(e);
          const cellPos = cellAt(g, p.x, p.y);
          if (!cellPos) return;
          g.cursor = cellPos;
          const line = lineCells(g.anchor, cellPos);
          if (line) g.selCells = line;
        };

        const onPointerUp = (e) => {
          if (!g.selecting || e.pointerId !== g.selectPid) return;
          e.preventDefault();
          validateSelection(g);
          g.selectPid = null;
        };

        const onPointerCancel = (e) => {
          if (e && e.pointerId !== undefined && e.pointerId !== g.selectPid) {
            return;
          }
          g.selecting = false;
          g.anchor = null;
          g.selCells = [];
          g.selectPid = null;
        };

        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.repeat) return;
          if (g.state !== 'playing') {
            g.pressed.start = true;
            return;
          }
          const dir = ARROW_DIRS[e.code];
          if (dir) {
            const nr = clamp(g.cursor.r + dir[0], 0, g.size - 1);
            const nc = clamp(g.cursor.c + dir[1], 0, g.size - 1);
            g.cursor = { r: nr, c: nc };
            if (g.selecting && g.anchor) {
              const line = lineCells(g.anchor, g.cursor);
              if (line) g.selCells = line;
            }
          } else if (e.code === 'Space') {
            if (g.selecting) {
              validateSelection(g);
            } else {
              g.selecting = true;
              g.anchor = { r: g.cursor.r, c: g.cursor.c };
              g.selCells = [g.cursor];
            }
          }
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerCancel);
        window.addEventListener('keydown', onKeyDown);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerCancel);
          window.removeEventListener('keydown', onKeyDown);
        };
      }, []);

      return h(
        'div',
        {
          ref: wrapRef,
          style: {
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0d1220',
            gap: 10,
            padding: 12,
            boxSizing: 'border-box',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              gap: 14,
              flexWrap: 'wrap',
              justifyContent: 'center',
            },
          },
          h(
            'span',
            {
              style: {
                color: '#e6ebf7',
                font: 'bold 17px system-ui, sans-serif',
                letterSpacing: 1,
              },
            },
            tk('panel.label'),
          ),
          h(
            'span',
            {
              style: { color: '#8b93a8', font: '12px system-ui, sans-serif' },
            },
            touchUIFlag ? tk('controlsTouch') : tk('controls'),
          ),
        ),
        h('canvas', {
          ref: canvasRef,
          role: 'img',
          'aria-label': tk('title'),
          style: {
            touchAction: 'none',
            borderRadius: 4,
            background: '#131a2c',
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry
    // ------------------------------------------------------------------

    return {
      name: 'word-search',
      inject: ['locale', 'slots'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'word-search: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 63,
              locale: NS,
              label: () => t('panel.label'),
            },
            WordSearchIcon,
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
            WordSearchGame,
          ),
        );
      },
    };
  },
});