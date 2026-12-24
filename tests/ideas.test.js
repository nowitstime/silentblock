import assert from "node:assert/strict";
import test from "node:test";
import { HARD_ROOMS, IDEA_ROOMS } from "../src/book-levels.js";
import { IDEA_BOOK, demoRoom, describeLevel } from "../src/book.js";
import { challengeLabel } from "../src/challenge.js";
import { IDEAS, findIdeas, floorAreas } from "../src/ideas.js";
import { analyzeAndStudy } from "../src/moves.js";
import { RULE_PRESETS, toStepOptions } from "../src/rules.js";
import { STARTER_PACKS } from "../src/starter-packs.js";

const options = toStepOptions(RULE_PRESETS.pairs.rules);
const { rooms, chapters } = STARTER_PACKS.find((p) => p.id === "book").pack;

test("every idea in the book can be detected and has three rooms in its own chapter", () => {
  assert.deepEqual(IDEA_BOOK.map((i) => i.id).sort(), [...IDEAS].sort());
  IDEA_BOOK.forEach((idea, i) => {
    assert.equal(IDEA_ROOMS[idea.id].length, 3, idea.id);
    assert.deepEqual(chapters[i], { name: idea.name, start: i * 3 });
  });
});

IDEA_BOOK.forEach((idea, i) => {
  test(`the three rooms for "${idea.name}" really use it and get harder to see`, () => {
    const results = rooms.slice(i * 3, i * 3 + 3).map((room) => analyzeAndStudy(room, options));
    for (const r of results) {
      assert.ok(r.ideas[idea.id], idea.id);
      assert.ok(describeLevel(r).ideas.some((d) => d.id === idea.id && d.text.length > 10));
    }
    const moves = results.map((r) => r.minMoves);
    assert.deepEqual(moves, IDEA_ROOMS[idea.id].map((room) => room.moves));
    const scores = results.map((r) => Math.round(r.challenge.score * 10) / 10);
    assert.deepEqual(scores, IDEA_ROOMS[idea.id].map((room) => room.challenge));
    assert.deepEqual(scores, [...scores].sort((a, b) => a - b));
  });
});

test("the short but hard rooms are short and score very hard", () => {
  HARD_ROOMS.forEach((hard, i) => {
    const r = analyzeAndStudy(rooms[rooms.length - HARD_ROOMS.length + i], options);
    assert.equal(r.minMoves, hard.moves);
    assert.ok(r.minMoves <= 8);
    assert.equal(challengeLabel(r.challenge.score), "very hard");
  });
});

test("ideas are not claimed where they don't hold", () => {
  const plain = demoRoom({ rows: ["o..o", "...."], goals: [[3, 1, "dot2h"]] });
  const r = analyzeAndStudy(plain, options);
  assert.equal(r.minMoves, 2);
  assert.deepEqual(Object.keys(r.ideas), []);
  assert.equal(floorAreas(plain).count, 1);
  assert.equal(findIdeas(plain, r.moves, r.study, { ...options, maxIdeaStates: 2 }), null);
});

test("dots are not counted under rules that use them up", () => {
  const burst = STARTER_PACKS.find((p) => p.id === "burst").pack;
  const rules = toStepOptions(burst.rules);
  for (const room of burst.rooms) assert.ok(!analyzeAndStudy(room, rules).ideas?.spare);
});
