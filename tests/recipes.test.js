import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOXES, GLYPHS } from "../src/constants.js";
import { DEFAULT_RECIPES, matchRecipe } from "../src/recipes.js";

describe("recipes.js — configurable specificity-ranked merge rules", () => {
  it("merges two dots horizontally into an H-Line and vertically into a V-Line", () => {
    const hMatch = matchRecipe(DEFAULT_RECIPES, {
      movingGlyph: GLYPHS.DOT,
      targetGlyph: GLYPHS.DOT,
      movingBox: BOXES.ROUNDED,
      targetBox: BOXES.SHARP,
      direction: "right",
      axis: "horizontal",
    });
    assert.equal(hMatch?.resultGlyph, GLYPHS.HLINE);
    assert.equal(hMatch?.resultBox, BOXES.ROUNDED);

    const vMatch = matchRecipe(DEFAULT_RECIPES, {
      movingGlyph: GLYPHS.DOT,
      targetGlyph: GLYPHS.DOT,
      movingBox: BOXES.SHARP,
      targetBox: BOXES.ROUNDED,
      direction: "down",
      axis: "vertical",
    });
    assert.equal(vMatch?.resultGlyph, GLYPHS.VLINE);
    assert.equal(vMatch?.resultBox, BOXES.SHARP);
  });

  it("merges H-Line and V-Line symmetrically into Cross along any axis", () => {
    const hv = matchRecipe(DEFAULT_RECIPES, {
      movingGlyph: GLYPHS.HLINE,
      targetGlyph: GLYPHS.VLINE,
      movingBox: BOXES.ROUNDED,
      targetBox: BOXES.SHARP,
      direction: "left",
      axis: "horizontal",
    });
    const vh = matchRecipe(DEFAULT_RECIPES, {
      movingGlyph: GLYPHS.VLINE,
      targetGlyph: GLYPHS.HLINE,
      movingBox: BOXES.SHARP,
      targetBox: BOXES.ROUNDED,
      direction: "up",
      axis: "vertical",
    });

    assert.equal(hv?.resultGlyph, GLYPHS.CROSS);
    assert.equal(hv?.resultBox, BOXES.ROUNDED);
    assert.equal(vh?.resultGlyph, GLYPHS.CROSS);
    assert.equal(vh?.resultBox, BOXES.SHARP);
  });

  it("blocks same-orientation line collisions under default starter recipes", () => {
    const hh = matchRecipe(DEFAULT_RECIPES, {
      movingGlyph: GLYPHS.HLINE,
      targetGlyph: GLYPHS.HLINE,
      movingBox: BOXES.ROUNDED,
      targetBox: BOXES.ROUNDED,
      direction: "right",
      axis: "horizontal",
    });
    const vv = matchRecipe(DEFAULT_RECIPES, {
      movingGlyph: GLYPHS.VLINE,
      targetGlyph: GLYPHS.VLINE,
      movingBox: BOXES.SHARP,
      targetBox: BOXES.SHARP,
      direction: "down",
      axis: "vertical",
    });
    assert.equal(hh, null);
    assert.equal(vv, null);
  });

  it("picks the highest-specificity recipe over broader forgiving rules", () => {
    const customRecipes = [
      // Broad forgiving rule
      {
        id: "broad-hv",
        movingGlyph: GLYPHS.HLINE,
        targetGlyph: GLYPHS.VLINE,
        axis: "any",
        symmetric: true,
        resultGlyph: GLYPHS.CROSS,
      },
      // Strict order + box + direction override
      {
        id: "strict-sharp-into-rounded-right",
        movingGlyph: GLYPHS.HLINE,
        targetGlyph: GLYPHS.VLINE,
        movingBox: BOXES.SHARP,
        targetBox: BOXES.ROUNDED,
        direction: "right",
        symmetric: false,
        resultGlyph: GLYPHS.DOT,
        resultBox: BOXES.ROUNDED,
      },
    ];

    // Exact match triggers the strict rule (even overriding resultBox)
    const strictHit = matchRecipe(customRecipes, {
      movingGlyph: GLYPHS.HLINE,
      targetGlyph: GLYPHS.VLINE,
      movingBox: BOXES.SHARP,
      targetBox: BOXES.ROUNDED,
      direction: "right",
      axis: "horizontal",
    });
    assert.equal(strictHit?.recipe.id, "strict-sharp-into-rounded-right");
    assert.equal(strictHit?.resultGlyph, GLYPHS.DOT);
    assert.equal(strictHit?.resultBox, BOXES.ROUNDED);

    // Reversed collision falls back to the broad symmetric rule
    const fallbackHit = matchRecipe(customRecipes, {
      movingGlyph: GLYPHS.VLINE,
      targetGlyph: GLYPHS.HLINE,
      movingBox: BOXES.ROUNDED,
      targetBox: BOXES.SHARP,
      direction: "right",
      axis: "horizontal",
    });
    assert.equal(fallbackHit?.recipe.id, "broad-hv");
    assert.equal(fallbackHit?.resultGlyph, GLYPHS.CROSS);
    assert.equal(fallbackHit?.resultBox, BOXES.ROUNDED);
  });
});
