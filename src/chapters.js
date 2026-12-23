/**
 * Room numbering and chapter dividers for the editor's room list.
 *
 * Rooms are numbered by their place in the list (01, 02, ...), so inserting
 * or reordering never leaves gaps or duplicate numbers.
 *
 * Chapters are dividers kept beside the room array, not inside it, so the
 * game keeps reading a plain list of rooms. Each chapter is `{ name, start }`
 * where `start` is the index of its first room. A chapter whose `start`
 * equals the next chapter's (or the room count) is empty, which is allowed:
 * you can lay out chapters first and fill them later. Rooms before the first
 * chapter are ungrouped.
 */

export const MAX_CHAPTER_NAME = 40;

/** The number a room shows for its place in the list. */
export function roomNumber(index) {
  return String(index + 1).padStart(2, "0");
}

/** Give every room the id of its place in the list. Mutates and returns `rooms`. */
export function renumberRooms(rooms) {
  rooms.forEach((room, i) => {
    room.id = roomNumber(i);
  });
  return rooms;
}

/** Clean saved or imported chapters: valid names, starts clamped to the room list, in order. */
export function normalizeChapters(raw, roomCount) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((ch) => ch && typeof ch === "object")
    .map((ch, order) => ({
      name: typeof ch.name === "string" ? ch.name.slice(0, MAX_CHAPTER_NAME) : "",
      start: Math.max(0, Math.min(roomCount, Math.trunc(Number(ch.start)) || 0)),
      order,
    }))
    .sort((a, b) => a.start - b.start || a.order - b.order)
    .map(({ name, start }) => ({ name, start }));
}

/** Index of the chapter that holds room `roomIndex`, or -1 if it is before every chapter. */
export function chapterIndexOf(chapters, roomIndex) {
  let found = -1;
  chapters.forEach((ch, i) => {
    if (ch.start <= roomIndex) found = i;
  });
  return found;
}

/**
 * A room was inserted at `index`. It joins the chapter of the room before it,
 * so chapters that start at or after `index` move down one.
 * `index === roomCount` (append) never shifts anything, so a new room at the
 * end lands in the last chapter, even an empty one.
 */
export function shiftForInsert(chapters, index, roomCountBefore) {
  return chapters.map((ch) =>
    ch.start >= index && !(index === roomCountBefore && ch.start === index) ? { ...ch, start: ch.start + 1 } : ch,
  );
}

/** The room at `index` was removed. */
export function shiftForDelete(chapters, index) {
  return chapters.map((ch) => (ch.start > index ? { ...ch, start: ch.start - 1 } : ch));
}

/**
 * Move a room one step up (-1) or down (+1). When a chapter line is in the
 * way the room steps over the line into the next chapter and keeps its number;
 * otherwise it swaps with its neighbour.
 *
 * Returns `{ chapters, swapWith }`: `swapWith` is the neighbour's index to swap
 * with, or null when only a chapter line moved. Returns null if the room
 * cannot move that way.
 */
export function moveRoom(chapters, roomIndex, dir, roomCount) {
  if (dir < 0) {
    // Nearest line above the room: the last chapter starting exactly here
    let line = -1;
    chapters.forEach((ch, i) => {
      if (ch.start === roomIndex) line = i;
    });
    if (line >= 0) {
      return { chapters: chapters.map((ch, i) => (i === line ? { ...ch, start: ch.start + 1 } : ch)), swapWith: null };
    }
    if (roomIndex <= 0) return null;
    return { chapters, swapWith: roomIndex - 1 };
  }
  // Nearest line below the room: the first chapter starting right after it
  const line = chapters.findIndex((ch) => ch.start === roomIndex + 1);
  if (line >= 0 && roomIndex + 1 <= roomCount) {
    return { chapters: chapters.map((ch, i) => (i === line ? { ...ch, start: ch.start - 1 } : ch)), swapWith: null };
  }
  if (roomIndex >= roomCount - 1) return null;
  return { chapters, swapWith: roomIndex + 1 };
}

/**
 * Drop room `roomIndex` into gap `gap` of the displayed list (listEntries order):
 * gap 0 is above the first line, gap n is below the nth. Chapter lines stay put,
 * so the room joins whichever chapter it lands in.
 *
 * Returns `{ chapters, to }` (`to` is the room's new index), or null if nothing changes.
 */
export function dropRoom(chapters, roomIndex, gap, roomCount) {
  const entries = listEntries(chapters, roomCount);
  const from = entries.findIndex((e) => e.kind === "room" && e.index === roomIndex);
  if (from < 0 || gap === from || gap === from + 1) return null;
  const [moved] = entries.splice(from, 1);
  entries.splice(gap > from ? gap - 1 : gap, 0, moved);
  const next = [];
  let to = 0;
  let roomsAbove = 0;
  for (const entry of entries) {
    if (entry.kind === "chapter") {
      next.push({ ...entry.chapter, start: roomsAbove });
    } else {
      if (entry === moved) to = roomsAbove;
      roomsAbove++;
    }
  }
  return { chapters: next, to };
}

/** Whether moveRoom would do anything. */
export function canMoveRoom(chapters, roomIndex, dir, roomCount) {
  return moveRoom(chapters, roomIndex, dir, roomCount) !== null;
}

/**
 * Move a chapter line up (-1) or down (+1) by one room, without passing
 * another chapter line or leaving the list.
 */
export function moveChapterLine(chapters, chapterIndex, dir, roomCount) {
  const ch = chapters[chapterIndex];
  if (!ch) return null;
  const min = chapterIndex > 0 ? chapters[chapterIndex - 1].start : 0;
  const max = chapterIndex < chapters.length - 1 ? chapters[chapterIndex + 1].start : roomCount;
  const start = ch.start + dir;
  if (start < min || start > max) return null;
  return chapters.map((c, i) => (i === chapterIndex ? { ...c, start } : c));
}

/** Add a chapter line right above room `roomIndex`, after any lines already there. */
export function addChapter(chapters, roomIndex, name) {
  const next = chapters.map((ch) => ({ ...ch }));
  let at = next.findIndex((ch) => ch.start > roomIndex);
  if (at < 0) at = next.length;
  next.splice(at, 0, { name, start: roomIndex });
  return { chapters: next, index: at };
}

/**
 * The room list in display order: chapter lines and rooms interleaved.
 * Each entry is `{ kind: "chapter", index, chapter, roomCount }` or
 * `{ kind: "room", index }`.
 */
export function listEntries(chapters, roomCount) {
  const entries = [];
  let c = 0;
  const pushChaptersAt = (pos) => {
    while (c < chapters.length && chapters[c].start === pos) {
      const end = c + 1 < chapters.length ? chapters[c + 1].start : roomCount;
      entries.push({ kind: "chapter", index: c, chapter: chapters[c], roomCount: end - chapters[c].start });
      c++;
    }
  };
  for (let r = 0; r < roomCount; r++) {
    pushChaptersAt(r);
    entries.push({ kind: "room", index: r });
  }
  pushChaptersAt(roomCount);
  return entries;
}

/** The label a chapter line shows: "Chapter 2" plus its name if it has one. */
export function chapterTitle(chapters, chapterIndex) {
  const ch = chapters[chapterIndex];
  const base = `Chapter ${chapterIndex + 1}`;
  return ch && ch.name.trim() ? `${base} · ${ch.name.trim()}` : base;
}
