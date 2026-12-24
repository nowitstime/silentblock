import { BOXES, GLYPHS, SOCKET_BOXES, TILES } from "./constants.js";

/**
 * The book of moves: a glossary of what levels can ask of a player, for the designer.
 * The ids match what `moves.js` detects.
 *
 * - what: what happens; ask: the same as an instruction, used in level descriptions
 * - idea: a way to build a level around it
 * - needed: share (%) of generated Pairs levels that can't be solved without it
 * - demo: a tiny board and the swipes that show the move (see `demoRoom`)
 */
export const BOOK_SAMPLE = 8213;

export const BOOK_GROUPS = Object.freeze([
  { id: "position", label: "Getting blocks into position" },
  { id: "merge", label: "Merging" },
  { id: "goal", label: "Goals and planning" },
]);

export const BOOK = Object.freeze([
  {
    id: "line-up", group: "position", name: "Line up", needed: 79,
    what: "Two blocks that could merge start on different rows or columns. One swipe stops them side by side, so the next swipe across can merge them.",
    ask: "get two blocks level with each other so they can merge",
    idea: "The basic question behind nearly every level. Make it interesting by taking away the easy floor to line up on.",
    demo: { rows: ["o..", "..o", "..."], swipes: ["down"] },
  },
  {
    id: "pin", group: "position", name: "Pin", needed: 53,
    what: "One block is held still by a wall while its partner moves. It is the way to move just one of the two.",
    ask: "hold one block against a wall while its partner moves",
    idea: "Put one short wall under a block and let the player find out that it stays when everything else falls.",
    demo: { rows: ["..o", "o..", "#.."], swipes: ["down"] },
  },
  {
    id: "out-of-step", group: "position", name: "Out of step", needed: 43,
    what: "A sharp block takes its one step while a rounded block slides all the way. Every swipe changes the gap between them.",
    ask: "use a sharp block's single steps against a rounded block's long slides",
    idea: "Set the goal so the sharp block needs an exact number of steps. The player has to count.",
    demo: { rows: ["s....", "o...."], swipes: ["right"] },
  },
  {
    id: "split", group: "position", name: "Wall split", needed: 34,
    what: "Two blocks travel side by side until something catches one of them. The other carries on, and they are no longer level.",
    ask: "let a wall catch one block of a level pair so the other goes further",
    idea: "Start two blocks level, where merging straight away gives the wrong pair. The split is the way out.",
    demo: { rows: ["o.o", "...", "..#"], swipes: ["down"] },
  },
  {
    id: "double-stop", group: "position", name: "Double stop", needed: 31,
    what: "One wall stops two blocks at once. The first hits the wall and the second stops against the first, one tile short.",
    ask: "stop two blocks with one wall, the second resting against the first",
    idea: "Put the goal one tile away from a wall. Only the second block in the queue can stop there.",
    demo: { rows: ["o.h.#."], swipes: ["right"] },
  },
  {
    id: "backstop", group: "position", name: "Backstop", needed: 18,
    what: "A block that is already parked stops another block that would have slid past.",
    ask: "park one block first so another can stop against it",
    idea: "Leave the goal in open floor with no wall behind it. The player has to bring their own wall.",
    demo: { rows: ["o....h"], swipes: ["right"] },
  },
  {
    id: "there-and-back", group: "position", name: "There and back", needed: 14,
    what: "Swipe one way, then straight back. The board does not return to how it was, because the blocks moved different distances.",
    ask: "swipe one way and straight back to shift blocks against each other",
    idea: "It looks like undoing a move, so players skip it. Good for a level that seems stuck.",
    demo: { rows: [".s..", "...o"], swipes: ["right", "left"] },
  },
  {
    id: "helper", group: "position", name: "Helper block", needed: 9,
    what: "A block that never merges and never ends on a goal, but the level can't be solved without it. It is only there to get in the way usefully.",
    ask: "use a spare block as a tool, since it never merges or lands on a goal",
    idea: "Players expect every block to be used up. One left over makes them ask what it is for.",
    demo: { rows: ["o...x"], swipes: ["right"], goals: [[3, 0, GLYPHS.DOT]] },
  },
  {
    id: "shield", group: "position", name: "Wall shield", needed: 7,
    what: "Two blocks that would merge are in the same lane with a wall between them, so a swipe along that lane is safe.",
    ask: "swipe while a wall keeps two blocks from merging",
    idea: "Make the obvious merge give the wrong pair, and hide one safe spot behind a wall.",
    demo: { rows: ["o.#o."], swipes: ["right"] },
  },
  {
    id: "carry", group: "merge", name: "Carry", needed: 90,
    what: "Merge first, then move the merged block to its goal. From here on there is one block fewer to stop against.",
    ask: "merge first and then bring the merged block to its goal",
    idea: "Make the last stretch need a stopper that was used up in the merge.",
    demo: { rows: ["h...."], swipes: ["right"], goals: [[4, 0, GLYPHS.DOT2H]] },
  },
  {
    id: "shape-pick", group: "merge", name: "Mixed merge", needed: 57,
    what: "A rounded block and a sharp block merge. Only one of the two shapes survives (normally the block that moved in), and that decides how the pair moves afterwards.",
    ask: "merge a rounded block with a sharp one and mind which shape survives",
    idea: "Build a last stretch that only a sharp pair, or only a rounded pair, can finish.",
    demo: { rows: ["o..s"], swipes: ["right"] },
  },
  {
    id: "merge-stop", group: "merge", name: "Merge brake", needed: 1,
    what: "A block that would have slid on stops in open floor because it merges there.",
    ask: "stop a slide in open floor by merging",
    idea: "Rare in generated levels, so it may be worth building by hand: a goal in open floor with no wall near it.",
    demo: { rows: ["o..s..."], swipes: ["right"] },
  },
  {
    id: "merge-home", group: "merge", name: "Merge on the goal", needed: 1,
    what: "The merge itself happens on the goal, so the pair never has to travel.",
    ask: "make the merge happen right on the goal",
    idea: "A good surprise after a run of Carry levels: this pair can't be moved, so it has to be made in place.",
    demo: { rows: ["o...o"], swipes: ["right"], goals: [[4, 0, GLYPHS.DOT2H]] },
  },
  {
    id: "double-merge", group: "merge", name: "Double merge", needed: 0,
    what: "One swipe makes two merges at the same time.",
    ask: "make two merges in one swipe",
    idea: "Four blocks and two goals, where merging one couple too early spoils the other.",
    demo: { rows: ["o..o", "o..o"], swipes: ["right"] },
  },
  {
    id: "build-up", group: "merge", name: "Build up", needed: 0,
    what: "A block that is already merged merges again into something bigger.",
    ask: "merge an already merged block again",
    idea: "The order matters. Let the player make the right parts in the wrong places first.",
    demo: { rows: ["h", ".", "h"], swipes: ["down"], preset: "squares" },
  },
  {
    id: "give-up", group: "goal", name: "Leave the goal", needed: 19,
    what: "A block is already on its goal and has to move off again to finish the level.",
    ask: "move a block off a goal it already fills",
    idea: "Let the first swipes fill a goal by themselves. The player will want to protect it and has to let go.",
    demo: { rows: ["o..."], swipes: ["right"], goals: [[0, 0, GLYPHS.DOT]] },
  },
  {
    id: "hold", group: "goal", name: "Hold the goal", needed: 12,
    what: "A block on its goal stays put while the rest of the board moves.",
    ask: "keep a block on its goal while the others move",
    idea: "Two goals, where only one of them has a wall to hold a block. That one has to be filled first.",
    demo: { rows: ["...o", "o..."], swipes: ["right"], goals: [[3, 0, GLYPHS.DOT]] },
  },
]);

export const bookEntry = (id) => BOOK.find((m) => m.id === id);

const DEMO_BLOCKS = {
  o: [BOXES.ROUNDED, GLYPHS.DOT],
  s: [BOXES.SHARP, GLYPHS.DOT],
  h: [BOXES.ROUNDED, GLYPHS.DOT2H],
  x: [BOXES.ROUNDED, GLYPHS.CROSS],
};

/** The level for a move's demo: "#" wall, "o" rounded dot, "s" sharp dot, "h" pair, "x" cross. */
export function demoRoom({ rows, goals = [] }) {
  const blocks = [];
  const tiles = rows.map((row, y) =>
    [...row].map((c, x) => {
      if (DEMO_BLOCKS[c]) blocks.push({ x, y, box: DEMO_BLOCKS[c][0], glyph: DEMO_BLOCKS[c][1] });
      return c === "#" ? TILES.WALL : TILES.FLOOR;
    }),
  );
  const sockets = goals.map(([x, y, glyph]) => ({ x, y, glyph, box: SOCKET_BOXES.ANY }));
  return { id: "demo", name: "", width: rows[0].length, height: rows.length, tiles, blocks, sockets };
}

const listWords = (words) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/**
 * Turn a solver result with a `study` (see `analyzeAndStudy`) into the designer's notes on a level.
 * Returns `{ text, main, needed, optional }`: a few sentences, the ids of the moves at the heart of
 * the level (the rarest needed ones), the other needed ids, and ids the shortest solution makes
 * without having to. Returns null when there is no study.
 */
export function describeLevel(result) {
  const study = result?.study;
  if (!study) return null;
  const byRarity = (a, b) => bookEntry(a).needed - bookEntry(b).needed;
  const needed = [...(study.needed ?? [])].sort(byRarity);
  const optional = study.used.filter((id) => !needed.includes(id)).sort(byRarity);
  const main = needed.slice(0, needed.length > 3 ? 2 : 1);
  const rest = needed.slice(main.length);
  const lines = [];
  if (main.length) {
    lines.push(`The main idea: ${bookEntry(main[0]).ask}.`);
    if (main[1]) lines.push(`The second idea: ${bookEntry(main[1]).ask}.`);
    if (rest.length) lines.push(`It also needs ${listWords(rest.map((id) => bookEntry(id).name))}.`);
  } else if (study.needed) {
    lines.push("No single move is forced here: there is a way around each one.");
  } else {
    lines.push("This level is too big to check which moves it can't do without, so these are the ones its solution makes.");
  }
  if (study.wrongMerges === true) lines.push("Merging at the wrong time or place can lose the level.");
  if (study.wrongMerges === false) lines.push("No merge can lose the level, so it is safe to experiment.");
  if (result.stats?.fanOut === 1) lines.push("Only one of the first swipes can still win.");
  return { text: lines.join(" "), main, needed: rest, optional };
}
