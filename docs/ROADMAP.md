# Silentblock Roadmap

> Living document. Last updated 2026-12-13.
> The *what* of the game lives in [`GDD.md`](GDD.md). This file is the *order of work* and *how we know each step is done*.

## How to use this roadmap

- Work goes in **phases**. Each phase has a goal, a list of work items, and **exit criteria**.
- A phase is done when its exit criteria are met, **not** when its feature list is finished. If the exit criteria fail, we loop inside the phase (change rules, rework rooms) before moving on.
- **Phase 2 is the go/no-go gate.** Everything after it assumes the game is fun to a real player. If it isn't, we go back to Phase 1, not forward.
- Visual changes are always shown as screenshots or mockup boards first, including when we're choosing between ideas.
- Check items off as they merge. Add new ideas to the [Parking lot](#parking-lot) instead of into a phase, unless they're needed to meet that phase's exit criteria.

---

## Guiding principles

These come from the puzzle-design research (see [References](#references)) and should decide close calls.

1. **One idea per room, with the smallest setup that shows it.** Every room introduces or reinforces exactly one concept. Remove any tile, block or socket that doesn't serve that idea. *(Patrick's Parabox, Baba Is You, Hermans)*
2. **Difficulty comes from interactions, not size.** Most rooms stay between 4×4 and 6×6. Big boards invite brute force and "the sigh." *(Electron Dance on Stephen's Sausage Roll)*
3. **Cut before you add.** A new block type, tile or rule has to earn its place. Threes only worked once walls, arrows, a monster and power-ups were removed. *(Threes)*
4. **Rules should follow from how the world works.** A player should be able to guess *why* a merge happened. Dot shapes pass this test: the dots line up the way they collided. *(Blow, Traynor)*
5. **Teach in pairs.** The first room can be solved by luck. The follow-up room can't, so it forces real understanding. *(Traynor)*
6. **The intended idea should be the only way through.** Unintended shortcuts become either fixes or "variant" rooms. *(Hempuli)*
7. **Feel is rhythm, and restraint.** Quick slide, then a distinct merge beat. The more frequent an action, the quieter its feedback. *(2048, juice guides)*
8. **Design secrets early, build them later.** Room 01 should be designed knowing what its secret is. *(Void Stranger)*

---

## Where we are (2026-12-13)

**Shipped on `main`:** v1 playable core (rounded sliders, sharp 1-steppers, open and box-typed sockets, configurable recipes in code, unlimited undo), six placeholder rooms, `editor.html` with painting, room list, JSON import/export, playtest, BFS solver, theme presets (Paper / Stone / Stark / Void), and `node --test` suite.

**Open pull requests:**

| PR | What | Merge order |
|---|---|---|
| #2 | Bug fixes: input buffering, merge animation jump, editor undo/redo, confirms, safer loading, resize, hidden buttons | 1st |
| #1 | Editor rules lab: recipe and physics editing, rules saved with the pack, Check All Rooms, counting and dot-shape glyph presets, thin outer walls, phone editor | 2nd |
| #3 | Faster solver plus background worker (editor not wired up yet) | 3rd |
| #4 | Game feel: earlier swipe, bump on no-op, rounded vs sharp landings, animated undo, merge and socket feedback | After #2, once Jack has tried it |

**Known facts from the design review:**
- The current six rooms are placeholders. Random swiping solves room 01 83% of the time, and rooms 02 and 04 about 45%.
- Jack prefers the Void (dark) style but wants light and dark modes to both stay available.
- Chosen glyph direction to try first: **dot shapes** (axis-aware dot counting), with lines as a separate family.

---

## Phase 0: Land the tools

**Goal:** The editor is a place where Jack can change rules and judge rooms without touching code.

**Work**
- [x] Merge #2, then #1, then #3 (rebase as needed).
- [x] Wire the background solver (#3) into the editor: Analyze Room and Check All Rooms run in a Web Worker, with a progress bar and Cancel.
- [x] Solver stats per room, shown in the room list as small badges:
  - [x] minimum moves (`mv`)
  - [x] random-swipe win rate (`rnd`)
  - [x] **number of distinct shortest solutions** (`sol`, dashed when more than 1)
  - [x] **dead-end rate** (`dead`): share of reachable states that can no longer be solved
  - [x] first-move fan-out (`open`): how many of the 4 first moves can still lead to a win
- [x] "Capture as start": **Set as Start** during playtest makes the current board the room's starting layout.
- [x] Step-through solution (**Prev / Next**) as well as auto-play (**Watch**).
- [x] Named rulesets: save, switch, rename and duplicate rulesets inside a pack, and tick "every ruleset" to run Check All Rooms once per ruleset as a comparison table.

**Exit criteria**
- Jack can create a new recipe, build a room that uses it, playtest it, and see its stats, all in the editor and in under five minutes.
- Check All Rooms on a 20-room pack finishes without freezing the page.
  *Measured 2026-12-13: 20 rooms (6 defaults + 14 generated, up to 8×8, one with 172k reachable boards) in 3.7 s on desktop, no long tasks, frames stayed at 60 fps.*

---

## Phase 1: Find the rules

**Goal:** Pick one ruleset that keeps producing room ideas.

**Work**
- [ ] Build 4–6 small test rooms in each candidate ruleset:
  - **A. Dot shapes** (axis-aware: `••` vs `:`, row / column / L of 3, 2×2 of 4) plus a separate line family. *First choice.*
  - **B. Plain counting** (1 → 2 → 3 → 4 dots, direction ignored) plus lines.
  - **C. Original** (dot + dot → line by axis, h + v → cross) as a baseline.
- [ ] For each ruleset, write down: which rooms produced an "aha," which felt arbitrary, which glyphs were never needed.
- [ ] Try the cross-family recipes worth testing early, one at a time:
  - 2×2 dots + cross → ?
  - line + line (same axis) → double line
  - recipes that only fire in one direction
- [ ] Decide how far dot shapes go. Current proposal: stop at 4 dots (5+ is hard to read on a phone).
- [ ] Decide whether rounded vs sharp needs a second visual cue (see the glyph board mockup: an inset line on sharp blocks).
- [ ] Record the chosen ruleset and its reasoning in `GDD.md` §3 and the decision tracker.

**Deferred on purpose:** 3-block rules (e.g. a dot sliding between two lines). The engine only merges pairs today. Revisit after Phase 2 if pair rules feel thin.

**Exit criteria**
- One ruleset is chosen, written into the GDD, and set as the default pack ruleset.
- Jack has at least 10 room ideas for it that aren't variations of each other.

---

## Phase 2: First ten rooms and a playtest (go/no-go gate)

**Goal:** Prove the game is fun to someone who isn't us.

**Work**
- [ ] Replace the six placeholder rooms with 10 designed rooms that follow the [room quality checklist](#room-quality-checklist).
- [ ] Teaching order (draft, adjust to the chosen ruleset):
  1. Moving at all: one slider, one socket.
  2. Merging: two dots make `••`.
  3. Axis matters: the same two dots, swiped vertically, make `:`. Socket wants `:`.
  4. Pair room: can't be solved by luck.
  5. Sharp blocks step once.
  6. Sharp + rounded timing (front-to-back resolution).
  7. Three dots: row vs L, decided by swipe order.
  8. Box-required socket.
  9. Two sockets at once.
  10. Combination room using everything so far.
- [ ] Every room passes the solver checks (random-win rate falls as rooms go on; distinct solutions are understood).
- [ ] Playtest with 1–3 people using the [playtest protocol](#playtest-protocol).
- [ ] Rework rooms based on what testers did, not what they said.

**Exit criteria (gate)**
- At least one tester has a visible "oh!" moment by room 4 without any explanation.
- No tester gets stuck for more than about 3 minutes on rooms 1–5.
- Testers want to keep going after room 10.

**If the gate fails:** go back to Phase 1 with the notes. Don't start Phase 4 or 5 work.

---

## Phase 3: Design the secret layer (on paper)

**Goal:** Know what the secrets are before polishing the rooms that hide them.

**Work**
- [ ] Choose the over-socket rules: which glyphs count as "higher tier," and whether the warp depends on the glyph, the box, or both.
- [ ] Decide **room 01's secret** and at least 3 more early-room secrets.
- [ ] Sketch the hidden map: where hidden rooms connect back to the main sequence, and whether there is a separate secret ending.
- [ ] Decide how a warp is signaled (visual and sound), using mockup boards to compare options.
- [ ] Reserve schema space: optional `warp` / `secretExit` fields on sockets, room `tags`, and a pack-level graph instead of a flat list. Add to the level validator so editor packs stay forward-compatible.
- [ ] Update `GDD.md` §4 with the decisions.

**Exit criteria**
- Every room in the Phase 2 set has a note: "has a secret (what)" or "no secret."
- The room format can express warps, even if the game doesn't act on them yet.

---

## Phase 4: Feel and sound

**Goal:** Every action feels good and the game has a personality, without getting noisy.

Some of this already exists in #4. Each item below gets a mockup or a side-by-side recording before it's merged.

**Motion**
- [ ] Two-beat merge: slide first, then pop the merged block (target about 1.15–1.2× scale over about 200 ms, as in 2048).
- [ ] Distinct landings: rounded glides with no overshoot; sharp lands with a small "thunk" (from #4).
- [ ] Socket lock-in: a tightening ring or short pulse when a socket is satisfied.
- [ ] Room clear: a short, calm transition into the next room.
- [ ] Deadlock feedback: decide between silence and a subtle Reset pulse (GDD open question).

**Sound** (procedural Web Audio, no files)
- [ ] Soft whoosh for sliders, heavier low thud for sharp steps.
- [ ] Merge chime, with pitch tied to the result (for example, more dots = higher).
- [ ] Socket lock-in tone; room-clear chord.
- [ ] Mute toggle, remembered between visits.

**Exit criteria**
- A side-by-side recording of before and after is clearly better to Jack.
- Fast play (3 queued swipes) never feels laggy.

---

## Phase 5: Build the secret layer

**Goal:** The retroactive-knowledge pillar works in the real game.

**Work**
- [ ] Engine: over-socket detection on win, returning which exit was taken.
- [ ] Game: warp to a hidden room, plus the warp signal from Phase 3.
- [ ] Hidden rooms in the pack graph, with a way back.
- [ ] Editor: set a socket's warp target; view the pack as a map; solver reports whether a secret exit is reachable.
- [ ] Save progress: cleared rooms, discovered warps (`localStorage`).
- [ ] v2 terrain from the GDD only if a designed room needs it: voids/holes, cracked walls, special-behavior glyphs.

**Exit criteria**
- A tester who finished the main rooms finds at least one secret on their own, and goes back to an early room on purpose to try something.

---

## Phase 6: Content, polish and release

**Goal:** A complete game someone can play start to finish on a phone.

**Work**
- [ ] Main sequence of rooms (target size decided after Phase 2: likely 30–60 rooms, grouped by idea).
- [ ] Light/dark toggle in the game (Void as the dark default, a light preset as the other). Respect the system setting on first visit.
- [ ] Phone polish: bigger board on small screens, safe areas, no accidental scroll or zoom.
- [ ] Installable web app (offline, home screen icon).
- [ ] Accessibility pass: contrast in both modes, keyboard play, reduced-motion setting.
- [ ] Level-select / room map for revisiting.
- [ ] Release on GitHub Pages; consider itch.io later.

**Exit criteria**
- Three new players finish the main sequence on a phone, and at least one finds a secret without hints.

---

## Room quality checklist

Use for every room before it goes into the main sequence.

- [ ] It teaches or tests **one** idea, which I can say in a sentence.
- [ ] Nothing can be removed without breaking that idea.
- [ ] The solver confirms it's solvable. Minimum moves fits its place in the sequence.
- [ ] Random-swipe win rate is low enough for its role (a teaching room can be easy; its follow-up shouldn't be).
- [ ] Distinct solutions: either one, or the alternatives also use the intended idea.
- [ ] Dead ends are fair: the player can tell something went wrong within a few moves (undo makes this cheap, but still matters).
- [ ] Reads clearly on a phone in both light and dark modes.
- [ ] Secret noted: "has a secret (what)" or "no secret."

## Playtest protocol

1. Give the phone, say nothing except "it's a puzzle game."
2. Watch, don't help. Note the time on each room, every reset, and any spoken reaction.
3. Mark moments of surprise ("oh!") and frustration (long pauses, repeated resets, random swiping).
4. Only after they stop: ask what they think the rules are. Compare with the real rules.
5. Change rooms based on what they did, not on their suggestions.

---

## Parking lot

Ideas we like but aren't scheduled. Move one into a phase only when it's needed for that phase's exit criteria.

- 3-block rules ("a dot sliding between two lines").
- User-defined glyphs drawn in the editor.
- Immovable / rooted box type (double border or hatching).
- Recipes that change a block's box type (e.g. sharp + rounded → anchored).
- Daily room or community room sharing via exported packs.
- Procedural room generation as a design aid (generate, then hand-curate).

## Open questions

| Question | Needed by |
|---|---|
| Dot shapes vs plain counting vs original lines | End of Phase 1 |
| Second visual cue for sharp blocks? | End of Phase 1 |
| Deadlock feedback: silence or Reset pulse? | Phase 4 |
| Over-socket rules and warp signal | Phase 3 |
| Main sequence length and grouping | After Phase 2 |
| Final light and dark palettes | Phase 6 |

---

## References

From the 2026-12-13 research write-up ("Puzzle research: lessons for Silentblock"):

- [Designing the puzzles in Patrick's Parabox (Game Developer)](https://www.gamedeveloper.com/design/patrick-s-parabox-)
- [How to make a good puzzle (Game Developer)](https://gamedeveloper.com/design/how-to-make-a-good-puzzle---an-explorable-explanation)
- [Designing Baba Is You's rule system (Game Developer)](https://www.gamedeveloper.com/design/designing-i-baba-is-you-i-s-delightfully-innovative-rule-writing-system)
- [Fighting the monsters: the making of Threes (PocketGamer.biz)](https://www.pocketgamer.biz/feature/58813/fighting-the-monsters-the-making-of-threes/)
- [2048 stylesheet copy, for animation timing (Hugging Face)](https://huggingface.co/spaces/yethdev/2048/blob/main/style/main.css)
- [Squeezing more juice out of your game design (GameAnalytics)](https://www.gameanalytics.com/blog/squeezing-more-juice-out-of-your-game-design)
- [Void Stranger is a triumph of modern puzzle design (Thinky Games)](https://thinkygames.com/features/void-stranger-is-abrasive-intense-and-a-triumph-of-modern-puzzle-design/)
- [Electron Dance on large puzzle levels](https://www.electrondance.com/?p=12655)
