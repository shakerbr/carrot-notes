"use client";

import { useCallback, useRef, useState } from "react";

interface CompareView {
  id: string;
  label: string;
  lightSrc: string;
  darkSrc: string;
  alt: string;
}

const VIEWS: CompareView[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    lightSrc: "/assets/screenshots/dashboard-my-notes-light.png",
    darkSrc: "/assets/screenshots/dashboard-my-notes-dark.png",
    alt: "Light and Dark theme comparison of the Carrot Notes Dashboard",
  },
  {
    id: "palette",
    label: "Command Palette",
    lightSrc: "/assets/screenshots/command-palette-light.png",
    darkSrc: "/assets/screenshots/command-palette-dark.png",
    alt: "Light and Dark theme comparison of the Global Command Palette",
  },
];

export default function ThemeCompareSlider() {
  const [activeId, setActiveId] = useState<string>("dashboard");
  const [percent, setPercent] = useState<number>(50);
  const [dragging, setDragging] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const view = VIEWS.find((v) => v.id === activeId) ?? VIEWS[0];

  const updateFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setPercent(Math.max(4, Math.min(96, Math.round(next * 10) / 10)));
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture already released
      }
      setDragging(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setPercent((p) => Math.max(4, p - 4));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setPercent((p) => Math.min(96, p + 4));
    } else if (e.key === "Home") {
      e.preventDefault();
      setPercent(10);
    } else if (e.key === "End") {
      e.preventDefault();
      setPercent(90);
    }
  };

  return (
    <div className="compare-card">
      <div className="compare-head">
        <div>
          <h3>Adaptive Light &amp; Dark Themes</h3>
          <p>
            Drag the divider to compare how Carrot Notes adapts between crisp daylight and low-glare dark mode.
          </p>
        </div>
        <div className="compare-tabs" role="tablist" aria-label="Comparison view">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeId === item.id}
              className={`compare-tab${activeId === item.id ? " is-active" : ""}`}
              onClick={() => setActiveId(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="compare-canvas">
        <div
          ref={stageRef}
          className={`compare-stage${dragging ? " is-dragging" : ""}`}
          role="slider"
          tabIndex={0}
          aria-label="Slide to compare Light and Dark themes"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={Math.round(percent)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          {/* Base layer: Dark theme */}
          <img
            src={view.darkSrc}
            alt={`${view.alt} (Dark mode)`}
            className="compare-img compare-img-base"
            draggable={false}
          />

          {/* Clipped top layer: Light theme */}
          <div
            className="compare-overlay"
            style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
          >
            <img
              src={view.lightSrc}
              alt={`${view.alt} (Light mode)`}
              className="compare-img"
              draggable={false}
            />
          </div>

          <span className="compare-pill compare-pill-left" aria-hidden="true">
            Light
          </span>
          <span className="compare-pill compare-pill-right" aria-hidden="true">
            Dark
          </span>

          <div
            className="compare-divider"
            style={{ left: `${percent}%` }}
            aria-hidden="true"
          >
            <span className="compare-handle">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
