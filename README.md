# Silentblock

A minimalist, black-and-white deterministic puzzle game fusing *2048*'s global simultaneous movement and merging with *Sokoban*'s spatial deduction and *Void Stranger*'s cryptic, wordless discovery.

> **Status:** v1 Playable Core & Visual Level Editor  
> Read the full design specification in [`docs/GDD.md`](docs/GDD.md).

## Core Pillars

- **100% Deterministic** — Zero random spawns; every board state is a pure logic puzzle.
- **Wordless Teaching** — Visual silhouettes, motion, and procedural audio teach every rule.
- **Orthogonal Visuals** — Outer box shape dictates movement physics (Rounded = full slide, Sharp = 1-step); inner glyph dictates merge identity.
- **Retroactive Knowledge** — Advanced recipes and hidden behaviors work globally from Room `01`.

## Repository Layout

```text
silentblock/
├── index.html         # Playable HTML5 Canvas + Vanilla JS game (v1)
├── editor.html        # Dedicated Visual Level Editor + BFS solver + live palette switcher
├── package.json       # Minimal ES module manifest for `node --test` (zero dependencies)
├── src/
│   ├── constants.js   # Directions, tile/box/glyph constants, grayscale theme presets
│   ├── recipes.js     # Configurable specificity-ranked merge matrix
│   ├── engine.js      # Pure deterministic front-to-back board resolution & win checks
│   ├── solver.js      # Capped BFS solver + analyzeLevel play stats (dead ends, shortest solutions, ...)
│   ├── solver-client.js / solver.worker.js  # Runs the solver in a Web Worker (progress, cancel)
│   ├── levels.js      # Level validation, normalization & 6 starter sandbox rooms
│   ├── renderer.js    # High-DPI Canvas vector renderer & tween engine
│   ├── input.js       # Touch swipe, keyboard controls & 1-move input buffer
│   ├── game.js        # Game page controller
│   ├── editor.js      # Level Editor controller
│   └── styles.css     # Shared minimalist monochrome UI styles
├── docs/
│   └── GDD.md         # Game Design Document & decision tracker
├── levels/
│   └── README.md      # Structured room format reference
└── tests/
    ├── recipes.test.js
    ├── engine.test.js
    ├── solver.test.js
    ├── analyze.test.js
    └── levels.test.js
```

## Local Development Workflow

No build step or package installation is required:

```bash
# Serve locally for desktop/mobile browser testing (needed for native ES modules)
python3 -m http.server 8000

# Open:
#   Game:   http://localhost:8000/index.html
#   Editor: http://localhost:8000/editor.html

# Run automated deterministic engine, recipe, solver & level tests (Node 20+)
node --test
```

## Controls

- **Touch:** Swipe anywhere on the board.
- **Keyboard:** Arrow Keys or `W` `A` `S` `D` to shift, `Z` (or `Backspace`) to Undo, `R` to Reset.
- **Editor:** `Ctrl/Cmd+Z` undoes room edits, `Ctrl/Cmd+Shift+Z` (or `Ctrl+Y`) redoes them. `\` hides or shows both side panels, `?` lists every shortcut.

## Roadmap

The detailed, phase-by-phase plan with exit criteria lives in [`docs/ROADMAP.md`](docs/ROADMAP.md). Summary:

| Phase | Focus |
|---|---|
| **v1: Playable Core & Editor** | Floors, walls, open & box-typed sockets, sliders, 1-steppers, specificity-based configurable recipes, unlimited undo, 6 sandbox rooms, separate `editor.html` with BFS solver & live palette preview |
| **v2: Cryptic Depth** | Special-behavior glyphs, Over-Socket warps, voids, cracked walls, hidden map layer, v2 editor tools |
| **v3: Polish & Juice** | Procedural Web Audio SFX, room transitions, deadlock feedback, `localStorage` persistence |
