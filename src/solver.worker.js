import { analyzeLevel, solveLevel } from "./solver.js";

/**
 * Background solver. Runs `solveLevel` off the main thread so the editor stays responsive.
 * Protocol (driven by solver-client.js):
 *   in:  { id, kind: "solve" | "analyze", level, options }
 *   out: { id, type: "progress", statesExplored, depth } | { id, type: "result", result }
 *        | { id, type: "error", message }
 * Cancelling is done by terminating the worker, since the search never yields.
 */
self.onmessage = (event) => {
  const { id, kind, level, options } = event.data;
  const run = kind === "analyze" ? analyzeLevel : solveLevel;
  try {
    const result = run(level, {
      ...options,
      onProgress: ({ statesExplored, depth }) => {
        self.postMessage({ id, type: "progress", statesExplored, depth });
      },
    });
    self.postMessage({ id, type: "result", result });
  } catch (err) {
    self.postMessage({ id, type: "error", message: err?.message ?? String(err) });
  }
};
