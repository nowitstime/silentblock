import { RULE_PRESETS, buildPack, normalizeRules } from "./rules.js";

/**
 * Ready-made packs to try rule ideas with: one rule preset each, plus rooms
 * (easy to hard) that can only be solved by using that preset's rules.
 *
 * Rooms are written compactly: `rows` uses "#" for walls and "." for floor,
 * and each socket or block is [x, y, box, glyph].
 */
const STARTERS = [
  {
    preset: "pairs",
    about: "Dots pair up side by side or stacked",
    rooms: [
      {
        rows: ["...", "...", "..."],
        sockets: [[0, 0, "any", "dot2v"], [1, 1, "any", "dot"]],
        blocks: [[2, 1, "sharp", "dot"], [2, 0, "rounded", "dot"], [0, 1, "rounded", "dot"]],
      },
      {
        rows: ["...", "..#", "...", "..."],
        sockets: [[2, 3, "any", "dot2h"]],
        blocks: [[0, 0, "rounded", "dot"], [0, 1, "rounded", "dot"]],
      },
      {
        rows: ["....", "....", "...."],
        sockets: [[1, 0, "any", "dot2v"], [2, 1, "any", "dot2h"]],
        blocks: [[3, 0, "rounded", "dot"], [0, 0, "rounded", "dot"], [0, 1, "rounded", "dot"], [1, 1, "sharp", "dot"]],
      },
      {
        rows: ["....", "....", "....", "...."],
        sockets: [[3, 2, "any", "dot2h"], [2, 3, "any", "dot"]],
        blocks: [[2, 1, "rounded", "dot"], [3, 0, "sharp", "dot"], [0, 3, "rounded", "dot"]],
      },
      {
        rows: ["....", "....", ".#.."],
        sockets: [[3, 2, "sharp", "dot2v"]],
        blocks: [[1, 0, "rounded", "dot"], [0, 0, "sharp", "dot"], [2, 2, "rounded", "dot"]],
      },
      {
        rows: [".....", ".....", "....."],
        sockets: [[4, 0, "any", "dot2h"], [3, 1, "any", "dot2v"]],
        blocks: [[4, 1, "rounded", "dot"], [1, 2, "sharp", "dot"], [3, 2, "sharp", "dot"], [0, 2, "sharp", "dot"]],
      },
    ],
  },
  {
    preset: "eater",
    about: "A sharp dot swallows a dot",
    rooms: [
      {
        rows: ["...", "...", "..."],
        sockets: [[0, 2, "any", "dot2h"]],
        blocks: [[2, 2, "rounded", "dot"], [2, 1, "sharp", "dot"], [1, 0, "rounded", "dot"]],
      },
      {
        rows: ["....", "....", "...."],
        sockets: [[2, 1, "any", "dot"], [0, 2, "any", "dot"]],
        blocks: [[1, 1, "sharp", "dot"], [0, 1, "rounded", "dot"], [1, 0, "rounded", "dot"]],
      },
      {
        rows: ["....", "....", "#...", "...."],
        sockets: [[0, 0, "any", "dot2h"], [2, 2, "any", "dot"]],
        blocks: [[3, 0, "rounded", "dot"], [3, 3, "rounded", "dot"], [2, 3, "rounded", "dot"], [2, 0, "sharp", "dot"]],
      },
      {
        rows: ["...#", "....", "...."],
        sockets: [[0, 1, "any", "dot2v"], [2, 2, "any", "dot"]],
        blocks: [[1, 2, "rounded", "dot"], [1, 0, "sharp", "dot"], [0, 0, "rounded", "dot"], [2, 0, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "...", "...", "..."],
        sockets: [[0, 3, "any", "dot"], [1, 4, "any", "dot"]],
        blocks: [[0, 4, "rounded", "dot"], [1, 0, "sharp", "dot"], [2, 3, "rounded", "dot"], [1, 1, "rounded", "dot"], [2, 1, "rounded", "dot"]],
      },
      {
        rows: [".....", ".....", ".....", "....#", "....."],
        sockets: [[4, 2, "any", "dot"], [3, 4, "any", "dot2h"]],
        blocks: [[2, 2, "rounded", "dot"], [3, 0, "rounded", "dot"], [2, 4, "rounded", "dot"], [2, 1, "sharp", "dot"]],
      },
    ],
  },
  {
    preset: "burst",
    about: "A third dot collapses a pair",
    rooms: [
      {
        rows: ["....", "....", "...."],
        sockets: [[1, 0, "rounded", "dot"]],
        blocks: [[1, 1, "sharp", "dot"], [0, 0, "rounded", "dot2v"]],
      },
      {
        rows: ["...", "...", "..."],
        sockets: [[1, 2, "sharp", "dot2v"]],
        blocks: [[2, 0, "rounded", "dot"], [0, 0, "sharp", "dot2h"], [1, 1, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "...", "...", "..."],
        sockets: [[2, 0, "any", "dot"], [2, 2, "any", "dot"]],
        blocks: [[1, 3, "sharp", "dot"], [2, 3, "rounded", "dot2v"], [1, 1, "sharp", "dot"], [1, 4, "rounded", "dot"], [2, 4, "rounded", "dot2v"]],
      },
      {
        rows: ["...", "...", "..."],
        sockets: [[2, 1, "any", "dot"], [2, 2, "any", "dot2h"]],
        blocks: [[0, 1, "rounded", "dot2h"], [0, 0, "rounded", "dot"], [1, 0, "sharp", "dot2v"], [1, 1, "rounded", "dot2v"]],
      },
      {
        rows: [".....", ".....", ".....", "...#."],
        sockets: [[3, 1, "any", "dot2h"]],
        blocks: [[1, 1, "rounded", "dot"], [3, 0, "sharp", "dot2v"], [2, 3, "rounded", "dot"]],
      },
      {
        rows: ["...#.", ".....", "....."],
        sockets: [[2, 1, "any", "dot2v"], [3, 1, "any", "dot2v"]],
        blocks: [[2, 0, "rounded", "dot"], [0, 1, "rounded", "dot"], [1, 2, "sharp", "dot2h"], [0, 2, "rounded", "dot2v"]],
      },
    ],
  },
  {
    preset: "pivot",
    about: "A dot from the side turns a pair",
    rooms: [
      {
        rows: [".....", ".....", "....."],
        sockets: [[4, 0, "any", "dot"], [4, 1, "any", "dot2v"]],
        blocks: [[3, 0, "rounded", "dot"], [1, 1, "rounded", "dot"], [4, 2, "rounded", "dot"], [2, 1, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "#.."],
        sockets: [[1, 1, "any", "dot2h"], [2, 1, "any", "dot"]],
        blocks: [[1, 2, "rounded", "dot"], [0, 0, "rounded", "dot2v"], [2, 2, "sharp", "dot"]],
      },
      {
        rows: ["...", "...", "..."],
        sockets: [[0, 2, "sharp", "dot2v"]],
        blocks: [[2, 2, "sharp", "dot"], [0, 0, "rounded", "dot2h"], [0, 1, "rounded", "dot2v"]],
      },
      {
        rows: ["....", "..#.", "...."],
        sockets: [[0, 1, "any", "dot2v"], [1, 2, "any", "dot2v"]],
        blocks: [[2, 0, "rounded", "dot"], [0, 2, "rounded", "dot"], [3, 0, "sharp", "dot"], [2, 2, "rounded", "dot"], [3, 1, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "...", "#.."],
        sockets: [[0, 2, "any", "dot2h"], [2, 2, "any", "dot2v"]],
        blocks: [[1, 1, "rounded", "dot"], [2, 3, "rounded", "dot"], [1, 2, "rounded", "dot"], [0, 0, "sharp", "dot2v"], [0, 1, "rounded", "dot2v"]],
      },
      {
        rows: ["....", "....", ".#.#", "....", "...."],
        sockets: [[0, 1, "any", "dot2v"], [1, 3, "any", "dot"]],
        blocks: [[2, 1, "rounded", "dot"], [0, 2, "rounded", "dot"], [2, 4, "sharp", "dot2h"]],
      },
    ],
  },
  {
    preset: "settle",
    about: "Merged blocks become sharp",
    rooms: [
      {
        rows: ["...", "...", "..."],
        sockets: [[1, 1, "any", "dot2v"], [0, 2, "any", "dot2h"]],
        blocks: [[1, 0, "rounded", "dot"], [0, 1, "rounded", "dot"], [2, 2, "rounded", "dot"], [2, 1, "rounded", "dot"]],
      },
      {
        rows: ["....", "....", "....", "...."],
        sockets: [[2, 0, "any", "dot2h"], [2, 2, "any", "dot"]],
        blocks: [[3, 1, "sharp", "dot"], [0, 2, "rounded", "dot"], [1, 0, "rounded", "dot"]],
      },
      {
        rows: [".....", ".....", "....."],
        sockets: [[4, 0, "any", "dot2v"], [2, 1, "any", "dot2h"]],
        blocks: [[4, 2, "rounded", "dot"], [0, 2, "rounded", "dot"], [3, 2, "sharp", "dot"], [2, 2, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "...", "..."],
        sockets: [[0, 2, "any", "dot2v"], [1, 3, "any", "dot"]],
        blocks: [[2, 0, "rounded", "dot"], [0, 3, "rounded", "dot"], [2, 3, "rounded", "dot"]],
      },
      {
        rows: ["#...", "....", "...#"],
        sockets: [[0, 1, "any", "dot2v"], [2, 1, "any", "dot2v"]],
        blocks: [[1, 2, "rounded", "dot"], [2, 0, "rounded", "dot"], [0, 2, "rounded", "dot"], [1, 0, "rounded", "dot"]],
      },
      {
        rows: [".#.", "...", "...", "...", "..."],
        sockets: [[1, 1, "any", "dot2h"], [1, 3, "any", "dot"]],
        blocks: [[0, 1, "sharp", "dot"], [0, 3, "rounded", "dot"], [2, 4, "rounded", "dot"], [2, 3, "rounded", "dot"], [1, 2, "rounded", "dot"]],
      },
    ],
  },
  {
    preset: "shapes",
    about: "Dots build rows, corners and squares",
    rooms: [
      {
        rows: ["...", "...", "...", "...", "..."],
        sockets: [[1, 2, "any", "dot"], [2, 4, "any", "dot4"]],
        blocks: [[1, 4, "rounded", "dot"], [1, 1, "sharp", "dot"], [1, 3, "rounded", "dot"], [0, 0, "rounded", "dot"], [2, 0, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "..."],
        sockets: [[2, 2, "any", "dot3h"]],
        blocks: [[2, 1, "rounded", "dot"], [0, 0, "rounded", "dot"], [0, 1, "sharp", "dot"]],
      },
      {
        rows: ["....", "....", "....", "...."],
        sockets: [[3, 1, "any", "dot3v"], [3, 2, "any", "dot2h"]],
        blocks: [[3, 3, "rounded", "dot"], [2, 1, "rounded", "dot"], [1, 1, "sharp", "dot"], [2, 2, "rounded", "dot"], [0, 0, "rounded", "dot"]],
      },
      {
        rows: ["...", "#..", "...", "..."],
        sockets: [[0, 2, "sharp", "dot3v"]],
        blocks: [[1, 3, "rounded", "dot"], [2, 3, "sharp", "dot"], [0, 3, "rounded", "dot"]],
      },
      {
        rows: ["...", "..#", "..."],
        sockets: [[0, 0, "sharp", "dot3l"]],
        blocks: [[1, 1, "rounded", "dot"], [2, 0, "rounded", "dot"], [1, 0, "rounded", "dot"], [2, 2, "sharp", "dot"]],
      },
      {
        rows: ["#...", "....", "...#"],
        sockets: [[1, 1, "any", "dot3l"], [3, 1, "any", "dot"]],
        blocks: [[3, 0, "sharp", "dot"], [1, 0, "rounded", "dot"], [0, 2, "rounded", "dot"], [2, 2, "rounded", "dot"]],
      },
    ],
  },
  {
    preset: "sweep",
    about: "Lines swallow dots along their direction",
    rooms: [
      {
        rows: ["...", "...", "..."],
        sockets: [[2, 2, "rounded", "dot2v"]],
        blocks: [[1, 0, "sharp", "dot"], [2, 0, "rounded", "dot"], [0, 0, "rounded", "hline"], [1, 1, "rounded", "dot"]],
      },
      {
        rows: ["..#.", "...."],
        sockets: [[3, 0, "any", "hline"], [0, 1, "any", "dot"]],
        blocks: [[0, 0, "rounded", "dot"], [1, 1, "rounded", "hline"], [2, 1, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "..#", "..."],
        sockets: [[2, 0, "any", "dot"], [2, 3, "any", "vline"]],
        blocks: [[2, 1, "rounded", "vline"], [0, 1, "rounded", "dot"], [0, 0, "rounded", "dot"]],
      },
      {
        rows: [".#.", "...", ".#."],
        sockets: [[0, 1, "rounded", "vline"]],
        blocks: [[1, 1, "rounded", "dot"], [2, 2, "rounded", "dot"], [0, 0, "sharp", "dot"], [0, 2, "sharp", "vline"]],
      },
      {
        rows: ["...", "...", "...", "...", "..."],
        sockets: [[0, 1, "any", "hline"], [2, 2, "any", "hline"]],
        blocks: [[1, 4, "rounded", "hline"], [2, 0, "rounded", "hline"], [1, 0, "rounded", "hline"], [0, 4, "rounded", "hline"], [2, 1, "sharp", "dot"]],
      },
      {
        rows: ["....", "..#.", ".#..", "...."],
        sockets: [[3, 2, "any", "hline"], [3, 3, "any", "vline"]],
        blocks: [[2, 2, "rounded", "hline"], [0, 1, "rounded", "dot"], [1, 1, "sharp", "vline"]],
      },
    ],
  },
  {
    preset: "weave",
    about: "Three dots in a row make a line",
    rooms: [
      {
        rows: ["...#", "....", "...."],
        sockets: [[3, 1, "any", "dot2v"], [3, 2, "any", "hline"]],
        blocks: [[0, 1, "rounded", "dot"], [1, 1, "rounded", "dot2h"], [0, 0, "rounded", "dot2v"]],
      },
      {
        rows: ["...", "...", "..."],
        sockets: [[1, 2, "any", "cross"]],
        blocks: [[1, 0, "rounded", "dot2v"], [0, 1, "rounded", "hline"], [2, 2, "rounded", "dot"], [2, 1, "rounded", "dot2v"]],
      },
      {
        rows: [".....", ".....", "#.#.."],
        sockets: [[4, 1, "rounded", "vline"]],
        blocks: [[3, 2, "rounded", "dot"], [3, 1, "rounded", "dot"], [0, 0, "sharp", "dot"]],
      },
      {
        rows: ["#...", "....", "....", "...."],
        sockets: [[0, 1, "any", "dot2v"], [0, 2, "any", "vline"]],
        blocks: [[2, 1, "rounded", "dot2v"], [0, 3, "rounded", "dot2v"], [1, 0, "rounded", "dot"]],
      },
      {
        rows: ["...", "...", "..."],
        sockets: [[0, 1, "any", "cross"], [2, 1, "any", "vline"]],
        blocks: [[1, 0, "sharp", "dot"], [2, 2, "rounded", "vline"], [0, 2, "sharp", "vline"], [2, 0, "rounded", "dot2h"], [1, 2, "rounded", "dot2h"]],
      },
      {
        rows: [".....", "...#.", "....."],
        sockets: [[4, 0, "any", "dot"], [2, 2, "any", "hline"]],
        blocks: [[1, 1, "sharp", "dot"], [2, 0, "rounded", "dot"], [4, 1, "rounded", "dot"], [1, 2, "rounded", "dot2h"]],
      },
    ],
  },
];

function expandRoom({ rows, sockets, blocks }, name, index) {
  const place = ([x, y, box, glyph]) => ({ x, y, box, glyph });
  return {
    id: String(index + 1).padStart(2, "0"),
    name: `${name} ${index + 1}`,
    width: rows[0].length,
    height: rows.length,
    tiles: rows.map((row) => Array.from(row, (ch) => (ch === "#" ? "wall" : "floor"))),
    sockets: sockets.map(place),
    blocks: blocks.map(place),
  };
}

/** `[{ id, name, about, pack }]`, with `pack` in the same shape the editor saves. */
export const STARTER_PACKS = STARTERS.map(({ preset, about, rooms }) => {
  const { label, rules } = RULE_PRESETS[preset];
  const library = { active: preset, sets: [{ id: preset, name: label, rules: normalizeRules(rules) }] };
  return {
    id: preset,
    name: label,
    about,
    pack: buildPack(
      library,
      rooms.map((room, i) => expandRoom(room, label, i)),
    ),
  };
});
