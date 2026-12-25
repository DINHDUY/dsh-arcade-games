// Donkey Kong — a client panel plugin: a canvas arcade tribute presented
// as a native Harness Web UI panel. Everything (physics, rendering, input)
// runs in the browser; the host side of this bundle is a stub. Left-nav
// entry (sidebar.panellist, order 22) plus a main-area panel page.
window.__ModuleLoader__.load({
  id: '@local/donkey-kong',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const NS = 'donkeyKong.panel';
    const PANEL_ID = 'donkey-kong';

    // Locale dictionaries for all eight built-in locales. The browser
    // locale package falls back to `en` when a translation is missing.
    const DICTS = {
      en: {
        'panel.label': 'Donkey Kong',
        title: 'Donkey Kong',
        controls:
          'Move: arrows / WASD · Jump: Space or Up · Climb: Up / Down on a ladder',
        'controlsTouch': 'Move: D-pad · Jump: JUMP · Tap screen to start',
        'pressStartTouch': 'TAP TO START',
        'playAgainTouch': 'TAP TO PLAY AGAIN',
        'jumpBtn': 'JUMP',
        'startBtn': 'START',
        score: 'SCORE',
        level: 'LV',
        pressStart: 'PRESS ENTER TO START',
        gameOver: 'GAME OVER',
        playAgain: 'PRESS ENTER TO PLAY AGAIN',
        levelClear: 'LEVEL CLEAR',
        bonus: 'BONUS +1000',
      },
      zh: {
        'panel.label': '大金刚',
        title: '大金刚',
        controls: '移动：方向键 / WASD · 跳跃：空格 或 上 · 爬梯：梯子上按 上 / 下',
        'controlsTouch': '移动：方向盘 · 跳跃：JUMP · 点击屏幕开始',
        'pressStartTouch': '点击开始',
        'playAgainTouch': '点击再来一局',
        'jumpBtn': '跳跃',
        'startBtn': '开始',
        score: '分数',
        level: '关卡',
        pressStart: '按 回车 开始',
        gameOver: '游戏结束',
        playAgain: '按 回车 再来一局',
        levelClear: '过关！',
        bonus: '奖励 +1000',
      },
      ja: {
        'panel.label': 'ドンキーコング',
        title: 'ドンキーコング',
        controls:
          '移動：矢印キー / WASD · ジャンプ：スペース または 上 · はしご：はしご上で 上 / 下',
        'controlsTouch': '移動：十字キー · ジャンプ：JUMP · タップでスタート',
        'pressStartTouch': 'タップでスタート',
        'playAgainTouch': 'タップでもう一度',
        'jumpBtn': 'ジャンプ',
        'startBtn': 'スタート',
        score: 'スコア',
        level: 'レベル',
        pressStart: 'ENTERキーでスタート',
        gameOver: 'ゲームオーバー',
        playAgain: 'ENTERキーでもう一度',
        levelClear: 'レベルクリア！',
        bonus: 'ボーナス +1000',
      },
      es: {
        'panel.label': 'Donkey Kong',
        title: 'Donkey Kong',
        controls:
          'Mover: flechas / WASD · Saltar: Espacio o Arriba · Subir: Arriba / Abajo en una escalera',
        'controlsTouch': 'Mover: cruceta · Saltar: JUMP · Toca la pantalla para empezar',
        'pressStartTouch': 'TOCA PARA EMPEZAR',
        'playAgainTouch': 'TOCA PARA JUGAR DE NUEVO',
        'jumpBtn': 'SALTAR',
        'startBtn': 'INICIO',
        score: 'PUNTOS',
        level: 'NIV',
        pressStart: 'PULSA ENTER PARA EMPEZAR',
        gameOver: 'FIN DEL JUEGO',
        playAgain: 'PULSA ENTER PARA JUGAR DE NUEVO',
        levelClear: 'NIVEL SUPERADO',
        bonus: 'BONUS +1000',
      },
      fr: {
        'panel.label': 'Donkey Kong',
        title: 'Donkey Kong',
        controls:
          'Déplacer : flèches / WASD · Sauter : Espace ou Haut · Grimper : Haut / Bas sur une échelle',
        'controlsTouch': 'Bouger : pavé directionnel · Sauter : JUMP · Appuyez pour commencer',
        'pressStartTouch': 'APPUYEZ POUR COMMENCER',
        'playAgainTouch': 'APPUYEZ POUR REJOUER',
        'jumpBtn': 'SAUTER',
        'startBtn': 'DÉMARRER',
        score: 'SCORE',
        level: 'NIV',
        pressStart: 'APPUYEZ SUR ENTRÉE POUR COMMENCER',
        gameOver: 'FIN DE PARTIE',
        playAgain: 'APPUYEZ SUR ENTRÉE POUR REJOUER',
        levelClear: 'NIVEAU TERMINÉ',
        bonus: 'BONUS +1000',
      },
      de: {
        'panel.label': 'Donkey Kong',
        title: 'Donkey Kong',
        controls:
          'Bewegen: Pfeiltasten / WASD · Springen: Leertaste oder Hoch · Klettern: Hoch / Runter auf einer Leiter',
        'controlsTouch': 'Bewegen: D-Pad · Springen: JUMP · Tippen zum Starten',
        'pressStartTouch': 'ZUM STARTEN TIPPEN',
        'playAgainTouch': 'ZUM NEUSTART TIPPEN',
        'jumpBtn': 'SPRUNG',
        'startBtn': 'START',
        score: 'PUNKTE',
        level: 'LEVEL',
        pressStart: 'DRÜCKE ENTER ZUM STARTEN',
        gameOver: 'GAME OVER',
        playAgain: 'DRÜCKE ENTER FÜR NEUE RUNDE',
        levelClear: 'LEVEL SCHAFFEN',
        bonus: 'BONUS +1000',
      },
      ru: {
        'panel.label': 'Donkey Kong',
        title: 'Donkey Kong',
        controls:
          'Движение: стрелки / WASD · Прыжок: пробел или вверх · Лестница: вверх / вниз на лестнице',
        'controlsTouch': 'Движение: крестовина · Прыжок: JUMP · Коснитесь экрана для старта',
        'pressStartTouch': 'КОСНИТЕСЬ ДЛЯ СТАРТА',
        'playAgainTouch': 'КОСНИТЕСЬ, ЧТОБЫ ИГРАТЬ СНОВА',
        'jumpBtn': 'ПРЫЖОК',
        'startBtn': 'СТАРТ',
        score: 'ОЧКИ',
        level: 'УР.',
        pressStart: 'НАЖМИТЕ ENTER, ЧТОБЫ НАЧАТЬ',
        gameOver: 'ИГРА ОКОНЧЕНА',
        playAgain: 'НАЖМИТЕ ENTER, ЧТОБЫ ИГРАТЬ СНОВА',
        levelClear: 'УРОВЕНЬ ПРОЙДЕН',
        bonus: 'БОНУС +1000',
      },
      pt: {
        'panel.label': 'Donkey Kong',
        title: 'Donkey Kong',
        controls:
          'Mover: setas / WASD · Pular: Espaço ou Cima · Subir: Cima / Baixo numa escada',
        'controlsTouch': 'Mover: direcional · Pular: JUMP · Toque na tela para começar',
        'pressStartTouch': 'TOQUE PARA COMEÇAR',
        'playAgainTouch': 'TOQUE PARA JUGAR DE NOVO',
        'jumpBtn': 'PULAR',
        'startBtn': 'INÍCIO',
        score: 'PONTOS',
        level: 'NV',
        pressStart: 'PREMA ENTER PARA COMEÇAR',
        gameOver: 'FIM DE JOGO',
        playAgain: 'PREMA ENTER PARA JOGAR DE NOVO',
        levelClear: 'NÍVEL CONCLUÍDO',
        bonus: 'BÔNUS +1000',
      },
    };

    // Locale translate; bound in apply(). Falls back to the key itself.
    // ------------------------------------------------------------------
    // Touch support: auto-detect touch devices (phones / tablets). On
    // touch devices an on-screen D-pad + JUMP/START controls appear and
    // tapping the canvas acts like Enter; keyboard input (arrows / WASD /
    // Space / Enter) always stays active. Re-checks on resize /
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
      const [info, setInfo] = useState(readDeviceInfo(null));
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
    // Mirrors the mounted game's touch detection for the module-level
    // draw functions (same pattern as T).
    let touchUIFlag = false;
    function tk(key) {
      try {
        return T(key);
      } catch {
        return key;
      }
    }

    // ------------------------------------------------------------------
    // Stage geometry. Logical canvas is 224x288 (arcade proportions).
    // Girders slope alternately; barrels roll downhill. The bottom
    // girder is flat and sends barrels LEFT, toward the player's start.
    // ------------------------------------------------------------------
    const W = 224;
    const H = 288;
    const GIRDERS = [
      { x1: 0, y1: 276, x2: 224, y2: 276, dir: -1 },
      { x1: 0, y1: 232, x2: 224, y2: 240 },
      { x1: 0, y1: 188, x2: 224, y2: 180 },
      { x1: 0, y1: 144, x2: 224, y2: 152 },
      { x1: 0, y1: 100, x2: 224, y2: 92 },
      { x1: 0, y1: 56, x2: 112, y2: 56, dir: 1 },
      { x1: 140, y1: 40, x2: 224, y2: 40, dir: 1 },
    ];
    const gy = (G, x) => G.y1 + ((G.y2 - G.y1) * (x - G.x1)) / (G.x2 - G.x1);
    const girderDir = (G) => (G.dir !== undefined ? G.dir : G.y2 > G.y1 ? 1 : -1);
    const LADDERS = [
      { x: 190, top: 1, bottom: 0 },
      { x: 34, top: 2, bottom: 1 },
      { x: 190, top: 3, bottom: 2 },
      { x: 34, top: 4, bottom: 3 },
      { x: 60, top: 5, bottom: 4 },
      { x: 170, top: 6, bottom: 4 },
    ].map((L) => ({
      ...L,
      topY: gy(GIRDERS[L.top], L.x),
      bottomY: gy(GIRDERS[L.bottom], L.x),
    }));

    const DK_X = 96; // stands on girder 5 (spans x 0..112)
    const PAULINE_X = 182; // stands on girder 6 (spans x 140..224)

    // ------------------------------------------------------------------
    // Game state.
    // ------------------------------------------------------------------
    function newPlayer() {
      return {
        x: 24,
        y: 276,
        face: 1,
        state: 'walk', // walk | air | climb
        girder: 0,
        vy: 0,
        airVel: 0,
        ladder: null,
        walkPhase: 0,
        climbPhase: 0,
      };
    }

    function createGame() {
      return {
        state: 'menu', // menu | playing | dying | clear | gameover
        frame: 0,
        score: 0,
        lives: 3,
        level: 1,
        stateTimer: 0,
        throwTimer: 120,
        keys: { left: false, right: false, up: false, down: false },
        pressed: { jump: false, enter: false },
        dk: { x: DK_X, throwAnim: 0, bob: 0 },
        player: newPlayer(),
        barrels: [],
      };
    }

    function resetRound(g) {
      g.barrels = [];
      g.player = newPlayer();
      g.throwTimer = 120;
      g.dk.throwAnim = 0;
    }

    function startGame(g) {
      g.score = 0;
      g.lives = 3;
      g.level = 1;
      resetRound(g);
      g.state = 'playing';
    }

    const barrelSpeed = (level) => Math.min(2.3, 1.25 + (level - 1) * 0.18);
    const hit = (ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) =>
      ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;

    function killPlayer(g) {
      g.state = 'dying';
      g.stateTimer = 110;
    }

    // ------------------------------------------------------------------
    // Simulation.
    // ------------------------------------------------------------------
    function updateDK(g) {
      g.throwTimer--;
      if (g.throwTimer <= 0) {
        g.dk.throwAnim = 40;
        g.throwTimer =
          Math.max(80, 175 - (g.level - 1) * 18) + Math.floor(Math.random() * 60);
      }
      if (g.dk.throwAnim > 0) {
        g.dk.throwAnim--;
        if (g.dk.throwAnim === 26) {
          // Toss a barrel off the right end of girder 5; it clears the
          // platform edge before it can land and drops to girder 4.
          g.barrels.push({
            x: g.dk.x + 12,
            y: 34,
            vx: 1.5,
            vy: -0.2,
            state: 'fall',
            dir: 1,
            speed: barrelSpeed(g.level),
            roll: 0,
            girder: -1,
            scored: false,
            lastLadder: -1,
          });
        }
      }
    }

    function updatePlayer(g) {
      const p = g.player;
      const k = g.keys;

      if (p.state === 'climb') {
        const L = p.ladder;
        let mv = 0;
        if (k.up) mv = -1;
        else if (k.down) mv = 1;
        if (mv !== 0) {
          p.climbPhase += 0.22;
          p.y += mv * 1.15;
        }
        if (g.pressed.jump) {
          p.state = 'air';
          p.vy = -4.3;
          p.airVel = 0;
          p.ladder = null;
          return;
        }
        if (mv === -1 && p.y <= L.topY) {
          p.y = L.topY;
          p.girder = L.top;
          p.state = 'walk';
          p.ladder = null;
        } else if (mv === 1 && p.y >= L.bottomY) {
          p.y = L.bottomY;
          p.girder = L.bottom;
          p.state = 'walk';
          p.ladder = null;
        }
        return;
      }

      if (p.state === 'walk') {
        const G = GIRDERS[p.girder];
        let dir = 0;
        if (k.left) dir -= 1;
        if (k.right) dir += 1;
        if (dir !== 0) {
          p.face = dir;
          p.walkPhase += 0.28;
          p.x += dir * 1.35;
        }
        if (p.x < G.x1 || p.x > G.x2) {
          p.state = 'air';
          p.vy = 0;
          p.airVel = dir * 1.35;
        } else {
          p.y = gy(G, p.x);
          if (k.up) {
            const L = LADDERS.find(
              (l) => l.bottom === p.girder && Math.abs(p.x - l.x) <= 6,
            );
            if (L) {
              p.state = 'climb';
              p.ladder = L;
              p.x = L.x;
            }
          } else if (k.down) {
            const L = LADDERS.find(
              (l) => l.top === p.girder && Math.abs(p.x - l.x) <= 6,
            );
            if (L) {
              p.state = 'climb';
              p.ladder = L;
              p.x = L.x;
            }
          }
          if (g.pressed.jump) {
            p.state = 'air';
            p.vy = -4.5;
            p.airVel = dir * 1.35;
          }
        }
        return;
      }

      if (p.state === 'air') {
        let dir = 0;
        if (k.left) dir -= 1;
        if (k.right) dir += 1;
        if (dir !== 0) {
          p.face = dir;
          p.walkPhase += 0.12;
        }
        p.x += dir !== 0 ? dir * 1.35 : p.airVel;
        p.x = Math.max(3, Math.min(W - 3, p.x));
        const prevY = p.y;
        p.vy += 0.26;
        p.y += p.vy;
        if (p.vy > 0) {
          for (let i = 0; i < GIRDERS.length; i++) {
            const G = GIRDERS[i];
            if (p.x < G.x1 || p.x > G.x2) continue;
            const s = gy(G, p.x);
            if (prevY <= s + 0.01 && p.y >= s) {
              p.y = s;
              p.girder = i;
              p.state = 'walk';
              p.vy = 0;
              p.airVel = 0;
              break;
            }
          }
        }
        if (p.y > H + 16) killPlayer(g);
      }
    }

    function updateBarrels(g) {
      for (const b of g.barrels) {
        if (b.state === 'fall') {
          const prevY = b.y;
          b.vy += 0.22;
          b.y += b.vy;
          b.x += b.vx;
          b.roll += Math.abs(b.vx) * 0.5;
          if (b.vy > 0) {
            for (let i = 0; i < GIRDERS.length; i++) {
              const G = GIRDERS[i];
              if (b.x < G.x1 - 2 || b.x > G.x2 + 2) continue;
              const cx = Math.max(G.x1, Math.min(G.x2, b.x));
              const s = gy(G, cx);
              if (prevY <= s + 0.01 && b.y >= s) {
                b.y = s;
                b.x = cx;
                b.girder = i;
                b.state = 'roll';
                b.dir = girderDir(G);
                b.vy = 0;
                b.vx = 0;
                b.lastLadder = -1;
                break;
              }
            }
          }
          if (b.y > H + 12 || b.x < -12 || b.x > W + 12) b.dead = true;
        } else if (b.state === 'roll') {
          const G = GIRDERS[b.girder];
          const prevX = b.x;
          b.x += b.dir * b.speed;
          b.roll += b.speed * 0.6;
          for (let li = 0; li < LADDERS.length; li++) {
            const L = LADDERS[li];
            if (L.top !== b.girder || li === b.lastLadder) continue;
            if ((prevX - L.x) * (b.x - L.x) <= 0 && Math.random() < 0.35) {
              b.state = 'ladder';
              b.x = L.x;
              b.targetY = L.bottomY;
              b.ladder = L;
              b.lastLadder = li;
              break;
            }
          }
          if (b.state === 'roll' && (b.x < G.x1 || b.x > G.x2)) {
            b.state = 'fall';
            b.vx = b.dir * 0.25;
            b.vy = 0;
          }
        } else if (b.state === 'ladder') {
          b.y += 1.3;
          b.roll += 0.35;
          if (b.y >= b.targetY) {
            b.y = b.targetY;
            b.girder = b.ladder.bottom;
            b.state = 'roll';
            b.dir = girderDir(GIRDERS[b.ladder.bottom]);
            b.lastLadder = -1;
          }
        }
      }
      g.barrels = g.barrels.filter((b) => !b.dead);
    }

    function checkCollisions(g) {
      const p = g.player;
      const px1 = p.x - 4;
      const px2 = p.x + 4;
      const py1 = p.y - 13;
      const py2 = p.y;

      // Reach Pauline's platform (or touch her) to clear the level.
      if (
        (p.state === 'walk' && p.girder === 6) ||
        hit(px1, py1, px2, py2, PAULINE_X - 4, 24, PAULINE_X + 4, 40)
      ) {
        g.state = 'clear';
        g.stateTimer = 170;
        g.score += 1000;
        return;
      }

      // Donkey Kong himself is deadly.
      if (hit(px1, py1, px2, py2, g.dk.x - 12, 29, g.dk.x + 12, 56)) {
        killPlayer(g);
        return;
      }

      for (const b of g.barrels) {
        if (hit(px1, py1, px2, py2, b.x - 5, b.y - 9, b.x + 5, b.y)) {
          killPlayer(g);
          return;
        }
        // Jump over a barrel for bonus points.
        if (
          !b.scored &&
          p.state === 'air' &&
          p.y < b.y - 8 &&
          Math.abs(p.x - b.x) < 7 &&
          b.state !== 'fall'
        ) {
          b.scored = true;
          g.score += 100;
        }
      }
    }

    function update(g) {
      g.frame++;
      g.dk.bob = Math.sin(g.frame * 0.06) * 1.5;
      if (g.state === 'menu' || g.state === 'gameover') {
        if (g.pressed.enter || g.pressed.jump) startGame(g);
      } else if (g.state === 'playing') {
        updateDK(g);
        updatePlayer(g);
        updateBarrels(g);
        checkCollisions(g);
      } else if (g.state === 'dying') {
        if (--g.stateTimer <= 0) {
          g.lives--;
          if (g.lives <= 0) g.state = 'gameover';
          else {
            resetRound(g);
            g.state = 'playing';
          }
        }
      } else if (g.state === 'clear') {
        if (--g.stateTimer <= 0) {
          g.level++;
          resetRound(g);
          g.state = 'playing';
        }
      }
      g.pressed.jump = false;
      g.pressed.enter = false;
    }

    // ------------------------------------------------------------------
    // Rendering.
    // ------------------------------------------------------------------
    function drawGirder(ctx, G) {
      const n = Math.round((G.x2 - G.x1) / 2);
      for (let i = 0; i <= n; i++) {
        const x = G.x1 + i * 2;
        const y = Math.round(gy(G, x));
        ctx.fillStyle = '#c22a50';
        ctx.fillRect(x, y, 2, 6);
        ctx.fillStyle = '#ff6a8a';
        ctx.fillRect(x, y, 2, 1);
        if (i % 4 === 0) {
          ctx.fillStyle = '#701028';
          ctx.fillRect(x, y + 2, 1, 3);
        }
      }
    }

    function drawLadder(ctx, L) {
      ctx.fillStyle = '#f8b800';
      ctx.fillRect(L.x - 4, L.topY, 1, L.bottomY - L.topY);
      ctx.fillRect(L.x + 3, L.topY, 1, L.bottomY - L.topY);
      for (let y = L.topY + 3; y < L.bottomY - 1; y += 6) {
        ctx.fillRect(L.x - 4, Math.round(y), 8, 1);
      }
    }

    function drawBarrel(ctx, b) {
      const x = Math.round(b.x) - 6;
      const y = Math.round(b.y) - 10;
      ctx.fillStyle = '#a85a18';
      ctx.fillRect(x + 1, y, 10, 10);
      ctx.fillRect(x, y + 1, 12, 8);
      ctx.fillStyle = '#683010';
      ctx.fillRect(x, y + 1, 12, 2);
      ctx.fillRect(x, y + 7, 12, 2);
      ctx.fillStyle = '#d08030';
      const off = Math.floor(b.roll) % 6;
      ctx.fillRect(x + 2 + off, y + 3, 2, 4);
      ctx.fillRect(x + 8 - ((off + 3) % 6), y + 3, 2, 4);
    }

    function drawDK(ctx, g) {
      const dk = g.dk;
      const bob = Math.round(dk.bob);
      const x = dk.x;
      const y = 56 + bob;
      const F = '#7a4520';
      const T2 = '#d8a068';
      const throwing = dk.throwAnim > 26;
      ctx.fillStyle = F;
      ctx.fillRect(x - 10, y - 6, 7, 6); // legs
      ctx.fillRect(x + 3, y - 6, 7, 6);
      ctx.fillRect(x - 12, y - 18, 24, 12); // body
      ctx.fillStyle = T2;
      ctx.fillRect(x - 7, y - 15, 14, 8); // chest
      ctx.fillStyle = F;
      ctx.fillRect(x - 8, y - 27, 16, 10); // head
      ctx.fillStyle = T2;
      ctx.fillRect(x - 5, y - 23, 10, 6); // face
      ctx.fillStyle = '#000';
      ctx.fillRect(x - 4, y - 22, 2, 2);
      ctx.fillRect(x + 2, y - 22, 2, 2);
      ctx.fillStyle = F;
      if (throwing) {
        ctx.fillRect(x - 17, y - 27, 5, 11);
        ctx.fillRect(x + 12, y - 27, 5, 11);
        ctx.fillStyle = '#a85a18';
        ctx.fillRect(x + 11, y - 35, 11, 9);
        ctx.fillStyle = '#683010';
        ctx.fillRect(x + 11, y - 33, 11, 2);
        ctx.fillRect(x + 11, y - 29, 11, 2);
      } else {
        ctx.fillRect(x - 17, y - 17, 5, 11);
        ctx.fillRect(x + 12, y - 17, 5, 11);
      }
    }

    function drawPauline(ctx, g) {
      const x = PAULINE_X;
      const y = 40;
      const wave = Math.round(Math.sin(g.frame * 0.09));
      ctx.fillStyle = '#a83018'; // hair
      ctx.fillRect(x - 3, y - 17, 6, 6);
      ctx.fillStyle = '#f8c090'; // face
      ctx.fillRect(x - 2, y - 13, 4, 3);
      ctx.fillStyle = '#f878b0'; // dress
      ctx.fillRect(x - 3, y - 10, 6, 6);
      ctx.fillRect(x - 4, y - 5, 8, 3);
      ctx.fillStyle = '#f8c090'; // arms (one waving)
      ctx.fillRect(x - 5, y - 9, 2, 3);
      ctx.fillRect(x + 3, y - 12 + wave, 2, 4);
      ctx.fillRect(x - 2, y - 2, 2, 2); // legs
      ctx.fillRect(x + 1, y - 2, 2, 2);
    }

    function drawPlayer(ctx, g) {
      const p = g.player;
      if (g.state === 'dying' && (g.stateTimer >> 2) % 2 === 0) return; // blink
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const R = '#f83800';
      const B = '#3878f8';
      const S = '#f8c090';
      const K = '#181008';

      if (p.state === 'climb') {
        const ph = Math.floor(p.climbPhase) % 2;
        ctx.fillStyle = R;
        ctx.fillRect(x - 3, y - 14, 6, 3); // cap
        ctx.fillRect(x - 3, y - 11, 6, 4); // torso
        ctx.fillStyle = B;
        ctx.fillRect(x - 3, y - 7, 6, 3); // overalls
        ctx.fillStyle = S;
        if (ph === 0) {
          ctx.fillRect(x - 5, y - 13, 2, 4);
          ctx.fillRect(x + 3, y - 9, 2, 4);
        } else {
          ctx.fillRect(x - 5, y - 9, 2, 4);
          ctx.fillRect(x + 3, y - 13, 2, 4);
        }
        ctx.fillStyle = B;
        if (ph === 0) {
          ctx.fillRect(x - 3, y - 4, 2, 4);
          ctx.fillRect(x + 1, y - 2, 2, 2);
        } else {
          ctx.fillRect(x - 3, y - 2, 2, 2);
          ctx.fillRect(x + 1, y - 4, 2, 4);
        }
        return;
      }

      const f = p.face;
      const ph = Math.floor(p.walkPhase) % 2;
      const moving =
        g.state === 'playing' && (g.keys.left || g.keys.right) && p.state === 'walk';
      ctx.fillStyle = R; // cap
      ctx.fillRect(x - 3, y - 14, 6, 2);
      ctx.fillRect(f > 0 ? x - 3 : x - 4, y - 12, 7, 1);
      ctx.fillStyle = S; // face
      ctx.fillRect(x - 3, y - 11, 6, 3);
      ctx.fillStyle = K;
      ctx.fillRect(x + (f > 0 ? 1 : -2), y - 10, 1, 1);
      ctx.fillStyle = R; // shirt
      ctx.fillRect(x - 4, y - 8, 8, 3);
      ctx.fillStyle = S; // arms
      if (p.state === 'air') {
        ctx.fillRect(x - 5, y - 10, 1, 3);
        ctx.fillRect(x + 4, y - 10, 1, 3);
      } else {
        ctx.fillRect(x - 5, y - 8, 1, 3);
        ctx.fillRect(x + 4, y - 8, 1, 3);
      }
      ctx.fillStyle = B; // overalls
      ctx.fillRect(x - 3, y - 5, 6, 3);
      if (p.state === 'air') {
        ctx.fillRect(x - 3, y - 2, 2, 2);
        ctx.fillRect(x + 1, y - 2, 2, 2);
      } else if (moving && ph === 1) {
        ctx.fillRect(x - 3, y - 2, 2, 2);
        ctx.fillRect(x + 1, y - 3, 2, 2);
      } else {
        ctx.fillRect(x - 3, y - 2, 2, 2);
        ctx.fillRect(x + 1, y - 2, 2, 2);
      }
    }

    function drawHUD(ctx, g) {
      if (g.state === 'menu') return;
      ctx.textBaseline = 'top';
      ctx.font = '8px monospace';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.fillText(
        tk('score') + ' ' + String(Math.max(0, g.score)).padStart(6, '0'),
        4,
        3,
      );
      for (let i = 0; i < g.lives; i++) {
        const lx = 4 + i * 10;
        ctx.fillStyle = '#f83800';
        ctx.fillRect(lx, 14, 7, 3);
        ctx.fillStyle = '#f8c090';
        ctx.fillRect(lx, 17, 7, 2);
      }
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'right';
      ctx.fillText(tk('level') + ' ' + g.level, W - 4, 3);
    }

    function drawMenu(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f83800';
      ctx.font = 'bold 17px monospace';
      ctx.fillText('DONKEY KONG', W / 2, 92);
      ctx.fillStyle = '#f8b800';
      ctx.font = '8px monospace';
      ctx.fillText('- PIXEL TRIBUTE -', W / 2, 114);
      if ((g.frame >> 4) % 2 === 0) {
        ctx.fillStyle = '#fff';
        ctx.fillText(tk(touchUIFlag ? 'pressStartTouch' : 'pressStart'), W / 2, 160);
      }
    }

    function drawGameOver(ctx, g) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f83800';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(tk('gameOver'), W / 2, 118);
      ctx.fillStyle = '#fff';
      ctx.font = '8px monospace';
      ctx.fillText(tk('score') + ' ' + g.score, W / 2, 140);
      if ((g.frame >> 4) % 2 === 0) ctx.fillText(tk(touchUIFlag ? 'playAgainTouch' : 'playAgain'), W / 2, 156);
    }

    function drawClear(ctx, g) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8b800';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(tk('levelClear'), W / 2, 120);
      ctx.fillStyle = '#fff';
      ctx.font = '8px monospace';
      ctx.fillText(tk('bonus'), W / 2, 140);
    }

    function draw(ctx, g) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      for (const G of GIRDERS) drawGirder(ctx, G);
      for (const L of LADDERS) drawLadder(ctx, L);
      drawPauline(ctx, g);
      drawDK(ctx, g);
      for (const b of g.barrels) drawBarrel(ctx, b);
      if (g.state !== 'menu' && g.state !== 'gameover') drawPlayer(ctx, g);
      drawHUD(ctx, g);
      if (g.state === 'menu') drawMenu(ctx, g);
      else if (g.state === 'gameover') drawGameOver(ctx, g);
      else if (g.state === 'clear') drawClear(ctx, g);
    }

    // ------------------------------------------------------------------
    // Sidebar icon: a barrel resting on a girder.
    // ------------------------------------------------------------------
    function DonkeyKongIcon(props) {
      const size = props && props.size ? props.size : 24;
      const color = props && props.color ? props.color : 'currentColor';
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', { x: 2, y: 19, width: 20, height: 3, fill: color }),
        h('rect', { x: 8, y: 6, width: 8, height: 13, rx: 2.5, fill: color }),
        h('rect', { x: 8, y: 9, width: 8, height: 1.6, fill: '#000', opacity: 0.45 }),
        h('rect', { x: 8, y: 15, width: 8, height: 1.6, fill: '#000', opacity: 0.45 }),
      );
    }

    // ------------------------------------------------------------------
    // Main panel: the game. The 224x288 logical canvas is scaled to fit
    // the panel area (letterboxed, centered) and drawn at device pixel
    // resolution. Keyboard input is scoped to this component's lifetime:
    // the keyed main slot unmounts it when another panel is selected.
    // ------------------------------------------------------------------
    function DonkeyKongGame(props) {
      const t =
        typeof (props && props.t) === 'function'
          ? props.t
          : (key) => DICTS.en[key] || key;
      const wrapRef = useRef(null);
      const canvasRef = useRef(null);
      // Touch device auto-detection + bridge to the game state created
      // inside the effect (on-screen controls write into g.keys/g.pressed).
      const dev = useDeviceInfo();
      const gameRef = useRef(null);
      touchUIFlag = dev.touchUI;

      useEffect(() => {
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        const g = createGame();
        // Bridge for the touch-only on-screen controls (render scope).
        gameRef.current = g;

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
          const rect = wrap.getBoundingClientRect();
          if (rect.width < 10 || rect.height < 10) return;
          vw = rect.width;
          vh = rect.height;
          applySize();
        }

        const GAME_KEYS = new Set([
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Space',
          'KeyA',
          'KeyD',
          'KeyW',
          'KeyS',
          'Enter',
        ]);
        const onKeyDown = (e) => {
          if (!GAME_KEYS.has(e.code)) return;
          e.preventDefault();
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') g.keys.left = true;
          else if (e.code === 'ArrowRight' || e.code === 'KeyD') g.keys.right = true;
          else if (e.code === 'ArrowUp' || e.code === 'KeyW') g.keys.up = true;
          else if (e.code === 'ArrowDown' || e.code === 'KeyS') g.keys.down = true;
          if (!e.repeat) {
            if (e.code === 'Space') g.pressed.jump = true;
            if (e.code === 'Enter') g.pressed.enter = true;
          }
        };
        const onKeyUp = (e) => {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') g.keys.left = false;
          else if (e.code === 'ArrowRight' || e.code === 'KeyD') g.keys.right = false;
          else if (e.code === 'ArrowUp' || e.code === 'KeyW') g.keys.up = false;
          else if (e.code === 'ArrowDown' || e.code === 'KeyS') g.keys.down = false;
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
          // Panel not laid out yet; a portrait fallback keeps the first
          // frames sane until the observer fires.
          vw = 480;
          vh = 640;
          applySize();
        }
        raf = requestAnimationFrame(loop);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
        };
      }, []);

      // --- touch-only on-screen controls ---------------------------------
      // Hold buttons write into the same g.keys flags the keyboard sets;
      // pointer capture keeps the hold alive when a finger slides off, and
      // every button tracks its own pointerId, so steering + jumping with
      // two fingers at once works. Keyboard input is never gated.
      const holdProps = (keyName) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          if (el.setPointerCapture) {
            try {
              el.setPointerCapture(e.pointerId);
            } catch (err) {
              // capture unsupported; pointerup/cancel still release
            }
          }
          const g = gameRef.current;
          if (g) g.keys[keyName] = true;
        },
        onPointerUp: () => {
          const g = gameRef.current;
          if (g) g.keys[keyName] = false;
        },
        onPointerCancel: () => {
          const g = gameRef.current;
          if (g) g.keys[keyName] = false;
        },
      });
      const tapProps = (action) => ({
        onPointerDown: (e) => {
          e.preventDefault();
          const g = gameRef.current;
          if (g) g.pressed[action] = true;
        },
      });
      const onCanvasPointerDown = (e) => {
        // Tap acts like Enter (start / play again).
        e.preventDefault();
        const g = gameRef.current;
        if (g) g.pressed.enter = true;
      };
      const ctlBtnStyle = {
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'transparent',
        color: 'inherit',
        borderRadius: 8,
        minWidth: 44,
        minHeight: 44,
        fontSize: 15,
        cursor: 'pointer',
        touchAction: 'manipulation',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        padding: '0 10px',
      };
      const dpadBtn = (label, keyName) =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': label,
            ...holdProps(keyName),
            style: ctlBtnStyle,
          },
          label,
        );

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
            // Touch-only: tapping the canvas acts like Enter.
            onPointerDown: dev.touchUI ? onCanvasPointerDown : undefined,
            style: {
              display: 'block',
              background: '#000',
              borderRadius: 4,
              imageRendering: 'pixelated',
              // Keep page gestures from stealing taps on the game surface.
              touchAction: 'none',
            },
          }),
        ),
        // Touch-only control bar: D-pad + JUMP + START. Hidden on desktop
        // (keyboard arrows / WASD / Space / Enter remain the only inputs
        // there, exactly as before).
        dev.touchUI
          ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 16px',
                  paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))',
                  borderTop: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  flexShrink: 0,
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                },
              },
              h(
                'div',
                { style: { display: 'flex', gap: 8 } },
                dpadBtn('◀', 'left'),
                dpadBtn('▲', 'up'),
                dpadBtn('▼', 'down'),
                dpadBtn('▶', 'right'),
              ),
              h(
                'div',
                { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('jumpBtn'),
                    ...tapProps('jump'),
                    style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
                  },
                  t('jumpBtn'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    'aria-label': t('startBtn'),
                    ...tapProps('enter'),
                    style: ctlBtnStyle,
                  },
                  t('startBtn'),
                ),
              ),
            )
          : null,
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
          'donkey-kong: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 22,
              locale: NS,
              label: () => t('panel.label'),
            },
            DonkeyKongIcon,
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
            DonkeyKongGame,
          ),
        );
      },
    };
  },
});