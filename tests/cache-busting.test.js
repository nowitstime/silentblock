import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Every page stamps its modules through an import map; a module missing from the
// list would load without the stamp and could be served stale after a deploy.
const srcModules = readdirSync(new URL("../src/", import.meta.url))
  .filter((f) => f.endsWith(".js") && f !== "solver.worker.js")
  .sort();

for (const page of ["editor.html", "index.html"]) {
  test(`${page} lists every src module for cache busting`, () => {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    const match = html.match(/var MODULES = \[([^\]]*)\]/);
    assert.ok(match, "MODULES list not found");
    const listed = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(listed, srcModules);
  });
}
