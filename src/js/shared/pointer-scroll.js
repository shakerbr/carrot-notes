/**
 * Pointer-aware scrolling helper (Windows WebView2 Precision Touchpad + wheel).
 *
 * On Windows WebView2 with Precision Touchpad two-finger scrolling, Win32
 * DirectManipulation binds touchpad gestures to the currently focused element
 * (`document.activeElement`) when focus remains on a clicked button (e.g. a
 * header tab button or logo menu trigger). Shifting non-visual focus to the
 * scrollable container under the pointer (whenever the user is not typing in
 * an input/editor) lets native inertial touchpad scrolling follow the cursor
 * immediately, backed by a capture-phase `wheel` fallback.
 */

function isTextInputOrEditor(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return !!el.closest?.('[contenteditable="true"]');
}

function findScrollableAncestor(startNode, dy = 1, dx = 0) {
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

function focusScrollerSilently(scroller) {
  if (!scroller || scroller === document.activeElement) return;
  if (!scroller.hasAttribute('tabindex')) {
    scroller.setAttribute('tabindex', '-1');
  }
  scroller.setAttribute('data-pointer-scroll-focus', 'true');
  try {
    scroller.focus({ preventScroll: true });
  } catch (_) {}
}

function normalizeWheelDelta(delta, deltaMode, pageSize) {
  if (deltaMode === 1) return delta * 32; // DOM_DELTA_LINE
  if (deltaMode === 2) return delta * pageSize; // DOM_DELTA_PAGE
  return delta; // DOM_DELTA_PIXEL
}

let pointerScrollInitialized = false;

export function initPointerScroll() {
  if (pointerScrollInitialized) return;
  pointerScrollInitialized = true;

  let lastPointerX = null;
  let lastPointerY = null;
  let lastSyncedScroller = null;

  const syncFocusToHoveredScroller = (x, y) => {
    const active = document.activeElement;
    if (isTextInputOrEditor(active)) return;
    const hoveredEl = document.elementFromPoint(x, y);
    if (!hoveredEl) return;
    const hoveredScroller = findScrollableAncestor(hoveredEl, 1, 1);
    if (!hoveredScroller) return;
    if (hoveredScroller === lastSyncedScroller && hoveredScroller === active) return;
    if (active && hoveredScroller.contains(active) && active !== document.body) {
      lastSyncedScroller = hoveredScroller;
      return;
    }
    lastSyncedScroller = hoveredScroller;
    focusScrollerSilently(hoveredScroller);
  };

  const trackPointer = (e) => {
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    syncFocusToHoveredScroller(e.clientX, e.clientY);
  };

  document.addEventListener('pointermove', trackPointer, { passive: true, capture: true });
  document.addEventListener('mousemove', trackPointer, { passive: true, capture: true });

  // After clicking a dropdown/menu trigger button, focus any newly opened scrollable menu
  document.addEventListener(
    'click',
    () => {
      requestAnimationFrame(() => {
        if (lastPointerX !== null && lastPointerY !== null) {
          syncFocusToHoveredScroller(lastPointerX, lastPointerY);
        }
      });
    },
    { passive: true, capture: true }
  );

  window.addEventListener(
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
    { passive: false, capture: true }
  );
}
