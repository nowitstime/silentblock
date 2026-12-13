import { BOXES, GLYPHS, SOCKET_BOXES, TILES, getTheme } from "./constants.js";
import { isSocketSatisfied } from "./engine.js";

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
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
  const inset = Math.max(3, tileSize * 0.11);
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

export class BoardRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.theme = getTheme(options.themeId);
    this.padding = options.padding ?? 14;
    this.maxTileSize = options.maxTileSize ?? 92;
    this.showCoords = options.showCoords ?? false;
    this.thinOuterWalls = options.thinOuterWalls ?? true;
    // Editor aid: faintly show outer wall tiles in thin mode so they stay paintable.
    this.ghostOuterWalls = options.ghostOuterWalls ?? false;

    this.state = null;
    this.hoverTile = null;
    this.layout = { originX: 0, originY: 0, tileSize: 48, cssWidth: 300, cssHeight: 300 };

    this.animation = null;
    this.rafId = null;
  }

  setTheme(themeId) {
    this.theme = getTheme(themeId);
    this.render();
  }

  setState(state) {
    this.cancelAnimation();
    this.state = state;
    this.resize();
    this.render();
  }

  setHoverTile(tile) {
    const prev = this.hoverTile;
    if (prev?.x === tile?.x && prev?.y === tile?.y) return;
    this.hoverTile = tile;
    this.render();
  }

  isAnimating() {
    return this.animation !== null;
  }

  cancelAnimation() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.animation = null;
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
   * Animate one deterministic board transition (~130ms ease-out + subtle merge pop).
   */
  animateTransition(prevState, nextState, events, onComplete, durationMs = 135) {
    this.cancelAnimation();
    this.state = nextState;
    this.resize();

    const startTime = performance.now();
    this.animation = {
      prevState,
      nextState,
      events,
      startTime,
      durationMs,
      onComplete,
    };

    const tick = (now) => {
      if (!this.animation) return;
      const elapsed = now - this.animation.startTime;
      const progress = Math.min(1, elapsed / this.animation.durationMs);
      this.render(progress);

      if (progress < 1) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        const done = this.animation.onComplete;
        this.animation = null;
        this.rafId = null;
        this.render();
        if (typeof done === "function") done();
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  render(animProgress = 1) {
    const ctx = this.ctx;
    const { cssWidth, cssHeight, originX, originY, tileSize } = this.layout;
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    if (!this.state) return;

    const theme = this.theme;
    const { width, height, tiles, sockets } = this.state;
    const boardW = width * tileSize;
    const boardH = height * tileSize;

    const thin = this.thinOuterWalls;
    const outer = (x, y) => thin && isOuterWall(tiles, x, y);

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
          ctx.save();
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = theme.wall;
          ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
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

    // 2b. Thin outer walls: a crisp line wherever floor meets an outer wall or the board edge
    if (thin) {
      const lw = Math.max(2, Math.round(tileSize * 0.045));
      ctx.fillStyle = theme.wall;
      const isOpenEdge = (nx, ny) =>
        nx < 0 || ny < 0 || nx >= width || ny >= height || isOuterWall(tiles, nx, ny);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (tiles[y][x] !== TILES.FLOOR) continue;
          const px = originX + x * tileSize;
          const py = originY + y * tileSize;
          // Lines sit just outside the floor tile and overlap at corners so joins are clean.
          if (isOpenEdge(x, y - 1)) ctx.fillRect(px - lw, py - lw, tileSize + lw * 2, lw);
          if (isOpenEdge(x, y + 1)) ctx.fillRect(px - lw, py + tileSize, tileSize + lw * 2, lw);
          if (isOpenEdge(x - 1, y)) ctx.fillRect(px - lw, py - lw, lw, tileSize + lw * 2);
          if (isOpenEdge(x + 1, y)) ctx.fillRect(px + tileSize, py - lw, lw, tileSize + lw * 2);
        }
      }
    }

    // 3. Draw floor sockets (with subtle satisfied tint when idle and matched)
    const restingByCoord = new Map();
    if (!this.animation) {
      for (const b of this.state.blocks) {
        restingByCoord.set(`${b.x},${b.y}`, b);
      }
    }

    for (const socket of sockets) {
      const px = originX + socket.x * tileSize;
      const py = originY + socket.y * tileSize;
      const cx = px + tileSize / 2;
      const cy = py + tileSize / 2;

      const satisfied =
        !this.animation &&
        isSocketSatisfied(socket, restingByCoord.get(`${socket.x},${socket.y}`));

      if (satisfied) {
        ctx.fillStyle = theme.socketSatisfiedBg;
        ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
      }

      drawSocketBoxOutline(ctx, socket.box, px, py, tileSize, theme.socketStroke);
      drawSocketGlyphDotted(ctx, socket.glyph, cx, cy, tileSize, theme.socketStroke);
    }

    // 4. Draw blocks (either animated or settled)
    if (this.animation && animProgress < 1) {
      this.renderAnimatedBlocks(ctx, animProgress);
    } else {
      for (const block of this.state.blocks) {
        drawBlock(ctx, block, this.layout, theme);
      }

      // Subtle satisfied lock-in accent corners around matched blocks
      for (const socket of sockets) {
        const resting = restingByCoord.get(`${socket.x},${socket.y}`);
        if (!isSocketSatisfied(socket, resting)) continue;
        const px = originX + socket.x * tileSize;
        const py = originY + socket.y * tileSize;
        const pad = Math.max(2, tileSize * 0.045);
        const corner = Math.max(4, tileSize * 0.11);
        ctx.save();
        ctx.strokeStyle = theme.socketSatisfiedRing;
        ctx.lineWidth = Math.max(1.5, tileSize * 0.028);
        ctx.beginPath();
        // Top-left & bottom-right minimal tick marks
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
        ctx.strokeStyle = theme.hoverStroke;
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
  }

  renderAnimatedBlocks(ctx, rawProgress) {
    const { events, nextState } = this.animation;
    const theme = this.theme;
    const movePhaseEnd = 0.78;
    const moveT = easeOutCubic(Math.min(1, rawProgress / movePhaseEnd));
    const mergeT =
      rawProgress > movePhaseEnd
        ? (rawProgress - movePhaseEnd) / (1 - movePhaseEnd)
        : 0;

    const moveByBlockId = new Map();
    const mergeByResultId = new Map();

    for (const ev of events) {
      if (ev.type === "move") {
        moveByBlockId.set(ev.blockId, ev);
      } else if (ev.type === "merge") {
        mergeByResultId.set(ev.resultId, ev);
      }
    }

    for (const block of nextState.blocks) {
      const mergeEv = mergeByResultId.get(block.id);
      if (mergeEv) {
        if (rawProgress < movePhaseEnd) {
          // Draw the target block first (sliding too if it moved this turn),
          // then the moving block sliding into it
          const targetMove = moveByBlockId.get(mergeEv.targetId);
          const targetFromX = targetMove ? targetMove.fromX : mergeEv.toX;
          const targetFromY = targetMove ? targetMove.fromY : mergeEv.toY;
          drawBlock(
            ctx,
            {
              x: targetFromX + (mergeEv.toX - targetFromX) * moveT,
              y: targetFromY + (mergeEv.toY - targetFromY) * moveT,
              box: mergeEv.targetBox,
              glyph: mergeEv.targetGlyph,
            },
            this.layout,
            theme
          );
          drawBlock(
            ctx,
            {
              x: mergeEv.fromX + (mergeEv.toX - mergeEv.fromX) * moveT,
              y: mergeEv.fromY + (mergeEv.toY - mergeEv.fromY) * moveT,
              box: mergeEv.movingBox,
              glyph: mergeEv.movingGlyph,
            },
            this.layout,
            theme
          );
        } else {
          // Snappy scale pop for the newly merged block
          const popScale = 1 + 0.09 * Math.sin(mergeT * Math.PI);
          drawBlock(ctx, { ...block, scale: popScale }, this.layout, theme);
        }
        continue;
      }

      const moveEv = moveByBlockId.get(block.id);
      if (moveEv) {
        drawBlock(
          ctx,
          {
            ...block,
            x: moveEv.fromX + (moveEv.toX - moveEv.fromX) * moveT,
            y: moveEv.fromY + (moveEv.toY - moveEv.fromY) * moveT,
          },
          this.layout,
          theme
        );
        continue;
      }

      drawBlock(ctx, block, this.layout, theme);
    }
  }
}
