import { BOXES, DIRECTIONS, GLYPHS, VALID_BOXES, VALID_GLYPHS } from "./constants.js";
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
 * Named rulesets let one pack hold several rule experiments side by side.
 * A library is `{ active, sets: [{ id, name, rules }] }`; `active` is the id of
 * the ruleset the editor (and the game, through the pack's `rules`) plays with.
 */
export const MAX_RULESET_NAME = 32;

function slugify(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

/** An id based on `name` that no ruleset in `sets` uses yet. */
export function uniqueRulesetId(sets, name) {
  const base = slugify(name) || "rules";
  const taken = new Set(sets.map((s) => s.id));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** A name like "Dot shapes copy" (or "... copy 2") that no ruleset uses yet. */
export function uniqueRulesetName(sets, name) {
  const taken = new Set(sets.map((s) => s.name));
  const base = String(name ?? "").trim().slice(0, MAX_RULESET_NAME) || "Rules";
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export function createRulesetLibrary(rules = createDefaultRules(), name = "Main") {
  return { active: "main", sets: [{ id: "main", name, rules: normalizeRules(rules) }] };
}

/**
 * Normalize a saved library. Bad entries are dropped; an empty or missing
 * library becomes a single "Main" ruleset built from `fallbackRules`.
 */
export function normalizeRulesetLibrary(raw, fallbackRules = createDefaultRules()) {
  const sets = [];
  if (Array.isArray(raw?.sets)) {
    for (const entry of raw.sets) {
      if (!entry || typeof entry !== "object" || !entry.rules) continue;
      const name = uniqueRulesetName(sets, typeof entry.name === "string" ? entry.name : "Rules");
      const wanted = typeof entry.id === "string" ? slugify(entry.id) : "";
      const id = wanted && !sets.some((s) => s.id === wanted) ? wanted : uniqueRulesetId(sets, name);
      sets.push({ id, name, rules: normalizeRules(entry.rules) });
    }
  }
  if (sets.length === 0) return createRulesetLibrary(fallbackRules);
  const active = sets.some((s) => s.id === raw.active) ? raw.active : sets[0].id;
  return { active, sets };
}

export function activeRuleset(library) {
  return library.sets.find((s) => s.id === library.active) ?? library.sets[0];
}

/**
 * Parse a pack in any supported shape:
 * - `[room, ...]` (legacy: rooms only)
 * - `{ rules, rooms: [...] }`
 * - `{ rules, rulesets: [{ id, name, rules }], activeRuleset, rooms: [...] }`
 * Returns `{ rooms, rules, rulesets }`. `rules` is null when the pack has none;
 * `rulesets` is a normalized library, or null when the pack has no named rulesets.
 */
export function splitPack(parsed) {
  if (Array.isArray(parsed)) return { rooms: parsed, rules: null, rulesets: null, chapters: null };
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.rooms)) {
    const rules = parsed.rules ? normalizeRules(parsed.rules) : null;
    let rulesets = null;
    if (Array.isArray(parsed.rulesets) && parsed.rulesets.length > 0) {
      rulesets = normalizeRulesetLibrary(
        { sets: parsed.rulesets, active: parsed.activeRuleset },
        rules ?? createDefaultRules(),
      );
    }
    const chapters = Array.isArray(parsed.chapters) ? parsed.chapters : null;
    return { rooms: parsed.rooms, rules: rulesets ? activeRuleset(rulesets).rules : rules, rulesets, chapters };
  }
  return null;
}

/**
 * The pack object the editor exports: the active rules stay at `rules` so older readers still work.
 * `chapters` ({ name, start } dividers over the room list) is left out when there are none.
 */
export function buildPack(library, rooms, chapters = []) {
  const pack = {
    rules: activeRuleset(library).rules,
    activeRuleset: library.active,
    rulesets: library.sets,
    rooms,
  };
  if (chapters.length > 0) pack.chapters = chapters;
  return pack;
}

const sym = (id, movingGlyph, targetGlyph, resultGlyph, axis = "any") => ({
  id,
  movingGlyph,
  targetGlyph,
  resultGlyph,
  axis,
  symmetric: true,
});

/** A recipe that needs more than an axis, e.g. a box requirement or a fixed result box. */
const withFields = (recipe, fields) => ({ ...recipe, ...fields });

const PAIR_H = sym("dot-dot-horizontal", GLYPHS.DOT, GLYPHS.DOT, GLYPHS.DOT2H, "horizontal");
const PAIR_V = sym("dot-dot-vertical", GLYPHS.DOT, GLYPHS.DOT, GLYPHS.DOT2V, "vertical");
const LINE_CROSS = sym("hline-vline-cross", GLYPHS.HLINE, GLYPHS.VLINE, GLYPHS.CROSS);

/** Presets that keep the two dot-pair recipes and add one idea on top. */
const pairPreset = (label, extraRecipes, physics = {}) =>
  Object.freeze({
    label,
    rules: { recipes: [PAIR_H, PAIR_V, ...extraRecipes, LINE_CROSS], physics: { ...DEFAULT_PHYSICS, ...physics } },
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
  // Two dots join along the swipe: side by side or stacked. Nothing else.
  pairs: pairPreset("Pairs", []),
  // Two matching pairs pushed flat against each other make a square. One dot never joins a pair.
  squares: pairPreset("Squares", [
    sym("rows-to-square", GLYPHS.DOT2H, GLYPHS.DOT2H, GLYPHS.DOT4, "vertical"),
    sym("columns-to-square", GLYPHS.DOT2V, GLYPHS.DOT2V, GLYPHS.DOT4, "horizontal"),
  ]),
  // A pair takes one more dot along its own axis: three in a row or a column.
  threes: pairPreset("Threes", [
    sym("row-of-three", GLYPHS.DOT2H, GLYPHS.DOT, GLYPHS.DOT3H, "horizontal"),
    sym("column-of-three", GLYPHS.DOT2V, GLYPHS.DOT, GLYPHS.DOT3V, "vertical"),
  ]),
  // A side-by-side pair and a stacked pair make a cross.
  crossed: pairPreset("Crossed", [sym("pairs-cross", GLYPHS.DOT2H, GLYPHS.DOT2V, GLYPHS.CROSS)]),
  // Same recipes as Pairs, but a merged block moves like the block that was hit, not the one that hit it.
  anchor: pairPreset("Anchor", [], { inheritBox: "target" }),
  // A third dot collapses a pair back to a single dot.
  burst: pairPreset("Burst", [
    sym("pair-h-burst", GLYPHS.DOT2H, GLYPHS.DOT, GLYPHS.DOT),
    sym("pair-v-burst", GLYPHS.DOT2V, GLYPHS.DOT, GLYPHS.DOT),
  ]),
  // A dot meeting a pair from the side turns the pair to match the swipe.
  pivot: pairPreset("Pivot", [
    sym("pivot-to-vertical", GLYPHS.DOT2H, GLYPHS.DOT, GLYPHS.DOT2V, "vertical"),
    sym("pivot-to-horizontal", GLYPHS.DOT2V, GLYPHS.DOT, GLYPHS.DOT2H, "horizontal"),
  ]),
  // Everything that merges becomes sharp, so finished pieces step instead of slide.
  settle: Object.freeze({
    label: "Settle",
    rules: {
      recipes: [PAIR_H, PAIR_V, LINE_CROSS].map((r) => withFields(r, { resultBox: BOXES.SHARP })),
      physics: DEFAULT_PHYSICS,
    },
  }),
  // Lines absorb dots along their own axis and stay lines.
  sweep: pairPreset("Sweep", [
    sym("hline-sweeps", GLYPHS.HLINE, GLYPHS.DOT, GLYPHS.HLINE, "horizontal"),
    sym("vline-sweeps", GLYPHS.VLINE, GLYPHS.DOT, GLYPHS.VLINE, "vertical"),
  ]),
  // A third dot in a row makes a line, and crossing lines make a cross.
  weave: pairPreset("Weave", [
    sym("row-to-line", GLYPHS.DOT2H, GLYPHS.DOT, GLYPHS.HLINE, "horizontal"),
    sym("column-to-line", GLYPHS.DOT2V, GLYPHS.DOT, GLYPHS.VLINE, "vertical"),
  ]),
});
