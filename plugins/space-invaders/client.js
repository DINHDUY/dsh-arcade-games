/**
 * Space Invaders — DSH web client plugin.
 *
 * Registers:
 *  - a `sidebar.panellist` entry (left-nav icon + label), order 23
 *  - a `main` panel (keyed "space-invaders") rendering the canvas game
 *
 * The 1978 classic: a 55-alien fleet (squids 30 pts, crabs 20 pts, octopuses
 * 10 pts) that marches side to side, drops at the edges, and accelerates as
 * it thins out. One player bullet at a time, four erodible shields, alien
 * bombs, a mystery UFO worth 50–300 pts, three lives, an extra life at 1500
 * and every 3000 pts after, and waves that start lower and march faster.
 * The canvas fills the whole panel container (letterboxed 224×256 playfield);
 * chrome uses --dsw-alias-* theme tokens, canvas artwork uses literal game
 * colors. All UI strings go through ctx.locale (NS "spaceinvaders.panel").
 */
window.__ModuleLoader__.load({
	id: '@local/space-invaders',
	factory(require) {
		const React = require('react');
		const h = React.createElement;

		const NS = 'spaceinvaders.panel';
		const PANEL_ID = 'space-invaders';

		// ------------------------------------------------------------------
		// Locale dictionaries (all eight built-in locales).
		// ------------------------------------------------------------------
		const en = {
			'panel.label': 'Space Invaders',
			'game.score': 'Score',
			'game.best': 'Best',
			'game.wave': 'Wave',
			'game.lives': 'Lives',
			'game.ready': 'READY!',
			'game.over': 'GAME OVER',
			'game.paused': 'PAUSED',
			'game.resume': 'Press P to resume',
			'game.retry': 'Click or press Space to play again',
			'game.wavecleared': 'WAVE CLEARED',
			'game.controls': '← → move · Space fire · P pause · M mute',
			'game.controlsTouch': '◀ ▶ buttons move · FIRE fires',
			'game.retryTouch': 'Tap to play again',
			'game.resumeTouch': 'Tap Resume to continue',
			'game.pauseBtn': 'Pause',
			'game.resumeBtn': 'Resume',
			'game.fireBtn': 'FIRE',
			'game.mute': 'Mute',
			'game.unmute': 'Unmute',
		};
		const dictionaries = {
			en,
			zh: {
				'panel.label': '太空侵略者',
				'game.score': '得分',
				'game.best': '最高分',
				'game.wave': '波次',
				'game.lives': '生命',
				'game.ready': '准备！',
				'game.over': '游戏结束',
				'game.paused': '已暂停',
				'game.resume': '按 P 键继续',
				'game.retry': '点击或按空格键重新开始',
				'game.wavecleared': '波次清除',
				'game.controls': '← → 移动 · 空格 射击 · P 暂停 · M 静音',
				'game.controlsTouch': '◀ ▶ 按钮移动 · FIRE 射击',
				'game.retryTouch': '点击重新开始',
				'game.resumeTouch': '点击“继续”恢复游戏',
				'game.pauseBtn': '暂停',
				'game.resumeBtn': '继续',
				'game.fireBtn': '射击',
				'game.mute': '静音',
				'game.unmute': '取消静音',
			},
			ja: {
				'panel.label': 'スペースインベーダー',
				'game.score': 'スコア',
				'game.best': 'ベスト',
				'game.wave': 'ウェーブ',
				'game.lives': 'のこり',
				'game.ready': 'よーい！',
				'game.over': 'ゲームオーバー',
				'game.paused': '一時停止',
				'game.resume': 'Pキーで再開',
				'game.retry': 'クリックまたはスペースキーで再スタート',
				'game.wavecleared': 'ウェーブクリア！',
				'game.controls': '← → 移動 · スペース 撃つ · P 一時停止 · M ミュート',
				'game.controlsTouch': '◀ ▶ ボタンで移動 · FIRE で撃つ',
				'game.retryTouch': 'タップでもう一度プレイ',
				'game.resumeTouch': '「再開」をタップで続行',
				'game.pauseBtn': '一時停止',
				'game.resumeBtn': '再開',
				'game.fireBtn': '撃つ',
				'game.mute': 'ミュート',
				'game.unmute': 'ミュート解除',
			},
			es: {
				'panel.label': 'Space Invaders',
				'game.score': 'Puntos',
				'game.best': 'Récord',
				'game.wave': 'Oleada',
				'game.lives': 'Vidas',
				'game.ready': '¡Preparados!',
				'game.over': 'Fin de la partida',
				'game.paused': 'En pausa',
				'game.resume': 'Pulsa P para continuar',
				'game.retry': 'Haz clic o pulsa Espacio para volver a jugar',
				'game.wavecleared': '¡Oleada superada!',
				'game.controls': '← → mover · Espacio disparar · P pausa · M silenciar',
				'game.controlsTouch': 'Botones ◀ ▶ para mover · FIRE dispara',
				'game.retryTouch': 'Toca para volver a jugar',
				'game.resumeTouch': 'Toca Reanudar para continuar',
				'game.pauseBtn': 'Pausa',
				'game.resumeBtn': 'Reanudar',
				'game.fireBtn': 'DISPARAR',
				'game.mute': 'Silenciar',
				'game.unmute': 'Activar el sonido',
			},
			fr: {
				'panel.label': 'Space Invaders',
				'game.score': 'Score',
				'game.best': 'Record',
				'game.wave': 'Vague',
				'game.lives': 'Vies',
				'game.ready': 'Prêt !',
				'game.over': 'Partie terminée',
				'game.paused': 'Pause',
				'game.resume': 'Appuyez sur P pour reprendre',
				'game.retry': 'Cliquez ou appuyez sur Espace pour rejouer',
				'game.wavecleared': 'Vague terminée',
				'game.controls': '← → bouger · Espace tirer · P pause · M muet',
				'game.controlsTouch': 'Boutons ◀ ▶ pour bouger · FIRE tire',
				'game.retryTouch': 'Appuyez pour rejouer',
				'game.resumeTouch': 'Appuyez sur Reprendre pour continuer',
				'game.pauseBtn': 'Pause',
				'game.resumeBtn': 'Reprendre',
				'game.fireBtn': 'TIRER',
				'game.mute': 'Couper le son',
				'game.unmute': 'Activer le son',
			},
			de: {
				'panel.label': 'Space Invaders',
				'game.score': 'Punkte',
				'game.best': 'Rekord',
				'game.wave': 'Welle',
				'game.lives': 'Leben',
				'game.ready': 'Bereit!',
				'game.over': 'Game over',
				'game.paused': 'Pausiert',
				'game.resume': 'Drücke P zum Fortsetzen',
				'game.retry': 'Klicke oder drücke Leertaste für einen Neustart',
				'game.wavecleared': 'Welle überstanden!',
				'game.controls': '← → bewegen · Leertaste feuern · P Pause · M stumm',
				'game.controlsTouch': '◀ ▶ Tasten bewegen · FIRE feuert',
				'game.retryTouch': 'Zum Neustart tippen',
				'game.resumeTouch': 'Tippe auf Fortsetzen',
				'game.pauseBtn': 'Pause',
				'game.resumeBtn': 'Fortsetzen',
				'game.fireBtn': 'FEUER',
				'game.mute': 'Stumm',
				'game.unmute': 'Ton an',
			},
			ru: {
				'panel.label': 'Space Invaders',
				'game.score': 'Счёт',
				'game.best': 'Рекорд',
				'game.wave': 'Волна',
				'game.lives': 'Жизни',
				'game.ready': 'Приготовиться!',
				'game.over': 'Игра окончена',
				'game.paused': 'Пауза',
				'game.resume': 'Нажмите P, чтобы продолжить',
				'game.retry': 'Нажмите пробел или щёлкните, чтобы сыграть снова',
				'game.wavecleared': 'Волна пройдена!',
				'game.controls': '← → движение · Пробел — огонь · P — пауза · M — звук',
				'game.controlsTouch': 'Кнопки ◀ ▶ — движение · FIRE — огонь',
				'game.retryTouch': 'Коснитесь, чтобы начать заново',
				'game.resumeTouch': 'Коснитесь «Продолжить»',
				'game.pauseBtn': 'Пауза',
				'game.resumeBtn': 'Продолжить',
				'game.fireBtn': 'ОГОНЬ',
				'game.mute': 'Выключить звук',
				'game.unmute': 'Включить звук',
			},
			pt: {
				'panel.label': 'Space Invaders',
				'game.score': 'Pontos',
				'game.best': 'Recorde',
				'game.wave': 'Onda',
				'game.lives': 'Vidas',
				'game.ready': 'Preparados!',
				'game.over': 'Fim de jogo',
				'game.paused': 'Em pausa',
				'game.resume': 'Pressione P para continuar',
				'game.retry': 'Clique ou pressione Espaço para jogar novamente',
				'game.wavecleared': 'Onda concluída!',
				'game.controls': '← → mover · Espaço atirar · P pausar · M silenciar',
				'game.controlsTouch': 'Botões ◀ ▶ movem · FIRE atira',
				'game.retryTouch': 'Toque para jogar de novo',
				'game.resumeTouch': 'Toque em Retomar para continuar',
				'game.pauseBtn': 'Pausa',
				'game.resumeBtn': 'Retomar',
				'game.fireBtn': 'ATIRAR',
				'game.mute': 'Silenciar',
				'game.unmute': 'Ativar o som',
			},
		};

		// ------------------------------------------------------------------
		// Touch support: auto-detect touch devices (phones / tablets). On
		// touch devices an on-screen ◀ ▶ + FIRE control bar and a header
		// pause button appear and hints switch to tap wording; keyboard
		// input (arrows / WASD / Space / P / M) always stays active.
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
		// Sprite bitmaps (string rows, 'X' = pixel on).
		// ------------------------------------------------------------------
		const SPRITES = {
			squid: [
				[
					'...XX...',
					'..XXXX..',
					'.XXXXXX.',
					'XX.XX.XX',
					'XXXXXXXX',
					'..X..X..',
					'.X.XX.X.',
					'X.X..X.X',
				],
				[
					'...XX...',
					'..XXXX..',
					'.XXXXXX.',
					'XX.XX.XX',
					'XXXXXXXX',
					'.X.XX.X.',
					'X......X',
					'.X....X.',
				],
			],
			crab: [
				[
					'..X.....X..',
					'...X...X...',
					'..XXXXXXX..',
					'.XX.XXX.XX.',
					'XXXXXXXXXXX',
					'X.XXXXXXX.X',
					'X.X.....X.X',
					'...XX.XX...',
				],
				[
					'..X.....X..',
					'X..X...X..X',
					'X.XXXXXXX.X',
					'XXX.XXX.XXX',
					'XXXXXXXXXXX',
					'.XXXXXXXXX.',
					'..X.....X..',
					'.X.......X.',
				],
			],
			octopus: [
				[
					'....XXXX....',
					'.XXXXXXXXXX.',
					'XXXXXXXXXXXX',
					'XXX..XX..XXX',
					'XXXXXXXXXXXX',
					'...XX..XX...',
					'..XX.XX.XX..',
					'XX........XX',
				],
				[
					'....XXXX....',
					'.XXXXXXXXXX.',
					'XXXXXXXXXXXX',
					'XXX..XX..XXX',
					'XXXXXXXXXXXX',
					'..XX....XX..',
					'.XX..XX..XX.',
					'..XX....XX..',
				],
			],
			player: [
				'......X......',
				'.....XXX.....',
				'.....XXX.....',
				'.XXXXXXXXXXX.',
				'XXXXXXXXXXXXX',
				'XXXXXXXXXXXXX',
				'XXXXXXXXXXXXX',
				'XX.XXXXXXX.XX',
			],
			explosion: [
				[
					'X...X....X...',
					'..X..X..X..X.',
					'.X.XXX.XXX.X.',
					'X.XXXXXXX.X.X',
					'.XXXXXXXXXXX.',
					'X.XXXXXXX.X.X',
					'.X.XX.XX.X.X.',
					'X..X.X.X..X.X',
				],
				[
					'.X..X....X..X',
					'X..X..X.X..X.',
					'..X.XXX.XX.X.',
					'.X.XXXXXXX.X.',
					'X.XXXXXXXX.XX',
					'.XXXXXXXXX.X.',
					'X.X.XX.X.XX.X',
					'.X..X...X..X.',
				],
			],
			ufo: [
				'.....XXXXXX.....',
				'...XXXXXXXXXX...',
				'..XXXXXXXXXXXX..',
				'.XXXXXXXXXXXXXX.',
				'XXXXXXXXXXXXXXXX',
				'..XXX..XX..XXX..',
				'...X........X...',
			],
			bombs: [
				[
					'.X.',
					'XX.',
					'.X.',
					'XX.',
					'.X.',
					'XX.',
					'.X.',
				],
				[
					'.X.',
					'XXX',
					'.X.',
					'.X.',
					'.X.',
					'XXX',
					'.X.',
				],
			],
		};
		const SHIELD_BMP = [
			'..XXXXXXX..',
			'.XXXXXXXXX.',
			'XXXXXXXXXXX',
			'XXXXXXXXXXX',
			'XXXXXXXXXXX',
			'XXX.....XXX',
			'XXX.....XXX',
			'XXX.....XXX',
		];

		// ------------------------------------------------------------------
		// Small helpers.
		// ------------------------------------------------------------------
		function drawBitmap(c, bmp, x, y, color) {
			c.fillStyle = color;
			for (let ry = 0; ry < bmp.length; ry++) {
				const row = bmp[ry];
				let runStart = -1;
				for (let rx = 0; rx <= row.length; rx++) {
					const on = rx < row.length && row[rx] === 'X';
					if (on && runStart < 0) {
						runStart = rx;
					} else if (!on && runStart >= 0) {
						c.fillRect(x + runStart, y + ry, rx - runStart, 1);
						runStart = -1;
					}
				}
			}
		}
		function rectHit(ax, ay, aw, ah, bx, by, bw, bh) {
			return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
		}
		function clamp(v, lo, hi) {
			return v < lo ? lo : v > hi ? hi : v;
		}
		function bitmapToRects(bmp) {
			const rects = [];
			bmp.forEach((row, y) => {
				for (let x = 0; x < row.length; x++) {
					if (row[x] === 'X') {
						rects.push(h('rect', { key: x + '-' + y, x, y, width: 1, height: 1 }));
					}
				}
			});
			return rects;
		}

		// ------------------------------------------------------------------
		// Icons (sidebar entry + header lives).
		// ------------------------------------------------------------------
		function InvaderIcon(props) {
			const size = props.size || 16;
			return h(
				'svg',
				{
					viewBox: '0 0 11 8',
					width: size,
					height: (size * 8) / 11,
					fill: props.color || 'currentColor',
					'aria-hidden': true,
					style: { display: 'block', flexShrink: 0 },
				},
				bitmapToRects(SPRITES.crab[0]),
			);
		}
		function PlayerIcon(props) {
			const size = props.size || 13;
			return h(
				'svg',
				{
					viewBox: '0 0 13 8',
					width: size,
					height: (size * 8) / 13,
					fill: props.color || 'currentColor',
					'aria-hidden': true,
					style: { display: 'block', flexShrink: 0 },
				},
				bitmapToRects(SPRITES.player),
			);
		}

		// ------------------------------------------------------------------
		// Persistence.
		// ------------------------------------------------------------------
		const BEST_KEY = 'space-invaders.best';
		const MUTE_KEY = 'space-invaders.muted';
		function readBest() {
			try {
				return parseInt(localStorage.getItem(BEST_KEY), 10) || 0;
			} catch (err) {
				return 0;
			}
		}
		function writeBest(value) {
			try {
				localStorage.setItem(BEST_KEY, String(value));
			} catch (err) {
				/* storage unavailable — ignore */
			}
		}
		function readMuted() {
			try {
				return localStorage.getItem(MUTE_KEY) === '1';
			} catch (err) {
				return false;
			}
		}

		// ------------------------------------------------------------------
		// WebAudio sound engine (lazy, unlocked on first user gesture).
		// ------------------------------------------------------------------
		function makeSound() {
			let actx = null;
			let muted = readMuted();
			function unlock() {
				if (!actx) {
					const AC = window.AudioContext || window.webkitAudioContext;
					if (!AC) return;
					try {
						actx = new AC();
					} catch (err) {
						actx = null;
						return;
					}
				}
				if (actx.state === 'suspended') {
					actx.resume().catch(() => {});
				}
			}
			function canPlay() {
				return !muted && actx && actx.state === 'running';
			}
			function tone(freq, dur, opts) {
				if (!canPlay()) return;
				const o = opts || {};
				const t0 = actx.currentTime + (o.delay || 0);
				const osc = actx.createOscillator();
				const gain = actx.createGain();
				osc.type = o.type || 'square';
				osc.frequency.setValueAtTime(freq, t0);
				if (o.slideTo) {
					osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.slideTo), t0 + dur);
				}
				gain.gain.setValueAtTime(o.vol || 0.05, t0);
				gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
				osc.connect(gain);
				gain.connect(actx.destination);
				osc.start(t0);
				osc.stop(t0 + dur + 0.02);
			}
			function noise(dur, vol) {
				if (!canPlay()) return;
				const n = Math.max(1, Math.floor(actx.sampleRate * dur));
				const buf = actx.createBuffer(1, n, actx.sampleRate);
				const data = buf.getChannelData(0);
				for (let i = 0; i < n; i++) {
					data[i] = (Math.random() * 2 - 1) * (1 - i / n);
				}
				const src = actx.createBufferSource();
				src.buffer = buf;
				const filter = actx.createBiquadFilter();
				filter.type = 'lowpass';
				filter.frequency.value = 900;
				const gain = actx.createGain();
				gain.gain.value = vol || 0.08;
				src.connect(filter);
				filter.connect(gain);
				gain.connect(actx.destination);
				src.start();
			}
			const MARCH = [130, 110, 92, 76];
			return {
				unlock,
				get muted() {
					return muted;
				},
				setMuted(value) {
					muted = !!value;
					try {
						localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
					} catch (err) {
						/* storage unavailable — ignore */
					}
				},
				shoot() {
					tone(880, 0.12, { slideTo: 220, vol: 0.04 });
				},
				alienDie() {
					tone(320, 0.16, { slideTo: 60, type: 'sawtooth', vol: 0.05 });
				},
				clash() {
					tone(500, 0.08, { slideTo: 900, vol: 0.03 });
				},
				playerDie() {
					noise(0.5, 0.12);
					tone(200, 0.5, { slideTo: 40, type: 'sawtooth', vol: 0.06 });
				},
				march(i) {
					tone(MARCH[i % 4], 0.09, { vol: 0.03 });
				},
				ufoHit() {
					tone(600, 0.25, { slideTo: 1200, vol: 0.05 });
					tone(900, 0.25, { slideTo: 300, delay: 0.12, vol: 0.05 });
				},
				extraLife() {
					tone(523, 0.12, { vol: 0.05 });
					tone(659, 0.12, { delay: 0.12, vol: 0.05 });
					tone(784, 0.2, { delay: 0.24, vol: 0.05 });
				},
				waveClear() {
					tone(392, 0.15, { vol: 0.05 });
					tone(523, 0.15, { delay: 0.15, vol: 0.05 });
					tone(659, 0.3, { delay: 0.3, vol: 0.05 });
				},
			};
		}

		// ------------------------------------------------------------------
		// Game constants (logical 224×256 playfield, like the arcade).
		// ------------------------------------------------------------------
		const W = 224;
		const H = 256;
		const CELL = 16; // fleet cell pitch
		const FLEET_X0 = 24;
		const FLEET_Y0 = 40;
		const PLAYER_Y = 216;
		const PLAYER_W = 13;
		const SHIELD_Y = 176;
		const SHIELD_XS = [26, 76, 126, 176];
		const GROUND_Y = 232;
		const BULLET_SPEED = 240;
		const PLAYER_SPEED = 95;
		const UFO_SPEED = 42;
		const FLEET_SIZE = 55;
		const ROW_TYPES = ['squid', 'crab', 'crab', 'octopus', 'octopus'];
		const ROW_POINTS = { squid: 30, crab: 20, octopus: 10 };
		const ALIEN_W = { squid: 8, crab: 11, octopus: 12 };

		function createState() {
			return {
				phase: 'ready', // ready | playing | dying | waveclear | gameover
				paused: false,
				time: 0,
				score: 0,
				best: readBest(),
				wave: 1,
				lives: 3,
				nextExtra: 1500,
				shots: 0,
				aliveCount: FLEET_SIZE,
				player: { x: W / 2 - PLAYER_W / 2 },
				keys: { left: false, right: false },
				bullet: null,
				bombs: [],
				aliens: [],
				fleet: null,
				shields: [],
				ufo: null,
				nextUfoAt: 8,
				popups: [],
				readyTimer: 2,
				waveClearTimer: 0,
				dieTimer: 0,
				gameOverAt: 0,
			};
		}

		// ------------------------------------------------------------------
		// Game component.
		// ------------------------------------------------------------------
		function SpaceInvadersGame(props) {
			const t = typeof (props && props.t) === 'function' ? props.t : (key) => en[key] || key;
			const wrapRef = React.useRef(null);
			const canvasRef = React.useRef(null);
			const [score, setScore] = React.useState(0);
			const [best, setBest] = React.useState(readBest);
			const [wave, setWave] = React.useState(1);
			const [lives, setLives] = React.useState(3);
			const [muted, setMuted] = React.useState(readMuted);
			const [pausedUI, setPausedUI] = React.useState(false);
			const soundRef = React.useRef(null);
			if (!soundRef.current) soundRef.current = makeSound();
			const stateRef = React.useRef(null);
			if (!stateRef.current) stateRef.current = createState();
			// Touch device auto-detection + bridge for the touch-only
			// header pause button and on-screen control bar.
			const dev = useDeviceInfo();
			const devRef = React.useRef(dev);
			devRef.current = dev;
			const ctlRef = React.useRef(null);

			React.useEffect(() => {
				const canvas = canvasRef.current;
				const wrap = wrapRef.current;
				if (!canvas || !wrap) return;
				const ctx2d = canvas.getContext('2d');
				const st = stateRef.current;
				const sound = soundRef.current;
				let dpr = Math.min(window.devicePixelRatio || 1, 2);
				let vw = 0;
				let vh = 0;

				// --- fleet / shields construction ---------------------------
				function buildFleet() {
					st.aliens = [];
					for (let row = 0; row < 5; row++) {
						for (let col = 0; col < 11; col++) {
							st.aliens.push({ row, col, type: ROW_TYPES[row], alive: true });
						}
					}
					st.fleet = {
						x: 0,
						y: Math.min(FLEET_Y0 + (st.wave - 1) * 8, FLEET_Y0 + 24),
						dir: 1,
						frame: 0,
						stepTimer: 0.4,
						marchIdx: 0,
					};
				}
				function buildShields() {
					st.shields = SHIELD_XS.map((x) => {
						const cells = new Uint8Array(88);
						for (let cy = 0; cy < 8; cy++) {
							const row = SHIELD_BMP[cy];
							for (let cx = 0; cx < 11; cx++) {
								if (row[cx] === 'X') cells[cy * 11 + cx] = 1;
							}
						}
						return { x, y: SHIELD_Y, cells };
					});
				}
				function alienRect(a) {
					const w = ALIEN_W[a.type];
					return {
						x: FLEET_X0 + st.fleet.x + a.col * CELL + (CELL - w) / 2,
						y: st.fleet.y + a.row * CELL,
						w,
						h: 8,
					};
				}

				// --- scoring / lives -----------------------------------------
				function addScore(n) {
					st.score += n;
					if (st.score > st.best) {
						st.best = st.score;
						writeBest(st.best);
					}
					while (st.score >= st.nextExtra) {
						st.lives += 1;
						st.nextExtra += 3000;
						sound.extraLife();
					}
				}
				function ufoPoints() {
					// Classic rule: every 15th shot hits the mystery ship for 300.
					if (st.shots % 15 === 0) return 300;
					const r = Math.random();
					return r < 0.5 ? 50 : r < 0.85 ? 100 : 150;
				}

				// --- game flow -------------------------------------------------
				function newGame() {
					st.score = 0;
					st.wave = 1;
					st.lives = 3;
					st.nextExtra = 1500;
					st.shots = 0;
					st.aliveCount = FLEET_SIZE;
					st.player.x = W / 2 - PLAYER_W / 2;
					st.bullet = null;
					st.bombs = [];
					st.ufo = null;
					st.popups = [];
					st.keys.left = false;
					st.keys.right = false;
					buildFleet();
					buildShields();
					st.nextUfoAt = 8 + Math.random() * 8;
					st.phase = 'ready';
					st.readyTimer = 2;
					st.paused = false;
				}
				function fire() {
					if (st.phase !== 'playing' || st.bullet) return;
					st.bullet = { x: st.player.x + PLAYER_W / 2 - 0.5, y: PLAYER_Y - 7 };
					st.shots += 1;
					sound.shoot();
				}
				function killPlayer() {
					if (st.phase !== 'playing') return;
					st.lives -= 1;
					st.phase = 'dying';
					st.dieTimer = 1.3;
					st.bullet = null;
					st.bombs = [];
					sound.playerDie();
				}

				// --- shields ---------------------------------------------------
				function shieldHit(px, py, radius) {
					const r2 = radius * radius;
					for (const s of st.shields) {
						if (
							px < s.x - radius ||
							px > s.x + 22 + radius ||
							py < s.y - radius ||
							py > s.y + 16 + radius
						) {
							continue;
						}
						let hit = false;
						for (let cy = 0; cy < 8; cy++) {
							for (let cx = 0; cx < 11; cx++) {
								if (!s.cells[cy * 11 + cx]) continue;
								const dx = s.x + cx * 2 + 1 - px;
								const dy = s.y + cy * 2 + 1 - py;
								if (dx * dx + dy * dy <= r2) {
									s.cells[cy * 11 + cx] = 0;
									hit = true;
								}
							}
						}
						if (hit) return true;
					}
					return false;
				}

				// --- projectiles ------------------------------------------------
				function collideBullet() {
					const b = st.bullet;
					// aliens
					for (const a of st.aliens) {
						if (!a.alive) continue;
						const r = alienRect(a);
						if (rectHit(b.x, b.y, 1, 7, r.x, r.y, r.w, r.h)) {
							a.alive = false;
							st.aliveCount -= 1;
							addScore(ROW_POINTS[a.type]);
							st.bullet = null;
							sound.alienDie();
							return;
						}
					}
					// mystery ship
					if (st.ufo && rectHit(b.x, b.y, 1, 7, st.ufo.x, st.ufo.y, 16, 7)) {
						const pts = ufoPoints();
						st.popups.push({
							x: st.ufo.x + 8,
							y: st.ufo.y + 3,
							text: String(pts),
							t: 0,
							life: 1.3,
						});
						addScore(pts);
						st.ufo = null;
						st.nextUfoAt = st.time + 12 + Math.random() * 10;
						st.bullet = null;
						sound.ufoHit();
						return;
					}
					// alien bombs cancel the player shot
					for (let i = st.bombs.length - 1; i >= 0; i--) {
						const bm = st.bombs[i];
						if (rectHit(b.x, b.y, 1, 7, bm.x, bm.y, 3, 7)) {
							st.bombs.splice(i, 1);
							st.bullet = null;
							sound.clash();
							return;
						}
					}
					// shields
					if (shieldHit(b.x + 0.5, b.y, 2.2)) {
						st.bullet = null;
					}
				}
				function maybeAlienFire() {
					if (st.bombs.length >= 2) return;
					const p = Math.min(0.5, 0.22 + st.wave * 0.04);
					if (Math.random() > p) return;
					const bottomByCol = new Map();
					for (const a of st.aliens) {
						if (!a.alive) continue;
						const cur = bottomByCol.get(a.col);
						if (!cur || a.row > cur.row) bottomByCol.set(a.col, a);
					}
					const shooters = Array.from(bottomByCol.values());
					if (!shooters.length) return;
					const shooter = shooters[(Math.random() * shooters.length) | 0];
					const r = alienRect(shooter);
					st.bombs.push({ x: r.x + r.w / 2 - 1.5, y: r.y + 8, t: 0 });
				}

				// --- fleet marching ---------------------------------------------
				function stepInterval() {
					// Faster as the fleet thins; faster each wave. Floor 30 ms.
					const ratio = st.aliveCount / FLEET_SIZE;
					return Math.max(0.03, 0.03 + 0.15 * ratio * ratio - (st.wave - 1) * 0.012);
				}
				function checkAlienHazards() {
					for (const a of st.aliens) {
						if (!a.alive) continue;
						const r = alienRect(a);
						if (r.y + r.h >= PLAYER_Y) {
							// Aliens landed: instant game over, whatever lives remain.
							st.lives = 0;
							st.phase = 'gameover';
							st.gameOverAt = st.time;
							st.bullet = null;
							st.bombs = [];
							sound.playerDie();
							return;
						}
						// Marching aliens erase shield cells they overlap.
						for (const s of st.shields) {
							if (!rectHit(r.x, r.y, r.w, r.h, s.x, s.y, 22, 16)) continue;
							for (let cy = 0; cy < 8; cy++) {
								for (let cx = 0; cx < 11; cx++) {
									if (!s.cells[cy * 11 + cx]) continue;
									const px = s.x + cx * 2 + 1;
									const py = s.y + cy * 2 + 1;
									if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
										s.cells[cy * 11 + cx] = 0;
									}
								}
							}
						}
					}
				}
				function stepFleet() {
					const f = st.fleet;
					let minX = Infinity;
					let maxX = -Infinity;
					for (const a of st.aliens) {
						if (!a.alive) continue;
						const r = alienRect(a);
						if (r.x < minX) minX = r.x;
						if (r.x + r.w > maxX) maxX = r.x + r.w;
					}
					if (minX === Infinity) return;
					const step = 2 * f.dir;
					if (minX + step < 4 || maxX + step > W - 4) {
						f.dir *= -1;
						f.y += 8; // edge drop
					} else {
						f.x += step;
					}
					f.frame ^= 1;
					sound.march(f.marchIdx);
					f.marchIdx = (f.marchIdx + 1) % 4;
					maybeAlienFire();
					checkAlienHazards();
				}
				function updateFleet(dt) {
					const f = st.fleet;
					f.stepTimer -= dt;
					if (f.stepTimer <= 0) {
						f.stepTimer = stepInterval();
						stepFleet();
					}
				}

				// --- mystery ship -------------------------------------------------
				function updateUfo(dt) {
					if (st.ufo) {
						st.ufo.x += st.ufo.dir * UFO_SPEED * dt;
						if ((st.ufo.dir > 0 && st.ufo.x > W + 4) || (st.ufo.dir < 0 && st.ufo.x < -20)) {
							st.ufo = null;
							st.nextUfoAt = st.time + 12 + Math.random() * 10;
						}
					} else if (st.time >= st.nextUfoAt) {
						const dir = Math.random() < 0.5 ? 1 : -1;
						st.ufo = { x: dir > 0 ? -16 : W, y: 16, dir };
					}
				}

				// --- per-frame update ---------------------------------------------
				function updatePlaying(dt) {
					const p = st.player;
					const dir = (st.keys.right ? 1 : 0) - (st.keys.left ? 1 : 0);
					if (dir !== 0) {
						p.x = clamp(p.x + dir * PLAYER_SPEED * dt, 8, W - 8 - PLAYER_W);
					}
					if (st.bullet) {
						st.bullet.y -= BULLET_SPEED * dt;
						if (st.bullet.y + 7 < 0) {
							st.bullet = null;
						} else {
							collideBullet();
						}
					}
					const bombSpeed = 80 + st.wave * 8;
					for (let i = st.bombs.length - 1; i >= 0; i--) {
						const b = st.bombs[i];
						b.y += bombSpeed * dt;
						b.t += dt;
						let dead = false;
						if (b.y > GROUND_Y) {
							dead = true;
						} else if (st.phase === 'playing' && rectHit(b.x, b.y, 3, 7, p.x, PLAYER_Y, PLAYER_W, 8)) {
							dead = true;
							killPlayer();
						} else if (shieldHit(b.x + 1.5, b.y + 3, 3)) {
							dead = true;
						}
						if (dead) st.bombs.splice(i, 1);
					}
					if (st.phase !== 'playing') return; // player died this frame
					updateFleet(dt);
					if (st.phase !== 'playing') return; // aliens landed this frame
					if (st.aliveCount === 0) {
						st.phase = 'waveclear';
						st.waveClearTimer = 2;
						st.bullet = null;
						st.bombs = [];
						st.ufo = null;
						sound.waveClear();
						return;
					}
					updateUfo(dt);
				}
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
							st.dieTimer -= dt;
							if (st.dieTimer <= 0) {
								if (st.lives > 0) {
									st.player.x = W / 2 - PLAYER_W / 2;
									st.phase = 'ready';
									st.readyTimer = 1.2;
								} else {
									st.phase = 'gameover';
									st.gameOverAt = st.time;
								}
							}
							break;
						case 'waveclear':
							st.waveClearTimer -= dt;
							if (st.waveClearTimer <= 0) {
								st.wave += 1;
								st.aliveCount = FLEET_SIZE;
								buildFleet();
								buildShields();
								st.player.x = W / 2 - PLAYER_W / 2;
								st.nextUfoAt = st.time + 8 + Math.random() * 8;
								st.phase = 'ready';
								st.readyTimer = 1.5;
							}
							break;
						default:
							break;
					}
					for (let i = st.popups.length - 1; i >= 0; i--) {
						const p = st.popups[i];
						p.t += dt;
						if (p.t > p.life) st.popups.splice(i, 1);
					}
				}

				// --- UI sync -------------------------------------------------------
				const uiCache = { score: -1, best: -1, wave: -1, lives: -1, paused: false };
				function syncUi() {
					if (st.score !== uiCache.score) {
						uiCache.score = st.score;
						setScore(st.score);
					}
					if (st.best !== uiCache.best) {
						uiCache.best = st.best;
						setBest(st.best);
					}
					if (st.wave !== uiCache.wave) {
						uiCache.wave = st.wave;
						setWave(st.wave);
					}
					if (st.lives !== uiCache.lives) {
						uiCache.lives = st.lives;
						setLives(st.lives);
					}
					if (st.paused !== uiCache.paused) {
						uiCache.paused = st.paused;
						setPausedUI(st.paused);
					}
				}

				// --- viewport --------------------------------------------------------
				function resize() {
					const rect = wrap.getBoundingClientRect();
					dpr = Math.min(window.devicePixelRatio || 1, 2);
					vw = Math.max(0, rect.width);
					vh = Math.max(0, rect.height);
					canvas.width = Math.max(1, Math.round(vw * dpr));
					canvas.height = Math.max(1, Math.round(vh * dpr));
				}

				// --- drawing -----------------------------------------------------------
				function drawOverlays() {
					ctx2d.textAlign = 'center';
					ctx2d.textBaseline = 'middle';
					if (st.phase === 'ready') {
						ctx2d.fillStyle = '#33ff66';
						ctx2d.font = 'bold 12px monospace';
						ctx2d.fillText(t('game.ready'), W / 2, 124);
						ctx2d.fillStyle = 'rgba(255, 255, 255, 0.55)';
						ctx2d.font = '7px monospace';
						ctx2d.fillText(
							devRef.current.touchUI
								? t('game.controlsTouch')
								: t('game.controls'),
							W / 2,
							140,
						);
					} else if (st.phase === 'waveclear') {
						ctx2d.fillStyle = '#33ff66';
						ctx2d.font = 'bold 11px monospace';
						ctx2d.fillText(t('game.wavecleared'), W / 2, 118);
						ctx2d.fillStyle = '#fff';
						ctx2d.font = 'bold 10px monospace';
						ctx2d.fillText(`${t('game.wave')}: ${st.wave + 1}`, W / 2, 134);
					} else if (st.phase === 'gameover') {
						ctx2d.fillStyle = '#ff5555';
						ctx2d.font = 'bold 12px monospace';
						ctx2d.fillText(t('game.over'), W / 2, 112);
						ctx2d.fillStyle = '#fff';
						ctx2d.font = '9px monospace';
						ctx2d.fillText(`${t('game.score')}: ${st.score}`, W / 2, 128);
						if (st.time - st.gameOverAt > 0.8) {
							ctx2d.fillStyle = 'rgba(255, 255, 255, 0.7)';
							ctx2d.font = '7px monospace';
							ctx2d.fillText(
								devRef.current.touchUI
									? t('game.retryTouch')
									: t('game.retry'),
								W / 2,
								142,
							);
						}
					}
					if (st.paused) {
						ctx2d.fillStyle = 'rgba(0, 0, 0, 0.6)';
						ctx2d.fillRect(0, 0, W, H);
						ctx2d.fillStyle = '#fff';
						ctx2d.font = 'bold 12px monospace';
						ctx2d.fillText(t('game.paused'), W / 2, 120);
						ctx2d.fillStyle = 'rgba(255, 255, 255, 0.7)';
						ctx2d.font = '7px monospace';
						ctx2d.fillText(
							devRef.current.touchUI
								? t('game.resumeTouch')
								: t('game.resume'),
							W / 2,
							134,
						);
					}
				}
				function draw() {
					ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
					ctx2d.fillStyle = '#000';
					ctx2d.fillRect(0, 0, vw, vh);
					if (vw <= 0 || vh <= 0) return;
					const scale = Math.min(vw / W, vh / H);
					const ox = (vw - W * scale) / 2;
					const oy = (vh - H * scale) / 2;
					ctx2d.save();
					ctx2d.translate(ox, oy);
					ctx2d.scale(scale, scale);
					ctx2d.imageSmoothingEnabled = false;

					// ground line
					ctx2d.fillStyle = '#33ff66';
					ctx2d.fillRect(0, GROUND_Y, W, 1);

					// shields
					for (const s of st.shields) {
						ctx2d.fillStyle = '#33ff66';
						for (let cy = 0; cy < 8; cy++) {
							for (let cx = 0; cx < 11; cx++) {
								if (s.cells[cy * 11 + cx]) {
									ctx2d.fillRect(s.x + cx * 2, s.y + cy * 2, 2, 2);
								}
							}
						}
					}

					// alien fleet
					const frame = st.fleet ? st.fleet.frame : 0;
					for (const a of st.aliens) {
						if (!a.alive) continue;
						const r = alienRect(a);
						drawBitmap(ctx2d, SPRITES[a.type][frame], Math.round(r.x), Math.round(r.y), '#fff');
					}

					// mystery ship
					if (st.ufo) {
						drawBitmap(ctx2d, SPRITES.ufo, Math.round(st.ufo.x), st.ufo.y, '#ff5555');
					}

					// alien bombs
					for (const b of st.bombs) {
						drawBitmap(ctx2d, SPRITES.bombs[Math.floor(b.t * 8) % 2], Math.round(b.x), Math.round(b.y), '#fff');
					}

					// player bullet
					if (st.bullet) {
						ctx2d.fillStyle = '#fff';
						ctx2d.fillRect(Math.round(st.bullet.x), Math.round(st.bullet.y), 1, 7);
					}

					// player / explosion
					if (st.phase === 'dying') {
						const f = Math.floor(st.dieTimer * 8) % 2;
						drawBitmap(ctx2d, SPRITES.explosion[f], Math.round(st.player.x), PLAYER_Y, '#fff');
					} else if (st.phase === 'ready' || st.phase === 'playing' || st.phase === 'waveclear') {
						drawBitmap(ctx2d, SPRITES.player, Math.round(st.player.x), PLAYER_Y, '#fff');
					}

					// score popups
					ctx2d.textAlign = 'center';
					ctx2d.textBaseline = 'middle';
					ctx2d.font = 'bold 8px monospace';
					for (const p of st.popups) {
						const alpha = Math.max(0, 1 - p.t / p.life);
						ctx2d.fillStyle = `rgba(255, 120, 120, ${alpha.toFixed(3)})`;
						ctx2d.fillText(p.text, p.x, p.y - p.t * 8);
					}

					drawOverlays();
					ctx2d.restore();
				}

				// --- main loop -----------------------------------------------------------
				let last = performance.now();
				let raf = 0;
				function frame(now) {
					const dt = Math.min(0.05, (now - last) / 1000);
					last = now;
					if (!st.paused) update(dt);
					syncUi();
					draw();
					raf = requestAnimationFrame(frame);
				}

				// --- input -----------------------------------------------------------------
				function isEditableTarget(el) {
					if (!el || !el.tagName) return false;
					const tag = el.tagName;
					return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
				}
				function onKeyDown(event) {
					if (isEditableTarget(event.target)) return;
					let handled = true;
					switch (event.key) {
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
						case ' ':
						case 'Enter':
							sound.unlock();
							if (st.phase === 'gameover' && st.time - st.gameOverAt > 0.8) {
								newGame();
							} else {
								fire();
							}
							break;
						case 'p':
						case 'P':
							if (st.phase === 'playing' || st.phase === 'ready') {
								st.paused = !st.paused;
							}
							break;
						case 'm':
						case 'M':
							sound.unlock();
							sound.setMuted(!sound.muted);
							setMuted(sound.muted);
							break;
						default:
							handled = false;
					}
					if (handled) event.preventDefault();
				}
				function onKeyUp(event) {
					switch (event.key) {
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
				function onPointerDown() {
					sound.unlock();
					if (st.phase === 'gameover' && st.time - st.gameOverAt > 0.8) {
						newGame();
					} else if (st.phase === 'ready') {
						st.readyTimer = Math.min(st.readyTimer, 0.2);
					}
				}
				function onVisibility() {
					if (document.hidden && st.phase === 'playing') {
						st.paused = true;
					}
				}

				// --- wire up -----------------------------------------------------------------
				newGame();
				resize();
				const ro = new ResizeObserver(resize);
				ro.observe(wrap);
				// Bridge for the touch-only on-screen controls + pause button
				// (render scope). Writes into the same state the keyboard
				// handlers use; keyboard input is never gated.
				ctlRef.current = {
					keys: st.keys,
					fireOrStart() {
						sound.unlock();
						if (st.phase === 'gameover' && st.time - st.gameOverAt > 0.8) {
							newGame();
						} else {
							fire();
						}
					},
					togglePause() {
						if (st.phase === 'playing' || st.phase === 'ready') {
							st.paused = !st.paused;
						}
					},
				};
				window.addEventListener('keydown', onKeyDown);
				window.addEventListener('keyup', onKeyUp);
				canvas.addEventListener('pointerdown', onPointerDown);
				document.addEventListener('visibilitychange', onVisibility);
				raf = requestAnimationFrame(frame);

				return () => {
					cancelAnimationFrame(raf);
					ro.disconnect();
					window.removeEventListener('keydown', onKeyDown);
					window.removeEventListener('keyup', onKeyUp);
					canvas.removeEventListener('pointerdown', onPointerDown);
					document.removeEventListener('visibilitychange', onVisibility);
				};
			}, []);

			// --- JSX -------------------------------------------------------------------------
			const livesIcons = [];
			for (let i = 0; i < Math.max(0, lives); i++) {
				livesIcons.push(h(PlayerIcon, { key: i, size: 13 }));
			}
			function onMuteClick() {
				const sound = soundRef.current;
				sound.unlock();
				sound.setMuted(!sound.muted);
				setMuted(sound.muted);
			}

			// --- touch-only on-screen controls ---------------------------------
			// Hold buttons write into the same st.keys flags the keyboard sets;
			// pointer capture keeps the hold alive when a finger slides off,
			// and every button tracks its own pointerId, so moving + firing
			// with two fingers at once works. Keyboard input is never gated.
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
					if (ctlRef.current) ctlRef.current.keys[keyName] = true;
				},
				onPointerUp: () => {
					if (ctlRef.current) ctlRef.current.keys[keyName] = false;
				},
				onPointerCancel: () => {
					if (ctlRef.current) ctlRef.current.keys[keyName] = false;
				},
			});
			const fireProps = {
				onPointerDown: (e) => {
					e.preventDefault();
					if (ctlRef.current) ctlRef.current.fireOrStart();
				},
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
						h('span', { style: { whiteSpace: 'nowrap' } }, `${t('game.wave')}: ${wave}`),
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
											if (ctlRef.current) {
												ctlRef.current.togglePause();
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
							// Keep page gestures from stealing taps on the
							// game surface; mouse behavior unaffected.
							touchAction: 'none',
						},
					}),
				),
				// Touch-only control bar: ◀ ▶ move + FIRE. Hidden on desktop
				// (arrows / WASD / Space remain the only inputs there).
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
								h(
									'button',
									{
										type: 'button',
										'aria-label': '◀',
										...holdProps('left'),
										style: ctlBtnStyle,
									},
									'◀',
								),
								h(
									'button',
									{
										type: 'button',
										'aria-label': '▶',
										...holdProps('right'),
										style: ctlBtnStyle,
									},
									'▶',
								),
							),
							h(
								'div',
								{ style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
								h(
									'button',
									{
										type: 'button',
										'aria-label': t('game.fireBtn'),
										...fireProps,
										style: { ...ctlBtnStyle, minWidth: 72, fontWeight: 700 },
									},
									t('game.fireBtn'),
								),
							),
						)
					: null,
			);
		}

		// ------------------------------------------------------------------
		// Plugin apply: locale, sidebar entry, main panel.
		// ------------------------------------------------------------------
		return {
			inject: ['slots', 'locale'],
			apply(ctx) {
				ctx.effect(() => ctx.locale.register(NS, dictionaries), 'space-invaders: dictionaries');
				const t = ctx.locale.bind(NS);
				ctx.slots.inject('sidebar.panellist', () =>
					ctx.slots.register(
						{
							name: 'sidebar.panellist',
							id: PANEL_ID,
							order: 23,
							locale: NS,
							label: () => t('panel.label'),
						},
						InvaderIcon,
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
						SpaceInvadersGame,
					),
				);
			},
		};
	},
});