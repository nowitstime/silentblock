import {
  BOXES,
  GLYPHS,
  SOCKET_BOXES,
  TILES,
  VALID_BOXES,
  VALID_GLYPHS,
  VALID_SOCKET_BOXES,
  VALID_TILES,
} from "./constants.js";

function gridFromRows(rows) {
  return rows.map((row) =>
    Array.from(row, (ch) => (ch === "#" ? TILES.WALL : TILES.FLOOR))
  );
}

/**
 * Create a clean blank room with wall borders and open interior floor.
 */
export function createEmptyLevel(width = 5, height = 5, id = "01", name = "Untitled Room") {
  const w = Math.max(3, Math.min(12, Math.floor(width)));
  const h = Math.max(3, Math.min(12, Math.floor(height)));
  const tiles = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) =>
      x === 0 || y === 0 || x === w - 1 || y === h - 1 ? TILES.WALL : TILES.FLOOR
    )
  );
  return {
    id: String(id),
    name,
    width: w,
    height: h,
    tiles,
    sockets: [],
    blocks: [],
  };
}

/**
 * Deep-clone and normalize a raw room object into the canonical structured format.
 */
export function normalizeLevel(raw, fallbackIndex = 0) {
  const tiles = Array.isArray(raw?.tiles)
    ? raw.tiles.map((row) =>
        Array.isArray(row)
          ? row.map((cell) => (VALID_TILES.has(cell) ? cell : TILES.FLOOR))
          : []
      )
    : [];

  const height = Number.isInteger(raw?.height) ? raw.height : tiles.length;
  const width = Number.isInteger(raw?.width)
    ? raw.width
    : tiles[0]?.length || 0;

  const sockets = Array.isArray(raw?.sockets)
    ? raw.sockets.map((s) => ({
        x: Number(s.x),
        y: Number(s.y),
        glyph: s.glyph,
        box: s.box || SOCKET_BOXES.ANY,
      }))
    : [];

  const blocks = Array.isArray(raw?.blocks)
    ? raw.blocks.map((b) => ({
        x: Number(b.x),
        y: Number(b.y),
        box: b.box,
        glyph: b.glyph,
      }))
    : [];

  const fallbackId = String(fallbackIndex + 1).padStart(2, "0");

  return {
    id: raw?.id != null && String(raw.id).trim() !== "" ? String(raw.id) : fallbackId,
    name: typeof raw?.name === "string" ? raw.name : `Room ${fallbackId}`,
    width,
    height,
    tiles,
    sockets,
    blocks,
  };
}

/**
 * Validate a room object and return `{ valid, errors }`.
 */
export function validateLevel(level) {
  const errors = [];

  if (!level || typeof level !== "object") {
    return { valid: false, errors: ["Level must be an object."] };
  }

  if (!Number.isInteger(level.width) || level.width < 1) {
    errors.push("width must be a positive integer.");
  }
  if (!Number.isInteger(level.height) || level.height < 1) {
    errors.push("height must be a positive integer.");
  }

  if (!Array.isArray(level.tiles) || level.tiles.length !== level.height) {
    errors.push("tiles must be a 2D array matching height.");
  } else {
    for (let y = 0; y < level.height; y++) {
      const row = level.tiles[y];
      if (!Array.isArray(row) || row.length !== level.width) {
        errors.push(`tiles row ${y} must match width (${level.width}).`);
        continue;
      }
      for (let x = 0; x < level.width; x++) {
        if (!VALID_TILES.has(row[x])) {
          errors.push(`Invalid tile "${row[x]}" at (${x}, ${y}).`);
        }
      }
    }
  }

  const inBoundsFloor = (x, y) =>
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x < level.width &&
    y >= 0 &&
    y < level.height &&
    level.tiles?.[y]?.[x] === TILES.FLOOR;

  if (!Array.isArray(level.sockets)) {
    errors.push("sockets must be an array.");
  } else {
    const socketCoords = new Set();
    for (let i = 0; i < level.sockets.length; i++) {
      const s = level.sockets[i];
      if (!inBoundsFloor(s.x, s.y)) {
        errors.push(`Socket #${i} at (${s.x}, ${s.y}) must lie on a floor tile.`);
      }
      if (!VALID_GLYPHS.has(s.glyph)) {
        errors.push(`Socket #${i} has invalid glyph "${s.glyph}".`);
      }
      const box = s.box || SOCKET_BOXES.ANY;
      if (!VALID_SOCKET_BOXES.has(box)) {
        errors.push(`Socket #${i} has invalid box requirement "${box}".`);
      }
      const key = `${s.x},${s.y}`;
      if (socketCoords.has(key)) {
        errors.push(`Duplicate socket at (${s.x}, ${s.y}).`);
      }
      socketCoords.add(key);
    }
  }

  if (!Array.isArray(level.blocks)) {
    errors.push("blocks must be an array.");
  } else {
    const blockCoords = new Set();
    for (let i = 0; i < level.blocks.length; i++) {
      const b = level.blocks[i];
      if (!inBoundsFloor(b.x, b.y)) {
        errors.push(`Block #${i} at (${b.x}, ${b.y}) must start on a floor tile.`);
      }
      if (!VALID_BOXES.has(b.box)) {
        errors.push(`Block #${i} has invalid box "${b.box}".`);
      }
      if (!VALID_GLYPHS.has(b.glyph)) {
        errors.push(`Block #${i} has invalid glyph "${b.glyph}".`);
      }
      const key = `${b.x},${b.y}`;
      if (blockCoords.has(key)) {
        errors.push(`Overlapping blocks at (${b.x}, ${b.y}).`);
      }
      blockCoords.add(key);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Six starter sandbox rooms progressively demonstrating v1 mechanics.
 */
export const DEFAULT_LEVELS = [
  {
    id: "01",
    name: "First Merge",
    width: 5,
    height: 4,
    tiles: gridFromRows([
      "#####",
      "#...#",
      "#...#",
      "#####",
    ]),
    sockets: [
      { x: 3, y: 2, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY },
    ],
    blocks: [
      { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
    ],
  },
  {
    id: "02",
    name: "Vertical Axis",
    width: 5,
    height: 5,
    tiles: gridFromRows([
      "#####",
      "#..##",
      "#...#",
      "#..##",
      "#####",
    ]),
    sockets: [
      { x: 2, y: 3, glyph: GLYPHS.VLINE, box: SOCKET_BOXES.ANY },
    ],
    blocks: [
      { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 3, y: 2, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
    ],
  },
  {
    id: "03",
    name: "Measured Step",
    width: 6,
    height: 3,
    tiles: gridFromRows([
      "######",
      "#....#",
      "######",
    ]),
    sockets: [
      { x: 2, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY },
    ],
    blocks: [
      { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 4, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
    ],
  },
  {
    id: "04",
    name: "Outer Form",
    width: 5,
    height: 5,
    tiles: gridFromRows([
      "#####",
      "#...#",
      "#.#.#",
      "#...#",
      "#####",
    ]),
    sockets: [
      { x: 3, y: 3, glyph: GLYPHS.VLINE, box: SOCKET_BOXES.ROUNDED },
    ],
    blocks: [
      { x: 1, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      { x: 1, y: 3, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
    ],
  },
  {
    id: "05",
    name: "Intersection",
    width: 5,
    height: 5,
    tiles: gridFromRows([
      "#####",
      "#...#",
      "#.#.#",
      "#..##",
      "#####",
    ]),
    sockets: [
      { x: 3, y: 2, glyph: GLYPHS.CROSS, box: SOCKET_BOXES.ANY },
    ],
    blocks: [
      { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 1, y: 2, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      { x: 1, y: 3, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
    ],
  },
  {
    id: "06",
    name: "Dual Lock",
    width: 6,
    height: 5,
    tiles: gridFromRows([
      "######",
      "#....#",
      "#.##.#",
      "#....#",
      "######",
    ]),
    sockets: [
      { x: 4, y: 1, glyph: GLYPHS.HLINE, box: SOCKET_BOXES.ANY },
      { x: 2, y: 3, glyph: GLYPHS.VLINE, box: SOCKET_BOXES.SHARP },
    ],
    blocks: [
      { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 1, y: 2, box: BOXES.SHARP, glyph: GLYPHS.DOT },
      { x: 1, y: 3, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      { x: 4, y: 3, box: BOXES.SHARP, glyph: GLYPHS.DOT },
    ],
  },
];

export function cloneLevels(levels = DEFAULT_LEVELS) {
  return levels.map((lvl, i) => normalizeLevel(lvl, i));
}
