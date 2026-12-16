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

export const MIN_ROOM_SIZE = 1;
export const MAX_ROOM_SIZE = 12;

/**
 * Create a blank room: all floor, no walls. The board's edge already stops blocks.
 */
export function createEmptyLevel(width = 5, height = 5, id = "01", name = "Untitled Room") {
  const w = Math.max(MIN_ROOM_SIZE, Math.min(MAX_ROOM_SIZE, Math.floor(width)));
  const h = Math.max(MIN_ROOM_SIZE, Math.min(MAX_ROOM_SIZE, Math.floor(height)));
  const tiles = Array.from({ length: h }, () => Array.from({ length: w }, () => TILES.FLOOR));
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

/** Whether every tile on the room's outer ring is a wall. */
export function hasWallBorder(level) {
  const { width: w, height: h, tiles } = level;
  if (w < 3 || h < 3) return false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (edge && tiles[y][x] !== TILES.WALL) return false;
    }
  }
  return true;
}

/**
 * Return a resized copy of a room. Rooms grow and shrink from the right and
 * bottom, and every new cell is plain floor. A room with a full wall border is
 * the exception: its border travels with the resize so it stays closed.
 * Blocks or sockets that fall outside the room or onto a wall are dropped.
 */
export function resizeLevel(level, newWidth, newHeight) {
  const oldW = level.width;
  const oldH = level.height;
  const newW = Math.max(MIN_ROOM_SIZE, Math.floor(newWidth));
  const newH = Math.max(MIN_ROOM_SIZE, Math.floor(newHeight));
  if (!hasWallBorder(level) || newW < 3 || newH < 3) return resizePlain(level, newW, newH);

  // Map a new coordinate to the old coordinate it inherits from, or null for a fresh cell.
  const srcCoord = (n, oldSize, newSize) => {
    if (n === newSize - 1) return oldSize - 1; // far edge follows the old far edge
    if (n < oldSize - 1) return n; // unchanged interior / near edge
    return null; // newly exposed cell
  };
  // Map an old coordinate to its new position, or null if it no longer fits.
  const dstCoord = (o, oldSize, newSize) => {
    if (o === oldSize - 1) return newSize - 1;
    if (o < newSize - 1) return o;
    return null;
  };

  const tiles = Array.from({ length: newH }, (_, y) =>
    Array.from({ length: newW }, (_, x) => {
      const sx = srcCoord(x, oldW, newW);
      const sy = srcCoord(y, oldH, newH);
      if (sx !== null && sy !== null) return level.tiles[sy][sx];
      // Fresh cell: extend the edge row/column it sits on, otherwise open floor.
      if (sy !== null && (sy === 0 || sy === oldH - 1)) return level.tiles[sy][oldW - 1];
      if (sx !== null && (sx === 0 || sx === oldW - 1)) return level.tiles[oldH - 1][sx];
      return TILES.FLOOR;
    })
  );

  const relocate = (items) => {
    const seen = new Set();
    const out = [];
    for (const item of items) {
      const x = dstCoord(item.x, oldW, newW);
      const y = dstCoord(item.y, oldH, newH);
      if (x === null || y === null || tiles[y][x] !== TILES.FLOOR) continue;
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...item, x, y });
    }
    return out;
  };

  return {
    ...level,
    width: newW,
    height: newH,
    tiles,
    sockets: relocate(level.sockets),
    blocks: relocate(level.blocks),
  };
}

/**
 * Pick the lowest two-digit room id ("01", "02", ...) not already used.
 */
function resizePlain(level, newW, newH) {
  const tiles = Array.from({ length: newH }, (_, y) =>
    Array.from({ length: newW }, (_, x) => (y < level.height && x < level.width ? level.tiles[y][x] : TILES.FLOOR)),
  );
  const keep = (items) => items.filter((it) => it.x < newW && it.y < newH && tiles[it.y][it.x] === TILES.FLOOR);
  return {
    ...level,
    width: newW,
    height: newH,
    tiles,
    sockets: keep(level.sockets).map((s) => ({ ...s })),
    blocks: keep(level.blocks).map((b) => ({ ...b })),
  };
}

export function nextFreeRoomId(rooms) {
  const used = new Set(rooms.map((r) => String(r.id)));
  for (let n = 1; ; n++) {
    const id = String(n).padStart(2, "0");
    if (!used.has(id)) return id;
  }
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
