import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOXES, GLYPHS, SOCKET_BOXES, TILES } from "../src/constants.js";
import { checkWin, createInitialState, isDeadlocked, step } from "../src/engine.js";

function makeRoom(rows, blocks, sockets = []) {
  return createInitialState({
    id: "test",
    width: rows[0].length,
    height: rows.length,
    tiles: rows.map((r) => Array.from(r, (c) => (c === "#" ? TILES.WALL : TILES.FLOOR))),
    sockets,
    blocks,
  });
}

describe("engine.js — deterministic movement, collisions & win checks", () => {
  it("slides Rounded blocks full-board and moves Sharp blocks exactly 1 tile", () => {
    const state = makeRoom(
      ["######", "#....#", "#....#", "######"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 1, y: 2, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ]
    );

    const res = step(state, "right");
    assert.equal(res.moved, true);
    const rounded = res.state.blocks.find((b) => b.y === 1);
    const sharp = res.state.blocks.find((b) => b.y === 2);
    assert.equal(rounded.x, 4);
    assert.equal(sharp.x, 2);
  });

  it("resolves mixed-speed collisions front-to-back (1-stepper ahead vs slider ahead)", () => {
    // 1-stepper ahead of slider with non-merging glyphs: 1-stepper advances 1, slider stops directly behind it
    const stepperAhead = makeRoom(
      ["#######", "#.....#", "#######"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.HLINE },
        { x: 3, y: 1, box: BOXES.SHARP, glyph: GLYPHS.HLINE },
      ]
    );
    const r1 = step(stepperAhead, "right");
    assert.deepEqual(
      r1.state.blocks.map((b) => [b.x, b.box]),
      [
        [3, BOXES.ROUNDED],
        [4, BOXES.SHARP],
      ]
    );

    // Slider ahead of 1-stepper: slider rockets to far wall, 1-stepper advances 1 into vacated space
    const sliderAhead = makeRoom(
      ["#######", "#.....#", "#######"],
      [
        { x: 1, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        { x: 2, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ]
    );
    const r2 = step(sliderAhead, "right");
    assert.deepEqual(
      r2.state.blocks.map((b) => [b.x, b.box, b.glyph]),
      [
        [2, BOXES.SHARP, GLYPHS.DOT],
        [5, BOXES.ROUNDED, GLYPHS.DOT],
      ]
    );
  });

  it("inherits the moving block's outer box shape on merge", () => {
    // Rounded slider slams into stationary Sharp 1-stepper -> Rounded H-Line
    const sliderIntoSharp = makeRoom(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 3, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ]
    );
    const resA = step(sliderIntoSharp, "right");
    assert.equal(resA.state.blocks.length, 1);
    assert.equal(resA.state.blocks[0].box, BOXES.ROUNDED);
    assert.equal(resA.state.blocks[0].glyph, GLYPHS.HLINE);

    // Sharp 1-stepper steps into stationary Rounded slider -> Sharp H-Line
    const sharpIntoSlider = makeRoom(
      ["#####", "#...#", "#####"],
      [
        { x: 2, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ]
    );
    const resB = step(sharpIntoSlider, "right");
    assert.equal(resB.state.blocks.length, 1);
    assert.equal(resB.state.blocks[0].box, BOXES.SHARP);
    assert.equal(resB.state.blocks[0].glyph, GLYPHS.HLINE);
  });

  it("resolves 4 dots against a wall into 2 pairs for Sliders and 1 merge for 1-Steppers", () => {
    const fourSliders = makeRoom(
      ["######", "#....#", "######"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 2, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 4, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ]
    );
    const resSliders = step(fourSliders, "right");
    assert.deepEqual(
      resSliders.state.blocks.map((b) => [b.x, b.box, b.glyph]),
      [
        [3, BOXES.ROUNDED, GLYPHS.HLINE],
        [4, BOXES.ROUNDED, GLYPHS.HLINE],
      ]
    );

    const fourSteppers = makeRoom(
      ["######", "#....#", "######"],
      [
        { x: 1, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        { x: 2, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        { x: 3, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        { x: 4, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ]
    );
    const resSteppers = step(fourSteppers, "right");
    assert.deepEqual(
      resSteppers.state.blocks.map((b) => [b.x, b.box, b.glyph]),
      [
        [2, BOXES.SHARP, GLYPHS.DOT],
        [3, BOXES.SHARP, GLYPHS.DOT],
        [4, BOXES.SHARP, GLYPHS.HLINE],
      ]
    );
  });

  it("respects allowChainMerge: false by default and enables chaining when true", () => {
    // Custom chain recipe: dot+dot -> hline, and vline+hline -> cross
    const state = makeRoom(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.VLINE },
        { x: 2, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ]
    );

    const noChain = step(state, "right", { allowChainMerge: false });
    assert.deepEqual(
      noChain.state.blocks.map((b) => [b.x, b.glyph]),
      [
        [2, GLYPHS.VLINE],
        [3, GLYPHS.HLINE],
      ]
    );

    const withChain = step(state, "right", { allowChainMerge: true });
    assert.deepEqual(
      withChain.state.blocks.map((b) => [b.x, b.glyph]),
      [[3, GLYPHS.CROSS]]
    );
  });

  it("checks open vs box-required sockets, allows leftover blocks, and requires resting on sockets", () => {
    // Box-required socket rejects wrong outer box
    const wrongBoxState = makeRoom(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.SHARP, glyph: GLYPHS.HLINE },
        { x: 2, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ],
      [{ x: 1, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ROUNDED }]
    );
    assert.equal(checkWin(wrongBoxState), false);

    // Matching outer box wins even with extra leftover block on the board
    const rightBoxWithExtra = makeRoom(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.HLINE },
        { x: 3, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      ],
      [{ x: 1, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ROUNDED }]
    );
    assert.equal(checkWin(rightBoxWithExtra), true);

    // Sliding through a socket without stopping does not trigger win
    const passThrough = makeRoom(
      ["######", "#....#", "######"],
      [{ x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT }],
      [{ x: 2, y: 1, glyph: GLYPHS.DOT, box: SOCKET_BOXES.ANY }]
    );
    const slid = step(passThrough, "right");
    assert.equal(slid.state.blocks[0].x, 4);
    assert.equal(slid.won, false);
  });

  it("returns moved: false on no-op swipes and detects deadlocked boards", () => {
    const trapped = makeRoom(
      ["###", "#.#", "###"],
      [{ x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT }],
      [{ x: 1, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY }]
    );
    const noop = step(trapped, "right");
    assert.equal(noop.moved, false);
    assert.equal(noop.events.length, 0);
    assert.equal(isDeadlocked(trapped), true);
  });
});
