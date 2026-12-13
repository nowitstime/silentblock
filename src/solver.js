import { DIRECTION_ORDER } from "./constants.js";
import { checkWin, createInitialState, step } from "./engine.js";
import { DEFAULT_RECIPES } from "./recipes.js";

export const DEFAULT_SOLVER_LIMITS = Object.freeze({ maxStates: 15000, maxDepth: 25 });

/**
 * Compact board codec used only inside the solver.
 *
 * A board is stored as a string of two UTF-16 code units per block:
 * the cell index (y * width + x) and a small id for the block's (box, glyph) pair.
 * Blocks are kept in cell order, so equal boards always give equal keys (block ids are
 * ignored, same as `serializeStateKey`). The key is both the dedup key and the
 * stored state, so the search never keeps full state objects or move lists per node.
 */
function createCodec(width) {
  const typeIds = new Map(); // box -> (glyph -> type id)
  const types = [];

  function typeId(box, glyph) {
    let byGlyph = typeIds.get(box);
    if (!byGlyph) {
      byGlyph = new Map();
      typeIds.set(box, byGlyph);
    }
    let id = byGlyph.get(glyph);
    if (id === undefined) {
      id = types.length;
      types.push({ box, glyph });
      byGlyph.set(glyph, id);
    }
    return id;
  }

  function encode(blocks) {
    const cells = blocks.map((b) => [b.y * width + b.x, typeId(b.box, b.glyph)]);
    cells.sort((a, b) => a[0] - b[0]);
    let key = "";
    for (const [cell, type] of cells) key += String.fromCharCode(cell, type);
    return key;
  }

  // `step` returns blocks in row-major (cell) order already, so no sort is needed.
  function encodeOrdered(blocks) {
    let key = "";
    for (const b of blocks) key += String.fromCharCode(b.y * width + b.x, typeId(b.box, b.glyph));
    return key;
  }

  function decodeInto(base, key) {
    const blocks = [];
    for (let i = 0; i < key.length; i += 2) {
      const cell = key.charCodeAt(i);
      const type = types[key.charCodeAt(i + 1)];
      blocks.push({
        id: blocks.length + 1,
        x: cell % width,
        y: Math.floor(cell / width),
        box: type.box,
        glyph: type.glyph,
      });
    }
    return {
      width: base.width,
      height: base.height,
      tiles: base.tiles,
      sockets: base.sockets,
      blocks,
      nextBlockId: blocks.length + 1,
    };
  }

  return { encode, encodeOrdered, decodeInto };
}

function rebuildMoves(parents, moveDirs, index) {
  const moves = [];
  for (let i = index; i > 0; i = parents[i]) moves.push(DIRECTION_ORDER[moveDirs[i]]);
  return moves.reverse();
}

/**
 * Capped Breadth-First Search solver for Silentblock rooms.
 * Finds the shortest legal move sequence satisfying all sockets.
 *
 * Options:
 * - maxStates, maxDepth: search caps (defaults in DEFAULT_SOLVER_LIMITS)
 * - recipes, allowChainMerge: forwarded to `step`, so custom rules are searched too
 * - onProgress({ statesExplored, depth }): called about every `progressEvery` states
 * - shouldCancel(): return true to stop; the result then has status "cancelled"
 */
export function solveLevel(level, options = {}) {
  const maxStates = options.maxStates ?? DEFAULT_SOLVER_LIMITS.maxStates;
  const maxDepth = options.maxDepth ?? DEFAULT_SOLVER_LIMITS.maxDepth;
  const onProgress = options.onProgress;
  const shouldCancel = options.shouldCancel;
  const progressEvery = options.progressEvery ?? 5000;
  const stepOptions = {
    recipes: options.recipes ?? DEFAULT_RECIPES,
    allowChainMerge: options.allowChainMerge ?? false,
    sharpSteps: options.sharpSteps ?? 1,
    inheritBox: options.inheritBox ?? "moving",
  };

  if (!level.sockets || level.sockets.length === 0) {
    return {
      status: "no_sockets",
      solvable: false,
      minMoves: null,
      moves: [],
      statesExplored: 0,
    };
  }

  const initialState = createInitialState(level);
  if (checkWin(initialState)) {
    return {
      status: "already_solved",
      solvable: true,
      minMoves: 0,
      moves: [],
      statesExplored: 1,
    };
  }

  const codec = createCodec(initialState.width);

  // Node i of the search: keys[i] is its board, parents[i] / moveDirs[i] say how we got there.
  // The arrays double as the BFS queue (nodes are appended in BFS order).
  const keys = [codec.encode(initialState.blocks)];
  const parents = [-1];
  const moveDirs = [-1];
  const depths = [0];
  const visited = new Set(keys);

  let head = 0;
  let hitLimit = false;
  let nextProgress = progressEvery;

  search: while (head < keys.length) {
    const index = head++;
    const depth = depths[index];
    if (depth >= maxDepth) {
      hitLimit = true;
      continue;
    }

    if (index >= nextProgress) {
      nextProgress += progressEvery;
      if (shouldCancel?.()) {
        return {
          status: "cancelled",
          solvable: null,
          minMoves: null,
          moves: [],
          statesExplored: visited.size,
        };
      }
      onProgress?.({ statesExplored: visited.size, depth });
    }

    const state = codec.decodeInto(initialState, keys[index]);

    for (let d = 0; d < DIRECTION_ORDER.length; d++) {
      const result = step(state, DIRECTION_ORDER[d], stepOptions);
      if (!result.moved) continue;

      if (result.won) {
        const moves = rebuildMoves(parents, moveDirs, index);
        moves.push(DIRECTION_ORDER[d]);
        return {
          status: "solvable",
          solvable: true,
          minMoves: moves.length,
          moves,
          statesExplored: visited.size + 1,
        };
      }

      const key = codec.encodeOrdered(result.state.blocks);
      if (visited.has(key)) continue;

      if (visited.size >= maxStates) {
        hitLimit = true;
        break search;
      }

      visited.add(key);
      keys.push(key);
      parents.push(index);
      moveDirs.push(d);
      depths.push(depth + 1);
    }
  }

  if (hitLimit) {
    return {
      status: "limit_reached",
      solvable: null,
      minMoves: null,
      moves: [],
      statesExplored: visited.size,
      maxStates,
      maxDepth,
    };
  }

  return {
    status: "unsolvable",
    solvable: false,
    minMoves: null,
    moves: [],
    statesExplored: visited.size,
  };
}

/**
 * Estimate how often random swipes clear a room (a rough "too easy?" signal).
 * Uses a seeded PRNG so results are stable between runs.
 */
export function randomWinRate(level, options = {}) {
  const trials = options.trials ?? 200;
  const maxMoves = options.maxMoves ?? 30;
  const stepOptions = {
    recipes: options.recipes ?? DEFAULT_RECIPES,
    allowChainMerge: options.allowChainMerge ?? false,
    sharpSteps: options.sharpSteps ?? 1,
    inheritBox: options.inheritBox ?? "moving",
  };
  if (!level.sockets || level.sockets.length === 0) return 0;

  let seed = options.seed ?? 1;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const initial = createInitialState(level);
  if (checkWin(initial)) return 1;

  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let state = initial;
    for (let m = 0; m < maxMoves; m++) {
      const dir = DIRECTION_ORDER[Math.floor(rand() * 4)];
      const result = step(state, dir, stepOptions);
      if (!result.moved) continue;
      state = result.state;
      if (result.won) {
        wins += 1;
        break;
      }
    }
  }
  return wins / trials;
}

/** Caps for a full analysis. It explores every reachable board, so it needs more room than a solve. */
export const ANALYSIS_LIMITS = Object.freeze({ maxStates: 200000 });

function toStepOpts(options) {
  return {
    recipes: options.recipes ?? DEFAULT_RECIPES,
    allowChainMerge: options.allowChainMerge ?? false,
    sharpSteps: options.sharpSteps ?? 1,
    inheritBox: options.inheritBox ?? "moving",
  };
}

/**
 * Explore every board reachable from the start (up to `maxStates`) and measure
 * how the room plays, not just whether it can be solved.
 *
 * Result: everything `solveLevel` returns (status, solvable, minMoves, moves,
 * statesExplored) plus `stats`:
 * - shortestSolutions: number of distinct move sequences of length minMoves
 * - deadEndRate: share of reachable unsolved boards from which a win is no longer possible
 * - deadEnds, reachable: the counts behind deadEndRate
 * - firstMoves: { up, down, left, right } -> "win" | "dead" | "blocked" (no movement)
 * - fanOut: how many of the 4 first moves can still lead to a win
 * - randomWinRate: share of random 30-swipe runs that clear the room
 * - complete: false when the state cap was hit; then the dead-end and fan-out
 *   numbers are null because some boards were never seen
 *
 * Options: maxStates, rule options (recipes, allowChainMerge, sharpSteps, inheritBox),
 * onProgress({ statesExplored, depth }), shouldCancel(), progressEvery, randomTrials.
 */
export function analyzeLevel(level, options = {}) {
  const maxStates = options.maxStates ?? ANALYSIS_LIMITS.maxStates;
  const onProgress = options.onProgress;
  const shouldCancel = options.shouldCancel;
  const progressEvery = options.progressEvery ?? 5000;
  const stepOptions = toStepOpts(options);

  const emptyStats = (extra = {}) => ({
    shortestSolutions: 0,
    deadEndRate: null,
    deadEnds: null,
    reachable: 0,
    firstMoves: null,
    fanOut: null,
    randomWinRate: 0,
    complete: true,
    ...extra,
  });

  if (!level.sockets || level.sockets.length === 0) {
    return { status: "no_sockets", solvable: false, minMoves: null, moves: [], statesExplored: 0, stats: emptyStats() };
  }
  const initialState = createInitialState(level);
  if (checkWin(initialState)) {
    return {
      status: "already_solved",
      solvable: true,
      minMoves: 0,
      moves: [],
      statesExplored: 1,
      stats: emptyStats({ shortestSolutions: 1, reachable: 1, randomWinRate: 1 }),
    };
  }

  const codec = createCodec(initialState.width);
  const DIRS = DIRECTION_ORDER.length;

  // Node arrays, appended in BFS order (so depth never decreases with the index).
  const keys = [codec.encode(initialState.blocks)];
  const depths = [0];
  const parents = [-1];
  const moveDirs = [-1];
  const wins = [0];
  const children = []; // DIRS entries per expanded node: child index, or -1 when the swipe moves nothing
  const indexOf = new Map([[keys[0], 0]]);

  let head = 0;
  let capped = false;
  let capDepth = Infinity;
  let nextProgress = progressEvery;

  search: while (head < keys.length) {
    const index = head++;
    const depth = depths[index];
    if (wins[index]) {
      for (let d = 0; d < DIRS; d++) children.push(-1);
      continue;
    }
    if (index >= nextProgress) {
      nextProgress += progressEvery;
      if (shouldCancel?.()) {
        return { status: "cancelled", solvable: null, minMoves: null, moves: [], statesExplored: keys.length, stats: null };
      }
      onProgress?.({ statesExplored: keys.length, depth });
    }

    const state = codec.decodeInto(initialState, keys[index]);
    for (let d = 0; d < DIRS; d++) {
      const result = step(state, DIRECTION_ORDER[d], stepOptions);
      if (!result.moved) {
        children.push(-1);
        continue;
      }
      const key = codec.encodeOrdered(result.state.blocks);
      let child = indexOf.get(key);
      if (child === undefined) {
        if (keys.length >= maxStates) {
          capped = true;
          capDepth = depth;
          // Leave this node half-expanded; it is treated as unexplored below.
          children.length = index * DIRS;
          head = index;
          break search;
        }
        child = keys.length;
        indexOf.set(key, child);
        keys.push(key);
        depths.push(depth + 1);
        parents.push(index);
        moveDirs.push(d);
        wins.push(result.won ? 1 : 0);
      }
      children.push(child);
    }
  }

  const total = keys.length;
  const expanded = capped ? head : total; // nodes [0, expanded) have all their edges recorded

  // Shortest solution length and one example path.
  let minMoves = null;
  let firstWin = -1;
  for (let i = 0; i < total; i++) {
    if (wins[i] && (minMoves === null || depths[i] < minMoves)) {
      minMoves = depths[i];
      firstWin = i;
    }
  }
  const moves = firstWin >= 0 ? rebuildMoves(parents, moveDirs, firstWin) : [];
  // With a capped search the shortest-path numbers are exact only if every board
  // closer than the win was fully expanded.
  const shortestExact = minMoves !== null && (!capped || capDepth >= minMoves);

  // Count distinct shortest move sequences (paths along increasing BFS depth).
  let shortestSolutions = null;
  if (shortestExact) {
    const ways = new Float64Array(total);
    ways[0] = 1;
    for (let i = 0; i < expanded; i++) {
      if (!ways[i] || wins[i] || depths[i] >= minMoves) continue;
      for (let d = 0; d < DIRS; d++) {
        const c = children[i * DIRS + d];
        if (c >= 0 && depths[c] === depths[i] + 1) ways[c] += ways[i];
      }
    }
    shortestSolutions = 0;
    for (let i = 0; i < total; i++) if (wins[i] && depths[i] === minMoves) shortestSolutions += ways[i];
  }

  // Which boards can still reach a win: walk the reversed edges back from every win.
  const canWin = new Uint8Array(total);
  {
    const inCount = new Int32Array(total + 1);
    for (let i = 0; i < expanded * DIRS; i++) if (children[i] >= 0) inCount[children[i] + 1]++;
    for (let i = 0; i < total; i++) inCount[i + 1] += inCount[i];
    const fill = inCount.slice(0, total);
    const from = new Int32Array(inCount[total]);
    for (let i = 0; i < expanded; i++) {
      for (let d = 0; d < DIRS; d++) {
        const c = children[i * DIRS + d];
        if (c >= 0) from[fill[c]++] = i;
      }
    }
    const queue = [];
    for (let i = 0; i < total; i++) if (wins[i]) { canWin[i] = 1; queue.push(i); }
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q];
      for (let k = inCount[c]; k < inCount[c + 1]; k++) {
        const p = from[k];
        if (!canWin[p]) { canWin[p] = 1; queue.push(p); }
      }
    }
  }

  let deadEnds = null;
  let deadEndRate = null;
  let firstMoves = null;
  let fanOut = null;
  let nonWin = 0;
  for (let i = 0; i < total; i++) if (!wins[i]) nonWin++;
  if (!capped) {
    deadEnds = 0;
    for (let i = 0; i < total; i++) if (!wins[i] && !canWin[i]) deadEnds++;
    deadEndRate = nonWin ? deadEnds / nonWin : 0;
    firstMoves = {};
    fanOut = 0;
    for (let d = 0; d < DIRS; d++) {
      const c = children[d];
      const verdict = c < 0 ? "blocked" : canWin[c] ? "win" : "dead";
      firstMoves[DIRECTION_ORDER[d]] = verdict;
      if (verdict === "win") fanOut++;
    }
  }

  const stats = {
    shortestSolutions,
    deadEndRate,
    deadEnds,
    reachable: nonWin,
    firstMoves,
    fanOut,
    randomWinRate: randomWinRate(level, { ...stepOptions, trials: options.randomTrials ?? 200 }),
    complete: !capped,
  };

  let status;
  if (minMoves !== null && shortestExact) status = "solvable";
  else if (minMoves !== null) status = "solvable"; // a win exists; it may not be the shortest
  else status = capped ? "limit_reached" : "unsolvable";

  return {
    status,
    solvable: minMoves !== null ? true : capped ? null : false,
    minMoves: shortestExact ? minMoves : null,
    moves,
    statesExplored: total,
    maxStates,
    stats,
  };
}
