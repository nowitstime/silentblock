import assert from "node:assert/strict";
import test from "node:test";
import { demoRoom, describeLevel } from "../src/book.js";
import { challengeLabel, looksFrom, rateChallenge } from "../src/challenge.js";
import { createInitialState } from "../src/engine.js";
import { analyzeAndStudy } from "../src/moves.js";
import { RULE_PRESETS, toStepOptions } from "../src/rules.js";

const options = toStepOptions(RULE_PRESETS.pairs.rules);
const slide = demoRoom({ rows: ["o..", "...", "..."], goals: [[2, 2, "dot"]] });

test("a level where the obvious play works is trivial", () => {
  const { score, missed, temptations } = rateChallenge(slide, ["right", "down"], options);
  assert.equal(challengeLabel(score), "trivial");
  assert.equal(missed, null);
  assert.equal(temptations, 0);
});

test("a long walk is trivial, however many swipes it takes", () => {
  const walk = demoRoom({ rows: ["s........"], goals: [[8, 0, "dot"]] });
  const result = analyzeAndStudy(walk, options);
  assert.equal(result.minMoves, 8);
  assert.equal(challengeLabel(result.challenge.score), "trivial");
});

test("the same level always gets the same score", () => {
  assert.deepEqual(rateChallenge(slide, ["right", "down"], options), rateChallenge(slide, ["right", "down"], options));
});

test("a board looks closer when the pair is made, and hopeless when it can't be", () => {
  const looks = (rows) => looksFrom(createInitialState(demoRoom({ rows, goals: [[2, 1, "dot2h"]] })), options.recipes);
  assert.ok(looks(["h..", "..."]) < looks(["o.o", "..."]));
  assert.equal(looks(["o..", "..."]), looks(["x..", "..."]));
});

test("levels with too many boards get no score and the notes leave it out", () => {
  assert.equal(rateChallenge(slide, ["right", "down"], { ...options, maxChallengeStates: 2 }), null);
  const result = analyzeAndStudy(slide, options);
  assert.match(describeLevel(result).challenge, /Challenge \d/);
  assert.equal(describeLevel({ ...result, challenge: null }).challenge, "");
});
