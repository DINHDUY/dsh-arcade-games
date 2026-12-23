---
mode: agent
description: Build a static GitHub Pages host (all source under docs/) that runs Cordis-style plugin games in the browser, plus a GitHub Action that auto-discovers plugins and deploys on every push to main/master.
---

# Publish a self-contained GitHub Pages host for plugin games

Turn this repository into a fully static game host published to GitHub Pages.
Everything the host needs must live under `docs/`. The page must run entirely
in the browser (no backend, no services). **Never modify anything under
`plugins/<game>/`** — the host must adapt to the plugins, not the other way
around.

## 0. Survey the repo first

- Find every plugin directory under `plugins/` and read its `package.json`
  (`name` is the bundle identity) and `client.js`.
- Confirm the browser-bundle contract each client follows:
  `window.__ModuleLoader__.load({ id, factory(require) })`, where the factory
  returns a Cordis plugin surface `{ inject: [...], apply(ctx) }` and may
  `require('react')` / `require('react-dom')` from the host.
- Note runtime path assumptions inside bundles, e.g. workers fetched with
  `new URL('plugins/<pkg>/public/...', document.baseURI)` — the mirror layout
  under `docs/plugins/<pkg>/` must preserve these paths byte-for-byte.
- Note root-absolute fetches (e.g. a ChessDB proxy) that will 404 on static
  hosting; verify the plugin degrades gracefully (built-in fallback). This is
  expected and harmless — document it, don't "fix" it in the plugin.

## 1. Vendor the runtime into docs/vendor/

- React + ReactDOM **18.3.1 UMD production** builds (classic scripts
  defining `window.React` / `window.ReactDOM`).
- **Cordis 4.0.0-rc.16** bundled to an ESM file with esbuild (e.g.
  `esbuild node_modules/cordis/lib/index.js --bundle --format=esm
  --outfile=docs/vendor/cordis.js`). Keep `docs/build-vendor.mjs` so the
  vendor step is reproducible; verify the bundle loads as ESM in node.

## 2. Build the host shell under docs/

- `docs/app/loader.js` — a classic (non-module) script defining
  `window.__ModuleLoader__` with `load`, `drain`, `finish`, `whenReady`.
  Bundles call `load()` before the host drains; use a `ready` flag plus
  resolver list so `finish()` called before or after `whenReady()` both work
  (no boot race).
- `docs/app/main.js` — ES module that:
  - Creates a real Cordis `Context`; `ctx.provide('slots', ...)` and
    `ctx.provide('locale', ...)` implementing what the bundles inject
    (slots: `sidebar.panellist` ordering + `main` panel registration;
    locale: minimal `t()` service). Remember cordis rc quirks: `ctx.effect`
    setup functions must return a disposer, and plugin surfaces are loaded
    with `root.plugin(surface)` + `await fiber.settle()`.
  - Provides a `require()` shim for the bundles (`react`, `react-dom`, with
    CJS `.default` interop via Proxy).
  - Boots only after `window.__ModuleLoader__.whenReady()`.
  - Renders the active panel into `#main` with ReactDOM 18 `createRoot`, and
    **unmount the previous root before clearing the container** (otherwise
    stale components keep re-rendering into the new root).
- `docs/app/styles.css` — app shell layout, plus the design-token aliases the
  plugins read (`--dsw-alias-*` in light and dark themes; grep the plugin
  sources for the exact variable list). Panels are flexible rows
  (board + info column), so stretch the panel root:
  `#main > * { flex: 1 1 auto; min-width: 0; }` — otherwise wide plugin
  bodies wrap/break on first open.
- `docs/index.html` — static shell (`header`, `nav#nav`, `main#main`,
  `#status`) that loads vendor scripts + loader, then fetches
  `plugins/list.json` and injects each listed bundle as a classic
  `<script async=false>` in order, calling `__ModuleLoader__.finish()` in
  `.finally`. Show a clear error in `#status` if `list.json` is missing.
- Optional `docs/app/defaults.js` — for host-side preferences (e.g. a
  game's default engine mode) that cannot be done without editing bundles:
  after each panel mounts (inside `requestAnimationFrame`), drive the
  panel's own controls (click the right toggle button; for React-controlled
  `<select>`s use the native value setter + dispatch `change`).

## 3. Write docs/sync.mjs (discover + mirror)

- Discover bundles under `plugins/`: a directory is publishable when it has
  `package.json` (use its `name`) and a `client.js` containing the marker
  `__ModuleLoader__.load`. Skip others with a log line.
- Copy each bundle's browser half **verbatim** (byte-identical, no
  transforms) into `docs/plugins/<package-name>/`, preserving subpaths
  (`client.js`, `icon.svg`, `public/...`).
- Write `docs/plugins/list.json` (`[{ id, client, icon? }]` — consumed by
  index.html) and `docs/plugins/manifest.json` (sha256 of every mirrored
  file). Prune mirrors of bundles that no longer exist.
- Support `node docs/sync.mjs --check` to verify copies match sources
  (exit 1 on drift) — used by CI.
- `docs/plugins/` is generated output: add it to `.gitignore`, and if a
  previous commit tracked it, `git rm -r` it (remember `git rm -f` also
  deletes the working-tree copies — regenerate with `node docs/sync.mjs`).

## 4. Add the publishing workflow

`.github/workflows/pages.yml`:

- Triggers: `push` on `branches: [main, master]` **and** `workflow_dispatch`.
- `permissions: contents: read, pages: write, id-token: write`; job pair
  build → deploy with `environment: github-pages`.
- Steps: checkout → setup-node → `node docs/sync.mjs` followed by
  `node docs/sync.mjs --check` → `actions/configure-pages@v5` →
  `actions/upload-pages-artifact@v3` (path `docs`) →
  `actions/deploy-pages@v4`.

## 5. Verify locally before pushing

- `node docs/sync.mjs` then serve `docs/` with any static server
  (e.g. `python3 -m http.server`) and check in a real browser: every game
  appears in the nav with its icon, each panel mounts and is playable,
  default modes apply, and there are no page errors (ignore expected 404s
  from root-absolute fallback routes).
- Also test: adding a throwaway plugin directory appears automatically after
  re-running sync (and remove it afterwards).

## 6. Publish and verify live

- Commit + push; the workflow runs on push.
- If Pages was previously legacy `main:/docs`, switch it to workflow builds:
  `gh api -X PUT repos/<owner>/<repo>/pages -f build_type=workflow`
  (the value is `workflow`; `advanced` is rejected). Do the switch **before**
  the first workflow deploy if possible.
- If newly added paths 404 on the live site right after the deploy succeeded
  and the downloaded artifact clearly contains them, the edge cache likely
  holds stale negatives from the source-switch window: re-run the workflow
  (`gh workflow run pages.yml`) and re-probe rather than changing code.
- Final live check in the browser: nav lists all games, defaults apply, no
  unexpected errors. Update the README with the URL and the publishing flow.

## Rules

- No changes under `plugins/<game>/` — ever.
- All host source stays under `docs/`; the site must work from a cold
  browser-load with zero backend.
- Keep every mirrored plugin file byte-identical to its source.