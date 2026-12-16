export const DIRECTIONS = Object.freeze({
  up: Object.freeze({ name: "up", dx: 0, dy: -1, axis: "vertical", arrow: "↑" }),
  right: Object.freeze({ name: "right", dx: 1, dy: 0, axis: "horizontal", arrow: "→" }),
  down: Object.freeze({ name: "down", dx: 0, dy: 1, axis: "vertical", arrow: "↓" }),
  left: Object.freeze({ name: "left", dx: -1, dy: 0, axis: "horizontal", arrow: "←" }),
});

export const DIRECTION_ORDER = Object.freeze(["up", "right", "down", "left"]);

export const TILES = Object.freeze({
  FLOOR: "floor",
  WALL: "wall",
});

export const BOXES = Object.freeze({
  ROUNDED: "rounded",
  SHARP: "sharp",
});

export const SOCKET_BOXES = Object.freeze({
  ANY: "any",
  ROUNDED: "rounded",
  SHARP: "sharp",
});

export const GLYPHS = Object.freeze({
  DOT: "dot",
  DOT2: "dot2",
  DOT3: "dot3",
  DOT4: "dot4",
  DOT2H: "dot2h",
  DOT2V: "dot2v",
  DOT3H: "dot3h",
  DOT3V: "dot3v",
  DOT3L: "dot3l",
  HLINE: "hline",
  VLINE: "vline",
  CROSS: "cross",
});

export const GLYPH_META = Object.freeze([
  Object.freeze({ id: GLYPHS.DOT, label: "Dot", symbol: "●" }),
  Object.freeze({ id: GLYPHS.DOT2H, label: "2 Dots Side by Side", symbol: "‥" }),
  Object.freeze({ id: GLYPHS.DOT2V, label: "2 Dots Stacked", symbol: "∶" }),
  Object.freeze({ id: GLYPHS.DOT3H, label: "3 Dots Row", symbol: "…" }),
  Object.freeze({ id: GLYPHS.DOT3V, label: "3 Dots Column", symbol: "⋮" }),
  Object.freeze({ id: GLYPHS.DOT3L, label: "3 Dots L", symbol: "⠣" }),
  Object.freeze({ id: GLYPHS.DOT4, label: "4 Dots", symbol: "⚃" }),
  Object.freeze({ id: GLYPHS.HLINE, label: "H-Line", symbol: "━" }),
  Object.freeze({ id: GLYPHS.VLINE, label: "V-Line", symbol: "┃" }),
  Object.freeze({ id: GLYPHS.CROSS, label: "Cross", symbol: "╋" }),
  Object.freeze({ id: GLYPHS.DOT2, label: "2 Dots (Diagonal)", symbol: "⚁" }),
  Object.freeze({ id: GLYPHS.DOT3, label: "3 Dots (Diagonal)", symbol: "⚂" }),
]);

export const VALID_TILES = new Set(Object.values(TILES));
export const VALID_BOXES = new Set(Object.values(BOXES));
export const VALID_SOCKET_BOXES = new Set(Object.values(SOCKET_BOXES));
export const VALID_GLYPHS = new Set(Object.values(GLYPHS));

export const DEFAULT_THEME = "paper";

export const THEMES = Object.freeze({
  paper: Object.freeze({
    id: "paper",
    label: "Paper",
    pageBg: "#F4F4F2",
    panelBg: "#FFFFFF",
    panelBorder: "#DCDCD8",
    text: "#141414",
    textMuted: "#6A6A66",
    accentBg: "#141414",
    accentText: "#FFFFFF",
    boardBg: "#E8E8E4",
    floor: "#FFFFFF",
    gridLine: "#EBEBE8",
    wall: "#2B2B2B",
    wallEdge: "#1F1F1F",
    blockFill: "#111111",
    blockStroke: "#000000",
    glyphColor: "#FFFFFF",
    socketStroke: "#7E7E78",
    socketSatisfiedBg: "#EDEDEA",
    socketSatisfiedRing: "#111111",
    hoverFill: "rgba(17, 17, 17, 0.08)",
    hoverStroke: "rgba(17, 17, 17, 0.45)",
  }),
  stone: Object.freeze({
    id: "stone",
    label: "Stone",
    pageBg: "#DFDFDC",
    panelBg: "#ECECE9",
    panelBorder: "#C8C8C2",
    text: "#121212",
    textMuted: "#585854",
    accentBg: "#121212",
    accentText: "#F2F2EF",
    boardBg: "#D2D2CD",
    floor: "#EFEFEC",
    gridLine: "#DFDFDA",
    wall: "#363636",
    wallEdge: "#262626",
    blockFill: "#111111",
    blockStroke: "#000000",
    glyphColor: "#F8F8F6",
    socketStroke: "#6D6D67",
    socketSatisfiedBg: "#E0E0DA",
    socketSatisfiedRing: "#111111",
    hoverFill: "rgba(17, 17, 17, 0.1)",
    hoverStroke: "rgba(17, 17, 17, 0.5)",
  }),
  stark: Object.freeze({
    id: "stark",
    label: "Stark",
    pageBg: "#FFFFFF",
    panelBg: "#FFFFFF",
    panelBorder: "#D4D4D4",
    text: "#000000",
    textMuted: "#5C5C5C",
    accentBg: "#000000",
    accentText: "#FFFFFF",
    boardBg: "#F2F2F2",
    floor: "#FFFFFF",
    gridLine: "#E6E6E6",
    wall: "#181818",
    wallEdge: "#000000",
    blockFill: "#000000",
    blockStroke: "#000000",
    glyphColor: "#FFFFFF",
    socketStroke: "#757575",
    socketSatisfiedBg: "#F0F0F0",
    socketSatisfiedRing: "#000000",
    hoverFill: "rgba(0, 0, 0, 0.07)",
    hoverStroke: "rgba(0, 0, 0, 0.5)",
  }),
  void: Object.freeze({
    id: "void",
    label: "Void",
    pageBg: "#0E0E0F",
    panelBg: "#171719",
    panelBorder: "#2E2E32",
    text: "#F2F2F0",
    textMuted: "#9A9A96",
    accentBg: "#F2F2F0",
    accentText: "#0E0E0F",
    boardBg: "#141416",
    floor: "#1B1B1E",
    gridLine: "#26262A",
    wall: "#34343A",
    wallEdge: "#44444C",
    blockFill: "#F2F2F0",
    blockStroke: "#FFFFFF",
    glyphColor: "#111111",
    socketStroke: "#8C8C88",
    socketSatisfiedBg: "#25252A",
    socketSatisfiedRing: "#F2F2F0",
    hoverFill: "rgba(255, 255, 255, 0.1)",
    hoverStroke: "rgba(255, 255, 255, 0.55)",
  }),
});

export const STORAGE_KEYS = Object.freeze({
  EDITOR_ROOMS: "silentblock.editor.rooms.v1",
  EDITOR_RULES: "silentblock.editor.rules.v1",
  EDITOR_RULESETS: "silentblock.editor.rulesets.v1",
  EDITOR_CHAPTERS: "silentblock.editor.chapters.v1",
  THEME: "silentblock.theme.v1",
  WALL_STYLE: "silentblock.wallStyle.v1",
});

export function getTheme(themeId) {
  return THEMES[themeId] || THEMES[DEFAULT_THEME];
}
