// Host shell for the static GitHub Pages game host.
//
// Boots a real Cordis context, provides the `slots` and `locale` services
// that every plugin bundle injects, loads each mirrored browser bundle
// through its factory(require) surface, and renders the sidebar nav plus
// the active panel with React 18.
import { Context } from '../vendor/cordis.js';
import { mountCover } from './cover.js';

const React = window.React;
const ReactDOM = window.ReactDOM;

const statusEl = document.getElementById('status');
const navEl = document.getElementById('nav');
const mainEl = document.getElementById('main');

// --- Collapsible left nav --------------------------------------------------
// Persisted across reloads; the toggle lives in the header.
(function initNavToggle() {
  const body = document.querySelector('.app-body');
  const toggle = document.getElementById('nav-toggle');
  if (!body || !toggle) return;
  const apply = (collapsed) => {
    body.classList.toggle('nav-collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.title = collapsed ? 'Show game list' : 'Hide game list';
  };
  apply(localStorage.getItem('nav-collapsed') === '1');
  toggle.addEventListener('click', () => {
    const collapsed = !body.classList.contains('nav-collapsed');
    localStorage.setItem('nav-collapsed', collapsed ? '1' : '0');
    apply(collapsed);
  });
})();

function setStatus(text, isError) {
  statusEl.textContent = text || '';
  statusEl.classList.toggle('error', !!isError);
}

function fail(err) {
  console.error(err);
  setStatus('Host failed to boot: ' + ((err && err.message) || err), true);
}

// --- require() shim ------------------------------------------------------
// Bundles may require('react') / require('react-dom') from the host.
// CJS .default interop via Proxy keeps `import`-style destructuring happy.
function interop(mod) {
  return new Proxy(mod, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'default') return target;
      return undefined;
    },
    has() {
      return true;
    },
  });
}

const REACT_DOM_CLIENT = interop(ReactDOM);

function requireShim(name) {
  if (name === 'react') return React;
  if (name === 'react-dom' || name === 'react-dom/client') return REACT_DOM_CLIENT;
  throw new Error('the static host cannot provide module "' + name + '"');
}

// --- Host services ---------------------------------------------------------

const sidebarEntries = new Map(); // id -> { id, order, label, Icon }
const mainPanels = new Map(); // key -> { options, Component }

const slotsService = {
  /**
   * Run an injection callback once and track whatever it registered.
   * The bundle wraps this in ctx.effect, so returning a disposer keeps
   * cordis happy; the callback itself is invoked immediately.
   */
  inject(name, callback) {
    let result;
    try {
      result = callback();
    } catch (err) {
      console.error('[slots] injection failed for ' + name, err);
    }
    const dispose = typeof result === 'function' ? result : null;
    return () => {
      if (dispose) {
        try {
          dispose();
        } catch (err) {
          console.error(err);
        }
      }
    };
  },

  register(options, Component) {
    if (options.name === 'sidebar.panellist') {
      const id = options.id;
      sidebarEntries.set(id, {
        id,
        order: typeof options.order === 'number' ? options.order : 1000,
        label: options.label,
        Icon: Component,
      });
      renderNav();
      return () => {
        if (sidebarEntries.get(id)?.id === id) sidebarEntries.delete(id);
        renderNav();
      };
    }
    if (options.name === 'main') {
      const key = options.key;
      mainPanels.set(key, { options, Component });
      return () => {
        if (mainPanels.get(key)?.Component === Component) mainPanels.delete(key);
        if (currentKey === key) {
          currentKey = null;
          unmountMain();
          mainEl.innerHTML = '';
        }
      };
    }
    console.warn('[slots] unknown slot', options.name);
    return () => {};
  },
};

// ns -> dictionary. Bundles register their whole locale container
// ({ en: {...}, zh: {...}, ... }); a flat dictionary is also accepted.
const dictionaries = new Map();
const pageLang = (navigator.language || 'en').slice(0, 2).toLowerCase();

const localeService = {
  register(ns, dict) {
    dictionaries.set(ns, dict || {});
    return () => dictionaries.delete(ns);
  },
  bind(ns) {
    return function t(key) {
      const dict = dictionaries.get(ns);
      if (!dict) return key;
      const locale =
        dict[pageLang] && typeof dict[pageLang] === 'object'
          ? dict[pageLang]
          : dict.en && typeof dict.en === 'object'
            ? dict.en
            : dict;
      return typeof locale[key] === 'string' ? locale[key] : key;
    };
  },
};

// --- Rendering -------------------------------------------------------------

const h = React.createElement;
const navRoot = ReactDOM.createRoot(navEl);
let mainRoot = null;
let currentKey = null;

function unmountMain() {
  if (mainRoot) {
    try {
      mainRoot.unmount();
    } catch (err) {
      console.error(err);
    }
    mainRoot = null;
  }
}

let cover = null; // set in boot(); the movie-style landing carousel

function selectPanel(key) {
  const entry = mainPanels.get(key);
  if (!entry) return;
  if (window.location.hash !== '#/' + key) {
    window.history.replaceState(null, '', '#/' + key);
  }
  if (cover) cover.hide();
  // Unmount the previous root BEFORE clearing the container, otherwise
  // stale components keep re-rendering into the new root.
  unmountMain();
  mainEl.innerHTML = '';
  currentKey = key;
  mainRoot = ReactDOM.createRoot(mainEl);
  // Bundles read locale via props.t and (a few, e.g. mastermind/asteroids)
  // via props.inject.t — satisfy both shapes.
  const injected = entry.options.inject ? entry.options.inject() : {};
  mainRoot.render(h(entry.Component, { ...injected, inject: injected }));
  renderNav();
}

function sortedSidebar() {
  return [...sidebarEntries.values()].sort((a, b) => a.order - b.order);
}

function renderNav() {
  const entries = sortedSidebar();
  navRoot.render(
    h(
      'ul',
      { className: 'nav-list' },
      entries.map((entry) =>
        h(
          'li',
          { key: entry.id },
          h(
            'button',
            {
              type: 'button',
              className: 'nav-item' + (entry.id === currentKey ? ' active' : ''),
              title: typeof entry.label === 'string' ? entry.label : entry.id,
              onClick: () => selectPanel(entry.id),
            },
            entry.Icon ? h(entry.Icon, { size: 22 }) : null,
            h('span', { className: 'nav-label' }, labelOf(entry)),
          ),
        ),
      ),
    ),
  );
}

function labelOf(entry) {
  try {
    return typeof entry.label === 'function' ? entry.label() : entry.label || entry.id;
  } catch {
    return entry.id;
  }
}

// --- Boot ------------------------------------------------------------------

async function boot() {
  const bundles = await window.__ModuleLoader__.whenReady();

  const root = new Context();
  const host = root.plugin({
    name: 'pages-host',
    apply(ctx) {
      ctx.provide('slots', slotsService);
      ctx.provide('locale', localeService);
    },
  });
  await host.settle();

  const errors = [];
  for (const { id, factory } of bundles) {
    try {
      const surface = factory(requireShim);
      const fiber = root.plugin(surface);
      const snapshot = await fiber.settle();
      if (snapshot.state === 'FAILED') throw snapshot.reason;
      if (snapshot.state === 'PENDING') {
        throw new Error('bundle never activated (missing: ' + snapshot.missing.join(', ') + ')');
      }
    } catch (err) {
      console.error('[host] bundle ' + id + ' failed', err);
      errors.push(id);
    }
  }

  // Mount the movie-style cover carousel (hidden until requested).
  cover = mountCover({
    getEntries: sortedSidebar,
    labelOf,
    play: (id) => {
      if (mainPanels.has(id)) selectPanel(id);
      else console.warn('[host] no panel registered for', id);
    },
  });

  // Route: #/<game-id> opens that game; anything else (default) shows
  // the cover. Follow hash changes made anywhere else in the app.
  const route = () => {
    const id = decodeURIComponent(
      (window.location.hash.match(/^#\/(.+)$/) || [])[1] || '',
    ).trim();
    if (id && mainPanels.has(id)) {
      if (currentKey !== id) selectPanel(id);
      else if (cover) cover.hide(); // re-click of the active game: drop cover
    } else {
      if (cover) cover.show();
    }
  };
  window.addEventListener('hashchange', route);
  route();

  const loaded = bundles.length - errors.length;
  setStatus(
    errors.length
      ? loaded + ' game(s) loaded, ' + errors.length + ' failed: ' + errors.join(', ')
      : loaded + ' game' + (loaded === 1 ? '' : 's') + ' loaded',
    errors.length > 0,
  );
}

boot().catch(fail);