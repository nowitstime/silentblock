import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialState, step } from "../src/engine.js";
import {
  DEFAULT_LEVELS,
  createEmptyLevel,
  nextFreeRoomId,
  resizeLevel,
  validateLevel,
} from "../src/levels.js";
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

const asRows = (level) =>
  level.tiles.map((row) => row.map((t) => (t === "wall" ? "#" : ".")).join(""));

describe("levels.js — resizeLevel", () => {
  it("new rooms are all floor and can be as small as 1x1", () => {
    assert.deepEqual(asRows(createEmptyLevel(3, 2)), ["...", "..."]);
    const tiny = createEmptyLevel(1, 1);
    assert.deepEqual(asRows(tiny), ["."]);
    assert.equal(validateLevel(tiny).valid, true);
  });

  it("growing an open room adds plain floor on the right and bottom", () => {
    const room = createEmptyLevel(2, 2);
    room.tiles[1][1] = "wall";
    room.blocks = [{ x: 0, y: 1, box: "rounded", glyph: "dot" }];
    const grown = resizeLevel(room, 4, 3);
    assert.deepEqual(asRows(grown), ["....", ".#..", "...."]);
    assert.deepEqual(grown.blocks.map((b) => [b.x, b.y]), [[0, 1]]);
    assert.deepEqual(asRows(resizeLevel(grown, 1, 1)), ["."]);
  });

  it("growing a bordered room moves the border outward instead of walling off new cells", () => {
    const bordered = resizeLevel(DEFAULT_LEVELS[0], 5, 4);
    const grown = resizeLevel(bordered, 7, 5);
    assert.deepEqual(asRows(grown), ["#######", "#.....#", "#.....#", "#.....#", "#######"]);
    assert.equal(validateLevel(grown).valid, true);
  });

  it("shrinking keeps the border and drops blocks/sockets that no longer fit", () => {
    const room = DEFAULT_LEVELS[0]; // blocks at (1,1) & (3,1), socket at (3,2)
    const shrunk = resizeLevel(room, 4, 3);
    assert.deepEqual(asRows(shrunk), ["####", "#..#", "####"]);
    assert.deepEqual(shrunk.blocks.map((b) => [b.x, b.y]), [[1, 1]]);
    assert.deepEqual(shrunk.sockets, []);
    assert.equal(validateLevel(shrunk).valid, true);
  });

  it("keeps interior walls, blocks and sockets in place when growing", () => {
    const room = DEFAULT_LEVELS[5];
    const grown = resizeLevel(room, 8, 6);
    assert.equal(grown.tiles[2][2], "wall");
    assert.deepEqual(grown.blocks, room.blocks);
    assert.deepEqual(grown.sockets, room.sockets);
    assert.equal(validateLevel(grown).valid, true);
  });
});

describe("levels.js — nextFreeRoomId", () => {
  it("returns the lowest unused two-digit id", () => {
    assert.equal(nextFreeRoomId([{ id: "01" }, { id: "02" }, { id: "04" }]), "03");
    assert.equal(nextFreeRoomId([{ id: "01" }, { id: "02" }]), "03");
    assert.equal(nextFreeRoomId([]), "01");
  });
});
