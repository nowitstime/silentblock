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
  normalizeLevel,
  validateLevel,
} from "./levels.js";
import { DEFAULT_RECIPES } from "./recipes.js";
import { BoardRenderer } from "./renderer.js";
import { solveLevel } from "./solver.js";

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

function loadSavedRooms() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_ROOMS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const rooms = parsed.map((lvl, i) => normalizeLevel(lvl, i));
        if (rooms.every((r) => validateLevel(r).valid)) {
          return rooms;
        }
      }
    }
  } catch {
    // Ignore corrupt localStorage and fall back to defaults
  }
  return cloneLevels(DEFAULT_LEVELS);
}

function saveRooms(rooms) {
  try {
    localStorage.setItem(STORAGE_KEYS.EDITOR_ROOMS, JSON.stringify(rooms));
  } catch {
    // Ignore quota errors
  }
}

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

// Populate dimension selects (3..8)
for (let n = 3; n <= 8; n++) {
  const optW = document.createElement("option");
  optW.value = String(n);
  optW.textContent = `${n} cols`;
  widthSelect.appendChild(optW);

  const optH = document.createElement("option");
  optH.value = String(n);
  optH.textContent = `${n} rows`;
  heightSelect.appendChild(optH);
}

// Editor State
let activeThemeId = applyDocumentTheme(loadInitialTheme());
let rooms = loadSavedRooms();
let selectedIndex = 0;

let activeTool = "block"; // "floor" | "wall" | "block" | "erase-block" | "socket" | "erase-socket"
let brushBlockBox = BOXES.ROUNDED;
let brushBlockGlyph = GLYPHS.DOT;
let brushSocketBox = SOCKET_BOXES.ANY;
let brushSocketGlyph = GLYPHS.HLINE;

let isPlaytest = false;
let playState = null;
let playUndoStack = [];
let playQueuedDir = null;
let playMoveCount = 0;

let lastSolution = null;
let autoPlayTimers = [];

const renderer = new BoardRenderer(canvasEl, {
  themeId: activeThemeId,
  padding: 18,
  maxTileSize: 88,
  showCoords: false,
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
    btn.textContent = meta.symbol;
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
    }
  );
  buildGlyphButtons(
    socketGlyphGridEl,
    () => brushSocketGlyph,
    (glyph) => {
      brushSocketGlyph = glyph;
      activeTool = "socket";
    }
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
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function syncFormFromRoom() {
  const room = currentRoom();
  roomIdInput.value = room.id;
  roomNameInput.value = room.name || "";
  widthSelect.value = String(room.width);
  heightSelect.value = String(room.height);
}

function renderBoard() {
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
  saveRooms(rooms);
  clearSolverOutput();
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
  const room = currentRoom();
  const nextTiles = Array.from({ length: newH }, (_, y) =>
    Array.from({ length: newW }, (_, x) => {
      if (y < room.height && x < room.width) {
        return room.tiles[y][x];
      }
      return x === 0 || y === 0 || x === newW - 1 || y === newH - 1
        ? TILES.WALL
        : TILES.FLOOR;
    })
  );

  room.width = newW;
  room.height = newH;
  room.tiles = nextTiles;
  room.blocks = room.blocks.filter(
    (b) => b.x < newW && b.y < newH && nextTiles[b.y][b.x] === TILES.FLOOR
  );
  room.sockets = room.sockets.filter(
    (s) => s.x < newW && s.y < newH && nextTiles[s.y][s.x] === TILES.FLOOR
  );
  commitRoomEdit();
}

function applyPaintAt(tile, forceErase = false) {
  if (!tile || isPlaytest) return;
  const room = currentRoom();
  const { x, y } = tile;

  if (forceErase) {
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
  playQueuedDir = null;
  playMoveCount = 0;

  renderer.setHoverTile(null);
  modeBadgeEl.textContent = "Playtest";
  modeBadgeEl.classList.add("is-play");
  togglePlaytestBtn.textContent = "Back to Edit";
  playUndoBtn.hidden = false;
  playResetBtn.hidden = false;
  playtestBannerEl.hidden = true;
  renderBoard();
}

function exitPlaytest() {
  clearAutoPlay();
  isPlaytest = false;
  playState = null;
  playUndoStack = [];
  playQueuedDir = null;
  playMoveCount = 0;

  modeBadgeEl.textContent = "Edit Mode";
  modeBadgeEl.classList.remove("is-play");
  togglePlaytestBtn.textContent = "Playtest";
  playUndoBtn.hidden = true;
  playResetBtn.hidden = true;
  playtestBannerEl.hidden = true;
  renderBoard();
}

function executePlayDirection(dir) {
  if (!isPlaytest || !playState) return;
  if (renderer.isAnimating()) {
    playQueuedDir = dir;
    return;
  }

  const prev = playState;
  const result = step(prev, dir, {
    recipes: DEFAULT_RECIPES,
    allowChainMerge: false,
  });

  if (!result.moved) return;

  playUndoStack.push(cloneState(prev));
  playState = result.state;
  playMoveCount += 1;
  playUndoBtn.disabled = false;
  stageInfoEl.textContent = `Moves: ${playMoveCount}`;

  renderer.animateTransition(prev, playState, result.events, () => {
    if (result.won) {
      playtestBannerEl.textContent = `CLEARED IN ${playMoveCount} ${playMoveCount === 1 ? "MOVE" : "MOVES"}`;
      playtestBannerEl.hidden = false;
      playQueuedDir = null;
      return;
    }
    playtestBannerEl.hidden = true;
    if (playQueuedDir) {
      const next = playQueuedDir;
      playQueuedDir = null;
      executePlayDirection(next);
    }
  });
}

function handlePlayUndo() {
  if (!isPlaytest || playUndoStack.length === 0) return;
  clearAutoPlay();
  playQueuedDir = null;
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

canvasEl.addEventListener("contextmenu", (e) => {
  if (!isPlaytest) e.preventDefault();
});

canvasEl.addEventListener("pointerdown", (e) => {
  if (isPlaytest) return;
  if (e.button !== 0 && e.button !== 2) return;
  const tile = renderer.clientToTile(e.clientX, e.clientY);
  if (!tile) return;
  isDraggingPaint = true;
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

window.addEventListener("pointerup", () => {
  isDraggingPaint = false;
  lastPaintedKey = null;
});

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

toggleCoordsBtn.addEventListener("click", () => {
  renderer.showCoords = !renderer.showCoords;
  toggleCoordsBtn.classList.toggle("is-active", renderer.showCoords);
  renderer.render();
});

// Room list management
newRoomBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  const nextNum = String(rooms.length + 1).padStart(2, "0");
  rooms.push(createEmptyLevel(5, 5, nextNum, `Room ${nextNum}`));
  selectedIndex = rooms.length - 1;
  syncFormFromRoom();
  commitRoomEdit();
});

dupRoomBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  const copy = normalizeLevel(currentRoom(), rooms.length);
  copy.id = String(rooms.length + 1).padStart(2, "0");
  copy.name = `${copy.name || "Room"} Copy`;
  rooms.splice(selectedIndex + 1, 0, copy);
  selectedIndex += 1;
  syncFormFromRoom();
  commitRoomEdit();
});

moveUpBtn.addEventListener("click", () => {
  if (selectedIndex <= 0) return;
  const [item] = rooms.splice(selectedIndex, 1);
  rooms.splice(selectedIndex - 1, 0, item);
  selectedIndex -= 1;
  saveRooms(rooms);
  renderRoomList();
});

moveDownBtn.addEventListener("click", () => {
  if (selectedIndex >= rooms.length - 1) return;
  const [item] = rooms.splice(selectedIndex, 1);
  rooms.splice(selectedIndex + 1, 0, item);
  selectedIndex += 1;
  saveRooms(rooms);
  renderRoomList();
});

delRoomBtn.addEventListener("click", () => {
  if (rooms.length <= 1) return;
  if (isPlaytest) exitPlaytest();
  rooms.splice(selectedIndex, 1);
  selectedIndex = Math.min(selectedIndex, rooms.length - 1);
  syncFormFromRoom();
  commitRoomEdit();
});

resetDefaultsBtn.addEventListener("click", () => {
  if (isPlaytest) exitPlaytest();
  rooms = cloneLevels(DEFAULT_LEVELS);
  selectedIndex = 0;
  syncFormFromRoom();
  commitRoomEdit();
  jsonStatusEl.textContent = "Restored default sandbox rooms.";
});

// Room property controls
roomIdInput.addEventListener("input", () => {
  currentRoom().id = roomIdInput.value.trim() || String(selectedIndex + 1).padStart(2, "0");
  saveRooms(rooms);
  renderRoomList();
});

roomNameInput.addEventListener("input", () => {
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

  const res = solveLevel(room);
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
    const timerId = setTimeout(() => {
      executePlayDirection(dir);
    }, 240 + idx * 320);
    autoPlayTimers.push(timerId);
  });
});

// JSON Import / Export
exportRoomBtn.addEventListener("click", () => {
  jsonTextarea.value = JSON.stringify(currentRoom(), null, 2);
  jsonStatusEl.textContent = `Exported Room ${currentRoom().id}.`;
});

exportAllBtn.addEventListener("click", () => {
  jsonTextarea.value = JSON.stringify(rooms, null, 2);
  jsonStatusEl.textContent = `Exported all ${rooms.length} rooms.`;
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

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      jsonStatusEl.textContent = "Imported room list cannot be empty.";
      return;
    }
    const normalized = parsed.map((item, i) => normalizeLevel(item, i));
    for (let i = 0; i < normalized.length; i++) {
      const check = validateLevel(normalized[i]);
      if (!check.valid) {
        jsonStatusEl.textContent = `Room #${i + 1} invalid: ${check.errors[0]}`;
        return;
      }
    }
    if (isPlaytest) exitPlaytest();
    rooms = normalized;
    selectedIndex = 0;
    syncFormFromRoom();
    commitRoomEdit();
    jsonStatusEl.textContent = `Imported pack (${rooms.length} rooms).`;
    return;
  }

  const normalized = normalizeLevel(parsed, selectedIndex);
  const check = validateLevel(normalized);
  if (!check.valid) {
    jsonStatusEl.textContent = `Invalid room: ${check.errors[0]}`;
    return;
  }

  if (isPlaytest) exitPlaytest();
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

// Initial bootstrap
renderThemePills();
updatePlayPackLink();
updateToolButtons();
syncFormFromRoom();
renderRoomList();
renderBoard();
