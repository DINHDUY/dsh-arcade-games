# DINHDUY/dsh-arcade-games

Arcade games as dsh-plugins

A pnpm workspace of DeepSeek Harness plugin bundles. Every folder under `plugins/` is an independent bundle package: it carries its own `package.json` (declaring `dsh.bundle.patch`), its `cordis.patch.yml`, and its sources.

## Play in the browser (GitHub Pages)

Every game is also playable at **<https://dinhduy.github.io/dsh-arcade-games/>** — a fully static host under [`docs/`](docs/) that runs the browser halves of the plugins with React 18 + Cordis, no backend.

The landing page is a **movie-style cover carousel** of every game: each slide shows the title, the original release year and publisher, a short story blurb, and how-to-play key hints over a tinted in-game screenshot, cycling automatically every 4 seconds. Cover data lives in `docs/games-meta.json` and poster captures in `docs/assets/games/<id>.jpg`. Individual games are deep-linkable via hashes: `#/tetris`, `#/snake`, … A blank or unknown hash shows the cover; "Browse all games" drops into the classic sidebar shell.

Publishing flow:

1. `node docs/sync.mjs` discovers every publishable bundle under `plugins/` (a directory with `package.json` + a `client.js` containing the `__ModuleLoader__.load` marker) and mirrors its browser half byte-identical into `docs/plugins/<name>/` (generated output, git-ignored). `--check` verifies the mirrors in CI.
2. Every push to `main` runs [.github/workflows/pages.yml](.github/workflows/pages.yml), which re-syncs, verifies, and deploys `docs/` to GitHub Pages (workflow build type).
3. `docs/build-vendor.mjs` rebuilds the vendored Cordis bundle when the runtime version changes; the React UMD builds live in `docs/vendor/`.

For local development, a [Makefile](Makefile) wraps the common tasks — run `make` for the list (`make serve` serves `docs/` on `http://127.0.0.1:8080/`, `make sync`/`make check` mirror and verify the plugin bundles, `make vendor` rebuilds the vendored Cordis bundle).

Known harmless 404s on the static host (bundles degrade gracefully; per the repo rules the plugins are never modified):

- **ffvii** POSTs to the root-absolute `/api/ffvii.rpc` (host-side narrative engine); the panel catches the failure and falls back to its built-in deterministic play.
- **whack-a-mole** loads `./icon.svg` relative to the page root; the nav entry simply shows its text label.

## Install a plugin with DeepSeek Harness

Each plugin installs from this repository with the repository URL plus a `#path:` subdirectory spec:

1. Open DeepSeek Harness and go to **Plugins** (the Plugin Manager).
2. Choose **Add plugin** and paste the plugin's install spec:

   - **@local/2048** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/2048`
   - **@local/aim-trainer** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/aim-trainer`
   - **@local/air-hockey** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/air-hockey`
   - **@local/ant-farm** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/ant-farm`
   - **@local/aquarium** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/aquarium`
   - **@local/archer** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/archer`
   - **@local/asteroids** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/asteroids`
   - **@local/balloon-pop** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/balloon-pop`
   - **@local/basketball** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/basketball`
   - **@local/battle-city** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/battle-city`
   - **@local/billiards** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/billiards`
   - **@local/blackjack** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/blackjack`
   - **@local/blackjack-swap** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/blackjack-swap`
   - **@local/bowling** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/bowling`
   - **@local/brick-breaker** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/brick-breaker`
   - **@local/bubble-shooter** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/bubble-shooter`
   - **@local/centipede** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/centipede`
   - **@local/checkers** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/checkers`
   - **@local/chess-lite** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/chess-lite`
   - **@local/collapse** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/collapse`
   - **@local/color-test** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/color-test`
   - **@local/connect-four** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/connect-four`
   - **@local/cookie-clicker** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/cookie-clicker`
   - **@local/cribbage** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/cribbage`
   - **@local/dartboard** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/dartboard`
   - **@local/dig-dug** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/dig-dug`
   - **@local/dodge** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/dodge`
   - **@local/donkey-kong** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/donkey-kong`
   - **@local/dots-and-boxes** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/dots-and-boxes`
   - **@local/egg-catcher** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/egg-catcher`
   - **@local/endless-runner** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/endless-runner`
   - **@local/farkle** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/farkle`
   - **@local/ffvii** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/ffvii`
   - **@local/fishing** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/fishing`
   - **@local/flappy-bird** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/flappy-bird`
   - **@local/flow-free** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/flow-free`
   - **@local/freecell** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/freecell`
   - **@local/frogger** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/frogger`
   - **@local/fruit-slicer** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/fruit-slicer`
   - **@local/gomoku** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/gomoku`
   - **@local/hangman** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/hangman`
   - **@local/hearts** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/hearts`
   - **@local/hi-lo** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/hi-lo`
   - **@local/lemonade** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/lemonade`
   - **@local/life-game** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/life-game`
   - **@local/lights-out** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/lights-out`
   - **@local/ludo** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/ludo`
   - **@local/lunar-lander** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/lunar-lander`
   - **@local/mastermind** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/mastermind`
   - **@local/match-3** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/match-3`
   - **@local/maze** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/maze`
   - **@local/memory** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/memory`
   - **@local/minesweeper** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/minesweeper`
   - **@local/missile-command** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/missile-command`
   - **@local/nim** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/nim`
   - **@local/nonogram** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/nonogram`
   - **@local/pacman** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/pacman`
   - **@local/paper-toss** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/paper-toss`
   - **@local/peg-solitaire** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/peg-solitaire`
   - **@local/penalty-shootout** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/penalty-shootout`
   - **@local/pipe-mania** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/pipe-mania`
   - **@local/poker-draw** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/poker-draw`
   - **@local/pong** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/pong`
   - **@local/reaction** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/reaction`
   - **@local/reversi** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/reversi`
   - **@local/rps** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/rps`
   - **@local/shooting-gallery** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/shooting-gallery`
   - **@local/simon** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/simon`
   - **@local/sliding-puzzle** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/sliding-puzzle`
   - **@local/snake** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/snake`
   - **@local/snakes-ladders** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/snakes-ladders`
   - **@local/sokoban** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/sokoban`
   - **@local/solitaire** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/solitaire`
   - **@local/space-invaders** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/space-invaders`
   - **@local/space-war** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/space-war`
   - **@local/spider** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/spider`
   - **@local/sudoku** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/sudoku`
   - **@local/tamagotchi** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/tamagotchi`
   - **@local/tetris** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/tetris`
   - **@local/tic-tac-toe** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/tic-tac-toe`
   - **@local/tower-defense** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/tower-defense`
   - **@local/tower-of-hanoi** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/tower-of-hanoi`
   - **@local/typing-race** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/typing-race`
   - **@local/unblock-me** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/unblock-me`
   - **@local/video-poker** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/video-poker`
   - **@local/war** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/war`
   - **@local/whack-a-mole** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/whack-a-mole`
   - **@local/word-scramble** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/word-scramble`
   - **@local/word-search** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/word-search`
   - **@local/wordle** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/wordle`
   - **@local/yahtzee** v1.0.0 — `github:DINHDUY/dsh-arcade-games#path:/plugins/yahtzee`

   The plain repository URL https://github.com/DINHDUY/dsh-arcade-games lists every plugin; the spec above selects one package inside the workspace.

3. When the install finishes, the plugin's rows are active and it is ready to use.

## Plugins

### @local/2048 v1.0.0

- **Directory:** `plugins/2048/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/2048`

### @local/aim-trainer v1.0.0

- **Directory:** `plugins/aim-trainer/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/aim-trainer`

### @local/air-hockey v1.0.0

- **Directory:** `plugins/air-hockey/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/air-hockey`

### @local/ant-farm v1.0.0

- **Directory:** `plugins/ant-farm/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/ant-farm`

### @local/aquarium v1.0.0

- **Directory:** `plugins/aquarium/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/aquarium`

### @local/archer v1.0.0

- **Directory:** `plugins/archer/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/archer`

### @local/asteroids v1.0.0

- **Directory:** `plugins/asteroids/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/asteroids`

### @local/balloon-pop v1.0.0

- **Directory:** `plugins/balloon-pop/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/balloon-pop`

### @local/basketball v1.0.0

- **Directory:** `plugins/basketball/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/basketball`

### @local/battle-city v1.0.0

- **Directory:** `plugins/battle-city/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/battle-city`

### @local/billiards v1.0.0

- **Directory:** `plugins/billiards/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/billiards`

### @local/blackjack v1.0.0

- **Directory:** `plugins/blackjack/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/blackjack`

### @local/blackjack-swap v1.0.0

- **Directory:** `plugins/blackjack-swap/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/blackjack-swap`

### @local/bowling v1.0.0

- **Directory:** `plugins/bowling/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/bowling`

### @local/brick-breaker v1.0.0

- **Directory:** `plugins/brick-breaker/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/brick-breaker`

### @local/bubble-shooter v1.0.0

- **Directory:** `plugins/bubble-shooter/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/bubble-shooter`

### @local/centipede v1.0.0

- **Directory:** `plugins/centipede/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/centipede`

### @local/checkers v1.0.0

- **Directory:** `plugins/checkers/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/checkers`

### @local/chess-lite v1.0.0

- **Directory:** `plugins/chess-lite/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/chess-lite`

### @local/collapse v1.0.0

- **Directory:** `plugins/collapse/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/collapse`

### @local/color-test v1.0.0

- **Directory:** `plugins/color-test/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/color-test`

### @local/connect-four v1.0.0

- **Directory:** `plugins/connect-four/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/connect-four`

### @local/cookie-clicker v1.0.0

- **Directory:** `plugins/cookie-clicker/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/cookie-clicker`

### @local/cribbage v1.0.0

- **Directory:** `plugins/cribbage/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/cribbage`

### @local/dartboard v1.0.0

- **Directory:** `plugins/dartboard/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/dartboard`

### @local/dig-dug v1.0.0

- **Directory:** `plugins/dig-dug/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/dig-dug`

### @local/dodge v1.0.0

- **Directory:** `plugins/dodge/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/dodge`

### @local/donkey-kong v1.0.0

- **Directory:** `plugins/donkey-kong/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/donkey-kong`

### @local/dots-and-boxes v1.0.0

- **Directory:** `plugins/dots-and-boxes/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/dots-and-boxes`

### @local/egg-catcher v1.0.0

- **Directory:** `plugins/egg-catcher/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/egg-catcher`

### @local/endless-runner v1.0.0

- **Directory:** `plugins/endless-runner/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/endless-runner`

### @local/farkle v1.0.0

- **Directory:** `plugins/farkle/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/farkle`

### @local/ffvii v1.0.0

- **Directory:** `plugins/ffvii/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/ffvii`

### @local/fishing v1.0.0

- **Directory:** `plugins/fishing/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/fishing`

### @local/flappy-bird v1.0.0

- **Directory:** `plugins/flappy-bird/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/flappy-bird`

### @local/flow-free v1.0.0

- **Directory:** `plugins/flow-free/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/flow-free`

### @local/freecell v1.0.0

- **Directory:** `plugins/freecell/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/freecell`

### @local/frogger v1.0.0

- **Directory:** `plugins/frogger/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/frogger`

### @local/fruit-slicer v1.0.0

- **Directory:** `plugins/fruit-slicer/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/fruit-slicer`

### @local/gomoku v1.0.0

- **Directory:** `plugins/gomoku/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/gomoku`

### @local/hangman v1.0.0

- **Directory:** `plugins/hangman/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/hangman`

### @local/hearts v1.0.0

- **Directory:** `plugins/hearts/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/hearts`

### @local/hi-lo v1.0.0

- **Directory:** `plugins/hi-lo/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/hi-lo`

### @local/lemonade v1.0.0

- **Directory:** `plugins/lemonade/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/lemonade`

### @local/life-game v1.0.0

- **Directory:** `plugins/life-game/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/life-game`

### @local/lights-out v1.0.0

Lights Out — a canvas toggle puzzle presented as a native Harness Web UI panel.

- **Directory:** `plugins/lights-out/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/lights-out`

### @local/ludo v1.0.0

- **Directory:** `plugins/ludo/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/ludo`

### @local/lunar-lander v1.0.0

- **Directory:** `plugins/lunar-lander/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/lunar-lander`

### @local/mastermind v1.0.0

- **Directory:** `plugins/mastermind/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/mastermind`

### @local/match-3 v1.0.0

- **Directory:** `plugins/match-3/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/match-3`

### @local/maze v1.0.0

- **Directory:** `plugins/maze/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/maze`

### @local/memory v1.0.0

- **Directory:** `plugins/memory/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/memory`

### @local/minesweeper v1.0.0

- **Directory:** `plugins/minesweeper/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/minesweeper`

### @local/missile-command v1.0.0

- **Directory:** `plugins/missile-command/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/missile-command`

### @local/nim v1.0.0

- **Directory:** `plugins/nim/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/nim`

### @local/nonogram v1.0.0

Nonogram (Picross) canvas logic-puzzle panel plugin for DeepSeek Harness Web.

- **Directory:** `plugins/nonogram/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/nonogram`

### @local/pacman v1.0.0

- **Directory:** `plugins/pacman/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/pacman`

### @local/paper-toss v1.0.0

- **Directory:** `plugins/paper-toss/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/paper-toss`

### @local/peg-solitaire v1.0.0

- **Directory:** `plugins/peg-solitaire/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/peg-solitaire`

### @local/penalty-shootout v1.0.0

- **Directory:** `plugins/penalty-shootout/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/penalty-shootout`

### @local/pipe-mania v1.0.0

- **Directory:** `plugins/pipe-mania/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/pipe-mania`

### @local/poker-draw v1.0.0

- **Directory:** `plugins/poker-draw/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/poker-draw`

### @local/pong v1.0.0

- **Directory:** `plugins/pong/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/pong`

### @local/reaction v1.0.0

- **Directory:** `plugins/reaction/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/reaction`

### @local/reversi v1.0.0

- **Directory:** `plugins/reversi/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/reversi`

### @local/rps v1.0.0

- **Directory:** `plugins/rps/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/rps`

### @local/shooting-gallery v1.0.0

- **Directory:** `plugins/shooting-gallery/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/shooting-gallery`

### @local/simon v1.0.0

- **Directory:** `plugins/simon/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/simon`

### @local/sliding-puzzle v1.0.0

- **Directory:** `plugins/sliding-puzzle/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/sliding-puzzle`

### @local/snake v1.0.0

- **Directory:** `plugins/snake/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/snake`

### @local/snakes-ladders v1.0.0

- **Directory:** `plugins/snakes-ladders/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/snakes-ladders`

### @local/sokoban v1.0.0

- **Directory:** `plugins/sokoban/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/sokoban`

### @local/solitaire v1.0.0

- **Directory:** `plugins/solitaire/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/solitaire`

### @local/space-invaders v1.0.0

- **Directory:** `plugins/space-invaders/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/space-invaders`

### @local/space-war v1.0.0

- **Directory:** `plugins/space-war/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/space-war`

### @local/spider v1.0.0

- **Directory:** `plugins/spider/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/spider`

### @local/sudoku v1.0.0

- **Directory:** `plugins/sudoku/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/sudoku`

### @local/tamagotchi v1.0.0

- **Directory:** `plugins/tamagotchi/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/tamagotchi`

### @local/tetris v1.0.0

- **Directory:** `plugins/tetris/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/tetris`

### @local/tic-tac-toe v1.0.0

- **Directory:** `plugins/tic-tac-toe/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/tic-tac-toe`

### @local/tower-defense v1.0.0

- **Directory:** `plugins/tower-defense/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/tower-defense`

### @local/tower-of-hanoi v1.0.0

- **Directory:** `plugins/tower-of-hanoi/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/tower-of-hanoi`

### @local/typing-race v1.0.0

- **Directory:** `plugins/typing-race/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/typing-race`

### @local/unblock-me v1.0.0

- **Directory:** `plugins/unblock-me/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/unblock-me`

### @local/video-poker v1.0.0

- **Directory:** `plugins/video-poker/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/video-poker`

### @local/war v1.0.0

- **Directory:** `plugins/war/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/war`

### @local/whack-a-mole v1.0.0

- **Directory:** `plugins/whack-a-mole/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/whack-a-mole`

### @local/word-scramble v1.0.0

- **Directory:** `plugins/word-scramble/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/word-scramble`

### @local/word-search v1.0.0

- **Directory:** `plugins/word-search/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/word-search`

### @local/wordle v1.0.0

- **Directory:** `plugins/wordle/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/wordle`

### @local/yahtzee v1.0.0

- **Directory:** `plugins/yahtzee/`
- **Type:** Web panel bundle (Host + Client)
- **Install:** `github:DINHDUY/dsh-arcade-games#path:/plugins/yahtzee`

## Workspace layout

- docs/
  - index.html
- plugins/
  - 2048/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - aim-trainer/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - air-hockey/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - ant-farm/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - aquarium/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - archer/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - asteroids/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - balloon-pop/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - basketball/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - battle-city/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - billiards/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - blackjack/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - blackjack-swap/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - bowling/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - brick-breaker/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - bubble-shooter/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - centipede/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - checkers/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - chess-lite/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - collapse/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - color-test/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - connect-four/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - cookie-clicker/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - cribbage/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - dartboard/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - dig-dug/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - dodge/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - donkey-kong/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - dots-and-boxes/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - egg-catcher/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - endless-runner/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - farkle/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - ffvii/
    - locale/
      - de.json
      - en.json
      - es.json
      - fr.json
      - ja.json
      - pt.json
      - ru.json
      - zh.json
    - src/
      - engine.js
    - build.mjs
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - fishing/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - flappy-bird/
    - locale/
      - en.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - flow-free/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - freecell/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - frogger/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - fruit-slicer/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - gomoku/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - hangman/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - hearts/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - hi-lo/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - lemonade/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - life-game/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - lights-out/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - ludo/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - lunar-lander/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - mastermind/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - match-3/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - maze/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - memory/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - minesweeper/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - missile-command/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - nim/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - nonogram/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - pacman/
    - locale/
      - en.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - paper-toss/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - peg-solitaire/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - penalty-shootout/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - pipe-mania/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - poker-draw/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - pong/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - reaction/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - reversi/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - rps/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - shooting-gallery/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - simon/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - sliding-puzzle/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - snake/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - snakes-ladders/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - sokoban/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - solitaire/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - space-invaders/
    - locale/
      - en.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - space-war/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - spider/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - sudoku/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - tamagotchi/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - tetris/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - tic-tac-toe/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - tower-defense/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - tower-of-hanoi/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - typing-race/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - unblock-me/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - video-poker/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - war/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - whack-a-mole/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - word-scramble/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - word-search/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - wordle/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
  - yahtzee/
    - locale/
      - en.json
      - zh.json
    - client.js
    - cordis.patch.yml
    - icon.svg
    - index.js
    - package.json
- .gitignore
- LICENSE
- pnpm-workspace.yaml
- README.md

## Working on this workspace

The repository is an official pnpm workspace: run `pnpm install` at the root to link every `plugins/*` package, and `pnpm -C plugins/<name> …` to work on one bundle.

## License

Released under the MIT.
