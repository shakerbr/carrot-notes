/**
 * Pointer-aware wheel scrolling helper.
 *
 * On Windows WebView2 with Precision Touchpad two-finger scrolling, wheel events
 * can occasionally be dispatched to the last-clicked/focused element (e.g. a tab
 * button or header menu trigger) rather than the scrollable container currently
 * under the cursor. When that happens, this routes the wheel delta directly to
 * the scrollable element beneath the live pointer coordinates.
 *
 * When the browser already targets the hovered scrollable container (normal
 * Linux/macOS behavior and standard mouse wheels), this handler is a no-op so
 * native inertial scrolling remains completely untouched.
 */

function findScrollableAncestor(startNode, dy, dx) {
  let el = startNode && startNode.nodeType === 1 ? startNode : startNode?.parentElement;
  while (el && el !== document.documentElement && el !== document.body) {
    const style = window.getComputedStyle(el);
    const canScrollY =
      dy !== 0 &&
      (style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowY === 'overlay') &&
      el.scrollHeight > el.clientHeight + 1;
    const canScrollX =
      dx !== 0 &&
      (style.overflowX === 'auto' || style.overflowX === 'scroll' || style.overflowX === 'overlay') &&
      el.scrollWidth > el.clientWidth + 1;
    if (canScrollY || canScrollX) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function normalizeWheelDelta(delta, deltaMode, pageSize) {
  if (deltaMode === 1) return delta * 32; // DOM_DELTA_LINE
  if (deltaMode === 2) return delta * pageSize; // DOM_DELTA_PAGE
  return delta; // DOM_DELTA_PIXEL
}

export function initPointerScroll() {
  let lastPointerX = null;
  let lastPointerY = null;

  const trackPointer = (e) => {
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  };

  document.addEventListener('pointermove', trackPointer, { passive: true, capture: true });
  document.addEventListener('mousemove', trackPointer, { passive: true, capture: true });

  document.addEventListener(
    'wheel',
    (e) => {
      if (e.defaultPrevented || e.ctrlKey) return;
      if (e.deltaY === 0 && e.deltaX === 0) return;

      const x = lastPointerX !== null ? lastPointerX : e.clientX;
      const y = lastPointerY !== null ? lastPointerY : e.clientY;
      if (typeof x !== 'number' || typeof y !== 'number') return;

      const hoveredEl = document.elementFromPoint(x, y);
      if (!hoveredEl) return;

      const hoveredScroller = findScrollableAncestor(hoveredEl, e.deltaY, e.deltaX);
      if (!hoveredScroller) return;

      const targetScroller = findScrollableAncestor(e.target, e.deltaY, e.deltaX);
      if (hoveredScroller === targetScroller) return;

      const dy = normalizeWheelDelta(e.deltaY, e.deltaMode, hoveredScroller.clientHeight || 400);
      const dx = normalizeWheelDelta(e.deltaX, e.deltaMode, hoveredScroller.clientWidth || 400);

      e.preventDefault();
      hoveredScroller.scrollBy({ top: dy, left: dx, behavior: 'instant' });
    },
    { passive: false }
  );
}
