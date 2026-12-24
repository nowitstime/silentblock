/**
 * Rooms for the book of moves, all played with the Pairs rules. `IDEA_ROOMS` has three per idea,
 * easy to hard, each checked to really use it (tests/ideas.test.js). `HARDEST_ROOMS` are rooms
 * with the longest shortest solution that exists for their size, walls and blocks.
 * Same compact format as starter-packs.js: each socket or block is [x, y, box, glyph].
 */
export const IDEA_ROOMS = Object.freeze({
  gap: [
    {
      moves: 5,
      rows: ["....", "....", "....", "...."],
      sockets: [[0, 3, "any", "dot2h"]],
      blocks: [[2, 0, "sharp", "dot"], [1, 3, "sharp", "dot"]],
    },
    {
      moves: 8,
      rows: [".....", ".....", ".....", "....."],
      sockets: [[3, 0, "any", "dot2h"]],
      blocks: [[0, 0, "sharp", "dot"], [4, 3, "sharp", "dot"]],
    },
    {
      moves: 10,
      rows: [".....", ".#.#.", ".....", "....."],
      sockets: [[2, 1, "any", "dot2h"]],
      blocks: [[0, 0, "sharp", "dot"], [4, 3, "sharp", "dot"]],
    },
  ],
  "no-overtaking": [
    {
      moves: 8,
      rows: [".....", ".#...", "....."],
      sockets: [[2, 0, "any", "dot2v"], [0, 0, "any", "dot2h"]],
      blocks: [[3, 0, "rounded", "dot2v"], [4, 0, "sharp", "dot2h"]],
    },
    {
      moves: 15,
      rows: [".....", "#....", ".#...", "..#..", "....."],
      sockets: [[3, 0, "any", "dot2h"], [2, 0, "any", "dot2v"]],
      blocks: [[0, 0, "sharp", "dot2h"], [1, 0, "sharp", "dot2v"]],
    },
    {
      moves: 20,
      rows: ["....", "##..", "..#.", "....", "#..."],
      sockets: [[2, 0, "any", "dot2v"], [0, 0, "any", "dot2h"]],
      blocks: [[1, 0, "sharp", "dot2v"], [3, 0, "sharp", "dot2h"]],
    },
  ],
  spare: [
    {
      moves: 5,
      rows: [".#.", ".#.", "..."],
      sockets: [[2, 1, "any", "dot2h"]],
      blocks: [[0, 0, "rounded", "dot"], [1, 2, "rounded", "dot"], [2, 2, "rounded", "dot"]],
    },
    {
      moves: 8,
      rows: ["....", "....", "....", "...."],
      sockets: [[2, 3, "rounded", "dot2v"]],
      blocks: [[2, 2, "rounded", "dot"], [0, 0, "sharp", "dot"], [0, 1, "sharp", "dot"]],
    },
    {
      moves: 11,
      rows: ["....", "....", "...."],
      sockets: [[0, 0, "any", "dot"], [2, 0, "any", "dot2h"]],
      blocks: [[2, 1, "rounded", "dot"], [0, 1, "rounded", "dot"], [1, 2, "rounded", "dot"], [3, 2, "sharp", "dot"]],
    },
  ],
  "three-in-lane": [
    {
      moves: 4,
      rows: [".....", "..#..", "....."],
      sockets: [[1, 1, "any", "dot2v"], [4, 2, "any", "dot"]],
      blocks: [[0, 1, "rounded", "dot"], [3, 2, "rounded", "dot"], [3, 0, "rounded", "dot"]],
    },
    {
      moves: 6,
      rows: [".....", "..#..", "....."],
      sockets: [[0, 2, "any", "dot2v"], [1, 2, "any", "dot"]],
      blocks: [[0, 1, "rounded", "dot"], [3, 2, "rounded", "dot"], [3, 0, "rounded", "dot"]],
    },
    {
      moves: 8,
      rows: ["...", ".#.", "#..", "...", "..."],
      sockets: [[0, 0, "any", "dot2v"], [0, 1, "any", "dot"]],
      blocks: [[2, 2, "rounded", "dot"], [2, 0, "rounded", "dot"], [0, 3, "rounded", "dot"]],
    },
  ],
  "first-swipe": [
    {
      moves: 5,
      rows: ["#..#", "....", "#..#", ".#.."],
      sockets: [[3, 1, "any", "dot2v"]],
      blocks: [[1, 1, "rounded", "dot"], [1, 0, "sharp", "dot"]],
    },
    {
      moves: 8,
      rows: ["....", "#..#", "...."],
      sockets: [[0, 0, "any", "dot"], [2, 0, "any", "dot2h"]],
      blocks: [[1, 2, "rounded", "dot"], [2, 2, "sharp", "dot"], [2, 1, "rounded", "dot"]],
    },
    {
      moves: 11,
      rows: ["....", "....", "...#"],
      sockets: [[2, 0, "any", "dot2h"], [3, 1, "any", "dot2v"]],
      blocks: [[2, 1, "rounded", "dot"], [0, 1, "sharp", "dot"], [1, 0, "rounded", "dot"], [0, 2, "sharp", "dot"]],
    },
  ],
  "wrong-way": [
    {
      moves: 4,
      rows: ["...", "...", "..."],
      sockets: [[2, 2, "any", "dot2v"]],
      blocks: [[1, 1, "sharp", "dot"], [2, 1, "rounded", "dot"]],
    },
    {
      moves: 7,
      rows: ["...", "...", "...", "..."],
      sockets: [[0, 1, "any", "dot2h"]],
      blocks: [[0, 3, "rounded", "dot"], [0, 2, "sharp", "dot"]],
    },
    {
      moves: 10,
      rows: ["...", ".#.", "...", "..."],
      sockets: [[1, 0, "any", "dot"], [2, 2, "any", "dot2v"]],
      blocks: [[1, 3, "rounded", "dot"], [2, 3, "rounded", "dot"], [0, 0, "sharp", "dot"]],
    },
  ],
  "wrong-partner": [
    {
      moves: 5,
      rows: ["...", "...", "..."],
      sockets: [[2, 1, "any", "dot2h"], [1, 2, "any", "dot"]],
      blocks: [[1, 0, "rounded", "dot"], [0, 1, "rounded", "dot"], [2, 2, "sharp", "dot"]],
    },
    {
      moves: 8,
      rows: [".....", ".....", "....."],
      sockets: [[1, 0, "any", "dot"], [4, 0, "any", "dot2h"]],
      blocks: [[4, 1, "sharp", "dot"], [3, 0, "rounded", "dot"], [2, 2, "rounded", "dot"]],
    },
    {
      moves: 11,
      rows: ["#...", "....", "....", "...."],
      sockets: [[1, 0, "any", "dot2h"], [3, 2, "any", "dot"]],
      blocks: [[1, 1, "rounded", "dot"], [2, 0, "sharp", "dot"], [2, 2, "sharp", "dot"], [3, 3, "rounded", "dot"]],
    },
  ],
  "borrowed-wall": [
    {
      moves: 5,
      rows: ["...", "...", "..."],
      sockets: [[0, 1, "any", "dot2v"], [0, 2, "any", "dot2h"]],
      blocks: [[1, 2, "rounded", "dot"], [2, 0, "rounded", "dot"], [1, 0, "rounded", "dot"], [2, 2, "sharp", "dot"]],
    },
    {
      moves: 8,
      rows: ["...", "...", ".#."],
      sockets: [[0, 0, "any", "dot2h"], [1, 0, "any", "dot2v"]],
      blocks: [[2, 0, "rounded", "dot"], [0, 1, "rounded", "dot"], [0, 2, "rounded", "dot"], [1, 1, "rounded", "dot"]],
    },
    {
      moves: 11,
      rows: ["...", "..#", "...", "#.#", "..."],
      sockets: [[1, 0, "any", "dot2h"], [2, 0, "any", "dot2v"]],
      blocks: [[0, 0, "rounded", "dot"], [0, 4, "rounded", "dot"], [1, 4, "rounded", "dot"], [1, 3, "sharp", "dot"]],
    },
  ],
  "launch-spot": [
    {
      moves: 6,
      rows: ["...", "...", "...", "..."],
      sockets: [[0, 3, "sharp", "dot2v"]],
      blocks: [[1, 1, "rounded", "dot"], [2, 0, "rounded", "dot"], [1, 2, "sharp", "dot"]],
    },
    {
      moves: 9,
      rows: ["....", "....", "....", "....", "...."],
      sockets: [[0, 4, "sharp", "dot2v"]],
      blocks: [[1, 4, "sharp", "dot"], [1, 3, "rounded", "dot"], [2, 0, "rounded", "dot"]],
    },
    {
      moves: 12,
      rows: ["...", "#..", ".#.", "..."],
      sockets: [[0, 3, "sharp", "dot2v"]],
      blocks: [[2, 2, "rounded", "dot"], [0, 2, "sharp", "dot"]],
    },
  ],
  "net-move": [
    {
      moves: 5,
      rows: ["...", "...", "..#"],
      sockets: [[0, 2, "sharp", "dot2h"]],
      blocks: [[1, 2, "sharp", "dot"], [2, 1, "rounded", "dot"]],
    },
    {
      moves: 8,
      rows: [".....", "..#..", ".#...", "....."],
      sockets: [[0, 1, "rounded", "dot2v"]],
      blocks: [[3, 1, "sharp", "dot"], [3, 3, "rounded", "dot"]],
    },
    {
      moves: 11,
      rows: [".#..", "....", "....", "....", "..#."],
      sockets: [[0, 0, "any", "dot"], [0, 1, "any", "dot2h"]],
      blocks: [[0, 2, "rounded", "dot"], [2, 0, "rounded", "dot"], [3, 1, "rounded", "dot"]],
    },
  ],
  "key-board": [
    {
      moves: 5,
      rows: ["..#", "...", "..."],
      sockets: [[0, 1, "any", "dot2v"]],
      blocks: [[0, 0, "rounded", "dot"], [2, 1, "rounded", "dot"]],
    },
    {
      moves: 9,
      rows: ["...", "...", "...", "#.#", "..."],
      sockets: [[2, 4, "any", "dot2v"]],
      blocks: [[1, 1, "rounded", "dot"], [0, 2, "sharp", "dot"]],
    },
    {
      moves: 11,
      rows: [".....", "....#", ".....", ".....", "....."],
      sockets: [[3, 4, "rounded", "dot2v"]],
      blocks: [[4, 4, "sharp", "dot"], [4, 2, "rounded", "dot"]],
    },
  ],
  "two-rooms": [
    {
      moves: 8,
      rows: ["...", ".##", "...", "###", "...", "...", "..."],
      sockets: [[0, 0, "any", "dot2v"], [2, 4, "any", "dot2h"]],
      blocks: [[1, 0, "sharp", "dot"], [0, 1, "rounded", "dot"], [1, 6, "rounded", "dot"], [2, 6, "sharp", "dot"]],
    },
    {
      moves: 15,
      rows: ["....", "..#.", "....", "####", "....", "....", "##.."],
      sockets: [[1, 2, "any", "dot2h"], [3, 4, "any", "dot2h"]],
      blocks: [[1, 1, "rounded", "dot"], [0, 1, "sharp", "dot"], [3, 5, "rounded", "dot"], [2, 5, "sharp", "dot"]],
    },
    {
      moves: 19,
      rows: ["....", "....", "...#", "####", "....", "...#", "...."],
      sockets: [[2, 2, "any", "dot2h"], [2, 4, "any", "dot2h"]],
      blocks: [[0, 1, "rounded", "dot"], [3, 1, "sharp", "dot"], [0, 5, "sharp", "dot"], [2, 5, "rounded", "dot"]],
    },
  ],
  "open-goal": [
    {
      moves: 5,
      rows: ["....", "....", "...."],
      sockets: [[2, 1, "sharp", "dot2h"]],
      blocks: [[0, 1, "rounded", "dot"], [3, 1, "sharp", "dot"]],
    },
    {
      moves: 8,
      rows: [".....", ".....", "....."],
      sockets: [[3, 1, "any", "dot2h"]],
      blocks: [[4, 2, "sharp", "dot"], [1, 2, "rounded", "dot"]],
    },
    {
      moves: 11,
      rows: ["....", "....", "....", "...."],
      sockets: [[1, 1, "any", "dot2v"], [1, 2, "any", "dot2h"]],
      blocks: [[2, 2, "rounded", "dot"], [0, 1, "rounded", "dot"], [2, 1, "sharp", "dot"], [3, 1, "sharp", "dot"]],
    },
  ],
});

export const HARDEST_ROOMS = Object.freeze([
  {
    moves: 7,
    about: "4×4, 1 wall, 2 rounded",
    rows: [".#..", "....", "....", "...."],
    sockets: [[2, 3, "any", "dot2v"]],
    blocks: [[0, 1, "rounded", "dot"], [1, 1, "rounded", "dot"]],
  },
  {
    moves: 10,
    about: "4×4, 2 walls, 2 rounded",
    rows: ["#...", "....", "...#", "...."],
    sockets: [[1, 3, "any", "dot2h"]],
    blocks: [[0, 1, "rounded", "dot"], [0, 3, "rounded", "dot"]],
  },
  {
    moves: 10,
    about: "5×5, no walls, 1 rounded, 1 sharp",
    rows: [".....", ".....", ".....", ".....", "....."],
    sockets: [[1, 2, "any", "dot2v"]],
    blocks: [[0, 0, "rounded", "dot"], [4, 0, "sharp", "dot"]],
  },
  {
    moves: 11,
    about: "4×4, no walls, 2 rounded, 1 sharp",
    rows: ["....", "....", "....", "...."],
    sockets: [[3, 3, "any", "dot2v"]],
    blocks: [[0, 0, "rounded", "dot"], [1, 0, "rounded", "dot"], [0, 3, "sharp", "dot"]],
  },
  {
    moves: 14,
    about: "4×4, 1 wall, 3 rounded",
    rows: [".#..", "....", "....", "...."],
    sockets: [[3, 2, "any", "dot2v"]],
    blocks: [[2, 0, "rounded", "dot"], [3, 0, "rounded", "dot"], [3, 1, "rounded", "dot"]],
  },
  {
    moves: 15,
    about: "5×5, 1 wall, 2 sharp",
    rows: ["#....", ".....", ".....", ".....", "....."],
    sockets: [[3, 4, "any", "dot2h"]],
    blocks: [[4, 3, "sharp", "dot"], [4, 4, "sharp", "dot"]],
  },
  {
    moves: 21,
    about: "4×4, 3 walls, 2 rounded",
    rows: [".#..", "...#", "#...", "...."],
    sockets: [[1, 1, "any", "dot2v"]],
    blocks: [[2, 0, "rounded", "dot"], [3, 0, "rounded", "dot"]],
  },
  {
    moves: 21,
    about: "5×5, 3 walls, 2 rounded",
    rows: [".#...", "....#", "#....", ".....", "....."],
    sockets: [[1, 1, "any", "dot2v"]],
    blocks: [[2, 0, "rounded", "dot"], [4, 0, "rounded", "dot"]],
  },
]);
