import assert from "node:assert/strict";
import test from "node:test";
import { HARDEST_ROOMS, IDEA_ROOMS } from "../src/book-levels.js";
import { HARDEST_TABLE, IDEA_BOOK, demoRoom, describeLevel } from "../src/book.js";
import { DIRECTION_ORDER } from "../src/constants.js";
import { createInitialState, serializeStateKey, step } from "../src/engine.js";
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
  test(`the three rooms for "${idea.name}" really use it and get harder`, () => {
    const results = rooms.slice(i * 3, i * 3 + 3).map((room) => analyzeAndStudy(room, options));
    for (const r of results) {
      assert.ok(r.ideas[idea.id], idea.id);
      assert.ok(describeLevel(r).ideas.some((d) => d.id === idea.id && d.text.length > 10));
    }
    const moves = results.map((r) => r.minMoves);
    assert.deepEqual(moves, IDEA_ROOMS[idea.id].map((room) => room.moves));
    assert.deepEqual(moves, [...moves].sort((a, b) => a - b));
  });
});

test("the hardest rooms take as long as the book says", () => {
  HARDEST_ROOMS.forEach((hard, i) => {
    const room = rooms[rooms.length - HARDEST_ROOMS.length + i];
    assert.equal(analyzeAndStudy(room, options).minMoves, hard.moves, hard.about);
  });
});

test("the 4×4 table is right for no walls and one wall (every room checked)", () => {
  const cells = Array.from({ length: 16 }, (_, c) => [c % 4, c >> 2]);
  const longest = (kinds, walls) => {
    let best = 0;
    for (const wall of walls ? [0, 1, 5] : [-1]) {
      // the other wall positions are mirror images
      const tiles = [0, 1, 2, 3].map((y) => [0, 1, 2, 3].map((x) => (y * 4 + x === wall ? "wall" : "floor")));
      const next = new Map();
      const after = (state, key) => {
        if (!next.has(key)) next.set(key, DIRECTION_ORDER.map((d) => step(state, d, options).state).map((s) => [serializeStateKey(s), s]));
        return next.get(key);
      };
      cells.forEach((a, i) =>
        cells.forEach((b, j) => {
          if (i === j || i === wall || j === wall || (kinds[0] === kinds[1] && j < i)) return;
          const start = createInitialState({
            width: 4, height: 4, tiles, sockets: [],
            blocks: [a, b].map(([x, y], k) => ({ x, y, box: kinds[k], glyph: "dot" })),
          });
          const goals = new Set();
          const seen = new Set([serializeStateKey(start)]);
          let layer = [[serializeStateKey(start), start]];
          for (let depth = 0; layer.length; depth++) {
            const coming = [];
            for (const [key, state] of layer) {
              const [only, other] = state.blocks;
              if (!other && !goals.has(`${only.x},${only.y},${only.glyph}`)) {
                goals.add(`${only.x},${only.y},${only.glyph}`);
                best = Math.max(best, depth);
              }
              for (const entry of after(state, key)) if (!seen.has(entry[0])) { seen.add(entry[0]); coming.push(entry); }
            }
            layer = coming;
          }
        }),
      );
    }
    return best;
  };
  const kinds = [["rounded", "rounded"], ["rounded", "sharp"], ["sharp", "sharp"]];
  kinds.forEach((k, row) => {
    for (const walls of [0, 1]) assert.equal(longest(k, walls), HARDEST_TABLE.rows[row].moves[walls], `${k} ${walls}`);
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
