"use client";

import { useEffect, useRef, useState } from "react";

export default function ScrollCarrot() {
  const [visible, setVisible] = useState(false);
  const [topPx, setTopPx] = useState(80);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      if (maxScroll <= 40) {
        setVisible(false);
        return;
      }

      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      const minTop = 76;
      const maxTop = Math.max(minTop, window.innerHeight - 36);
      setTopPx(Math.round(minTop + ratio * (maxTop - minTop)));
      setVisible(true);

      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setVisible(false), 900);
    };

    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  return (
    <div
      className={`scroll-carrot${visible ? " is-visible" : ""}`}
      style={{ transform: `translate3d(${visible ? 0 : 8}px, ${topPx}px, 0)` }}
      aria-hidden="true"
    >
      <img
        src="/assets/svg/carrots/carrot-color.svg"
        alt=""
        width={18}
        height={18}
      />
    </div>
  );
}
