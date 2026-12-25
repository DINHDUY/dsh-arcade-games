/**
 * Pac-Man — DSH web client plugin.
 *
 * Registers:
 *  - a `sidebar.panellist` entry (left-nav icon + label), order 21
 *  - a `main` panel (keyed "pacman") rendering the canvas game
 *
 * Classic 28×31 maze, four ghosts with chase/scatter AI, dots, energizers,
 * fruit, lives, best score via localStorage. The canvas fills the whole panel
 * container; chrome uses --dsw-alias-* theme tokens, canvas artwork uses
 * literal game colors. All UI strings go through ctx.locale (NS "pacman.panel").
 */
window.__ModuleLoader__.load({
	id: '@local/pacman',
	factory(require) {
		const React = require('react');
		const h = React.createElement;

		const NS = 'pacman.panel';
		const PANEL_ID = 'pacman';

		// ------------------------------------------------------------------
		// Locale dictionaries (all eight built-in locales).
		// ------------------------------------------------------------------
		const en = {
			'panel.label': 'Pac-Man',
			'game.score': 'Score',
			'game.best': 'Best',
			'game.level': 'Level',
			'game.lives': 'Lives',
			'game.ready': 'Ready!',
			'game.over': 'Game over',
			'game.paused': 'Paused',
			'game.resume': 'Press P to resume',
			'game.retry': 'Click or press Space to play again',
			'game.controlsTouch': 'Swipe to move · Pause button',
			'game.retryTouch': 'Tap to play again',
			'game.resumeTouch': 'Tap Resume to continue',
			'game.pauseBtn': 'Pause',
			'game.resumeBtn': 'Resume',
			'game.controls': 'Arrows / WASD move · P pause · M mute',
			'game.mute': 'Mute',
			'game.unmute': 'Unmute',
		};
		const zh = {
			'panel.label': '吃豆人',
			'game.score': '得分',
			'game.best': '最高分',
			'game.level': '关卡',
			'game.lives': '生命',
			'game.ready': '准备！',
			'game.over': '游戏结束',
			'game.paused': '已暂停',
			'game.resume': '按 P 键继续',
			'game.retry': '点击或按空格键重新开始',
			'game.controlsTouch': '滑动移动 · 暂停按钮暂停',
			'game.retryTouch': '点击重新开始',
			'game.resumeTouch': '点击“继续”恢复游戏',
			'game.pauseBtn': '暂停',
			'game.resumeBtn': '继续',
			'game.controls': '方向键 / WASD 移动 · P 暂停 · M 静音',
			'game.mute': '静音',
			'game.unmute': '取消静音',
		};
		const ja = {
			'panel.label': 'パックマン',
			'game.score': 'スコア',
			'game.best': 'ベスト',
			'game.level': 'レベル',
			'game.lives': 'のこり',
			'game.ready': 'よーい！',
			'game.over': 'ゲームオーバー',
			'game.paused': '一時停止',
			'game.resume': 'Pキーで再開',
			'game.retry': 'クリックまたはスペースキーで再スタート',
			'game.controlsTouch': 'スワイプで移動 · 一時停止ボタン',
			'game.retryTouch': 'タップでもう一度プレイ',
			'game.resumeTouch': '「再開」をタップで続行',
			'game.pauseBtn': '一時停止',
			'game.resumeBtn': '再開',
			'game.controls': '矢印キー / WASD で移動 · P 一時停止 · M ミュート',
			'game.mute': 'ミュート',
			'game.unmute': 'ミュート解除',
		};
		const es = {
			'panel.label': 'Pac-Man',
			'game.score': 'Puntos',
			'game.best': 'Récord',
			'game.level': 'Nivel',
			'game.lives': 'Vidas',
			'game.ready': '¡Preparados!',
			'game.over': 'Fin de la partida',
			'game.paused': 'En pausa',
			'game.resume': 'Pulsa P para continuar',
			'game.retry': 'Haz clic o pulsa Espacio para volver a jugar',
			'game.controlsTouch': 'Desliza para mover · Botón de pausa',
			'game.retryTouch': 'Toca para volver a jugar',
			'game.resumeTouch': 'Toca Reanudar para continuar',
			'game.pauseBtn': 'Pausa',
			'game.resumeBtn': 'Reanudar',
			'game.controls': 'Flechas / WASD para mover · P pausa · M silenciar',
			'game.mute': 'Silenciar',
			'game.unmute': 'Activar el sonido',
		};
		const fr = {
			'panel.label': 'Pac-Man',
			'game.score': 'Score',
			'game.best': 'Record',
			'game.level': 'Niveau',
			'game.lives': 'Vies',
			'game.ready': 'Prêt !',
			'game.over': 'Partie terminée',
			'game.paused': 'Pause',
			'game.resume': 'Appuyez sur P pour reprendre',
			'game.retry': 'Cliquez ou appuyez sur Espace pour rejouer',
			'game.controlsTouch': 'Glissez pour bouger · Bouton Pause',
			'game.retryTouch': 'Appuyez pour rejouer',
			'game.resumeTouch': 'Appuyez sur Reprendre pour continuer',
			'game.pauseBtn': 'Pause',
			'game.resumeBtn': 'Reprendre',
			'game.controls': 'Flèches / WASD pour bouger · P pause · M muet',
			'game.mute': 'Couper le son',
			'game.unmute': 'Activer le son',
		};
		const de = {
			'panel.label': 'Pac-Man',
			'game.score': 'Punkte',
			'game.best': 'Rekord',
			'game.level': 'Level',
			'game.lives': 'Leben',
			'game.ready': 'Bereit!',
			'game.over': 'Game over',
			'game.paused': 'Pausiert',
			'game.resume': 'Drücke P zum Fortsetzen',
			'game.retry': 'Klicke oder drücke Leertaste für einen Neustart',
			'game.controlsTouch': 'Wischen zum Bewegen · Pause-Taste',
			'game.retryTouch': 'Zum Neustart tippen',
			'game.resumeTouch': 'Tippe auf Fortsetzen',
			'game.pauseBtn': 'Pause',
			'game.resumeBtn': 'Fortsetzen',
			'game.controls': 'Pfeiltasten / WASD bewegen · P Pause · M stumm',
			'game.mute': 'Stumm',
			'game.unmute': 'Ton an',
		};
		const ru = {
			'panel.label': 'Pac-Man',
			'game.score': 'Счёт',
			'game.best': 'Рекорд',
			'game.level': 'Уровень',
			'game.lives': 'Жизни',
			'game.ready': 'Приготовиться!',
			'game.over': 'Игра окончена',
			'game.paused': 'Пауза',
			'game.resume': 'Нажмите P, чтобы продолжить',
			'game.retry': 'Щёлкните или нажмите пробел, чтобы начать заново',
			'game.controlsTouch': 'Свайп — движение · кнопка «Пауза»',
			'game.retryTouch': 'Коснитесь, чтобы начать заново',
			'game.resumeTouch': 'Коснитесь «Продолжить»',
			'game.pauseBtn': 'Пауза',
			'game.resumeBtn': 'Продолжить',
			'game.controls': 'Стрелки / WASD — движение · P — пауза · M — звук',
			'game.mute': 'Выключить звук',
			'game.unmute': 'Включить звук',
		};
		const pt = {
			'panel.label': 'Pac-Man',
			'game.score': 'Pontos',
			'game.best': 'Recorde',
			'game.level': 'Nível',
			'game.lives': 'Vidas',
			'game.ready': 'Preparar!',
			'game.over': 'Fim de jogo',
			'game.paused': 'Pausado',
			'game.resume': 'Pressione P para continuar',
			'game.retry': 'Clique ou pressione Espaço para jogar de novo',
			'game.controlsTouch': 'Deslize para mover · Botão de pausa',
			'game.retryTouch': 'Toque para jogar de novo',
			'game.resumeTouch': 'Toque em Retomar para continuar',
			'game.pauseBtn': 'Pausa',
			'game.resumeBtn': 'Retomar',
			'game.controls': 'Setas / WASD movem · P pausa · M mudo',
			'game.mute': 'Silenciar',
			'game.unmute': 'Ativar som',
		};
		const dictionaries = { en, zh, ja, es, fr, de, ru, pt };

		// ------------------------------------------------------------------
		// Touch support: auto-detect touch devices (phones / tablets). On
		// touch devices the game shows swipe-first hints and a pause button,
		// and steers Pac-Man with swipe gestures; keyboard input (arrows /
		// WASD / Space / P / M) always stays active. Re-checks on resize /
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
			const rootRef = React.useRef(null);
			const [info, setInfo] = React.useState(() => readDeviceInfo(null));
			React.useEffect(() => {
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

		// ------------------------------------------------------------------
		// Sidebar icon (monochrome, currentColor, eye cutout via evenodd).
		// ------------------------------------------------------------------
		function PacManIcon(props) {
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
				h('path', {
					d: 'M12 12 L20.66 7 A10 10 0 1 0 20.66 17 Z M11.2 7.5 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 Z',
					fill: color,
					fillRule: 'evenodd',
				}),
			);
		}

		// ------------------------------------------------------------------
		// Maze layout: 28 cols × 31 rows.
		//   # wall · . dot · o energizer · - ghost-house door · ' ' walkable
		// Validated: 240 dots + 4 energizers, every tile reachable.
		// ------------------------------------------------------------------
		const COLS = 28;
		const ROWS = 31;
		const MAZE = [
			'############################',
			'#............##............#',
			'#.####.#####.##.#####.####.#',
			'#o####.#####.##.#####.####o#',
			'#.####.#####.##.#####.####.#',
			'#..........................#',
			'#.####.##.########.##.####.#',
			'#.####.##.########.##.####.#',
			'#......##....##....##......#',
			'######.##### ## #####.######',
			'######.##### ## #####.######',
			'######.##          ##.######',
			'######.## ###--### ##.######',
			'######.## #      # ##.######',
			'      .   #      #   .      ',
			'######.## #      # ##.######',
			'######.## ######## ##.######',
			'######.##          ##.######',
			'######.## ######## ##.######',
			'######.## ######## ##.######',
			'#............##............#',
			'#.####.#####.##.#####.####.#',
			'#.####.#####.##.#####.####.#',
			'#o..##.......  .......##..o#',
			'###.##.##.########.##.##.###',
			'###.##.##.########.##.##.###',
			'#......##....##....##......#',
			'#.##########.##.##########.#',
			'#.##########.##.##########.#',
			'#..........................#',
			'############################',
		];
		for (let r = 0; r < ROWS; r++) {
			if (MAZE[r].length !== COLS) {
				console.error(`pacman: MAZE row ${r} has length ${MAZE[r].length}, expected ${COLS}`);
			}
		}

		const walls = new Uint8Array(COLS * ROWS);
		const pellets = new Uint8Array(COLS * ROWS); // 0 none, 1 dot, 2 energizer
		const doors = new Uint8Array(COLS * ROWS);
		let totalPellets = 0;
		for (let r = 0; r < ROWS; r++) {
			for (let c = 0; c < COLS; c++) {
				const ch = MAZE[r][c];
				const i = r * COLS + c;
				if (ch === '#') walls[i] = 1;
				else if (ch === '.') {
					pellets[i] = 1;
					totalPellets++;
				} else if (ch === 'o') {
					pellets[i] = 2;
					totalPellets++;
				} else if (ch === '-') doors[i] = 1;
			}
		}

		function wrapC(c) {
			return ((c % COLS) + COLS) % COLS;
		}
		function isWall(r, c) {
			if (r < 0 || r >= ROWS) return true;
			return walls[r * COLS + wrapC(c)] === 1;
		}
		function isDoor(r, c) {
			if (r < 0 || r >= ROWS) return false;
			return doors[r * COLS + wrapC(c)] === 1;
		}
		function pacPassable(r, c) {
			return !isWall(r, c) && !isDoor(r, c);
		}

		const DIRS4 = [
			{ x: 1, y: 0 },
			{ x: -1, y: 0 },
			{ x: 0, y: 1 },
			{ x: 0, y: -1 },
		];

		// Ghost house geometry.
		const HOUSE = { r0: 13, r1: 15, c0: 11, c1: 16 };
		const HOUSE_CENTER = { r: 14, c: 13 };
		const EXIT_TILE = { r: 11, c: 13 };
		const FRUIT_TILE = { x: 13.5, y: 17.5 };
		const PAC_START = { r: 23, c: 13 };

		const GHOST_DEFS = [
			{ name: 'blinky', color: '#ff0000', start: { r: 11, c: 13 }, dir: { x: -1, y: 0 }, release: 0, scatter: { r: 1, c: 26 } },
			{ name: 'pinky', color: '#ffb8ff', start: { r: 14, c: 13 }, dir: { x: 0, y: -1 }, release: 1.0, scatter: { r: 1, c: 1 } },
			{ name: 'inky', color: '#00ffff', start: { r: 14, c: 11 }, dir: { x: 0, y: -1 }, release: 4.5, scatter: { r: 29, c: 26 } },
			{ name: 'clyde', color: '#ffb851', start: { r: 14, c: 16 }, dir: { x: 0, y: -1 }, release: 8.0, scatter: { r: 29, c: 1 } },
		];

		const MODE_WAVES = [
			['scatter', 7],
			['chase', 20],
			['scatter', 7],
			['chase', 20],
			['scatter', 5],
			['chase', 20],
			['scatter', 5],
			['chase', Infinity],
		];

		const WALL_COLORS = ['#2121ff', '#7c4dff', '#00bcd4', '#43a047', '#fb8c00', '#e91e63'];
		const FRUIT_VALUES = [100, 300, 500, 700, 1000];

		const DYING_TIME = 1.6;
		const CLEAR_TIME = 2.0;
		const READY_TIME = 2.2;
		const RESPAWN_READY_TIME = 1.4;
		const EYES_SPEED = 15;
		const EXTRA_LIFE_SCORE = 10000;

		function pacSpeed(level) {
			return Math.min(9.4, 7.8 + 0.18 * (level - 1));
		}
		function ghostSpeed(level) {
			return Math.min(9.0, 7.1 + 0.22 * (level - 1));
		}
		function frightSpeed(level) {
			return Math.max(3.2, ghostSpeed(level) * 0.5);
		}
		function frightDuration(level) {
			return Math.max(0, 7 - level);
		}
		function elroyThreshold(level) {
			return 10 + 2 * level;
		}
		function fruitValue(level) {
			return FRUIT_VALUES[Math.min(level - 1, FRUIT_VALUES.length - 1)];
		}
		function inTunnel(r, c) {
			return r === 14 && (c <= 5 || c >= 22);
		}
		function inHouseRegion(r, c) {
			return r >= HOUSE.r0 && r <= HOUSE.r1 && c >= HOUSE.c0 && c <= HOUSE.c1;
		}

		// ------------------------------------------------------------------
		// Best score persistence.
		// ------------------------------------------------------------------
		const BEST_KEY = 'pacman:best';
		function readBest() {
			try {
				const v = Number(localStorage.getItem(BEST_KEY));
				return Number.isFinite(v) && v > 0 ? v : 0;
			} catch {
				return 0;
			}
		}
		function writeBest(v) {
			try {
				localStorage.setItem(BEST_KEY, String(v));
			} catch {
				/* ignore */
			}
		}

		// ------------------------------------------------------------------
		// WebAudio synth sound (lazy context, mute-aware).
		// ------------------------------------------------------------------
		function makeSound() {
			let actx = null;
			let muted = false;
			let wakaFlip = false;

			function ensure() {
				if (!actx) {
					const AC = window.AudioContext || window.webkitAudioContext;
					if (!AC) return null;
					try {
						actx = new AC();
					} catch {
						return null;
					}
				}
				if (actx.state === 'suspended') {
					actx.resume().catch(() => {});
				}
				return actx;
			}

			function blip(freq, dur, type, vol, slide) {
				if (muted) return;
				const ac = ensure();
				if (!ac) return;
				try {
					const t0 = ac.currentTime;
					const osc = ac.createOscillator();
					const gain = ac.createGain();
					osc.type = type || 'square';
					osc.frequency.setValueAtTime(freq, t0);
					if (slide) {
						osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
					}
					gain.gain.setValueAtTime(vol, t0);
					gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
					osc.connect(gain);
					gain.connect(ac.destination);
					osc.start(t0);
					osc.stop(t0 + dur + 0.02);
				} catch {
					/* ignore */
				}
			}

			function seq(notes, step, type, vol) {
				notes.forEach((f, i) => {
					setTimeout(() => blip(f, step / 1000 + 0.04, type || 'square', vol), i * step);
				});
			}

			return {
				unlock: ensure,
				get muted() {
					return muted;
				},
				setMuted(v) {
					muted = !!v;
				},
				waka() {
					wakaFlip = !wakaFlip;
					blip(wakaFlip ? 460 : 340, 0.055, 'square', 0.022, 0);
				},
				power() {
					blip(180, 0.35, 'square', 0.05, 700);
				},
				eatGhost() {
					seq([320, 480, 720], 60, 'square', 0.05);
				},
				death() {
					blip(700, 0.28, 'sawtooth', 0.055, -500);
					setTimeout(() => blip(420, 0.4, 'sawtooth', 0.05, -300), 220);
				},
				fruit() {
					seq([660, 990], 80, 'square', 0.045);
				},
				extraLife() {
					seq([523, 659, 784, 1047], 90, 'square', 0.05);
				},
				levelClear() {
					seq([523, 784], 100, 'square', 0.04);
				},
			};
		}

		// ------------------------------------------------------------------
		// Tile-based movement engine. Entities live in tile units; centers are
		// at (c + 0.5, r + 0.5). Columns wrap through the tunnel; onCenter is
		// called whenever an entity arrives at a tile center.
		// ------------------------------------------------------------------
		function moveEntity(ent, dist, onCenter) {
			let guard = 0;
			while (dist > 1e-9 && guard++ < 16) {
				const d = ent.dir;
				if (!d.x && !d.y) return;
				const tr = Math.floor(ent.py);
				const tc = wrapC(Math.floor(ent.px));
				let dCenter;
				if (d.x > 0) dCenter = ent.px < tc + 0.5 ? tc + 0.5 - ent.px : tc + 1.5 - ent.px;
				else if (d.x < 0) dCenter = ent.px > tc + 0.5 ? ent.px - (tc + 0.5) : ent.px - (tc - 0.5);
				else if (d.y > 0) dCenter = ent.py < tr + 0.5 ? tr + 0.5 - ent.py : tr + 1.5 - ent.py;
				else dCenter = ent.py > tr + 0.5 ? ent.py - (tr + 0.5) : ent.py - (tr - 0.5);
				if (dCenter < 0) dCenter = 0;
				if (dCenter > dist) {
					ent.px += d.x * dist;
					ent.py += d.y * dist;
					return;
				}
				ent.px += d.x * dCenter;
				ent.py += d.y * dCenter;
				dist -= dCenter;
				if (ent.px < 0) ent.px += COLS;
				else if (ent.px >= COLS) ent.px -= COLS;
				const ntr = Math.floor(ent.py);
				const ntc = wrapC(Math.floor(ent.px));
				ent.py = ntr + 0.5;
				ent.px = ntc + 0.5;
				ent.tr = ntr;
				ent.tc = ntc;
				if (onCenter) onCenter(ent, ntr, ntc);
			}
		}

		// ------------------------------------------------------------------
		// BFS distance field for ghost pathing.
		// ------------------------------------------------------------------
		const field = new Int16Array(COLS * ROWS);
		const bfsQueue = new Int32Array(COLS * ROWS);
		function computeField(tr, tc, doorOk) {
			field.fill(-1);
			let head = 0;
			let tail = 0;
			const start = tr * COLS + wrapC(tc);
			if (start < 0 || start >= COLS * ROWS) return;
			field[start] = 0;
			bfsQueue[tail++] = start;
			while (head < tail) {
				const cur = bfsQueue[head++];
				const r = (cur / COLS) | 0;
				const c = cur % COLS;
				const d = field[cur] + 1;
				// up / down
				if (r > 0) {
					const n = (r - 1) * COLS + c;
					if (field[n] === -1 && !isWall(r - 1, c) && (!isDoor(r - 1, c) || doorOk)) {
						field[n] = d;
						bfsQueue[tail++] = n;
					}
				}
				if (r < ROWS - 1) {
					const n = (r + 1) * COLS + c;
					if (field[n] === -1 && !isWall(r + 1, c) && (!isDoor(r + 1, c) || doorOk)) {
						field[n] = d;
						bfsQueue[tail++] = n;
					}
				}
				// left / right (columns wrap)
				const lc = wrapC(c - 1);
				const nl = r * COLS + lc;
				if (field[nl] === -1 && !isWall(r, lc) && (!isDoor(r, lc) || doorOk)) {
					field[nl] = d;
					bfsQueue[tail++] = nl;
				}
				const rc = wrapC(c + 1);
				const nr = r * COLS + rc;
				if (field[nr] === -1 && !isWall(r, rc) && (!isDoor(r, rc) || doorOk)) {
					field[nr] = d;
					bfsQueue[tail++] = nr;
				}
			}
		}

		// ------------------------------------------------------------------
		// Game state factory.
		// ------------------------------------------------------------------
		function createState() {
			return {
				phase: 'ready', // ready | playing | dying | levelclear | gameover
				level: 1,
				score: 0,
				lives: 3,
				dotsLeft: totalPellets,
				dotsEaten: 0,
				time: 0,
				readyTimer: READY_TIME,
				dyingTimer: 0,
				clearTimer: 0,
				gameOverAt: 0,
				paused: false,
				lastWaka: 0,
				frightTimer: 0,
				frightCombo: 0,
				modeIndex: 0,
				modeTimer: 0,
				extraLifeAwarded: false,
				fruit: { active: false, timer: 0 },
				pac: { px: PAC_START.c + 0.5, py: PAC_START.r + 0.5, tr: PAC_START.r, tc: PAC_START.c, dir: { x: -1, y: 0 }, desired: null },
				ghosts: GHOST_DEFS.map((def) => ({
					def,
					px: def.start.c + 0.5,
					py: def.start.r + 0.5,
					basePy: def.start.r + 0.5,
					tr: def.start.r,
					tc: def.start.c,
					dir: { x: def.dir.x, y: def.dir.y },
					mode: 'normal', // normal | eyes
					frightened: false,
					waiting: def.release > 0,
					releaseTimer: def.release,
				})),
			};
		}

		// ------------------------------------------------------------------
		// React component.
		// ------------------------------------------------------------------
		function PacManGame(props) {
			const t = typeof (props && props.t) === 'function' ? props.t : (key) => en[key] || key;
			const wrapRef = React.useRef(null);
			const canvasRef = React.useRef(null);
			const [best, setBest] = React.useState(readBest);
			const [score, setScore] = React.useState(0);
			const [lives, setLives] = React.useState(3);
			const [level, setLevel] = React.useState(1);
			const [muted, setMuted] = React.useState(false);
			const [pausedUI, setPausedUI] = React.useState(false);
			const soundRef = React.useRef(null);
			if (!soundRef.current) soundRef.current = makeSound();
			const stateRef = React.useRef(null);
			if (!stateRef.current) stateRef.current = createState();
			// Touch device auto-detection + bridge for the header pause
			// button (togglePause lives in the game effect below).
			const dev = useDeviceInfo();
			const devRef = React.useRef(dev);
			devRef.current = dev;
			const pauseToggleRef = React.useRef(null);

			React.useEffect(() => {
				const canvas = canvasRef.current;
				const wrap = wrapRef.current;
				if (!canvas || !wrap) return;
				const ctx2d = canvas.getContext('2d');
				const st = stateRef.current;
				const sound = soundRef.current;
				let dpr = Math.min(window.devicePixelRatio || 1, 2);

				// --- viewport mapping (tile → pixels) ----------------------
				let vw = 0;
				let vh = 0;
				let tSize = 20;
				let ox = 0;
				let oy = 0;
				function computeView() {
					tSize = Math.min(vw / COLS, vh / ROWS);
					ox = (vw - tSize * COLS) / 2;
					oy = (vh - tSize * ROWS) / 2;
				}

				// --- offscreen maze canvas (pre-rendered wall lines) --------
				const mazeCanvas = document.createElement('canvas');
				let mazeLevel = -1;
				function rebuildMaze() {
					mazeLevel = st.level;
					const w = Math.max(1, Math.round(COLS * tSize * dpr));
					const hh = Math.max(1, Math.round(ROWS * tSize * dpr));
					mazeCanvas.width = w;
					mazeCanvas.height = hh;
					const mc = mazeCanvas.getContext('2d');
					mc.setTransform(dpr * tSize, 0, 0, dpr * tSize, 0, 0);
					renderWalls(mc, WALL_COLORS[(st.level - 1) % WALL_COLORS.length], '#ffb8ff');
				}

				function resize() {
					const rect = wrap.getBoundingClientRect();
					const w = rect.width;
					const hh = rect.height;
					if (w < 10 || hh < 10) return;
					vw = w;
					vh = hh;
					dpr = Math.min(window.devicePixelRatio || 1, 2);
					canvas.width = Math.round(w * dpr);
					canvas.height = Math.round(hh * dpr);
					computeView();
					rebuildMaze();
				}

				// --- state transitions -------------------------------------
				function resetPositions() {
					const pac = st.pac;
					pac.px = PAC_START.c + 0.5;
					pac.py = PAC_START.r + 0.5;
					pac.tr = PAC_START.r;
					pac.tc = PAC_START.c;
					pac.dir = { x: -1, y: 0 };
					pac.desired = null;
					for (const g of st.ghosts) {
						g.px = g.def.start.c + 0.5;
						g.py = g.def.start.r + 0.5;
						g.basePy = g.py;
						g.tr = g.def.start.r;
						g.tc = g.def.start.c;
						g.dir = { x: g.def.dir.x, y: g.def.dir.y };
						g.mode = 'normal';
						g.frightened = false;
						g.waiting = g.def.release > 0;
						g.releaseTimer = g.def.release;
					}
					st.frightTimer = 0;
					st.frightCombo = 0;
					st.modeIndex = 0;
					st.modeTimer = 0;
				}

				function startLevel() {
					pellets.fill(0);
					for (let r = 0; r < ROWS; r++) {
						for (let c = 0; c < COLS; c++) {
							const ch = MAZE[r][c];
							if (ch === '.') pellets[r * COLS + c] = 1;
							else if (ch === 'o') pellets[r * COLS + c] = 2;
						}
					}
					st.dotsLeft = totalPellets;
					st.dotsEaten = 0;
					st.fruit.active = false;
					st.fruit.timer = 0;
					resetPositions();
					st.phase = 'ready';
					st.readyTimer = READY_TIME;
					rebuildMaze();
				}

				function newGame() {
					st.level = 1;
					st.score = 0;
					st.lives = 3;
					st.extraLifeAwarded = false;
					st.time = 0;
					st.paused = false;
					startLevel();
				}

				function afterDeath() {
					st.lives--;
					if (st.lives <= 0) {
						st.phase = 'gameover';
						st.gameOverAt = st.time;
						const prev = readBest();
						if (st.score > prev) {
							writeBest(st.score);
							setBest(st.score);
						}
					} else {
						resetPositions();
						st.phase = 'ready';
						st.readyTimer = RESPAWN_READY_TIME;
					}
				}

				function nextLevel() {
					st.level++;
					startLevel();
				}

				// --- scoring helpers ----------------------------------------
				function checkFruit() {
					if (st.dotsEaten === 70 || st.dotsEaten === 170) {
						st.fruit.active = true;
						st.fruit.timer = 9;
					}
				}
				function checkExtraLife() {
					if (!st.extraLifeAwarded && st.score >= EXTRA_LIFE_SCORE) {
						st.extraLifeAwarded = true;
						st.lives++;
						sound.extraLife();
					}
				}

				function startFright() {
					st.frightTimer = frightDuration(st.level);
					st.frightCombo = 0;
					if (st.frightTimer <= 0) return;
					for (const g of st.ghosts) {
						if (g.mode === 'eyes' || g.waiting) continue;
						g.frightened = true;
						if (g.dir.x || g.dir.y) g.dir = { x: -g.dir.x, y: -g.dir.y };
					}
				}

				// --- pac center handling ------------------------------------
				function onPacCenter(ent, tr, tc) {
					const idx = tr * COLS + tc;
					if (pellets[idx] === 1) {
						pellets[idx] = 0;
						st.dotsLeft--;
						st.dotsEaten++;
						st.score += 10;
						if (st.time - st.lastWaka > 0.11) {
							st.lastWaka = st.time;
							sound.waka();
						}
						checkFruit();
						checkExtraLife();
					} else if (pellets[idx] === 2) {
						pellets[idx] = 0;
						st.dotsLeft--;
						st.dotsEaten++;
						st.score += 50;
						sound.power();
						startFright();
						checkFruit();
						checkExtraLife();
					}
					// blocked ahead → stop
					if ((ent.dir.x || ent.dir.y) && !pacPassable(tr + ent.dir.y, tc + ent.dir.x)) {
						ent.dir = { x: 0, y: 0 };
					}
					// apply buffered desired direction
					const want = ent.desired;
					ent.desired = null;
					if (want && (want.x || want.y) && pacPassable(tr + want.y, tc + want.x)) {
						ent.dir = { x: want.x, y: want.y };
					}
					if (st.dotsLeft <= 0) {
						st.phase = 'levelclear';
						st.clearTimer = CLEAR_TIME;
						sound.levelClear();
					}
				}

				// --- ghost AI -------------------------------------------------
				function currentMode() {
					const wave = MODE_WAVES[Math.min(st.modeIndex, MODE_WAVES.length - 1)];
					return wave[0];
				}

				function ghostTarget(g) {
					const mode = currentMode();
					const pac = st.pac;
					const ptr = Math.floor(pac.py);
					const ptc = wrapC(Math.floor(pac.px));
					if (mode === 'scatter') return g.def.scatter;
					switch (g.def.name) {
						case 'blinky':
							return { r: ptr, c: ptc };
						case 'pinky': {
							let r = ptr + pac.dir.y * 4;
							let c = ptc + pac.dir.x * 4;
							if (pac.dir.y === -1) c -= 4; // arcade overflow quirk
							return { r, c };
						}
						case 'inky': {
							const ar = ptr + pac.dir.y * 2;
							const ac = ptc + pac.dir.x * 2;
							const bl = st.ghosts[0];
							const br = Math.floor(bl.py);
							const bc = wrapC(Math.floor(bl.px));
							return { r: ar * 2 - br, c: ac * 2 - bc };
						}
						case 'clyde': {
							const br = Math.floor(g.py);
							const bc = wrapC(Math.floor(g.px));
							const dr = br - ptr;
							const dc = bc - ptc;
							if (dr * dr + dc * dc > 64) return { r: ptr, c: ptc };
							return g.def.scatter;
						}
						default:
							return g.def.scatter;
					}
				}

				function decideGhost(g) {
					const tr = g.tr;
					const tc = g.tc;
					let target;
					let doorOk;
					if (g.mode === 'eyes') {
						target = HOUSE_CENTER;
						doorOk = true;
					} else if (inHouseRegion(tr, tc)) {
						target = EXIT_TILE;
						doorOk = true;
					} else if (g.frightened) {
						target = null;
						doorOk = false;
					} else {
						target = ghostTarget(g);
						doorOk = false;
					}
					const options = [];
					for (const d of DIRS4) {
						if (d.x === -g.dir.x && d.y === -g.dir.y) continue; // no reverse
						const nr = tr + d.y;
						const nc = tc + d.x;
						if (isWall(nr, nc)) continue;
						if (isDoor(nr, nc) && !doorOk) continue;
						options.push(d);
					}
					if (options.length === 0) {
						g.dir = { x: -g.dir.x, y: -g.dir.y };
						return;
					}
					if (target === null) {
						g.dir = options[(Math.random() * options.length) | 0];
						return;
					}
					const tgtR = Math.max(0, Math.min(ROWS - 1, target.r));
					const tgtC = Math.max(0, Math.min(COLS - 1, wrapC(target.c)));
					computeField(tgtR, tgtC, doorOk);
					let best = null;
					let bestD = Infinity;
					for (const o of options) {
						const nr = tr + o.y;
						const nc = wrapC(tc + o.x);
						if (nr < 0 || nr >= ROWS) continue;
						const d = field[nr * COLS + nc];
						if (d >= 0 && d < bestD) {
							bestD = d;
							best = o;
						}
					}
					g.dir = best || options[0];
				}

				function onGhostCenter(g, tr, tc) {
					g.tr = tr;
					g.tc = tc;
					if (g.mode === 'eyes' && inHouseRegion(tr, tc)) {
						// respawn and leave immediately
						g.mode = 'normal';
						g.frightened = false;
						g.px = HOUSE_CENTER.c + 0.5;
						g.py = HOUSE_CENTER.r + 0.5;
						g.basePy = g.py;
						g.dir = { x: 0, y: -1 };
						g.waiting = false;
						if (st.frightTimer > 0) g.frightened = true;
						return;
					}
					decideGhost(g);
				}

				// --- input ----------------------------------------------------
				function setDesired(x, y) {
					const pac = st.pac;
					pac.desired = { x, y };
					if (pac.dir.x || pac.dir.y) {
						if (x === -pac.dir.x && y === -pac.dir.y) {
							pac.dir = { x, y }; // instant reversal
						}
					} else {
						const tr = Math.floor(pac.py);
						const tc = wrapC(Math.floor(pac.px));
						if (pacPassable(tr + y, tc + x)) {
							pac.dir = { x, y };
							pac.desired = null;
						}
					}
				}

				function pressStart() {
					sound.unlock();
					if (st.phase === 'gameover') {
						if (st.time - st.gameOverAt > 0.8) newGame();
						return;
					}
					if (st.phase === 'ready' && st.readyTimer > 0.4) {
						st.readyTimer = 0.4; // skip most of the countdown
					}
				}

				function togglePause() {
					if (st.phase === 'playing' || st.phase === 'ready') {
						st.paused = !st.paused;
					}
				}

				// Bridge for the touch-only header pause button.
				pauseToggleRef.current = togglePause;

				function toggleMute() {
					sound.setMuted(!sound.muted);
					setMuted(sound.muted);
				}

				// --- touch swipe steering ---------------------------------
				// One anchor per pointerId so several fingers can steer at
				// once; a swipe past the threshold sets Pac-Man's desired
				// direction, then re-anchors so one long drag can chain
				// direction changes. Mouse clicks keep the old tap-to-start
				// behavior (pressStart) untouched.
				const SWIPE_PX = 18;
				const swipeAnchors = new Map();

				function onPointerDown(event) {
					event.preventDefault();
					swipeAnchors.set(event.pointerId, {
						x: event.clientX,
						y: event.clientY,
					});
					pressStart();
				}

				function onPointerMove(event) {
					const anchor = swipeAnchors.get(event.pointerId);
					if (!anchor) return;
					const dx = event.clientX - anchor.x;
					const dy = event.clientY - anchor.y;
					if (Math.abs(dx) < SWIPE_PX && Math.abs(dy) < SWIPE_PX) {
						return;
					}
					if (Math.abs(dx) >= Math.abs(dy)) {
						setDesired(dx > 0 ? 1 : -1, 0);
					} else {
						setDesired(0, dy > 0 ? 1 : -1);
					}
					// Re-anchor so the same drag can steer again.
					anchor.x = event.clientX;
					anchor.y = event.clientY;
				}

				function onPointerEnd(event) {
					swipeAnchors.delete(event.pointerId);
				}

				function onKeyDown(event) {
					const target = event.target;
					if (
						target &&
						(target.tagName === 'INPUT' ||
							target.tagName === 'TEXTAREA' ||
							target.tagName === 'SELECT' ||
							target.isContentEditable)
					) {
						return;
					}
					let handled = true;
					switch (event.key) {
						case 'ArrowUp':
						case 'w':
						case 'W':
							setDesired(0, -1);
							break;
						case 'ArrowDown':
						case 's':
						case 'S':
							setDesired(0, 1);
							break;
						case 'ArrowLeft':
						case 'a':
						case 'A':
							setDesired(-1, 0);
							break;
						case 'ArrowRight':
						case 'd':
						case 'D':
							setDesired(1, 0);
							break;
						case ' ':
						case 'Enter':
							pressStart();
							break;
						case 'p':
						case 'P':
							togglePause();
							break;
						case 'm':
						case 'M':
							toggleMute();
							break;
						default:
							handled = false;
					}
					if (handled) event.preventDefault();
				}

				function onVisibility() {
					if (document.visibilityState === 'hidden' && st.phase === 'playing') {
						st.paused = true;
					}
				}

				// --- update ----------------------------------------------------
				function update(dt) {
					st.time += dt;
					switch (st.phase) {
						case 'ready':
							st.readyTimer -= dt;
							if (st.readyTimer <= 0) st.phase = 'playing';
							break;
						case 'playing':
							updatePlaying(dt);
							break;
						case 'dying':
							st.dyingTimer -= dt;
							if (st.dyingTimer <= 0) afterDeath();
							break;
						case 'levelclear':
							st.clearTimer -= dt;
							if (st.clearTimer <= 0) nextLevel();
							break;
					}
				}

				function updatePlaying(dt) {
					// fright timer
					if (st.frightTimer > 0) {
						st.frightTimer -= dt;
						if (st.frightTimer <= 0) {
							st.frightTimer = 0;
							for (const g of st.ghosts) g.frightened = false;
						}
					}
					// mode waves (timer pauses during fright, classic behaviour)
					if (st.frightTimer <= 0 && st.modeIndex < MODE_WAVES.length - 1) {
						st.modeTimer += dt;
						if (st.modeTimer >= MODE_WAVES[st.modeIndex][1]) {
							st.modeIndex++;
							st.modeTimer = 0;
							for (const g of st.ghosts) {
								if (g.mode !== 'eyes' && !g.frightened && (g.dir.x || g.dir.y)) {
									g.dir = { x: -g.dir.x, y: -g.dir.y };
								}
							}
						}
					}
					// fruit lifetime
					if (st.fruit.active) {
						st.fruit.timer -= dt;
						if (st.fruit.timer <= 0) {
							st.fruit.active = false;
						} else {
							const dx = st.pac.px - FRUIT_TILE.x;
							const dy = st.pac.py - FRUIT_TILE.y;
							if (dx * dx + dy * dy < 0.3) {
								st.fruit.active = false;
								st.score += fruitValue(st.level);
								sound.fruit();
								checkExtraLife();
							}
						}
					}
					// pac
					const pac = st.pac;
					let speed = pacSpeed(st.level);
					moveEntity(pac, speed * dt, onPacCenter);
					if (st.phase !== 'playing') return; // level cleared mid-move
					// ghosts
					for (const g of st.ghosts) {
						if (g.mode === 'eyes') {
							moveEntity(g, EYES_SPEED * dt, onGhostCenter);
						} else if (g.waiting) {
							g.releaseTimer -= dt;
							g.py = g.basePy + Math.sin(st.time * 5 + g.def.release * 3) * 0.06;
							if (g.releaseTimer <= 0) {
								g.waiting = false;
								g.py = g.basePy;
								if (st.frightTimer > 0) g.frightened = true;
							}
						} else {
							let gSpeed = ghostSpeed(st.level);
							if (g.frightened) gSpeed = frightSpeed(st.level);
							if (g.def.name === 'blinky' && st.dotsLeft <= elroyThreshold(st.level)) {
								gSpeed *= 1.12;
							}
							if (inTunnel(g.tr, g.tc)) gSpeed *= 0.55;
							moveEntity(g, gSpeed * dt, onGhostCenter);
						}
					}
					// collisions
					for (const g of st.ghosts) {
						if (g.mode === 'eyes' || g.waiting) continue;
						let dx = Math.abs(st.pac.px - g.px);
						dx = Math.min(dx, COLS - dx);
						const dy = st.pac.py - g.py;
						if (dx * dx + dy * dy < 0.36) {
							if (g.frightened) {
								g.mode = 'eyes';
								g.frightened = false;
								st.frightCombo = Math.min(st.frightCombo + 1, 4);
								st.score += 200 * Math.pow(2, st.frightCombo - 1);
								sound.eatGhost();
								checkExtraLife();
							} else {
								st.phase = 'dying';
								st.dyingTimer = DYING_TIME;
								sound.death();
								return;
							}
						}
					}
				}

				// --- UI sync (per-frame change detection) ----------------------
				let uiScore = st.score;
				let uiLives = st.lives;
				let uiLevel = st.level;
				let uiPaused = st.paused;
				function syncUi() {
					if (st.score !== uiScore) {
						uiScore = st.score;
						setScore(st.score);
					}
					if (st.lives !== uiLives) {
						uiLives = st.lives;
						setLives(st.lives);
					}
					if (st.level !== uiLevel) {
						uiLevel = st.level;
						setLevel(st.level);
					}
					if (st.paused !== uiPaused) {
						uiPaused = st.paused;
						setPausedUI(st.paused);
					}
				}

				// --- rendering -------------------------------------------------
				function renderWalls(mc, color, doorColor) {
					mc.strokeStyle = color;
					mc.lineCap = 'round';
					mc.lineJoin = 'round';
					// pass 1: soft halo, pass 2: crisp core
					const passes = [
						{ width: 0.24, alpha: 0.28 },
						{ width: 0.09, alpha: 1 },
					];
					for (const pass of passes) {
						mc.globalAlpha = pass.alpha;
						mc.lineWidth = pass.width;
						mc.beginPath();
						for (let r = 0; r < ROWS; r++) {
							for (let c = 0; c < COLS; c++) {
								if (walls[r * COLS + c] !== 1) continue;
								// top edge (neighbor above not wall)
								if (!isWall(r - 1, c)) {
									mc.moveTo(c, r);
									mc.lineTo(c + 1, r);
								}
								// bottom edge
								if (!isWall(r + 1, c)) {
									mc.moveTo(c, r + 1);
									mc.lineTo(c + 1, r + 1);
								}
								// left edge
								if (!isWall(r, c - 1)) {
									mc.moveTo(c, r);
									mc.lineTo(c, r + 1);
								}
								// right edge
								if (!isWall(r, c + 1)) {
									mc.moveTo(c + 1, r);
									mc.lineTo(c + 1, r + 1);
								}
							}
						}
						mc.stroke();
					}
					// ghost-house door
					mc.globalAlpha = 1;
					mc.strokeStyle = doorColor;
					mc.lineWidth = 0.14;
					mc.beginPath();
					mc.moveTo(13, 12.5);
					mc.lineTo(15, 12.5);
					mc.stroke();
				}

				function drawPellets(c2) {
					c2.fillStyle = '#ffb897';
					for (let r = 0; r < ROWS; r++) {
						for (let c = 0; c < COLS; c++) {
							const p = pellets[r * COLS + c];
							if (p === 1) {
								c2.beginPath();
								c2.arc(c + 0.5, r + 0.5, 0.12, 0, Math.PI * 2);
								c2.fill();
							} else if (p === 2) {
								const pulse = 0.28 + 0.06 * Math.sin(st.time * 6);
								c2.beginPath();
								c2.arc(c + 0.5, r + 0.5, pulse, 0, Math.PI * 2);
								c2.fill();
							}
						}
					}
				}

				function drawFruit(c2) {
					if (!st.fruit.active) return;
					const x = FRUIT_TILE.x;
					const y = FRUIT_TILE.y;
					// simple cherry: two red circles + stem
					c2.strokeStyle = '#2e7d32';
					c2.lineWidth = 0.08;
					c2.beginPath();
					c2.moveTo(x - 0.22, y - 0.05);
					c2.quadraticCurveTo(x, y - 0.5, x + 0.18, y - 0.42);
					c2.moveTo(x + 0.22, y + 0.02);
					c2.quadraticCurveTo(x + 0.1, y - 0.4, x + 0.18, y - 0.42);
					c2.stroke();
					c2.fillStyle = '#d32f2f';
					c2.beginPath();
					c2.arc(x - 0.24, y + 0.12, 0.24, 0, Math.PI * 2);
					c2.fill();
					c2.beginPath();
					c2.arc(x + 0.24, y + 0.18, 0.24, 0, Math.PI * 2);
					c2.fill();
				}

				function drawPac(c2) {
					const pac = st.pac;
					const R = 0.48;
					let mouth = 0.05 * Math.PI;
					if (st.phase === 'dying') {
						const p = 1 - st.dyingTimer / DYING_TIME; // 0 → 1
						mouth = Math.min(0.95, p * 1.3) * Math.PI;
						if (p > 0.85) {
							c2.globalAlpha = Math.max(0, 1 - (p - 0.85) / 0.15);
						}
					} else if (pac.dir.x || pac.dir.y) {
						mouth = (0.08 + 0.24 * Math.abs(Math.sin(st.time * 10))) * Math.PI;
					}
					const angle = pac.dir.x > 0 ? 0 : pac.dir.x < 0 ? Math.PI : pac.dir.y > 0 ? Math.PI / 2 : -Math.PI / 2;
					c2.fillStyle = '#ffe600';
					c2.beginPath();
					c2.moveTo(pac.px, pac.py);
					c2.arc(pac.px, pac.py, R, angle + mouth, angle - mouth + Math.PI * 2);
					c2.closePath();
					c2.fill();
					c2.globalAlpha = 1;
				}

				function drawGhost(c2, g) {
					const R = 0.48;
					const x = g.px;
					const y = g.py;
					const eyesOnly = g.mode === 'eyes';
					if (!eyesOnly) {
						const flashing = g.frightened && st.frightTimer < 2 && Math.floor(st.frightTimer * 5) % 2 === 0;
						c2.fillStyle = g.frightened ? (flashing ? '#f8f8f8' : '#2121de') : g.def.color;
						c2.beginPath();
						// dome
						c2.arc(x, y - 0.05, R, Math.PI, 0);
						// skirt: four downward lobes
						const skirtY = y + R * 0.75;
						c2.lineTo(x + R, skirtY);
						const lobes = 4;
						const lw = (R * 2) / lobes;
						for (let i = 0; i < lobes; i++) {
							const x0 = x + R - i * lw;
							const x1 = x0 - lw;
							c2.quadraticCurveTo(x0 - lw / 2, skirtY + 0.22, x1, skirtY);
						}
						c2.closePath();
						c2.fill();
					}
					// eyes
					const dirX = g.dir.x;
					const dirY = g.dir.y;
					const ex = x + dirX * 0.1;
					const ey = y - 0.12 + dirY * 0.1;
					if (g.frightened && !eyesOnly) {
						// square red eyes + zigzag mouth
						c2.fillStyle = '#d32f2f';
						c2.fillRect(ex - 0.26, ey - 0.1, 0.16, 0.16);
						c2.fillRect(ex + 0.1, ey - 0.1, 0.16, 0.16);
						c2.strokeStyle = '#d32f2f';
						c2.lineWidth = 0.06;
						c2.beginPath();
						c2.moveTo(x - 0.3, y + 0.22);
						c2.lineTo(x - 0.15, y + 0.12);
						c2.lineTo(x, y + 0.22);
						c2.lineTo(x + 0.15, y + 0.12);
						c2.lineTo(x + 0.3, y + 0.22);
						c2.stroke();
					} else {
						c2.fillStyle = '#ffffff';
						c2.beginPath();
						c2.arc(ex - 0.18, ey, 0.15, 0, Math.PI * 2);
						c2.fill();
						c2.beginPath();
						c2.arc(ex + 0.18, ey, 0.15, 0, Math.PI * 2);
						c2.fill();
						c2.fillStyle = '#2121de';
						c2.beginPath();
						c2.arc(ex - 0.18 + dirX * 0.06, ey + dirY * 0.06, 0.075, 0, Math.PI * 2);
						c2.fill();
						c2.beginPath();
						c2.arc(ex + 0.18 + dirX * 0.06, ey + dirY * 0.06, 0.075, 0, Math.PI * 2);
						c2.fill();
					}
				}

				function roundRect(c2, x, y, w, hh, r) {
					c2.beginPath();
					c2.moveTo(x + r, y);
					c2.arcTo(x + w, y, x + w, y + hh, r);
					c2.arcTo(x + w, y + hh, x, y + hh, r);
					c2.arcTo(x, y + hh, x, y, r);
					c2.arcTo(x, y, x + w, y, r);
					c2.closePath();
				}

				function drawOverlays(c2) {
					const cxT = COLS / 2;
					const touchUI = devRef.current.touchUI;
					if (st.paused) {
						c2.fillStyle = 'rgba(0,0,0,0.6)';
						c2.fillRect(0, 0, COLS * tSize, ROWS * tSize);
						c2.textAlign = 'center';
						c2.textBaseline = 'middle';
						c2.fillStyle = '#ffffff';
						c2.font = `bold ${tSize * 1.2}px system-ui, sans-serif`;
						c2.fillText(t('game.paused'), cxT * tSize, 14.5 * tSize);
						c2.fillStyle = 'rgba(255,255,255,0.75)';
						c2.font = `${tSize * 0.6}px system-ui, sans-serif`;
						c2.fillText(
							touchUI ? t('game.resumeTouch') : t('game.resume'),
							cxT * tSize,
							16.3 * tSize,
						);
					} else if (st.phase === 'ready') {
						c2.fillStyle = '#ffe600';
						c2.font = `bold ${tSize * 1.1}px system-ui, sans-serif`;
						c2.textAlign = 'center';
						c2.textBaseline = 'middle';
						c2.fillText(t('game.ready'), cxT * tSize, 17.6 * tSize);
						c2.fillStyle = 'rgba(255,255,255,0.75)';
						c2.font = `${tSize * 0.55}px system-ui, sans-serif`;
						c2.fillText(
							touchUI ? t('game.controlsTouch') : t('game.controls'),
							cxT * tSize,
							19.2 * tSize,
						);
					} else if (st.phase === 'gameover') {
						c2.fillStyle = 'rgba(0,0,0,0.72)';
						const bw = 18 * tSize;
						const bh = 7 * tSize;
						roundRect(c2, (COLS * tSize - bw) / 2, 11 * tSize, bw, bh, tSize * 0.5);
						c2.fill();
						c2.textAlign = 'center';
						c2.textBaseline = 'middle';
						c2.fillStyle = '#ff5252';
						c2.font = `bold ${tSize * 1.0}px system-ui, sans-serif`;
						c2.fillText(t('game.over'), cxT * tSize, 12.6 * tSize);
						c2.fillStyle = '#ffffff';
						c2.font = `${tSize * 0.62}px system-ui, sans-serif`;
						c2.fillText(`${t('game.score')}: ${st.score}   ${t('game.best')}: ${Math.max(readBest(), st.score)}`, cxT * tSize, 14.2 * tSize);
						if (st.time - st.gameOverAt > 0.8) {
							c2.fillStyle = 'rgba(255,255,255,0.75)';
							c2.font = `${tSize * 0.5}px system-ui, sans-serif`;
							c2.fillText(
								devRef.current.touchUI
									? t('game.retryTouch')
									: t('game.retry'),
								cxT * tSize,
								15.8 * tSize,
							);
						}
					}
				}

				function draw() {
					ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
					ctx2d.clearRect(0, 0, vw, vh);
					if (tSize <= 0 || vw <= 0) return;
					ctx2d.save();
					ctx2d.translate(ox, oy);
					ctx2d.scale(tSize, tSize);
					// maze (with level-clear flash)
					const flashOn = st.phase === 'levelclear' && Math.floor(st.clearTimer * 6) % 2 === 0;
					if (flashOn) {
						ctx2d.globalAlpha = 0.35;
					}
					ctx2d.drawImage(mazeCanvas, 0, 0, COLS, ROWS);
					ctx2d.globalAlpha = 1;
					if (st.phase !== 'levelclear') {
						drawPellets(ctx2d);
					}
					if (st.phase === 'playing') {
						drawFruit(ctx2d);
					}
					if (st.phase === 'ready' || st.phase === 'playing') {
						for (const g of st.ghosts) drawGhost(ctx2d, g);
					}
					if (st.phase === 'ready' || st.phase === 'playing' || st.phase === 'dying') {
						drawPac(ctx2d);
					}
					ctx2d.restore();
					// overlays (screen space, but sized in tiles via ox/oy)
					ctx2d.save();
					ctx2d.translate(ox, oy);
					drawOverlays(ctx2d);
					ctx2d.restore();
				}

				// --- main loop ---------------------------------------------------
				let raf = 0;
				let last = performance.now();
				function frame(now) {
					const dt = Math.min(0.05, (now - last) / 1000);
					last = now;
					if (!st.paused) update(dt);
					syncUi();
					if (st.level !== mazeLevel) rebuildMaze();
					draw();
					raf = requestAnimationFrame(frame);
				}

				// --- setup ---------------------------------------------------------
				newGame();
				const ro = new ResizeObserver(resize);
				ro.observe(wrap);
				resize();
				if (vw === 0) {
					// panel not laid out yet; use a sane fallback until RO fires
					vw = 560;
					vh = 640;
					computeView();
					rebuildMaze();
				}
				raf = requestAnimationFrame(frame);
				canvas.addEventListener('pointerdown', onPointerDown);
				canvas.addEventListener('pointermove', onPointerMove);
				canvas.addEventListener('pointerup', onPointerEnd);
				canvas.addEventListener('pointercancel', onPointerEnd);
				window.addEventListener('keydown', onKeyDown);
				document.addEventListener('visibilitychange', onVisibility);

				return () => {
					cancelAnimationFrame(raf);
					ro.disconnect();
					canvas.removeEventListener('pointerdown', onPointerDown);
					canvas.removeEventListener('pointermove', onPointerMove);
					canvas.removeEventListener('pointerup', onPointerEnd);
					canvas.removeEventListener('pointercancel', onPointerEnd);
					window.removeEventListener('keydown', onKeyDown);
					document.removeEventListener('visibilitychange', onVisibility);
				};
			}, []);

			// --- JSX -------------------------------------------------------------
			const livesIcons = [];
			for (let i = 0; i < Math.max(0, lives - 1); i++) {
				livesIcons.push(h(PacManIcon, { key: i, size: 13, color: '#ffe600' }));
			}
			function onMuteClick() {
				const sound = soundRef.current;
				sound.unlock();
				sound.setMuted(!sound.muted);
				setMuted(sound.muted);
			}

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
					h('div', { style: { fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap' } }, t('panel.label')),
					h(
						'div',
						{ style: { display: 'flex', alignItems: 'center', gap: 3 }, 'aria-label': `${t('game.lives')}: ${lives}` },
						livesIcons,
					),
					h(
						'div',
						{
							style: {
								marginLeft: 'auto',
								display: 'flex',
								alignItems: 'center',
								gap: 12,
								fontSize: 13,
								color: 'var(--dsw-alias-label-secondary)',
								flexWrap: 'wrap',
							},
						},
						h('span', { style: { whiteSpace: 'nowrap' } }, `${t('game.score')}: ${score}`),
						h('span', { style: { whiteSpace: 'nowrap' } }, `${t('game.best')}: ${best}`),
						h('span', { style: { whiteSpace: 'nowrap' } }, `${t('game.level')}: ${level}`),
						h(
							'button',
							{
								type: 'button',
								onClick: onMuteClick,
								style: {
									border: '1px solid var(--dsw-alias-border-l1)',
									background: 'transparent',
									color: 'inherit',
									borderRadius: 6,
									padding: '2px 10px',
									fontSize: 12,
									cursor: 'pointer',
								},
							},
							muted ? t('game.unmute') : t('game.mute'),
						),
						// Touch-only pause button: tablets/phones have no P
						// key. Keyboard users keep the P shortcut as before.
						dev.touchUI
							? h(
									'button',
									{
										type: 'button',
										onClick: () => {
											if (pauseToggleRef.current) {
												pauseToggleRef.current();
											}
										},
										style: {
											border: '1px solid var(--dsw-alias-border-l1)',
											background: 'transparent',
											color: 'inherit',
											borderRadius: 6,
											padding: '2px 10px',
											fontSize: 12,
											cursor: 'pointer',
											touchAction: 'manipulation',
											whiteSpace: 'nowrap',
										},
									},
									pausedUI ? t('game.resumeBtn') : t('game.pauseBtn'),
								)
							: null,
					),
				),
				h(
					'div',
					{
						ref: wrapRef,
						style: { flex: 1, minHeight: 0, minWidth: 0, position: 'relative', overflow: 'hidden' },
					},
					h('canvas', {
						ref: canvasRef,
						style: {
							position: 'absolute',
							inset: 0,
							width: '100%',
							height: '100%',
							display: 'block',
							cursor: 'pointer',
							// 'none' keeps page scrolling / pinch-zoom from
							// stealing swipe steering; taps still reach
							// pointerdown. Mouse behavior is unaffected.
							touchAction: 'none',
						},
					}),
				),
			);
		}

		// ------------------------------------------------------------------
		// Plugin apply: locale, sidebar entry, main panel.
		// ------------------------------------------------------------------
		return {
			inject: ['slots', 'locale'],
			apply(ctx) {
				ctx.effect(() => ctx.locale.register(NS, dictionaries), 'pacman: dictionaries');
				const t = ctx.locale.bind(NS);
				ctx.slots.inject('sidebar.panellist', () =>
					ctx.slots.register(
						{
							name: 'sidebar.panellist',
							id: PANEL_ID,
							order: 21,
							locale: NS,
							label: () => t('panel.label'),
						},
						PacManIcon,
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
						PacManGame,
					),
				);
			},
		};
	},
});