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

/**
 * Unified mobile touch-swipe + desktop keyboard controller.
 */
export function createInputController({
  element,
  onDirection,
  onUndo,
  onReset,
  isEnabled = () => true,
  swipeThreshold = 24,
}) {
  let touchStartX = 0;
  let touchStartY = 0;
  let trackingTouch = false;

  const handleTouchStart = (e) => {
    if (!isEnabled() || e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    trackingTouch = true;
  };

  const handleTouchMove = (e) => {
    if (!trackingTouch) return;
    e.preventDefault();
  };

  const handleTouchEnd = (e) => {
    if (!trackingTouch) return;
    trackingTouch = false;
    if (!isEnabled() || e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < swipeThreshold) return;

    if (absX >= absY) {
      onDirection?.(dx > 0 ? "right" : "left");
    } else {
      onDirection?.(dy > 0 ? "down" : "up");
    }
  };

  const handleTouchCancel = () => {
    trackingTouch = false;
  };

  // Optional mouse drag swipe on desktop play surface
  let mouseDown = false;
  let mouseStartX = 0;
  let mouseStartY = 0;

  const handleMouseDown = (e) => {
    if (!isEnabled() || e.button !== 0) return;
    mouseDown = true;
    mouseStartX = e.clientX;
    mouseStartY = e.clientY;
  };

  const handleMouseUp = (e) => {
    if (!mouseDown) return;
    mouseDown = false;
    if (!isEnabled()) return;

    const dx = e.clientX - mouseStartX;
    const dy = e.clientY - mouseStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < swipeThreshold + 8) return;

    if (absX >= absY) {
      onDirection?.(dx > 0 ? "right" : "left");
    } else {
      onDirection?.(dy > 0 ? "down" : "up");
    }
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
      onDirection?.(dir);
      return;
    }

    const lower = e.key.toLowerCase();
    if (lower === "z" || e.key === "Backspace") {
      e.preventDefault();
      onUndo?.();
    } else if (lower === "r") {
      e.preventDefault();
      onReset?.();
    }
  };

  element.addEventListener("touchstart", handleTouchStart, { passive: true });
  element.addEventListener("touchmove", handleTouchMove, { passive: false });
  element.addEventListener("touchend", handleTouchEnd, { passive: true });
  element.addEventListener("touchcancel", handleTouchCancel, { passive: true });
  element.addEventListener("mousedown", handleMouseDown);
  window.addEventListener("mouseup", handleMouseUp);
  window.addEventListener("keydown", handleKeyDown);

  return {
    destroy() {
      element.removeEventListener("touchstart", handleTouchStart);
      element.removeEventListener("touchmove", handleTouchMove);
      element.removeEventListener("touchend", handleTouchEnd);
      element.removeEventListener("touchcancel", handleTouchCancel);
      element.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("keydown", handleKeyDown);
    },
  };
}
