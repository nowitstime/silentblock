import { challengeLabel } from "./challenge.js";
import {
  DEFAULT_THEME,
  DIRECTIONS,
  GLYPH_META,
  STORAGE_KEYS,
  THEMES,
  TILES,
  getTheme,
} from "./constants.js";
import { cloneState, createInitialState, step } from "./engine.js";
import { createInputController } from "./input.js";
import {
  DEFAULT_LEVELS,
  cloneLevels,
  MAX_ROOM_SIZE,
  MIN_ROOM_SIZE,
  createEmptyLevel,
  normalizeLevel,
  resizeLevel,
  validateLevel,
} from "./levels.js";
import {
  AXIS_OPTIONS,
  DIRECTION_OPTIONS,
  MAX_SHARP_STEPS,
  RESULT_BOX_OPTIONS,
  RULE_PRESETS,
  RULE_BOX_OPTIONS,
  activeRuleset,
  buildPack,
  createDefaultRules,
  createRulesetLibrary,
  normalizeRulesetLibrary,
  uniqueRulesetId,
  uniqueRulesetName,
  normalizeRecipe,
  normalizeRules,
  splitPack,
  toStepOptions,
  validateRules,
} from "./rules.js";
import { BoardRenderer, DEFAULT_WALL_STYLE, WALL_STYLES, drawRoomThumb, setMotionScale } from "./renderer.js";
import { eraseAt, eraseLayerAt, pickStampAt } from "./brush.js";
import { createBook } from "./editor-book.js";
import { createBrushPanel } from "./editor-brush.js";
import { createPackSwitcher, listPackGroups, openPackRef, resolvePackRef } from "./pack-switcher.js";
import { FIRST_PACK_NAME, browserStorage, createPackStore, unpack } from "./packs.js";
import { createSolverClient } from "./solver-client.js";
import { STARTER_PACKS } from "./starter-packs.js";
import {
  MAX_CHAPTER_NAME,
  addChapter,
  canMoveRoom,
  chapterIndexOf,
  chapterTitle,
  dropRoom,
  listEntries,
  moveChapterLine,
  moveRoom,
  normalizeChapters,
  renumberRooms,
  roomNumber,
  shiftForDelete,
  shiftForInsert,
} from "./chapters.js";

function applyDocumentTheme(themeId) {
  const theme = getTheme(themeId);
  const root = document.documentElement.style;
  root.setProperty("--page-bg", theme.pageBg);
  root.setProperty("--panel-bg", theme.panelBg);
  root.setProperty("--panel-border", theme.panelBorder);
  root.setProperty("--text", theme.text);
  root.setProperty("--text-muted", theme.textMuted);
  root.setProperty("--accent-bg", theme.accentBg);
  root.setProperty("--accent-text", theme.accentText);
  return theme.id;
}

const BACKUP_KEY = `${STORAGE_KEYS.EDITOR_ROOMS}.backup`;
let loadWarning = "";

function backupRawRooms(raw) {
  try {
    localStorage.setItem(BACKUP_KEY, raw);
  } catch {
    // Ignore storage errors
  }
}

// Saved packs. The open pack's own key is the master copy; the ROOMS / CHAPTERS /
// RULES keys mirror it, because that is where the loaders below read.
const packStore = createPackStore(browserStorage());

const openStarter = () => STARTER_PACKS.find((p) => p.id === packStore.starterId) ?? null;
// The open starter's content as loaded. While it still matches, there is nothing to save.
let starterBaseline = null;

/** Put the open pack into the mirror keys, so the loaders below pick it up. */
function mirrorOpenPack() {
  const pack = openStarter()?.pack ?? (packStore.activeId === null ? null : packStore.read(packStore.activeId));
  if (!pack) return;
  try {
    localStorage.setItem(STORAGE_KEYS.EDITOR_ROOMS, JSON.stringify(pack.rooms));
    localStorage.setItem(STORAGE_KEYS.EDITOR_CHAPTERS, JSON.stringify(pack.chapters ?? []));
    if (pack.rules) localStorage.setItem(STORAGE_KEYS.EDITOR_RULES, JSON.stringify(pack.rules));
    if (pack.rulesets) {
      const sets = { active: pack.activeRuleset, sets: pack.rulesets };
      localStorage.setItem(STORAGE_KEYS.EDITOR_RULESETS, JSON.stringify(sets));
    }
  } catch {
    // Ignore quota errors: the mirror already holds the last pack that fitted
  }
}

/**
 * Save the open pack under its own key, and say so if the browser refuses.
 * A starter pack is only being tried out until its content changes; the first
 * change turns it into a saved pack.
 */
function saveOpenPack() {
  const pack = buildPack(library, rooms, chapters);
  const starter = openStarter();
  let ok;
  if (starter) {
    if (JSON.stringify(pack) === starterBaseline) return;
    ok = keepStarter(starter.name) !== null;
  } else {
    ok = packStore.saveActive(pack);
  }
  packStatusEl.classList.toggle("is-error", !ok);
  if (!ok) packStatusEl.textContent = "Couldn't save: this browser's storage is full or blocked. Export the pack to keep it.";
  document.body.classList.toggle("save-failed", !ok);
}

/** Turn the open starter into a saved pack called `name`. Returns its entry, or null when storage refuses. */
function keepStarter(name) {
  const entry = packStore.add(name, buildPack(library, rooms, chapters));
  if (entry) {
    packStore.setActive(entry.id);
    renderPackPanel();
  }
  return entry;
}

/**
 * Load the saved pack. Invalid rooms are skipped individually (never the whole
 * pack), and whenever anything is dropped the raw saved data is copied to a
 * backup key first so a later auto-save can't destroy it.
 */
function loadSavedRooms() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEYS.EDITOR_ROOMS);
  } catch {
    return cloneLevels(DEFAULT_LEVELS);
  }
  if (!raw) return cloneLevels(DEFAULT_LEVELS);

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    backupRawRooms(raw);
    loadWarning = `Saved rooms were unreadable; a backup was kept in localStorage "${BACKUP_KEY}".`;
    return cloneLevels(DEFAULT_LEVELS);
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return cloneLevels(DEFAULT_LEVELS);

  const normalized = parsed.map((lvl, i) => normalizeLevel(lvl, i));
  const valid = normalized.filter((r) => validateLevel(r).valid);
  if (valid.length !== normalized.length) {
    backupRawRooms(raw);
    loadWarning = `Skipped ${normalized.length - valid.length} invalid saved room(s); the original data was backed up in localStorage "${BACKUP_KEY}".`;
  }
  return valid.length > 0 ? valid : cloneLevels(DEFAULT_LEVELS);
}

/** Save the room list. Rooms are renumbered by their place in the list first. */
function saveRooms(rooms) {
  renumberRooms(rooms);
  chapters = normalizeChapters(chapters, rooms.length);
  try {
    localStorage.setItem(STORAGE_KEYS.EDITOR_ROOMS, JSON.stringify(rooms));
    localStorage.setItem(STORAGE_KEYS.EDITOR_CHAPTERS, JSON.stringify(chapters));
  } catch {
    // Ignore quota errors
  }
  saveOpenPack();
}

function loadSavedChapters(roomCount) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_CHAPTERS);
    if (raw) return normalizeChapters(JSON.parse(raw), roomCount);
  } catch {
    // Ignore corrupt localStorage
  }
  return [];
}

/**
 * Load the named-ruleset library. Older saves only have a single ruleset under
 * EDITOR_RULES; that becomes the library's "Main" ruleset.
 */
function loadSavedLibrary() {
  let legacy = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_RULES);
    if (raw) legacy = normalizeRules(JSON.parse(raw));
  } catch {
    // Ignore corrupt localStorage and fall back to defaults
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_RULESETS);
    if (raw) return normalizeRulesetLibrary(JSON.parse(raw), legacy ?? createDefaultRules());
  } catch {
    // Ignore corrupt localStorage and fall back to defaults
  }
  return createRulesetLibrary(legacy ?? createDefaultRules());
}

/** Save every ruleset, and the active one where the game reads it. */
function saveLibrary() {
  try {
    localStorage.setItem(STORAGE_KEYS.EDITOR_RULESETS, JSON.stringify(library));
    localStorage.setItem(STORAGE_KEYS.EDITOR_RULES, JSON.stringify(activeRuleset(library).rules));
  } catch {
    // Ignore quota errors
  }
  saveOpenPack();
}

// ?slowmo=4 plays playtest animations at quarter speed, for inspecting motion.
setMotionScale(Number.parseFloat(new URLSearchParams(window.location.search).get("slowmo")));

function loadInitialTheme() {
  const params = new URLSearchParams(window.location.search);
  const queryTheme = params.get("theme");
  if (THEMES[queryTheme]) return queryTheme;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (THEMES[saved]) return saved;
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_THEME;
}

// DOM Elements
const themePillsEl = document.getElementById("theme-pills");
const togglePlaytestBtn = document.getElementById("toggle-playtest-btn");
const playPackLinkEl = document.getElementById("play-pack-link");
const roomListEl = document.getElementById("room-list");
const newRoomBtn = document.getElementById("new-room-btn");
const dupRoomBtn = document.getElementById("dup-room-btn");
const moveUpBtn = document.getElementById("move-up-btn");
const moveDownBtn = document.getElementById("move-down-btn");
const delRoomBtn = document.getElementById("del-room-btn");
const resetDefaultsBtn = document.getElementById("reset-defaults-btn");

const modeBadgeEl = document.getElementById("mode-badge");
const stageInfoEl = document.getElementById("stage-info");
const toggleCoordsBtn = document.getElementById("toggle-coords-btn");
const playUndoBtn = document.getElementById("play-undo-btn");
const playResetBtn = document.getElementById("play-reset-btn");
const canvasWrapEl = document.getElementById("editor-canvas-wrap");
const canvasEl = document.getElementById("editor-canvas");
const playtestBannerEl = document.getElementById("playtest-banner");

const checkSolvableBtn = document.getElementById("check-solvable-btn");
const replaySolutionBtn = document.getElementById("replay-solution-btn");
const stepPrevBtn = document.getElementById("step-prev-btn");
const stepNextBtn = document.getElementById("step-next-btn");
const stepInfoEl = document.getElementById("step-info");
const solutionControlsEl = document.getElementById("solution-controls");
const solverStatsEl = document.getElementById("solver-stats");
const solverCancelBtn = document.getElementById("solver-cancel-btn");
const solverProgressEl = document.getElementById("solver-progress");
const solverProgressTextEl = document.getElementById("solver-progress-text");
const solverBarFillEl = document.getElementById("solver-bar-fill");
const solverRulesetSelectEl = document.getElementById("solver-ruleset-select");
const compareRulesetsEl = document.getElementById("compare-rulesets");
const captureStartBtn = document.getElementById("capture-start-btn");
const rulesetSelectEl = document.getElementById("ruleset-select");
const rulesetNameInput = document.getElementById("ruleset-name-input");
const rulesetDupBtn = document.getElementById("ruleset-dup-btn");
const rulesetNewBtn = document.getElementById("ruleset-new-btn");
const rulesetDelBtn = document.getElementById("ruleset-del-btn");
const presetNewBtn = document.getElementById("preset-new-btn");
const solverResultEl = document.getElementById("solver-result");

const roomNumberEl = document.getElementById("room-number");
const addChapterBtn = document.getElementById("add-chapter-btn");
const autoCheckEl = document.getElementById("auto-check");
const roomNameInput = document.getElementById("room-name-input");
const widthSelect = document.getElementById("room-width-select");
const heightSelect = document.getElementById("room-height-select");
const borderWallsBtn = document.getElementById("border-walls-btn");
const clearInteriorBtn = document.getElementById("clear-interior-btn");

const exportRoomBtn = document.getElementById("export-room-btn");
const exportAllBtn = document.getElementById("export-all-btn");
const copyJsonBtn = document.getElementById("copy-json-btn");
const importJsonBtn = document.getElementById("import-json-btn");
const importNewBtn = document.getElementById("import-new-btn");
const jsonTextarea = document.getElementById("json-textarea");
const jsonStatusEl = document.getElementById("json-status");
const packStatusEl = document.getElementById("pack-status");
const checkAllBtn = document.getElementById("check-all-btn");
const checkAllResultEl = document.getElementById("check-all-result");

const ruleChainMergeEl = document.getElementById("rule-chain-merge");
const ruleSharpStepsEl = document.getElementById("rule-sharp-steps");
const ruleInheritBoxEl = document.getElementById("rule-inherit-box");
const recipeListEl = document.getElementById("recipe-list");
const addRecipeBtn = document.getElementById("add-recipe-btn");
const presetSelectEl = document.getElementById("rule-preset-select");
const loadPresetBtn = document.getElementById("load-preset-btn");
const toggleThinWallsBtn = document.getElementById("toggle-thin-walls-btn");
const rulesStatusEl = document.getElementById("rules-status");

for (let n = 1; n <= MAX_SHARP_STEPS; n++) {
  const opt = document.createElement("option");
  opt.value = String(n);
  opt.textContent = n === 1 ? "1 tile" : `${n} tiles`;
  ruleSharpStepsEl.appendChild(opt);
}

const editUndoBtn = document.getElementById("edit-undo-btn");
const editRedoBtn = document.getElementById("edit-redo-btn");

function addDimensionOption(select, n, unit) {
  const opt = document.createElement("option");
  opt.value = String(n);
  opt.textContent = `${n} ${n === 1 ? unit.slice(0, -1) : unit}`;
  select.appendChild(opt);
}

// Populate dimension selects (1..12, matching createEmptyLevel's limits)
for (let n = MIN_ROOM_SIZE; n <= MAX_ROOM_SIZE; n++) {
  addDimensionOption(widthSelect, n, "cols");
  addDimensionOption(heightSelect, n, "rows");
}

// Editor State
let activeThemeId = applyDocumentTheme(loadInitialTheme());
if (packStore.starterId !== null && !openStarter()) packStore.closeStarter();
mirrorOpenPack();
let rooms = renumberRooms(loadSavedRooms());
let chapters = loadSavedChapters(rooms.length);
let library = loadSavedLibrary();
let rules = activeRuleset(library).rules;
let selectedIndex = 0;
if (openStarter()) {
  starterBaseline = JSON.stringify(buildPack(library, rooms, chapters));
} else if (packStore.activeId === null) {
  // First visit since packs exist: what you were working on becomes the first pack
  const first = packStore.add(FIRST_PACK_NAME, buildPack(library, rooms, chapters));
  if (first) packStore.setActive(first.id);
}


let isPlaytest = false;
let playState = null;
let playUndoStack = [];
// Small FIFO so fast swipes/keys are played in order, never dropped
const MAX_QUEUED_DIRECTIONS = 3;
let playQueuedDirs = [];
let playMoveCount = 0;

let lastSolution = null;
let autoPlayTimers = [];
// Move index where playtest left the solution path (Infinity while still on it)
let solutionDivergeAt = Infinity;

const renderer = new BoardRenderer(canvasEl, {
  themeId: activeThemeId,
  padding: 18,
  maxTileSize: 120,
  showCoords: false,
  ghostOuterWalls: true,
});

// Brush: tools, options, recent brushes and their shortcuts live in editor-brush.js
const brushPanel = createBrushPanel({
  getThemeId: () => activeThemeId,
  isEnabled: () => !isPlaytest && !isDialogOpen(),
  onChange: () => {
    renderer.setHoverPreview(brushPanel.stamp());
    canvasEl.dataset.tool = brushPanel.brush.tool;
  },
});
renderer.setHoverPreview(brushPanel.stamp());
canvasEl.dataset.tool = brushPanel.brush.tool;

function currentRoom() {
  return rooms[selectedIndex];
}

function clearAutoPlay() {
  for (const id of autoPlayTimers) clearTimeout(id);
  autoPlayTimers = [];
}

function updatePlayPackLink() {
  const pack = encodeURIComponent(openPackRef(packStore) ?? "editor");
  playPackLinkEl.href = `./index.html?pack=${pack}&theme=${encodeURIComponent(activeThemeId)}`;
}

function renderThemePills() {
  themePillsEl.innerHTML = "";
  for (const theme of Object.values(THEMES)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn btn-sm${theme.id === activeThemeId ? " is-active" : ""}`;
    btn.textContent = theme.label;
    btn.addEventListener("click", () => {
      activeThemeId = applyDocumentTheme(theme.id);
      try {
        localStorage.setItem(STORAGE_KEYS.THEME, activeThemeId);
      } catch {
        // Ignore storage errors
      }
      renderer.setTheme(activeThemeId);
      updatePlayPackLink();
      renderThemePills();
      brushPanel.refresh();
      renderRoomList();
    });
    themePillsEl.appendChild(btn);
  }
}

let shownRoomIndex = -1;

function renderRoomList() {
  // A solver result arriving mid-drag must not replace the row being dragged
  if (roomDrag?.active) {
    roomDrag.renderAfter = true;
    return;
  }
  const scrollTop = roomListEl.scrollTop;
  roomListEl.innerHTML = "";
  for (const entry of listEntries(chapters, rooms.length)) {
    if (entry.kind === "chapter") {
      roomListEl.appendChild(renderChapterRow(entry));
      continue;
    }
    const idx = entry.index;
    const room = rooms[idx];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `room-item${idx === selectedIndex ? " is-selected" : ""}`;
    btn.dataset.index = String(idx);
    const thumb = document.createElement("canvas");
    thumb.className = "room-thumb";
    drawRoomThumb(thumb, room, activeThemeId);
    const text = document.createElement("span");
    text.className = "room-item-text";
    text.innerHTML = `<span class="room-item-title"><span class="room-item-id">${escapeHtml(room.id)}</span>${escapeHtml(room.name || "")}</span>`;
    text.appendChild(roomSummary(room));
    const grip = document.createElement("span");
    grip.className = "room-grip";
    grip.setAttribute("aria-hidden", "true");
    btn.append(thumb, text, grip);
    btn.addEventListener("click", () => {
      selectRoom(idx);
      setRoomSheetOpen(false);
    });
    roomListEl.appendChild(btn);
  }
  roomListEl.scrollTop = scrollTop;
  if (shownRoomIndex !== selectedIndex) {
    shownRoomIndex = selectedIndex;
    roomListEl.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
  }

  renderRoomRail();
  renderCheckAll();
  moveUpBtn.disabled = !canMoveRoom(chapters, selectedIndex, -1, rooms.length);
  moveDownBtn.disabled = !canMoveRoom(chapters, selectedIndex, 1, rooms.length);
  delRoomBtn.disabled = rooms.length <= 1;
  if (roomNumberEl) roomNumberEl.textContent = roomLocation(selectedIndex);
}

/** Second line of a room row: size, fewest moves, and a badge only when something needs a look. */
function roomSummary(room) {
  const line = document.createElement("span");
  line.className = "room-item-meta";
  const parts = [`${room.width}×${room.height}`];
  const result = cachedResult(room);
  if (result?.status === "solvable") {
    parts.push(result.minMoves === null ? `≤${result.moves.length} moves` : plural(result.minMoves, "move"));
  }
  line.append(parts.join(" · "));
  if (result) {
    const badges = statBadges(result);
    const flagged = badges.filter((b) => b.tone === "bad" && !b.text.endsWith(" mv"));
    if (flagged.length) line.appendChild(renderBadges(flagged, "room-badges"));
    line.title = badges.map((b) => `${b.text}: ${b.title}`).join("\n");
  }
  return line;
}

// Drag a room to a new place. With a mouse the whole row drags; with touch only the grip
// does, so a finger on the row still scrolls the list.
const DRAG_START_PX = 5;
const DRAG_SCROLL_EDGE_PX = 36;
const dropLineEl = document.createElement("div");
dropLineEl.className = "room-drop-line";
let roomDrag = null; // { index, row, pointerId, startY, y, active, gap, renderAfter }

roomListEl.addEventListener("pointerdown", (e) => {
  const row = e.target.closest(".room-item");
  if (!row || e.button !== 0 || roomDrag) return;
  if (e.pointerType !== "mouse" && !e.target.closest(".room-grip")) return;
  roomDrag = { index: Number(row.dataset.index), row, pointerId: e.pointerId, startY: e.clientY, y: e.clientY, active: false };
});

function placeDropLine() {
  const rows = [...roomListEl.querySelectorAll(".room-item, .chapter-row")];
  let gap = rows.findIndex((row) => {
    const r = row.getBoundingClientRect();
    return roomDrag.y < r.top + r.height / 2;
  });
  if (gap < 0) gap = rows.length;
  roomDrag.gap = gap;
  const prev = rows[gap - 1];
  const next = rows[gap];
  dropLineEl.style.top = `${next ? next.offsetTop - 3 : prev.offsetTop + prev.offsetHeight + 1}px`;
}

function dragScrollStep() {
  if (!roomDrag?.active) return;
  const r = roomListEl.getBoundingClientRect();
  const over = Math.max(0, roomDrag.y - (r.bottom - DRAG_SCROLL_EDGE_PX)) - Math.max(0, r.top + DRAG_SCROLL_EDGE_PX - roomDrag.y);
  if (over !== 0) {
    roomListEl.scrollTop += Math.max(-12, Math.min(12, over / 3));
    placeDropLine();
  }
  requestAnimationFrame(dragScrollStep);
}

window.addEventListener("pointermove", (e) => {
  if (!roomDrag || e.pointerId !== roomDrag.pointerId) return;
  roomDrag.y = e.clientY;
  if (!roomDrag.active) {
    if (Math.abs(e.clientY - roomDrag.startY) < DRAG_START_PX) return;
    roomDrag.active = true;
    roomDrag.row.classList.add("is-dragging");
    document.body.classList.add("is-dragging-room");
    roomListEl.appendChild(dropLineEl);
    requestAnimationFrame(dragScrollStep);
  }
  placeDropLine();
});

function endRoomDrag(commit) {
  const drag = roomDrag;
  roomDrag = null;
  if (!drag?.active) return;
  drag.row.classList.remove("is-dragging");
  document.body.classList.remove("is-dragging-room");
  dropLineEl.remove();
  // Releasing over a row would also count as a click and select it
  const swallowClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener("click", swallowClick, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallowClick, { capture: true }), 0);

  const move = commit ? dropRoom(chapters, drag.index, drag.gap, rooms.length) : null;
  if (move) {
    recordHistory();
    const selectedRoom = currentRoom();
    chapters = move.chapters;
    const [room] = rooms.splice(drag.index, 1);
    rooms.splice(move.to, 0, room);
    selectedIndex = rooms.indexOf(selectedRoom);
    saveRooms(rooms);
  }
  if (move || drag.renderAfter) renderRoomList();
}

window.addEventListener("pointerup", (e) => {
  if (e.pointerId === roomDrag?.pointerId) endRoomDrag(true);
});
window.addEventListener("pointercancel", (e) => {
  if (e.pointerId === roomDrag?.pointerId) endRoomDrag(false);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && roomDrag?.active) endRoomDrag(false);
});

/** "Room 04 · Chapter 2 · Basics", for the selected room. */
function roomLocation(idx) {
  const ch = chapterIndexOf(chapters, idx);
  return ch < 0 ? `Room ${roomNumber(idx)}` : `Room ${roomNumber(idx)} · ${chapterTitle(chapters, ch)}`;
}

// Chapter lines: a named divider in the room list. Rename in place, nudge it up/down a room, or remove it.
function commitChapters(next) {
  recordHistory();
  chapters = next;
  saveRooms(rooms);
  renderRoomList();
}

function renderChapterRow({ index, chapter, roomCount }) {
  const row = document.createElement("div");
  row.className = "chapter-row";
  const num = document.createElement("span");
  num.className = "chapter-num";
  num.textContent = `Ch ${index + 1}`;
  row.title = `${chapterTitle(chapters, index)} · ${roomCount === 1 ? "1 room" : `${roomCount} rooms`}`;
  const name = document.createElement("input");
  name.type = "text";
  name.className = "chapter-name";
  name.maxLength = MAX_CHAPTER_NAME;
  name.value = chapter.name;
  name.placeholder = "Chapter name";
  name.setAttribute("aria-label", `Chapter ${index + 1} name`);
  let recorded = false;
  name.addEventListener("input", () => {
    if (!recorded) recordHistory();
    recorded = true;
    chapters[index].name = name.value;
    saveRooms(rooms);
    renderRoomRail();
    if (roomNumberEl) roomNumberEl.textContent = roomLocation(selectedIndex);
  });
  name.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "Escape") name.blur();
  });
  const count = document.createElement("span");
  count.className = "chapter-count";
  count.textContent = roomCount === 1 ? "1 room" : `${roomCount} rooms`;
  const tools = document.createElement("span");
  tools.className = "chapter-tools";
  const tool = (label, title, fn, disabled = false) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chapter-tool";
    b.innerHTML = label;
    b.title = title;
    b.setAttribute("aria-label", title);
    b.disabled = disabled;
    b.addEventListener("click", fn);
    tools.appendChild(b);
  };
  const up = moveChapterLine(chapters, index, -1, rooms.length);
  const down = moveChapterLine(chapters, index, 1, rooms.length);
  tool("&#8593;", "Move chapter line up (the room above joins this chapter)", () => up && commitChapters(up), !up);
  tool("&#8595;", "Move chapter line down (this chapter's first room leaves it)", () => down && commitChapters(down), !down);
  tool("&times;", "Remove chapter line (its rooms stay)", () =>
    commitChapters(chapters.filter((_, i) => i !== index)),
  );
  row.append(num, name, count, tools);
  return row;
}

addChapterBtn.addEventListener("click", () => {
  const { chapters: next, index } = addChapter(chapters, selectedIndex, "");
  commitChapters(next);
  // Start naming it straight away
  const inputs = roomListEl.querySelectorAll(".chapter-name");
  inputs[index]?.focus();
});

// Collapsible rooms: a rail of room numbers on desktop, a room bar + sheet on phones
const ROOMS_COLLAPSED_KEY = "silentblock.editor.roomsCollapsed";
const roomRailListEl = document.getElementById("room-rail-list");
const roomBarIdEl = document.getElementById("room-bar-id");
const roomBarLabelEl = document.getElementById("room-bar-label");
const roomBarChapterEl = document.getElementById("room-bar-chapter");
const roomPrevBtn = document.getElementById("room-prev-btn");
const roomNextBtn = document.getElementById("room-next-btn");
const roomSheetBtn = document.getElementById("room-sheet-btn");
const roomsCollapseBtn = document.getElementById("rooms-collapse-btn");
const roomsExpandBtn = document.getElementById("rooms-expand-btn");

function renderRoomRail() {
  roomRailListEl.innerHTML = "";
  for (const entry of listEntries(chapters, rooms.length)) {
    if (entry.kind === "chapter") {
      const line = document.createElement("div");
      line.className = "rail-chapter";
      line.title = chapterTitle(chapters, entry.index);
      line.textContent = `C${entry.index + 1}`;
      roomRailListEl.appendChild(line);
      continue;
    }
    const idx = entry.index;
    const room = rooms[idx];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `rail-room${idx === selectedIndex ? " is-selected" : ""}`;
    btn.textContent = room.id;
    btn.title = room.name || room.id;
    btn.setAttribute("aria-label", `Room ${room.id} ${room.name || ""}`.trim());
    btn.addEventListener("click", () => selectRoom(idx));
    roomRailListEl.appendChild(btn);
  }
  const room = currentRoom();
  const ch = chapterIndexOf(chapters, selectedIndex);
  roomBarIdEl.textContent = room.id;
  roomBarLabelEl.textContent = room.name || "";
  roomBarChapterEl.textContent = ch < 0 ? "" : chapterTitle(chapters, ch);
  roomPrevBtn.disabled = selectedIndex <= 0;
  roomNextBtn.disabled = selectedIndex >= rooms.length - 1;
}

const SOLVER_COLLAPSED_KEY = "silentblock.editor.solverCollapsed";
const solverCollapseBtn = document.getElementById("solver-collapse-btn");
const solverExpandBtn = document.getElementById("solver-expand-btn");
const solverRailStatsEl = document.getElementById("solver-rail-stats");

// The two side panels fold to thin rails on desktop (phones ignore these classes).
const SIDE_PANELS = {
  rooms: { className: "rooms-collapsed", key: ROOMS_COLLAPSED_KEY, button: roomsCollapseBtn },
  solver: { className: "solver-collapsed", key: SOLVER_COLLAPSED_KEY, button: solverCollapseBtn },
};

const isCollapsed = (name) => document.body.classList.contains(SIDE_PANELS[name].className);

function setCollapsed(name, collapsed) {
  const { className, key, button } = SIDE_PANELS[name];
  document.body.classList.toggle(className, collapsed);
  button.setAttribute("aria-expanded", String(!collapsed));
  try {
    localStorage.setItem(key, collapsed ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
  // The board column changed width
  requestAnimationFrame(() => {
    renderer.resize();
    renderer.render();
  });
}

function setRoomSheetOpen(open) {
  document.body.classList.toggle("rooms-sheet-open", open);
  roomSheetBtn.setAttribute("aria-expanded", String(open));
}

roomsCollapseBtn.addEventListener("click", () => {
  if (window.matchMedia("(max-width: 960px)").matches) setRoomSheetOpen(false);
  else setCollapsed("rooms", true);
});
roomsExpandBtn.addEventListener("click", () => setCollapsed("rooms", false));
solverCollapseBtn.addEventListener("click", () => setCollapsed("solver", true));
solverExpandBtn.addEventListener("click", () => setCollapsed("solver", false));

/** Hide both side panels, or bring both back once both are hidden. */
function toggleSidePanels() {
  const hide = !(isCollapsed("rooms") && isCollapsed("solver"));
  setCollapsed("rooms", hide);
  setCollapsed("solver", hide);
}
document.getElementById("rail-new-room-btn").addEventListener("click", () => newRoomBtn.click());
roomPrevBtn.addEventListener("click", () => selectedIndex > 0 && selectRoom(selectedIndex - 1));
roomNextBtn.addEventListener("click", () => selectedIndex < rooms.length - 1 && selectRoom(selectedIndex + 1));
roomSheetBtn.addEventListener("click", () =>
  setRoomSheetOpen(!document.body.classList.contains("rooms-sheet-open")),
);
const roomsBackdrop = document.createElement("div");
roomsBackdrop.className = "rooms-backdrop";
roomsBackdrop.addEventListener("click", () => setRoomSheetOpen(false));
document.body.appendChild(roomsBackdrop);
try {
  for (const { className, key, button } of Object.values(SIDE_PANELS)) {
    if (localStorage.getItem(key) !== "1") continue;
    document.body.classList.add(className);
    button.setAttribute("aria-expanded", "false");
  }
} catch {
  // Ignore storage errors
}

function escapeHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function syncFormFromRoom() {
  const room = currentRoom();
  roomNameInput.value = room.name || "";
  // Imported rooms may use sizes outside the preset range: add them so the select never shows blank
  if (![...widthSelect.options].some((o) => o.value === String(room.width))) {
    addDimensionOption(widthSelect, room.width, "cols");
  }
  if (![...heightSelect.options].some((o) => o.value === String(room.height))) {
    addDimensionOption(heightSelect, room.height, "rows");
  }
  widthSelect.value = String(room.width);
  heightSelect.value = String(room.height);
}

// Edit history (undo / redo for every room-pack and rules change)
const MAX_HISTORY = 100;
let undoHistory = [];
let redoHistory = [];

function snapshotPack() {
  return { rooms: JSON.stringify(rooms), chapters: JSON.stringify(chapters), library: JSON.stringify(library), selectedIndex };
}

function updateHistoryButtons() {
  editUndoBtn.disabled = undoHistory.length === 0;
  editRedoBtn.disabled = redoHistory.length === 0;
}

/** Call before mutating `rooms` / `selectedIndex` so the change can be undone. */
function recordHistory() {
  undoHistory.push(snapshotPack());
  if (undoHistory.length > MAX_HISTORY) undoHistory.shift();
  redoHistory = [];
  updateHistoryButtons();
}

function restoreSnapshot(snap) {
  if (isPlaytest) exitPlaytest();
  rooms = JSON.parse(snap.rooms);
  if (snap.chapters) chapters = normalizeChapters(JSON.parse(snap.chapters), rooms.length);
  selectedIndex = Math.min(snap.selectedIndex, rooms.length - 1);
  if (snap.library) {
    library = normalizeRulesetLibrary(JSON.parse(snap.library));
    rules = activeRuleset(library).rules;
    saveLibrary();
    renderRulesPanel();
    renderRulesetControls();
    clearCheckAll();
  }
  syncFormFromRoom();
  commitRoomEdit();
}

function undoEdit() {
  if (undoHistory.length === 0) return;
  redoHistory.push(snapshotPack());
  restoreSnapshot(undoHistory.pop());
  updateHistoryButtons();
}

function redoEdit() {
  if (redoHistory.length === 0) return;
  undoHistory.push(snapshotPack());
  restoreSnapshot(redoHistory.pop());
  updateHistoryButtons();
}

function renderBoard() {
  renderer.ghostOuterWalls = !isPlaytest;
  if (isPlaytest && playState) {
    renderer.setState(playState);
    stageInfoEl.textContent = `Moves: ${playMoveCount}`;
    playUndoBtn.disabled = playUndoStack.length === 0;
    captureStartBtn.disabled = playMoveCount === 0;
  } else {
    const room = currentRoom();
    renderer.setState(createInitialState(room));
    stageInfoEl.textContent = `${room.width}×${room.height} · ${room.blocks.length} blocks · ${room.sockets.length} sockets`;
  }
}

function commitRoomEdit() {
  // During a paint drag, only redraw; the save and room-list refresh happen once on pointerup.
  if (isDraggingPaint) {
    clearSolverOutput();
    renderBoard();
    return;
  }
  saveRooms(rooms);
  clearSolverOutput();
  clearCheckAll();
  renderRoomList();
  renderBoard();
  scheduleAutoCheck();
}

/**
 * Show the solver's verdict for the selected room under the active rules.
 * Results are cached by room content + rules, so an edit hides a stale result
 * and undoing the edit brings it straight back.
 */
function clearSolverOutput() {
  const room = currentRoom();
  const result = room ? cachedResult(room) : null;
  lastSolution = result && result.status === "solvable" && result.moves.length > 0 ? result : null;
  if (!result) {
    solverResultEl.textContent = '"Analyze Room" finds the shortest solution and measures how the room plays.';
    solverStatsEl.hidden = true;
    solverRailStatsEl.replaceChildren();
  } else {
    solverRailStatsEl.replaceChildren(renderBadges(statBadges(result), "rail-badges"));
    solverResultEl.textContent = describeResult(result);
    solverStatsEl.hidden = false;
    solverStatsEl.innerHTML = "";
    solverStatsEl.appendChild(renderBadges(statBadges(result), "stat-row"));
    const firstMoves = result.stats?.firstMoves;
    if (firstMoves) {
      const row = document.createElement("div");
      row.className = "first-moves";
      row.append("First move: ");
      for (const [dir, verdict] of Object.entries(firstMoves)) {
        const chip = document.createElement("span");
        chip.className = `first-move is-${verdict}`;
        chip.textContent = `${DIRECTIONS[dir].arrow} ${verdict === "win" ? "can win" : verdict}`;
        row.appendChild(chip);
      }
      solverStatsEl.appendChild(row);
    }
  }
  book.renderNotes(result, `${packStore.activeId}/${packStore.starterId}/${selectedIndex}`);
  updateStepInfo();
}

function resizeCurrentRoom(newW, newH) {
  recordHistory();
  rooms[selectedIndex] = resizeLevel(currentRoom(), newW, newH);
  commitRoomEdit();
}

function applyPaintAt(tile, forceErase = false) {
  if (!tile || isPlaytest) return;
  const room = currentRoom();
  const { x, y } = tile;
  const tool = forceErase ? "erase" : brushPanel.brush.tool;

  if (tool === "erase") {
    // The first non-empty tile of the stroke picks the layer; the rest of the drag
    // erases only that layer, so wiping blocks never strips the sockets beneath.
    strokeEraseLayer ??= eraseLayerAt(room, x, y);
    if (strokeEraseLayer && eraseAt(room, x, y, strokeEraseLayer)) commitRoomEdit();
    return;
  }

  const stamp = brushPanel.stamp();
  if (tool === "wall") {
    room.tiles[y][x] = TILES.WALL;
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
  } else if (tool === "floor") {
    room.tiles[y][x] = TILES.FLOOR;
  } else if (tool === "block") {
    room.tiles[y][x] = TILES.FLOOR;
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
    room.blocks.push({ x, y, box: stamp.box, glyph: stamp.glyph });
  } else if (tool === "socket") {
    room.tiles[y][x] = TILES.FLOOR;
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
    room.sockets.push({ x, y, glyph: stamp.glyph, box: stamp.box });
  } else {
    return;
  }

  commitRoomEdit();
}

// Playtest controls
function enterPlaytest() {
  clearAutoPlay();
  isPlaytest = true;
  playState = createInitialState(currentRoom());
  playUndoStack = [];
  playQueuedDirs = [];
  playMoveCount = 0;

  renderer.setHoverTile(null);
  document.body.classList.add("is-playtest");
  modeBadgeEl.textContent = "Playtest";
  modeBadgeEl.classList.add("is-play");
  togglePlaytestBtn.textContent = "Back to Edit";
  playUndoBtn.hidden = false;
  playResetBtn.hidden = false;
  captureStartBtn.hidden = false;
  solutionDivergeAt = Infinity;
  editUndoBtn.hidden = true;
  editRedoBtn.hidden = true;
  playtestBannerEl.hidden = true;
  renderBoard();
  updateStepInfo();
}

function exitPlaytest() {
  clearAutoPlay();
  isPlaytest = false;
  playState = null;
  playUndoStack = [];
  playQueuedDirs = [];
  playMoveCount = 0;

  document.body.classList.remove("is-playtest");
  modeBadgeEl.textContent = "Edit Mode";
  modeBadgeEl.classList.remove("is-play");
  togglePlaytestBtn.textContent = "Playtest";
  playUndoBtn.hidden = true;
  playResetBtn.hidden = true;
  captureStartBtn.hidden = true;
  solutionDivergeAt = Infinity;
  editUndoBtn.hidden = false;
  editRedoBtn.hidden = false;
  playtestBannerEl.hidden = true;
  renderBoard();
  updateStepInfo();
}

function executePlayDirection(dir) {
  if (!isPlaytest || !playState) return;
  if (renderer.isAnimating()) {
    if (playQueuedDirs.length < MAX_QUEUED_DIRECTIONS) playQueuedDirs.push(dir);
    return;
  }

  const prev = playState;
  const result = step(prev, dir, toStepOptions(rules));

  if (!result.moved) {
    // A queued no-op move must not stall the moves queued behind it
    if (playQueuedDirs.length > 0) executePlayDirection(playQueuedDirs.shift());
    return;
  }

  if (
    solutionDivergeAt === Infinity &&
    (!lastSolution || lastSolution.moves[playMoveCount] !== dir)
  ) {
    solutionDivergeAt = playMoveCount;
  }
  playUndoStack.push(cloneState(prev));
  playState = result.state;
  playMoveCount += 1;
  captureStartBtn.disabled = false;
  updateStepInfo();
  playUndoBtn.disabled = false;
  stageInfoEl.textContent = `Moves: ${playMoveCount}`;

  renderer.animateTransition(prev, playState, result.events, () => {
    if (result.won) {
      playtestBannerEl.textContent = `CLEARED IN ${playMoveCount} ${playMoveCount === 1 ? "MOVE" : "MOVES"}`;
      playtestBannerEl.hidden = false;
      playQueuedDirs = [];
      return;
    }
    playtestBannerEl.hidden = true;
    if (playQueuedDirs.length > 0) {
      executePlayDirection(playQueuedDirs.shift());
    }
  });
}

function handlePlayUndo() {
  if (!isPlaytest || playUndoStack.length === 0) return;
  clearAutoPlay();
  playQueuedDirs = [];
  playState = playUndoStack.pop();
  playMoveCount = Math.max(0, playMoveCount - 1);
  if (playMoveCount <= solutionDivergeAt) solutionDivergeAt = Infinity;
  playtestBannerEl.hidden = true;
  renderBoard();
  updateStepInfo();
}

function handlePlayReset() {
  if (!isPlaytest) return;
  enterPlaytest();
}

// Pointer painting in Edit Mode
let isDraggingPaint = false;
let dragErase = false;
let lastPaintedTile = null;
let strokeSnapshot = null;
let strokeStamp = null;
let strokeEraseLayer = null;

// Touch gestures (Procreate style): two-finger tap = undo, three-finger tap = redo.
const TAP_GESTURE_MS = 400;
const TAP_SLOP_PX = 14;
const touchPoints = new Map();
let tapGesture = null; // { start, fingers, moved }

canvasEl.addEventListener("contextmenu", (e) => {
  if (!isPlaytest) e.preventDefault();
});

/** Drop the stroke in progress, putting the room back as it was before it. */
function abandonStroke() {
  if (!isDraggingPaint) return;
  const snap = strokeSnapshot;
  isDraggingPaint = false;
  strokeSnapshot = null;
  lastPaintedTile = null;
  if (snap && snap.rooms !== JSON.stringify(rooms)) {
    rooms = JSON.parse(snap.rooms);
    commitRoomEdit();
  }
}

canvasEl.addEventListener("pointerdown", (e) => {
  if (isPlaytest) return;
  if (e.pointerType === "touch") {
    touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touchPoints.size >= 2) {
      // A second finger means a gesture, not paint: undo the first finger's dab.
      abandonStroke();
      tapGesture = tapGesture
        ? { ...tapGesture, fingers: Math.max(tapGesture.fingers, touchPoints.size) }
        : { start: performance.now(), fingers: touchPoints.size, moved: false };
      return;
    }
  }
  if (e.button !== 0 && e.button !== 2) return;
  const tile = renderer.clientToTile(e.clientX, e.clientY);
  if (!tile) return;
  if (e.altKey || brushPanel.brush.tool === "pick") {
    brushPanel.load(pickStampAt(currentRoom(), tile.x, tile.y));
    return;
  }
  isDraggingPaint = true;
  strokeSnapshot = snapshotPack();
  dragErase = e.button === 2;
  strokeStamp = dragErase ? null : brushPanel.stamp();
  strokeEraseLayer = null;
  lastPaintedTile = tile;
  canvasEl.setPointerCapture?.(e.pointerId);
  applyPaintAt(tile, dragErase);
});

/** Tiles on the line from a to b (inclusive of b, exclusive of a), so fast drags leave no gaps. */
function tilesBetween(a, b) {
  const out = [];
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i <= steps; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
    const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
    const prev = out[out.length - 1] ?? a;
    if (prev.x !== x || prev.y !== y) out.push({ x, y });
  }
  return out;
}

canvasEl.addEventListener("pointermove", (e) => {
  if (isPlaytest) return;
  if (tapGesture) {
    const start = touchPoints.get(e.pointerId);
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) tapGesture.moved = true;
    return;
  }
  const tile = renderer.clientToTile(e.clientX, e.clientY);
  if (e.pointerType !== "touch") renderer.setHoverTile(tile);
  if (!isDraggingPaint || !tile) return;
  if (lastPaintedTile && tile.x === lastPaintedTile.x && tile.y === lastPaintedTile.y) return;
  const path = lastPaintedTile ? tilesBetween(lastPaintedTile, tile) : [tile];
  lastPaintedTile = tile;
  for (const t of path) applyPaintAt(t, dragErase);
});

function endPaintStroke() {
  const changed =
    isDraggingPaint && strokeSnapshot && strokeSnapshot.rooms !== JSON.stringify(rooms);
  if (changed) {
    undoHistory.push(strokeSnapshot);
    if (undoHistory.length > MAX_HISTORY) undoHistory.shift();
    redoHistory = [];
    updateHistoryButtons();
    if (strokeStamp) brushPanel.noteUsed(strokeStamp);
  }
  strokeSnapshot = null;
  strokeStamp = null;
  strokeEraseLayer = null;
  isDraggingPaint = false;
  lastPaintedTile = null;
  if (changed) commitRoomEdit();
}

function endTouch(e) {
  if (e.pointerType !== "touch") return;
  touchPoints.delete(e.pointerId);
  if (!tapGesture || touchPoints.size > 0) return;
  const { start, fingers, moved } = tapGesture;
  tapGesture = null;
  if (moved || performance.now() - start > TAP_GESTURE_MS || isPlaytest) return;
  if (fingers >= 3) redoEdit();
  else undoEdit();
}

window.addEventListener("pointerup", (e) => {
  endTouch(e);
  endPaintStroke();
});
window.addEventListener("pointercancel", (e) => {
  endTouch(e);
  endPaintStroke();
});

// Edit-mode undo / redo shortcuts (playtest has its own undo via the input controller)
window.addEventListener("keydown", (e) => {
  if (isPlaytest || !(e.metaKey || e.ctrlKey)) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) {
    e.preventDefault();
    undoEdit();
  } else if ((key === "z" && e.shiftKey) || key === "y") {
    e.preventDefault();
    redoEdit();
  }
});

editUndoBtn.addEventListener("click", undoEdit);
editRedoBtn.addEventListener("click", redoEdit);

canvasEl.addEventListener("pointerleave", () => {
  if (!isPlaytest) renderer.setHoverTile(null);
});

// Unified Playtest Input Controller
createInputController({
  element: canvasWrapEl,
  onDirection: executePlayDirection,
  onUndo: handlePlayUndo,
  onReset: handlePlayReset,
  isEnabled: () => isPlaytest,
});

// Button wiring
togglePlaytestBtn.addEventListener("click", () => togglePlaytest());

playUndoBtn.addEventListener("click", handlePlayUndo);
playResetBtn.addEventListener("click", handlePlayReset);

// Wall style cycles Edge → Outside → Thick; the game reads the same setting
const WALL_STYLE_LABELS = {
  edge: ["Walls: Edge", "Walls on the board edge are a thin line; other walls are thick"],
  outside: ["Walls: Outside", "Walls joined to the board edge are a thin line; only free-standing walls are thick"],
  thick: ["Walls: Thick", "Every wall is a full tile"],
};
function applyWallStyle(style) {
  renderer.wallStyle = WALL_STYLES.includes(style) ? style : DEFAULT_WALL_STYLE;
  const [label, title] = WALL_STYLE_LABELS[renderer.wallStyle];
  toggleThinWallsBtn.textContent = label;
  toggleThinWallsBtn.title = `${title}. Click to switch (also used by the game).`;
  renderer.render();
}
try {
  applyWallStyle(localStorage.getItem(STORAGE_KEYS.WALL_STYLE));
} catch {
  applyWallStyle(DEFAULT_WALL_STYLE);
}
toggleThinWallsBtn.addEventListener("click", () => {
  const next = WALL_STYLES[(WALL_STYLES.indexOf(renderer.wallStyle) + 1) % WALL_STYLES.length];
  applyWallStyle(next);
  try {
    localStorage.setItem(STORAGE_KEYS.WALL_STYLE, next);
  } catch {
    // Ignore storage errors
  }
});

toggleCoordsBtn.addEventListener("click", () => {
  renderer.showCoords = !renderer.showCoords;
  toggleCoordsBtn.classList.toggle("is-active", renderer.showCoords);
  renderer.render();
});

// Room list management
newRoomBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  recordHistory();
  // New rooms go right after the selected one, in its chapter
  const at = selectedIndex + 1;
  chapters = shiftForInsert(chapters, at, rooms.length);
  rooms.splice(at, 0, createEmptyLevel(5, 5, roomNumber(at), ""));
  selectedIndex = at;
  syncFormFromRoom();
  commitRoomEdit();
});

dupRoomBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  recordHistory();
  const copy = normalizeLevel(currentRoom(), rooms.length);
  copy.name = copy.name ? `${copy.name} Copy` : "";
  chapters = shiftForInsert(chapters, selectedIndex + 1, rooms.length);
  rooms.splice(selectedIndex + 1, 0, copy);
  selectedIndex += 1;
  syncFormFromRoom();
  commitRoomEdit();
});

/** Move the selected room one step; at a chapter line it crosses into the next chapter. */
function moveSelectedRoom(dir) {
  const move = moveRoom(chapters, selectedIndex, dir, rooms.length);
  if (!move) return;
  recordHistory();
  chapters = move.chapters;
  if (move.swapWith !== null) {
    const [item] = rooms.splice(selectedIndex, 1);
    rooms.splice(move.swapWith, 0, item);
    selectedIndex = move.swapWith;
  }
  saveRooms(rooms);
  renderRoomList();
}

moveUpBtn.addEventListener("click", () => moveSelectedRoom(-1));
moveDownBtn.addEventListener("click", () => moveSelectedRoom(1));

delRoomBtn.addEventListener("click", () => {
  if (rooms.length <= 1) return;
  const room = currentRoom();
  if (!window.confirm(`Delete room ${room.id}${room.name ? ` "${room.name}"` : ""}? (Undo with Ctrl/Cmd+Z)`)) return;
  if (isPlaytest) exitPlaytest();
  recordHistory();
  chapters = shiftForDelete(chapters, selectedIndex);
  rooms.splice(selectedIndex, 1);
  selectedIndex = Math.min(selectedIndex, rooms.length - 1);
  syncFormFromRoom();
  commitRoomEdit();
});

resetDefaultsBtn.addEventListener("click", () => {
  if (!window.confirm(`Replace all ${rooms.length} rooms with the default sandbox rooms? (Undo with Ctrl/Cmd+Z)`)) return;
  if (isPlaytest) exitPlaytest();
  recordHistory();
  rooms = cloneLevels(DEFAULT_LEVELS);
  chapters = [];
  selectedIndex = 0;
  syncFormFromRoom();
  commitRoomEdit();
  jsonStatusEl.textContent = "Restored default sandbox rooms.";
});

// Room property controls
let textEditRecorded = false;
roomNameInput.addEventListener("focus", () => {
  textEditRecorded = false;
});
function recordTextEditOnce() {
  if (textEditRecorded) return;
  textEditRecorded = true;
  recordHistory();
}

roomNameInput.addEventListener("input", () => {
  recordTextEditOnce();
  currentRoom().name = roomNameInput.value;
  saveRooms(rooms);
  renderRoomList();
});

widthSelect.addEventListener("change", () => {
  if (isPlaytest) exitPlaytest();
  resizeCurrentRoom(Number(widthSelect.value), currentRoom().height);
});

heightSelect.addEventListener("change", () => {
  if (isPlaytest) exitPlaytest();
  resizeCurrentRoom(currentRoom().width, Number(heightSelect.value));
});

// Room settings sit right above the board, so hand the keyboard back to the brush and
// playtest shortcuts as soon as you are done with a field.
roomNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === "Escape") roomNameInput.blur();
});
for (const select of [widthSelect, heightSelect]) select.addEventListener("change", () => select.blur());
canvasWrapEl.addEventListener("pointerdown", () => {
  if (document.activeElement?.matches("input, select, textarea")) document.activeElement.blur();
});

borderWallsBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  recordHistory();
  const room = currentRoom();
  for (let y = 0; y < room.height; y++) {
    for (let x = 0; x < room.width; x++) {
      if (x === 0 || y === 0 || x === room.width - 1 || y === room.height - 1) {
        room.tiles[y][x] = TILES.WALL;
      }
    }
  }
  room.blocks = room.blocks.filter((b) => room.tiles[b.y][b.x] === TILES.FLOOR);
  room.sockets = room.sockets.filter((s) => room.tiles[s.y][s.x] === TILES.FLOOR);
  commitRoomEdit();
});

clearInteriorBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  recordHistory();
  const room = currentRoom();
  for (let y = 1; y < room.height - 1; y++) {
    for (let x = 1; x < room.width - 1; x++) {
      room.tiles[y][x] = TILES.FLOOR;
    }
  }
  room.blocks = [];
  room.sockets = [];
  commitRoomEdit();
});

// Solver: runs in a Web Worker, with progress, Cancel and a per-room result cache
const solver = createSolverClient();
const statsCache = new Map();
const MAX_CACHED_RESULTS = 600;
let solverBusy = false;
let cancelRequested = false;

function statsKey(room, ruleset) {
  return JSON.stringify([room.width, room.height, room.tiles, room.blocks, room.sockets, ruleset]);
}

function cachedResult(room, ruleset = rules) {
  return statsCache.get(statsKey(room, ruleset)) ?? null;
}

async function analyzeRoom(room, ruleset, onProgress) {
  const key = statsKey(room, ruleset);
  if (statsCache.has(key)) return statsCache.get(key);
  let result;
  const check = validateLevel(room);
  if (!check.valid) {
    result = { status: "invalid", solvable: false, minMoves: null, moves: [], error: check.errors[0], stats: null };
  } else {
    result = await solver.analyze(room, toStepOptions(ruleset), { onProgress });
  }
  if (result.status === "cancelled") return result;
  statsCache.set(key, result);
  if (statsCache.size > MAX_CACHED_RESULTS) statsCache.delete(statsCache.keys().next().value);
  return result;
}

const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function describeResult(res) {
  const st = res.stats;
  switch (res.status) {
    case "invalid":
      return `Invalid room: ${res.error}`;
    case "no_sockets":
      return "No sockets placed. Add at least one floor socket to solve.";
    case "already_solved":
      return "Already solved at the start (0 moves).";
    case "unsolvable":
      return `Unsolvable: all ${res.statesExplored.toLocaleString()} reachable boards checked.`;
    case "limit_reached":
      return `No solution within ${res.statesExplored.toLocaleString()} boards (search cap).`;
    case "solvable": {
      const arrows = res.moves.map((m) => DIRECTIONS[m].arrow).join(" ");
      const len = res.minMoves === null ? `${res.moves.length} moves (maybe not the shortest)` : plural(res.minMoves, "move");
      const partial = st && !st.complete ? " Search cap hit, so dead ends and first moves are unknown." : "";
      return `Solvable in ${len}: ${arrows}  (${res.statesExplored.toLocaleString()} boards).${partial}`;
    }
    default:
      return res.status;
  }
}

/** Short stat badges: [{ text, title, tone: "" | "warn" | "bad" }]. */
function statBadges(res) {
  const short = {
    invalid: "invalid",
    no_sockets: "no sockets",
    already_solved: "solved at start",
    unsolvable: "unsolvable",
    limit_reached: "search cap",
    cancelled: "cancelled",
  };
  if (res.status !== "solvable") {
    return [{ text: short[res.status] ?? res.status, title: describeResult(res), tone: "bad" }];
  }
  const st = res.stats ?? {};
  const badges = [];
  badges.push({
    text: res.minMoves === null ? `≤${res.moves.length} mv` : `${res.minMoves} mv`,
    title: "Fewest moves to win",
    tone: res.minMoves !== null && res.minMoves <= 1 ? "bad" : "",
  });
  if (res.challenge) {
    const { score } = res.challenge;
    badges.push({
      text: `${score.toFixed(1)} ${challengeLabel(score)}`,
      title: "Challenge from 0 to 10: how much longer simulated players need than the solution. An estimate",
      tone: "",
    });
  }
  if (typeof st.randomWinRate === "number") {
    badges.push({
      text: `${pct(st.randomWinRate)} rnd`,
      title: "Random-swipe win rate: how often 30 random swipes clear the room",
      tone: st.randomWinRate >= 0.6 ? "bad" : st.randomWinRate >= 0.3 ? "warn" : "",
    });
  }
  badges.push({
    text: st.shortestSolutions == null ? "? sol" : `${st.shortestSolutions} sol`,
    title: "Distinct shortest solutions. More than 1 can mean an unintended shortcut",
    tone: st.shortestSolutions > 1 ? "warn" : "",
  });
  badges.push({
    text: st.deadEndRate == null ? "? dead" : `${pct(st.deadEndRate)} dead`,
    title: "Dead-end rate: share of reachable boards that can no longer be solved",
    tone: "",
  });
  badges.push({
    text: st.fanOut == null ? "?/4 open" : `${st.fanOut}/4 open`,
    title: "First-move fan-out: how many of the 4 first moves can still lead to a win",
    tone: "",
  });
  return badges;
}

function renderBadges(badges, className) {
  const wrap = document.createElement("span");
  wrap.className = `stat-badges ${className}`;
  for (const b of badges) {
    const el = document.createElement("span");
    el.className = `stat-badge${b.tone ? ` is-${b.tone}` : ""}`;
    el.textContent = b.text;
    el.title = b.title;
    wrap.appendChild(el);
  }
  return wrap;
}

function setSolverBusy(busy) {
  solverBusy = busy;
  checkSolvableBtn.disabled = busy;
  checkAllBtn.disabled = busy;
  compareRulesetsEl.disabled = busy || library.sets.length < 2;
  solverCancelBtn.hidden = !busy;
  solverProgressEl.hidden = !busy;
  if (busy) setProgress(null, "Starting…");
}

function setProgress(fraction, text) {
  solverProgressEl.classList.toggle("is-indeterminate", fraction === null);
  solverBarFillEl.style.width = fraction === null ? "" : `${Math.round(fraction * 100)}%`;
  solverProgressTextEl.textContent = text;
}

solverCancelBtn.addEventListener("click", () => {
  cancelRequested = true;
  solver.cancel();
});

// Book of moves, and the hidden notes on what the selected room tests
const bookDialogEl = document.getElementById("book-dialog");
const bookPack = STARTER_PACKS.find((p) => p.id === "book");
const book = createBook({
  dialog: bookDialogEl,
  body: document.getElementById("book-body"),
  tabs: document.getElementById("book-tabs"),
  notes: document.getElementById("level-notes"),
  notesBody: document.getElementById("level-notes-body"),
  getTheme: () => activeThemeId,
  getRooms: () => rooms.map((room, index) => ({ index, label: String(room.id), result: cachedResult(room) })),
  getBookRooms: () => bookPack.pack.rooms,
  onOpenRoom: (index) => selectRoom(index),
  onOpenBookRoom: (index) => {
    // Edits to the book's levels live in their own saved copy, so this always shows the original
    if (packStore.starterId !== bookPack.id) openStarterPack(bookPack);
    selectRoom(index);
  },
});

const cloneRoom = (room) => JSON.parse(JSON.stringify(room));

/** Analyze the selected room. `auto` runs are quiet when cancelled, since a newer edit replaced them. */
async function analyzeCurrentRoom({ auto = false } = {}) {
  if (solverBusy) return;
  const room = cloneRoom(currentRoom());
  const ruleset = rules;
  cancelRequested = false;
  autoCheckRunning = auto;
  setSolverBusy(true);
  const res = await analyzeRoom(room, ruleset, ({ statesExplored, depth }) =>
    setProgress(null, `Room ${room.id}: ${statesExplored.toLocaleString()} boards explored (depth ${depth})`),
  );
  autoCheckRunning = false;
  setSolverBusy(false);
  renderRoomList();
  clearSolverOutput();
  renderCheckAll();
  if (res.status === "cancelled" && !auto) solverResultEl.textContent = "Analysis cancelled.";
  if (autoCheckPending) scheduleAutoCheck();
}

checkSolvableBtn.addEventListener("click", () => {
  clearTimeout(autoCheckTimer);
  analyzeCurrentRoom();
});

// Auto-check: analyze the room on its own once editing has paused for a moment.
// A newer edit cancels an auto-check that is still running and starts the wait again.
const AUTO_CHECK_DELAY_MS = 700;
const AUTO_CHECK_KEY = "silentblock.editor.autoCheck";
let autoCheckTimer = null;
let autoCheckRunning = false;
let autoCheckPending = false;

function scheduleAutoCheck() {
  clearTimeout(autoCheckTimer);
  autoCheckPending = false;
  if (!autoCheckEl.checked || isPlaytest) return;
  if (cachedResult(currentRoom())) return;
  if (solverBusy) {
    // Replace a stale auto-check; never interrupt one the user started
    if (autoCheckRunning) {
      cancelRequested = true;
      solver.cancel();
    }
    autoCheckPending = autoCheckRunning;
    return;
  }
  autoCheckTimer = setTimeout(() => {
    if (solverBusy || isPlaytest || isDraggingPaint || cachedResult(currentRoom())) return;
    analyzeCurrentRoom({ auto: true });
  }, AUTO_CHECK_DELAY_MS);
}

try {
  autoCheckEl.checked = localStorage.getItem(AUTO_CHECK_KEY) !== "0";
} catch {
  // Ignore storage errors
}
autoCheckEl.addEventListener("change", () => {
  try {
    localStorage.setItem(AUTO_CHECK_KEY, autoCheckEl.checked ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
  if (autoCheckEl.checked) scheduleAutoCheck();
  else clearTimeout(autoCheckTimer);
});

// Check All Rooms (optionally once per ruleset)
let checkAllVisible = false;
let checkAllCompare = false;

checkAllBtn.addEventListener("click", async () => {
  if (solverBusy) return;
  const compare = compareRulesetsEl.checked && library.sets.length > 1;
  const sets = compare ? library.sets.slice() : [activeRuleset(library)];
  const jobs = [];
  for (const set of sets) for (const room of rooms) jobs.push({ set, room: cloneRoom(room) });
  checkAllVisible = true;
  checkAllCompare = compare;
  cancelRequested = false;
  setSolverBusy(true);
  const started = performance.now();
  let done = 0;
  for (const { set, room } of jobs) {
    if (cancelRequested) break;
    const label = `${compare ? `${set.name} · ` : ""}Room ${room.id} (${done + 1}/${jobs.length})`;
    setProgress(done / jobs.length, label);
    const res = await analyzeRoom(room, set.rules, ({ statesExplored }) =>
      setProgress(done / jobs.length, `${label}: ${statesExplored.toLocaleString()} boards`),
    );
    if (res.status === "cancelled") break;
    done += 1;
    renderCheckAll();
    renderRoomList();
  }
  setSolverBusy(false);
  clearSolverOutput();
  renderCheckAll();
  const secs = ((performance.now() - started) / 1000).toFixed(1);
  checkAllResultEl.dataset.summary =
    done < jobs.length ? `Cancelled after ${done} of ${jobs.length} checks.` : `Checked ${plural(jobs.length, "room")} in ${secs} s.`;
  renderCheckAll();
});

function selectRoom(idx) {
  if (isPlaytest) exitPlaytest();
  selectedIndex = idx;
  clearSolverOutput();
  syncFormFromRoom();
  renderRoomList();
  renderBoard();
  scheduleAutoCheck();
}

// Watch, and step through, the shortest solution (uses playtest mode)
function updateStepInfo() {
  if (!lastSolution) {
    solutionControlsEl.hidden = true;
    return;
  }
  solutionControlsEl.hidden = false;
  const moves = lastSolution.moves;
  const at = isPlaytest ? playMoveCount : 0;
  const offPath = isPlaytest && solutionDivergeAt !== Infinity;
  stepInfoEl.innerHTML = "";
  const seq = document.createElement("span");
  seq.className = "sol-moves";
  moves.forEach((m, i) => {
    const el = document.createElement("span");
    const state = offPath ? "" : i < at ? " is-done" : i === at ? " is-next" : "";
    el.className = `sol-move${state}`;
    el.textContent = DIRECTIONS[m].arrow;
    seq.appendChild(el);
  });
  const note = document.createElement("span");
  note.className = "status-msg";
  if (offPath) note.textContent = `Off the solution at move ${solutionDivergeAt + 1}. Step back to rejoin.`;
  else if (at >= moves.length) note.textContent = `Solved in ${plural(moves.length, "move")}.`;
  else note.textContent = `Move ${at} of ${moves.length}`;
  stepInfoEl.append(seq, note);
  stepPrevBtn.disabled = !isPlaytest || playMoveCount === 0;
  stepNextBtn.disabled = offPath || (isPlaytest && playMoveCount + playQueuedDirs.length >= moves.length);
}

stepNextBtn.addEventListener("click", () => {
  if (!lastSolution) return;
  if (!isPlaytest) enterPlaytest();
  clearAutoPlay();
  if (solutionDivergeAt !== Infinity) return;
  const next = playMoveCount + playQueuedDirs.length;
  if (next >= lastSolution.moves.length) return;
  executePlayDirection(lastSolution.moves[next]);
  updateStepInfo();
});

stepPrevBtn.addEventListener("click", () => {
  if (!isPlaytest) return;
  handlePlayUndo();
});

replaySolutionBtn.addEventListener("click", () => {
  if (!lastSolution) return;
  enterPlaytest();
  const moves = lastSolution.moves.slice();
  moves.forEach((dir, idx) => {
    const timerId = setTimeout(
      () => {
        executePlayDirection(dir);
      },
      240 + idx * 320,
    );
    autoPlayTimers.push(timerId);
  });
});

// Capture as start: the playtest board becomes the room's starting layout
captureStartBtn.addEventListener("click", () => {
  if (!isPlaytest || !playState || playMoveCount === 0) return;
  const blocks = playState.blocks.map(({ x, y, box, glyph }) => ({ x, y, box, glyph }));
  const moves = playMoveCount;
  recordHistory();
  rooms[selectedIndex] = { ...currentRoom(), blocks };
  exitPlaytest();
  commitRoomEdit();
  stageInfoEl.textContent = `Start layout set from move ${moves} (Ctrl+Z to undo)`;
});

// JSON Import / Export
exportRoomBtn.addEventListener("click", () => {
  jsonTextarea.value = JSON.stringify(currentRoom(), null, 2);
  jsonStatusEl.textContent = `Exported Room ${currentRoom().id}.`;
});

exportAllBtn.addEventListener("click", () => {
  jsonTextarea.value = JSON.stringify(buildPack(library, rooms, chapters), null, 2);
  jsonStatusEl.textContent = `Exported pack (${plural(library.sets.length, "ruleset")} + ${rooms.length} rooms).`;
});

copyJsonBtn.addEventListener("click", async () => {
  if (!jsonTextarea.value.trim()) {
    jsonTextarea.value = JSON.stringify(currentRoom(), null, 2);
  }
  try {
    await navigator.clipboard.writeText(jsonTextarea.value);
    jsonStatusEl.textContent = "Copied JSON to clipboard.";
  } catch {
    jsonTextarea.select();
    jsonStatusEl.textContent = "Selected JSON text (copy manually).";
  }
});

/** Turn pasted text into `{ pack }` or `{ room }`, checked and cleaned, or `{ error }`. */
function readImport(text) {
  if (!text.trim()) return { error: "Paste room JSON first." };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return { error: `JSON parse error: ${err.message}` };
  }

  const pack = splitPack(parsed);
  if (!pack) {
    const room = normalizeLevel(parsed, selectedIndex);
    const check = validateLevel(room);
    return check.valid ? { room } : { error: `Invalid room: ${check.errors[0]}` };
  }

  if (pack.rooms.length === 0) return { error: "Imported room list cannot be empty." };
  pack.rooms = pack.rooms.map((item, i) => normalizeLevel(item, i));
  for (let i = 0; i < pack.rooms.length; i++) {
    const check = validateLevel(pack.rooms[i]);
    if (!check.valid) return { error: `Room #${i + 1} invalid: ${check.errors[0]}` };
  }
  for (const set of pack.rulesets?.sets ?? (pack.rules ? [{ name: "rules", rules: pack.rules }] : [])) {
    const check = validateRules(set.rules);
    if (!check.valid) return { error: `Pack rules invalid (${set.name}): ${check.errors[0]}` };
  }
  return { pack };
}

importJsonBtn.addEventListener("click", () => {
  const { pack, room, error } = readImport(jsonTextarea.value);
  if (error) {
    jsonStatusEl.textContent = error;
    return;
  }

  if (room) {
    if (isPlaytest) exitPlaytest();
    recordHistory();
    rooms[selectedIndex] = room;
    syncFormFromRoom();
    commitRoomEdit();
    jsonStatusEl.textContent = `Imported Room ${room.id} into current slot.`;
    return;
  }

  const replaceWhat = pack.rules ? "your rules and" : "";
  if (
    !window.confirm(
      `Replace ${replaceWhat} all ${rooms.length} current rooms with the ${pack.rooms.length} imported rooms? (Undo with Ctrl/Cmd+Z)`,
    )
  )
    return;
  if (isPlaytest) exitPlaytest();
  recordHistory();
  rooms = pack.rooms;
  chapters = normalizeChapters(pack.chapters, rooms.length);
  selectedIndex = 0;
  if (pack.rulesets) {
    library = pack.rulesets;
    applyActiveRuleset();
  } else if (pack.rules) {
    setRules(pack.rules);
  }
  syncFormFromRoom();
  commitRoomEdit();
  jsonStatusEl.textContent = pack.rulesets
    ? `Imported pack (${plural(library.sets.length, "ruleset")} + ${rooms.length} rooms).`
    : pack.rules
      ? `Imported pack (rules + ${rooms.length} rooms).`
      : `Imported ${rooms.length} rooms (rules unchanged).`;
});

importNewBtn.addEventListener("click", () => {
  const { pack, room, error } = readImport(jsonTextarea.value);
  if (error) {
    jsonStatusEl.textContent = error;
    return;
  }
  // Rooms that came without rules keep the rules you are using now
  const sets = pack?.rulesets ?? (pack?.rules ? createRulesetLibrary(pack.rules) : library);
  const added = addAndOpenPack("Imported pack", buildPack(sets, pack?.rooms ?? [room], pack?.chapters ?? []));
  if (added) jsonStatusEl.textContent = `Imported as "${added.name}".`;
});

// Responsive canvas sizing
const resizeObserver = new ResizeObserver(() => {
  renderer.resize();
  renderer.render();
});
resizeObserver.observe(canvasWrapEl);
window.addEventListener("resize", () => {
  renderer.resize();
  renderer.render();
});

// Rules popup
const rulesDialogEl = document.getElementById("rules-dialog");
const openRulesBtn = document.getElementById("open-rules-btn");
const rulesBtnNameEl = document.getElementById("rules-btn-name");
const rulesDialogSubEl = document.getElementById("rules-dialog-sub");

function isDialogOpen() {
  return document.querySelector("dialog[open]") !== null;
}

openRulesBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  rulesDialogEl.showModal();
});
document.getElementById("rules-close-btn").addEventListener("click", () => rulesDialogEl.close());

// Pack popup (import / export / reset) and shortcuts popup
const packDialogEl = document.getElementById("pack-dialog");
const shortcutsDialogEl = document.getElementById("shortcuts-dialog");
document.getElementById("open-pack-btn").addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  packStatusEl.textContent = "";
  renderPackPanel();
  packDialogEl.showModal();
});
document.getElementById("open-shortcuts-btn").addEventListener("click", () => shortcutsDialogEl.showModal());

document.getElementById("open-book-btn").addEventListener("click", () => book.open());

for (const dialog of [rulesDialogEl, packDialogEl, shortcutsDialogEl, bookDialogEl]) {
  dialog.querySelector("[data-close-dialog]")?.addEventListener("click", () => dialog.close());
  // Click on the backdrop (outside the dialog box) closes it
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

// Saved packs: open one, or bring only its rules or rooms into the open pack
const packNameInput = document.getElementById("pack-name-input");
const packCopyBtn = document.getElementById("pack-copy-btn");
const packBtnNameEl = document.getElementById("pack-btn-name");
const packCurrentMetaEl = document.getElementById("pack-current-meta");
const packSavedSectionEl = document.getElementById("pack-saved-section");
const packSavedListEl = document.getElementById("pack-saved-list");
const packStarterListEl = document.getElementById("pack-starter-list");
const packHistories = new Map(); // pack id -> its undo / redo stacks, so undo never crosses packs

const openPackName = () =>
  openStarter()?.name ?? packStore.list().find((p) => p.id === packStore.activeId)?.name ?? FIRST_PACK_NAME;

function describePack({ rooms: packRooms, library: sets }) {
  return `${plural(packRooms.length, "room")} · ${activeRuleset(sets).name} rules`;
}

/**
 * Put a pack's content into the editor. `select` makes it the open pack, and
 * runs after the one being left has its undo history put away.
 */
function showPack(next, select) {
  if (isPlaytest) exitPlaytest();
  if (packStore.activeId !== null) packHistories.set(packStore.activeId, { undo: undoHistory, redo: redoHistory });
  select();
  ({ undo: undoHistory, redo: redoHistory } = packHistories.get(packStore.activeId) ?? { undo: [], redo: [] });
  ({ rooms, chapters, library } = next);
  starterBaseline = openStarter() ? JSON.stringify(buildPack(library, rooms, chapters)) : null;
  selectedIndex = 0;
  applyActiveRuleset();
  syncFormFromRoom();
  commitRoomEdit();
  updateHistoryButtons();
  renderPackPanel();
}

// Playtest's pack switcher: stay in playtest, and come back to the room you left each pack on
const lastPlayedRoom = new Map(); // pack ref -> room index
const packSwitcher = createPackSwitcher(document.getElementById("play-pack-switcher"), {
  getGroups: () => listPackGroups(packStore),
  getCurrent: () => openPackRef(packStore),
  isEnabled: () => isPlaytest && !isDialogOpen(),
  onSwitch(ref) {
    const next = resolvePackRef(packStore, ref);
    if (!next) return;
    lastPlayedRoom.set(openPackRef(packStore), selectedIndex);
    showPack(next, next.open);
    const room = lastPlayedRoom.get(ref) ?? 0;
    if (rooms[room]) selectRoom(room);
    enterPlaytest();
  },
});

/** Try a starter pack. Nothing is saved until it changes (see saveOpenPack). */
function openStarterPack({ id, pack }) {
  showPack(unpack(pack), () => packStore.setStarter(id));
}

/** Switch the editor to a saved pack. The one you leave is already saved. */
function openPack(id) {
  const saved = packStore.read(id);
  const next = saved && unpack(saved);
  if (!next || next.rooms.length === 0) {
    packStatusEl.textContent = "That pack couldn't be read, so nothing changed.";
    return false;
  }
  showPack(next, () => packStore.setActive(id));
  packStatusEl.textContent = `Opened "${openPackName()}".`;
  return true;
}

function addAndOpenPack(name, pack) {
  const entry = packStore.add(name, pack);
  if (!entry) {
    packStatusEl.textContent = "Couldn't save another pack: this browser's storage is full or blocked.";
    return null;
  }
  return openPack(entry.id) ? entry : null;
}

/** Add a pack's active ruleset to the open pack and play with it. */
function takeRules(name, source) {
  const set = activeRuleset(source.library);
  const same = library.sets.find((s) => JSON.stringify(s.rules) === JSON.stringify(set.rules));
  if (same) switchRuleset(same.id);
  else addRuleset(set.name === "Main" ? name : set.name, set.rules);
  renderPackPanel();
  packStatusEl.textContent = `Now playing "${openPackName()}" with ${activeRuleset(library).name} rules.`;
}

/** Append a pack's rooms to the open pack as a chapter named after it. */
function takeRooms(name, source) {
  recordHistory();
  const start = rooms.length;
  if (chapters.length === 0) chapters = [{ name: openPackName(), start: 0 }];
  chapters = [...chapters, { name, start }];
  rooms = [...rooms, ...structuredClone(source.rooms)];
  selectedIndex = start;
  syncFormFromRoom();
  commitRoomEdit();
  renderPackPanel();
  packStatusEl.textContent = `Added ${plural(source.rooms.length, "room")} from "${name}" to the end.`;
}

function packRow(name, about, tools) {
  const row = document.createElement("div");
  row.className = "pack-row";
  const text = document.createElement("div");
  text.className = "pack-row-text";
  const title = document.createElement("div");
  title.className = "pack-row-name";
  title.textContent = name;
  const meta = document.createElement("div");
  meta.className = "pack-meta";
  meta.textContent = about;
  text.append(title, meta);
  const buttons = document.createElement("div");
  buttons.className = "pack-row-tools";
  for (const [label, hint, onClick] of tools) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-sm";
    btn.textContent = label;
    btn.title = hint;
    btn.setAttribute("aria-label", `${label}: ${name}`);
    btn.addEventListener("click", onClick);
    buttons.appendChild(btn);
  }
  row.append(text, buttons);
  return row;
}

const takeTools = (name, source) => [
  ["Use Rules", `Play the open pack with ${name}'s rules`, () => takeRules(name, source)],
  ["Add Rooms", `Add ${name}'s rooms to the end of the open pack`, () => takeRooms(name, source)],
];

function renderPackPanel() {
  const name = openPackName();
  packBtnNameEl.textContent = name;
  packSwitcher.refresh();
  updatePlayPackLink();
  packNameInput.value = name;
  const starter = openStarter();
  packCurrentMetaEl.textContent = `${describePack({ rooms, library })} · ${
    starter ? "starter pack, saved to your packs once you change it" : "edits save by themselves"
  }`;
  packCopyBtn.textContent = starter ? "Save to My Packs" : "Save a Copy";
  packCopyBtn.title = starter ? "Keep this starter pack in your saved packs" : "Keep this version and carry on in a copy";
  for (const btn of packStarterListEl.querySelectorAll("[data-starter]")) {
    btn.disabled = btn.dataset.starter === starter?.id;
  }

  const others = packStore.list().filter((p) => p.id !== packStore.activeId);
  packSavedSectionEl.hidden = others.length === 0;
  packSavedListEl.replaceChildren(
    ...others.map((entry) => {
      const saved = packStore.read(entry.id);
      const source = saved && unpack(saved);
      const usable = source !== null && source.rooms.length > 0;
      const remove = [
        "Delete",
        `Delete ${entry.name}`,
        () => {
          if (!window.confirm(`Delete the pack "${entry.name}"? This can't be undone.`)) return;
          const ok = packStore.remove(entry.id);
          packHistories.delete(entry.id);
          renderPackPanel();
          packStatusEl.textContent = ok ? `Deleted "${entry.name}".` : `Couldn't delete "${entry.name}".`;
        },
      ];
      return packRow(
        entry.name,
        usable ? describePack(source) : "Couldn't be read",
        usable
          ? [["Load", `Switch to ${entry.name}`, () => openPack(entry.id) && packDialogEl.close()], ...takeTools(entry.name, source), remove]
          : [remove],
      );
    }),
  );
}

packStarterListEl.replaceChildren(
  ...STARTER_PACKS.map((starter) => {
    const { id, name, about, pack } = starter;
    const load = () => {
      openStarterPack(starter);
      packDialogEl.close();
    };
    const row = packRow(name, `${about} · ${plural(pack.rooms.length, "room")}`, [
      ["Load", `Try ${name}. It is only saved if you change it`, load],
      ...takeTools(name, unpack(pack)),
    ]);
    row.querySelector("button").dataset.starter = id;
    return row;
  }),
);

packNameInput.addEventListener("change", () => {
  const starter = openStarter();
  if (starter) {
    const name = packNameInput.value.trim();
    if (name && name !== starter.name) keepStarter(name);
  } else if (packStore.activeId !== null) {
    packStore.rename(packStore.activeId, packNameInput.value);
  }
  renderPackPanel();
});
packNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") packNameInput.blur();
});
packCopyBtn.addEventListener("click", () => {
  const starter = openStarter();
  if (starter) {
    const kept = keepStarter(starter.name);
    packStatusEl.textContent = kept
      ? `Saved as "${kept.name}".`
      : "Couldn't save another pack: this browser's storage is full or blocked.";
    return;
  }
  const original = openPackName();
  const copy = addAndOpenPack(`${original} copy`, buildPack(library, rooms, chapters));
  if (copy) packStatusEl.textContent = `Saved. You're now in "${copy.name}"; "${original}" stays as it was.`;
});
document.getElementById("pack-new-btn").addEventListener("click", () => {
  if (addAndOpenPack("New pack", buildPack(library, [createEmptyLevel(4, 4, "01", "")]))) {
    packNameInput.focus();
    packNameInput.select();
  }
});

// Rules lab
const GLYPH_BY_ID = new Map(GLYPH_META.map((g) => [g.id, g]));
const glyphText = (id) => {
  const meta = GLYPH_BY_ID.get(id);
  return meta ? meta.symbol : String(id);
};

function makeSelect(options, value, labelFor, onChange) {
  const select = document.createElement("select");
  for (const opt of options) {
    const el = document.createElement("option");
    el.value = opt;
    el.textContent = labelFor(opt);
    select.appendChild(el);
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Recipes whose options are folded open in the Rules popup (by recipe id)
const expandedRecipes = new Set();

/** Short condition text for a recipe's one-line row, e.g. "horizontal swipes · either order". */
function recipeConditions(r) {
  const parts = [];
  if (r.direction !== "any") parts.push(`${r.direction} swipes`);
  else if (r.axis !== "any") parts.push(`${r.axis} swipes`);
  else parts.push("any swipe");
  if (!r.symmetric) parts.push("one way");
  if (r.movingBox !== "any" || r.targetBox !== "any") parts.push("shape filter");
  if (r.resultBox !== "inherit") parts.push(`makes ${r.resultBox}`);
  return parts.join(" · ");
}

function describeRecipe(r) {
  const parts = [];
  const order = r.symmetric ? "either order" : "only when the first block moves into the second";
  parts.push(order);
  if (r.direction !== "any") parts.push(`only on ${r.direction} swipes`);
  else if (r.axis !== "any") parts.push(`only on ${r.axis} swipes`);
  if (r.movingBox !== "any") parts.push(`mover must be ${r.movingBox}`);
  if (r.targetBox !== "any") parts.push(`target must be ${r.targetBox}`);
  if (r.resultBox !== "inherit") parts.push(`result is always ${r.resultBox}`);
  const name = (id) => GLYPH_BY_ID.get(id)?.label ?? id;
  const formula = `${name(r.movingGlyph)} + ${name(r.targetGlyph)} → ${name(r.resultGlyph)}`;
  return `${formula}: ${parts.join(", ")}.`;
}

function setRules(nextRules) {
  rules = normalizeRules(nextRules);
  activeRuleset(library).rules = rules;
  saveLibrary();
  renderRulesPanel();
  clearSolverOutput();
  clearCheckAll();
  renderRoomList();
  if (isPlaytest) enterPlaytest();
  scheduleAutoCheck();
}

// Named rulesets
function renderRulesetControls() {
  for (const select of [rulesetSelectEl, solverRulesetSelectEl]) {
    select.innerHTML = "";
    for (const set of library.sets) {
      const opt = document.createElement("option");
      opt.value = set.id;
      opt.textContent = set.name;
      select.appendChild(opt);
    }
    select.value = library.active;
  }
  rulesetNameInput.value = activeRuleset(library).name;
  rulesBtnNameEl.textContent = activeRuleset(library).name;
  rulesetDelBtn.disabled = library.sets.length <= 1;
  compareRulesetsEl.disabled = solverBusy || library.sets.length < 2;
  if (library.sets.length < 2) compareRulesetsEl.checked = false;
}

/** Refresh everything that depends on which ruleset is active. */
function applyActiveRuleset() {
  rules = activeRuleset(library).rules;
  saveLibrary();
  renderRulesPanel();
  renderRulesetControls();
  clearSolverOutput();
  clearCheckAll();
  renderRoomList();
  if (isPlaytest) enterPlaytest();
  scheduleAutoCheck();
}

function switchRuleset(id) {
  if (id === library.active || !library.sets.some((s) => s.id === id)) return;
  recordHistory();
  library.active = id;
  applyActiveRuleset();
}

function addRuleset(name, nextRules) {
  recordHistory();
  const finalName = uniqueRulesetName(library.sets, name);
  const id = uniqueRulesetId(library.sets, finalName);
  library.sets.push({ id, name: finalName, rules: normalizeRules(nextRules) });
  library.active = id;
  applyActiveRuleset();
  rulesStatusEl.textContent = `Added ruleset "${finalName}".`;
}

rulesetSelectEl.addEventListener("change", () => switchRuleset(rulesetSelectEl.value));
solverRulesetSelectEl.addEventListener("change", () => switchRuleset(solverRulesetSelectEl.value));
rulesetDupBtn.addEventListener("click", () => {
  const current = activeRuleset(library);
  addRuleset(`${current.name} copy`, current.rules);
});
rulesetNewBtn.addEventListener("click", () => addRuleset("New rules", createDefaultRules()));
rulesetDelBtn.addEventListener("click", () => {
  if (library.sets.length <= 1) return;
  const current = activeRuleset(library);
  if (!window.confirm(`Delete ruleset "${current.name}"? (Undo with Ctrl/Cmd+Z)`)) return;
  recordHistory();
  library.sets = library.sets.filter((s) => s.id !== current.id);
  library.active = library.sets[0].id;
  applyActiveRuleset();
  rulesStatusEl.textContent = `Deleted ruleset "${current.name}".`;
});
rulesetNameInput.addEventListener("change", () => {
  const current = activeRuleset(library);
  const others = library.sets.filter((s) => s !== current);
  const name = uniqueRulesetName(others, rulesetNameInput.value);
  if (name === current.name) {
    rulesetNameInput.value = name;
    return;
  }
  recordHistory();
  current.name = name;
  saveLibrary();
  renderRulesetControls();
  renderCheckAll();
});

function updateRules(mutate) {
  recordHistory();
  const draft = normalizeRules(rules);
  mutate(draft);
  setRules(draft);
}

function renderRulesPanel() {
  ruleChainMergeEl.checked = rules.physics.allowChainMerge;
  ruleSharpStepsEl.value = String(rules.physics.sharpSteps);
  ruleInheritBoxEl.value = rules.physics.inheritBox;

  const glyphIds = GLYPH_META.map((g) => g.id);
  const check = validateRules(rules);
  recipeListEl.innerHTML = "";

  rules.recipes.forEach((recipe, idx) => {
    const set = (key) => (value) =>
      updateRules((draft) => {
        draft.recipes[idx][key] = value;
      });

    const card = document.createElement("div");
    card.className = "recipe-card";
    if (check.errors.some((e) => e.startsWith(`Recipe #${idx + 1} `))) {
      card.classList.add("is-invalid");
    }
    const expanded = expandedRecipes.has(recipe.id);
    card.classList.toggle("is-expanded", expanded);

    // One readable line: [moving] + [target] → [result]   conditions   [Options] [✕]
    const formula = document.createElement("div");
    formula.className = "recipe-formula";
    const sym = (text) => {
      const span = document.createElement("span");
      span.className = "recipe-sym";
      span.textContent = text;
      return span;
    };
    const del = document.createElement("button");
    del.type = "button";
    del.className = "icon-x";
    del.title = "Delete recipe";
    del.setAttribute("aria-label", "Delete recipe");
    del.textContent = "✕";
    del.addEventListener("click", () =>
      updateRules((draft) => {
        draft.recipes.splice(idx, 1);
      }),
    );
    const conditions = document.createElement("span");
    conditions.className = "recipe-conditions";
    conditions.textContent = recipeConditions(recipe);
    const more = document.createElement("button");
    more.type = "button";
    more.className = `btn btn-sm recipe-more${expanded ? " is-active" : ""}`;
    more.textContent = expanded ? "Options ▴" : "Options ▾";
    more.setAttribute("aria-expanded", String(expanded));
    more.addEventListener("click", () => {
      if (expandedRecipes.has(recipe.id)) expandedRecipes.delete(recipe.id);
      else expandedRecipes.add(recipe.id);
      renderRulesPanel();
    });
    formula.append(
      makeSelect(glyphIds, recipe.movingGlyph, glyphText, set("movingGlyph")),
      sym("+"),
      makeSelect(glyphIds, recipe.targetGlyph, glyphText, set("targetGlyph")),
      sym("→"),
      makeSelect(glyphIds, recipe.resultGlyph, glyphText, set("resultGlyph")),
      conditions,
      more,
      del,
    );
    for (const select of formula.querySelectorAll("select")) select.classList.add("glyph-select");

    const filters = document.createElement("div");
    filters.className = "recipe-filters";
    filters.hidden = !expanded;
    const labeled = (text, control) => {
      const label = document.createElement("label");
      label.append(text, control);
      return label;
    };
    const symLabel = document.createElement("label");
    symLabel.className = "check-row recipe-either";
    const symBox = document.createElement("input");
    symBox.type = "checkbox";
    symBox.checked = recipe.symmetric;
    symBox.addEventListener("change", () => set("symmetric")(symBox.checked));
    symLabel.append(symBox, "Either order");
    filters.append(
      labeled("Swipe axis", makeSelect(AXIS_OPTIONS, recipe.axis, capitalize, set("axis"))),
      labeled(
        "Swipe direction",
        makeSelect(DIRECTION_OPTIONS, recipe.direction, capitalize, set("direction")),
      ),
      labeled(
        "Moving block shape",
        makeSelect(RULE_BOX_OPTIONS, recipe.movingBox, capitalize, set("movingBox")),
      ),
      labeled(
        "Target block shape",
        makeSelect(RULE_BOX_OPTIONS, recipe.targetBox, capitalize, set("targetBox")),
      ),
      labeled(
        "Result shape",
        makeSelect(RESULT_BOX_OPTIONS, recipe.resultBox, capitalize, set("resultBox")),
      ),
      symLabel,
    );

    const summary = document.createElement("div");
    summary.className = "recipe-summary";
    summary.hidden = !expanded;
    summary.textContent = describeRecipe(recipe);

    card.append(formula, filters, summary);
    recipeListEl.appendChild(card);
  });

  if (rules.recipes.length === 0) {
    const empty = document.createElement("div");
    empty.className = "tool-hint";
    empty.textContent = "No recipes: nothing can merge. Add one below.";
    recipeListEl.appendChild(empty);
  }

  rulesDialogSubEl.textContent = `${activeRuleset(library).name} · ${rules.recipes.length} ${rules.recipes.length === 1 ? "recipe" : "recipes"} · shared by playtest, solver and game`;
  rulesStatusEl.textContent = check.valid
    ? `${rules.recipes.length} ${rules.recipes.length === 1 ? "recipe" : "recipes"} · saved with the pack`
    : check.errors[0];
}

ruleChainMergeEl.addEventListener("change", () =>
  updateRules((draft) => {
    draft.physics.allowChainMerge = ruleChainMergeEl.checked;
  }),
);
ruleSharpStepsEl.addEventListener("change", () =>
  updateRules((draft) => {
    draft.physics.sharpSteps = Number(ruleSharpStepsEl.value);
  }),
);
ruleInheritBoxEl.addEventListener("change", () =>
  updateRules((draft) => {
    draft.physics.inheritBox = ruleInheritBoxEl.value;
  }),
);
addRecipeBtn.addEventListener("click", () =>
  updateRules((draft) => {
    const used = new Set(draft.recipes.map((r) => r.id));
    let n = draft.recipes.length + 1;
    while (used.has(`recipe-${n}`)) n += 1;
    expandedRecipes.add(`recipe-${n}`);
    draft.recipes.push(
      normalizeRecipe(
        {
          id: `recipe-${n}`,
          movingGlyph: brushPanel.brush.blockGlyph,
          targetGlyph: brushPanel.brush.blockGlyph,
          resultGlyph: brushPanel.brush.blockGlyph,
          symmetric: true,
        },
        n - 1,
      ),
    );
  }),
);
for (const [id, preset] of Object.entries(RULE_PRESETS)) {
  const opt = document.createElement("option");
  opt.value = id;
  opt.textContent = preset.label;
  presetSelectEl.appendChild(opt);
}
loadPresetBtn.addEventListener("click", () => {
  const preset = RULE_PRESETS[presetSelectEl.value];
  if (!preset) return;
  recordHistory();
  setRules(preset.rules);
  rulesStatusEl.textContent = `Loaded preset: ${preset.label}.`;
});
presetNewBtn.addEventListener("click", () => {
  const preset = RULE_PRESETS[presetSelectEl.value];
  if (preset) addRuleset(preset.label, preset.rules);
});

// Check All Rooms results, drawn from the result cache
function clearCheckAll() {
  renderCheckAll();
}

function renderCheckAll() {
  if (!checkAllVisible) {
    checkAllResultEl.hidden = true;
    return;
  }
  checkAllResultEl.hidden = false;
  checkAllResultEl.innerHTML = "";
  checkAllResultEl.classList.toggle("is-compare", checkAllCompare);
  const summary = checkAllResultEl.dataset.summary;
  if (summary && !solverBusy) {
    const head = document.createElement("div");
    head.className = "check-all-summary status-msg";
    head.textContent = summary;
    checkAllResultEl.appendChild(head);
  }

  if (checkAllCompare && library.sets.length > 1) {
    const table = document.createElement("table");
    table.className = "compare-table";
    const headRow = table.createTHead().insertRow();
    headRow.insertCell().textContent = "Room";
    for (const set of library.sets) {
      const th = document.createElement("th");
      th.textContent = set.name;
      th.classList.toggle("is-active", set.id === library.active);
      headRow.appendChild(th);
    }
    const body = table.createTBody();
    rooms.forEach((room, idx) => {
      const row = body.insertRow();
      row.className = idx === selectedIndex ? "is-selected" : "";
      const name = row.insertCell();
      name.textContent = `${room.id} ${room.name || ""}`;
      name.addEventListener("click", () => selectRoom(idx));
      for (const set of library.sets) {
        const cell = row.insertCell();
        const res = cachedResult(room, set.rules);
        if (!res) {
          cell.textContent = "–";
          continue;
        }
        const badges = statBadges(res).slice(0, 2);
        cell.appendChild(renderBadges(badges, "compare-badges"));
        cell.title = `${set.name}: ${describeResult(res)}`;
        cell.addEventListener("click", () => {
          selectRoom(idx);
          switchRuleset(set.id);
        });
      }
    });
    checkAllResultEl.appendChild(table);
    return;
  }

  const list = document.createElement("div");
  list.className = "check-all-list";
  rooms.forEach((room, idx) => {
    const res = cachedResult(room);
    const item = document.createElement("button");
    item.type = "button";
    const bad = res && statBadges(res).some((b) => b.tone === "bad");
    item.className = `check-all-item${bad ? " is-bad" : ""}${idx === selectedIndex ? " is-selected" : ""}`;
    item.title = res ? describeResult(res) : "Not checked with these rules yet";
    const label = document.createElement("span");
    label.className = "check-all-name";
    label.textContent = `${room.id} ${room.name || ""}`;
    item.appendChild(label);
    if (res) item.appendChild(renderBadges(statBadges(res), "check-all-badges"));
    else item.append(" –");
    item.addEventListener("click", () => selectRoom(idx));
    list.appendChild(item);
  });
  checkAllResultEl.appendChild(list);
}

// Playtest toggle shortcuts: Space (works even with a button focused), P and Enter.
// Brush shortcuts live in editor-brush.js.
function togglePlaytest() {
  if (isPlaytest) exitPlaytest();
  else enterPlaytest();
}

window.addEventListener("keydown", (e) => {
  const target = e.target instanceof HTMLElement ? e.target : null;
  if (target?.closest("input, textarea, select, [contenteditable]")) return;
  if (e.ctrlKey || e.metaKey || isDialogOpen()) return;

  if (e.altKey) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    if (!isPlaytest) moveSelectedRoom(e.key === "ArrowUp" ? -1 : 1);
    return;
  }
  if (e.key === "PageUp" || e.key === "PageDown") {
    e.preventDefault();
    const idx = selectedIndex + (e.key === "PageUp" ? -1 : 1);
    if (rooms[idx]) selectRoom(idx);
    return;
  }

  if (e.code === "Space" || e.key === " ") {
    // Swallow Space so it neither scrolls nor "clicks" whichever button has focus;
    // a held Space toggles once, not on every auto-repeat.
    e.preventDefault();
    if (e.repeat) return;
    if (target?.closest("button, a, summary")) target.blur();
    togglePlaytest();
    return;
  }

  if (e.key === "\\") {
    e.preventDefault();
    toggleSidePanels();
    return;
  }
  if (e.key === "?") {
    e.preventDefault();
    shortcutsDialogEl.showModal();
    return;
  }

  if (target?.closest("button")) return;
  const key = e.key.toLowerCase();
  if (key === "p" || key === "enter") {
    e.preventDefault();
    togglePlaytest();
  }
});

// Initial bootstrap
updateHistoryButtons();
renderRulesPanel();
renderRulesetControls();
renderThemePills();
updatePlayPackLink();
renderPackPanel();
syncFormFromRoom();
renderRoomList();
renderBoard();
updateHistoryButtons();
if (loadWarning) {
  jsonStatusEl.textContent = loadWarning;
  document.getElementById("pack-json").open = true;
  packDialogEl.showModal();
}
scheduleAutoCheck();
