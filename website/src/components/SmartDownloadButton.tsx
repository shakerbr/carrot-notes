"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/config";

type DetectedOS = "linux" | "windows" | "macos" | "unknown";

interface DownloadOption {
  label: string;
  ext: string;
  href: string;
  os: DetectedOS;
}

const ALL_OPTIONS: DownloadOption[] = [
  { label: "Ubuntu / Debian", ext: ".deb", href: SITE.downloads.deb, os: "linux" },
  { label: "Fedora / RHEL", ext: ".rpm", href: SITE.downloads.rpm, os: "linux" },
  { label: "Linux Portable", ext: "AppImage", href: SITE.downloads.appImage, os: "linux" },
  { label: "Windows Installer", ext: ".exe (NSIS)", href: SITE.downloads.windowsExe, os: "windows" },
  { label: "Windows Portable", ext: ".zip", href: SITE.downloads.windowsPortable, os: "windows" },
  { label: "Windows MSI", ext: ".msi", href: SITE.downloads.windowsMsi, os: "windows" },
  { label: "macOS Universal", ext: ".dmg", href: SITE.downloads.macosDmg, os: "macos" },
];

function detectOS(): DetectedOS {
  if (typeof navigator === "undefined") return "unknown";
  const ua = `${navigator.userAgent} ${navigator.platform || ""}`.toLowerCase();
  if (ua.includes("win")) return "windows";
  if (ua.includes("mac") || ua.includes("darwin")) return "macos";
  if (ua.includes("linux") || ua.includes("x11")) return "linux";
  return "unknown";
}

function getPrimaryForOS(os: DetectedOS): { label: string; href: string } {
  switch (os) {
    case "linux":
      return { label: `Download for Linux (.deb)`, href: SITE.downloads.deb };
    case "windows":
      return { label: `Download for Windows (.exe)`, href: SITE.downloads.windowsExe };
    case "macos":
      return { label: `Download for macOS (.dmg)`, href: SITE.downloads.macosDmg };
    default:
      return { label: `Download ${SITE.versionTag}`, href: SITE.releasesLatest };
  }
}

export default function SmartDownloadButton({
  className = "",
}: {
  className?: string;
}) {
  const [os, setOs] = useState<DetectedOS>("unknown");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOs(detectOS());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const primary = getPrimaryForOS(os);

  return (
    <div ref={wrapRef} className={`smart-dl-wrap ${className}`.trim()}>
      <div className="smart-dl-group">
        <a
          href={primary.href}
          className="btn btn-primary btn-lg smart-dl-main"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{primary.label}</span>
        </a>
        <button
          type="button"
          className="btn btn-primary btn-lg smart-dl-toggle"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Choose another installer format"
          onClick={() => setOpen((v) => !v)}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={open ? "smart-dl-chevron is-open" : "smart-dl-chevron"}
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="smart-dl-menu" role="menu">
          <div className="smart-dl-menu-head">
            <span>All {SITE.versionTag} Installers</span>
          </div>
          {ALL_OPTIONS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              role="menuitem"
              className={`smart-dl-item${item.os === os ? " is-recommended" : ""}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <span>{item.label}</span>
              <code>{item.ext}</code>
            </a>
          ))}
          <div className="smart-dl-sep" />
          <a
            href={SITE.releasesLatest}
            role="menuitem"
            className="smart-dl-item smart-dl-muted"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span>All GitHub Releases</span>
            <span>↗</span>
          </a>
          <Link
            href="/docs/install"
            role="menuitem"
            className="smart-dl-item smart-dl-muted"
            onClick={() => setOpen(false)}
          >
            <span>Install &amp; first-launch guide</span>
            <span>→</span>
          </Link>
        </div>
      )}
    </div>
  );
}
