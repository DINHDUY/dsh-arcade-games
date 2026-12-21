/**
 * Endless Runner — DSH web client plugin.
 *
 * Registers:
 *  - a `sidebar.panellist` entry (left-nav icon + label), order 32
 *  - a `main` panel (keyed "endless-runner") rendering the canvas game
 *
 * A Chrome-dino-style auto runner: the player is fixed on the left while
 * the world scrolls right-to-left and obstacles spawn at the right edge.
 * Jump with Space / ArrowUp / W / click / tap. The canvas is letterboxed
 * to a fixed 800x420 design resolution (device pixel ratio capped at 2).
 * Host chrome uses theme tokens (--dsw-alias-*); the canvas artwork uses
 * literal game colors by design. All UI strings go through ctx.locale
 * (namespace "endless-runner.panel").
 */
window.__ModuleLoader__.load({
	id: '@local/endless-runner',
	factory(require) {
		const React = require('react');
		const h = React.createElement;
		const { useEffect, useRef } = React;

		const NS = 'endless-runner.panel';
		const PANEL_ID = 'endless-runner';

		// ------------------------------------------------------------------
		// Locale dictionaries (all eight built-in locales, same key set).
		// ------------------------------------------------------------------
		const en = {
			'panel.label': 'Endless Runner',
			title: 'Endless Runner',
			score: 'Score',
			best: 'Best',
			start: 'Press Space or tap to start',
			controls: 'Space / ↑ / W / click or tap to jump',
			gameOver: 'Game over',
			retry: 'Press Space or tap to restart',
		};
		const zh = {
			'panel.label': '无尽跑酷',
			title: '无尽跑酷',
			score: '得分',
			best: '最高分',
			start: '按空格或点击开始',
			controls: '空格 / ↑ / W / 点击或触摸跳跃',
			gameOver: '游戏结束',
			retry: '按空格或点击重新开始',
		};
		const ja = {
			'panel.label': 'エンドレスランナー',
			title: 'エンドレスランナー',
			score: 'スコア',
			best: 'ベスト',
			start: 'スペースキーまたはタップでスタート',
			controls: 'スペース / ↑ / W / クリックまたはタップでジャンプ',
			gameOver: 'ゲームオーバー',
			retry: 'スペースキーまたはタップでリスタート',
		};
		const es = {
			'panel.label': 'Carrera infinita',
			title: 'Carrera infinita',
			score: 'Puntos',
			best: 'Récord',
			start: 'Pulsa Espacio o toca para empezar',
			controls: 'Espacio / ↑ / W / clic o toque para saltar',
			gameOver: 'Fin de la partida',
			retry: 'Pulsa Espacio o toca para reiniciar',
		};
		const fr = {
			'panel.label': 'Course infinie',
			title: 'Course infinie',
			score: 'Score',
			best: 'Record',
			start: 'Appuyez sur Espace ou touchez pour commencer',
			controls: 'Espace / ↑ / W / clic ou touché pour sauter',
			gameOver: 'Partie terminée',
			retry: 'Appuyez sur Espace ou touchez pour rejouer',
		};
		const de = {
			'panel.label': 'Endless Runner',
			title: 'Endless Runner',
			score: 'Punkte',
			best: 'Rekord',
			start: 'Leertaste drücken oder tippen zum Starten',
			controls: 'Leertaste / ↑ / W / Klick oder Tippen zum Springen',
			gameOver: 'Game over',
			retry: 'Leertaste drücken oder tippen für einen Neustart',
		};
		const ru = {
			'panel.label': 'Бесконечный бег',
			title: 'Бесконечный бег',
			score: 'Счёт',
			best: 'Рекорд',
			start: 'Нажмите пробел или коснитесь, чтобы начать',
			controls: 'Пробел / ↑ / W / клик или касание — прыжок',
			gameOver: 'Игра окончена',
			retry: 'Нажмите пробел или коснитесь, чтобы повторить',
		};
		const pt = {
			'panel.label': 'Corrida infinita',
			title: 'Corrida infinita',
			score: 'Pontos',
			best: 'Recorde',
			start: 'Pressione Espaço ou toque para começar',
			controls: 'Espaço / ↑ / W / clique ou toque para pular',
			gameOver: 'Fim de jogo',
			retry: 'Pressione Espaço ou toque para reiniciar',
		};
		const DICTS = { en, zh, ja, es, fr, de, ru, pt };

		// ------------------------------------------------------------------
		// Design geometry (logical pixels; the view is letterboxed to fit).
		// ------------------------------------------------------------------
		const VIEW_W = 800;
		const VIEW_H = 420;
		const GROUND_Y = 348; // top of the ground line
		const PLAYER_X = 112; // fixed player x (left of the body)
		const PLAYER_W = 30;
		const PLAYER_H = 46;
		const GRAVITY = 2600; // px/s^2
		const JUMP_V = -880; // px/s
		const BASE_SPEED = 300; // px/s at run start
		const MAX_SPEED = 640;
		const SPEED_RAMP = 6.5; // px/s gained per second of running
		const PX_PER_M = 12; // score unit: pixels per meter
		const HIGH_KEY = 'dsh.endless-runner.highScore';

		function clamp(v, lo, hi) {
			return Math.max(lo, Math.min(hi, v));
		}

		function loadHigh() {
			try {
				const v = Number(window.localStorage.getItem(HIGH_KEY));
				return Number.isFinite(v) && v > 0 ? v : 0;
			} catch {
				// Private browsing or storage disabled; session-only best.
				return 0;
			}
		}

		function saveHigh(value) {
			try {
				window.localStorage.setItem(HIGH_KEY, String(value));
			} catch {
				// Ignore; the best simply will not persist.
			}
		}

		// == LOGIC START (pure game state; no DOM access) ===================

		const OBSTACLES = {
			small: { w: 16, h: 40 },
			tall: { w: 24, h: 62 },
			spike: { w: 30, h: 26 },
			block: { w: 34, h: 30 },
		};

		function createRun() {
			return {
				phase: 'ready', // 'ready' | 'playing' | 'over'
				y: GROUND_Y - PLAYER_H,
				v: 0,
				grounded: true,
				dist: 0, // px traveled this run
				elapsed: 0, // s since the run started (keeps ticking when over)
				speed: BASE_SPEED,
				spawnIn: 1.1, // s until the next obstacle spawns
				obstacles: [],
				runPhase: 0, // leg-cycle animation clock
				overAt: 0,
				best: loadHigh(),
				newBest: false,
				rng: Math.random,
			};
		}

		function resetRun(st) {
			st.phase = 'ready';
			st.y = GROUND_Y - PLAYER_H;
			st.v = 0;
			st.grounded = true;
			st.dist = 0;
			st.elapsed = 0;
			st.speed = BASE_SPEED;
			st.spawnIn = 1.1;
			st.obstacles = [];
			st.runPhase = 0;
			st.overAt = 0;
			st.newBest = false;
		}

		function difficulty(st) {
			return clamp(st.elapsed / 75, 0, 1);
		}

		function scoreOf(st) {
			return Math.floor(st.dist / PX_PER_M);
		}

		function spawnObstacle(st) {
			const d = difficulty(st);
			const r = st.rng();
			let kind;
			if (d < 0.25) {
				kind = r < 0.65 ? 'small' : 'spike';
			} else if (d < 0.6) {
				kind = r < 0.4 ? 'small' : r < 0.7 ? 'spike' : r < 0.9 ? 'tall' : 'block';
			} else {
				kind = r < 0.3 ? 'small' : r < 0.55 ? 'tall' : r < 0.75 ? 'spike' : 'block';
			}

			// Sometimes send a cluster of small units that one jump clears.
			const cluster = r < d * 0.5;
			const count = cluster ? (d > 0.7 && st.rng() < 0.5 ? 3 : 2) : 1;
			const def = OBSTACLES[kind];
			const gapIn = 8;
			const totalW =
				count > 1 ? count * OBSTACLES.small.w + (count - 1) * gapIn : def.w;
			st.obstacles.push({
				x: VIEW_W + 20,
				kind: count > 1 ? 'cluster' : kind,
				count,
				w: totalW,
				h: count > 1 ? OBSTACLES.small.h : def.h,
			});

			// The interval shrinks with difficulty but always leaves enough
			// runway to land and jump again (jump airtime is ~0.68 s).
			const minI = Math.max(0.95, 1.5 - d * 0.4);
			const maxI = Math.max(minI + 0.4, 2.3 - d * 0.8);
			st.spawnIn = minI + st.rng() * (maxI - minI);
		}

		function collides(st) {
			// Player hitbox, slightly shrunk for forgiveness.
			const hx = PLAYER_X + 6;
			const hw = PLAYER_W - 12;
			const hy = st.y + 6;
			const hh = PLAYER_H - 10;
			for (const o of st.obstacles) {
				const ox = o.x + 3;
				const ow = o.w - 6;
				const oy = GROUND_Y - o.h + 3;
				const oh = o.h - 3;
				if (hx < ox + ow && hx + hw > ox && hy < oy + oh && hy + hh > oy) {
					return true;
				}
			}
			return false;
		}

		// Single entry point for "jump / start / restart" input. Returns
		// nothing; the caller inspects the state to react (e.g. sounds).
		function jumpInput(st, allowRestart) {
			if (st.phase === 'ready') {
				st.phase = 'playing';
			} else if (st.phase === 'over') {
				if (allowRestart && st.elapsed - st.overAt > 0.5) {
					resetRun(st);
				}
				return;
			}
			if (st.phase === 'playing' && st.grounded) {
				st.v = JUMP_V;
				st.grounded = false;
			}
		}

		// Advances the run by dt seconds. Returns true on the frame where a
		// collision ends the run (the caller handles best-score bookkeeping).
		function updateRun(st, dt) {
			if (st.phase === 'ready') {
				st.runPhase += dt * 6; // idle jog clock for the draw layer
				return false;
			}
			if (st.phase === 'over') {
				// Keep elapsed ticking so the restart-delay gate works.
				st.elapsed += dt;
				return false;
			}

			st.elapsed += dt;
			st.speed = Math.min(MAX_SPEED, BASE_SPEED + st.elapsed * SPEED_RAMP);
			st.dist += st.speed * dt;
			st.runPhase += dt * (st.speed / 22);

			// Player physics.
			st.v += GRAVITY * dt;
			st.y += st.v * dt;
			if (st.y >= GROUND_Y - PLAYER_H) {
				st.y = GROUND_Y - PLAYER_H;
				st.v = 0;
				st.grounded = true;
			}

			// Obstacles scroll in from the right edge.
			st.spawnIn -= dt;
			if (st.spawnIn <= 0) {
				spawnObstacle(st);
			}
			for (const o of st.obstacles) {
				o.x -= st.speed * dt;
			}
			st.obstacles = st.obstacles.filter((o) => o.x + o.w > -40);

			if (collides(st)) {
				st.phase = 'over';
				st.overAt = st.elapsed;
				return true;
			}
			return false;
		}

		// == LOGIC END ======================================================

		// ------------------------------------------------------------------
		// Tiny WebAudio synth (decorative; every call is failure-proof).
		// ------------------------------------------------------------------
		function makeSound() {
			let actx = null;
			function ensure() {
				if (!actx) {
					try {
						const Ctor = window.AudioContext || window.webkitAudioContext;
						if (Ctor) {
							actx = new Ctor();
						}
					} catch {
						actx = null;
					}
				}
				if (actx && actx.state === 'suspended') {
					actx.resume().catch(() => {});
				}
				return actx;
			}
			function blip(freq, dur, type, vol, slide) {
				const ac = ensure();
				if (!ac) {
					return;
				}
				try {
					const t0 = ac.currentTime;
					const osc = ac.createOscillator();
					const gain = ac.createGain();
					osc.type = type;
					osc.frequency.setValueAtTime(freq, t0);
					if (slide) {
						osc.frequency.exponentialRampToValueAtTime(
							Math.max(40, freq + slide),
							t0 + dur,
						);
					}
					gain.gain.setValueAtTime(vol, t0);
					gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
					osc.connect(gain);
					gain.connect(ac.destination);
					osc.start(t0);
					osc.stop(t0 + dur + 0.02);
				} catch {
					// Audio is decorative; ignore failures.
				}
			}
			return {
				unlock: ensure,
				jump: () => blip(500, 0.12, 'square', 0.04, 260),
				crash: () => blip(180, 0.3, 'sawtooth', 0.06, -120),
			};
		}

		// ------------------------------------------------------------------
		// Drawing helpers (canvas artwork; literal game colors by design).
		// ------------------------------------------------------------------
		function roundRect(ctx, x, y, w, hh, r) {
			const rr = Math.min(r, w / 2, hh / 2);
			ctx.beginPath();
			ctx.moveTo(x + rr, y);
			ctx.arcTo(x + w, y, x + w, y + hh, rr);
			ctx.arcTo(x + w, y + hh, x, y + hh, rr);
			ctx.arcTo(x, y + hh, x, y, rr);
			ctx.arcTo(x, y, x + w, y, rr);
			ctx.closePath();
		}

		function drawClouds(ctx, st) {
			ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
			const span = VIEW_W + 200;
			const drift = st.dist * 0.25;
			for (let i = 0; i < 4; i++) {
				const x = ((((i * 233 + 90 - drift) % span) + span) % span) - 100;
				const y = 48 + (i % 2) * 30 + i * 12;
				const s = 0.75 + (i % 3) * 0.3;
				ctx.beginPath();
				ctx.ellipse(x, y, 36 * s, 13 * s, 0, 0, Math.PI * 2);
				ctx.ellipse(x + 24 * s, y + 4 * s, 22 * s, 9 * s, 0, 0, Math.PI * 2);
				ctx.ellipse(x - 24 * s, y + 5 * s, 18 * s, 8 * s, 0, 0, Math.PI * 2);
				ctx.fill();
			}
		}

		function drawHills(ctx, st) {
			ctx.fillStyle = 'rgba(126, 190, 128, 0.4)';
			const drift = (st.dist * 0.12) % 260;
			for (let i = -1; i <= 4; i++) {
				const cx = i * 260 - drift + 130;
				ctx.beginPath();
				ctx.arc(cx, GROUND_Y, 92, Math.PI, 0);
				ctx.fill();
			}
		}

		function drawGround(ctx, st) {
			// Soil band below the line.
			ctx.fillStyle = '#e7d9b8';
			ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
			// The ground line itself.
			ctx.fillStyle = '#5b6470';
			ctx.fillRect(0, GROUND_Y, VIEW_W, 3);
			// Moving dashes give the scroll a sense of speed.
			ctx.fillStyle = 'rgba(91, 100, 112, 0.4)';
			const off = st.dist % 56;
			for (let x = -off; x < VIEW_W; x += 56) {
				ctx.fillRect(x, GROUND_Y + 14, 22, 3);
				ctx.fillRect(x + 30, GROUND_Y + 30, 12, 3);
			}
		}

		function drawCactus(ctx, x, w, hh) {
			const top = GROUND_Y - hh;
			ctx.fillStyle = '#3f9b43';
			ctx.strokeStyle = '#2c6e30';
			ctx.lineWidth = 2;
			// Trunk.
			roundRect(ctx, x + w * 0.22, top, w * 0.56, hh, 4);
			ctx.fill();
			ctx.stroke();
			if (hh > 34) {
				// Side arms (overlap the trunk so they read as connected).
				roundRect(ctx, x + w * 0.02, top + hh * 0.34, w * 0.3, hh * 0.36, 3);
				ctx.fill();
				ctx.stroke();
				roundRect(ctx, x + w * 0.68, top + hh * 0.2, w * 0.3, hh * 0.32, 3);
				ctx.fill();
				ctx.stroke();
			}
		}

		function drawSpike(ctx, x, w, hh) {
			ctx.fillStyle = '#9aa1ab';
			ctx.strokeStyle = '#5b6470';
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.moveTo(x, GROUND_Y);
			ctx.lineTo(x + w / 2, GROUND_Y - hh);
			ctx.lineTo(x + w, GROUND_Y);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
		}

		function drawBlock(ctx, x, w, hh) {
			const top = GROUND_Y - hh;
			ctx.fillStyle = '#c98a4b';
			ctx.strokeStyle = '#8a5a2b';
			ctx.lineWidth = 2;
			roundRect(ctx, x, top, w, hh, 3);
			ctx.fill();
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(x + 3, top + 3);
			ctx.lineTo(x + w - 3, GROUND_Y - 3);
			ctx.moveTo(x + w - 3, top + 3);
			ctx.lineTo(x + 3, GROUND_Y - 3);
			ctx.stroke();
		}

		function drawObstacles(ctx, st) {
			for (const o of st.obstacles) {
				if (o.kind === 'cluster') {
					const cw = OBSTACLES.small.w;
					for (let i = 0; i < o.count; i++) {
						drawCactus(ctx, o.x + i * (cw + 8), cw, o.h);
					}
				} else if (o.kind === 'spike') {
					drawSpike(ctx, o.x, o.w, o.h);
				} else if (o.kind === 'block') {
					drawBlock(ctx, o.x, o.w, o.h);
				} else {
					drawCactus(ctx, o.x, o.w, o.h);
				}
			}
		}

		function drawPlayer(ctx, st) {
			const x = PLAYER_X;
			const y = st.y;
			ctx.save();
			ctx.strokeStyle = '#2d3142';
			ctx.fillStyle = '#2d3142';
			ctx.lineWidth = 5;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';

			const airborne = !st.grounded;
			const ph = st.runPhase;
			// Legs: alternate while running, tuck while airborne.
			ctx.beginPath();
			if (airborne) {
				ctx.moveTo(x + 15, y + 32);
				ctx.lineTo(x + 24, y + 36);
				ctx.lineTo(x + 22, y + 43);
				ctx.moveTo(x + 15, y + 32);
				ctx.lineTo(x + 7, y + 38);
				ctx.lineTo(x + 2, y + 44);
			} else {
				const s1 = Math.sin(ph);
				const s2 = Math.sin(ph + Math.PI);
				ctx.moveTo(x + 15, y + 32);
				ctx.lineTo(x + 15 + s1 * 8, y + 39);
				ctx.lineTo(x + 15 + s1 * 12, y + 46);
				ctx.moveTo(x + 15, y + 32);
				ctx.lineTo(x + 15 + s2 * 8, y + 39);
				ctx.lineTo(x + 15 + s2 * 12, y + 46);
			}
			ctx.stroke();

			// Torso.
			ctx.beginPath();
			ctx.moveTo(x + 16, y + 14);
			ctx.lineTo(x + 14, y + 33);
			ctx.stroke();

			// Arms swing opposite the legs.
			ctx.beginPath();
			if (airborne) {
				ctx.moveTo(x + 15, y + 18);
				ctx.lineTo(x + 24, y + 14);
				ctx.moveTo(x + 15, y + 18);
				ctx.lineTo(x + 6, y + 22);
			} else {
				const a1 = Math.sin(ph + Math.PI);
				const a2 = Math.sin(ph);
				ctx.moveTo(x + 15, y + 18);
				ctx.lineTo(x + 15 + a1 * 8, y + 24);
				ctx.moveTo(x + 15, y + 18);
				ctx.lineTo(x + 15 + a2 * 8, y + 24);
			}
			ctx.stroke();

			// Head.
			ctx.beginPath();
			ctx.arc(x + 17, y + 8, 7, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		}

		function drawHud(ctx, st) {
			ctx.font =
				'700 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
			ctx.textAlign = 'right';
			ctx.textBaseline = 'top';
			ctx.fillStyle = '#39404d';
			const score = String(scoreOf(st)).padStart(5, '0');
			const best = String(st.best).padStart(5, '0');
			ctx.fillText(`HI ${best}  ${score}`, VIEW_W - 14, 12);
		}

		function drawReadyOverlay(ctx, t) {
			const bw = 430;
			const bh = 128;
			const bx = (VIEW_W - bw) / 2;
			const by = 96;
			ctx.fillStyle = 'rgba(23, 30, 40, 0.72)';
			roundRect(ctx, bx, by, bw, bh, 14);
			ctx.fill();
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = '#ffffff';
			ctx.font = '800 30px system-ui, sans-serif';
			ctx.fillText(t('title'), VIEW_W / 2, by + 32);
			ctx.font = '600 17px system-ui, sans-serif';
			ctx.fillText(t('start'), VIEW_W / 2, by + 70);
			ctx.font = '500 14px system-ui, sans-serif';
			ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
			ctx.fillText(t('controls'), VIEW_W / 2, by + 100);
		}

		function drawOverOverlay(ctx, st, t) {
			const bw = 360;
			const bh = 168;
			const bx = (VIEW_W - bw) / 2;
			const by = 84;
			ctx.fillStyle = 'rgba(23, 30, 40, 0.78)';
			roundRect(ctx, bx, by, bw, bh, 14);
			ctx.fill();
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = '#ffffff';
			ctx.font = '800 28px system-ui, sans-serif';
			ctx.fillText(t('gameOver'), VIEW_W / 2, by + 34);
			ctx.font = '600 17px system-ui, sans-serif';
			ctx.fillText(`${t('score')}: ${scoreOf(st)}`, VIEW_W / 2, by + 74);
			ctx.fillText(
				`${t('best')}: ${st.best}${st.newBest ? ' ★' : ''}`,
				VIEW_W / 2,
				by + 102,
			);
			ctx.font = '500 14px system-ui, sans-serif';
			ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
			ctx.fillText(t('retry'), VIEW_W / 2, by + 140);
		}

		function draw(ctx, st, t) {
			// Sky.
			const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
			sky.addColorStop(0, '#7ec8e3');
			sky.addColorStop(1, '#cdeef7');
			ctx.fillStyle = sky;
			ctx.fillRect(0, 0, VIEW_W, VIEW_H);
			drawClouds(ctx, st);
			drawHills(ctx, st);
			drawGround(ctx, st);
			drawObstacles(ctx, st);
			drawPlayer(ctx, st);
			drawHud(ctx, st);
			if (st.phase === 'ready') {
				drawReadyOverlay(ctx, t);
			} else if (st.phase === 'over') {
				drawOverOverlay(ctx, st, t);
			}
		}

		// ------------------------------------------------------------------
		// Sidebar icon: a running figure silhouette (currentColor).
		// ------------------------------------------------------------------
		function EndlessRunnerIcon(props) {
			const size = props && props.size ? props.size : 24;
			return h(
				'svg',
				{
					viewBox: '0 0 64 64',
					width: size,
					height: size,
					'aria-hidden': true,
					style: { display: 'block', pointerEvents: 'none' },
				},
				h(
					'g',
					{
						stroke: 'currentColor',
						strokeWidth: 5,
						strokeLinecap: 'round',
						strokeLinejoin: 'round',
						fill: 'none',
					},
					h('path', { d: 'M30 24 L27 34' }),
					h('path', { d: 'M28.6 28 L36 25.5 M28.6 28 L21 31.5' }),
					h('path', {
						d: 'M27 34 L34 37 L32 43.5 M27 34 L19.5 39.5 L14 45',
					}),
				),
				h('circle', { cx: 32.5, cy: 17, r: 6, fill: 'currentColor' }),
			);
		}

		// ------------------------------------------------------------------
		// Main panel component.
		// ------------------------------------------------------------------
		function EndlessRunnerGame(props) {
			const t =
				typeof (props && props.t) === 'function'
					? props.t
					: (key) => DICTS.en[key] || key;
			const wrapRef = useRef(null);
			const canvasRef = useRef(null);
			const soundRef = useRef(null);
			if (!soundRef.current) {
				soundRef.current = makeSound();
			}
			const stateRef = useRef(null);
			if (!stateRef.current) {
				stateRef.current = createRun();
			}

			useEffect(() => {
				const canvas = canvasRef.current;
				const wrap = wrapRef.current;
				if (!canvas || !wrap) {
					return undefined;
				}
				const ctx = canvas.getContext('2d');
				if (!ctx) {
					return undefined;
				}
				const st = stateRef.current;
				const sound = soundRef.current;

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

				function doJump(allowRestart) {
					sound.unlock();
					const wasReady = st.phase === 'ready';
					const wasGrounded = st.grounded;
					jumpInput(st, allowRestart);
					if (st.phase === 'playing' && (wasReady || wasGrounded)) {
						sound.jump();
					}
				}

				const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
				const onKeyDown = (e) => {
					if (e.ctrlKey || e.metaKey || e.altKey) {
						return;
					}
					if (!JUMP_KEYS.has(e.code)) {
						return;
					}
					const el = e.target;
					if (el && el.tagName) {
						const tag = String(el.tagName).toUpperCase();
						if (
							tag === 'INPUT' ||
							tag === 'TEXTAREA' ||
							tag === 'SELECT' ||
							el.isContentEditable
						) {
							return;
						}
					}
					e.preventDefault();
					// Key repeat must not skip the game-over delay or
					// instantly restart the run.
					if (e.repeat && st.phase !== 'playing') {
						return;
					}
					doJump(!e.repeat);
				};

				const onPointerDown = (e) => {
					e.preventDefault();
					doJump(true);
				};

				let raf = 0;
				let last = performance.now();
				function frame(now) {
					const dt = Math.min(0.05, (now - last) / 1000);
					last = now;
					if (updateRun(st, dt)) {
						const score = scoreOf(st);
						if (score > st.best) {
							st.best = score;
							st.newBest = true;
							saveHigh(score);
						}
						sound.crash();
					}
					ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
					draw(ctx, st, t);
					raf = requestAnimationFrame(frame);
				}

				const ro = new ResizeObserver(resize);
				ro.observe(wrap);
				resize();
				if (vw === 0) {
					// Panel not laid out yet; a fallback keeps the first
					// frames sane until the observer fires.
					vw = 820;
					vh = 440;
					applySize();
				}
				raf = requestAnimationFrame(frame);
				window.addEventListener('keydown', onKeyDown);
				canvas.addEventListener('pointerdown', onPointerDown);

				return () => {
					cancelAnimationFrame(raf);
					ro.disconnect();
					window.removeEventListener('keydown', onKeyDown);
					canvas.removeEventListener('pointerdown', onPointerDown);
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
						},
					},
					h('canvas', {
						ref: canvasRef,
						role: 'img',
						'aria-label': t('title'),
						style: {
							display: 'block',
							background: '#cdeef7',
							borderRadius: 4,
							cursor: 'pointer',
							touchAction: 'none',
						},
					}),
				),
			);
		}

		// ------------------------------------------------------------------
		// Plugin entry.
		// ------------------------------------------------------------------
		return {
			inject: ['slots', 'locale'],
			apply(ctx) {
				ctx.effect(
					() => ctx.locale.register(NS, DICTS),
					'endless-runner: dictionaries',
				);
				const t = ctx.locale.bind(NS);
				ctx.slots.inject('sidebar.panellist', () =>
					ctx.slots.register(
						{
							name: 'sidebar.panellist',
							id: PANEL_ID,
							order: 32,
							locale: NS,
							label: () => t('panel.label'),
						},
						EndlessRunnerIcon,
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
						EndlessRunnerGame,
					),
				);
			},
		};
	},
});