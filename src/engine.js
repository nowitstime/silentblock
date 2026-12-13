import { BOXES, DIRECTIONS, DIRECTION_ORDER, SOCKET_BOXES, TILES } from "./constants.js";
import { DEFAULT_RECIPES, matchRecipe } from "./recipes.js";

/**
 * Create a fresh runtime state from a structured level definition.
 */
export function createInitialState(level) {
  let nextBlockId = 1;
  const tiles = level.tiles.map((row) => row.slice());
  const sockets = level.sockets.map((socket) => ({
    x: socket.x,
    y: socket.y,
    glyph: socket.glyph,
    box: socket.box || SOCKET_BOXES.ANY,
  }));
  const blocks = level.blocks.map((block) => ({
    id: nextBlockId++,
    x: block.x,
    y: block.y,
    box: block.box,
    glyph: block.glyph,
  }));

  return {
    width: level.width,
    height: level.height,
    tiles,
    sockets,
    blocks,
    nextBlockId,
  };
}

/**
 * Deep-clone runtime board state (for unlimited undo snapshots).
 */
export function cloneState(state) {
  return {
    width: state.width,
    height: state.height,
    tiles: state.tiles.map((row) => row.slice()),
    sockets: state.sockets.map((socket) => ({ ...socket })),
    blocks: state.blocks.map((block) => ({ ...block })),
    nextBlockId: state.nextBlockId,
  };
}

/**
 * Canonical string key for board states (ignores block IDs for BFS deduplication).
 */
export function serializeStateKey(state) {
  const parts = state.blocks.map((b) => `${b.y},${b.x},${b.box},${b.glyph}`);
  parts.sort();
  return parts.join("|");
}

/**
 * Check whether a single socket is satisfied by a resting block.
 */
export function isSocketSatisfied(socket, block) {
  if (!block) return false;
  if (block.glyph !== socket.glyph) return false;
  const requiredBox = socket.box || SOCKET_BOXES.ANY;
  return requiredBox === SOCKET_BOXES.ANY || block.box === requiredBox;
}

/**
 * Check whether every socket on the board has a matching block resting on it.
 * Extra unused blocks elsewhere on the board are allowed.
 */
export function checkWin(state) {
  if (!state.sockets || state.sockets.length === 0) return false;

  // Boards hold few blocks and sockets, so a direct scan beats building a lookup map,
  // and this runs once per solver step.
  const { blocks } = state;
  for (const socket of state.sockets) {
    let resting = null;
    for (const block of blocks) {
      if (block.x === socket.x && block.y === socket.y) {
        resting = block;
        break;
      }
    }
    if (!isSocketSatisfied(socket, resting)) {
      return false;
    }
  }
  return true;
}

const sweepCache = new Map();

/**
 * Front-to-back visit order for one swipe. Cached per board size and direction
 * because the solver calls `step` many thousands of times on the same board.
 */
function getSweepCoordinates(width, height, directionName) {
  const cacheKey = `${width}x${height}:${directionName}`;
  let coords = sweepCache.get(cacheKey);
  if (!coords) {
    coords = buildSweepCoordinates(width, height, directionName);
    sweepCache.set(cacheKey, coords);
  }
  return coords;
}

function buildSweepCoordinates(width, height, directionName) {
  const coords = [];
  if (directionName === "right") {
    for (let y = 0; y < height; y++) {
      for (let x = width - 1; x >= 0; x--) coords.push([x, y]);
    }
  } else if (directionName === "left") {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) coords.push([x, y]);
    }
  } else if (directionName === "down") {
    for (let x = 0; x < width; x++) {
      for (let y = height - 1; y >= 0; y--) coords.push([x, y]);
    }
  } else if (directionName === "up") {
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) coords.push([x, y]);
    }
  }
  return coords;
}

/**
 * Pure, deterministic front-to-back board resolution for one swipe.
 * Does not mutate `state`.
 */
export function step(state, directionName, options = {}) {
  const dir = DIRECTIONS[directionName];
  if (!dir) {
    throw new Error(`Unknown direction: ${directionName}`);
  }

  const recipes = options.recipes ?? DEFAULT_RECIPES;
  const allowChainMerge = options.allowChainMerge ?? false;
  const sharpSteps = options.sharpSteps ?? 1;
  const inheritBox = options.inheritBox ?? "moving";
  const { width, height, tiles } = state;

  const grid = Array.from({ length: height }, () => Array(width).fill(null));
  for (const b of state.blocks) {
    grid[b.y][b.x] = { ...b };
  }

  let nextBlockId = state.nextBlockId;
  const mergedThisTurn = new Set();
  const events = [];
  let moved = false;

  const coords = getSweepCoordinates(width, height, directionName);

  for (const [x, y] of coords) {
    const block = grid[y][x];
    if (!block) continue;

    const maxSteps = block.box === BOXES.SHARP ? sharpSteps : Infinity;
    let cx = x;
    let cy = y;
    let steps = 0;
    let didMerge = false;

    while (steps < maxSteps) {
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;

      if (nx < 0 || nx >= width || ny < 0 || ny >= height) break;
      if (tiles[ny][nx] !== TILES.FLOOR) break;

      const occupant = grid[ny][nx];
      if (!occupant) {
        cx = nx;
        cy = ny;
        steps += 1;
        continue;
      }

      const targetLocked = !allowChainMerge && mergedThisTurn.has(occupant.id);
      if (!targetLocked) {
        const match = matchRecipe(recipes, {
          movingGlyph: block.glyph,
          targetGlyph: occupant.glyph,
          movingBox: block.box,
          targetBox: occupant.box,
          direction: directionName,
          axis: dir.axis,
          inheritBox,
        });

        if (match) {
          grid[y][x] = null;
          const mergedBlock = {
            id: nextBlockId++,
            x: nx,
            y: ny,
            box: match.resultBox,
            glyph: match.resultGlyph,
          };
          grid[ny][nx] = mergedBlock;
          mergedThisTurn.add(mergedBlock.id);
          events.push({
            type: "merge",
            movingId: block.id,
            targetId: occupant.id,
            resultId: mergedBlock.id,
            movingBox: block.box,
            movingGlyph: block.glyph,
            targetBox: occupant.box,
            targetGlyph: occupant.glyph,
            resultBox: mergedBlock.box,
            resultGlyph: mergedBlock.glyph,
            fromX: x,
            fromY: y,
            toX: nx,
            toY: ny,
          });
          moved = true;
          didMerge = true;
        }
      }
      break;
    }

    if (!didMerge && (cx !== x || cy !== y)) {
      grid[y][x] = null;
      block.x = cx;
      block.y = cy;
      grid[cy][cx] = block;
      events.push({
        type: "move",
        blockId: block.id,
        box: block.box,
        glyph: block.glyph,
        fromX: x,
        fromY: y,
        toX: cx,
        toY: cy,
      });
      moved = true;
    }
  }

  const nextBlocks = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y][x]) nextBlocks.push(grid[y][x]);
    }
  }

  const nextState = {
    width,
    height,
    tiles: state.tiles,
    sockets: state.sockets,
    blocks: nextBlocks,
    nextBlockId,
  };

  return {
    state: nextState,
    moved,
    won: checkWin(nextState),
    events,
  };
}

/**
 * Pure deadlock detector (silent in v1; ready for optional v3 feedback).
 */
export function isDeadlocked(state, options = {}) {
  for (const dir of DIRECTION_ORDER) {
    if (step(state, dir, options).moved) {
      return false;
    }
  }
  return true;
}
