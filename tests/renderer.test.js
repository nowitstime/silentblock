import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialState, step } from "../src/engine.js";
import { BoardRenderer, drawRoomThumb, prepareTransition } from "../src/renderer.js";

// Minimal 2D-context stub that records the start point of every path (block outlines begin with moveTo).
function createRecordingRenderer() {
  const pathStarts = [];
  const ctx = new Proxy(
    {},
    {
      get: (target, key) =>
        key in target ? target[key] : key === "moveTo" ? (x, y) => pathStarts.push([x, y]) : () => {},
      set: (target, key, value) => {
        target[key] = value;
        return true;
      },
    }
  );
  const renderer = new BoardRenderer({ getContext: () => ctx });
  renderer.layout = { originX: 0, originY: 0, tileSize: 100, cssWidth: 600, cssHeight: 300 };
  return { renderer, ctx, pathStarts };
}

const NO_EFFECTS = { pops: new Map(), locks: new Map(), ripples: new Map(), offsetX: 0, offsetY: 0 };

describe("renderer.js — merge animation", () => {
  it("slides a merge target from its own start tile when it also moved this turn", () => {
    const W = "wall";
    const F = "floor";
    const state = createInitialState({
      width: 6,
      height: 3,
      tiles: [Array(6).fill(W), [W, F, F, F, F, W], Array(6).fill(W)],
      sockets: [],
      blocks: [
        { x: 1, y: 1, box: "rounded", glyph: "dot" },
        { x: 3, y: 1, box: "rounded", glyph: "dot" },
      ],
    });
    // Right: the dot at x=3 slides to x=4, then the dot at x=1 slides into it.
    const result = step(state, "right");
    const { renderer, ctx, pathStarts } = createRecordingRenderer();
    renderer.animation = prepareTransition(state, result.state, result.events);
    renderer.renderAnimatedBlocks(ctx, 0, NO_EFFECTS);

    const tilesDrawn = pathStarts.map(([x]) => Math.floor(x / 100)).sort();
    assert.deepEqual(tilesDrawn, [1, 3], "at t=0 both blocks must be drawn at their starting tiles");
  });
});

it("room pictures of long rooms never draw a glyph with a negative size", () => {
  const radii = [];
  const ctx = new Proxy({}, { get: (_, key) => (key === "arc" ? (x, y, r) => radii.push(r) : () => {}), set: () => true });
  const canvas = { style: {}, getContext: () => ctx };
  for (const length of [7, 12]) {
    const room = {
      width: length, height: 1, tiles: [Array(length).fill("floor")], sockets: [],
      blocks: [{ x: 0, y: 0, box: "rounded", glyph: "dot" }],
    };
    drawRoomThumb(canvas, room, "void");
  }
  assert.ok(radii.length > 0);
  assert.ok(radii.every((r) => r > 0));
});
