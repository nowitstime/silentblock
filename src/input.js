const KEY_TO_DIRECTION = {
  ArrowUp: "up",
  KeyW: "up",
  w: "up",
  W: "up",
  ArrowRight: "right",
  KeyD: "right",
  d: "right",
  D: "right",
  ArrowDown: "down",
  KeyS: "down",
  s: "down",
  S: "down",
  ArrowLeft: "left",
  KeyA: "left",
  a: "left",
  A: "left",
};

function isEditableTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function swipeDirection(dx, dy, threshold) {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < threshold) return null;
  if (absX >= absY) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/**
 * Unified mobile touch-swipe + desktop keyboard controller.
 *
 * A swipe fires the moment the finger (or mouse drag) crosses `swipeThreshold`,
 * not when it lifts, so the board starts moving mid-gesture. One gesture makes
 * one move; a quick flick that never reported a move event still fires on lift.
 */
export function createInputController({
  element,
  onDirection,
  onUndo,
  onReset,
  isEnabled = () => true,
  swipeThreshold = 22,
}) {
  // Shared gesture tracking for touch and mouse drag.
  let gesture = null; // { x, y, fired }

  const beginGesture = (x, y) => {
    gesture = { x, y, fired: false };
  };

  const updateGesture = (x, y, threshold) => {
    if (!gesture || gesture.fired) return;
    const dir = swipeDirection(x - gesture.x, y - gesture.y, threshold);
    if (!dir) return;
    gesture.fired = true;
    if (isEnabled()) onDirection?.(dir);
  };

  const endGesture = (x, y, threshold) => {
    if (gesture && x !== undefined) updateGesture(x, y, threshold);
    gesture = null;
  };

  const handleTouchStart = (e) => {
    if (!isEnabled() || e.touches.length !== 1) {
      gesture = null;
      return;
    }
    const touch = e.touches[0];
    beginGesture(touch.clientX, touch.clientY);
  };

  const handleTouchMove = (e) => {
    if (!gesture) return;
    e.preventDefault();
    const touch = e.touches[0];
    if (touch) updateGesture(touch.clientX, touch.clientY, swipeThreshold);
  };

  const handleTouchEnd = (e) => {
    if (!gesture) return;
    const touch = e.changedTouches[0];
    endGesture(touch?.clientX, touch?.clientY, swipeThreshold);
  };

  const handleTouchCancel = () => {
    gesture = null;
  };

  // Mouse drag swipe on desktop play surface (slightly larger threshold so
  // clicks with a little wobble do not count).
  const mouseThreshold = swipeThreshold + 8;
  let mouseDown = false;

  const handleMouseDown = (e) => {
    if (!isEnabled() || e.button !== 0) return;
    mouseDown = true;
    beginGesture(e.clientX, e.clientY);
  };

  const handleMouseMove = (e) => {
    if (!mouseDown) return;
    updateGesture(e.clientX, e.clientY, mouseThreshold);
  };

  const handleMouseUp = (e) => {
    if (!mouseDown) return;
    mouseDown = false;
    endGesture(e.clientX, e.clientY, mouseThreshold);
  };

  const handleKeyDown = (e) => {
    if (!isEnabled() || isEditableTarget(e.target)) return;

    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        onUndo?.();
      }
      return;
    }

    if (e.altKey) return;

    const dir = KEY_TO_DIRECTION[e.code] || KEY_TO_DIRECTION[e.key];
    if (dir) {
      e.preventDefault();
      // Held keys auto-repeat; in a sliding puzzle that only causes accidental moves.
      if (!e.repeat) onDirection?.(dir);
      return;
    }

    const lower = e.key.toLowerCase();
    if (lower === "z" || e.key === "Backspace") {
      e.preventDefault();
      onUndo?.();
    } else if (lower === "r" && !e.repeat) {
      e.preventDefault();
      onReset?.();
    }
  };

  element.addEventListener("touchstart", handleTouchStart, { passive: true });
  element.addEventListener("touchmove", handleTouchMove, { passive: false });
  element.addEventListener("touchend", handleTouchEnd, { passive: true });
  element.addEventListener("touchcancel", handleTouchCancel, { passive: true });
  element.addEventListener("mousedown", handleMouseDown);
  window.addEventListener("mousemove", handleMouseMove);
  window.addEventListener("mouseup", handleMouseUp);
  window.addEventListener("keydown", handleKeyDown);

  return {
    destroy() {
      element.removeEventListener("touchstart", handleTouchStart);
      element.removeEventListener("touchmove", handleTouchMove);
      element.removeEventListener("touchend", handleTouchEnd);
      element.removeEventListener("touchcancel", handleTouchCancel);
      element.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("keydown", handleKeyDown);
    },
  };
}
