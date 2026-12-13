// Editor brush model: which tool is active, what it paints, and how it is described.
// Pure data + helpers (no DOM) so the editor UI and the tests share one definition.

import { BOXES, GLYPHS, GLYPH_META, SOCKET_BOXES, TILES } from "./constants.js";

/** Paint tools, in toolbar order. `key` is the keyboard shortcut. */
export const TOOLS = Object.freeze([
  Object.freeze({ id: "block", label: "Block", key: "B", hint: "Place a block. Drag to paint several." }),
  Object.freeze({ id: "socket", label: "Socket", key: "S", hint: "Place a goal socket. Blocks can sit on top of it." }),
  Object.freeze({ id: "wall", label: "Wall", key: "W", hint: "Paint walls. Walls on the room's edge draw as thin lines." }),
  Object.freeze({ id: "floor", label: "Floor", key: "F", hint: "Paint floor to clear walls away." }),
  Object.freeze({ id: "erase", label: "Erase", key: "E", hint: "Removes the first thing you touch (block, then socket, then wall) and keeps erasing that layer while you drag." }),
  Object.freeze({ id: "pick", label: "Pick", key: "I", hint: "Tap a tile to copy it into your brush. Alt+click does this with any tool." }),
]);

export const TOOL_IDS = new Set(TOOLS.map((t) => t.id));

/** Glyph palette order: the dot family first, then lines. */
export const GLYPH_FAMILIES = Object.freeze([
  Object.freeze({
    id: "dots",
    label: "Dots",
    glyphs: Object.freeze([
      GLYPHS.DOT,
      GLYPHS.DOT2H,
      GLYPHS.DOT2V,
      GLYPHS.DOT3H,
      GLYPHS.DOT3V,
      GLYPHS.DOT3L,
      GLYPHS.DOT4,
      GLYPHS.DOT2,
      GLYPHS.DOT3,
    ]),
  }),
  Object.freeze({
    id: "lines",
    label: "Lines",
    glyphs: Object.freeze([GLYPHS.HLINE, GLYPHS.VLINE, GLYPHS.CROSS]),
  }),
]);

export const GLYPH_ORDER = Object.freeze(GLYPH_FAMILIES.flatMap((f) => f.glyphs));

/** Number keys 1..9 then 0 pick the first ten glyphs in palette order. */
export const GLYPH_KEYS = Object.freeze(["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]);

export function glyphForKey(key) {
  const idx = GLYPH_KEYS.indexOf(key);
  return idx === -1 ? null : GLYPH_ORDER[idx] ?? null;
}

export function keyForGlyph(glyph) {
  return GLYPH_KEYS[GLYPH_ORDER.indexOf(glyph)] ?? null;
}

export function glyphLabel(glyph) {
  return GLYPH_META.find((m) => m.id === glyph)?.label ?? glyph;
}

/** Step through the glyph palette, wrapping at both ends. */
export function cycleGlyph(glyph, delta) {
  const idx = GLYPH_ORDER.indexOf(glyph);
  const n = GLYPH_ORDER.length;
  return GLYPH_ORDER[(((idx === -1 ? 0 : idx) + delta) % n + n) % n];
}

export const BLOCK_SHAPES = Object.freeze([
  Object.freeze({ id: BOXES.ROUNDED, label: "Rounded", hint: "Slides until it hits something" }),
  Object.freeze({ id: BOXES.SHARP, label: "Sharp", hint: "Moves a fixed number of steps" }),
]);

export const SOCKET_SHAPES = Object.freeze([
  Object.freeze({ id: SOCKET_BOXES.ANY, label: "Any", hint: "Any block shape fills it" }),
  Object.freeze({ id: SOCKET_BOXES.ROUNDED, label: "Rounded", hint: "Only rounded blocks fill it" }),
  Object.freeze({ id: SOCKET_BOXES.SHARP, label: "Sharp", hint: "Only sharp blocks fill it" }),
]);

export function createBrush() {
  return {
    tool: "block",
    blockBox: BOXES.ROUNDED,
    blockGlyph: GLYPHS.DOT,
    socketBox: SOCKET_BOXES.ANY,
    socketGlyph: GLYPHS.HLINE,
  };
}

/** True when the tool paints a glyph (and so shows the shape + glyph options). */
export function usesGlyph(tool) {
  return tool === "block" || tool === "socket";
}

/** The part of the brush that matters for `tool`: what a click will place. */
export function brushStamp(brush, tool = brush.tool) {
  if (tool === "block") return { tool, box: brush.blockBox, glyph: brush.blockGlyph };
  if (tool === "socket") return { tool, box: brush.socketBox, glyph: brush.socketGlyph };
  return { tool };
}

export function stampKey(stamp) {
  return [stamp.tool, stamp.box ?? "", stamp.glyph ?? ""].join(":");
}

/** Load a stamp (from the recent list or the picker) into the brush. */
export function applyStamp(brush, stamp) {
  const next = { ...brush, tool: stamp.tool };
  if (stamp.tool === "block") {
    if (stamp.box) next.blockBox = stamp.box;
    if (stamp.glyph) next.blockGlyph = stamp.glyph;
  } else if (stamp.tool === "socket") {
    if (stamp.box) next.socketBox = stamp.box;
    if (stamp.glyph) next.socketGlyph = stamp.glyph;
  }
  return next;
}

/** Plain-language name for the brush, e.g. { title: "Rounded block", detail: "2 Dots Stacked" }. */
export function describeStamp(stamp) {
  switch (stamp.tool) {
    case "block":
      return {
        title: `${stamp.box === BOXES.SHARP ? "Sharp" : "Rounded"} block`,
        detail: glyphLabel(stamp.glyph),
      };
    case "socket": {
      const accepts =
        stamp.box === SOCKET_BOXES.ROUNDED ? "rounded only" : stamp.box === SOCKET_BOXES.SHARP ? "sharp only" : "any shape";
      return { title: `Socket · ${accepts}`, detail: glyphLabel(stamp.glyph) };
    }
    case "wall":
      return { title: "Wall", detail: "Paints walls" };
    case "floor":
      return { title: "Floor", detail: "Clears walls" };
    case "erase":
      return { title: "Eraser", detail: "Removes what you touch" };
    case "pick":
      return { title: "Picker", detail: "Copies a tile" };
    default:
      return { title: stamp.tool, detail: "" };
  }
}

/** Next shape for the X key: blocks toggle, sockets cycle any → rounded → sharp. */
export function cycleShape(brush) {
  if (brush.tool === "socket") {
    const ids = SOCKET_SHAPES.map((s) => s.id);
    return { ...brush, socketBox: ids[(ids.indexOf(brush.socketBox) + 1) % ids.length] };
  }
  return {
    ...brush,
    tool: "block",
    blockBox: brush.blockBox === BOXES.ROUNDED ? BOXES.SHARP : BOXES.ROUNDED,
  };
}

/** Most-recent-first list of stamps actually painted, without duplicates. */
export function pushRecent(recent, stamp, max = 8) {
  if (stamp.tool === "erase" || stamp.tool === "pick") return recent;
  const key = stampKey(stamp);
  return [stamp, ...recent.filter((s) => stampKey(s) !== key)].slice(0, max);
}

/** Which layer an eraser stroke works on, decided by the first non-empty tile it touches. */
export function eraseLayerAt(room, x, y) {
  if (room.blocks.some((b) => b.x === x && b.y === y)) return "block";
  if (room.sockets.some((s) => s.x === x && s.y === y)) return "socket";
  if (room.tiles[y]?.[x] === TILES.WALL) return "wall";
  return null;
}

/** Erase `layer` at (x, y). Returns true when something changed. */
export function eraseAt(room, x, y, layer) {
  if (layer === "block") {
    const n = room.blocks.length;
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
    return room.blocks.length !== n;
  }
  if (layer === "socket") {
    const n = room.sockets.length;
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
    return room.sockets.length !== n;
  }
  if (layer === "wall" && room.tiles[y]?.[x] === TILES.WALL) {
    room.tiles[y][x] = TILES.FLOOR;
    return true;
  }
  return false;
}

/** What the picker copies from a tile: the block on top, else the socket, else the terrain. */
export function pickStampAt(room, x, y) {
  const block = room.blocks.find((b) => b.x === x && b.y === y);
  if (block) return { tool: "block", box: block.box, glyph: block.glyph };
  const socket = room.sockets.find((s) => s.x === x && s.y === y);
  if (socket) return { tool: "socket", box: socket.box, glyph: socket.glyph };
  return { tool: room.tiles[y]?.[x] === TILES.WALL ? "wall" : "floor" };
}
