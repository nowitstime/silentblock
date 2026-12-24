import assert from "node:assert/strict";
import test from "node:test";
import { BOOK, BOOK_GROUPS, bookEntry, demoRoom, describeLevel } from "../src/book.js";
import { createInitialState, step } from "../src/engine.js";
import { PATH_MOVES, SWIPE_MOVES, analyzeAndStudy, detectMoves, studyLevel } from "../src/moves.js";
import { RULE_PRESETS, normalizeRules, toStepOptions } from "../src/rules.js";
import { STARTER_PACKS } from "../src/starter-packs.js";

const START_GLYPHS = new Set(["dot", "cross"]);

test("the book has one entry for every move that can be detected", () => {
  assert.deepEqual(BOOK.map((m) => m.id).sort(), [...SWIPE_MOVES, ...PATH_MOVES].sort());
  for (const m of BOOK) assert.ok(BOOK_GROUPS.some((g) => g.id === m.group), m.id);
});

for (const move of BOOK) {
  test(`the picture for "${move.name}" shows that move`, () => {
    const options = toStepOptions(RULE_PRESETS[move.demo.preset ?? "pairs"].rules);
    const room = demoRoom(move.demo);
    if (PATH_MOVES.includes(move.id)) {
      const study = studyLevel(room, move.demo.swipes, options);
      if (move.id === "there-and-back") {
        assert.ok(study.used.includes(move.id));
        const direct = step(createInitialState(room), "left", options).state;
        const [a, b] = move.demo.swipes.reduce((s, d) => step(s, d, options).state, createInitialState(room)).blocks;
        assert.notDeepEqual([a.x, b.x], direct.blocks.map((o) => o.x));
      } else {
        assert.ok(study.needed.includes(move.id));
      }
      return;
    }
    const before = createInitialState(room);
    const [swipe] = move.demo.swipes;
    const found = detectMoves(before, swipe, step(before, swipe, options), options, START_GLYPHS);
    assert.ok(found.has(move.id), [...found].join(", "));
  });
}

test("a needed move is really needed, and a way around makes it optional", () => {
  const options = toStepOptions(RULE_PRESETS.pairs.rules);
  const backstop = demoRoom({ rows: ["o....h"], goals: [[4, 0, "dot"]] });
  assert.ok(studyLevel(backstop, ["right"], options).needed.includes("backstop"));
  const open = demoRoom({ rows: ["o....h", ".....#"], goals: [[4, 0, "dot"]] });
  const study = studyLevel(open, ["right"], options);
  assert.ok(study.used.includes("backstop"));
  assert.ok(!study.needed.includes("backstop"));
});

test("a level too big to search claims nothing as needed", () => {
  const { rooms, rules } = STARTER_PACKS[0].pack;
  const options = toStepOptions(normalizeRules(rules));
  const { moves } = analyzeAndStudy(rooms[5], options);
  const study = studyLevel(rooms[5], moves, { ...options, maxStates: 5 });
  assert.equal(study.needed, null);
  assert.equal(study.wrongMerges, null);
});

test("every starter level gets a description with at least one needed move", () => {
  for (const { id, pack } of STARTER_PACKS) {
    const options = toStepOptions(normalizeRules(pack.rules));
    pack.rooms.forEach((room, i) => {
      const notes = describeLevel(analyzeAndStudy(room, options));
      assert.ok(notes?.text, `${id} ${i + 1}`);
      assert.ok(notes.main.length > 0, `${id} ${i + 1}`);
      for (const move of [...notes.main, ...notes.needed, ...notes.optional]) assert.ok(bookEntry(move));
    });
  }
});

test("an unsolvable level has no description", () => {
  const room = demoRoom({ rows: ["o.."], goals: [[1, 0, "dot"]] });
  assert.equal(describeLevel(analyzeAndStudy(room, toStepOptions(RULE_PRESETS.pairs.rules))), null);
});
