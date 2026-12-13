import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOXES, GLYPHS, SOCKET_BOXES, TILES } from "../src/constants.js";
import { createInitialState, step } from "../src/engine.js";
import { solveLevel } from "../src/solver.js";

function room(rows, blocks, sockets) {
  return {
    id: "s",
    name: "Solver test",
    width: rows[0].length,
    height: rows.length,
    tiles: rows.map((r) => Array.from(r, (c) => (c === "#" ? TILES.WALL : TILES.FLOOR))),
    blocks,
    sockets,
  };
}

describe("solver.js — capped BFS solvability checker", () => {
  it("finds shortest solution and replays to a verified win", () => {
    const lvl = room(
      ["######", "#....#", "######"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 4, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ],
      [{ x: 2, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY }]
    );

    const res = solveLevel(lvl);
    assert.equal(res.status, "solvable");
    assert.equal(res.solvable, true);
    assert.equal(res.minMoves, 4);

    let state = createInitialState(lvl);
    let won = false;
    for (const dir of res.moves) {
      const next = step(state, dir);
      assert.equal(next.moved, true);
      state = next.state;
      won = next.won;
    }
    assert.equal(won, true);
  });

  it("reports unsolvable, already_solved, and no_sockets cleanly", () => {
    const noSockets = room(
      ["###", "#.#", "###"],
      [{ x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT }],
      []
    );
    assert.equal(solveLevel(noSockets).status, "no_sockets");

    const alreadySolved = room(
      ["###", "#.#", "###"],
      [{ x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT }],
      [{ x: 1, y: 1, glyph: GLYPHS.DOT, box: SOCKET_BOXES.ANY }]
    );
    assert.equal(solveLevel(alreadySolved).status, "already_solved");
    assert.equal(solveLevel(alreadySolved).minMoves, 0);

    const unsolvable = room(
      ["#####", "#...#", "#####"],
      [{ x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT }],
      [{ x: 2, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY }]
    );
    const res = solveLevel(unsolvable);
    assert.equal(res.status, "unsolvable");
    assert.equal(res.solvable, false);
  });

  it("respects maxDepth / maxStates caps cleanly", () => {
    const lvl = room(
      ["######", "#....#", "######"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 4, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ],
      [{ x: 2, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY }]
    );
    const capped = solveLevel(lvl, { maxDepth: 2 });
    assert.equal(capped.status, "limit_reached");
    assert.equal(capped.solvable, null);
  });
});
