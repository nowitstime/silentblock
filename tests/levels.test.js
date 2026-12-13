import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialState, step } from "../src/engine.js";
import { DEFAULT_LEVELS, validateLevel } from "../src/levels.js";
import { solveLevel } from "../src/solver.js";

describe("levels.js — built-in sandbox room validation & solvability", () => {
  for (const level of DEFAULT_LEVELS) {
    it(`Room ${level.id} (${level.name}) is valid and solvable via BFS`, () => {
      const validation = validateLevel(level);
      assert.equal(
        validation.valid,
        true,
        `Validation failed: ${validation.errors.join("; ")}`
      );

      const solved = solveLevel(level);
      assert.equal(solved.status, "solvable", `Room ${level.id} status was ${solved.status}`);
      assert.ok(solved.minMoves >= 2, `Room ${level.id} should require at least 2 moves`);

      let state = createInitialState(level);
      let won = false;
      for (const dir of solved.moves) {
        const res = step(state, dir);
        assert.equal(res.moved, true);
        state = res.state;
        won = res.won;
      }
      assert.equal(won, true);
    });
  }
});
