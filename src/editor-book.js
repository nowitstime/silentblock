import { HARDEST_ROOMS, IDEA_ROOMS } from "./book-levels.js";
import { BOOK, BOOK_GROUPS, BOOK_SAMPLE, HARDEST_TABLE, IDEA_BOOK, bookEntry, demoRoom, describeLevel } from "./book.js";
import { DIRECTIONS } from "./constants.js";
import { createInitialState, step } from "./engine.js";
import { drawRoomThumb } from "./renderer.js";
import { RULE_PRESETS, toStepOptions } from "./rules.js";

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const TABS = [
  { id: "ideas", label: "Ideas" },
  { id: "hardest", label: "How hard can it get" },
  { id: "basics", label: "Basic moves" },
];

/**
 * The book of moves popup and the "What this level tests" notes.
 *
 * - getTheme(): current theme id
 * - getRooms(): `[{ index, label, result }]` for the open pack; `result` is null until solved
 * - getBookRooms(): the rooms of the book's own pack, one chapter per idea in book order
 * - onOpenRoom(index): select that room in the open pack
 * - onOpenBookRoom(index): open the book's pack at that room
 */
export function createBook({ dialog, body, tabs, notes, notesBody, getTheme, getRooms, getBookRooms, onOpenRoom, onOpenBookRoom }) {
  let shownRoom = null;
  let tab = "ideas";

  function drawDemo(demo) {
    const row = el("div", "book-demo");
    const rules = toStepOptions(RULE_PRESETS[demo.preset ?? "pairs"].rules);
    const room = demoRoom(demo);
    const add = (blocks) => {
      const canvas = el("canvas");
      drawRoomThumb(canvas, { ...room, blocks }, getTheme(), demo.swipes.length > 1 ? 78 : 116, 34);
      row.appendChild(canvas);
    };
    let state = createInitialState(room);
    add(state.blocks);
    for (const swipe of demo.swipes) {
      row.appendChild(el("span", "book-arrow", DIRECTIONS[swipe].arrow));
      state = step(state, swipe, rules).state;
      add(state.blocks);
    }
    return row;
  }

  function roomLinks(label, hits) {
    if (!hits.length) return null;
    const row = el("div", "book-rooms");
    row.appendChild(el("span", "", label));
    for (const { index, label: name } of hits) {
      const link = el("button", "book-room", name);
      link.type = "button";
      link.title = `Open room ${name}`;
      link.addEventListener("click", () => {
        dialog.close();
        onOpenRoom(index);
      });
      row.appendChild(link);
    }
    return row;
  }

  /** A picture of one of the book's own rooms that opens it when clicked. */
  function levelButton(index, caption) {
    const button = el("button", "book-level");
    button.type = "button";
    button.title = "Open this level in the editor";
    const canvas = el("canvas");
    drawRoomThumb(canvas, getBookRooms()[index], getTheme(), 86, 28);
    button.append(canvas, el("span", "", caption));
    button.addEventListener("click", () => {
      dialog.close();
      onOpenBookRoom(index);
    });
    return button;
  }

  const labelled = (label, text) => {
    const p = el("p");
    p.append(el("b", "", `${label} `), text);
    return p;
  };

  function renderIdeas(rooms) {
    body.appendChild(
      el("p", "book-intro", "What follows when you combine the basic moves. Each one was checked by computer, and each has three levels to open, easy to hard."),
    );
    const grid = el("div", "book-grid is-wide");
    let index = 0;
    for (const idea of IDEA_BOOK) {
      const card = el("article", "book-card");
      card.id = `book-${idea.id}`;
      const levels = el("div", "book-levels");
      IDEA_ROOMS[idea.id].forEach((room) => {
        levels.appendChild(levelButton(index, `${room.moves} swipes`));
        index += 1;
      });
      card.append(
        el("h4", "", idea.name),
        el("p", "book-claim", idea.claim),
        levels,
        labelled("Why:", idea.why),
        labelled("Build one:", idea.make),
        el("div", "book-common", `Checked: ${idea.checked}`),
      );
      const links = roomLinks("In this pack", rooms.filter((r) => r.result?.ideas?.[idea.id]));
      if (links) card.appendChild(links);
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  function renderHardest() {
    body.appendChild(
      el("p", "book-intro", "Every possible 4×4 room with two dots and one goal was solved. This is the longest any of them can take, in swipes."),
    );
    const table = el("table", "book-table");
    const head = el("tr");
    head.appendChild(el("th", "", "Walls"));
    for (const n of HARDEST_TABLE.walls) head.appendChild(el("th", "", String(n)));
    table.appendChild(head);
    for (const { label, moves } of HARDEST_TABLE.rows) {
      const row = el("tr");
      row.appendChild(el("th", "", label));
      const top = Math.max(...moves);
      for (const n of moves) row.appendChild(el("td", n === top ? "is-top" : "", String(n)));
      table.appendChild(row);
    }
    const scroll = el("div", "book-table-wrap");
    scroll.appendChild(table);
    const lessons = el("ul", "book-lessons");
    for (const text of HARDEST_TABLE.lessons) lessons.appendChild(el("li", "", text));
    body.append(scroll, lessons, el("h3", "book-group", "Levels that reach the limit"));
    body.appendChild(el("p", "book-intro", "No room with the same size, number of walls and blocks takes longer. A long solution isn't always a fun one, so use these as raw material."));
    const levels = el("div", "book-levels is-loose");
    const first = getBookRooms().length - HARDEST_ROOMS.length;
    HARDEST_ROOMS.forEach((room, i) => levels.appendChild(levelButton(first + i, `${room.moves} swipes. ${room.about}`)));
    body.appendChild(levels);
  }

  function renderBasics(rooms) {
    body.appendChild(
      el(
        "p",
        "book-intro",
        `The building blocks, named from the solutions of ${BOOK_SAMPLE.toLocaleString("en-US")} generated Pairs levels. ` +
          "A move is needed when a level can't be solved without it.",
      ),
    );
    for (const group of BOOK_GROUPS) {
      body.appendChild(el("h3", "book-group", group.label));
      const grid = el("div", "book-grid");
      for (const move of BOOK.filter((m) => m.group === group.id)) {
        const card = el("article", "book-card");
        card.id = `book-${move.id}`;
        card.append(el("h4", "", move.name), drawDemo(move.demo), el("p", "", move.what), labelled("Level idea:", move.idea));
        const links = roomLinks("Needed in", rooms.filter((r) => r.result?.study?.needed?.includes(move.id)));
        if (links) card.appendChild(links);
        const common = move.needed >= 1 ? `Needed in ${move.needed}% of generated Pairs levels` : "Almost never needed in generated Pairs levels";
        card.appendChild(el("div", "book-common", common));
        grid.appendChild(card);
      }
      body.appendChild(grid);
    }
  }

  function render() {
    tabs.replaceChildren();
    for (const { id, label } of TABS) {
      const button = el("button", "book-tab", label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(id === tab));
      button.addEventListener("click", () => {
        tab = id;
        render();
        body.scrollTop = 0;
      });
      tabs.appendChild(button);
    }
    body.replaceChildren();
    const rooms = getRooms();
    if (tab === "ideas") renderIdeas(rooms);
    else if (tab === "hardest") renderHardest();
    else renderBasics(rooms);
    if (tab !== "hardest" && rooms.some((r) => !r.result)) {
      body.appendChild(el("p", "book-intro", "Run Check All Rooms to also list which of this pack's rooms use each one."));
    }
  }

  /** Open the book, at the entry with this id if there is one. */
  function open(id) {
    if (id) tab = bookEntry(id) ? "basics" : "ideas";
    render();
    if (!dialog.open) dialog.showModal();
    body.scrollTop = 0;
    const card = id && document.getElementById(`book-${id}`);
    if (card) {
      card.classList.add("is-focus");
      card.scrollIntoView({ block: "center" });
    }
  }

  function chip(id, name, className, title) {
    const button = el("button", `note-move ${className}`.trim(), name);
    button.type = "button";
    button.title = title;
    button.addEventListener("click", () => open(id));
    return button;
  }

  function moveChips(label, ids, className = "") {
    const row = el("div", "note-moves");
    row.appendChild(el("span", "note-label", label));
    for (const id of ids) row.appendChild(chip(id, bookEntry(id).name, className, `${bookEntry(id).what} (opens the book)`));
    return row;
  }

  /**
   * Fill the notes for the selected room. `result` is its solver result, or null. The notes give
   * the answer away, so they fold shut whenever `roomKey` says another room was opened.
   */
  function renderNotes(result, roomKey) {
    if (roomKey !== shownRoom) notes.open = false;
    shownRoom = roomKey;
    notesBody.replaceChildren();
    const described = describeLevel(result);
    if (!described) {
      const why = result ? "There is nothing to describe until this level can be solved." : "Analyze the room to see what it tests.";
      notesBody.appendChild(el("p", "", why));
      return;
    }
    for (const { id, name, text } of described.ideas) {
      const item = el("div", "note-idea");
      item.append(chip(id, name, "is-main", "Opens the book"), el("p", "", `${text[0].toUpperCase()}${text.slice(1)}.`));
      notesBody.appendChild(item);
    }
    notesBody.appendChild(el("p", "", described.text));
    if (described.main.length) notesBody.appendChild(moveChips("Main moves", described.main));
    if (described.needed.length) notesBody.appendChild(moveChips("Also needed", described.needed));
    if (described.optional.length) notesBody.appendChild(moveChips("Seen, not needed", described.optional, "is-optional"));

    const steps = el("ol", "note-steps");
    for (const s of result.study.steps) {
      const names = s.moves.map((id) => bookEntry(id).name);
      if (s.merges && !names.length) names.push("Merge");
      const item = el("li");
      item.append(el("b", "", DIRECTIONS[s.direction].arrow), ` ${names.join(", ") || "Move along"}`);
      steps.appendChild(item);
    }
    notesBody.append(el("div", "note-label", "Swipe by swipe"), steps);
  }

  return { open, renderNotes };
}
