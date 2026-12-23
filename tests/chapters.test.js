import test from "node:test";
import assert from "node:assert/strict";
import {
  addChapter,
  chapterIndexOf,
  chapterTitle,
  dropRoom,
  listEntries,
  moveChapterLine,
  moveRoom,
  normalizeChapters,
  renumberRooms,
  shiftForDelete,
  shiftForInsert,
} from "../src/chapters.js";
import { buildPack, createRulesetLibrary, createDefaultRules, splitPack } from "../src/rules.js";

const ch = (...starts) => starts.map((start, i) => ({ name: `C${i + 1}`, start }));
const starts = (chapters) => chapters.map((c) => c.start);

test("renumberRooms numbers rooms by list position", () => {
  const rooms = [{ id: "07" }, { id: "x" }, { id: "01" }];
  renumberRooms(rooms);
  assert.deepEqual(rooms.map((r) => r.id), ["01", "02", "03"]);
});

test("normalizeChapters clamps, sorts stably and drops junk", () => {
  const out = normalizeChapters([{ name: "b", start: 9 }, null, { name: "a", start: 1 }, { name: 4, start: -2 }], 5);
  assert.deepEqual(out, [
    { name: "", start: 0 },
    { name: "a", start: 1 },
    { name: "b", start: 5 },
  ]);
  assert.deepEqual(normalizeChapters("nope", 3), []);
});

test("chapterIndexOf finds the chapter holding a room", () => {
  const chapters = ch(2, 2, 4);
  assert.equal(chapterIndexOf(chapters, 0), -1);
  assert.equal(chapterIndexOf(chapters, 2), 1); // first chapter is empty
  assert.equal(chapterIndexOf(chapters, 5), 2);
});

test("inserting a room keeps it in the chapter of the room before it", () => {
  assert.deepEqual(starts(shiftForInsert(ch(0, 2), 2, 4)), [0, 3]);
  assert.deepEqual(starts(shiftForInsert(ch(0, 2), 1, 4)), [0, 3]);
  // appending lands in the last chapter, even an empty trailing one
  assert.deepEqual(starts(shiftForInsert(ch(0, 4), 4, 4)), [0, 4]);
});

test("deleting a room pulls later chapters up", () => {
  assert.deepEqual(starts(shiftForDelete(ch(0, 2, 3), 1)), [0, 1, 2]);
  assert.deepEqual(starts(shiftForDelete(ch(0, 2), 2)), [0, 2]);
});

test("moving a room steps over a chapter line before swapping", () => {
  // rooms 0..3, chapter line above room 2
  let m = moveRoom(ch(2), 2, -1, 4);
  assert.equal(m.swapWith, null);
  assert.deepEqual(starts(m.chapters), [3]);
  m = moveRoom(ch(2), 1, 1, 4);
  assert.equal(m.swapWith, null);
  assert.deepEqual(starts(m.chapters), [1]);
  m = moveRoom(ch(2), 3, -1, 4);
  assert.equal(m.swapWith, 2);
  assert.equal(moveRoom([], 0, -1, 4), null);
  assert.equal(moveRoom([], 3, 1, 4), null);
  // room 0 can step out of a chapter that starts at the top
  assert.deepEqual(starts(moveRoom(ch(0), 0, -1, 4).chapters), [1]);
  // the last room can step into an empty chapter at the end
  assert.deepEqual(starts(moveRoom(ch(4), 3, 1, 4).chapters), [3]);
  // with two lines in a row, only the nearest one moves
  assert.deepEqual(starts(moveRoom(ch(2, 2), 2, -1, 4).chapters), [2, 3]);
  assert.deepEqual(starts(moveRoom(ch(2, 2), 1, 1, 4).chapters), [1, 2]);
});

test("chapter lines move without crossing each other or the list ends", () => {
  assert.deepEqual(starts(moveChapterLine(ch(1, 3), 0, -1, 5)), [0, 3]);
  assert.equal(moveChapterLine(ch(0, 3), 0, -1, 5), null);
  assert.deepEqual(starts(moveChapterLine(ch(1, 3), 0, 1, 5)), [2, 3]);
  assert.equal(moveChapterLine(ch(3, 3), 0, 1, 5), null);
  assert.equal(moveChapterLine(ch(5), 0, 1, 5), null);
});

test("addChapter puts the line above the selected room, after existing lines there", () => {
  const { chapters, index } = addChapter(ch(0, 2), 2, "new");
  assert.equal(index, 2);
  assert.deepEqual(starts(chapters), [0, 2, 2]);
  assert.equal(addChapter(ch(3), 1, "").index, 0);
});

test("listEntries interleaves chapter lines and rooms", () => {
  const e = listEntries(ch(1, 3, 3), 3);
  assert.deepEqual(
    e.map((x) => (x.kind === "room" ? `r${x.index}` : `c${x.index}:${x.roomCount}`)),
    ["r0", "c0:2", "r1", "r2", "c1:0", "c2:0"],
  );
});

test("chapterTitle includes the name when there is one", () => {
  assert.equal(chapterTitle([{ name: " Basics ", start: 0 }], 0), "Chapter 1 · Basics");
  assert.equal(chapterTitle([{ name: "", start: 0 }], 0), "Chapter 1");
});

test("packs carry chapters through export and import", () => {
  const library = createRulesetLibrary(createDefaultRules());
  assert.equal("chapters" in buildPack(library, []), false);
  const pack = buildPack(library, [], [{ name: "A", start: 0 }]);
  assert.deepEqual(splitPack(JSON.parse(JSON.stringify(pack))).chapters, [{ name: "A", start: 0 }]);
  assert.equal(splitPack([]).chapters, null);
});

test("dropRoom moves a room to any gap and keeps chapter lines in place", () => {
  // Shown as: r0 | C1 r1 r2 | C2 r3
  const chapters = ch(1, 3);
  // r0 to the very end joins C2
  assert.deepEqual(dropRoom(chapters, 0, 6, 4), { chapters: ch(0, 2), to: 3 });
  // r3 to the top is before every chapter
  assert.deepEqual(dropRoom(chapters, 3, 0, 4), { chapters: ch(2, 4), to: 0 });
  // r0 just below C1's line keeps its number but joins C1
  assert.deepEqual(dropRoom(chapters, 0, 2, 4), { chapters: ch(0, 3), to: 0 });
  // r2 above r1, inside the same chapter
  assert.deepEqual(dropRoom(chapters, 2, 2, 4), { chapters: ch(1, 3), to: 1 });
});

test("dropRoom does nothing when dropped where it already is", () => {
  assert.equal(dropRoom(ch(1), 0, 0, 3), null);
  assert.equal(dropRoom(ch(1), 0, 1, 3), null);
  assert.equal(dropRoom([], 9, 0, 3), null);
});
