/**
 * Flappy Bird — DSH web client plugin.
 *
 * Registers:
 *  - a `sidebar.panellist` entry (left-nav icon + label), order 20
 *  - a `main` panel (keyed "flappy-bird") rendering the canvas game
 *
 * The canvas fills the whole panel container (full width and height); the
 * game world adapts to any aspect ratio instead of letterboxing a fixed
 * 360×560 resolution. Chrome uses --dsw-alias-* theme tokens; the canvas
 * artwork uses literal game colors by design. All UI strings go through
 * ctx.locale (NS "flappy.panel").
 */
window.__ModuleLoader__.load({
	id: '@local/flappy-bird',
	factory(require) {
		const React = require('react');
		const h = React.createElement;

		const NS = 'flappy.panel';
		const PANEL_ID = 'flappy-bird';

		// ------------------------------------------------------------------
		// Locale dictionaries (all eight built-in locales).
		// ------------------------------------------------------------------
		const en = {
			'panel.label': 'Flappy Bird',
			'game.ready': 'Click or press Space to flap',
			'game.readyTouch': 'Tap to flap', 'game.retryTouch': 'Tap to retry',
			'game.over': 'Game over',
			'game.score': 'Score',
			'game.best': 'Best',
			'game.retry': 'Click or press Space to retry',
		};
		const zh = {
			'panel.label': '像素鸟',
			'game.ready': '点击或按空格键扇动翅膀',
			'game.readyTouch': '点击屏幕扇动翅膀', 'game.retryTouch': '点击屏幕重新开始',
			'game.over': '游戏结束',
			'game.score': '得分',
			'game.best': '最高分',
			'game.retry': '点击或按空格键重新开始',
		};
		const ja = {
			'panel.label': 'フラッピーバード',
			'game.ready': 'クリックまたはスペースキーで羽ばたく',
			'game.readyTouch': 'タップで羽ばたく', 'game.retryTouch': 'タップでリトライ',
			'game.over': 'ゲームオーバー',
			'game.score': 'スコア',
			'game.best': 'ベスト',
			'game.retry': 'クリックまたはスペースキーでリトライ',
		};
		const es = {
			'panel.label': 'Flappy Bird',
			'game.ready': 'Haz clic o pulsa Espacio para aletear',
			'game.readyTouch': 'Toca para aletear', 'game.retryTouch': 'Toca para reintentar',
			'game.over': 'Fin de la partida',
			'game.score': 'Puntos',
			'game.best': 'Récord',
			'game.retry': 'Haz clic o pulsa Espacio para reintentar',
		};
		const fr = {
			'panel.label': 'Flappy Bird',
			'game.ready': 'Clique ou appuie sur Espace pour voler',
			'game.readyTouch': 'Appuyez pour voler', 'game.retryTouch': 'Appuyez pour rejouer',
			'game.over': 'Partie terminée',
			'game.score': 'Score',
			'game.best': 'Record',
			'game.retry': 'Clique ou appuie sur Espace pour rejouer',
		};
		const de = {
			'panel.label': 'Flappy Bird',
			'game.ready': 'Klicke oder drücke Leertaste zum Flattern',
			'game.readyTouch': 'Zum Flattern tippen', 'game.retryTouch': 'Zum Neustart tippen',
			'game.over': 'Game over',
			'game.score': 'Punkte',
			'game.best': 'Rekord',
			'game.retry': 'Klicke oder drücke Leertaste für einen Neustart',
		};
		const ru = {
			'panel.label': 'Flappy Bird',
			'game.ready': 'Щёлкните или нажмите пробел, чтобы взлететь',
			'game.readyTouch': 'Коснитесь, чтобы взлететь', 'game.retryTouch': 'Коснитесь, чтобы повторить',
			'game.over': 'Игра окончена',
			'game.score': 'Счёт',
			'game.best': 'Рекорд',
			'game.retry': 'Щёлкните или нажмите пробел, чтобы повторить',
		};
		const pt = {
			'panel.label': 'Flappy Bird',
			'game.ready': 'Clique ou pressione Espaço para bater as asas',
			'game.readyTouch': 'Toque para bater as asas', 'game.retryTouch': 'Toque para tentar de novo',
			'game.over': 'Fim de jogo',
			'game.score': 'Pontos',
			'game.best': 'Recorde',
			'game.retry': 'Clique ou pressione Espaço para tentar de novo',
		};
		const dictionaries = { en, zh, ja, es, fr, de, ru, pt };

		// ------------------------------------------------------------------
		// Touch support: auto-detect touch devices (phones / tablets). On
		// touch devices the game shows touch-first hints and accepts
		// multi-touch input; keyboard input always stays active. Re-checks
		// on resize / orientation / pointer changes, so rotating a tablet
		// or resizing a window re-evaluates live.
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
		// Sidebar icon (monochrome, follows the nav entry's currentColor).
		// ------------------------------------------------------------------
		function FlappyBirdIcon({ size }) {
			return h(
				'svg',
				{
					viewBox: '0 0 24 24',
					width: size,
					height: size,
					'aria-hidden': true,
					style: { display: 'block', pointerEvents: 'none' },
				},
				h('path', {
					fill: 'currentColor',
					fillRule: 'evenodd',
					d: 'M3.4 12.4 C3.4 8.3 6.8 5.1 10.9 5.1 C14.5 5.1 17.6 7.6 18.4 11 L22.4 12.3 L18.6 13.8 C17.8 17.2 14.7 19.7 10.9 19.7 C6.8 19.7 3.4 16.5 3.4 12.4 Z M15.3 9.7 a1.5 1.5 0 1 1 -3 0 a1.5 1.5 0 1 1 3 0 Z',
				}),
				h('ellipse', {
					cx: 9.4,
					cy: 13.6,
					rx: 4.1,
					ry: 2.5,
					fill: 'currentColor',
					fillOpacity: 0.5,
					transform: 'rotate(-14 9.4 13.6)',
				}),
			);
		}

		// ------------------------------------------------------------------
		// Design baseline. The game is fully responsive: the canvas fills the
		// whole container and every metric is derived from the live view size,
		// scaled against this baseline (360×560) so the feel stays consistent
		// at any width or height.
		// ------------------------------------------------------------------
		const BASE_W = 360;
		const BASE_H = 560;
		const BEST_KEY = 'flappy-bird:best';

		function clamp(v, lo, hi) {
			return Math.max(lo, Math.min(hi, v));
		}

		function readBest() {
			try {
				return Number(localStorage.getItem(BEST_KEY)) || 0;
			} catch {
				return 0;
			}
		}

		function writeBest(value) {
			try {
				localStorage.setItem(BEST_KEY, String(value));
			} catch {
				/* storage unavailable — best score stays session-only */
			}
		}

		// Tiny WebAudio synth for game feel; no assets required.
		function makeSound() {
			let actx = null;
			function ensure() {
				if (!actx) {
					try {
						const Ctor = window.AudioContext || window.webkitAudioContext;
						if (Ctor) actx = new Ctor();
					} catch {
						actx = null;
					}
				}
				if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
				return actx;
			}
			function blip(freq, dur, type, vol, slide) {
				const a = ensure();
				if (!a) return;
				try {
					const t0 = a.currentTime;
					const osc = a.createOscillator();
					const gain = a.createGain();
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
					gain.connect(a.destination);
					osc.start(t0);
					osc.stop(t0 + dur + 0.02);
				} catch {
					/* audio unavailable — stay silent */
				}
			}
			return {
				unlock: ensure,
				flap: () => blip(520, 0.09, 'square', 0.035, 240),
				score: () => {
					blip(880, 0.09, 'square', 0.045, 0);
					setTimeout(() => blip(1318, 0.12, 'square', 0.045, 0), 70);
				},
				hit: () => blip(180, 0.25, 'sawtooth', 0.06, -120),
			};
		}

		function circleRect(cx, cy, r, rx, ry, rw, rh) {
			const nx = Math.max(rx, Math.min(cx, rx + rw));
			const ny = Math.max(ry, Math.min(cy, ry + rh));
			const dx = cx - nx;
			const dy = cy - ny;
			return dx * dx + dy * dy < r * r;
		}

		// ------------------------------------------------------------------
		// Main panel component.
		// ------------------------------------------------------------------
		function FlappyBirdGame(props) {
			const t = typeof props?.t === 'function' ? props.t : (key) => en[key] || key;
			const wrapRef = React.useRef(null);
			const canvasRef = React.useRef(null);
			// Touch device auto-detection; the draw loop reads a ref mirror
			// so hint text updates live without re-running the game effect.
			const dev = useDeviceInfo();
			const devRef = React.useRef(dev);
			devRef.current = dev;
			const [best, setBest] = React.useState(readBest);
			const bestRef = React.useRef(best);
			bestRef.current = best;
			const soundRef = React.useRef(null);
			if (!soundRef.current) soundRef.current = makeSound();
			const stateRef = React.useRef(null);
			if (!stateRef.current) {
				stateRef.current = {
					phase: 'ready', // 'ready' | 'playing' | 'over'
					birdY: 0, // set by the ready phase / resize once the size is known
					birdV: 0,
					birdRot: 0,
					pipes: [],
					sinceSpawn: 0, // set to its initial offset by resize()/reset()
					score: 0,
					time: 0,
					overAt: 0,
					groundX: 0,
					// Cloud positions are fractions of the live view (fx, fy),
					// so they stay valid across resizes.
					clouds: [
						{ fx: 60 / BASE_W, fy: 92 / BASE_H, s: 1 },
						{ fx: 210 / BASE_W, fy: 158 / BASE_H, s: 0.7 },
						{ fx: 310 / BASE_W, fy: 66 / BASE_H, s: 0.85 },
					],
				};
			}

			React.useEffect(() => {
				const canvas = canvasRef.current;
				const wrap = wrapRef.current;
				if (!canvas || !wrap) return;
				const ctx2d = canvas.getContext('2d');
				const st = stateRef.current;
				const sound = soundRef.current;
				const dpr = Math.min(window.devicePixelRatio || 1, 2);

				// Live view size in CSS pixels; the canvas bitmap matches it
				// exactly, so the game fills the whole container.
				let vw = 0;
				let vh = 0;
				// Metrics derived from the live view, scaled against the design
				// baseline. Recomputed on every resize.
				let m = null;

				function computeMetrics() {
					const kx = vw / BASE_W;
					const ky = vh / BASE_H;
					const groundH = clamp(vh * 0.115, 36, 96);
					const pipeW = clamp(62 * kx, 40, 110);
					const pipeSpeed = clamp(155 * kx, 110, 560);
					m = {
						kx,
						ky,
						groundH,
						floor: vh - groundH,
						birdX: clamp(vw * 0.26, 56, 160),
						birdR: clamp(Math.min(vw, vh) * 0.036, 10, 18),
						gravity: 1500 * ky,
						flapV: -430 * ky,
						pipeW,
						pipeGap: clamp(vh * 0.27, 110, 260),
						pipeSpeed,
						// Keep the rhythm between pipes constant at any speed.
						pipeDist: pipeSpeed * (232 / 155),
						margin: 92 * ky,
						cloudSpeed: 12 * clamp(kx, 0.7, 1.6),
						cloudScale: clamp(kx, 0.7, 1.6),
						pipeCap: pipeW / 62,
						birdScale: clamp(Math.min(vw, vh) * 0.036, 10, 18) / 13,
					};
				}

				function resize() {
					const box = wrap.getBoundingClientRect();
					if (box.width < 10 || box.height < 10) return;
					const w = Math.floor(box.width);
					const hh = Math.floor(box.height);
					if (w === vw && hh === vh) return;
					const oldVw = vw;
					const oldVh = vh;
					vw = w;
					vh = hh;
					computeMetrics();
					canvas.width = Math.round(vw * dpr);
					canvas.height = Math.round(vh * dpr);
					// Rescale in-flight game objects so a resize mid-flight
					// stays playable instead of teleporting or clipping.
					if (oldVw > 0 && oldVh > 0) {
						st.birdY *= vh / oldVh;
						for (const p of st.pipes) {
							p.x *= vw / oldVw;
							p.gapY *= vh / oldVh;
						}
					}
					if (st.phase === 'ready') {
						st.birdY = vh * 0.44;
						st.sinceSpawn = m.pipeDist * 0.44;
					}
				}

				const ro = new ResizeObserver(resize);
				ro.observe(wrap);
				resize();
				if (!m) {
					// Container was zero-sized at mount; start from the design
					// baseline and let the ResizeObserver correct it later.
					vw = BASE_W;
					vh = BASE_H;
					computeMetrics();
					canvas.width = Math.round(vw * dpr);
					canvas.height = Math.round(vh * dpr);
					st.birdY = vh * 0.44;
					st.sinceSpawn = m.pipeDist * 0.44;
				}

				function reset() {
					st.phase = 'ready';
					st.birdY = vh * 0.44;
					st.birdV = 0;
					st.birdRot = 0;
					st.pipes = [];
					st.sinceSpawn = m.pipeDist * 0.44;
					st.score = 0;
				}

				function flap() {
					sound.unlock();
					if (st.phase === 'ready') {
						st.phase = 'playing';
						st.birdV = m.flapV;
						sound.flap();
					} else if (st.phase === 'playing') {
						st.birdV = m.flapV;
						sound.flap();
					} else if (st.phase === 'over' && st.time - st.overAt > 0.45) {
						reset();
					}
				}

				function gameOver() {
					st.phase = 'over';
					st.overAt = st.time;
					sound.hit();
					if (st.score > readBest()) {
						writeBest(st.score);
						setBest(st.score);
					}
				}

				function update(dt) {
					st.time += dt;
					for (const c of st.clouds) {
						c.fx -= (m.cloudSpeed * c.s * dt) / vw;
						if (c.fx * vw < -70 * m.cloudScale) {
							c.fx = 1 + (50 * m.cloudScale) / vw;
							c.fy = (46 + Math.random() * 150) / vh;
						}
					}
					if (st.phase !== 'over') st.groundX -= m.pipeSpeed * dt;

					if (st.phase === 'ready') {
						st.birdY = vh * 0.44 + Math.sin(st.time * 3.4) * 9 * m.ky;
						st.birdRot = Math.sin(st.time * 3.4) * 0.08;
						return;
					}

					st.birdV += m.gravity * dt;
					st.birdY += st.birdV * dt;
					const targetRot = Math.max(-0.55, Math.min(1.35, st.birdV / (380 * m.ky)));
					st.birdRot += (targetRot - st.birdRot) * Math.min(1, dt * 12);
					if (st.birdY < m.birdR) {
						st.birdY = m.birdR;
						if (st.birdV < 0) st.birdV = 0;
					}

					if (st.phase === 'over') {
						const floor = m.floor - m.birdR;
						if (st.birdY > floor) {
							st.birdY = floor;
							st.birdV = 0;
						}
						return;
					}

					st.sinceSpawn += m.pipeSpeed * dt;
					if (st.sinceSpawn >= m.pipeDist) {
						st.sinceSpawn = 0;
						const range = Math.max(24, m.floor - m.margin * 2);
						const gapY = clamp(
							m.margin + Math.random() * range,
							m.pipeGap / 2 + 8,
							m.floor - m.pipeGap / 2 - 8,
						);
						st.pipes.push({ x: vw + m.pipeW, gapY, scored: false });
					}
					for (const p of st.pipes) p.x -= m.pipeSpeed * dt;
					st.pipes = st.pipes.filter((p) => p.x > -m.pipeW - 12);

					for (const p of st.pipes) {
						if (!p.scored && p.x + m.pipeW < m.birdX - m.birdR) {
							p.scored = true;
							st.score += 1;
							sound.score();
						}
					}

					if (st.birdY + m.birdR >= m.floor) {
						st.birdY = m.floor - m.birdR;
						gameOver();
						return;
					}
					for (const p of st.pipes) {
						const topH = p.gapY - m.pipeGap / 2;
						const botY = p.gapY + m.pipeGap / 2;
						if (
							circleRect(m.birdX, st.birdY, m.birdR, p.x, -40, m.pipeW, topH + 40) ||
							circleRect(m.birdX, st.birdY, m.birdR, p.x, botY, m.pipeW, m.floor - botY)
						) {
							gameOver();
							return;
						}
					}
				}

				function roundRect(x, y, w, hh, r) {
					ctx2d.beginPath();
					ctx2d.moveTo(x + r, y);
					ctx2d.arcTo(x + w, y, x + w, y + hh, r);
					ctx2d.arcTo(x + w, y + hh, x, y + hh, r);
					ctx2d.arcTo(x, y + hh, x, y, r);
					ctx2d.arcTo(x, y, x + w, y, r);
					ctx2d.closePath();
				}

				function drawCloud(c) {
					const x = c.fx * vw;
					const y = c.fy * vh;
					const s = c.s * m.cloudScale;
					ctx2d.fillStyle = 'rgba(255, 255, 255, 0.85)';
					ctx2d.beginPath();
					ctx2d.ellipse(x, y, 34 * s, 13 * s, 0, 0, Math.PI * 2);
					ctx2d.ellipse(x + 22 * s, y + 4 * s, 24 * s, 10 * s, 0, 0, Math.PI * 2);
					ctx2d.ellipse(x - 24 * s, y + 5 * s, 20 * s, 9 * s, 0, 0, Math.PI * 2);
					ctx2d.fill();
				}

				function drawPipe(x, gapY) {
					const pw = m.pipeW;
					const cs = m.pipeCap; // cap scale vs the 62px baseline pipe
					const floor = m.floor;
					const topH = gapY - m.pipeGap / 2;
					const botY = gapY + m.pipeGap / 2;
					const grad = ctx2d.createLinearGradient(x, 0, x + pw, 0);
					grad.addColorStop(0, '#5aae28');
					grad.addColorStop(0.35, '#8ee04e');
					grad.addColorStop(1, '#4c9a20');
					ctx2d.fillStyle = grad;
					ctx2d.strokeStyle = '#2f6b12';
					ctx2d.lineWidth = 2;
					ctx2d.fillRect(x, -2, pw, topH + 2);
					ctx2d.strokeRect(x + 1, -2, pw - 2, topH + 2);
					ctx2d.fillRect(x - 4 * cs, topH - 24 * cs, pw + 8 * cs, 24 * cs);
					ctx2d.strokeRect(x - 3 * cs, topH - 23 * cs, pw + 6 * cs, 22 * cs);
					ctx2d.fillRect(x, botY, pw, floor - botY);
					ctx2d.strokeRect(x + 1, botY + 1, pw - 2, floor - botY - 2);
					ctx2d.fillRect(x - 4 * cs, botY, pw + 8 * cs, 24 * cs);
					ctx2d.strokeRect(x - 3 * cs, botY + 1, pw + 6 * cs, 22 * cs);
				}

				function drawGround() {
					const floor = m.floor;
					const grass = clamp(10 * m.ky, 6, 18);
					const line = clamp(3 * m.ky, 2, 6);
					ctx2d.fillStyle = '#ded895';
					ctx2d.fillRect(0, floor, vw, m.groundH);
					ctx2d.fillStyle = '#7ec850';
					ctx2d.fillRect(0, floor, vw, grass);
					ctx2d.fillStyle = '#5aae28';
					ctx2d.fillRect(0, floor + grass, vw, line);
					ctx2d.fillStyle = 'rgba(160, 148, 82, 0.5)';
					const band = 26 * clamp(m.kx, 0.7, 1.6);
					const top = floor + grass + line + 4 * m.ky;
					const start = st.groundX % (band * 2);
					for (let x = start - band * 2; x < vw; x += band * 2) {
						ctx2d.fillRect(x, top, band, floor + m.groundH - top);
					}
				}

				function drawBird() {
					ctx2d.save();
					ctx2d.translate(m.birdX, st.birdY);
					ctx2d.rotate(st.birdRot);
					// Artwork stays in baseline units and scales with the bird.
					ctx2d.scale(m.birdScale, m.birdScale);
					ctx2d.lineWidth = 2;
					// body
					ctx2d.fillStyle = '#ffd23f';
					ctx2d.strokeStyle = '#d9a520';
					ctx2d.beginPath();
					ctx2d.ellipse(0, 0, 17, 13.5, 0, 0, Math.PI * 2);
					ctx2d.fill();
					ctx2d.stroke();
					// belly
					ctx2d.fillStyle = '#fff3c4';
					ctx2d.beginPath();
					ctx2d.ellipse(-2, 5, 10, 7, 0, 0, Math.PI * 2);
					ctx2d.fill();
					// wing (flaps faster while rising)
					const rising = st.birdV < 0;
					const wingAmp = rising ? 0.9 : 0.3;
					const wingSpeed = rising ? 26 : 9;
					const wing = Math.sin(st.time * wingSpeed) * wingAmp;
					ctx2d.save();
					ctx2d.translate(-4, 1);
					ctx2d.rotate(wing * 0.5);
					ctx2d.fillStyle = '#f5a623';
					ctx2d.strokeStyle = '#d9a520';
					ctx2d.beginPath();
					ctx2d.ellipse(0, 0, 8.5, 5.5, 0, 0, Math.PI * 2);
					ctx2d.fill();
					ctx2d.stroke();
					ctx2d.restore();
					// eye
					ctx2d.fillStyle = '#ffffff';
					ctx2d.beginPath();
					ctx2d.arc(8, -5, 5.5, 0, Math.PI * 2);
					ctx2d.fill();
					ctx2d.stroke();
					ctx2d.fillStyle = '#26221a';
					ctx2d.beginPath();
					ctx2d.arc(9.8, -5, 2.4, 0, Math.PI * 2);
					ctx2d.fill();
					// beak
					ctx2d.fillStyle = '#ff7f2a';
					ctx2d.strokeStyle = '#d95f12';
					ctx2d.beginPath();
					ctx2d.moveTo(13, 1);
					ctx2d.lineTo(24, 3.5);
					ctx2d.lineTo(13, 7.5);
					ctx2d.closePath();
					ctx2d.fill();
					ctx2d.stroke();
					ctx2d.restore();
				}

				function drawScore() {
					if (st.phase === 'ready') return;
					ctx2d.font = `800 ${Math.round(clamp(vh * 0.078, 28, 64))}px system-ui, sans-serif`;
					ctx2d.textAlign = 'center';
					ctx2d.textBaseline = 'top';
					ctx2d.lineWidth = clamp(6 * m.ky, 4, 10);
					ctx2d.strokeStyle = 'rgba(38, 34, 26, 0.55)';
					ctx2d.fillStyle = '#ffffff';
					const y = clamp(vh * 0.043, 12, 40);
					ctx2d.strokeText(String(st.score), vw / 2, y);
					ctx2d.fillText(String(st.score), vw / 2, y);
				}

				function drawOverlays() {
					ctx2d.textAlign = 'center';
					const ui = clamp(vh / BASE_H, 0.7, 1.5);
					const touchUI = devRef.current.touchUI;
					if (st.phase === 'ready') {
						ctx2d.font = `600 ${Math.round(clamp(17 * ui, 13, 24))}px system-ui, sans-serif`;
						const label = touchUI ? t('game.readyTouch') : t('game.ready');
						const pad = 36 * clamp(m.kx, 0.7, 1.6);
						const bw = Math.min(ctx2d.measureText(label).width + pad, vw - 16);
						const bh = clamp(44 * ui, 34, 60);
						const bx = (vw - bw) / 2;
						const by = vh * 0.62;
						ctx2d.fillStyle = 'rgba(20, 26, 32, 0.62)';
						roundRect(bx, by, bw, bh, 12);
						ctx2d.fill();
						ctx2d.fillStyle = '#ffffff';
						ctx2d.textBaseline = 'middle';
						ctx2d.fillText(label, vw / 2, by + bh / 2 + 1);
					} else if (st.phase === 'over') {
						const bw = Math.min(252 * ui, vw - 24);
						const bh = 172 * ui;
						const bx = (vw - bw) / 2;
						const by = vh * 0.28;
						ctx2d.fillStyle = 'rgba(20, 26, 32, 0.74)';
						roundRect(bx, by, bw, bh, 14);
						ctx2d.fill();
						ctx2d.fillStyle = '#ffffff';
						ctx2d.textBaseline = 'middle';
						ctx2d.font = `800 ${Math.round(26 * ui)}px system-ui, sans-serif`;
						ctx2d.fillText(t('game.over'), vw / 2, by + 34 * ui);
						ctx2d.font = `600 ${Math.round(17 * ui)}px system-ui, sans-serif`;
						ctx2d.fillText(`${t('game.score')}: ${st.score}`, vw / 2, by + 74 * ui);
						ctx2d.fillText(`${t('game.best')}: ${bestRef.current}`, vw / 2, by + 102 * ui);
						ctx2d.font = `500 ${Math.round(14 * ui)}px system-ui, sans-serif`;
						ctx2d.fillStyle = 'rgba(255, 255, 255, 0.85)';
						ctx2d.fillText(touchUI ? t('game.retryTouch') : t('game.retry'), vw / 2, by + 140 * ui);
					}
				}

				function draw() {
					ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
					const sky = ctx2d.createLinearGradient(0, 0, 0, m.floor);
					sky.addColorStop(0, '#5bbcd6');
					sky.addColorStop(1, '#a8e0ec');
					ctx2d.fillStyle = sky;
					ctx2d.fillRect(0, 0, vw, vh);
					for (const c of st.clouds) drawCloud(c);
					for (const p of st.pipes) drawPipe(p.x, p.gapY);
					drawGround();
					drawBird();
					drawScore();
					drawOverlays();
				}

				let raf = 0;
				let last = performance.now();
				function frame(now) {
					const dt = Math.min(0.05, (now - last) / 1000);
					last = now;
					update(dt);
					draw();
					raf = requestAnimationFrame(frame);
				}
				raf = requestAnimationFrame(frame);

				function onPointerDown(event) {
					// One flap per finger: every pointerdown flaps, so
					// multi-touch taps (several fingers at once) each count.
					event.preventDefault();
					flap();
				}
				canvas.addEventListener('pointerdown', onPointerDown);

				function onKeyDown(event) {
					if (event.code !== 'Space' && event.code !== 'ArrowUp' && event.code !== 'KeyW') return;
					const el = event.target;
					if (el instanceof HTMLElement) {
						const tag = el.tagName;
						if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return;
					}
					event.preventDefault();
					flap();
				}
				window.addEventListener('keydown', onKeyDown);

				return () => {
					cancelAnimationFrame(raf);
					canvas.removeEventListener('pointerdown', onPointerDown);
					window.removeEventListener('keydown', onKeyDown);
					ro.disconnect();
				};
			}, []);

			return h(
				'div',
				{
					ref: dev.rootRef,
					style: {
						display: 'flex',
						flexDirection: 'column',
						height: '100%',
						width: '100%',
						minHeight: 0,
						minWidth: 0,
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
							justifyContent: 'space-between',
							gap: 12,
							padding: '10px 16px',
							borderBottom: '1px solid var(--dsw-alias-border-l1)',
							background: 'var(--dsw-alias-bg-layer-1)',
						},
					},
					h('div', { style: { fontWeight: 700, fontSize: 15 } }, t('panel.label')),
					h(
						'div',
						{ style: { fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } },
						`${t('game.best')}: ${best}`,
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
							position: 'relative',
							overflow: 'hidden',
						},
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
							// 'none' keeps browser scrolling / pinch-zoom from
							// stealing touch drags on the playfield; taps still
							// reach pointerdown. Mouse behavior is unaffected.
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
				ctx.effect(() => ctx.locale.register(NS, dictionaries), 'flappy-bird: dictionaries');
				const t = ctx.locale.bind(NS);
				ctx.slots.inject('sidebar.panellist', () =>
					ctx.slots.register(
						{
							name: 'sidebar.panellist',
							id: PANEL_ID,
							order: 20,
							locale: NS,
							label: () => t('panel.label'),
						},
						FlappyBirdIcon,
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
						FlappyBirdGame,
					),
				);
			},
		};
	},
});