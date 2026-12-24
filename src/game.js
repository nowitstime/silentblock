import { DEFAULT_THEME, STORAGE_KEYS, THEMES, getTheme } from "./constants.js";
import { createInitialState } from "./engine.js";
import { createInputController } from "./input.js";
import { DEFAULT_LEVELS, cloneLevels } from "./levels.js";
import { createPackSwitcher, listPackGroups, openPackRef, resolvePackRef } from "./pack-switcher.js";
import { browserStorage, createPackStore } from "./packs.js";
import { activeRuleset, createDefaultRules, toStepOptions } from "./rules.js";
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

const DEFAULT_PACK_REF = "default";
const DEFAULT_PACK_NAME = "Default rooms";

/**
 * The pack to play for a ref, or the built-in rooms when it names none. It also
 * becomes the pack the editor opens next.
 */
function loadPack(ref) {
  const found = resolvePackRef(packStore, ref);
  if (!found) {
    return {
      ref: DEFAULT_PACK_REF,
      name: DEFAULT_PACK_NAME,
      levels: cloneLevels(DEFAULT_LEVELS),
      stepOptions: toStepOptions(createDefaultRules()),
    };
  }
  // With no saved packs, the browser may still hold rooms from before packs existed. The
  // editor saves those as the first pack, but not if a starter is already marked open.
  if (packStore.list().length > 0) found.open();
  return {
    ref,
    name: found.name,
    levels: found.rooms,
    stepOptions: toStepOptions(activeRuleset(found.library).rules),
  };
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
const packStore = createPackStore(browserStorage());
// ?pack=editor plays whatever the editor has open; otherwise a pack ref (see pack-switcher.js)
const packParam = params.get("pack");
let pack = loadPack(packParam === "editor" ? openPackRef(packStore) : packParam);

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

const editorHref = `./editor.html?theme=${encodeURIComponent(activeThemeId)}`;
editorLinkEl.href = editorHref;
overlayEditorLinkEl.href = editorHref;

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

let roomIndex = resolveInitialRoomIndex(pack.levels, params.get("room"));
let isClearing = false;
let clearTimeoutId = null;

const playback = createPlayback({
  renderer,
  getStepOptions: () => pack.stepOptions,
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
  const room = pack.levels[roomIndex];
  if (roomNumberEl.textContent !== room.id) {
    roomNumberEl.textContent = room.id;
    // Restart the CSS tick-in so the new number reads as a change.
    roomNumberEl.classList.remove("is-changing");
    void roomNumberEl.offsetWidth;
    roomNumberEl.classList.add("is-changing");
  }
  roomNumberEl.title = room.name || `Room ${room.id}`;
  prevRoomBtn.disabled = roomIndex <= 0;
  nextRoomBtn.disabled = roomIndex >= pack.levels.length - 1;
  undoBtn.disabled = !playback.canUndo();
}

function loadRoom(index) {
  cancelClearBeat();
  clearOverlayEl.hidden = true;
  roomIndex = Math.max(0, Math.min(pack.levels.length - 1, index));
  playback.load(createInitialState(pack.levels[roomIndex]), { enter: true });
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
      if (roomIndex < pack.levels.length - 1) {
        loadRoom(roomIndex + 1);
      } else {
        renderer.clearFade();
        clearSubEl.textContent = `Cleared all ${pack.levels.length} rooms in ${pack.name}.`;
        replayBtn.textContent = `Replay ${pack.levels[0].id}`;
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
  if (roomIndex < pack.levels.length - 1) loadRoom(roomIndex + 1);
});

undoBtn.addEventListener("click", handleUndo);
resetBtn.addEventListener("click", handleReset);
replayBtn.addEventListener("click", () => loadRoom(0));

// Switch packs while playing, and come back to the room you left each pack on
const lastPlayedRoom = new Map(); // pack ref -> room index
createPackSwitcher(document.getElementById("pack-switcher"), {
  getGroups: () => [
    { label: "Built in", packs: [{ ref: DEFAULT_PACK_REF, name: DEFAULT_PACK_NAME }] },
    ...listPackGroups(packStore),
  ],
  getCurrent: () => pack.ref,
  onSwitch(ref) {
    lastPlayedRoom.set(pack.ref, roomIndex);
    pack = loadPack(ref);
    // Keep the address in step, so a reload stays in this pack
    params.set("pack", pack.ref);
    params.delete("room");
    history.replaceState(null, "", `?${params}`);
    loadRoom(lastPlayedRoom.get(pack.ref) ?? 0);
  },
});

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
