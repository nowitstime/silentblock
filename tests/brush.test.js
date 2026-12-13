import test from "node:test";
import assert from "node:assert/strict";

import {
  GLYPH_ORDER,
  applyStamp,
  brushStamp,
  createBrush,
  cycleGlyph,
  cycleShape,
  describeStamp,
  eraseAt,
  eraseLayerAt,
  glyphForKey,
  keyForGlyph,
  pickStampAt,
  pushRecent,
} from "../src/brush.js";
import { GLYPHS, GLYPH_META } from "../src/constants.js";

function makeRoom() {
  return {
    tiles: [
      ["wall", "wall", "wall"],
      ["wall", "floor", "floor"],
      ["wall", "floor", "floor"],
    ],
    blocks: [{ x: 1, y: 1, box: "sharp", glyph: "dot2v" }],
    sockets: [
      { x: 1, y: 1, box: "any", glyph: "hline" },
      { x: 2, y: 2, box: "rounded", glyph: "cross" },
    ],
  };
}

test("glyph palette covers every glyph exactly once", () => {
  assert.equal(GLYPH_ORDER.length, GLYPH_META.length);
  assert.deepEqual([...GLYPH_ORDER].sort(), GLYPH_META.map((m) => m.id).sort());
});

test("number keys map to palette order and back", () => {
  assert.equal(glyphForKey("1"), GLYPHS.DOT);
  assert.equal(glyphForKey("2"), GLYPHS.DOT2H);
  assert.equal(glyphForKey("0"), GLYPH_ORDER[9]);
  assert.equal(glyphForKey("q"), null);
  for (const key of ["1", "5", "9", "0"]) assert.equal(keyForGlyph(glyphForKey(key)), key);
});

test("cycleGlyph wraps in both directions", () => {
  assert.equal(cycleGlyph(GLYPH_ORDER[0], -1), GLYPH_ORDER[GLYPH_ORDER.length - 1]);
  assert.equal(cycleGlyph(GLYPH_ORDER[GLYPH_ORDER.length - 1], 1), GLYPH_ORDER[0]);
  assert.equal(cycleGlyph(GLYPH_ORDER[2], 1), GLYPH_ORDER[3]);
});

test("cycleShape toggles block shape and cycles socket filters", () => {
  const brush = createBrush();
  assert.equal(cycleShape(brush).blockBox, "sharp");
  assert.equal(cycleShape(cycleShape(brush)).blockBox, "rounded");
  const socket = { ...brush, tool: "socket" };
  assert.equal(cycleShape(socket).socketBox, "rounded");
  assert.equal(cycleShape(cycleShape(socket)).socketBox, "sharp");
  assert.equal(cycleShape(cycleShape(cycleShape(socket))).socketBox, "any");
  // From a terrain tool, X jumps to the block tool.
  assert.equal(cycleShape({ ...brush, tool: "wall" }).tool, "block");
});

test("brushStamp and applyStamp round-trip", () => {
  const brush = { ...createBrush(), tool: "socket", socketBox: "sharp", socketGlyph: "cross" };
  const stamp = brushStamp(brush);
  assert.deepEqual(stamp, { tool: "socket", box: "sharp", glyph: "cross" });
  const loaded = applyStamp(createBrush(), stamp);
  assert.deepEqual(brushStamp(loaded), stamp);
  assert.deepEqual(brushStamp({ ...brush, tool: "wall" }), { tool: "wall" });
});

test("describeStamp names the brush in plain words", () => {
  assert.deepEqual(describeStamp({ tool: "block", box: "sharp", glyph: "dot2h" }), {
    title: "Sharp block",
    detail: "2 Dots Side by Side",
  });
  assert.equal(describeStamp({ tool: "socket", box: "any", glyph: "dot" }).title, "Socket · any shape");
  assert.equal(describeStamp({ tool: "erase" }).title, "Eraser");
});

test("pushRecent keeps most recent first, dedupes, caps, and skips erase/pick", () => {
  let recent = [];
  recent = pushRecent(recent, { tool: "block", box: "rounded", glyph: "dot" });
  recent = pushRecent(recent, { tool: "wall" });
  recent = pushRecent(recent, { tool: "block", box: "rounded", glyph: "dot" });
  assert.deepEqual(recent.map((s) => s.tool), ["block", "wall"]);
  assert.equal(pushRecent(recent, { tool: "erase" }), recent);
  for (const glyph of GLYPH_ORDER) recent = pushRecent(recent, { tool: "block", box: "sharp", glyph }, 4);
  assert.equal(recent.length, 4);
});

test("eraser works on the first layer it touches", () => {
  const room = makeRoom();
  assert.equal(eraseLayerAt(room, 1, 1), "block");
  assert.equal(eraseLayerAt(room, 2, 2), "socket");
  assert.equal(eraseLayerAt(room, 0, 0), "wall");
  assert.equal(eraseLayerAt(room, 2, 1), null);

  // A block stroke removes the block but keeps the socket under it.
  assert.equal(eraseAt(room, 1, 1, "block"), true);
  assert.equal(room.sockets.length, 2);
  // ...and does nothing to tiles without a block.
  assert.equal(eraseAt(room, 2, 2, "block"), false);

  assert.equal(eraseAt(room, 0, 0, "wall"), true);
  assert.equal(room.tiles[0][0], "floor");
  assert.equal(eraseAt(room, 2, 1, "wall"), false);
});

test("picker copies block, then socket, then terrain", () => {
  const room = makeRoom();
  assert.deepEqual(pickStampAt(room, 1, 1), { tool: "block", box: "sharp", glyph: "dot2v" });
  assert.deepEqual(pickStampAt(room, 2, 2), { tool: "socket", box: "rounded", glyph: "cross" });
  assert.deepEqual(pickStampAt(room, 0, 0), { tool: "wall" });
  assert.deepEqual(pickStampAt(room, 2, 1), { tool: "floor" });
});
