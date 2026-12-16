import { DEFAULT_THEME, STORAGE_KEYS, THEMES, getTheme } from "./constants.js";
import { createInitialState } from "./engine.js";
import { createInputController } from "./input.js";
import { DEFAULT_LEVELS, cloneLevels, normalizeLevel, validateLevel } from "./levels.js";
import { createDefaultRules, normalizeRules, toStepOptions } from "./rules.js";
import { createPlayback } from "./playback.js";
import { BoardRenderer, MOTION, setMotionScale } from "./renderer.js";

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
// ?slowmo=4 plays every animation at quarter speed, for inspecting motion.
setMotionScale(Number.parseFloat(params.get("slowmo")));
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

const savedWallStyle = (() => {
  try {
    return localStorage.getItem(STORAGE_KEYS.WALL_STYLE);
  } catch {
    return null;
  }
})();

const renderer = new BoardRenderer(canvasEl, {
  themeId: activeThemeId,
  padding: 16,
  maxTileSize: 96,
  // ?walls=edge|outside|thick, else the editor's last choice
  wallStyle: params.get("walls") ?? savedWallStyle,
});

let roomIndex = resolveInitialRoomIndex(levels, params.get("room"));
let isClearing = false;
let clearTimeoutId = null;

const playback = createPlayback({
  renderer,
  getStepOptions: () => stepOptions,
  onChange: updateHud,
  onWin: handleWin,
});

function cancelClearBeat() {
  if (clearTimeoutId !== null) {
    clearTimeout(clearTimeoutId);
    clearTimeoutId = null;
  }
  if (isClearing) renderer.clearFade();
  isClearing = false;
}

function updateHud() {
  const room = levels[roomIndex];
  if (roomNumberEl.textContent !== room.id) {
    roomNumberEl.textContent = room.id;
    // Restart the CSS tick-in so the new number reads as a change.
    roomNumberEl.classList.remove("is-changing");
    void roomNumberEl.offsetWidth;
    roomNumberEl.classList.add("is-changing");
  }
  roomNumberEl.title = room.name || `Room ${room.id}`;
  prevRoomBtn.disabled = roomIndex <= 0;
  nextRoomBtn.disabled = roomIndex >= levels.length - 1;
  undoBtn.disabled = !playback.canUndo();
}

function loadRoom(index) {
  cancelClearBeat();
  clearOverlayEl.hidden = true;
  roomIndex = Math.max(0, Math.min(levels.length - 1, index));
  playback.load(createInitialState(levels[roomIndex]), { enter: true });
}

/** Win beat: ripple the filled sockets, fade the board out, then bring in the next room. */
function handleWin() {
  isClearing = true;
  const celebrateMs = renderer.celebrate();
  clearTimeoutId = setTimeout(() => {
    const fadeMs = renderer.fadeOut(MOTION.exitMs);
    clearTimeoutId = setTimeout(() => {
      clearTimeoutId = null;
      isClearing = false;
      if (roomIndex < levels.length - 1) {
        loadRoom(roomIndex + 1);
      } else {
        renderer.clearFade();
        clearSubEl.textContent = isEditorPack
          ? `Cleared all ${levels.length} editor rooms.`
          : `Cleared all ${levels.length} sandbox rooms.`;
        clearOverlayEl.hidden = false;
      }
    }, fadeMs);
  }, Math.max(260, celebrateMs));
}

function executeDirection(dir) {
  if (isClearing || !clearOverlayEl.hidden) return;
  playback.move(dir);
}

function handleUndo() {
  cancelClearBeat();
  clearOverlayEl.hidden = true;
  playback.undo();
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

// Resize on the next frame so a slide in progress keeps playing instead of
// snapping to its end state.
const resizeObserver = new ResizeObserver(() => {
  renderer.resize();
  renderer.requestRender();
});
resizeObserver.observe(boardStageEl);

loadRoom(roomIndex);
