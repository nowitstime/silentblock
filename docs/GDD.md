# Game Design Document: Silentblock

## 1. High-Level Concept

**Silentblock** is a minimalist, black-and-white deterministic puzzle game that fuses *2048*'s global simultaneous movement and merging with *Sokoban*'s spatial deduction and *Void Stranger*'s cryptic, wordless discovery.

Players swipe to shift every movable block on the grid at once, combining geometric glyphs to satisfy floor sockets. On the surface, Silentblock presents as a clean, linear sequence of logic puzzles (`01 → 02 → 03...`). Underneath, it is a rule-discovery game where recipes and behaviors learned late in the game can be carried back to early rooms to trigger hidden outcomes and alternate paths.

### Design Pillars

- **100% Deterministic:** Zero random spawns. Every board state is a solvable logic puzzle.
- **Wordless Teaching:** Zero tutorial text. Visual silhouettes, motion, and audio teach every rule.
- **Orthogonal Visuals:** Outer shape dictates how a block moves; inner glyph dictates what it merges into.
- **Retroactive Knowledge:** Advanced recipes work globally from Room `01`, rewarding players who experiment or revisit early rooms.

---

## 2. Visual Direction, Audio & UI

### Aesthetic

- **Palette:** Strict black, white, and grayscale. High contrast ensures instant readability on phone screens.
- **Color Polarity (Starting Default):** Light mode default — solid minimalist **black boxes** containing crisp white geometric glyphs on a **white or soft light-gray background**. Exact grayscale tones and visual styling remain open to hands-on visual iteration once v1 is renderable.
- **Sockets:** Faint, dotted-outline glyphs etched directly into floor tiles.
  - **Open Sockets (Early Game):** Dotted inner glyph only — satisfied by **any** outer box shape with the matching glyph.
  - **Box-Specific Sockets (Mid/Late Game):** Dotted inner glyph framed by faint dotted corner/box outlines (**rounded corners** vs. **sharp corners**), requiring both the matching glyph and the matching outer box shape.
- **Walls:** Flat, solid dark-gray or black framing that carves out irregular room shapes inside the grid.

### Orthogonal Block Language

Separating movement physics from merge identity lets the player read any block at a glance:

- **Outer Box = Movement Physics**
  - **Rounded Box:** Full-board slide (*2048*-style). Travels until blocked by a wall or another block.
  - **Sharp Square Box:** Single-step (*Threes!*-style). Moves exactly 1 tile per swipe.
  - `[?]` Future box types (e.g., double-bordered or hatched box = immovable/rooted).
- **Inner Glyph = Merge Identity**
  - Starts with Dots, Directional Lines, and Crosses, expanding into compound and secret symbols.

### Minimalist HUD & Feedback

- **Top:** Subtle room number (`01`, `02`, `03...`). Kept clean—and positioned so it can optionally be subverted in later meta-puzzles.
- **Bottom:** Two small, minimalist icons: **Undo** (unlimited) and **Reset**.
- **Audio ("Juice"):** Procedural Web Audio API sound design—no external audio files.
  - Soft, fast whoosh/click for rounded sliders.
  - Short, heavier low-end thud for sharp 1-steppers.
  - Clean harmonic chime on a valid merge; subtle, resonant lock-in tone when a socket is satisfied.
- **Deadlock Feedback:** `[?]` Decide between pure silence (invalid swipes simply do nothing) vs. a subtle pulse on the Reset icon when no legal moves remain.

---

## 3. Core Mechanics & Resolution Laws

### Input & Movement

- **Controls:** Touch swipe anywhere on screen (mobile-first), plus Arrow Keys / WASD on desktop (`Z` for Undo, `R` for Reset).
- **Global Simultaneous Input:** Every swipe applies the same direction to all movable blocks on the board.
- **Front-to-Back Resolution:** To keep mixed-speed boards predictable, blocks resolve starting from the leading edge of the swipe direction (e.g., on a Right swipe, resolve from rightmost column to leftmost column, row by row).

### Collision & Merging Rules

- **Mixed-Speed Collisions:**
  - If a **1-stepper** is ahead of a **slider**, the 1-stepper moves 1 square and stops. The slider behind it then travels until it collides with the 1-stepper—either stopping directly behind it or merging with it if their glyphs form a valid recipe.
  - If a **slider** is ahead of a **1-stepper**, the slider rockets to the far wall/obstacle first, and the 1-stepper simply advances 1 square into the newly vacated space.
- **Box Inheritance:** When a moving block merges into a stationary/target block, the resulting block inherits the **moving block's outer box** (its movement physics).
  - *Example:* A Rounded Slider slamming into a Sharp 1-Stepper produces a Rounded Slider. A Sharp 1-Stepper stepping into a Rounded Slider produces a Sharp 1-Stepper.
- **Chain Merging & Multi-Pair Resolution:** Chain merging is disabled for v1 (`allowChainMerge: false`). A block that merges during a swipe is flagged as `mergedThisTurn` and cannot merge a second time until the next swipe. (Kept as a boolean toggle in code to test feel during prototyping.)
  - Because resolution runs front-to-back, a row of four identical blocks against a wall (`[A][B][C][D][#]`, swipe Right) behaves cleanly by physics type with zero special cases:
    - **Four Rounded Sliders:** `C` merges into `D` (`mergedThisTurn`), `B` slides up behind `CD`, and `A` slides into `B` → **two merged pairs** (`[ . ][ . ][ AB ][ CD ]`).
    - **Four Sharp 1-Steppers:** `C` merges into `D` (vacating `C`'s tile), `B` steps 1 tile into that vacated space, and `A` steps 1 tile into `B`'s vacated space → **one merge** (`[ . ][ A ][ B ][ CD ]`).

### The Glyph & Recipe System

- **Directional & Context-Sensitive Merging:** Recipes are configurable and support progressively stricter matching rules:
  - Early-game recipes feel open and forgiving (e.g., order-insensitive, any box type).
  - Deeper/secret recipes can require specific **swipe axis**, **collision order** (`movingGlyph` hitting `targetGlyph` vs. vice versa), or **outer box types** (`movingBox` / `targetBox`).
  - When multiple recipes could apply, the engine resolves the **most specific match**.
- **Wordless Discovery:** New recipes are taught by placing an unfamiliar glyph outline on a floor socket. Because the board only contains a small set of starter blocks, the player deduces the recipe by experimenting.
- **Special-Behavior Glyphs (Mid/Late Game):** Certain complex combinations don't just satisfy sockets—they alter the board or physics (e.g., immovable anchors, wall-breakers, or splitters).
- **Configurable v1 Recipes (Deferred Lock-In):** The exact recipe table is intentionally data-driven in code so starter Dot/Line/Cross rules and later strict recipes can be iterated rapidly through playtesting.

---

## 4. Win Condition & The Secret Layer

### Standard Clear: The Socket

- A level is cleared when every floor socket on the board has a matching block come to rest on it at the end of a swipe. *(Sliding through a socket without stopping does not trigger a win.)*
- **Open vs. Box-Required Sockets:** Early sockets match **glyph only** (`box: "any"`). Later sockets can also require a specific outer box shape (`box: "rounded"` or `box: "sharp"`), telegraphed wordlessly via faint rounded or sharp corner outlines around the socket.
- **Leftover Blocks Allowed:** Extra unused blocks may remain elsewhere on the board when all sockets are satisfied (enabling helper/stopper blocks and future Over-Socketing).
- **Multi-Socket Rooms:** Mid-to-late levels feature 2 or more sockets that must all be satisfied simultaneously on the same turn.

### The Secret Hook: Over-Socketing

- The dotted glyph on a socket represents the minimum requirement to clear the room.
- Later in the game, players learn that placing a higher-tier or specific secret glyph onto a standard socket doesn't just clear the room—it triggers an alternate exit, warping the player to a hidden room or secret layer of the map.
- Because these recipes are active globally from Room `01`, early rooms that seemed simple can be revisited and "broken" once the player knows what to build.
- **Over-Socket Rules & Telegraphing (Deferred to v2):** Exact qualifying glyphs, visual/audio warp signaling, and how the hidden map reconnects to the main sequence will be finalized during v2 design.

---

## 5. Level Design & Technical Architecture

### Grid & Level Format

- **Variable Board Sizes:** Boards are not locked to 4×4. Rooms scale from 3×3 (tight single-concept onboarding) up to 5×5 / 6×6 or asymmetric shapes carved out with walls, all auto-scaled to fit cleanly on mobile screens.
- **Structured Array Level Format:** Rather than squeezing multi-attribute tiles into single ASCII characters, each room is stored as a clean, extensible structured object (JSON/JS) inside a list of rooms:
  - `grid` / `tiles`: 2D array of terrain tiles (e.g. `"floor"`, `"wall"`, and future v2 tiles like `"void"` or `"cracked_wall"`).
  - `sockets`: array of socket objects (`{ x, y, glyph, box: "any" | "rounded" | "sharp", ... }`).
  - `blocks`: array of starting block objects (`{ x, y, box: "rounded" | "sharp", glyph, ... }`).
  - This natively supports blocks starting on top of sockets, box-typed sockets, and arbitrary future block/tile types while integrating directly with the Level Editor.

### Level Editor (Separate Page)

- **Dedicated Page (`editor.html`):** Lives on its own page alongside `index.html`, sharing the exact same engine, renderer, and level schema via lightweight native ES modules (`src/`).
- **Visual Grid Editor:** Click/tap-to-paint walls, floor tiles, sockets (glyph + optional rounded/sharp corner requirement), and blocks (outer box + inner glyph), with arbitrary grid resizing.
- **Room List Management:** Create, select, reorder, duplicate, and export rooms as structured JSON/JS lists.
- **1-Click Playtest:** Toggle directly between Edit mode and live Play mode using the real game engine.
- **Solver Assist (Included in v1):** Built-in capped BFS solvability check showing whether a drafted room is solvable, its minimum move count, and a sample solution path.
- **Live Palette Switcher:** Toggle grayscale theme presets (`Paper`, `Stone`, `Stark`, `Void`) directly in the editor to evaluate contrast and background tones hands-on.

### Tech Stack

- **Frontend:** HTML5 Canvas + Vanilla JavaScript organized into small, zero-build native ES modules (`src/`) shared by `index.html`, `editor.html`, and `tests/` (`node --test`). Zero external dependencies; deploys directly to GitHub Pages.
- **Rendering:** Pure geometric vector drawing on Canvas (zero external image assets, crisp on high-DPI mobile screens) driven by centralized visual/palette tokens for easy visual iteration.
- **State & Persistence:**
  - In-memory undo stack storing full board snapshots (unlimited undo; no-op swipes do not push duplicates).
  - `localStorage` for tracking current room, cleared rooms, discovered secret warps, and local editor drafts.
- **Animation:** Lightweight custom tween loop (~120–150ms ease-out slide) with input buffering so fast swipes feel snappy.

---

## 6. Development Roadmap

| Phase | Scope | Goal |
|---|---|---|
| **v1: Playable Core & Editor** | Floors, Walls, Open & Box-Typed Sockets, Rounded Sliders, Sharp 1-Steppers, configurable specificity-based recipes, Unlimited Undo, Linear Rooms, **Separate `editor.html` (paint, resize, room list, JSON import/export, 1-click playtest, BFS solvability checker, live palette switcher)** | Prove that mixed-speed movement + box inheritance + directional/sensitive merging feels great on mobile and desktop, tune the visuals hands-on, and make building rooms effortless. |
| **v2: Cryptic Depth** | Special-behavior glyphs, Over-Socket warps, Holes/Voids, Cracked Walls, Hidden Map Layer, Editor support for v2 tiles | Introduce the *Void Stranger*-style retroactive discovery and secret progression. |
| **v3: Polish & Juice** | Procedural Web Audio SFX, subtle room-transition animations, deadlock feedback, `localStorage` save | Elevate the minimalist black-and-white aesthetic into a cohesive, atmospheric finished piece. |

---

## 7. Decision Tracker & Open Questions

| Topic | Status | Current Direction / Notes |
|---|---|---|
| **Level Editor & Code Structure** | Resolved | Separate `editor.html` page + zero-build native ES modules (`src/`) shared across game, editor, and `node --test`. |
| **Level Data Format** | Resolved | Structured arrays per room (`tiles` grid + `sockets` array + `blocks` array) stored in a room list. |
| **Multi-Pair / 1-Stepper Physics** | Resolved | Front-to-back resolution: `[Dot][Dot][Dot][Dot][#]` yields 2 pairs for Sliders and 1 merge for 1-Steppers. |
| **Box-Required Sockets** | Resolved | Sockets default to open (`box: "any"`, dotted glyph only) and can optionally require `"rounded"` or `"sharp"` via subtle corner outlines. |
| **Leftover Blocks on Win** | Resolved | Allowed — extra unused blocks may remain on the board when all sockets are satisfied. |
| **Recipe Rule Sensitivity** | Resolved (Schema) | Recipes support `movingGlyph`, `targetGlyph`, `axis`, `direction`, `movingBox`, `targetBox`, and order sensitivity (`symmetric`), resolving most-specific first; v1 ships editable placeholder Dot/Line/Cross rules. |
| **Editor BFS Solver Timing** | Resolved | Included in v1 `editor.html` (`Check Solvable` with min-move path). |
| **v1 Placeholder Recipes & Rooms** | Resolved | Editable starter Dot/Line/Cross recipes + 6 curated sandbox rooms + live grayscale theme switcher in `editor.html`. |
| **Color Polarity & Visuals** | Tentative / Preview Ready | Starting light-mode default (`Paper` / `Stone` / `Stark` presets + `Void` comparison) to tune hands-on. |
| **Over-Socket Telegraphing & Rules** | Deferred to v2 | Decide qualifying secret glyphs, visual/audio clear cue, and hidden-map routing in v2. |
| **Deadlock Feedback** | Deferred to v3 | Silent in v1 (`isDeadlocked()` hook ready in engine); revisit visual/Reset feedback later. |
| **Future Box Types** | `[?]` Open (v2+) | Potential immovable/rooted box silhouettes (e.g., double-bordered or hatched). |
