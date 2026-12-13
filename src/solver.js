import { DIRECTION_ORDER } from "./constants.js";
import { checkWin, createInitialState, serializeStateKey, step } from "./engine.js";
import { DEFAULT_RECIPES } from "./recipes.js";

/**
 * Capped Breadth-First Search solver for Silentblock rooms.
 * Finds the shortest legal move sequence satisfying all sockets.
 */
export function solveLevel(level, options = {}) {
  const maxStates = options.maxStates ?? 15000;
  const maxDepth = options.maxDepth ?? 25;
  const stepOptions = {
    recipes: options.recipes ?? DEFAULT_RECIPES,
    allowChainMerge: options.allowChainMerge ?? false,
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

  const visited = new Set([serializeStateKey(initialState)]);
  const queue = [{ state: initialState, moves: [] }];
  let head = 0;
  let hitLimit = false;

  while (head < queue.length) {
    const current = queue[head++];
    if (current.moves.length >= maxDepth) {
      hitLimit = true;
      continue;
    }

    for (const dir of DIRECTION_ORDER) {
      const result = step(current.state, dir, stepOptions);
      if (!result.moved) continue;

      const nextMoves = current.moves.concat(dir);
      if (result.won) {
        return {
          status: "solvable",
          solvable: true,
          minMoves: nextMoves.length,
          moves: nextMoves,
          statesExplored: visited.size + 1,
        };
      }

      const key = serializeStateKey(result.state);
      if (visited.has(key)) continue;

      if (visited.size >= maxStates) {
        hitLimit = true;
        break;
      }

      visited.add(key);
      queue.push({ state: result.state, moves: nextMoves });
    }

    if (hitLimit && visited.size >= maxStates) break;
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
