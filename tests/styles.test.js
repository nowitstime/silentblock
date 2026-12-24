import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Browsers drop everything after a missing brace without an error
test("every rule in styles.css is closed, and rules only nest inside @ rules", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ""));
  const open = [];
  let selector = "";
  let line = 1;
  for (const c of css) {
    if (c === "\n") line += 1;
    if (c === "{") {
      const parent = open.at(-1);
      assert.ok(!parent || parent.selector.startsWith("@"), `line ${line}: rule inside "${parent?.selector}" from line ${parent?.line}`);
      open.push({ selector: selector.trim(), line });
      selector = "";
    } else if (c === "}") {
      assert.ok(open.pop(), `line ${line}: nothing to close`);
      selector = "";
    } else selector = c === ";" ? "" : selector + c;
  }
  assert.deepEqual(open, []);
});
