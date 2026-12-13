import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOXES, GLYPHS, SOCKET_BOXES, TILES } from "../src/constants.js";
import { createInitialState, step } from "../src/engine.js";
import { solveLevel } from "../src/solver.js";
import { createSolverClient } from "../src/solver-client.js";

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

  it("reports progress and stops when cancelled", () => {
    // Open 6x6 board with sharp blocks and an impossible socket: a large search.
    const lvl = room(
      ["......", "......", "......", "......", "......", "......"],
      [
        { x: 0, y: 0, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        { x: 3, y: 2, box: BOXES.SHARP, glyph: GLYPHS.HLINE },
        { x: 5, y: 5, box: BOXES.SHARP, glyph: GLYPHS.VLINE },
        { x: 2, y: 4, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ],
      [{ x: 1, y: 1, glyph: GLYPHS.DOT, box: SOCKET_BOXES.ROUNDED }]
    );

    const seen = [];
    let polls = 0;
    const res = solveLevel(lvl, {
      maxStates: 100000,
      maxDepth: 100,
      progressEvery: 100,
      onProgress: (p) => seen.push(p.statesExplored),
      shouldCancel: () => ++polls > 3,
    });
    assert.equal(res.status, "cancelled");
    assert.equal(res.solvable, null);
    assert.equal(seen.length, 3);
    assert.ok(seen[0] > 0 && seen[2] >= seen[0]);
  });

  it("searches with custom recipes", () => {
    // Two dots merging horizontally make a cross under this custom rule set.
    const lvl = room(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ],
      [{ x: 3, y: 1, glyph: GLYPHS.CROSS, box: SOCKET_BOXES.ANY }]
    );
    const recipes = [
      { id: "dd-cross", movingGlyph: GLYPHS.DOT, targetGlyph: GLYPHS.DOT, resultGlyph: GLYPHS.CROSS, symmetric: true },
    ];
    assert.equal(solveLevel(lvl).status, "unsolvable");
    const res = solveLevel(lvl, { recipes });
    assert.equal(res.status, "solvable");
    assert.deepEqual(res.moves, ["right"]);
  });

  it("solver client falls back to the main thread without Web Workers", async () => {
    const lvl = room(
      ["######", "#....#", "######"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 4, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ],
      [{ x: 2, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY }]
    );
    const client = createSolverClient();
    const res = await client.solve(lvl, {}, { onProgress: () => {} });
    assert.equal(res.status, "solvable");
    assert.equal(res.minMoves, 4);
    client.dispose();
  });
});
