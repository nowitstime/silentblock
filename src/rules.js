import { DIRECTIONS, GLYPHS, VALID_BOXES, VALID_GLYPHS } from "./constants.js";
import { DEFAULT_RECIPES } from "./recipes.js";

/**
 * A "ruleset" bundles everything that defines how the game plays, separately
 * from room layouts, so the editor can experiment with rules without code:
 *
 * - recipes: merge rules (see recipes.js for the per-rule schema)
 * - physics.allowChainMerge: a block that merged this swipe may merge again
 * - physics.sharpSteps: how many tiles a Sharp block moves per swipe
 * - physics.inheritBox: merged block takes the "moving" or "target" block's box
 */
export const DEFAULT_PHYSICS = Object.freeze({
  allowChainMerge: false,
  sharpSteps: 1,
  inheritBox: "moving",
});

export const INHERIT_BOX_OPTIONS = Object.freeze(["moving", "target"]);
export const AXIS_OPTIONS = Object.freeze(["any", "horizontal", "vertical"]);
export const DIRECTION_OPTIONS = Object.freeze(["any", ...Object.keys(DIRECTIONS)]);
export const RULE_BOX_OPTIONS = Object.freeze(["any", ...VALID_BOXES]);
export const RESULT_BOX_OPTIONS = Object.freeze(["inherit", ...VALID_BOXES]);

export const MAX_SHARP_STEPS = 4;

function pick(value, options, fallback) {
  return options.includes(value) ? value : fallback;
}

/**
 * Normalize one recipe into a plain object with every field explicit.
 */
export function normalizeRecipe(raw, index = 0) {
  return {
    id: typeof raw?.id === "string" && raw.id.trim() ? raw.id.trim() : `recipe-${index + 1}`,
    movingGlyph: raw?.movingGlyph,
    targetGlyph: raw?.targetGlyph,
    resultGlyph: raw?.resultGlyph,
    axis: pick(raw?.axis, AXIS_OPTIONS, "any"),
    direction: pick(raw?.direction, DIRECTION_OPTIONS, "any"),
    movingBox: pick(raw?.movingBox, RULE_BOX_OPTIONS, "any"),
    targetBox: pick(raw?.targetBox, RULE_BOX_OPTIONS, "any"),
    resultBox: pick(raw?.resultBox, RESULT_BOX_OPTIONS, "inherit"),
    symmetric: raw?.symmetric === true,
  };
}

export function normalizePhysics(raw) {
  const steps = Number.parseInt(raw?.sharpSteps, 10);
  return {
    allowChainMerge: raw?.allowChainMerge === true,
    sharpSteps: Number.isInteger(steps)
      ? Math.max(1, Math.min(MAX_SHARP_STEPS, steps))
      : DEFAULT_PHYSICS.sharpSteps,
    inheritBox: pick(raw?.inheritBox, INHERIT_BOX_OPTIONS, DEFAULT_PHYSICS.inheritBox),
  };
}

export function normalizeRules(raw) {
  const recipes = Array.isArray(raw?.recipes) ? raw.recipes : DEFAULT_RECIPES;
  return {
    recipes: recipes.map((r, i) => normalizeRecipe(r, i)),
    physics: normalizePhysics(raw?.physics),
  };
}

export function createDefaultRules() {
  return normalizeRules({ recipes: DEFAULT_RECIPES, physics: DEFAULT_PHYSICS });
}

/**
 * Validate a normalized ruleset. Returns `{ valid, errors }`.
 */
export function validateRules(rules) {
  const errors = [];
  if (!rules || !Array.isArray(rules.recipes)) {
    return { valid: false, errors: ["rules.recipes must be an array."] };
  }
  const ids = new Set();
  rules.recipes.forEach((r, i) => {
    const label = `Recipe #${i + 1} (${r.id})`;
    for (const key of ["movingGlyph", "targetGlyph", "resultGlyph"]) {
      if (!VALID_GLYPHS.has(r[key])) errors.push(`${label}: invalid ${key} "${r[key]}".`);
    }
    if (ids.has(r.id)) errors.push(`${label}: duplicate id.`);
    ids.add(r.id);
    if (r.axis !== "any" && r.direction !== "any" && DIRECTIONS[r.direction]?.axis !== r.axis) {
      errors.push(`${label}: direction "${r.direction}" can never match axis "${r.axis}".`);
    }
  });
  return { valid: errors.length === 0, errors };
}

/**
 * Convert a ruleset into the options object accepted by engine.step / solveLevel.
 */
export function toStepOptions(rules) {
  const physics = rules?.physics ?? DEFAULT_PHYSICS;
  return {
    recipes: rules?.recipes ?? DEFAULT_RECIPES,
    allowChainMerge: physics.allowChainMerge,
    sharpSteps: physics.sharpSteps,
    inheritBox: physics.inheritBox,
  };
}

/**
 * Parse a pack in any supported shape:
 * - `[room, ...]` (legacy: rooms only)
 * - `{ rules, rooms: [...] }`
 * Returns `{ rooms, rules }` where rules is null when the pack has none.
 */
export function splitPack(parsed) {
  if (Array.isArray(parsed)) return { rooms: parsed, rules: null };
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.rooms)) {
    return { rooms: parsed.rooms, rules: parsed.rules ? normalizeRules(parsed.rules) : null };
  }
  return null;
}

const sym = (id, movingGlyph, targetGlyph, resultGlyph, axis = "any") => ({
  id,
  movingGlyph,
  targetGlyph,
  resultGlyph,
  axis,
  symmetric: true,
});

/**
 * Starting points for rule experiments, loadable from the editor's Rules tab.
 */
export const RULE_PRESETS = Object.freeze({
  lines: Object.freeze({
    label: "Lines (original)",
    rules: { recipes: DEFAULT_RECIPES, physics: DEFAULT_PHYSICS },
  }),
  shapes: Object.freeze({
    label: "Dot shapes",
    rules: {
      recipes: [
        sym("dot-dot-h", GLYPHS.DOT, GLYPHS.DOT, GLYPHS.DOT2H, "horizontal"),
        sym("dot-dot-v", GLYPHS.DOT, GLYPHS.DOT, GLYPHS.DOT2V, "vertical"),
        sym("dot2h-dot-h", GLYPHS.DOT2H, GLYPHS.DOT, GLYPHS.DOT3H, "horizontal"),
        sym("dot2h-dot-v", GLYPHS.DOT2H, GLYPHS.DOT, GLYPHS.DOT3L, "vertical"),
        sym("dot2v-dot-v", GLYPHS.DOT2V, GLYPHS.DOT, GLYPHS.DOT3V, "vertical"),
        sym("dot2v-dot-h", GLYPHS.DOT2V, GLYPHS.DOT, GLYPHS.DOT3L, "horizontal"),
        sym("dot2h-dot2h-v", GLYPHS.DOT2H, GLYPHS.DOT2H, GLYPHS.DOT4, "vertical"),
        sym("dot2v-dot2v-h", GLYPHS.DOT2V, GLYPHS.DOT2V, GLYPHS.DOT4, "horizontal"),
        sym("dot3l-dot", GLYPHS.DOT3L, GLYPHS.DOT, GLYPHS.DOT4),
        sym("hline-vline", GLYPHS.HLINE, GLYPHS.VLINE, GLYPHS.CROSS),
      ],
      physics: DEFAULT_PHYSICS,
    },
  }),
  counting: Object.freeze({
    label: "Counting",
    rules: {
      recipes: [
        sym("dot-dot", GLYPHS.DOT, GLYPHS.DOT, GLYPHS.DOT2),
        sym("dot2-dot", GLYPHS.DOT2, GLYPHS.DOT, GLYPHS.DOT3),
        sym("dot3-dot", GLYPHS.DOT3, GLYPHS.DOT, GLYPHS.DOT4),
        sym("dot2-dot2", GLYPHS.DOT2, GLYPHS.DOT2, GLYPHS.DOT4),
        sym("hline-vline", GLYPHS.HLINE, GLYPHS.VLINE, GLYPHS.CROSS),
      ],
      physics: DEFAULT_PHYSICS,
    },
  }),
});
