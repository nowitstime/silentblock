import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOXES, DIRECTION_ORDER, GLYPHS, SOCKET_BOXES, TILES } from "../src/constants.js";
import { createInitialState, serializeStateKey, step } from "../src/engine.js";
import { DEFAULT_LEVELS } from "../src/levels.js";
import { analyzeLevel, solveLevel } from "../src/solver.js";

function room(rows, blocks, sockets) {
  return {
    id: "a",
    name: "Analyze test",
    width: rows[0].length,
    height: rows.length,
    tiles: rows.map((r) => Array.from(r, (c) => (c === "#" ? TILES.WALL : TILES.FLOOR))),
    blocks,
    sockets,
  };
}

/** Turn a runtime state back into a level, so solveLevel can start from it. */
function stateAsLevel(level, state) {
  return { ...level, blocks: state.blocks.map(({ x, y, box, glyph }) => ({ x, y, box, glyph })) };
}

/** Independent reference: brute-force every move sequence of length n. */
function countSequences(state, n) {
  if (n === 0) return 0;
  let total = 0;
  for (const dir of DIRECTION_ORDER) {
    const r = step(state, dir);
    if (!r.moved) continue;
    if (r.won) total += n === 1 ? 1 : 0;
    else total += countSequences(r.state, n - 1);
  }
  return total;
}

/** Independent reference: every reachable unsolved board, with "can it still win?" from solveLevel. */
function referenceDeadEnds(level) {
  const start = createInitialState(level);
  const seen = new Map([[serializeStateKey(start), start]]);
  const queue = [start];
  while (queue.length) {
    const s = queue.shift();
    for (const dir of DIRECTION_ORDER) {
      const r = step(s, dir);
      if (!r.moved || r.won) continue;
      const k = serializeStateKey(r.state);
      if (!seen.has(k)) {
        seen.set(k, r.state);
        queue.push(r.state);
      }
    }
  }
  let dead = 0;
  for (const s of seen.values()) {
    const res = solveLevel(stateAsLevel(level, s), { maxStates: 100000, maxDepth: 100 });
    if (res.status === "unsolvable") dead++;
  }
  return { dead, reachable: seen.size };
}

describe("analyzeLevel — play stats", () => {
  const corridor = room(
    ["######", "#....#", "######"],
    [
      { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 4, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
    ],
    [{ x: 2, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY }],
  );

  it("agrees with solveLevel on the shortest solution", () => {
    for (const lvl of [corridor, ...DEFAULT_LEVELS]) {
      const a = analyzeLevel(lvl);
      const s = solveLevel(lvl);
      assert.equal(a.status, s.status, lvl.id);
      assert.equal(a.minMoves, s.minMoves, lvl.id);
      let state = createInitialState(lvl);
      let won = false;
      for (const dir of a.moves) {
        const r = step(state, dir);
        assert.equal(r.moved, true);
        state = r.state;
        won = r.won;
      }
      assert.equal(won, true, lvl.id);
    }
  });

  it("counts distinct shortest solutions like a brute force does", () => {
    for (const lvl of [corridor, ...DEFAULT_LEVELS]) {
      const a = analyzeLevel(lvl);
      assert.equal(a.stats.shortestSolutions, countSequences(createInitialState(lvl), a.minMoves), lvl.id);
    }
  });

  it("measures dead ends and first-move fan-out like a brute force does", () => {
    for (const lvl of [corridor, ...DEFAULT_LEVELS.slice(0, 5)]) {
      const a = analyzeLevel(lvl);
      const ref = referenceDeadEnds(lvl);
      assert.equal(a.stats.complete, true);
      assert.equal(a.stats.reachable, ref.reachable, lvl.id);
      assert.equal(a.stats.deadEnds, ref.dead, lvl.id);

      const start = createInitialState(lvl);
      let fan = 0;
      for (const dir of DIRECTION_ORDER) {
        const r = step(start, dir);
        let expected = "blocked";
        if (r.moved) {
          const alive = r.won || solveLevel(stateAsLevel(lvl, r.state), { maxStates: 100000, maxDepth: 100 }).solvable;
          expected = alive ? "win" : "dead";
        }
        assert.equal(a.stats.firstMoves[dir], expected, `${lvl.id} ${dir}`);
        if (expected === "win") fan++;
      }
      assert.equal(a.stats.fanOut, fan);
    }
  });

  it("marks stats unknown when the state cap is hit", () => {
    const lvl = DEFAULT_LEVELS[5];
    const a = analyzeLevel(lvl, { maxStates: 50 });
    assert.equal(a.stats.complete, false);
    assert.equal(a.stats.deadEndRate, null);
    assert.equal(a.stats.fanOut, null);
    assert.notEqual(a.status, "unsolvable");
  });

  it("handles rooms with no sockets or already solved", () => {
    const solved = room(["###", "#.#", "###"], [{ x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT }], [
      { x: 1, y: 1, glyph: GLYPHS.DOT, box: SOCKET_BOXES.ANY },
    ]);
    assert.equal(analyzeLevel(solved).status, "already_solved");
    assert.equal(analyzeLevel({ ...solved, sockets: [] }).status, "no_sockets");
  });

  it("can be cancelled", () => {
    let polls = 0;
    const a = analyzeLevel(DEFAULT_LEVELS[5], { progressEvery: 100, shouldCancel: () => ++polls > 1 });
    assert.equal(a.status, "cancelled");
  });
});
