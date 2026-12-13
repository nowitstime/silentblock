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
- **Color Polarity (Starting Default):** Light mode default — solid minimalist **black boxes** containing crisp white geometric glyphs on a **white or soft light-gray background**. Exact grayscale tones (floor vs. background vs. walls) remain open for visual tuning during prototyping.
- **Sockets:** Faint, dotted-outline glyphs etched directly into floor tiles.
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
- **Chain Merging:** Disabled for v1 (`allowChainMerge: false`). A block that merges during a swipe is flagged as `mergedThisTurn` and cannot merge a second time until the next swipe. Kept as a boolean toggle in code to test feel during prototyping.

### The Glyph & Recipe System

- **Directional Merging:** Swipe axis can determine the output glyph (e.g., two Dots merged horizontally vs. vertically produce different line orientations, or lines only combine along specific axes).
- **Wordless Discovery:** New recipes are taught by placing an unfamiliar glyph outline on a floor socket. Because the board only contains a small set of starter blocks, the player deduces the recipe by experimenting.
- **Special-Behavior Glyphs (Mid/Late Game):** Certain complex combinations don't just satisfy sockets—they alter the board or physics (e.g., immovable anchors, wall-breakers, or splitters).
- **Configurable v1 Recipes (Deferred Lock-In):** The exact starter recipe matrix (Dot/Line/Cross rules, same-orientation line collisions, and first special-behavior glyphs) is intentionally deferred and will be kept data-driven / configurable in v1 code so combinations can be tuned through playtesting.

---

## 4. Win Condition & The Secret Layer

### Standard Clear: The Socket

- A level is cleared when every floor socket on the board has a matching glyph come to rest on it at the end of a swipe. *(Sliding through a socket without stopping does not trigger a win.)*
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
- **ASCII Level Authoring:** Levels will be authored as plain text strings (e.g., `#` wall, `.` floor, `o` socket, `A`/`a` block+box variants) so puzzles can be sketched, tweaked, and playtested in seconds.
- `[?]` Exact ASCII character mapping for multi-attribute tiles (e.g., a block starting on top of a socket). See [`levels/README.md`](../levels/README.md) for drafting notes.

### Tech Stack

- **Frontend:** HTML5 Canvas + Vanilla JavaScript (single-file HTML/CSS/JS architecture for v1).
- **Rendering:** Pure geometric vector drawing on Canvas (zero external image assets, crisp on high-DPI mobile screens).
- **State & Persistence:**
  - In-memory undo stack storing full board snapshots (unlimited undo).
  - `localStorage` for tracking current room, cleared rooms, and discovered secret warps.
- **Animation:** Lightweight custom tween loop (~120–150ms ease-out slide) with input buffering so fast swipes feel snappy.

---

## 6. Development Roadmap

| Phase | Scope | Goal |
|---|---|---|
| **v1: Playable Core** | Floors, Walls, Sockets, Rounded Sliders, Sharp 1-Steppers, configurable Dot/Line/Cross merges, Unlimited Undo, Linear Rooms | Prove that mixed-speed movement + box inheritance + directional merging feels great on mobile and desktop. |
| **v2: Cryptic Depth** | Special-behavior glyphs, Over-Socket warps, Holes/Voids, Cracked Walls, Hidden Map Layer | Introduce the *Void Stranger*-style retroactive discovery and secret progression. |
| **v3: Polish & Juice** | Procedural Web Audio SFX, subtle room-transition animations, deadlock feedback, `localStorage` save | Elevate the minimalist black-and-white aesthetic into a cohesive, atmospheric finished piece. |

---

## 7. Decision Tracker & Open Questions

| Topic | Status | Current Direction / Notes |
|---|---|---|
| **Color Polarity** | Tentative Default | Light mode default: black boxes on a white or light-gray background. Exact grayscale values remain open to tuning. |
| **Glyph Recipe Tree** | Deferred (Configurable) | Keep v1 recipes data-driven/configurable in code; finalize Dot/Line/Cross rules and same-orientation line behavior through playtesting. |
| **Over-Socket Telegraphing & Rules** | Deferred to v2 | Decide qualifying secret glyphs, visual/audio clear cue, and hidden-map routing in v2. |
| **ASCII Level Spec** | `[?]` Open | Finalize character legend, including how to represent multi-attribute tiles (such as a block starting on top of a socket). |
| **Deadlock Feedback** | `[?]` Open | Pure silence on invalid swipes vs. subtle pulse on the Reset icon when no legal moves remain. |
| **Future Box Types** | `[?]` Open (v2+) | Potential immovable/rooted box silhouettes (e.g., double-bordered or hatched). |
