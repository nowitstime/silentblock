import { rateChallenge } from "./challenge.js";
import { BOXES, DIRECTIONS, DIRECTION_ORDER, TILES } from "./constants.js";
import { checkWin, createInitialState, isSocketSatisfied, serializeStateKey, step } from "./engine.js";
import { findIdeas } from "./ideas.js";
import { DEFAULT_RECIPES, matchRecipe } from "./recipes.js";
import { analyzeLevel } from "./solver.js";

const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

/** Swipe-by-swipe moves: ids that `detectMoves` can report. */
export const SWIPE_MOVES = Object.freeze([
  "split", "line-up", "double-stop", "backstop", "pin", "out-of-step", "shield",
  "merge-stop", "merge-home", "double-merge", "shape-pick", "build-up", "carry", "hold", "give-up",
]);
/** Moves about more than one swipe, found by `studyLevel`. */
export const PATH_MOVES = Object.freeze(["there-and-back", "helper"]);

function mergeAlong(a, b, axis, options) {
  for (const [direction, d] of Object.entries(DIRECTIONS)) {
    if (d.axis !== axis) continue;
    for (const [m, t] of [[a, b], [b, a]]) {
      const hit = matchRecipe(options.recipes, {
        movingGlyph: m.glyph, targetGlyph: t.glyph, movingBox: m.box, targetBox: t.box,
        direction, axis, inheritBox: options.inheritBox,
      });
      if (hit) return true;
    }
  }
  return false;
}

/**
 * Name the moves (see the book of moves) that one swipe makes.
 * `before` is the board, `result` what `step(before, direction, options)` returned.
 * `startGlyphs` holds the symbols the level starts with, so merged blocks can be told apart.
 */
export function detectMoves(before, direction, result, options, startGlyphs = new Set()) {
  const found = new Set();
  const dir = DIRECTIONS[direction];
  const { width, height, tiles, sockets } = before;
  const vertical = dir.axis === "vertical";
  const across = vertical ? "y" : "x"; // blocks sharing this coordinate sit side by side for this swipe
  const along = vertical ? "x" : "y"; // blocks sharing this one are in the same lane
  const solid = (x, y) => x < 0 || y < 0 || x >= width || y >= height || tiles[y][x] !== TILES.FLOOR;
  const after = result.state.blocks;
  const afterById = new Map(after.map((b) => [b.id, b]));
  const afterAt = new Map(after.map((b) => [b.y * width + b.x, b]));
  const moved = new Map();
  const merges = [];
  for (const e of result.events) {
    if (e.type === "merge") merges.push(e);
    else moved.set(e.blockId, Math.abs(e.toX - e.fromX) + Math.abs(e.toY - e.fromY));
  }

  // Blocks that are still themselves after the swipe, and what stopped each one.
  const kept = [];
  for (const b of before.blocks) {
    const end = afterById.get(b.id);
    if (!end) continue;
    const nx = end.x + dir.dx;
    const ny = end.y + dir.dy;
    const stopper = solid(nx, ny) ? null : afterAt.get(ny * width + nx);
    kept.push({ b, end, dist: moved.get(b.id) ?? 0, stop: solid(nx, ny) ? "wall" : stopper ? "block" : "step", stopper });
  }

  for (const k of kept) {
    if (k.stop === "block" && k.dist > 0) {
      if (moved.has(k.stopper.id)) {
        const front = kept.find((o) => o.b.id === k.stopper.id);
        if (front?.stop === "wall") found.add("double-stop");
      } else if (before.blocks.some((o) => o.id === k.stopper.id)) {
        found.add("backstop");
      }
    }
    if (k.dist > 0 && !startGlyphs.has(k.b.glyph)) found.add("carry");
    const goal = sockets.find((s) => s.x === k.b.x && s.y === k.b.y);
    if (goal && isSocketSatisfied(goal, k.b)) {
      if (k.dist > 0) found.add("give-up");
      else found.add("hold");
    }
  }

  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      const p = kept[i];
      const q = kept[j];
      const sameLane = p.b[along] === q.b[along];
      if (sameLane) {
        // Would-be partners swiped along their own lane, kept apart by a wall between them.
        if (mergeAlong(p.b, q.b, dir.axis, options)) {
          const lo = Math.min(p.b[across], q.b[across]);
          const hi = Math.max(p.b[across], q.b[across]);
          for (let c = lo + 1; c < hi; c++) {
            if (vertical ? solid(p.b.x, c) : solid(c, p.b.y)) { found.add("shield"); break; }
          }
        }
        continue;
      }
      const wasLevel = p.b[across] === q.b[across];
      const isLevel = p.end[across] === q.end[across];
      const partners = mergeAlong(p.b, q.b, vertical ? "horizontal" : "vertical", options);
      if (p.b.box === q.b.box && wasLevel && !isLevel) found.add("split");
      if (partners && !wasLevel && isLevel) found.add("line-up");
      if (partners && (p.dist === 0) !== (q.dist === 0)) {
        const still = p.dist === 0 ? p : q;
        if (still.stop === "wall") found.add("pin");
      }
      if (p.b.box !== q.b.box) {
        const [sharp, round] = p.b.box === BOXES.SHARP ? [p, q] : [q, p];
        if (sharp.dist > 0 && sharp.stop === "step" && round.dist > sharp.dist) found.add("out-of-step");
      }
    }
  }

  for (const m of merges) {
    const nx = m.toX + dir.dx;
    const ny = m.toY + dir.dy;
    if (!solid(nx, ny) && !afterAt.has(ny * width + nx)) found.add("merge-stop");
    const goal = sockets.find((s) => s.x === m.toX && s.y === m.toY);
    if (goal && isSocketSatisfied(goal, { glyph: m.resultGlyph, box: m.resultBox })) found.add("merge-home");
    if (m.movingBox !== m.targetBox) found.add("shape-pick");
    if (!startGlyphs.has(m.movingGlyph) || !startGlyphs.has(m.targetGlyph)) found.add("build-up");
  }
  if (merges.length > 1) found.add("double-merge");
  return found;
}

export const STUDY_LIMIT = 40000;

/**
 * Study which moves a level tests.
 *
 * - `used`: moves made in the given shortest solution
 * - `needed`: moves with no way around them. Each is checked by searching the level again
 *   with every swipe that makes the move forbidden: if no win is left, the move is needed.
 *   null when the level has more than `maxStates` boards.
 * - `steps`: per swipe of the solution, the moves it makes
 * - `wrongMerges`: true when some merge turns a winnable board into a lost one (null as above)
 */
export function studyLevel(level, moves, options = {}) {
  const maxStates = options.maxStates ?? STUDY_LIMIT;
  const start = createInitialState(level);
  const startGlyphs = new Set(start.blocks.map((b) => b.glyph));
  const steps = [];
  const used = new Set();
  let state = start;
  const mergedIds = new Set();
  let previous = null;
  for (const direction of moves) {
    const result = step(state, direction, options);
    const found = detectMoves(state, direction, result, options, startGlyphs);
    if (previous === OPPOSITE[direction]) found.add("there-and-back");
    for (const e of result.events) {
      if (e.type === "merge") mergedIds.add(e.movingId).add(e.targetId);
    }
    for (const id of found) used.add(id);
    steps.push({ direction, moves: [...found], merges: result.events.filter((e) => e.type === "merge").length });
    state = result.state;
    previous = direction;
  }

  // Every reachable board, with the moves each swipe makes as a bitmask.
  const bit = new Map(SWIPE_MOVES.map((id, i) => [id, 1 << i]));
  const boards = [start];
  const index = new Map([[serializeStateKey(start), 0]]);
  const wins = [checkWin(start)];
  const edges = []; // 4 per board: child index or -1
  const masks = [];
  const merging = [];
  let complete = true;
  for (let i = 0; i < boards.length && complete; i++) {
    for (const direction of DIRECTION_ORDER) {
      const result = wins[i] ? null : step(boards[i], direction, options);
      if (!result?.moved) {
        edges.push(-1);
        masks.push(0);
        merging.push(false);
        continue;
      }
      const key = serializeStateKey(result.state);
      let child = index.get(key);
      if (child === undefined) {
        if (boards.length >= maxStates) { complete = false; break; }
        child = boards.length;
        index.set(key, child);
        boards.push(result.state);
        wins.push(result.won);
      }
      let mask = 0;
      for (const id of detectMoves(boards[i], direction, result, options, startGlyphs)) mask |= bit.get(id);
      edges.push(child);
      masks.push(mask);
      merging.push(result.events.some((e) => e.type === "merge"));
    }
  }
  const usedList = [...used];
  if (!complete) return { used: usedList, needed: null, steps, wrongMerges: null };

  const winnableWithout = (forbidden) => {
    const seen = new Uint8Array(boards.length);
    const queue = [0];
    seen[0] = 1;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      if (wins[i]) return true;
      for (let d = 0; d < 4; d++) {
        const c = edges[i * 4 + d];
        if (c < 0 || seen[c] || masks[i * 4 + d] & forbidden) continue;
        seen[c] = 1;
        queue.push(c);
      }
    }
    return false;
  };
  const winnableWithoutTurningBack = () => {
    const seen = new Uint8Array(boards.length * 5);
    const queue = [[0, 4]];
    for (let q = 0; q < queue.length; q++) {
      const [i, last] = queue[q];
      if (wins[i]) return true;
      for (let d = 0; d < 4; d++) {
        const c = edges[i * 4 + d];
        if (c < 0 || seen[c * 5 + d]) continue;
        if (last < 4 && OPPOSITE[DIRECTION_ORDER[last]] === DIRECTION_ORDER[d]) continue;
        seen[c * 5 + d] = 1;
        queue.push([c, d]);
      }
    }
    return false;
  };

  const needed = SWIPE_MOVES.filter((id) => used.has(id) && !winnableWithout(bit.get(id)));
  if (used.has("there-and-back") && !winnableWithoutTurningBack()) needed.push("there-and-back");

  // A helper never merges and ends on no goal, yet the level can't be won once it is taken away.
  const helpers = start.blocks.filter((b) => {
    if (mergedIds.has(b.id)) return false;
    const end = state.blocks.find((o) => o.id === b.id);
    return end && !state.sockets.some((s) => s.x === end.x && s.y === end.y);
  });
  for (const h of helpers) {
    if (!winnable({ ...level, blocks: level.blocks.filter((b) => b.x !== h.x || b.y !== h.y) }, options, maxStates)) {
      usedList.push("helper");
      needed.push("helper");
      break;
    }
  }

  // Work back from the wins to find the boards that can still win.
  const parents = boards.map(() => []);
  edges.forEach((c, e) => { if (c >= 0) parents[c].push(e >> 2); });
  const alive = Uint8Array.from(wins, Number);
  const queue = [];
  wins.forEach((w, i) => { if (w) queue.push(i); });
  for (let q = 0; q < queue.length; q++) {
    for (const p of parents[queue[q]]) if (!alive[p]) { alive[p] = 1; queue.push(p); }
  }
  const wrongMerges = edges.some((c, e) => c >= 0 && merging[e] && alive[e >> 2] && !alive[c]);
  return { used: usedList, needed, steps, wrongMerges };
}

function winnable(level, options, maxStates) {
  const start = createInitialState(level);
  const seen = new Set([serializeStateKey(start)]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    for (const direction of DIRECTION_ORDER) {
      const result = step(queue[q], direction, options);
      if (!result.moved) continue;
      if (result.won) return true;
      const key = serializeStateKey(result.state);
      if (seen.has(key)) continue;
      if (seen.size >= maxStates) return true; // too big to tell: don't claim it is needed
      seen.add(key);
      queue.push(result.state);
    }
  }
  return false;
}

/** Full solver analysis plus, for solvable levels, `study` (see `studyLevel`), `ideas` (see `findIdeas`) and `challenge` (see `rateChallenge`). */
export function analyzeAndStudy(level, options = {}) {
  const result = analyzeLevel(level, options);
  if (result.status !== "solvable") return result;
  const rules = {
    recipes: options.recipes ?? DEFAULT_RECIPES,
    allowChainMerge: options.allowChainMerge ?? false,
    sharpSteps: options.sharpSteps ?? 1,
    inheritBox: options.inheritBox ?? "moving",
  };
  const study = studyLevel(level, result.moves, rules);
  return {
    ...result,
    study,
    ideas: study.needed ? findIdeas(level, result.moves, study, rules) : null,
    challenge: rateChallenge(level, result.moves, rules),
  };
}
