# DINHDUY/dsh-arcade-games

Arcade games as ash-puglins

A pnpm workspace of DeepSeek Harness plugin bundles. Every folder under `plugins/` is an independent bundle package: it carries its own `package.json` (declaring `dsh.bundle.patch`), its `cordis.patch.yml`, and its sources.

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
- .gitignore
- LICENSE
- pnpm-workspace.yaml
- README.md

## Working on this workspace

The repository is an official pnpm workspace: run `pnpm install` at the root to link every `plugins/*` package, and `pnpm -C plugins/<name> …` to work on one bundle.

## License

Released under the MIT.

---

Published with the DeepSeek Harness **plugin-publisher-v2** plugin.
