import { challengeLabel } from "./challenge.js";
import { BOXES, GLYPHS, SOCKET_BOXES, TILES } from "./constants.js";

/**
 * Ideas: what follows once the basic moves are combined. The ids match what `ideas.js` detects,
 * and `IDEA_ROOMS` in book-levels.js has rooms for each.
 *
 * - claim: the idea in one line; why: the reasoning; checked: what was verified by computer
 * - make: how to build a level from it
 * - note(details): the same idea said about one level, used in level descriptions
 * - effort: how many times more swipes simulated players need than on other levels of the same
 *   length (see challenge.js). The book is in this order, hardest to see first.
 */
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ARROWS = { up: "↑", right: "→", down: "↓", left: "←" };

export const IDEA_BOOK = Object.freeze([
  {
    id: "two-rooms", name: "Two rooms, one hand",
    claim: "Wall off a room into two halves. Each half can be trivial and the whole can still be very hard.",
    why: "One swipe moves both halves. A swipe that helps one side disturbs the other, so the player needs a single run of swipes that solves both and leaves both solved at the same moment.",
    checked: "Longest found in a search: halves that take 3 and 4 swipes alone need 27 together.",
    make: "Take two easy levels of the same width, stack them with a wall between, and solve again. Look for pairs where the total jumps.",
    effort: 1.9,
    note: (d) => `the board is two separate rooms. Alone they take ${d.alone.join(" and ")} swipes, together ${d.together}`,
  },
  {
    id: "three-in-lane", name: "Rounded blocks forget",
    claim: "With only rounded blocks, swiping left and then right gives the same board as just swiping right.",
    why: "Rounded blocks always slide until stopped, so the second swipe wipes out the first. The player really has two choices each time, not four, and swipes alternate between across and up-down. Two things break this: a sharp block, or three dots in one lane, where the first swipe decides which two merge.",
    checked: "566,680 random boards without three dots in a lane: no exceptions. With three in a lane, 24% came out different.",
    make: "Use only rounded blocks, so players learn that going back is pointless. Then put three dots in one lane and make going back the answer.",
    effort: 1.6,
    note: () => "all blocks are rounded, where swiping back is normally pointless, but here it is needed because three dots share a lane",
  },
  {
    id: "first-swipe", name: "The start is used once",
    claim: "Most starting boards can never be reached again.",
    why: "Rounded blocks in open floor only sit there because you put them there. After one swipe that spot is lost. If the start holds something useful, the first swipe has to use it.",
    checked: "In 74% of generated Pairs levels, no series of swipes brings the start back.",
    make: "Start a block somewhere it could never stop by itself, and make that spot matter. Three first swipes then lose, and only one works.",
    effort: 1.2,
    note: (d) => `only one first swipe works, the other ${d.lost} lose, and the start can't be reached again`,
  },
  {
    id: "open-goal", name: "Goal in the open",
    claim: "Nothing stops on a goal with no wall beside it, except in three ways.",
    why: "A slide goes straight over it. What can stop there is a sharp block after its one step, a rounded block resting against another block, or a merge happening on that spot. So the goal tells the player what kind of finish to look for.",
    checked: "24% of generated levels have a goal like this.",
    make: "Pick one of the three ways and take away the other two. With no sharp blocks and one goal, the finish has to be a block or a merge.",
    effort: 1.2,
    note: (d) => `${d.goals === 1 ? "a goal has" : `${d.goals} goals have`} no wall beside ${d.goals === 1 ? "it" : "them"}, so only a block, a merge or a sharp step can stop there`,
  },
  {
    id: "no-overtaking", name: "No overtaking",
    claim: "Two blocks in the same lane can never pass each other.",
    why: "A swipe pushes everything in a lane the same way, so the order stays. To swap two blocks, one has to leave the lane, let the other by, and come back in on the other side.",
    checked: "Longest found in a search: 32 swipes to swap two blocks in a small room with 4 walls.",
    make: "Put two different blocks in one row and their goals in the same row the other way round. Then place walls so there is only one side pocket.",
    effort: 1.1,
    note: () => "two blocks have to swap order in their own lane, so one must step out of it",
  },
  {
    id: "wrong-partner", name: "Wrong partner",
    claim: "Dots look the same, but only one choice of partners wins.",
    why: "Three dots can couple in 3 ways, and four dots can make two couples in 3 ways. The rules treat the dots alike, but their places don't. Players take the nearest partner first.",
    checked: "In 40% of generated levels only one choice of partners can win.",
    make: "Put two dots next to each other that must not merge. Give each a partner further away.",
    effort: 1.1,
    note: (d) => `the dots can pair up in ${d.possible} ways and only one of them wins`,
  },
  {
    id: "key-board", name: "Key position",
    claim: "Some levels have one board that every solution must pass through.",
    why: "Remove that board from the map of all positions and no way to win is left. It cuts the level in two: first find a way to the position, then find the way out of it. This is often where a level clicks.",
    checked: "20% of generated levels have a key position with several ways into it.",
    make: "Start from the key position and solve onwards from there. Then run it backwards to find a start from which it isn't obvious.",
    effort: 1,
    note: (d) => `every solution passes through the board you get after swipe ${d.after}, and there are ${d.entries} ways into it`,
  },
  {
    id: "net-move", name: "Loop that moves one",
    claim: "A loop of swipes can put everything back where it was, except one block.",
    why: "Every swipe moves everything, so moving a single block takes a trick. In a loop, the other blocks go around and come home while one gets caught along the way. It is the same idea as the move sequences used on a Rubik's cube.",
    checked: "44% of shortest solutions to generated levels contain one.",
    make: "Find a loop that shifts one block by one tile. Then set the goal so the player needs it once, and later twice.",
    effort: 1,
    note: (d) => `swipes ${d.from} to ${d.to} bring everything back except one block`,
  },
  {
    id: "borrowed-wall", name: "Borrowed wall",
    claim: "Every merge costs you a block to stop against.",
    why: "A block that waits to be merged is also a wall you can move. Once it merges, that wall is gone. So stops that need it have to come first, and that puts the merges in a fixed order.",
    checked: "In 5% of generated levels a block has to stop another one before it is merged itself.",
    make: "Put an easy merge in plain sight. Make a later stop depend on one of its two blocks.",
    effort: 0.7,
    note: (d) => `one block has to stop another (swipe ${d.stop}) before it is used up in a merge (swipe ${d.merge})`,
  },
  {
    id: "spare", name: "Count the dots",
    claim: "Dots minus what the goals need is what will be left over, and nothing can change it.",
    why: "Each merge turns two dots into one pair and nothing splits a pair. With an odd number of dots, one always stays single. So you can tell before the first swipe whether a block is spare.",
    checked: "150,000 random games: the number of single dots never changed from odd to even or back.",
    make: "Add exactly one spare dot. It can be a tool (a wall you can move) or a trap (the wrong partner), and the player has to find out which.",
    effort: 0.7,
    note: (d) => `the goals leave ${plural(d.spare, "dot")} over, so something here is a tool or a trap`,
  },
  {
    id: "wrong-way", name: "Right pair, wrong way",
    claim: "The same two dots make a different pair depending on which way they meet, and it can't be undone.",
    why: "Across gives a side-by-side pair and up-down gives a stacked one. Swiping right then down is not the same as down then right, because the first one that merges settles it.",
    checked: "In 43% of generated levels a losing merge is there on the very first swipe.",
    make: "Line two dots up so they are ready to merge, then ask for the other pair. The level becomes about turning them without touching.",
    effort: 0.65,
    note: (d) => `a merge is waiting on the first swipe (${d.directions.map((x) => ARROWS[x]).join(" or ")}), but it makes the wrong pair`,
  },
  {
    id: "launch-spot", name: "Launch spot",
    claim: "After the last merge, one block is alone. Where it was made decides whether it can still get home.",
    why: "A lone rounded block has very few places it can stop, so most spots lead nowhere. Working backwards from the goal gives the short list of spots that do. The real question is where to merge, not how.",
    checked: "In 1% of generated levels the pair can be made in three or more places, only one works, and the trip home still takes 3 swipes or more.",
    make: "Place the goal, then walk backwards from it to find the one cell a pair can start from. Let the easy merges happen everywhere else.",
    effort: 0.5,
    note: (d) => `the pair can be made in ${d.places} places, but only column ${d.x + 1}, row ${d.y + 1} leads to the goal`,
  },
  {
    id: "gap", name: "The gap is a debt",
    claim: "Two sharp blocks N tiles apart need a wall to hold one of them at least N times before they merge.",
    why: "Count the tiles between them across plus up-down. A swipe that moves both leaves that number alone. It only changes when one is held, and then by exactly 1. So the number of holds is N, or N plus an even number.",
    checked: "4,000 random two-sharp boards played until they merged: never fewer than N holds, and never off by an odd number.",
    make: "The gap sets the length, not the difficulty: holding a block again and again is long but easy to see. Keep the gap small and combine it with a tempting wrong merge.",
    effort: 0.5,
    note: (d) => `the two sharp blocks start ${d.distance} tiles apart, so a wall has to hold one of them at least ${d.distance} times`,
  },
]);

/**
 * What makes a level hard to see, from simulated players (challenge.js) on generated Pairs levels.
 * Each row gives the typical number of swipes they use, for levels with little and with a lot of it.
 */
export const HARDNESS_SAMPLE = 8205;
export const HARDNESS = Object.freeze({
  adds: [
    { name: "Tempting mistakes", low: ["none", 17], high: ["4", 94], text: "A swipe that loses, but looks at least as good as the right one. Make the wrong merge the obvious one." },
    { name: "Losing without noticing", low: ["never", 13], high: ["half the boards", 65], text: "Boards that can't be won any more but still look fine. The player keeps trying in a dead level. Boards that are clearly lost add nothing." },
    { name: "Real choices", low: ["2 to 3", 13], high: ["7", 41], text: "Swipes in the solution where another swipe is a serious option. A forced swipe is free." },
    { name: "Sharp blocks", low: ["none of 3", 22], high: ["all 3", 67], text: "They stop in the open, so there are more places to go and fewer that are obviously wrong." },
    { name: "Two goals", low: ["one", 15.5], high: ["two", 31], text: "With the same four blocks. What helps one goal disturbs the other." },
  ],
  doesNot: [
    { name: "More walls", low: ["none", 28], high: ["5", 20], text: "Walls take choices away. The solution gets longer, but it is easier to find." },
    { name: "Going back and forth", text: "Long stretches of the same thing add swipes and no thinking. Almost half of all solution swipes are ones the player would make anyway." },
  ],
  tries: [
    "Take an easy level and find the swipe where the player can't go wrong. Move one block so that a second swipe looks better there, and loses.",
    "When a wrong merge loses, leave enough blocks on the board that it still looks winnable.",
    "Take walls out until the level breaks, then put back only the last one.",
    "Make the right swipe look like a step back: away from the goal, or pulling apart two blocks that nearly touch.",
    "Turn one rounded block sharp and solve it again. Same room, more places to stop.",
    "Aim for 5 to 8 swipes with one swipe nobody expects. More than half of the surprise sits in a fifth of the swipes.",
  ],
});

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

/** How hard a level is to see and where players go wrong, in words; "" without a rating. */
function describeChallenge({ challenge: c, moves }) {
  if (!c) return "";
  const effort = c.gaveUp ? "mostly gave up" : `needed about ${Math.round(c.tries)} swipes for a solution of ${moves.length}`;
  const lines = [`Challenge ${c.score.toFixed(1)} of 10, ${challengeLabel(c.score)}: simulated players ${effort}.`];
  if (c.missed) lines.push(`They miss swipe ${c.missed} most.`);
  if (c.temptations) {
    lines.push(`${c.temptations === 1 ? "Once" : `${c.temptations} times`} along the way, a losing swipe looks just as good.`);
  }
  if (c.silent >= 0.2) lines.push(`${Math.round(c.silent * 100)}% of the boards are lost without looking lost.`);
  return lines.join(" ");
}

/**
 * Turn a solver result with a `study` (see `analyzeAndStudy`) into the designer's notes on a level.
 * Returns `{ ideas, challenge, text, main, needed, optional }`: the deeper ideas in it, how hard it
 * is to see, a few sentences, the ids of the moves at the heart of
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
  const ideas = IDEA_BOOK.filter((idea) => result.ideas?.[idea.id]).map((idea) => ({
    id: idea.id,
    name: idea.name,
    text: idea.note(result.ideas[idea.id]),
  }));
  if (main.length) {
    lines.push(`The main move: ${bookEntry(main[0]).ask}.`);
    if (main[1]) lines.push(`The second move: ${bookEntry(main[1]).ask}.`);
    if (rest.length) lines.push(`It also needs ${listWords(rest.map((id) => bookEntry(id).name))}.`);
  } else if (study.needed) {
    lines.push("No single move is forced here: there is a way around each one.");
  } else {
    lines.push("This level is too big to check which moves it can't do without, so these are the ones its solution makes.");
  }
  if (study.wrongMerges === true) lines.push("Merging at the wrong time or place can lose the level.");
  if (study.wrongMerges === false) lines.push("No merge can lose the level, so it is safe to experiment.");
  if (result.stats?.fanOut === 1) lines.push("Only one of the first swipes can still win.");
  return { ideas, challenge: describeChallenge(result), text: lines.join(" "), main, needed: rest, optional };
}
