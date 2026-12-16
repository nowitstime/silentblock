import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOXES, GLYPHS, TILES } from "../src/constants.js";
import { createInitialState, step } from "../src/engine.js";
import {
  createDefaultRules,
  normalizeRules,
  splitPack,
  toStepOptions,
  validateRules,
} from "../src/rules.js";
import { randomWinRate, solveLevel } from "../src/solver.js";

function makeLevel(rows, blocks, sockets = []) {
  return {
    id: "t",
    width: rows[0].length,
    height: rows.length,
    tiles: rows.map((r) => Array.from(r, (c) => (c === "#" ? TILES.WALL : TILES.FLOOR))),
    sockets,
    blocks,
  };
}

describe("rules.js — editable rulesets", () => {
  it("default rules are valid and match the built-in recipes", () => {
    const rules = createDefaultRules();
    assert.equal(validateRules(rules).valid, true);
    assert.equal(rules.recipes.length, 3);
    assert.deepEqual(rules.physics, {
      allowChainMerge: false,
      sharpSteps: 1,
      inheritBox: "moving",
    });
  });

  it("normalizes junk input to safe defaults and clamps sharpSteps", () => {
    const rules = normalizeRules({
      recipes: [{ movingGlyph: "dot", targetGlyph: "dot", resultGlyph: "cross", axis: "diagonal" }],
      physics: { sharpSteps: 99, inheritBox: "nope", allowChainMerge: "yes" },
    });
    assert.equal(rules.recipes[0].axis, "any");
    assert.equal(rules.physics.sharpSteps, 4);
    assert.equal(rules.physics.inheritBox, "moving");
    assert.equal(rules.physics.allowChainMerge, false);
  });

  it("flags unknown glyphs, duplicate ids and impossible axis/direction combos", () => {
    const rules = normalizeRules({
      recipes: [
        { id: "a", movingGlyph: "dot", targetGlyph: "star", resultGlyph: "dot" },
        {
          id: "a",
          movingGlyph: "dot",
          targetGlyph: "dot",
          resultGlyph: "dot",
          axis: "vertical",
          direction: "left",
        },
      ],
    });
    const { valid, errors } = validateRules(rules);
    assert.equal(valid, false);
    assert.equal(errors.length, 3);
  });

  it("splitPack accepts legacy room arrays and { rules, rooms } packs", () => {
    assert.deepEqual(splitPack([{ id: "01" }]), { rooms: [{ id: "01" }], rules: null, rulesets: null, chapters: null });
    const pack = splitPack({ rules: { physics: { sharpSteps: 2 } }, rooms: [] });
    assert.equal(pack.rules.physics.sharpSteps, 2);
    assert.equal(splitPack({ id: "01" }), null);
  });
});

describe("engine physics options driven by rules", () => {
  it("sharpSteps controls how far Sharp blocks move", () => {
    const state = createInitialState(
      makeLevel(
        ["#######", "#.....#", "#######"],
        [{ x: 1, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT }],
      ),
    );
    const rules = createDefaultRules();
    rules.physics.sharpSteps = 3;
    const res = step(state, "right", toStepOptions(rules));
    assert.equal(res.state.blocks[0].x, 4);
  });

  it("inheritBox 'target' gives the merged block the target's box", () => {
    const state = createInitialState(
      makeLevel(
        ["#####", "#...#", "#####"],
        [
          { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
          { x: 3, y: 1, box: BOXES.SHARP, glyph: GLYPHS.DOT },
        ],
      ),
    );
    const rules = createDefaultRules();
    assert.equal(step(state, "right", toStepOptions(rules)).state.blocks[0].box, BOXES.ROUNDED);
    rules.physics.inheritBox = "target";
    assert.equal(step(state, "right", toStepOptions(rules)).state.blocks[0].box, BOXES.SHARP);
  });

  it("solver uses edited recipes: removing all recipes makes a merge room unsolvable", () => {
    const level = makeLevel(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 2, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ],
      [{ x: 3, y: 1, glyph: GLYPHS.HLINE, box: "any" }],
    );
    assert.equal(solveLevel(level, toStepOptions(createDefaultRules())).status, "solvable");
    const none = normalizeRules({ recipes: [] });
    assert.equal(solveLevel(level, toStepOptions(none)).status, "unsolvable");
  });

  it("randomWinRate is deterministic and between 0 and 1", () => {
    const level = makeLevel(
      ["#####", "#...#", "#####"],
      [
        { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
        { x: 2, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
      ],
      [{ x: 3, y: 1, glyph: GLYPHS.HLINE, box: "any" }],
    );
    const a = randomWinRate(level, { trials: 50 });
    assert.equal(a, randomWinRate(level, { trials: 50 }));
    assert.ok(a > 0 && a <= 1);
  });
});

describe("counting preset and thin-wall helper", () => {
  it("counting preset is valid and counts dots up", async () => {
    const { RULE_PRESETS } = await import("../src/rules.js");
    const rules = normalizeRules(RULE_PRESETS.counting.rules);
    assert.equal(validateRules(rules).valid, true);
    const state = createInitialState(
      makeLevel(
        ["#####", "#...#", "#####"],
        [
          { x: 1, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT },
          { x: 3, y: 1, box: BOXES.ROUNDED, glyph: GLYPHS.DOT2 },
        ]
      )
    );
    assert.equal(step(state, "right", toStepOptions(rules)).state.blocks[0].glyph, GLYPHS.DOT3);
  });

  it("outerWallMask: edge, outside (joined to the edge) and thick styles", async () => {
    const { outerWallMask } = await import("../src/renderer.js");
    const tiles = ["#####", "#.#.#", "#...#", "#.#.#", "#####"].map((r) =>
      Array.from(r, (c) => (c === "#" ? "wall" : "floor")),
    );
    tiles[2][2] = "wall"; // free-standing? no: (2,1) and (2,3) join it to the edge
    const rows = (m) => m.map((r) => r.map((v) => (v ? "o" : ".")).join(""));
    assert.deepEqual(rows(outerWallMask(tiles, "edge")), ["ooooo", "o...o", "o...o", "o...o", "ooooo"]);
    assert.deepEqual(rows(outerWallMask(tiles, "outside")), ["ooooo", "o.o.o", "o.o.o", "o.o.o", "ooooo"]);
    tiles[1][2] = "floor";
    tiles[3][2] = "floor";
    assert.equal(outerWallMask(tiles, "outside")[2][2], false); // now free-standing
    assert.ok(outerWallMask(tiles, "thick").every((r) => r.every((v) => !v)));
  });

  it("isOuterWall only marks walls on the board edge", async () => {
    const { isOuterWall } = await import("../src/renderer.js");
    const tiles = makeLevel(["#####", "#.#.#", "#####"], []).tiles;
    assert.equal(isOuterWall(tiles, 0, 0), true);
    assert.equal(isOuterWall(tiles, 2, 1), false);
    assert.equal(isOuterWall(tiles, 1, 1), false);
  });
});

describe("dot shapes preset", () => {
  it("joins dots along the swipe axis: side by side, stacked, row, L and square", async () => {
    const { RULE_PRESETS } = await import("../src/rules.js");
    const rules = normalizeRules(RULE_PRESETS.shapes.rules);
    assert.equal(validateRules(rules).valid, true);
    const opts = toStepOptions(rules);
    const pair = (a, b, rows, dir) =>
      step(
        createInitialState(
          makeLevel(rows, [
            { x: 1, y: 1, box: BOXES.ROUNDED, glyph: a },
            dir === "right"
              ? { x: 2, y: 1, box: BOXES.ROUNDED, glyph: b }
              : { x: 1, y: 2, box: BOXES.ROUNDED, glyph: b },
          ])
        ),
        dir,
        opts
      ).state.blocks[0].glyph;
    const row = ["####", "#..#", "####"];
    const col = ["###", "#.#", "#.#", "###"];
    assert.equal(pair(GLYPHS.DOT, GLYPHS.DOT, row, "right"), GLYPHS.DOT2H);
    assert.equal(pair(GLYPHS.DOT, GLYPHS.DOT, col, "down"), GLYPHS.DOT2V);
    assert.equal(pair(GLYPHS.DOT2H, GLYPHS.DOT, row, "right"), GLYPHS.DOT3H);
    assert.equal(pair(GLYPHS.DOT2H, GLYPHS.DOT, col, "down"), GLYPHS.DOT3L);
    assert.equal(pair(GLYPHS.DOT2H, GLYPHS.DOT2H, col, "down"), GLYPHS.DOT4);
    assert.equal(pair(GLYPHS.DOT3L, GLYPHS.DOT, row, "right"), GLYPHS.DOT4);
  });
});

describe("rules.js — named rulesets", async () => {
  const {
    activeRuleset,
    buildPack,
    createRulesetLibrary,
    normalizeRulesetLibrary,
    uniqueRulesetId,
    uniqueRulesetName,
    RULE_PRESETS,
  } = await import("../src/rules.js");

  it("creates a one-ruleset library from plain rules", () => {
    const lib = createRulesetLibrary();
    assert.equal(lib.sets.length, 1);
    assert.equal(activeRuleset(lib).id, lib.active);
  });

  it("normalizes saved libraries: drops junk, fixes duplicate ids and names, keeps a valid active id", () => {
    const lib = normalizeRulesetLibrary({
      active: "missing",
      sets: [
        { id: "a", name: "Same", rules: RULE_PRESETS.shapes.rules },
        { id: "a", name: "Same", rules: RULE_PRESETS.counting.rules },
        null,
        { id: "x", name: "No rules" },
      ],
    });
    assert.equal(lib.sets.length, 2);
    assert.notEqual(lib.sets[0].id, lib.sets[1].id);
    assert.notEqual(lib.sets[0].name, lib.sets[1].name);
    assert.equal(lib.active, lib.sets[0].id);
    assert.equal(normalizeRulesetLibrary(null).sets.length, 1);
  });

  it("makes unique ids and names", () => {
    const sets = [{ id: "dot-shapes", name: "Dot shapes" }];
    assert.equal(uniqueRulesetId(sets, "Dot shapes"), "dot-shapes-2");
    assert.equal(uniqueRulesetName(sets, "Dot shapes"), "Dot shapes 2");
  });

  it("round-trips packs with several rulesets, keeping the active rules at pack.rules", () => {
    const lib = normalizeRulesetLibrary({
      active: "count",
      sets: [
        { id: "shapes", name: "Shapes", rules: RULE_PRESETS.shapes.rules },
        { id: "count", name: "Count", rules: RULE_PRESETS.counting.rules },
      ],
    });
    const pack = JSON.parse(JSON.stringify(buildPack(lib, [{ id: "01" }])));
    assert.deepEqual(pack.rules, activeRuleset(lib).rules);
    const back = splitPack(pack);
    assert.equal(back.rulesets.sets.length, 2);
    assert.equal(back.rulesets.active, "count");
    assert.deepEqual(back.rules, activeRuleset(lib).rules);
  });
});
