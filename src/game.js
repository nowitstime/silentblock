import { DEFAULT_THEME, STORAGE_KEYS, THEMES, getTheme } from "./constants.js";
import { cloneState, createInitialState, step } from "./engine.js";
import { createInputController } from "./input.js";
import { DEFAULT_LEVELS, cloneLevels, normalizeLevel, validateLevel } from "./levels.js";
import { createDefaultRules, normalizeRules, toStepOptions } from "./rules.js";
import { BoardRenderer } from "./renderer.js";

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

function loadLevelsFromPack(packParam) {
  if (packParam === "editor") {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_ROOMS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validRooms = parsed
            .map((lvl, i) => normalizeLevel(lvl, i))
            .filter((lvl) => validateLevel(lvl).valid);
          if (validRooms.length > 0) {
            return { levels: validRooms, isEditorPack: true };
          }
        }
      }
    } catch {
      // Fall back cleanly to built-in levels
    }
  }
  return { levels: cloneLevels(DEFAULT_LEVELS), isEditorPack: false };
}

function loadRulesFromPack(isEditorPack) {
  if (isEditorPack) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.EDITOR_RULES);
      if (raw) return normalizeRules(JSON.parse(raw));
    } catch {
      // Fall back cleanly to default rules
    }
  }
  return createDefaultRules();
}

function resolveInitialRoomIndex(levels, roomParam) {
  if (!roomParam) return 0;
  const byId = levels.findIndex((lvl) => lvl.id === roomParam);
  if (byId >= 0) return byId;
  const numeric = Number.parseInt(roomParam, 10);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= levels.length) {
    return numeric - 1;
  }
  return 0;
}

const params = new URLSearchParams(window.location.search);
const savedTheme = (() => {
  try {
    return localStorage.getItem(STORAGE_KEYS.THEME);
  } catch {
    return null;
  }
})();
const themeParam = params.get("theme");
const initialTheme = THEMES[themeParam]
  ? themeParam
  : THEMES[savedTheme]
    ? savedTheme
    : DEFAULT_THEME;

const activeThemeId = applyDocumentTheme(initialTheme);
const { levels, isEditorPack } = loadLevelsFromPack(params.get("pack"));
const stepOptions = toStepOptions(loadRulesFromPack(isEditorPack));

const roomNumberEl = document.getElementById("room-number");
const prevRoomBtn = document.getElementById("prev-room-btn");
const nextRoomBtn = document.getElementById("next-room-btn");
const boardStageEl = document.getElementById("board-stage");
const canvasEl = document.getElementById("board-canvas");
const undoBtn = document.getElementById("undo-btn");
const resetBtn = document.getElementById("reset-btn");
const clearOverlayEl = document.getElementById("clear-overlay");
const clearSubEl = document.getElementById("clear-sub");
const replayBtn = document.getElementById("replay-btn");
const editorLinkEl = document.getElementById("editor-link");
const overlayEditorLinkEl = document.getElementById("overlay-editor-link");
const packIndicatorEl = document.getElementById("pack-indicator");

replayBtn.textContent = `Replay ${levels[0].id}`;

const editorHref = `./editor.html?theme=${encodeURIComponent(activeThemeId)}`;
editorLinkEl.href = editorHref;
overlayEditorLinkEl.href = editorHref;

if (isEditorPack) {
  packIndicatorEl.hidden = false;
  packIndicatorEl.innerHTML = `· Editor Pack · <a class="subtle-link" href="./index.html?theme=${encodeURIComponent(activeThemeId)}">Default Rooms</a>`;
}

const renderer = new BoardRenderer(canvasEl, {
  themeId: activeThemeId,
  padding: 16,
  maxTileSize: 96,
});

let roomIndex = resolveInitialRoomIndex(levels, params.get("room"));
let currentState = null;
let undoStack = [];
// Small FIFO so fast swipes/keys are played in order, never dropped
const MAX_QUEUED_DIRECTIONS = 3;
let queuedDirections = [];
let isClearing = false;
let clearTimeoutId = null;

function cancelClearBeat() {
  if (clearTimeoutId !== null) {
    clearTimeout(clearTimeoutId);
    clearTimeoutId = null;
  }
  isClearing = false;
}

function updateHud() {
  const room = levels[roomIndex];
  roomNumberEl.textContent = room.id;
  roomNumberEl.title = room.name || `Room ${room.id}`;
  prevRoomBtn.disabled = roomIndex <= 0;
  nextRoomBtn.disabled = roomIndex >= levels.length - 1;
  undoBtn.disabled = undoStack.length === 0;
}

function loadRoom(index) {
  cancelClearBeat();
  queuedDirections = [];
  clearOverlayEl.hidden = true;
  roomIndex = Math.max(0, Math.min(levels.length - 1, index));
  currentState = createInitialState(levels[roomIndex]);
  undoStack = [];
  renderer.setState(currentState);
  updateHud();
}

function handleWin() {
  isClearing = true;
  queuedDirections = [];
  clearTimeoutId = setTimeout(() => {
    clearTimeoutId = null;
    isClearing = false;
    if (roomIndex < levels.length - 1) {
      loadRoom(roomIndex + 1);
    } else {
      clearSubEl.textContent = isEditorPack
        ? `Cleared all ${levels.length} editor rooms.`
        : `Cleared all ${levels.length} sandbox rooms.`;
      clearOverlayEl.hidden = false;
    }
  }, 420);
}

function executeDirection(dir) {
  if (isClearing || !clearOverlayEl.hidden) return;

  if (renderer.isAnimating()) {
    if (queuedDirections.length < MAX_QUEUED_DIRECTIONS) queuedDirections.push(dir);
    return;
  }

  const prevState = currentState;
  const result = step(prevState, dir, stepOptions);

  if (!result.moved) {
    // A queued no-op move must not stall the moves queued behind it
    if (queuedDirections.length > 0) executeDirection(queuedDirections.shift());
    return;
  }

  undoStack.push(cloneState(prevState));
  currentState = result.state;
  updateHud();

  renderer.animateTransition(prevState, currentState, result.events, () => {
    if (result.won) {
      handleWin();
      return;
    }

    if (queuedDirections.length > 0) {
      executeDirection(queuedDirections.shift());
    }
  });
}

function handleUndo() {
  if (undoStack.length === 0) return;
  cancelClearBeat();
  clearOverlayEl.hidden = true;
  queuedDirections = [];
  currentState = undoStack.pop();
  renderer.setState(currentState);
  updateHud();
}

function handleReset() {
  loadRoom(roomIndex);
}

prevRoomBtn.addEventListener("click", () => {
  if (roomIndex > 0) loadRoom(roomIndex - 1);
});

nextRoomBtn.addEventListener("click", () => {
  if (roomIndex < levels.length - 1) loadRoom(roomIndex + 1);
});

undoBtn.addEventListener("click", handleUndo);
resetBtn.addEventListener("click", handleReset);
replayBtn.addEventListener("click", () => loadRoom(0));

createInputController({
  element: boardStageEl,
  onDirection: executeDirection,
  onUndo: handleUndo,
  onReset: handleReset,
  // Always enabled: moves are ignored while the clear overlay shows (see executeDirection),
  // but Undo / Reset keep working there.
  isEnabled: () => true,
});

const resizeObserver = new ResizeObserver(() => {
  renderer.resize();
  renderer.render();
});
resizeObserver.observe(boardStageEl);
window.addEventListener("resize", () => {
  renderer.resize();
  renderer.render();
});

loadRoom(roomIndex);
