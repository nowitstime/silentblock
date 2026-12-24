import { analyzeAndStudy } from "./moves.js";
import { ANALYSIS_LIMITS, DEFAULT_SOLVER_LIMITS, solveLevel } from "./solver.js";

/**
 * Larger caps for background solving. The main-thread default (DEFAULT_SOLVER_LIMITS)
 * stays small because it blocks the page; off the main thread we can afford a deeper look.
 * Roughly 1-2 s and ~60 MB on a desktop for a search that uses the whole budget.
 */
export const WORKER_SOLVER_LIMITS = Object.freeze({ maxStates: 250000, maxDepth: 50 });

/** The main-thread fallback blocks the page, so it explores far less. */
const MAIN_THREAD_ANALYSIS_LIMITS = Object.freeze({ maxStates: 20000 });

const CANCELLED = Object.freeze({
  status: "cancelled",
  solvable: null,
  minMoves: null,
  moves: [],
  statesExplored: 0,
  stats: null,
});

function cloneableOptions(options) {
  const out = {};
  for (const [key, value] of Object.entries(options)) {
    if (typeof value !== "function") out[key] = value;
  }
  return out;
}

/**
 * Run the solver in a Web Worker so the page never freezes.
 *
 *   const solver = createSolverClient();
 *   const result = await solver.solve(room, { recipes }, { onProgress: (p) => ... });
 *   solver.cancel(); // resolves the pending solve with status "cancelled"
 *
 * Only one solve runs at a time; starting a new one cancels the previous one.
 * Falls back to solving on the main thread where module workers are unavailable
 * (for example when the page is opened from file://).
 */
export function createSolverClient() {
  let worker = null;
  let pending = null; // { id, resolve, reject, onProgress }
  let nextId = 1;
  let workerBroken = false;

  function spawnWorker() {
    if (workerBroken || typeof Worker === "undefined") return null;
    try {
      // Carry this module's cache-busting stamp (?v=...) over to the worker.
      const workerUrl = new URL("./solver.worker.js", import.meta.url);
      workerUrl.search = new URL(import.meta.url).search;
      const w = new Worker(workerUrl, { type: "module" });
      w.onmessage = (event) => {
        const msg = event.data;
        if (!pending || msg.id !== pending.id) return;
        if (msg.type === "progress") {
          pending.onProgress?.({ statesExplored: msg.statesExplored, depth: msg.depth });
          return;
        }
        const { resolve, reject } = pending;
        pending = null;
        if (msg.type === "result") resolve(msg.result);
        else reject(new Error(msg.message));
      };
      w.onerror = (event) => {
        event.preventDefault?.();
        const failed = pending;
        pending = null;
        w.terminate();
        if (worker === w) worker = null;
        workerBroken = true; // e.g. module workers blocked: use the main thread from now on
        if (failed) runOnMainThread(failed);
      };
      return w;
    } catch {
      workerBroken = true;
      return null;
    }
  }

  // Main-thread fallback blocks the page, so it keeps the small default caps
  // unless the caller asked for specific ones.
  function runOnMainThread(job) {
    try {
      const run = job.kind === "analyze" ? analyzeAndStudy : solveLevel;
      const caps = job.kind === "analyze" ? MAIN_THREAD_ANALYSIS_LIMITS : DEFAULT_SOLVER_LIMITS;
      job.resolve(run(job.level, { ...caps, ...job.callerOptions }));
    } catch (err) {
      job.reject(err);
    }
  }

  function cancel() {
    if (!pending) return;
    const { resolve } = pending;
    pending = null;
    // The search never yields, so stopping it means discarding the worker.
    worker?.terminate();
    worker = null;
    resolve(CANCELLED);
  }

  function run(kind, level, options, onProgress) {
    cancel();
    const callerOptions = cloneableOptions(options);
    const caps = kind === "analyze" ? ANALYSIS_LIMITS : WORKER_SOLVER_LIMITS;
    const merged = { ...caps, ...callerOptions };
    return new Promise((resolve, reject) => {
      const job = { id: nextId++, kind, level, callerOptions, resolve, reject, onProgress };
      if (!worker) worker = spawnWorker();
      if (!worker) {
        runOnMainThread(job);
        return;
      }
      pending = job;
      worker.postMessage({ id: job.id, kind, level, options: merged });
    });
  }

  /** Shortest solution only (fast). */
  function solve(level, options = {}, { onProgress } = {}) {
    return run("solve", level, options, onProgress);
  }

  /** Full analysis: shortest solution plus play stats and the moves it tests (see analyzeAndStudy). */
  function analyze(level, options = {}, { onProgress } = {}) {
    return run("analyze", level, options, onProgress);
  }

  function dispose() {
    cancel();
    worker?.terminate();
    worker = null;
  }

  return { solve, analyze, cancel, dispose };
}
