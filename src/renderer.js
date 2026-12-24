import { BOXES, GLYPHS, SOCKET_BOXES, TILES, getTheme } from "./constants.js";
import { isSocketSatisfied } from "./engine.js";

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInQuad(t) {
  return t * t;
}

function clamp01(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function coordKey(x, y) {
  return `${x},${y}`;
}

/** Timing for every board animation, in ms. Move slides block input; effects never do. */
export const MOTION = {
  slideMs: 120,
  slideFastMs: 80,
  popMs: 200,
  thunkMs: 120,
  lockMs: 260,
  rippleMs: 340,
  bumpMs: 150,
  enterMs: 240,
  exitMs: 170,
  winStaggerMs: 55,
};

const BASE_MOTION = { ...MOTION };

/**
 * Stretch every animation by `factor` (e.g. 4 for quarter speed), to inspect
 * motion frame by frame. All timing is by elapsed time, never frame count, so
 * speed is the same at 60, 144 or 240 Hz; this only changes durations.
 */
export function setMotionScale(factor) {
  const k = Number.isFinite(factor) && factor > 0 ? factor : 1;
  for (const key of Object.keys(BASE_MOTION)) MOTION[key] = BASE_MOTION[key] * k;
}

const DIRECTION_VECTORS = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Sockets satisfied in `state`, keyed by "x,y", mapped to the block that fills them. */
function satisfiedSockets(state) {
  const byCoord = new Map();
  for (const b of state.blocks) byCoord.set(coordKey(b.x, b.y), b);
  const result = new Map();
  for (const socket of state.sockets) {
    const key = coordKey(socket.x, socket.y);
    const block = byCoord.get(key);
    if (isSocketSatisfied(socket, block)) result.set(key, block);
  }
  return result;
}

/**
 * Precompute what a slide needs per frame: event lookups by block, and which
 * sockets stay filled throughout (their block never moves), so their rings do
 * not blink off and on during the slide.
 */
export function prepareTransition(prevState, nextState, events) {
  const moveByBlockId = new Map();
  const mergeByResultId = new Map();
  const movedIds = new Set();
  for (const ev of events) {
    if (ev.type === "move") {
      moveByBlockId.set(ev.blockId, ev);
      movedIds.add(ev.blockId);
    } else if (ev.type === "merge") {
      mergeByResultId.set(ev.resultId, ev);
      movedIds.add(ev.movingId);
      movedIds.add(ev.targetId);
    }
  }

  const stableSatisfied = new Set();
  for (const [key, block] of satisfiedSockets(prevState)) {
    if (!movedIds.has(block.id)) stableSatisfied.add(key);
  }

  return { prevState, nextState, events, moveByBlockId, mergeByResultId, stableSatisfied };
}

function drawLockRing(ctx, px, py, tileSize, color, scale = 1, alpha = 1) {
  const pad = Math.max(2, tileSize * 0.045);
  const corner = Math.max(4, tileSize * 0.11);
  const cx = px + tileSize / 2;
  const cy = py + tileSize / 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, tileSize * 0.028);
  ctx.beginPath();
  ctx.moveTo(px + pad, py + pad + corner);
  ctx.lineTo(px + pad, py + pad);
  ctx.lineTo(px + pad + corner, py + pad);

  ctx.moveTo(px + tileSize - pad - corner, py + pad);
  ctx.lineTo(px + tileSize - pad, py + pad);
  ctx.lineTo(px + tileSize - pad, py + pad + corner);

  ctx.moveTo(px + tileSize - pad, py + tileSize - pad - corner);
  ctx.lineTo(px + tileSize - pad, py + tileSize - pad);
  ctx.lineTo(px + tileSize - pad - corner, py + tileSize - pad);

  ctx.moveTo(px + pad + corner, py + tileSize - pad);
  ctx.lineTo(px + pad, py + tileSize - pad);
  ctx.lineTo(px + pad, py + tileSize - pad - corner);
  ctx.stroke();
  ctx.restore();
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/**
 * Dice-style dot positions (offsets in units of block size) for the counting glyphs.
 */
const DOT_LAYOUTS = {
  [GLYPHS.DOT2]: [[-0.2, -0.2], [0.2, 0.2]],
  [GLYPHS.DOT3]: [[-0.22, -0.22], [0, 0], [0.22, 0.22]],
  [GLYPHS.DOT4]: [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]],
  [GLYPHS.DOT2H]: [[-0.2, 0], [0.2, 0]],
  [GLYPHS.DOT2V]: [[0, -0.2], [0, 0.2]],
  [GLYPHS.DOT3H]: [[-0.26, 0], [0, 0], [0.26, 0]],
  [GLYPHS.DOT3V]: [[0, -0.26], [0, 0], [0, 0.26]],
  [GLYPHS.DOT3L]: [[-0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]],
};

/**
 * Split wall tiles into "outer" walls (on the board's edge row/column) and
 * inner walls. With thin outer walls enabled, outer walls are drawn as a thin
 * line around the floor instead of full tiles; inner walls stay thick blockers.
 */
export function isOuterWall(tiles, x, y) {
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  if (tiles[y]?.[x] !== TILES.WALL) return false;
  return x === 0 || y === 0 || x === width - 1 || y === height - 1;
}

/**
 * How walls are drawn:
 * - "edge": walls on the board's edge row/column become a thin line; all others stay thick.
 * - "outside": every wall joined to the board edge through other walls is outside the
 *   room and becomes a thin line; only walls standing free inside the room stay thick.
 * - "thick": every wall is a full tile.
 */
export const WALL_STYLES = Object.freeze(["edge", "outside", "thick"]);
export const DEFAULT_WALL_STYLE = "edge";

/**
 * A grid of booleans marking the walls drawn as "outside" (thin) for a wall style.
 */
export function outerWallMask(tiles, style = DEFAULT_WALL_STYLE) {
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  const mask = Array.from({ length: height }, () => Array(width).fill(false));
  if (style === "thick") return mask;
  const queue = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isOuterWall(tiles, x, y)) {
        mask[y][x] = true;
        queue.push([x, y]);
      }
    }
  }
  if (style !== "outside") return mask;
  // Flood through walls that touch, edge-to-edge, a wall already outside
  while (queue.length > 0) {
    const [x, y] = queue.pop();
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (mask[ny][nx] || tiles[ny][nx] !== TILES.WALL) continue;
      mask[ny][nx] = true;
      queue.push([nx, ny]);
    }
  }
  return mask;
}

function drawGlyphSolid(ctx, glyph, cx, cy, blockSize, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = "butt";

  const thickness = Math.max(2.5, blockSize * 0.125);
  const arm = blockSize * 0.255;

  if (glyph === GLYPHS.DOT) {
    ctx.beginPath();
    ctx.arc(cx, cy, blockSize * 0.165, 0, Math.PI * 2);
    ctx.fill();
  } else if (DOT_LAYOUTS[glyph]) {
    const r = blockSize * 0.1;
    for (const [ox, oy] of DOT_LAYOUTS[glyph]) {
      ctx.beginPath();
      ctx.arc(cx + ox * blockSize, cy + oy * blockSize, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (glyph === GLYPHS.HLINE) {
    ctx.fillRect(cx - arm, cy - thickness / 2, arm * 2, thickness);
  } else if (glyph === GLYPHS.VLINE) {
    ctx.fillRect(cx - thickness / 2, cy - arm, thickness, arm * 2);
  } else if (glyph === GLYPHS.CROSS) {
    ctx.fillRect(cx - arm, cy - thickness / 2, arm * 2, thickness);
    ctx.fillRect(cx - thickness / 2, cy - arm, thickness, arm * 2);
  }
  ctx.restore();
}

/**
 * Draw a single glyph as a small icon (used by editor palette buttons).
 */
export function drawGlyphIcon(canvas, glyph, color, cssSize = 26) {
  const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);
  drawGlyphSolid(ctx, glyph, cssSize / 2, cssSize / 2, cssSize * 1.15, color);
}

function drawSocketGlyphDotted(ctx, glyph, cx, cy, tileSize, strokeColor) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  const lineWidth = Math.max(1.5, tileSize * 0.032);
  ctx.lineWidth = lineWidth;
  const dash = Math.max(2.5, tileSize * 0.055);
  const gap = Math.max(2.5, tileSize * 0.05);
  ctx.setLineDash([dash, gap]);
  ctx.lineCap = "round";

  const blockScale = tileSize * 0.78;
  const arm = blockScale * 0.255;
  const barHalf = Math.max(3, blockScale * 0.068);

  if (glyph === GLYPHS.DOT) {
    ctx.beginPath();
    ctx.arc(cx, cy, blockScale * 0.175, 0, Math.PI * 2);
    ctx.stroke();
  } else if (DOT_LAYOUTS[glyph]) {
    ctx.setLineDash([]);
    for (const [ox, oy] of DOT_LAYOUTS[glyph]) {
      ctx.beginPath();
      ctx.arc(cx + ox * blockScale, cy + oy * blockScale, blockScale * 0.095, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (glyph === GLYPHS.HLINE) {
    drawRoundedRectPath(ctx, cx - arm, cy - barHalf, arm * 2, barHalf * 2, barHalf);
    ctx.stroke();
  } else if (glyph === GLYPHS.VLINE) {
    drawRoundedRectPath(ctx, cx - barHalf, cy - arm, barHalf * 2, arm * 2, barHalf);
    ctx.stroke();
  } else if (glyph === GLYPHS.CROSS) {
    ctx.beginPath();
    ctx.moveTo(cx - arm, cy);
    ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm);
    ctx.lineTo(cx, cy + arm);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSocketBoxOutline(ctx, boxRequirement, x, y, tileSize, strokeColor) {
  if (!boxRequirement || boxRequirement === SOCKET_BOXES.ANY) return;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  const lineWidth = Math.max(1.5, tileSize * 0.032);
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "miter";

  const inset = tileSize * 0.135;
  const left = x + inset;
  const top = y + inset;
  const right = x + tileSize - inset;
  const bottom = y + tileSize - inset;

  if (boxRequirement === SOCKET_BOXES.ROUNDED) {
    const r = (right - left) * 0.28;
    const dash = Math.max(2.5, tileSize * 0.055);
    const gap = Math.max(2.5, tileSize * 0.048);
    ctx.setLineDash([dash, gap]);

    // Four curved corner arcs echoing the Rounded Slider silhouette
    const corners = [
      { cx: left + r, cy: top + r, start: Math.PI, end: Math.PI * 1.5 },
      { cx: right - r, cy: top + r, start: Math.PI * 1.5, end: Math.PI * 2 },
      { cx: right - r, cy: bottom - r, start: 0, end: Math.PI * 0.5 },
      { cx: left + r, cy: bottom - r, start: Math.PI * 0.5, end: Math.PI },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, r, c.start, c.end);
      ctx.stroke();
    }
  } else if (boxRequirement === SOCKET_BOXES.SHARP) {
    // Four crisp 90-degree square brackets echoing the Sharp 1-Stepper silhouette
    const arm = (right - left) * 0.22;
    ctx.setLineDash([]);
    ctx.beginPath();
    // Top-left
    ctx.moveTo(left, top + arm);
    ctx.lineTo(left, top);
    ctx.lineTo(left + arm, top);
    // Top-right
    ctx.moveTo(right - arm, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right, top + arm);
    // Bottom-right
    ctx.moveTo(right, bottom - arm);
    ctx.lineTo(right, bottom);
    ctx.lineTo(right - arm, bottom);
    // Bottom-left
    ctx.moveTo(left + arm, bottom);
    ctx.lineTo(left, bottom);
    ctx.lineTo(left, bottom - arm);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBlock(ctx, { x, y, box, glyph, scale = 1 }, layout, theme) {
  const { originX, originY, tileSize } = layout;
  const cx = originX + (x + 0.5) * tileSize;
  const cy = originY + (y + 0.5) * tileSize;
  // Room pictures use tiny tiles, where a fixed 3px inset would leave no block at all
  const inset = Math.min(Math.max(3, tileSize * 0.11), tileSize * 0.2);
  const baseSize = tileSize - inset * 2;
  const size = baseSize * scale;
  const left = cx - size / 2;
  const top = cy - size / 2;

  const radius =
    box === BOXES.ROUNDED ? size * 0.29 : Math.max(1, size * 0.025);

  ctx.save();
  ctx.fillStyle = theme.blockFill;
  drawRoundedRectPath(ctx, left, top, size, size, radius);
  ctx.fill();

  drawGlyphSolid(ctx, glyph, cx, cy, size, theme.glyphColor);
  ctx.restore();
}

const ERASE_COLOR = "#E5484D";

/**
 * Draw what a brush stamp would put on one tile at (px, py). Used for the
 * editor's hover ghost and the "current brush" chip, so both match the board.
 * `stamp` is { tool, box?, glyph? } (see src/brush.js).
 */
export function drawStampTile(ctx, stamp, px, py, tileSize, theme) {
  const layout = { originX: px, originY: py, tileSize };
  if (stamp.tool === "wall") {
    ctx.fillStyle = theme.wall;
    ctx.fillRect(px, py, tileSize, tileSize);
  } else if (stamp.tool === "block") {
    drawBlock(ctx, { x: 0, y: 0, box: stamp.box, glyph: stamp.glyph }, layout, theme);
  } else if (stamp.tool === "socket") {
    drawSocketBoxOutline(ctx, stamp.box, px, py, tileSize, theme.socketStroke);
    drawSocketGlyphDotted(ctx, stamp.glyph, px + tileSize / 2, py + tileSize / 2, tileSize, theme.socketStroke);
  } else if (stamp.tool === "erase") {
    const m = tileSize * 0.3;
    ctx.save();
    ctx.strokeStyle = ERASE_COLOR;
    ctx.lineWidth = Math.max(2, tileSize * 0.06);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px + m, py + m);
    ctx.lineTo(px + tileSize - m, py + tileSize - m);
    ctx.moveTo(px + tileSize - m, py + m);
    ctx.lineTo(px + m, py + tileSize - m);
    ctx.stroke();
    ctx.restore();
  } else if (stamp.tool === "pick") {
    // Crosshair: "this tile will be copied"
    const c = tileSize / 2;
    const r = tileSize * 0.2;
    ctx.save();
    ctx.strokeStyle = theme.hoverStroke;
    ctx.lineWidth = Math.max(1.5, tileSize * 0.04);
    ctx.beginPath();
    ctx.arc(px + c, py + c, r, 0, Math.PI * 2);
    ctx.moveTo(px + c, py + c - r * 1.7);
    ctx.lineTo(px + c, py + c + r * 1.7);
    ctx.moveTo(px + c - r * 1.7, py + c);
    ctx.lineTo(px + c + r * 1.7, py + c);
    ctx.stroke();
    ctx.restore();
  }
}

/** Draw a brush stamp as a small framed tile (the editor's "current brush" chip). */
export function drawStampChip(canvas, stamp, themeId, cssSize = 56) {
  const theme = getTheme(themeId);
  const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.fillStyle = theme.floor;
  ctx.fillRect(0, 0, cssSize, cssSize);
  drawStampTile(ctx, stamp, 0, 0, cssSize, theme);
}

/**
 * Draw a small picture of a room for the room list. The solid wall border is
 * cropped away so the playable part is as large as it can be.
 */
export function drawRoomThumb(canvas, room, themeId, cssSize = 44, maxTile = 16) {
  const theme = getTheme(themeId);
  const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme.boardBg;
  ctx.fillRect(0, 0, cssSize, cssSize);

  let [x0, y0, x1, y1] = [room.width, room.height, -1, -1];
  room.tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      if (tile === TILES.WALL) return;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }),
  );
  if (x1 < 0) return; // nothing but wall

  const cols = x1 - x0 + 1;
  const rows = y1 - y0 + 1;
  const size = Math.min((cssSize - 6) / Math.max(cols, rows), maxTile);
  const ox = (cssSize - size * cols) / 2;
  const oy = (cssSize - size * rows) / 2;
  const at = (x, y) => [ox + (x - x0) * size, oy + (y - y0) * size];

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const [px, py] = at(x, y);
      ctx.fillStyle = room.tiles[y][x] === TILES.WALL ? theme.wall : theme.gridLine;
      ctx.fillRect(px, py, size, size);
      if (room.tiles[y][x] === TILES.WALL) continue;
      ctx.fillStyle = theme.floor;
      ctx.fillRect(px + 0.5, py + 0.5, size - 1, size - 1);
    }
  }
  for (const s of room.sockets) {
    drawStampTile(ctx, { tool: "socket", box: s.box, glyph: s.glyph }, ...at(s.x, s.y), size, theme);
  }
  for (const b of room.blocks) {
    drawStampTile(ctx, { tool: "block", box: b.box, glyph: b.glyph }, ...at(b.x, b.y), size, theme);
  }
}

export class BoardRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.theme = getTheme(options.themeId);
    this.padding = options.padding ?? 14;
    this.maxTileSize = options.maxTileSize ?? 92;
    this.showCoords = options.showCoords ?? false;
    this.wallStyle = WALL_STYLES.includes(options.wallStyle) ? options.wallStyle : DEFAULT_WALL_STYLE;
    // Editor aid: faintly show outer wall tiles in thin mode so they stay paintable.
    this.ghostOuterWalls = options.ghostOuterWalls ?? false;

    this.state = null;
    this.hoverTile = null;
    // Editor: the brush stamp drawn as a see-through ghost on the hovered tile
    this.hoverPreview = null;
    this.layout = { originX: 0, originY: 0, tileSize: 48, cssWidth: 300, cssHeight: 300 };

    // `animation` is the one blocking slide (input waits for it). `effects` are
    // short flourishes (merge pop, socket lock-in, bump, win ripple) that play on
    // top and never hold up the next move. `fade` drives room enter/exit.
    this.animation = null;
    this.effects = [];
    this.fade = null;
    this.rafId = null;
    this.tick = this.tick.bind(this);

    this.reducedMotion = prefersReducedMotion();
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener?.("change", (e) => {
        this.reducedMotion = e.matches;
      });
    }
  }

  setTheme(themeId) {
    this.theme = getTheme(themeId);
    this.render();
  }

  /**
   * Show `state` immediately, dropping any slide or flourish in progress.
   * `{ enter: true }` fades the board in, for a new room.
   */
  setState(state, { enter = false } = {}) {
    this.cancelAnimation();
    this.effects = [];
    this.fade =
      enter && !this.reducedMotion
        ? { start: performance.now(), durationMs: MOTION.enterMs, from: 0, to: 1 }
        : null;
    this.state = state;
    this.resize();
    this.render();
    if (this.fade) this.schedule();
  }

  setHoverPreview(stamp) {
    this.hoverPreview = stamp;
    if (this.hoverTile) this.render();
  }

  setHoverTile(tile) {
    const prev = this.hoverTile;
    if (prev?.x === tile?.x && prev?.y === tile?.y) return;
    this.hoverTile = tile;
    this.render();
  }

  /** True while a move slide is playing. Flourishes do not count. */
  isAnimating() {
    return this.animation !== null;
  }

  cancelAnimation() {
    this.animation = null;
  }

  /** Redraw on the next frame (cheap to call repeatedly, e.g. on resize). */
  requestRender() {
    this.schedule();
  }

  schedule() {
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  isBusy(now) {
    if (this.animation || this.effects.length > 0) return true;
    return this.fade !== null && now < this.fade.start + this.fade.durationMs;
  }

  tick() {
    this.rafId = null;
    const now = performance.now();

    let done = null;
    const anim = this.animation;
    if (anim && now - anim.start >= anim.durationMs) {
      this.animation = null;
      this.settle(anim, now);
      done = anim.onComplete;
    }

    this.effects = this.effects.filter((e) => now < e.start + e.durationMs);
    if (this.fade && this.fade.to === 1 && now >= this.fade.start + this.fade.durationMs) {
      this.fade = null;
    }

    this.render();
    if (typeof done === "function") done();
    if (this.isBusy(performance.now())) this.schedule();
  }

  addEffect(effect) {
    // Reduced motion keeps the socket lock-in (it tells you a goal was met)
    // and drops purely decorative flourishes.
    if (this.reducedMotion && effect.type !== "lock") return;
    this.effects.push(effect);
    this.schedule();
  }

  /** Queue the flourishes a finished slide earns: merge pops and socket lock-ins. */
  settle(anim, now) {
    for (const ev of anim.events) {
      if (ev.type === "merge") {
        this.addEffect({ type: "pop", blockId: ev.resultId, start: now, durationMs: MOTION.popMs });
      } else if (ev.type === "move" && ev.box === BOXES.SHARP) {
        // Sharp blocks step and stop dead: a short squash sells the "thunk".
        this.addEffect({ type: "thunk", blockId: ev.blockId, start: now, durationMs: MOTION.thunkMs });
      }
    }
    for (const key of satisfiedSockets(anim.nextState).keys()) {
      if (!anim.stableSatisfied.has(key)) {
        this.addEffect({ type: "lock", key, start: now, durationMs: MOTION.lockMs });
      }
    }
  }

  /** Small nudge in `direction` when a swipe moves nothing, so input never feels ignored. */
  bump(direction) {
    const vec = DIRECTION_VECTORS[direction];
    if (!vec || !this.state) return;
    this.effects = this.effects.filter((e) => e.type !== "bump");
    this.addEffect({ type: "bump", ...vec, start: performance.now(), durationMs: MOTION.bumpMs });
  }

  /** Ripple every filled socket in turn. Returns how long the flourish lasts, in ms. */
  celebrate() {
    if (!this.state || this.reducedMotion) return 0;
    const now = performance.now();
    const keys = [...satisfiedSockets(this.state).keys()];
    keys.forEach((key, i) => {
      this.addEffect({
        type: "ripple",
        key,
        start: now + i * MOTION.winStaggerMs,
        durationMs: MOTION.rippleMs,
      });
    });
    return keys.length === 0 ? 0 : (keys.length - 1) * MOTION.winStaggerMs + MOTION.rippleMs;
  }

  /** Fade the board out; it stays hidden until the next `setState`. */
  fadeOut(durationMs = MOTION.exitMs) {
    if (this.reducedMotion) return 0;
    this.fade = { start: performance.now(), durationMs, from: 1, to: 0 };
    this.schedule();
    return durationMs;
  }

  /** Drop any fade, e.g. when an undo interrupts a room exit. */
  clearFade() {
    this.fade = null;
    this.render();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layout.cssWidth = rect.width;
    this.layout.cssHeight = rect.height;

    if (this.state) {
      const availW = Math.max(40, rect.width - this.padding * 2);
      const availH = Math.max(40, rect.height - this.padding * 2);
      const rawTile = Math.floor(
        Math.min(availW / this.state.width, availH / this.state.height, this.maxTileSize)
      );
      const tileSize = Math.max(18, rawTile);
      const boardW = tileSize * this.state.width;
      const boardH = tileSize * this.state.height;
      this.layout.tileSize = tileSize;
      this.layout.originX = Math.floor((rect.width - boardW) / 2);
      this.layout.originY = Math.floor((rect.height - boardH) / 2);
    }
  }

  /**
   * Map browser client coordinates to `{ x, y }` grid tile or `null` if outside the board.
   */
  clientToTile(clientX, clientY) {
    if (!this.state) return null;
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const tx = Math.floor((px - this.layout.originX) / this.layout.tileSize);
    const ty = Math.floor((py - this.layout.originY) / this.layout.tileSize);
    if (tx < 0 || tx >= this.state.width || ty < 0 || ty >= this.state.height) {
      return null;
    }
    return { x: tx, y: ty };
  }

  /**
   * Slide blocks from `prevState` to `nextState` (ease-out). `onComplete` runs as
   * soon as the slide lands; merge pops and socket lock-ins then play on top
   * without blocking further input.
   */
  animateTransition(prevState, nextState, events, onComplete, durationMs = MOTION.slideMs) {
    this.cancelAnimation();
    this.state = nextState;
    this.resize();

    const anim = {
      ...prepareTransition(prevState, nextState, events),
      start: performance.now(),
      durationMs,
      onComplete,
    };

    // Slides always play, even with reduced motion: they show where each block
    // went, which is gameplay information, and they are short single-tile-scale
    // moves rather than the large decorative motion the setting is meant to stop.
    if (durationMs <= 0) {
      this.settle(anim, anim.start);
      this.render();
      if (typeof onComplete === "function") onComplete();
      return;
    }

    this.animation = anim;
    this.render();
    this.schedule();
  }

  effectProgress(effect, now) {
    return clamp01((now - effect.start) / effect.durationMs);
  }

  /** Per-frame flourish lookups, so drawing code does not scan the effect list per block. */
  collectEffects(now) {
    const pops = new Map();
    const locks = new Map();
    const ripples = new Map();
    let offsetX = 0;
    let offsetY = 0;
    for (const e of this.effects) {
      if (now < e.start) continue;
      const t = this.effectProgress(e, now);
      if (e.type === "pop") {
        pops.set(e.blockId, 1 + 0.15 * Math.sin(Math.PI * easeOutCubic(t)));
      } else if (e.type === "thunk") {
        pops.set(e.blockId, 1 - 0.07 * Math.sin(Math.PI * t));
      } else if (e.type === "lock") {
        locks.set(e.key, t);
      } else if (e.type === "ripple") {
        ripples.set(e.key, t);
      } else if (e.type === "bump") {
        const amount = 0.075 * Math.sin(Math.PI * t) * (1 - 0.4 * t);
        offsetX += e.dx * amount;
        offsetY += e.dy * amount;
      }
    }
    return { pops, locks, ripples, offsetX, offsetY };
  }

  fadeAmount(now) {
    if (!this.fade) return 1;
    const t = easeOutCubic(this.effectProgress(this.fade, now));
    return this.fade.from + (this.fade.to - this.fade.from) * t;
  }

  render() {
    const ctx = this.ctx;
    const { cssWidth, cssHeight, originX, originY, tileSize } = this.layout;
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    if (!this.state) return;

    const now = performance.now();
    const theme = this.theme;
    const { width, height, tiles, sockets } = this.state;
    const boardW = width * tileSize;
    const boardH = height * tileSize;
    const fx = this.collectEffects(now);

    ctx.save();
    const fade = this.fadeAmount(now);
    if (fade < 1) {
      const scale = 0.965 + 0.035 * fade;
      const bcx = originX + boardW / 2;
      const bcy = originY + boardH / 2;
      ctx.globalAlpha = fade;
      ctx.translate(bcx, bcy);
      ctx.scale(scale, scale);
      ctx.translate(-bcx, -bcy);
    }

    const thin = this.wallStyle !== "thick";
    const outerMask = outerWallMask(tiles, this.wallStyle);
    const outer = (x, y) => outerMask[y][x];

    // Subtle board outer frame (thin mode lets the page show through the outer ring)
    if (!thin) {
      ctx.fillStyle = theme.boardBg;
      ctx.fillRect(originX - 1, originY - 1, boardW + 2, boardH + 2);
    }

    // 1. Draw floor tiles & subtle grid lines
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = originX + x * tileSize;
        const py = originY + y * tileSize;
        if (tiles[y][x] === TILES.FLOOR) {
          ctx.fillStyle = theme.floor;
          ctx.fillRect(px, py, tileSize, tileSize);
          ctx.strokeStyle = theme.gridLine;
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, tileSize - 1, tileSize - 1);
        } else if (!outer(x, y)) {
          ctx.fillStyle = theme.wall;
          ctx.fillRect(px, py, tileSize, tileSize);
        } else if (this.ghostOuterWalls) {
          // One continuous tint (no per-tile gaps) so the outside reads as a single
          // area that meets the thin edge line cleanly.
          ctx.save();
          ctx.globalAlpha = 0.1;
          ctx.fillStyle = theme.wall;
          ctx.fillRect(px, py, tileSize, tileSize);
          ctx.restore();
        }
      }
    }

    // 2. Subtle architectural crisp edge along wall-to-floor transitions
    ctx.strokeStyle = theme.wallEdge;
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (tiles[y][x] !== TILES.WALL || outer(x, y)) continue;
        const px = originX + x * tileSize;
        const py = originY + y * tileSize;
        if (y > 0 && tiles[y - 1][x] === TILES.FLOOR) {
          ctx.beginPath();
          ctx.moveTo(px, py + 0.5);
          ctx.lineTo(px + tileSize, py + 0.5);
          ctx.stroke();
        }
        if (y < height - 1 && tiles[y + 1][x] === TILES.FLOOR) {
          ctx.beginPath();
          ctx.moveTo(px, py + tileSize - 0.5);
          ctx.lineTo(px + tileSize, py + tileSize - 0.5);
          ctx.stroke();
        }
        if (x > 0 && tiles[y][x - 1] === TILES.FLOOR) {
          ctx.beginPath();
          ctx.moveTo(px + 0.5, py);
          ctx.lineTo(px + 0.5, py + tileSize);
          ctx.stroke();
        }
        if (x < width - 1 && tiles[y][x + 1] === TILES.FLOOR) {
          ctx.beginPath();
          ctx.moveTo(px + tileSize - 0.5, py);
          ctx.lineTo(px + tileSize - 0.5, py + tileSize);
          ctx.stroke();
        }
      }
    }

    // 2b. Thin outer walls: a crisp line around the room (floor plus thick inner walls)
    //     wherever it meets an outer wall or the board edge. Inner walls count as room so
    //     the line runs along them too instead of stopping short with a nub.
    //     Each edge is a band just outside its tile, stretched by the line width at
    //     both ends so outside corners fill in. Clipping to "not floor" trims those
    //     stretches at inside corners (no stubs poking into the room), and filling every
    //     band as one path avoids darker seams where bands overlap.
    if (thin) {
      const lw = Math.max(2, Math.round(tileSize * 0.045));
      const isOpenEdge = (nx, ny) =>
        nx < 0 || ny < 0 || nx >= width || ny >= height || outerMask[ny][nx];
      const bands = new Path2D();
      const floorArea = new Path2D();
      floorArea.rect(originX - tileSize, originY - tileSize, boardW + tileSize * 2, boardH + tileSize * 2);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (outer(x, y)) continue;
          const px = originX + x * tileSize;
          const py = originY + y * tileSize;
          floorArea.rect(px, py, tileSize, tileSize);
          if (isOpenEdge(x, y - 1)) bands.rect(px - lw, py - lw, tileSize + lw * 2, lw);
          if (isOpenEdge(x, y + 1)) bands.rect(px - lw, py + tileSize, tileSize + lw * 2, lw);
          if (isOpenEdge(x - 1, y)) bands.rect(px - lw, py - lw, lw, tileSize + lw * 2);
          if (isOpenEdge(x + 1, y)) bands.rect(px + tileSize, py - lw, lw, tileSize + lw * 2);
        }
      }
      ctx.save();
      ctx.clip(floorArea, "evenodd"); // everything around the board except the room's tiles
      ctx.fillStyle = theme.wall;
      ctx.fill(bands, "nonzero");
      ctx.restore();
    }

    // 3. Floor sockets, tinted when filled. Mid-slide only sockets that stay
    //    filled count, so rings do not flicker on every move.
    const anim = this.animation;
    const filled = satisfiedSockets(this.state);
    const showFilled = (key) => (anim ? anim.stableSatisfied.has(key) : filled.has(key));

    for (const socket of sockets) {
      const px = originX + socket.x * tileSize;
      const py = originY + socket.y * tileSize;
      const cx = px + tileSize / 2;
      const cy = py + tileSize / 2;
      const key = coordKey(socket.x, socket.y);

      if (showFilled(key)) {
        const lockT = fx.locks.get(key);
        ctx.save();
        if (lockT !== undefined) ctx.globalAlpha *= easeOutCubic(lockT);
        ctx.fillStyle = theme.socketSatisfiedBg;
        ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
        ctx.restore();
      }

      drawSocketBoxOutline(ctx, socket.box, px, py, tileSize, theme.socketStroke);
      drawSocketGlyphDotted(ctx, socket.glyph, cx, cy, tileSize, theme.socketStroke);
    }

    // 4. Blocks, sliding or settled, with any pop / bump flourish applied.
    if (anim) {
      const progress = clamp01((now - anim.start) / anim.durationMs);
      this.renderAnimatedBlocks(ctx, progress, fx);
    } else {
      for (const block of this.state.blocks) {
        drawBlock(
          ctx,
          {
            ...block,
            x: block.x + fx.offsetX,
            y: block.y + fx.offsetY,
            scale: fx.pops.get(block.id) ?? 1,
          },
          this.layout,
          theme
        );
      }
    }

    // Lock-in corners around filled sockets: newly filled ones snap in from
    // slightly larger, and the win ripple pushes a ring outward.
    for (const socket of sockets) {
      const key = coordKey(socket.x, socket.y);
      if (!showFilled(key)) continue;
      const px = originX + socket.x * tileSize;
      const py = originY + socket.y * tileSize;
      const lockT = fx.locks.get(key);
      if (lockT !== undefined) {
        const eased = easeOutBack(lockT);
        drawLockRing(ctx, px, py, tileSize, theme.socketSatisfiedRing, 1.3 - 0.3 * eased, clamp01(lockT * 2.5));
      } else {
        drawLockRing(ctx, px, py, tileSize, theme.socketSatisfiedRing);
      }
      const rippleT = fx.ripples.get(key);
      if (rippleT !== undefined) {
        const eased = easeOutCubic(rippleT);
        drawLockRing(ctx, px, py, tileSize, theme.socketSatisfiedRing, 1 + 0.32 * eased, 1 - rippleT);
      }
    }

    // 5. Optional editor hover overlay
    if (this.hoverTile) {
      const { x, y } = this.hoverTile;
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const px = originX + x * tileSize;
        const py = originY + y * tileSize;
        ctx.save();
        ctx.fillStyle = theme.hoverFill;
        ctx.fillRect(px, py, tileSize, tileSize);
        if (this.hoverPreview) {
          ctx.globalAlpha = this.hoverPreview.tool === "erase" || this.hoverPreview.tool === "pick" ? 1 : 0.45;
          drawStampTile(ctx, this.hoverPreview, px, py, tileSize, theme);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = this.hoverPreview?.tool === "erase" ? ERASE_COLOR : theme.hoverStroke;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
        ctx.restore();
      }
    }

    // 6. Optional subtle coordinates in editor mode
    if (this.showCoords && tileSize >= 36) {
      ctx.save();
      ctx.fillStyle = theme.textMuted;
      ctx.font = `10px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.globalAlpha = 0.55;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (tiles[y][x] !== TILES.FLOOR) continue;
          ctx.fillText(`${x},${y}`, originX + x * tileSize + 3, originY + y * tileSize + 3);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draw one frame of a slide at linear `progress` (0..1). Rounded blocks glide
   * in (ease-out); sharp blocks accelerate into their single step (ease-in) so
   * they land with a hard stop.
   */
  renderAnimatedBlocks(ctx, progress, fx) {
    const { moveByBlockId, mergeByResultId, nextState } = this.animation;
    const theme = this.theme;
    const glideT = easeOutCubic(progress);
    const stepT = easeInQuad(progress);
    const easeFor = (box) => (box === BOXES.SHARP ? stepT : glideT);
    const lerp = (a, b, t) => a + (b - a) * t;
    const draw = (block) =>
      drawBlock(
        ctx,
        { ...block, x: block.x + fx.offsetX, y: block.y + fx.offsetY },
        this.layout,
        theme
      );

    for (const block of nextState.blocks) {
      const mergeEv = mergeByResultId.get(block.id);
      if (mergeEv) {
        // The target may itself have slid this turn (it was swept first), so
        // follow its own move instead of drawing it at the meeting tile.
        const targetMove = moveByBlockId.get(mergeEv.targetId);
        const targetT = targetMove ? easeFor(targetMove.box) : 0;
        draw({
          x: targetMove ? lerp(targetMove.fromX, targetMove.toX, targetT) : mergeEv.toX,
          y: targetMove ? lerp(targetMove.fromY, targetMove.toY, targetT) : mergeEv.toY,
          box: mergeEv.targetBox,
          glyph: mergeEv.targetGlyph,
        });
        const movingT = easeFor(mergeEv.movingBox);
        draw({
          x: lerp(mergeEv.fromX, mergeEv.toX, movingT),
          y: lerp(mergeEv.fromY, mergeEv.toY, movingT),
          box: mergeEv.movingBox,
          glyph: mergeEv.movingGlyph,
        });
        continue;
      }

      const moveEv = moveByBlockId.get(block.id);
      if (moveEv) {
        const t = easeFor(moveEv.box);
        draw({ ...block, x: lerp(moveEv.fromX, moveEv.toX, t), y: lerp(moveEv.fromY, moveEv.toY, t) });
        continue;
      }

      drawBlock(
        ctx,
        {
          ...block,
          x: block.x + fx.offsetX,
          y: block.y + fx.offsetY,
          scale: fx.pops.get(block.id) ?? 1,
        },
        this.layout,
        theme
      );
    }
  }
}
