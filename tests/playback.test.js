import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialState, step } from "../src/engine.js";
import { createPlayback, reverseEvents } from "../src/playback.js";

const W = "wall";
const F = "floor";

// One open row of 4 floor tiles; a rounded dot at x=1 and a socket at x=4.
function corridorLevel() {
  return {
    width: 6,
    height: 3,
    tiles: [Array(6).fill(W), [W, F, F, F, F, W], Array(6).fill(W)],
    sockets: [{ x: 4, y: 1, glyph: "dot", box: "any" }],
    blocks: [{ x: 1, y: 1, box: "sharp", glyph: "dot" }],
  };
}

// Renderer stand-in: slides finish only when the test calls finish().
function createFakeRenderer() {
  const fake = {
    pending: null,
    bumps: [],
    transitions: [],
    setState() {},
    cancelAnimation() {
      fake.pending = null;
    },
    isAnimating: () => fake.pending !== null,
    bump: (dir) => fake.bumps.push(dir),
    animateTransition(prev, next, events, done, durationMs) {
      fake.transitions.push({ prev, next, events, durationMs });
      fake.pending = done;
    },
    finish() {
      const done = fake.pending;
      fake.pending = null;
      done?.();
    },
  };
  return fake;
}

function setup() {
  const renderer = createFakeRenderer();
  let wins = 0;
  const playback = createPlayback({
    renderer,
    getStepOptions: () => ({}),
    onWin: () => {
      wins += 1;
    },
  });
  playback.load(createInitialState(corridorLevel()));
  return { renderer, playback, wins: () => wins };
}

describe("playback.js — buffered input", () => {
  it("plays moves made mid-slide in order, with a faster slide while more are waiting", () => {
    const { renderer, playback } = setup();
    playback.move("right"); // sharp block: 1 -> 2
    playback.move("right"); // queued: 2 -> 3
    playback.move("left"); // queued: 3 -> 2
    assert.equal(renderer.transitions.length, 1);
    renderer.finish();
    renderer.finish();
    renderer.finish();
    assert.equal(renderer.transitions.length, 3);
    assert.equal(playback.state.blocks[0].x, 2);
    assert.ok(renderer.transitions[1].durationMs < renderer.transitions[0].durationMs);
  });

  it("bumps on a no-op move and still runs the moves queued behind it", () => {
    const { renderer, playback } = setup();
    playback.move("right"); // 1 -> 2
    playback.move("up"); // wall: no-op
    playback.move("right"); // 2 -> 3
    renderer.finish();
    assert.deepEqual(renderer.bumps, ["up"]);
    renderer.finish();
    assert.equal(playback.state.blocks[0].x, 3);
  });

  it("caps the buffer so a burst of input cannot run away", () => {
    const { renderer, playback } = setup();
    for (let i = 0; i < 10; i++) playback.move(i % 2 ? "left" : "right");
    let slides = 0;
    while (renderer.isAnimating()) {
      renderer.finish();
      slides += 1;
    }
    assert.equal(slides, 4); // the running slide + 3 buffered
  });
});

describe("playback.js — undo", () => {
  it("undo made mid-slide waits its turn instead of dropping the move", () => {
    const { renderer, playback } = setup();
    playback.move("right");
    playback.undo();
    renderer.finish();
    assert.equal(renderer.transitions.length, 2);
    renderer.finish();
    assert.equal(playback.state.blocks[0].x, 1);
    assert.equal(playback.moveCount, 0);
  });

  it("animates undo by playing the move backwards", () => {
    const { renderer, playback } = setup();
    playback.move("right");
    renderer.finish();
    playback.undo();
    const back = renderer.transitions[1].events[0];
    assert.deepEqual([back.fromX, back.toX], [2, 1]);
  });

  it("locks input on a win, and undo steps back out of it", () => {
    const { renderer, playback, wins } = setup();
    playback.move("right");
    renderer.finish();
    playback.move("right");
    renderer.finish();
    playback.move("right"); // lands on the socket at x=4
    playback.move("left"); // dropped: the win clears the buffer
    renderer.finish();
    assert.equal(wins(), 1);
    assert.ok(playback.isLocked());
    playback.move("left");
    assert.equal(renderer.isAnimating(), false);
    playback.undo();
    assert.equal(playback.isLocked(), false);
    renderer.finish();
    assert.equal(playback.state.blocks[0].x, 3);
  });
});

describe("playback.js — reverseEvents", () => {
  it("splits a merge back into the moving block sliding out", () => {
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
    const result = step(state, "right");
    const reversed = reverseEvents(result.events);
    const byId = new Map(reversed.map((ev) => [ev.blockId, ev]));
    const [left, right] = state.blocks;
    assert.deepEqual([byId.get(left.id).fromX, byId.get(left.id).toX], [4, 1]);
    assert.deepEqual([byId.get(right.id).fromX, byId.get(right.id).toX], [4, 3]);
  });
});
