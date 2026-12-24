// Import maps don't reach workers, so pass the page's cache-busting stamp on by hand.
// The handler is set right away and waits for the import, so no early message is lost.
const solverReady = Promise.all([
  import(`./solver.js${self.location.search}`),
  import(`./moves.js${self.location.search}`),
]);

/**
 * Background solver. Runs `solveLevel` off the main thread so the editor stays responsive.
 * Protocol (driven by solver-client.js):
 *   in:  { id, kind: "solve" | "analyze", level, options }
 *   out: { id, type: "progress", statesExplored, depth } | { id, type: "result", result }
 *        | { id, type: "error", message }
 * Cancelling is done by terminating the worker, since the search never yields.
 */
self.onmessage = async (event) => {
  const [{ solveLevel }, { analyzeAndStudy }] = await solverReady;
  const { id, kind, level, options } = event.data;
  const run = kind === "analyze" ? analyzeAndStudy : solveLevel;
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
