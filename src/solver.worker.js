import { solveLevel } from "./solver.js";

/**
 * Background solver. Runs `solveLevel` off the main thread so the editor stays responsive.
 * Protocol (driven by solver-client.js):
 *   in:  { id, level, options }
 *   out: { id, type: "progress", statesExplored, depth } | { id, type: "result", result }
 *        | { id, type: "error", message }
 * Cancelling is done by terminating the worker, since the search never yields.
 */
self.onmessage = (event) => {
  const { id, level, options } = event.data;
  try {
    const result = solveLevel(level, {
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
