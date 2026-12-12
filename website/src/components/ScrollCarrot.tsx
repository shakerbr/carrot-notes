"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const CARROT_SIZE = 26;
const HEADER_HEIGHT = 64;
const EDGE_HOVER_ZONE = 44;

function computeMetrics() {
  const doc = document.documentElement;
  const viewH = window.innerHeight;
  const docH = doc.scrollHeight;
  const maxScroll = Math.max(0, docH - viewH);
  const trackTop = HEADER_HEIGHT;
  const trackH = Math.max(80, viewH - trackTop);
  const thumbH = Math.max(44, (viewH / Math.max(1, docH)) * trackH);
  const travel = Math.max(1, trackH - thumbH);
  const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
  const thumbCenterY = trackTop + thumbH / 2 + ratio * travel;
  const topPx = Math.round(
    Math.max(trackTop + 4, Math.min(viewH - CARROT_SIZE - 8, thumbCenterY - CARROT_SIZE / 2))
  );
  return { maxScroll, trackTop, trackH, thumbH, travel, thumbCenterY, topPx };
}

export default function ScrollCarrot() {
  const [visible, setVisible] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [topPx, setTopPx] = useState(HEADER_HEIGHT + 24);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const dragOffsetY = useRef(0);

  const scheduleHide = useCallback((delay = 900) => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (hoveredRef.current || draggingRef.current) return;
    hideTimer.current = setTimeout(() => {
      if (!hoveredRef.current && !draggingRef.current) {
        setVisible(false);
      }
    }, delay);
  }, []);

  const syncPosition = useCallback(
    (show = true) => {
      const { maxScroll, topPx: nextTop } = computeMetrics();
      if (maxScroll <= 40) {
        setVisible(false);
        return;
      }
      setTopPx(nextTop);
      if (show) {
        setVisible(true);
        scheduleHide(950);
      }
    },
    [scheduleHide]
  );

  useEffect(() => {
    const onScroll = () => syncPosition(true);
    const onResize = () => syncPosition(false);

    const onPointerMove = (e: PointerEvent) => {
      if (draggingRef.current) return;
      const nearEdge =
        window.innerWidth - e.clientX <= EDGE_HOVER_ZONE && e.clientY >= HEADER_HEIGHT;
      if (nearEdge) {
        if (!hoveredRef.current) {
          hoveredRef.current = true;
          if (hideTimer.current) clearTimeout(hideTimer.current);
          const { maxScroll, topPx: nextTop } = computeMetrics();
          if (maxScroll > 40) {
            setTopPx(nextTop);
            setVisible(true);
          }
        }
      } else if (hoveredRef.current) {
        hoveredRef.current = false;
        scheduleHide(650);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [scheduleHide, syncPosition]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { thumbCenterY } = computeMetrics();
    dragOffsetY.current = e.clientY - thumbCenterY;
    draggingRef.current = true;
    setDragging(true);
    setVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
  };

  const onPointerMoveCarrot = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const { maxScroll, trackTop, thumbH, travel } = computeMetrics();
    if (maxScroll <= 0) return;
    const targetCenterY = e.clientY - dragOffsetY.current;
    const nextRatio = Math.min(
      1,
      Math.max(0, (targetCenterY - trackTop - thumbH / 2) / travel)
    );
    window.scrollTo({ top: nextRatio * maxScroll, behavior: "instant" });
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    draggingRef.current = false;
    setDragging(false);
    scheduleHide(750);
  };

  return (
    <div
      className={`scroll-carrot${visible ? " is-visible" : ""}${dragging ? " is-dragging" : ""}`}
      style={{ transform: `translate3d(${visible ? 0 : 10}px, ${topPx}px, 0)` }}
      onPointerEnter={() => {
        hoveredRef.current = true;
        if (hideTimer.current) clearTimeout(hideTimer.current);
        setVisible(true);
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
        scheduleHide(650);
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMoveCarrot}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      role="presentation"
      title="Drag to scroll"
    >
      <img
        src="/assets/svg/carrots/carrot-color.svg"
        alt=""
        width={CARROT_SIZE}
        height={CARROT_SIZE}
        draggable={false}
      />
    </div>
  );
}
