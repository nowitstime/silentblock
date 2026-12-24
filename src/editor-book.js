import { BOOK, BOOK_GROUPS, BOOK_SAMPLE, bookEntry, demoRoom, describeLevel } from "./book.js";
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

/**
 * The book of moves popup and the "What this level tests" notes.
 *
 * - getTheme(): current theme id
 * - getRooms(): `[{ index, label, result }]` for the open pack; `result` is null until solved
 * - onOpenRoom(index): select that room
 */
export function createBook({ dialog, body, notes, notesBody, getTheme, getRooms, onOpenRoom }) {
  let shownRoom = null;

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

  function roomLinks(id, rooms) {
    const row = el("div", "book-rooms");
    const hits = rooms.filter((r) => r.result?.study?.needed?.includes(id));
    if (!hits.length) return null;
    row.appendChild(el("span", "", "Needed in"));
    for (const { index, label } of hits) {
      const link = el("button", "book-room", label);
      link.type = "button";
      link.title = `Open room ${label}`;
      link.addEventListener("click", () => {
        dialog.close();
        onOpenRoom(index);
      });
      row.appendChild(link);
    }
    return row;
  }

  function howCommon(needed) {
    if (needed >= 1) return `Needed in ${needed}% of generated Pairs levels`;
    return "Almost never needed in generated Pairs levels";
  }

  function render() {
    const rooms = getRooms();
    const unread = rooms.filter((r) => !r.result).length;
    body.replaceChildren();
    body.appendChild(
      el(
        "p",
        "tool-hint",
        `These come from solving ${BOOK_SAMPLE.toLocaleString("en-US")} generated Pairs levels and naming what their solutions kept doing. ` +
          "A move is needed when a level can't be solved without it." +
          (unread ? " Run Check All Rooms to list which of this pack's rooms need each move." : ""),
      ),
    );
    for (const group of BOOK_GROUPS) {
      body.appendChild(el("h3", "book-group", group.label));
      const grid = el("div", "book-grid");
      for (const move of BOOK.filter((m) => m.group === group.id)) {
        const card = el("article", "book-card");
        card.id = `move-${move.id}`;
        const idea = el("p", "book-idea");
        idea.append(el("b", "", "Level idea: "), move.idea);
        card.append(el("h4", "", move.name), drawDemo(move.demo), el("p", "", move.what), idea);
        const links = roomLinks(move.id, rooms);
        if (links) card.appendChild(links);
        card.appendChild(el("div", "book-common", howCommon(move.needed)));
        grid.appendChild(card);
      }
      body.appendChild(grid);
    }
  }

  function open(id) {
    render();
    if (!dialog.open) dialog.showModal();
    const card = id && document.getElementById(`move-${id}`);
    if (card) {
      card.classList.add("is-focus");
      card.scrollIntoView({ block: "center" });
    } else {
      body.scrollTop = 0;
    }
  }

  function moveChips(label, ids, className = "") {
    const row = el("div", "note-moves");
    row.appendChild(el("span", "note-label", label));
    for (const id of ids) {
      const chip = el("button", `note-move ${className}`.trim(), bookEntry(id).name);
      chip.type = "button";
      chip.title = `${bookEntry(id).what} (opens the book)`;
      chip.addEventListener("click", () => open(id));
      row.appendChild(chip);
    }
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
    notesBody.appendChild(el("p", "", described.text));
    if (described.main.length) notesBody.appendChild(moveChips("Main", described.main, "is-main"));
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
