import { step } from "./engine.js";
import { MOTION } from "./renderer.js";

/**
 * Turn a step's events into the events that play it backwards, for animated undo.
 * A merge splits: the moving block slides back out of the merged tile, and the
 * target follows its own reversed move (or stays put if it did not move).
 */
export function reverseEvents(events) {
  const reversed = [];
  for (const ev of events) {
    if (ev.type === "move") {
      reversed.push({ ...ev, fromX: ev.toX, fromY: ev.toY, toX: ev.fromX, toY: ev.fromY });
    } else if (ev.type === "merge") {
      reversed.push({
        type: "move",
        blockId: ev.movingId,
        box: ev.movingBox,
        glyph: ev.movingGlyph,
        fromX: ev.toX,
        fromY: ev.toY,
        toX: ev.fromX,
        toY: ev.fromY,
      });
    }
  }
  return reversed;
}

/**
 * Drives play on one board: buffered swipes, animated moves and undo, and a
 * bump when a swipe moves nothing. Shared by the game and editor playtest so
 * both feel the same.
 *
 * Swipes made while a slide is playing are buffered (up to `maxQueue`) and run
 * in order, each with a shorter slide so fast input never feels laggy.
 */
export function createPlayback({
  renderer,
  getStepOptions,
  onChange = () => {},
  onWin = () => {},
  maxQueue = 3,
}) {
  let state = null;
  let history = []; // [{ state, events }]
  let queue = [];
  let locked = false;

  function slideDuration() {
    return queue.length > 0 ? MOTION.slideFastMs : MOTION.slideMs;
  }

  function runNext() {
    if (renderer.isAnimating() || locked) return;
    const next = queue.shift();
    if (!next) return;
    if (next === "undo") {
      runUndo();
    } else {
      runMove(next);
    }
  }

  function runMove(dir) {
    const prev = state;
    const result = step(prev, dir, getStepOptions());

    if (!result.moved) {
      renderer.bump(dir);
      runNext();
      return;
    }

    history.push({ state: prev, events: result.events });
    state = result.state;
    if (result.won) {
      locked = true;
      queue = [];
    }
    onChange();

    renderer.animateTransition(
      prev,
      state,
      result.events,
      () => {
        if (result.won) {
          onWin();
          return;
        }
        runNext();
      },
      slideDuration()
    );
  }

  function runUndo() {
    const entry = history.pop();
    if (!entry) return;
    const from = state;
    state = entry.state;
    onChange();
    renderer.animateTransition(from, state, reverseEvents(entry.events), runNext, slideDuration());
  }

  function enqueue(action) {
    if (locked) return;
    if (queue.length >= maxQueue) return;
    queue.push(action);
    runNext();
  }

  return {
    get state() {
      return state;
    },
    get moveCount() {
      return history.length;
    },
    canUndo() {
      return history.length > 0 || queue.includes("undo");
    },
    isLocked() {
      return locked;
    },

    /** Start fresh from `initialState`. `enter` fades the board in. */
    load(initialState, { enter = false } = {}) {
      state = initialState;
      history = [];
      queue = [];
      locked = false;
      renderer.setState(state, { enter });
      onChange();
    },

    move(dir) {
      enqueue(dir);
    },

    /**
     * Undo one move. Mid-slide it waits its turn in the queue, so a fast
     * move-then-undo plays both instead of dropping one. After a win it
     * unlocks the board and steps back out of the solved position.
     */
    undo() {
      if (locked) {
        locked = false;
        queue = [];
        renderer.cancelAnimation();
        runUndo();
        return;
      }
      if (history.length === 0 && !renderer.isAnimating()) return;
      enqueue("undo");
    },
  };
}
