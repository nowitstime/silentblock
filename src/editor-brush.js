// Editor brush panel: the "current brush" chip, tool buttons, the options for
// the active tool, recent brushes, the switch toast, and brush shortcuts.
// The editor owns painting; this module owns what the brush is and how it is shown.

import {
  BLOCK_SHAPES,
  GLYPH_FAMILIES,
  SOCKET_SHAPES,
  TOOLS,
  applyStamp,
  brushStamp,
  createBrush,
  cycleGlyph,
  cycleShape,
  describeStamp,
  glyphForKey,
  glyphLabel,
  keyForGlyph,
  pushRecent,
  stampKey,
  usesGlyph,
} from "./brush.js";
import { drawGlyphIcon, drawStampChip } from "./renderer.js";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"';

// Simple line icons (currentColor) so tools read at a glance in every theme.
const TOOL_ICONS = {
  block: `<svg ${SVG_NS}><rect x="4" y="4" width="16" height="16" rx="5" fill="currentColor"/><circle cx="12" cy="12" r="2.6" fill="var(--panel-bg)"/></svg>`,
  socket: `<svg ${SVG_NS} fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2.4"><rect x="4.5" y="4.5" width="15" height="15" rx="4"/></svg>`,
  wall: `<svg ${SVG_NS}><rect x="3" y="3" width="18" height="18" fill="currentColor"/><path d="M3 9h18M3 15h18M9 3v6M15 9v6M9 15v6" stroke="var(--panel-bg)" stroke-width="1.4"/></svg>`,
  floor: `<svg ${SVG_NS} fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="17" height="17"/><path d="M12 3.5v17M3.5 12h17" opacity=".45"/></svg>`,
  erase: `<svg ${SVG_NS} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M14.5 4.5l5 5-9 9H6l-2.5-2.5a1.5 1.5 0 010-2.1z"/><path d="M9.5 9.5l5 5M10.5 18.5H20"/></svg>`,
  pick: `<svg ${SVG_NS} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 3.5a2.1 2.1 0 013 3l-2 2 1 1-1.5 1.5-5-5L13.5 4.5l1 1z"/><path d="M12 7.5l-7 7V19h4.5l7-7"/></svg>`,
};

// A tool key held at least this long acts as a spring-loaded tool (Photoshop style):
// the previous tool comes back on release.
const SPRING_HOLD_MS = 320;
const TOAST_MS = 1100;

/**
 * @param {object} opts
 * @param {() => string} opts.getThemeId
 * @param {(brush) => void} opts.onChange   called after every brush change
 * @param {() => boolean} opts.isEnabled    false during playtest (shortcuts off)
 */
export function createBrushPanel({ getThemeId, onChange, isEnabled }) {
  const el = {
    chip: document.getElementById("brush-chip"),
    title: document.getElementById("brush-title"),
    detail: document.getElementById("brush-detail"),
    tools: document.getElementById("brush-tools"),
    options: document.getElementById("brush-options"),
    recentWrap: document.getElementById("brush-recent-wrap"),
    recent: document.getElementById("brush-recent"),
    toast: document.getElementById("brush-toast"),
    toastChip: document.getElementById("brush-toast-chip"),
    toastText: document.getElementById("brush-toast-text"),
  };

  let brush = createBrush();
  let recent = [];
  let toastTimer = null;
  const toolButtons = new Map();
  const isPhone = () => window.matchMedia("(max-width: 960px)").matches;

  // ---- Tool buttons (built once) ----
  for (const tool of TOOLS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tool-btn";
    btn.dataset.tool = tool.id;
    btn.title = `${tool.label} (${tool.key}) — ${tool.hint}`;
    btn.setAttribute("aria-label", `${tool.label}, shortcut ${tool.key}`);
    btn.innerHTML = `${TOOL_ICONS[tool.id]}<span class="tool-btn-label">${tool.label}</span><kbd class="tool-btn-key">${tool.key}</kbd>`;
    btn.addEventListener("click", () => set({ ...brush, tool: tool.id }, { toast: false }));
    el.tools.appendChild(btn);
    toolButtons.set(tool.id, btn);
  }

  function styleColor(name, fallback) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  function segmented(label, shapes, selected, onPick) {
    const wrap = document.createElement("div");
    wrap.className = "brush-field";
    const head = document.createElement("div");
    head.className = "brush-section-label";
    head.innerHTML = `${label} <kbd>X</kbd>`;
    const row = document.createElement("div");
    row.className = "segmented";
    row.setAttribute("role", "radiogroup");
    row.setAttribute("aria-label", label);
    for (const shape of shapes) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `seg-btn${shape.id === selected ? " is-active" : ""}`;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(shape.id === selected));
      btn.title = shape.hint;
      btn.innerHTML = `<span class="shape-icon shape-${shape.id}"></span>${shape.label}`;
      btn.addEventListener("click", () => onPick(shape.id));
      row.appendChild(btn);
    }
    wrap.append(head, row);
    return wrap;
  }

  function glyphPalette(selected, onPick) {
    const wrap = document.createElement("div");
    wrap.className = "brush-field";
    const head = document.createElement("div");
    head.className = "brush-section-label";
    head.innerHTML = "Glyph <kbd>1</kbd>–<kbd>0</kbd>";
    const strip = document.createElement("div");
    strip.className = "glyph-palette";
    const text = styleColor("--text", "#111");
    const accentText = styleColor("--accent-text", "#fff");
    for (const family of GLYPH_FAMILIES) {
      const group = document.createElement("div");
      group.className = "glyph-family";
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", family.label);
      for (const glyph of family.glyphs) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = glyph === selected;
        btn.className = `glyph-btn${active ? " is-active" : ""}`;
        btn.setAttribute("role", "radio");
        btn.setAttribute("aria-checked", String(active));
        const key = keyForGlyph(glyph);
        btn.title = key ? `${glyphLabel(glyph)} (${key})` : glyphLabel(glyph);
        btn.setAttribute("aria-label", glyphLabel(glyph));
        const icon = document.createElement("canvas");
        icon.className = "glyph-icon";
        drawGlyphIcon(icon, glyph, active ? accentText : text, 22);
        btn.appendChild(icon);
        if (key) {
          const k = document.createElement("span");
          k.className = "glyph-key";
          k.textContent = key;
          btn.appendChild(k);
        }
        btn.addEventListener("click", () => onPick(glyph));
        group.appendChild(btn);
      }
      strip.appendChild(group);
    }
    wrap.append(head, strip);
    if (isPhone()) {
      // Keep the chosen glyph in view in the scrolling strip.
      requestAnimationFrame(() => strip.querySelector(".is-active")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
    }
    return wrap;
  }

  function renderOptions() {
    el.options.innerHTML = "";
    if (brush.tool === "block") {
      el.options.append(
        segmented("Shape", BLOCK_SHAPES, brush.blockBox, (id) => set({ ...brush, blockBox: id }, { toast: false })),
        glyphPalette(brush.blockGlyph, (g) => set({ ...brush, blockGlyph: g }, { toast: false })),
      );
    } else if (brush.tool === "socket") {
      el.options.append(
        segmented("Accepts", SOCKET_SHAPES, brush.socketBox, (id) => set({ ...brush, socketBox: id }, { toast: false })),
        glyphPalette(brush.socketGlyph, (g) => set({ ...brush, socketGlyph: g }, { toast: false })),
      );
    } else {
      const hint = document.createElement("p");
      hint.className = "brush-hint";
      hint.textContent = TOOLS.find((t) => t.id === brush.tool)?.hint ?? "";
      el.options.appendChild(hint);
    }
    el.options.dataset.tool = brush.tool;
  }

  function renderRecent() {
    el.recentWrap.hidden = recent.length === 0;
    el.recent.innerHTML = "";
    const currentKey = stampKey(brushStamp(brush));
    for (const stamp of recent) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isCurrent = stampKey(stamp) === currentKey;
      btn.className = `recent-btn${isCurrent ? " is-active" : ""}`;
      const { title, detail } = describeStamp(stamp);
      btn.title = usesGlyph(stamp.tool) ? `${title} · ${detail}` : title;
      btn.setAttribute("aria-label", btn.title);
      const c = document.createElement("canvas");
      drawStampChip(c, stamp, getThemeId(), 30);
      btn.appendChild(c);
      btn.addEventListener("click", () => set(applyStamp(brush, stamp), { toast: false }));
      el.recent.appendChild(btn);
    }
  }

  function renderCurrent() {
    const stamp = brushStamp(brush);
    const { title, detail } = describeStamp(stamp);
    drawStampChip(el.chip, stamp, getThemeId(), isPhone() ? 48 : 60);
    el.title.textContent = title;
    el.detail.textContent = detail;
    for (const [id, btn] of toolButtons) {
      btn.classList.toggle("is-active", id === brush.tool);
      btn.setAttribute("aria-pressed", String(id === brush.tool));
    }
  }

  function showToast() {
    const stamp = brushStamp(brush);
    const { title, detail } = describeStamp(stamp);
    drawStampChip(el.toastChip, stamp, getThemeId(), 26);
    el.toastText.textContent = usesGlyph(stamp.tool) ? `${title} · ${detail}` : title;
    el.toast.hidden = false;
    // Restart the fade each time the brush changes.
    el.toast.classList.remove("is-showing");
    void el.toast.offsetWidth;
    el.toast.classList.add("is-showing");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("is-showing");
      toastTimer = setTimeout(() => (el.toast.hidden = true), 220);
    }, TOAST_MS);
  }

  function render() {
    renderCurrent();
    renderOptions();
    renderRecent();
  }

  /** Replace the brush. Keyboard / picker changes show a toast over the board. */
  function set(next, { toast = true } = {}) {
    const changed = JSON.stringify(next) !== JSON.stringify(brush);
    brush = next;
    render();
    if (changed && toast) showToast();
    onChange(brush);
  }

  // ---- Keyboard ----
  const TOOL_BY_KEY = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));
  let spring = null; // { key, downAt, previousTool }

  function typingTarget(e) {
    return e.target instanceof HTMLElement && e.target.closest("input, textarea, select");
  }

  window.addEventListener("keydown", (e) => {
    if (typingTarget(e) || e.ctrlKey || e.metaKey || e.altKey || !isEnabled()) return;
    const key = e.key.toLowerCase();
    if (TOOL_BY_KEY[key]) {
      if (e.repeat) return;
      spring = { key, downAt: performance.now(), previousTool: brush.tool };
      set({ ...brush, tool: TOOL_BY_KEY[key] });
    } else if (key === "x") {
      set(cycleShape(brush));
    } else if (key === "[" || key === "]") {
      const delta = key === "]" ? 1 : -1;
      const field = brush.tool === "socket" ? "socketGlyph" : "blockGlyph";
      set({ ...brush, tool: brush.tool === "socket" ? "socket" : "block", [field]: cycleGlyph(brush[field], delta) });
    } else if (glyphForKey(key)) {
      const glyph = glyphForKey(key);
      if (brush.tool === "socket") set({ ...brush, socketGlyph: glyph });
      else set({ ...brush, tool: "block", blockGlyph: glyph });
    } else {
      return;
    }
    e.preventDefault();
  });

  window.addEventListener("keyup", (e) => {
    if (!spring || e.key.toLowerCase() !== spring.key) return;
    const held = performance.now() - spring.downAt;
    const { previousTool } = spring;
    spring = null;
    if (held >= SPRING_HOLD_MS && previousTool !== brush.tool) set({ ...brush, tool: previousTool });
  });
  window.addEventListener("blur", () => (spring = null));

  render();

  return {
    get brush() {
      return brush;
    },
    stamp: () => brushStamp(brush),
    set,
    /** Copy a stamp (from the picker) into the brush. */
    load(stamp) {
      set(applyStamp(brush, stamp));
    },
    /** Remember a stamp that was actually painted. */
    noteUsed(stamp) {
      const next = pushRecent(recent, stamp, isPhone() ? 6 : 8);
      if (next !== recent) {
        recent = next;
        renderRecent();
      }
    },
    /** Redraw after a theme change or layout change. */
    refresh: render,
  };
}
