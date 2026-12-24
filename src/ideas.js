import { BOXES, DIRECTION_ORDER, GLYPHS, TILES } from "./constants.js";
import { checkWin, createInitialState, step } from "./engine.js";

/**
 * Ideas: what follows from the basic moves (see `moves.js`) once they are combined.
 * Each one is a property of the whole level that can be checked by searching it.
 */
export const IDEAS = Object.freeze([
  "gap", "no-overtaking", "spare",
  "three-in-lane", "first-swipe",
  "wrong-way", "wrong-partner", "borrowed-wall", "launch-spot",
  "net-move", "key-board", "two-rooms", "open-goal",
]);

export const IDEA_LIMIT = 30000;

const PIECES = { [GLYPHS.DOT]: 1, [GLYPHS.DOT2H]: 2, [GLYPHS.DOT2V]: 2, [GLYPHS.DOT3H]: 3, [GLYPHS.DOT3V]: 3, [GLYPHS.DOT3L]: 3, [GLYPHS.DOT4]: 4 };
const isWall = (level, x, y) => x < 0 || y < 0 || x >= level.width || y >= level.height || level.tiles[y][x] !== TILES.FLOOR;

/** Every reachable board. Blocks keep a `from` label ("1", "2+3") so partners can be told apart. */
function explore(level, options, maxStates) {
  const start = createInitialState(level);
  const keyOf = (state, from) =>
    state.blocks.map((b) => `${from.get(b.id)}:${b.x},${b.y},${b.box},${b.glyph}`).sort().join("|");
  const plainKey = (state) => state.blocks.map((b) => `${b.x},${b.y},${b.box},${b.glyph}`).sort().join("|");
  const from0 = new Map(start.blocks.map((b) => [b.id, String(b.id)]));
  const nodes = [{ state: start, from: from0, plain: plainKey(start), depth: 0, won: checkWin(start), next: [] }];
  const index = new Map([[keyOf(start, from0), 0]]);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.won) continue;
    for (const direction of DIRECTION_ORDER) {
      const result = step(node.state, direction, options);
      if (!result.moved) continue;
      const merges = result.events.filter((e) => e.type === "merge");
      let from = node.from;
      if (merges.length) {
        from = new Map(from);
        for (const m of merges) from.set(m.resultId, [from.get(m.movingId), from.get(m.targetId)].sort().join("+"));
      }
      const key = keyOf(result.state, from);
      let to = index.get(key);
      if (to === undefined) {
        if (nodes.length >= maxStates) return null;
        to = nodes.length;
        index.set(key, to);
        nodes.push({ state: result.state, from, plain: plainKey(result.state), depth: node.depth + 1, won: result.won, next: [] });
      }
      node.next.push({ direction, to, merges, events: result.events });
    }
  }
  const parents = nodes.map(() => []);
  nodes.forEach((n, i) => n.next.forEach((e) => parents[e.to].push(i)));
  const queue = [];
  nodes.forEach((n, i) => { n.alive = n.won; if (n.won) queue.push(i); });
  for (let q = 0; q < queue.length; q++) {
    for (const p of parents[queue[q]]) if (!nodes[p].alive) { nodes[p].alive = true; queue.push(p); }
  }
  return nodes;
}

/** Cells of each separate area of floor, as a map from "x,y" to an area number. */
export function floorAreas(level) {
  const area = new Map();
  let count = 0;
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      if (isWall(level, x, y) || area.has(`${x},${y}`)) continue;
      const queue = [[x, y]];
      area.set(`${x},${y}`, count);
      for (const [cx, cy] of queue) {
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (isWall(level, nx, ny) || area.has(`${nx},${ny}`)) continue;
          area.set(`${nx},${ny}`, count);
          queue.push([nx, ny]);
        }
      }
      count += 1;
    }
  }
  return { area, count };
}

/** Shortest solution length, or null when there is none within `maxStates`. */
function shortest(level, options, maxStates) {
  const nodes = explore(level, options, maxStates);
  return nodes?.filter((n) => n.won).reduce((min, n) => Math.min(min, n.depth), Infinity) ?? null;
}

function findAreas(level, minMoves, options, maxStates) {
  const { area, count } = floorAreas(level);
  if (count < 2) return null;
  const parts = [];
  for (let i = 0; i < count; i++) {
    const here = (o) => area.get(`${o.x},${o.y}`) === i;
    const blocks = level.blocks.filter(here);
    const sockets = level.sockets.filter(here);
    if (!blocks.length || !sockets.length) continue;
    parts.push(shortest({ ...level, blocks, sockets }, options, maxStates));
  }
  if (parts.length < 2 || parts.some((p) => !Number.isFinite(p) || p === 0)) return null;
  return { alone: parts, together: minMoves };
}

/**
 * The ideas a level uses, as `{ [idea]: details }`, or null when the level is too big to search.
 * `study` is the result of `studyLevel` for the same level and `moves` its shortest solution.
 */
export function findIdeas(level, moves, study, options = {}) {
  const maxStates = options.maxIdeaStates ?? IDEA_LIMIT;
  const nodes = explore(level, options, maxStates);
  if (!nodes || !nodes[0].alive) return null;
  const found = {};
  const start = nodes[0].state;
  const needed = new Set(study.needed ?? []);

  // The shortest solution as nodes and edges.
  const path = [0];
  const edges = [];
  for (const direction of moves) {
    const edge = nodes[path.at(-1)].next.find((e) => e.direction === direction);
    if (!edge) return null;
    edges.push(edge);
    path.push(edge.to);
  }
  const mergeSteps = edges.flatMap((e, i) => (e.merges.length ? [i] : []));
  const lastMerge = mergeSteps.at(-1) ?? -1;

  // Two sharp blocks: the distance between them is how often a wall has to hold one of them.
  if (start.blocks.length === 2 && start.blocks.every((b) => b.box === BOXES.SHARP) && lastMerge >= 0 && (options.sharpSteps ?? 1) === 1) {
    const [a, b] = start.blocks;
    const distance = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (distance >= 3) found.gap = { distance };
  }

  // Two different blocks have to end in the opposite order along the lane they start in.
  for (const a of start.blocks) {
    for (const b of start.blocks) {
      if (a === b || (a.glyph === b.glyph && a.box === b.box)) continue;
      for (const [lane, along] of [["y", "x"], ["x", "y"]]) {
        if (a[lane] !== b[lane] || a[along] > b[along]) continue;
        const end = nodes[path.at(-1)].state.blocks;
        const [ea, eb] = [end.find((o) => o.id === a.id), end.find((o) => o.id === b.id)];
        const onGoal = (o) => o && level.sockets.some((s) => s.x === o.x && s.y === o.y);
        if (onGoal(ea) && onGoal(eb) && ea[lane] === a[lane] && eb[lane] === a[lane] && ea[along] > eb[along]) {
          found["no-overtaking"] = {};
        }
      }
    }
  }

  // Counting only works when every merge keeps the number of dots.
  const conserved = (options.recipes ?? []).every((r) => {
    const [a, b, c] = [r.movingGlyph, r.targetGlyph, r.resultGlyph].map((g) => PIECES[g]);
    return !a && !b ? true : a + b === c;
  });

  // More pieces than the goals use up.
  const pieces = start.blocks.map((b) => PIECES[b.glyph]);
  const wanted = level.sockets.map((s) => PIECES[s.glyph]);
  if (conserved && [...pieces, ...wanted].every(Boolean)) {
    const spare = pieces.reduce((a, b) => a + b, 0) - wanted.reduce((a, b) => a + b, 0);
    if (spare > 0) found.spare = { spare };
  }

  if (start.blocks.every((b) => b.box === BOXES.ROUNDED) && needed.has("there-and-back")) found["three-in-lane"] = {};

  const first = nodes[0].next;
  const canReturn = nodes.some((n) => n.next.some((e) => nodes[e.to].plain === nodes[0].plain));
  const good = first.filter((e) => nodes[e.to].alive).length;
  if (good === 1 && first.length >= 3 && !canReturn) found["first-swipe"] = { lost: first.length - 1 };

  // A merge that is there to be made, but gives the wrong pair.
  const goalGlyphs = new Set(level.sockets.map((s) => s.glyph));
  const wrong = first.filter((e) => e.merges.some((m) => !goalGlyphs.has(m.resultGlyph)) && !nodes[e.to].alive);
  if (wrong.length) found["wrong-way"] = { directions: wrong.map((e) => e.direction) };

  // Which blocks end up together: all couplings that occur, and the ones that win.
  const couples = (n) => n.state.blocks.map((b) => n.from.get(b.id)).filter((f) => f.includes("+")).sort().join(" ");
  const winning = new Set(nodes.filter((n) => n.won).map(couples));
  const size = Math.max(...[...winning].map((c) => c.split(" ").length));
  const possible = new Set(nodes.map(couples).filter((c) => c && c.split(" ").length === size));
  if (winning.size === 1 && [...winning][0] && possible.size > 1 && start.blocks.length > 2) {
    found["wrong-partner"] = { possible: possible.size };
  }

  // A block that stops another one before it is used up in a merge itself.
  if (needed.has("backstop") || needed.has("double-stop")) {
    edges.forEach((edge, i) => {
      const board = nodes[path[i]].state;
      for (const e of edge.events) {
        if (e.type !== "move" || e.box !== BOXES.ROUNDED) continue;
        const dx = Math.sign(e.toX - e.fromX);
        const dy = Math.sign(e.toY - e.fromY);
        if (isWall(level, e.toX + dx, e.toY + dy)) continue;
        const stopper = nodes[path[i + 1]].state.blocks.find((b) => b.x === e.toX + dx && b.y === e.toY + dy);
        if (!stopper || !board.blocks.some((b) => b.id === stopper.id)) continue;
        const merge = edges.findIndex((f, j) => j > i && f.merges.some((m) => m.movingId === stopper.id || m.targetId === stopper.id));
        if (merge > i) found["borrowed-wall"] ??= { stop: i + 1, merge: merge + 1 };
      }
    });
  }

  // After the last merge one block has to get home: how many places can it be made in?
  if (level.sockets.length === 1 && lastMerge >= 0 && moves.length - 1 - lastMerge >= 3) {
    const goal = level.sockets[0].glyph;
    const all = new Set();
    const launch = new Set();
    for (const n of nodes) {
      for (const e of n.next) {
        for (const m of e.merges) {
          if (m.resultGlyph !== goal) continue;
          all.add(`${m.toX},${m.toY}`);
          if (nodes[e.to].alive) launch.add(`${m.toX},${m.toY}`);
        }
      }
    }
    if (launch.size === 1 && all.size >= 3) {
      const [x, y] = [...launch][0].split(",").map(Number);
      found["launch-spot"] = { x, y, places: all.size };
    }
  }

  // A run of swipes after which everything is back where it was, except one block.
  let best = null;
  for (let i = 0; i < path.length; i++) {
    for (let j = i + 3; j < path.length && !edges.slice(i, j).some((e) => e.merges.length); j++) {
      const before = nodes[path[i]].state.blocks;
      const after = new Map(nodes[path[j]].state.blocks.map((b) => [b.id, b]));
      const shifted = before.filter((b) => after.get(b.id).x !== b.x || after.get(b.id).y !== b.y);
      const stirred = new Set(edges.slice(i, j).flatMap((e) => e.events.map((v) => v.blockId)));
      if (shifted.length === 1 && stirred.size > 1 && (!best || j - i < best.to - best.from + 1)) best = { from: i + 1, to: j };
    }
  }
  if (best) found["net-move"] = best;

  // A board that every solution passes through, with more than one way of getting to it.
  const plainOf = new Map();
  nodes.forEach((n) => { if (!plainOf.has(n.plain)) plainOf.set(n.plain, plainOf.size); });
  for (let i = path.length - 3; i >= 3; i--) {
    const blocked = nodes[path[i]].plain;
    const reach = (target) => {
      const seen = new Uint8Array(nodes.length);
      const queue = [0];
      const entries = new Set();
      seen[0] = 1;
      for (let q = 0; q < queue.length; q++) {
        if (nodes[queue[q]].won) return { won: true };
        for (const e of nodes[queue[q]].next) {
          if (nodes[e.to].plain === target) { entries.add(nodes[queue[q]].plain); continue; }
          if (!seen[e.to]) { seen[e.to] = 1; queue.push(e.to); }
        }
      }
      return { won: false, entries: entries.size };
    };
    const { won, entries } = reach(blocked);
    if (!won && entries > 1) {
      found["key-board"] = { after: i, entries };
      break;
    }
  }

  const areas = findAreas(level, moves.length, options, maxStates);
  if (areas) found["two-rooms"] = areas;

  // A goal with no wall on any side: nothing but a block, a merge or a sharp step stops there.
  const open = level.sockets.filter((s) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => !isWall(level, s.x + dx, s.y + dy)));
  if (open.length) found["open-goal"] = { goals: open.length };
  return found;
}
