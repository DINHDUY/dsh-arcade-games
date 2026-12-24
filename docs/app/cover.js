// Movie-style main cover: a carousel of one poster slide per game.
//
// Slides pull title / year / producer / story / controls from
// games-meta.json and a game screenshot from assets/games/<id>.jpg.
// The carousel auto-cycles sequentially (4 s per game by default);
// arrows, dots and the keyboard can steer it manually.
const CAROUSEL_MS_FALLBACK = 4000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// Split a "← → move · Space fire" controls string into styled chips.
function buildControls(container, controlsText) {
  container.appendChild(el('span', 'cover-controls-label', 'How to play'));
  const row = el('span', 'cover-controls');
  (controlsText || '')
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((chunk) => {
      const chip = el('span', 'cover-key-chip');
      // Wrap the leading key glyphs (up to the first space-separated word
      // that is a command) in <kbd> elements for a title-card feel.
      const m = chunk.match(/^([^\s]+(?:\s[^\s]+)?)\s+(.*)$/);
      if (m) {
        chip.appendChild(el('kbd', null, m[1]));
        chip.appendChild(document.createTextNode(' ' + m[2]));
      } else {
        chip.appendChild(el('kbd', null, chunk));
      }
      row.appendChild(chip);
    });
  container.appendChild(row);
}

export function mountCover({ getEntries, labelOf, play, onVisible }) {
  const host = document.body;
  const root = el('div', 'cover');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'Game cover carousel');
  host.appendChild(root);

  const stage = el('div', 'cover-stage');
  root.appendChild(stage);

  const bottom = el('div', 'cover-bottom');
  const prevBtn = el('button', 'cover-nav-btn', '‹');
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', 'Previous game');
  const nextBtn = el('button', 'cover-nav-btn', '›');
  nextBtn.type = 'button';
  nextBtn.setAttribute('aria-label', 'Next game');
  const counter = el('div', 'cover-counter');
  const progress = el('div', 'cover-progress');
  const credits = el('div', 'cover-credits');
  const browse = el('button', 'cover-browse-btn', '☰  Browse all games');
  browse.type = 'button';

  bottom.append(prevBtn, counter, nextBtn, browse);
  root.appendChild(bottom);
  root.appendChild(credits);
  const progressTrack = el('div', 'cover-progress-track');
  progressTrack.appendChild(progress);
  root.appendChild(progressTrack);

  let games = []; // merged view-model per slide
  let slides = []; // DOM refs { slide, img, loaded }
  let active = 0;
  let visible = false;
  let timer = null;
  let carouselMs = CAROUSEL_MS_FALLBACK;
  let pending = null; // fetch promise, resolved before first show

  function hue(id) {
    let hsh = 0;
    for (let i = 0; i < id.length; i++) hsh = (hsh * 31 + id.charCodeAt(i)) | 0;
    return Math.abs(hsh) % 360;
  }

  function preload(i) {
    // Only materialize images near the viewport to keep 91 slides light.
    for (let k = i - 1; k <= i + 2; k++) {
      const idx = (k + games.length) % games.length;
      const s = slides[idx];
      if (s && !s.loaded && s.src) {
        s.loaded = true;
        s.img.src = s.src;
      }
    }
  }

  function build() {
    stage.innerHTML = '';
    slides = [];
    games.forEach((g, i) => {
      const slide = el('section', 'cover-slide');
      const bg = el('div', 'cover-bg');
      bg.style.setProperty('--hue', String(hue(g.id)));
      const img = document.createElement('img');
      img.alt = g.title + ' screenshot';
      img.loading = 'lazy';
      img.decoding = 'async';
      // Posters are optional garnish: on failure fall back to the
      // hue-tinted gradient instead of showing broken alt text.
      img.onerror = () => img.remove();
      bg.appendChild(img);
      slide.appendChild(bg);
      slide.appendChild(el('div', 'cover-tint'));
      const content = el('div', 'cover-content');
      content.appendChild(el('div', 'cover-kicker', 'DSH ARCADE · NOW SHOWING'));
      content.appendChild(el('h1', 'cover-title', g.title));
      content.appendChild(
        el('div', 'cover-meta', g.year + ' · ' + g.producer),
      );
      content.appendChild(el('p', 'cover-story', g.story));
      buildControls(content, g.controls);
      const playBtn = el('button', 'cover-play-btn', '▶  Play ' + g.title);
      playBtn.type = 'button';
      playBtn.addEventListener('click', () => play(g.id));
      content.appendChild(playBtn);
      slide.appendChild(content);
      stage.appendChild(slide);
      slides.push({ slide, img, loaded: false, src: g.poster });
    });
    preload(0);
    show(i0());
  }

  function i0() {
    return active % Math.max(1, games.length);
  }

  function show(i) {
    if (!slides.length) return;
    active = ((i % games.length) + games.length) % games.length;
    slides.forEach((s, k) => s.slide.classList.toggle('active', k === active));
    preload(active);
    const g = games[active];
    counter.textContent =
      (active + 1) + ' / ' + games.length + '   —   up next: ' +
      games[(active + 1) % games.length].title;
    restartCycle();
  }

  function restartCycle() {
    clearInterval(timer);
    progress.classList.remove('run');
    // force reflow so the CSS animation restarts on every slide change
    void progress.offsetWidth;
    progress.style.animationDuration = carouselMs + 'ms';
    progress.classList.add('run');
    timer = setInterval(() => show(active + 1), carouselMs);
  }

  function pauseCycle() {
    clearInterval(timer);
    timer = null;
    progress.classList.remove('run');
  }

  function resume() {
    if (visible && !timer) restartCycle();
  }

  prevBtn.addEventListener('click', () => show(active - 1));
  nextBtn.addEventListener('click', () => show(active + 1));
  browse.addEventListener('click', () => {
    document.body.classList.remove('cover-on');
  });
  root.addEventListener('mouseenter', pauseCycle);
  root.addEventListener('mouseleave', resume);
  window.addEventListener('keydown', (e) => {
    if (!visible) return;
    if (e.key === 'ArrowRight') show(active + 1);
    else if (e.key === 'ArrowLeft') show(active - 1);
  });

  pending = fetch('games-meta.json')
    .then((res) => (res.ok ? res.json() : null))
    .then((meta) => {
      if (meta && Number.isFinite(meta.carouselMs)) carouselMs = meta.carouselMs;
      if (meta && meta.credits) credits.textContent = meta.credits;
      const byId = new Map(((meta && meta.games) || []).map((g) => [g.id, g]));
      // Cover order follows the sidebar order the plugins registered.
      games = getEntries().map((entry) => {
        const g = byId.get(entry.id) || {};
        return {
          id: entry.id,
          title: g.title || labelOf(entry) || entry.id,
          year: g.year || '—',
          producer: g.producer || 'Original',
          story: g.story || '',
          controls: g.controls || 'Mouse / keyboard',
          poster: g.poster || 'assets/games/' + entry.id + '.jpg',
        };
      });
      build();
      return games.length;
    })
    .catch((err) => {
      console.error('[cover] metadata failed', err);
      // Degrade to an empty carousel so the shell still boots.
      games = [];
      return 0;
    });

  return {
    async show() {
      await pending;
      visible = true;
      document.body.classList.add('cover-on');
      show(active);
      if (onVisible) onVisible();
    },
    hide() {
      visible = false;
      document.body.classList.remove('cover-on');
      pauseCycle();
    },
  };
}