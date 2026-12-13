import { GLYPHS } from "./constants.js";

/**
 * Editable v1 placeholder recipe list.
 *
 * Each recipe rule supports:
 * - movingGlyph (required): glyph of the block moving into the target
 * - targetGlyph (required): glyph of the stationary target block
 * - resultGlyph (required): glyph of the merged output block
 * - axis (optional, default "any"): "any" | "horizontal" | "vertical"
 * - direction (optional, default "any"): "any" | "up" | "down" | "left" | "right"
 * - movingBox (optional, default "any"): "any" | "rounded" | "sharp"
 * - targetBox (optional, default "any"): "any" | "rounded" | "sharp"
 * - symmetric (optional, default false): when true, also matches reversed (target, moving)
 * - resultBox (optional, default "inherit"): "inherit" | "rounded" | "sharp"
 *   ("inherit" uses the moving block's box, or the target's when ctx.inheritBox === "target")
 *
 * When multiple recipes match a collision, the rule with the highest specificity score wins;
 * on a tie, the rule listed first wins.
 */
export const DEFAULT_RECIPES = Object.freeze([
  Object.freeze({
    id: "dot-dot-horizontal",
    movingGlyph: GLYPHS.DOT,
    targetGlyph: GLYPHS.DOT,
    axis: "horizontal",
    resultGlyph: GLYPHS.HLINE,
    symmetric: true,
  }),
  Object.freeze({
    id: "dot-dot-vertical",
    movingGlyph: GLYPHS.DOT,
    targetGlyph: GLYPHS.DOT,
    axis: "vertical",
    resultGlyph: GLYPHS.VLINE,
    symmetric: true,
  }),
  Object.freeze({
    id: "hline-vline-cross",
    movingGlyph: GLYPHS.HLINE,
    targetGlyph: GLYPHS.VLINE,
    axis: "any",
    resultGlyph: GLYPHS.CROSS,
    symmetric: true,
  }),
]);

function matchesOrientation(rule, movingGlyph, targetGlyph, movingBox, targetBox) {
  const ruleMovingBox = rule.movingBox || "any";
  const ruleTargetBox = rule.targetBox || "any";
  return (
    rule.movingGlyph === movingGlyph &&
    rule.targetGlyph === targetGlyph &&
    (ruleMovingBox === "any" || ruleMovingBox === movingBox) &&
    (ruleTargetBox === "any" || ruleTargetBox === targetBox)
  );
}

function scoreSpecificity(rule) {
  let score = 0;
  if (!rule.symmetric) score += 4;
  if (rule.direction && rule.direction !== "any") score += 3;
  if (rule.axis && rule.axis !== "any") score += 2;
  if (rule.movingBox && rule.movingBox !== "any") score += 2;
  if (rule.targetBox && rule.targetBox !== "any") score += 2;
  return score;
}

/**
 * Resolve the highest-specificity matching recipe for a collision.
 * Returns `{ resultGlyph, resultBox, recipe }` or `null` if blocks cannot merge.
 */
export function matchRecipe(recipes, ctx) {
  if (!Array.isArray(recipes) || recipes.length === 0) return null;

  let bestRule = null;
  let bestScore = -1;

  for (const rule of recipes) {
    const ruleAxis = rule.axis || "any";
    const ruleDirection = rule.direction || "any";

    if (ruleAxis !== "any" && ruleAxis !== ctx.axis) continue;
    if (ruleDirection !== "any" && ruleDirection !== ctx.direction) continue;

    const directMatch = matchesOrientation(
      rule,
      ctx.movingGlyph,
      ctx.targetGlyph,
      ctx.movingBox,
      ctx.targetBox
    );

    const reversedMatch =
      !directMatch &&
      rule.symmetric === true &&
      matchesOrientation(
        rule,
        ctx.targetGlyph,
        ctx.movingGlyph,
        ctx.targetBox,
        ctx.movingBox
      );

    if (!directMatch && !reversedMatch) continue;

    const score = scoreSpecificity(rule);
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (!bestRule) return null;

  const resultBox =
    !bestRule.resultBox || bestRule.resultBox === "inherit"
      ? ctx.inheritBox === "target"
        ? ctx.targetBox
        : ctx.movingBox
      : bestRule.resultBox;

  return {
    resultGlyph: bestRule.resultGlyph,
    resultBox,
    recipe: bestRule,
  };
}
