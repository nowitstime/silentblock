# Silentblock

A minimalist, black-and-white deterministic puzzle game fusing *2048*'s global simultaneous movement and merging with *Sokoban*'s spatial deduction and *Void Stranger*'s cryptic, wordless discovery.

> **Status:** Pre-v1 repository setup & design phase (no game code committed yet).  
> Read the full design specification in [`docs/GDD.md`](docs/GDD.md).

## Core Pillars

- **100% Deterministic** — Zero random spawns; every board state is a pure logic puzzle.
- **Wordless Teaching** — Visual silhouettes, motion, and procedural audio teach every rule.
- **Orthogonal Visuals** — Outer box shape dictates movement physics (Rounded = full slide, Sharp = 1-step); inner glyph dictates merge identity.
- **Retroactive Knowledge** — Advanced recipes and hidden behaviors work globally from Room `01`.

## Repository Layout

```text
silentblock/
├── README.md          # Project overview and workflow
├── docs/
│   └── GDD.md         # Game Design Document & open design decisions
├── levels/
│   └── README.md      # ASCII room authoring notes & future level drafts
├── tests/
│   └── README.md      # Deterministic engine & puzzle verification notes
└── index.html         # (Planned for v1) Single-file HTML5 Canvas + Vanilla JS game
```

## Planned Tech Stack (v1)

- **Runtime:** Single-file HTML5 Canvas + Vanilla JavaScript (zero external assets or runtime dependencies; deploys directly via GitHub Pages).
- **Controls:** Touch swipe (mobile-first), Arrow Keys / WASD, `Z` (Undo), `R` (Reset).
- **Audio (v3):** Procedural Web Audio API sound effects.

## Local Development Workflow

Once v1 code is added, no build step or package manager is required:

```bash
# Serve locally for desktop/mobile browser testing
python3 -m http.server 8000

# Run deterministic engine/level unit tests (Node 20+ built-in test runner)
node --test
```

## Roadmap

| Phase | Focus |
|---|---|
| **v1: Playable Core** | Floors, walls, sockets, sliders, 1-steppers, configurable recipes, unlimited undo, linear rooms |
| **v2: Cryptic Depth** | Special-behavior glyphs, Over-Socket warps, voids, cracked walls, hidden map layer |
| **v3: Polish & Juice** | Procedural Web Audio SFX, room transitions, deadlock feedback, `localStorage` persistence |
