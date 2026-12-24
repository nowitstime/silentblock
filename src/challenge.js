import { BOXES, DIRECTION_ORDER, SOCKET_BOXES } from "./constants.js";
import { checkWin, createInitialState, step } from "./engine.js";

/**
 * How hard is a level to see? The number of swipes doesn't tell: going back and forth many times
 * is long but trivial. So this plays the level with simulated players who do what looks right.
 *
 * A player judges a board by how far it looks from done (`looksFrom`), thinks one or two swipes
 * ahead, avoids boards they have already seen, and starts over when stuck. The challenge is how
 * many more swipes they use than the solution needs: 0 when the obvious play works, and one
 * step up for every doubling. It is an estimate, not a measurement of people.
 */
export const CHALLENGE_LIMIT = 6000;
const PLAYERS = [
  { eye: "tiles", ahead: 1 },
  { eye: "mixed", ahead: 2 },
  { eye: "lanes", ahead: 2 },
  { eye: "tiles", ahead: 2 },
];
const RUNS = 15;
const GIVE_UP = 900;
const HOPELESS = 30; // looks this far off when no goal can be reached with the blocks that are left
const SEEN_PENALTY = 1.6;
const THINKING_COST = 0.35;

export const CHALLENGE_LEVELS = Object.freeze([
  { below: 1.5, label: "trivial" },
  { below: 3.5, label: "easy" },
  { below: 5.5, label: "medium" },
  { below: 7.5, label: "hard" },
  { below: Infinity, label: "very hard" },
]);
export const challengeLabel = (score) => CHALLENGE_LEVELS.find((c) => score < c.below).label;

/** Three ways of judging distance: counting tiles, counting lanes to change, or a bit of both. */
const EYES = {
  tiles: {
    travel: (dx, dy) => dx + dy,
    align: (off, gap) => off + (gap === 0 ? 1 : 0),
  },
  lanes: {
    travel: (dx, dy) => (dx ? 2 : 0) + (dy ? 2 : 0),
    align: (off, gap) => (off ? 3 : 0) + (gap === 0 ? 2 : 0),
  },
  mixed: {
    travel: (dx, dy) => 0.5 * (dx + dy) + (dx ? 1 : 0) + (dy ? 1 : 0),
    align: (off, gap) => off + (gap === 0 ? 1 : 0) + (off ? 1 : 0),
  },
};

/** Ways to have a block with this glyph: one that is there, or a merge of two others. */
function waysToHave(glyph, blocks, recipes, eye, depth) {
  const ways = [];
  blocks.forEach((b, i) => {
    if (b.glyph === glyph) ways.push({ mask: 1 << i, x: b.x, y: b.y, cost: 0, boxes: [b.box], made: false });
  });
  if (depth === 0) return ways;
  for (const r of recipes) {
    if (r.resultGlyph !== glyph || r.movingGlyph === glyph || r.targetGlyph === glyph) continue;
    const first = waysToHave(r.movingGlyph, blocks, recipes, eye, depth - 1);
    const second = r.targetGlyph === r.movingGlyph ? first : waysToHave(r.targetGlyph, blocks, recipes, eye, depth - 1);
    for (const a of first) {
      for (const b of second) {
        if (a.mask & b.mask || (first === second && a.mask > b.mask)) continue;
        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        const axes = !r.axis || r.axis === "any" ? ["horizontal", "vertical"] : [r.axis];
        const align = Math.min(
          ...axes.map((axis) => {
            const [off, gap] = axis === "horizontal" ? [dy, dx] : [dx, dy];
            return eye.align(off, gap) + 0.25 * gap;
          }),
        );
        ways.push({
          mask: a.mask | b.mask,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          cost: a.cost + b.cost + 3 + align,
          boxes: r.resultBox && r.resultBox !== "inherit" ? [r.resultBox] : [...new Set([...a.boxes, ...b.boxes])],
          made: true,
        });
      }
    }
  }
  return ways;
}

/** How far from done a board looks, in rough steps. */
export function looksFrom(state, recipes, eyeName = "mixed") {
  const eye = EYES[eyeName];
  const cache = new Map();
  let best = HOPELESS;
  const visit = (i, used, cost) => {
    if (cost >= best) return;
    if (i === state.sockets.length) {
      best = cost;
      return;
    }
    const socket = state.sockets[i];
    if (!cache.has(socket.glyph)) cache.set(socket.glyph, waysToHave(socket.glyph, state.blocks, recipes, eye, 2));
    for (const way of cache.get(socket.glyph)) {
      if (way.mask & used) continue;
      if (socket.box && socket.box !== SOCKET_BOXES.ANY && !way.boxes.includes(socket.box)) continue;
      const dx = Math.abs(way.x - socket.x);
      const dy = Math.abs(way.y - socket.y);
      visit(i + 1, used | way.mask, cost + way.cost + (way.made ? 0.5 * (dx + dy) : eye.travel(dx, dy)));
    }
  };
  visit(0, 0, 0);
  return best;
}

/** Every reachable board with its four swipes, and how many swipes it is from a win (-1: lost). */
function mapLevel(level, options, maxStates) {
  const start = createInitialState(level);
  const keyOf = (state) => state.blocks.map((b) => `${b.x},${b.y},${b.box === BOXES.SHARP ? "s" : "r"}${b.glyph}`).sort().join("|");
  const boards = [start];
  const index = new Map([[keyOf(start), 0]]);
  const won = [checkWin(start)];
  const next = [];
  for (let i = 0; i < boards.length; i++) {
    for (const direction of DIRECTION_ORDER) {
      const result = won[i] ? null : step(boards[i], direction, options);
      if (!result?.moved) {
        next.push(-1);
        continue;
      }
      const key = keyOf(result.state);
      let to = index.get(key);
      if (to === undefined) {
        if (boards.length >= maxStates) return null;
        to = boards.length;
        index.set(key, to);
        boards.push(result.state);
        won.push(result.won);
      }
      next.push(to);
    }
  }
  const parents = boards.map(() => []);
  next.forEach((to, e) => { if (to >= 0) parents[to].push(e >> 2); });
  const toWin = new Int32Array(boards.length).fill(-1);
  const queue = [];
  won.forEach((w, i) => { if (w) { toWin[i] = 0; queue.push(i); } });
  for (let q = 0; q < queue.length; q++) {
    for (const p of parents[queue[q]]) if (toWin[p] < 0) { toWin[p] = toWin[queue[q]] + 1; queue.push(p); }
  }
  return { boards, next, won, toWin };
}

/** How good each board looks to a player who thinks `ahead` swipes ahead (lower is better). */
function judge(map, recipes, { eye, ahead }) {
  const looks = Float64Array.from(map.boards, (s, i) => (map.won[i] ? -3 : looksFrom(s, recipes, eye)));
  let values = looks;
  for (let d = 1; d < ahead; d++) {
    const deeper = Float64Array.from(looks);
    for (let i = 0; i < deeper.length; i++) {
      for (let k = 0; k < 4; k++) {
        const to = map.next[i * 4 + k];
        if (to >= 0) deeper[i] = Math.min(deeper[i], values[to] + THINKING_COST);
      }
    }
    values = deeper;
  }
  return { looks, values };
}

function createRandom(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One sitting: the swipes (and restarts) a simulated player uses to solve the level. */
function playOnce({ next, won }, values, random) {
  const seen = new Map([[0, 1]]);
  let at = 0;
  let swipes = 0;
  let sinceBetter = 0;
  let bestSoFar = Infinity;
  while (swipes < GIVE_UP) {
    const weights = [0, 0, 0, 0];
    let total = 0;
    let fresh = false;
    for (let k = 0; k < 4; k++) {
      const to = next[at * 4 + k];
      if (to < 0 || to === at || values[to] >= HOPELESS) continue;
      const visits = seen.get(to) ?? 0;
      if (!visits) fresh = true;
      weights[k] = Math.exp(-(values[to] + SEEN_PENALTY * Math.min(visits, 6)));
      total += weights[k];
    }
    swipes += 1;
    if (!total || (!fresh && sinceBetter > 8 && random() < 0.35) || sinceBetter > 25) {
      if (at === 0 && !total) return GIVE_UP;
      at = 0;
      sinceBetter = 0;
      bestSoFar = Infinity;
      continue;
    }
    let pick = random() * total;
    let k = 0;
    while (k < 3 && (pick -= weights[k]) > 0) k++;
    while (!weights[k]) k = (k + 3) % 4;
    at = next[at * 4 + k];
    seen.set(at, (seen.get(at) ?? 0) + 1);
    if (won[at]) return swipes;
    if (values[at] < bestSoFar - 1e-9) {
      bestSoFar = values[at];
      sinceBetter = 0;
    } else sinceBetter += 1;
  }
  return GIVE_UP;
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Estimate the challenge of a solvable level, given its shortest solution.
 * Returns null when it has too many boards, otherwise:
 * - score: 0 (the obvious play works) to 10
 * - tries: swipes a simulated player typically uses; capped when they usually give up
 * - missed: number of the swipe in the solution they are least likely to make, or null
 * - temptations: swipes along the solution where a losing swipe looks at least as good
 * - silent: share of all boards that are lost without looking lost
 */
export function rateChallenge(level, moves, options = {}) {
  const map = mapLevel(level, options, options.maxChallengeStates ?? CHALLENGE_LIMIT);
  if (!map || map.toWin[0] <= 0) return null;
  const recipes = options.recipes ?? [];
  const judged = PLAYERS.map((player) => judge(map, recipes, player));
  const tries = median(
    judged.map(({ values }) => {
      const random = createRandom(7);
      return median(Array.from({ length: RUNS }, () => playOnce(map, values, random)));
    }),
  );
  const { looks, values } = judged[1];

  let at = 0;
  let cameFrom = -1;
  let temptations = 0;
  let missed = null;
  let leastLikely = 0.4; // more likely than this is not worth pointing out
  moves.forEach((direction, i) => {
    const swipe = DIRECTION_ORDER.indexOf(direction);
    const right = map.next[at * 4 + swipe];
    const open = [0, 1, 2, 3].map((k) => map.next[at * 4 + k]).filter((to) => to >= 0 && to !== at && to !== cameFrom && values[to] < HOPELESS);
    // Another swipe that keeps the same distance to a win is just as right
    const good = open.filter((to) => map.toWin[to] >= 0 && map.toWin[to] <= map.toWin[right]);
    const weight = (list) => list.reduce((sum, to) => sum + Math.exp(-values[to]), 0);
    const chance = open.length ? weight(good) / weight(open) : 1;
    if (chance < leastLikely) {
      leastLikely = chance;
      missed = i + 1;
    }
    if (open.some((to) => map.toWin[to] < 0 && values[to] <= values[right] + 0.2)) temptations += 1;
    cameFrom = at;
    at = right;
  });
  let silent = 0;
  map.toWin.forEach((d, i) => { if (d < 0 && looks[i] < HOPELESS) silent += 1; });
  return {
    score: Math.min(10, Math.max(0, 1.6 * Math.log2(tries / moves.length))),
    tries,
    gaveUp: tries >= GIVE_UP,
    missed,
    temptations,
    silent: silent / map.boards.length,
  };
}
