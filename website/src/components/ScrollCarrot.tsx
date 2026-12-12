"use client";

import { useEffect, useRef, useState } from "react";

const CARROT_SIZE = 26;

export default function ScrollCarrot() {
  const [visible, setVisible] = useState(false);
  const [topPx, setTopPx] = useState(80);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      const viewH = window.innerHeight;
      const docH = doc.scrollHeight;
      const maxScroll = docH - viewH;

      if (maxScroll <= 40) {
        setVisible(false);
        return;
      }

      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      const thumbH = Math.max(44, (viewH / docH) * viewH);
      const thumbCenterY = thumbH / 2 + ratio * (viewH - thumbH);
      const clampedTop = Math.max(
        10,
        Math.min(viewH - CARROT_SIZE - 10, thumbCenterY - CARROT_SIZE / 2)
      );

      setTopPx(Math.round(clampedTop));
      setVisible(true);

      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setVisible(false), 950);
    };

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  return (
    <div
      className={`scroll-carrot${visible ? " is-visible" : ""}`}
      style={{ transform: `translate3d(${visible ? 0 : 10}px, ${topPx}px, 0)` }}
      aria-hidden="true"
    >
      <img
        src="/assets/svg/carrots/carrot-color.svg"
        alt=""
        width={CARROT_SIZE}
        height={CARROT_SIZE}
      />
    </div>
  );
}
