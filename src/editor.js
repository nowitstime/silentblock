import {
  BOXES,
  DEFAULT_THEME,
  DIRECTIONS,
  GLYPHS,
  GLYPH_META,
  SOCKET_BOXES,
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
  createEmptyLevel,
  nextFreeRoomId,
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
  createDefaultRules,
  normalizeRecipe,
  normalizeRules,
  splitPack,
  toStepOptions,
  validateRules,
} from "./rules.js";
import { BoardRenderer, drawGlyphIcon, setMotionScale } from "./renderer.js";
import { randomWinRate, solveLevel } from "./solver.js";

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

function saveRooms(rooms) {
  try {
    localStorage.setItem(STORAGE_KEYS.EDITOR_ROOMS, JSON.stringify(rooms));
  } catch {
    // Ignore quota errors
  }
}

function loadSavedRules() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_RULES);
    if (raw) return normalizeRules(JSON.parse(raw));
  } catch {
    // Ignore corrupt localStorage and fall back to defaults
  }
  return createDefaultRules();
}

function saveRules(nextRules) {
  try {
    localStorage.setItem(STORAGE_KEYS.EDITOR_RULES, JSON.stringify(nextRules));
  } catch {
    // Ignore quota errors
  }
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
const solverResultEl = document.getElementById("solver-result");

const roomIdInput = document.getElementById("room-id-input");
const roomNameInput = document.getElementById("room-name-input");
const widthSelect = document.getElementById("room-width-select");
const heightSelect = document.getElementById("room-height-select");
const borderWallsBtn = document.getElementById("border-walls-btn");
const clearInteriorBtn = document.getElementById("clear-interior-btn");

const blockGlyphGridEl = document.getElementById("block-glyph-grid");
const socketGlyphGridEl = document.getElementById("socket-glyph-grid");
const exportRoomBtn = document.getElementById("export-room-btn");
const exportAllBtn = document.getElementById("export-all-btn");
const copyJsonBtn = document.getElementById("copy-json-btn");
const importJsonBtn = document.getElementById("import-json-btn");
const jsonTextarea = document.getElementById("json-textarea");
const jsonStatusEl = document.getElementById("json-status");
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
  opt.textContent = `${n} ${unit}`;
  select.appendChild(opt);
}

// Populate dimension selects (3..12, matching createEmptyLevel's limits)
for (let n = 3; n <= 12; n++) {
  addDimensionOption(widthSelect, n, "cols");
  addDimensionOption(heightSelect, n, "rows");
}

// Editor State
let activeThemeId = applyDocumentTheme(loadInitialTheme());
let rooms = loadSavedRooms();
let rules = loadSavedRules();
let selectedIndex = 0;

let activeTool = "block"; // "floor" | "wall" | "block" | "erase-block" | "socket" | "erase-socket"
let brushBlockBox = BOXES.ROUNDED;
let brushBlockGlyph = GLYPHS.DOT;
let brushSocketBox = SOCKET_BOXES.ANY;
let brushSocketGlyph = GLYPHS.HLINE;

let isPlaytest = false;
let playState = null;
let playUndoStack = [];
// Small FIFO so fast swipes/keys are played in order, never dropped
const MAX_QUEUED_DIRECTIONS = 3;
let playQueuedDirs = [];
let playMoveCount = 0;

let lastSolution = null;
let autoPlayTimers = [];

const renderer = new BoardRenderer(canvasEl, {
  themeId: activeThemeId,
  padding: 18,
  maxTileSize: 88,
  showCoords: false,
  ghostOuterWalls: true,
});

function currentRoom() {
  return rooms[selectedIndex];
}

function clearAutoPlay() {
  for (const id of autoPlayTimers) clearTimeout(id);
  autoPlayTimers = [];
}

function updatePlayPackLink() {
  playPackLinkEl.href = `./index.html?pack=editor&theme=${encodeURIComponent(activeThemeId)}`;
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
      updateToolButtons();
    });
    themePillsEl.appendChild(btn);
  }
}

function buildGlyphButtons(container, getSelected, onSelect) {
  container.innerHTML = "";
  for (const meta of GLYPH_META) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn btn-sm${getSelected() === meta.id ? " is-active" : ""}`;
    btn.title = meta.label;
    btn.setAttribute("aria-label", meta.label);
    const icon = document.createElement("canvas");
    icon.className = "glyph-icon";
    const selected = getSelected() === meta.id;
    const styles = getComputedStyle(document.documentElement);
    const color = (selected ? styles.getPropertyValue("--accent-text") : styles.getPropertyValue("--text")).trim() || "#111";
    drawGlyphIcon(icon, meta.id, color, 22);
    btn.appendChild(icon);
    btn.addEventListener("click", () => {
      onSelect(meta.id);
      updateToolButtons();
    });
    container.appendChild(btn);
  }
}

function updateToolButtons() {
  document.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.tool === activeTool);
  });
  document.querySelectorAll("[data-block-box]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.blockBox === brushBlockBox);
  });
  document.querySelectorAll("[data-socket-box]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.socketBox === brushSocketBox);
  });
  buildGlyphButtons(
    blockGlyphGridEl,
    () => brushBlockGlyph,
    (glyph) => {
      brushBlockGlyph = glyph;
      activeTool = "block";
    },
  );
  buildGlyphButtons(
    socketGlyphGridEl,
    () => brushSocketGlyph,
    (glyph) => {
      brushSocketGlyph = glyph;
      activeTool = "socket";
    },
  );
  renderBrushDock();
}

// Phone brush dock: box choices + a scrollable glyph strip for the active layer.
const dockBoxEl = document.getElementById("dock-box");
const dockGlyphsEl = document.getElementById("dock-glyphs");

function renderBrushDock() {
  const socketMode = activeTool === "socket" || activeTool === "erase-socket";
  const blockMode = !socketMode;
  dockBoxEl.innerHTML = "";
  const boxes = socketMode
    ? [["any", "Any"], ["rounded", "Round"], ["sharp", "Sharp"]]
    : [["rounded", "Round"], ["sharp", "Sharp"]];
  for (const [id, label] of boxes) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dock-btn";
    btn.textContent = label;
    const active = socketMode ? brushSocketBox === id : brushBlockBox === id;
    btn.classList.toggle("is-active", active);
    btn.addEventListener("click", () => {
      if (socketMode) brushSocketBox = id;
      else brushBlockBox = id;
      activeTool = socketMode ? "socket" : "block";
      updateToolButtons();
    });
    dockBoxEl.appendChild(btn);
  }
  const usesGlyph = ["block", "socket"].includes(activeTool) || blockMode;
  dockGlyphsEl.classList.toggle("is-muted", !["block", "socket"].includes(activeTool));
  buildGlyphButtons(
    dockGlyphsEl,
    () => (socketMode ? brushSocketGlyph : brushBlockGlyph),
    (glyph) => {
      if (socketMode) brushSocketGlyph = glyph;
      else brushBlockGlyph = glyph;
      activeTool = socketMode ? "socket" : usesGlyph ? "block" : activeTool;
    },
  );
}

function renderRoomList() {
  roomListEl.innerHTML = "";
  rooms.forEach((room, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `room-item${idx === selectedIndex ? " is-selected" : ""}`;
    btn.innerHTML = `<span><span class="room-item-id">${escapeHtml(room.id)}</span>${escapeHtml(room.name || "")}</span><span class="room-item-meta">${room.width}×${room.height}</span>`;
    btn.addEventListener("click", () => {
      if (isPlaytest) exitPlaytest();
      selectedIndex = idx;
      clearSolverOutput();
      syncFormFromRoom();
      renderRoomList();
      renderBoard();
    });
    roomListEl.appendChild(btn);
  });

  moveUpBtn.disabled = selectedIndex <= 0;
  moveDownBtn.disabled = selectedIndex >= rooms.length - 1;
  delRoomBtn.disabled = rooms.length <= 1;
}

function escapeHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function syncFormFromRoom() {
  const room = currentRoom();
  roomIdInput.value = room.id;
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
  return { rooms: JSON.stringify(rooms), rules: JSON.stringify(rules), selectedIndex };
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
  selectedIndex = Math.min(snap.selectedIndex, rooms.length - 1);
  if (snap.rules) {
    rules = normalizeRules(JSON.parse(snap.rules));
    saveRules(rules);
    renderRulesPanel();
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
}

function clearSolverOutput() {
  lastSolution = null;
  replaySolutionBtn.disabled = true;
  solverResultEl.textContent =
    'Click "Check Solvable" to find the shortest move sequence or detect dead rooms.';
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

  if (forceErase || activeTool === "erase") {
    const prevBlocks = room.blocks.length;
    const prevSockets = room.sockets.length;
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
    if (room.blocks.length !== prevBlocks || room.sockets.length !== prevSockets) {
      commitRoomEdit();
    }
    return;
  }

  if (activeTool === "wall") {
    room.tiles[y][x] = TILES.WALL;
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
  } else if (activeTool === "floor") {
    room.tiles[y][x] = TILES.FLOOR;
  } else if (activeTool === "block") {
    room.tiles[y][x] = TILES.FLOOR;
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
    room.blocks.push({ x, y, box: brushBlockBox, glyph: brushBlockGlyph });
  } else if (activeTool === "erase-block") {
    room.blocks = room.blocks.filter((b) => !(b.x === x && b.y === y));
  } else if (activeTool === "socket") {
    room.tiles[y][x] = TILES.FLOOR;
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
    room.sockets.push({ x, y, glyph: brushSocketGlyph, box: brushSocketBox });
  } else if (activeTool === "erase-socket") {
    room.sockets = room.sockets.filter((s) => !(s.x === x && s.y === y));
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
  modeBadgeEl.textContent = "Playtest";
  modeBadgeEl.classList.add("is-play");
  togglePlaytestBtn.textContent = "Back to Edit";
  playUndoBtn.hidden = false;
  playResetBtn.hidden = false;
  editUndoBtn.hidden = true;
  editRedoBtn.hidden = true;
  playtestBannerEl.hidden = true;
  renderBoard();
}

function exitPlaytest() {
  clearAutoPlay();
  isPlaytest = false;
  playState = null;
  playUndoStack = [];
  playQueuedDirs = [];
  playMoveCount = 0;

  modeBadgeEl.textContent = "Edit Mode";
  modeBadgeEl.classList.remove("is-play");
  togglePlaytestBtn.textContent = "Playtest";
  playUndoBtn.hidden = true;
  playResetBtn.hidden = true;
  editUndoBtn.hidden = false;
  editRedoBtn.hidden = false;
  playtestBannerEl.hidden = true;
  renderBoard();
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

  playUndoStack.push(cloneState(prev));
  playState = result.state;
  playMoveCount += 1;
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
  playtestBannerEl.hidden = true;
  renderBoard();
}

function handlePlayReset() {
  if (!isPlaytest) return;
  enterPlaytest();
}

// Pointer painting in Edit Mode
let isDraggingPaint = false;
let dragErase = false;
let lastPaintedKey = null;
let strokeSnapshot = null;

canvasEl.addEventListener("contextmenu", (e) => {
  if (!isPlaytest) e.preventDefault();
});

canvasEl.addEventListener("pointerdown", (e) => {
  if (isPlaytest) return;
  if (e.button !== 0 && e.button !== 2) return;
  const tile = renderer.clientToTile(e.clientX, e.clientY);
  if (!tile) return;
  if (e.altKey || activeTool === "pick") {
    pickBrushFromTile(tile);
    return;
  }
  isDraggingPaint = true;
  strokeSnapshot = snapshotPack();
  dragErase = e.button === 2;
  lastPaintedKey = `${tile.x},${tile.y}`;
  canvasEl.setPointerCapture?.(e.pointerId);
  applyPaintAt(tile, dragErase);
});

canvasEl.addEventListener("pointermove", (e) => {
  if (isPlaytest) return;
  const tile = renderer.clientToTile(e.clientX, e.clientY);
  renderer.setHoverTile(tile);
  if (!isDraggingPaint || !tile) return;
  const key = `${tile.x},${tile.y}`;
  if (key === lastPaintedKey) return;
  lastPaintedKey = key;
  applyPaintAt(tile, dragErase);
});

function endPaintStroke() {
  const changed =
    isDraggingPaint && strokeSnapshot && strokeSnapshot.rooms !== JSON.stringify(rooms);
  if (changed) {
    undoHistory.push(strokeSnapshot);
    if (undoHistory.length > MAX_HISTORY) undoHistory.shift();
    redoHistory = [];
    updateHistoryButtons();
  }
  strokeSnapshot = null;
  isDraggingPaint = false;
  lastPaintedKey = null;
  if (changed) commitRoomEdit();
}

window.addEventListener("pointerup", endPaintStroke);
window.addEventListener("pointercancel", endPaintStroke);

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
togglePlaytestBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  else enterPlaytest();
});

playUndoBtn.addEventListener("click", handlePlayUndo);
playResetBtn.addEventListener("click", handlePlayReset);

toggleThinWallsBtn.addEventListener("click", () => {
  renderer.thinOuterWalls = !renderer.thinOuterWalls;
  toggleThinWallsBtn.classList.toggle("is-active", renderer.thinOuterWalls);
  renderer.render();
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
  const nextNum = nextFreeRoomId(rooms);
  rooms.push(createEmptyLevel(5, 5, nextNum, `Room ${nextNum}`));
  selectedIndex = rooms.length - 1;
  syncFormFromRoom();
  commitRoomEdit();
});

dupRoomBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  recordHistory();
  const copy = normalizeLevel(currentRoom(), rooms.length);
  copy.id = nextFreeRoomId(rooms);
  copy.name = `${copy.name || "Room"} Copy`;
  rooms.splice(selectedIndex + 1, 0, copy);
  selectedIndex += 1;
  syncFormFromRoom();
  commitRoomEdit();
});

moveUpBtn.addEventListener("click", () => {
  if (selectedIndex <= 0) return;
  recordHistory();
  const [item] = rooms.splice(selectedIndex, 1);
  rooms.splice(selectedIndex - 1, 0, item);
  selectedIndex -= 1;
  saveRooms(rooms);
  renderRoomList();
});

moveDownBtn.addEventListener("click", () => {
  if (selectedIndex >= rooms.length - 1) return;
  recordHistory();
  const [item] = rooms.splice(selectedIndex, 1);
  rooms.splice(selectedIndex + 1, 0, item);
  selectedIndex += 1;
  saveRooms(rooms);
  renderRoomList();
});

delRoomBtn.addEventListener("click", () => {
  if (rooms.length <= 1) return;
  const room = currentRoom();
  if (!window.confirm(`Delete room ${room.id}${room.name ? ` "${room.name}"` : ""}? (Undo with Ctrl/Cmd+Z)`)) return;
  if (isPlaytest) exitPlaytest();
  recordHistory();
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
  selectedIndex = 0;
  syncFormFromRoom();
  commitRoomEdit();
  jsonStatusEl.textContent = "Restored default sandbox rooms.";
});

// Room property controls
let textEditRecorded = false;
for (const input of [roomIdInput, roomNameInput]) {
  input.addEventListener("focus", () => {
    textEditRecorded = false;
  });
}
function recordTextEditOnce() {
  if (textEditRecorded) return;
  textEditRecorded = true;
  recordHistory();
}

roomIdInput.addEventListener("input", () => {
  recordTextEditOnce();
  currentRoom().id = roomIdInput.value.trim() || String(selectedIndex + 1).padStart(2, "0");
  saveRooms(rooms);
  renderRoomList();
});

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

// Tool selection buttons
document.querySelectorAll("[data-tool]").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTool = btn.dataset.tool;
    updateToolButtons();
  });
});

document.querySelectorAll("[data-block-box]").forEach((btn) => {
  btn.addEventListener("click", () => {
    brushBlockBox = btn.dataset.blockBox;
    activeTool = "block";
    updateToolButtons();
  });
});

document.querySelectorAll("[data-socket-box]").forEach((btn) => {
  btn.addEventListener("click", () => {
    brushSocketBox = btn.dataset.socketBox;
    activeTool = "socket";
    updateToolButtons();
  });
});

// BFS Solver actions
checkSolvableBtn.addEventListener("click", () => {
  const room = currentRoom();
  const check = validateLevel(room);
  if (!check.valid) {
    solverResultEl.textContent = `Invalid room: ${check.errors[0]}`;
    replaySolutionBtn.disabled = true;
    return;
  }

  const res = solveLevel(room, toStepOptions(rules));
  lastSolution = res;

  if (res.status === "no_sockets") {
    solverResultEl.textContent = "No sockets placed — add at least one floor socket to solve.";
    replaySolutionBtn.disabled = true;
  } else if (res.status === "already_solved") {
    solverResultEl.textContent = "Already solved at starting state (0 moves).";
    replaySolutionBtn.disabled = true;
  } else if (res.status === "solvable") {
    const arrows = res.moves.map((m) => DIRECTIONS[m].arrow).join(" ");
    solverResultEl.textContent = `Solvable in ${res.minMoves} ${res.minMoves === 1 ? "move" : "moves"} (${res.statesExplored} states): ${arrows}`;
    replaySolutionBtn.disabled = false;
  } else if (res.status === "unsolvable") {
    solverResultEl.textContent = `Unsolvable — exhausted all ${res.statesExplored} reachable states.`;
    replaySolutionBtn.disabled = true;
  } else {
    solverResultEl.textContent = `No solution found within search cap (${res.statesExplored} states, max depth ${res.maxDepth}).`;
    replaySolutionBtn.disabled = true;
  }
});

replaySolutionBtn.addEventListener("click", () => {
  if (!lastSolution || lastSolution.status !== "solvable" || lastSolution.moves.length === 0) {
    return;
  }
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

// JSON Import / Export
exportRoomBtn.addEventListener("click", () => {
  jsonTextarea.value = JSON.stringify(currentRoom(), null, 2);
  jsonStatusEl.textContent = `Exported Room ${currentRoom().id}.`;
});

exportAllBtn.addEventListener("click", () => {
  jsonTextarea.value = JSON.stringify({ rules, rooms }, null, 2);
  jsonStatusEl.textContent = `Exported pack (rules + ${rooms.length} rooms).`;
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

importJsonBtn.addEventListener("click", () => {
  const text = jsonTextarea.value.trim();
  if (!text) {
    jsonStatusEl.textContent = "Paste room JSON first.";
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    jsonStatusEl.textContent = `JSON parse error: ${err.message}`;
    return;
  }

  const pack = splitPack(parsed);
  if (pack) {
    const packRooms = pack.rooms;
    if (packRooms.length === 0) {
      jsonStatusEl.textContent = "Imported room list cannot be empty.";
      return;
    }
    const normalized = packRooms.map((item, i) => normalizeLevel(item, i));
    for (let i = 0; i < normalized.length; i++) {
      const check = validateLevel(normalized[i]);
      if (!check.valid) {
        jsonStatusEl.textContent = `Room #${i + 1} invalid: ${check.errors[0]}`;
        return;
      }
    }
    if (pack.rules) {
      const ruleCheck = validateRules(pack.rules);
      if (!ruleCheck.valid) {
        jsonStatusEl.textContent = `Pack rules invalid: ${ruleCheck.errors[0]}`;
        return;
      }
    }
    const replaceWhat = pack.rules ? "your rules and" : "";
    if (
      !window.confirm(
        `Replace ${replaceWhat} all ${rooms.length} current rooms with the ${normalized.length} imported rooms? (Undo with Ctrl/Cmd+Z)`,
      )
    )
      return;
    if (isPlaytest) exitPlaytest();
    recordHistory();
    rooms = normalized;
    selectedIndex = 0;
    if (pack.rules) setRules(pack.rules);
    syncFormFromRoom();
    commitRoomEdit();
    jsonStatusEl.textContent = pack.rules
      ? `Imported pack (rules + ${rooms.length} rooms).`
      : `Imported ${rooms.length} rooms (rules unchanged).`;
    return;
  }

  const normalized = normalizeLevel(parsed, selectedIndex);
  const check = validateLevel(normalized);
  if (!check.valid) {
    jsonStatusEl.textContent = `Invalid room: ${check.errors[0]}`;
    return;
  }

  if (isPlaytest) exitPlaytest();
  recordHistory();
  rooms[selectedIndex] = normalized;
  syncFormFromRoom();
  commitRoomEdit();
  jsonStatusEl.textContent = `Imported Room ${normalized.id} into current slot.`;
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

// Right panel tabs
document.querySelectorAll("[data-tab]").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    const tab = tabBtn.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.classList.toggle("is-active", b === tabBtn);
    });
    document.querySelectorAll("[data-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.panel !== tab;
    });
  });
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
  saveRules(rules);
  renderRulesPanel();
  clearSolverOutput();
  clearCheckAll();
  if (isPlaytest) enterPlaytest();
}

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

    const formula = document.createElement("div");
    formula.className = "recipe-formula";
    const sym = (text) => {
      const span = document.createElement("span");
      span.textContent = text;
      return span;
    };
    const del = document.createElement("button");
    del.type = "button";
    del.className = "icon-x";
    del.title = "Delete recipe";
    del.textContent = "✕";
    del.addEventListener("click", () =>
      updateRules((draft) => {
        draft.recipes.splice(idx, 1);
      }),
    );
    formula.append(
      makeSelect(glyphIds, recipe.movingGlyph, glyphText, set("movingGlyph")),
      sym("+"),
      makeSelect(glyphIds, recipe.targetGlyph, glyphText, set("targetGlyph")),
      sym("→"),
      makeSelect(glyphIds, recipe.resultGlyph, glyphText, set("resultGlyph")),
      del,
    );

    const filters = document.createElement("div");
    filters.className = "recipe-filters";
    const labeled = (text, control) => {
      const label = document.createElement("label");
      label.append(text, control);
      return label;
    };
    filters.append(
      labeled("Axis", makeSelect(AXIS_OPTIONS, recipe.axis, capitalize, set("axis"))),
      labeled(
        "Direction",
        makeSelect(DIRECTION_OPTIONS, recipe.direction, capitalize, set("direction")),
      ),
      labeled(
        "Result box",
        makeSelect(RESULT_BOX_OPTIONS, recipe.resultBox, capitalize, set("resultBox")),
      ),
      labeled(
        "Mover box",
        makeSelect(RULE_BOX_OPTIONS, recipe.movingBox, capitalize, set("movingBox")),
      ),
      labeled(
        "Target box",
        makeSelect(RULE_BOX_OPTIONS, recipe.targetBox, capitalize, set("targetBox")),
      ),
    );

    const symLabel = document.createElement("label");
    symLabel.className = "check-row";
    const symBox = document.createElement("input");
    symBox.type = "checkbox";
    symBox.checked = recipe.symmetric;
    symBox.addEventListener("change", () => set("symmetric")(symBox.checked));
    symLabel.append(symBox, "Either order");
    const summary = document.createElement("div");
    summary.className = "recipe-summary";
    summary.textContent = describeRecipe(recipe);

    const meta = document.createElement("div");
    meta.className = "recipe-meta";
    meta.append(symLabel);

    card.append(formula, filters, meta, summary);
    recipeListEl.appendChild(card);
  });

  if (rules.recipes.length === 0) {
    const empty = document.createElement("div");
    empty.className = "tool-hint";
    empty.textContent = "No recipes: nothing can merge. Add one below.";
    recipeListEl.appendChild(empty);
  }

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
    draft.recipes.push(
      normalizeRecipe(
        {
          id: `recipe-${n}`,
          movingGlyph: brushBlockGlyph,
          targetGlyph: brushBlockGlyph,
          resultGlyph: brushBlockGlyph,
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

// Check every room against the current rules
function clearCheckAll() {
  checkAllResultEl.hidden = true;
  checkAllResultEl.innerHTML = "";
}

function summarizeSolve(room) {
  if (!validateLevel(room).valid) return { text: "invalid", bad: true };
  const res = solveLevel(room, toStepOptions(rules));
  switch (res.status) {
    case "solvable": {
      const rate = randomWinRate(room, toStepOptions(rules));
      const pct = Math.round(rate * 100);
      return {
        text: `${res.minMoves} ${res.minMoves === 1 ? "move" : "moves"} · ${pct}% random`,
        bad: res.minMoves <= 1 || rate >= 0.6,
      };
    }
    case "already_solved":
      return { text: "solved at start", bad: true };
    case "no_sockets":
      return { text: "no sockets", bad: true };
    case "unsolvable":
      return { text: "unsolvable", bad: true };
    default:
      return { text: "search cap hit", bad: true };
  }
}

checkAllBtn.addEventListener("click", () => {
  checkAllResultEl.innerHTML = "";
  rooms.forEach((room, idx) => {
    const { text, bad } = summarizeSolve(room);
    const item = document.createElement("button");
    item.type = "button";
    item.className = `check-all-item${bad ? " is-bad" : ""}`;
    item.title = bad
      ? "Needs a look: broken, trivial, or often solved by random swipes"
      : "Solvable. % = how often 30 random swipes clear the room";
    item.innerHTML = `<span>${escapeHtml(room.id)} ${escapeHtml(room.name || "")}</span><span>${escapeHtml(text)}</span>`;
    item.addEventListener("click", () => {
      if (isPlaytest) exitPlaytest();
      selectedIndex = idx;
      clearSolverOutput();
      syncFormFromRoom();
      renderRoomList();
      renderBoard();
    });
    checkAllResultEl.appendChild(item);
  });
  checkAllResultEl.hidden = false;
});

// Eyedropper: Alt+click copies a tile's block or socket into the brush
function pickBrushFromTile(tile) {
  const room = currentRoom();
  const block = room.blocks.find((b) => b.x === tile.x && b.y === tile.y);
  const socket = room.sockets.find((s) => s.x === tile.x && s.y === tile.y);
  if (block) {
    activeTool = "block";
    brushBlockBox = block.box;
    brushBlockGlyph = block.glyph;
  } else if (socket) {
    activeTool = "socket";
    brushSocketBox = socket.box;
    brushSocketGlyph = socket.glyph;
  } else {
    activeTool = room.tiles[tile.y][tile.x] === TILES.WALL ? "wall" : "floor";
  }
  updateToolButtons();
}

// Edit-mode tool shortcuts (undo/redo shortcuts are registered above)

const TOOL_KEYS = { b: "block", s: "socket", w: "wall", f: "floor" };
window.addEventListener("keydown", (e) => {
  const target = e.target;
  if (target instanceof HTMLElement && target.closest("input, textarea, select")) return;
  const key = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;

  if (mod || e.altKey) return;

  if (key === "p" || key === "enter") {
    e.preventDefault();
    if (isPlaytest) exitPlaytest();
    else enterPlaytest();
    return;
  }
  if (isPlaytest) return;

  if (TOOL_KEYS[key]) {
    activeTool = TOOL_KEYS[key];
    updateToolButtons();
  } else if (key === "e") {
    activeTool =
      activeTool === "socket" || activeTool === "erase-socket" ? "erase-socket" : "erase-block";
    updateToolButtons();
  } else if (key === "x") {
    brushBlockBox = brushBlockBox === BOXES.ROUNDED ? BOXES.SHARP : BOXES.ROUNDED;
    activeTool = "block";
    updateToolButtons();
  } else if (/^[1-9]$/.test(key)) {
    const meta = GLYPH_META[Number(key) - 1];
    if (!meta) return;
    if (activeTool === "socket" || activeTool === "erase-socket") {
      brushSocketGlyph = meta.id;
      activeTool = "socket";
    } else {
      brushBlockGlyph = meta.id;
      activeTool = "block";
    }
    updateToolButtons();
  }
});

// Initial bootstrap
updateHistoryButtons();
renderRulesPanel();
renderThemePills();
updatePlayPackLink();
updateToolButtons();
syncFormFromRoom();
renderRoomList();
renderBoard();
updateHistoryButtons();
if (loadWarning) jsonStatusEl.textContent = loadWarning;
