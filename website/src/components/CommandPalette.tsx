"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SITE } from "@/lib/config";

type Scope = "all" | "docs" | "actions" | "downloads";

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  scope: Exclude<Scope, "all">;
  keywords: string;
  href?: string;
  external?: boolean;
  action?: () => void;
}

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggleTheme = () => {
    const html = document.documentElement;
    const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
    try {
      localStorage.setItem("carrot-notes-theme", next);
    } catch {
      // Ignore storage errors
    }
  };

  const items: PaletteItem[] = useMemo(
    () => [
      // Docs
      {
        id: "doc-overview",
        title: "Documentation Overview",
        subtitle: "Architecture, storage format, and feature guide",
        scope: "docs",
        keywords: "docs overview home guide",
        href: "/docs",
      },
      {
        id: "doc-getting-started",
        title: "Quick Start & UI Tour",
        subtitle: "Dashboard, floating windows, tags, reminders, and tray",
        scope: "docs",
        keywords: "getting started tour dashboard tray reminders tags",
        href: "/docs/getting-started",
      },
      {
        id: "doc-editor",
        title: "Editor, Formatting & Images",
        subtitle: "Floating toolbar, Markdown shortcuts, checklists, inline images",
        scope: "docs",
        keywords: "editor formatting bold highlight markdown tiptap images toolbar",
        href: "/docs/editor",
      },
      {
        id: "doc-palette",
        title: "Command Palette & Shortcuts",
        subtitle: "Scoped search prefixes (@, /, #, *, ~) and global hotkeys",
        scope: "docs",
        keywords: "command palette ctrl+k shortcuts hotkey search prefix",
        href: "/docs/command-palette",
      },
      {
        id: "doc-backups",
        title: "Backups, Snapshots & Export",
        subtitle: "Auto-save snapshots, 1-click rollback, .zip & .md export",
        scope: "docs",
        keywords: "backups snapshots restore rollback zip markdown export",
        href: "/docs/backups-and-snapshots",
      },
      {
        id: "doc-sync",
        title: "Cloud Sync & WebDAV",
        subtitle: "Local folder, Nextcloud / WebDAV, and Docker REST server",
        scope: "docs",
        keywords: "sync cloud webdav nextcloud docker syncthing self-hosted api",
        href: "/docs/cloud-sync",
      },
      {
        id: "doc-install",
        title: "Install & First Launch",
        subtitle: "Linux (.deb, .rpm, AppImage), Windows (.exe, .msi), macOS (.dmg)",
        scope: "docs",
        keywords: "install linux windows macos deb rpm appimage exe dmg",
        href: "/docs/install",
      },
      {
        id: "doc-faq",
        title: "FAQ & Troubleshooting",
        subtitle: "Common questions, Wayland/X11 tips, and data paths",
        scope: "docs",
        keywords: "faq help troubleshooting wayland questions",
        href: "/docs/faq",
      },
      {
        id: "doc-changelog",
        title: `Changelog (${SITE.versionTag})`,
        subtitle: "Full release history and what's new",
        scope: "docs",
        keywords: "changelog release notes version history updates",
        href: "/changelog",
      },
      // Actions
      {
        id: "act-theme",
        title: "Toggle Light / Dark Theme",
        subtitle: "Switch the website appearance immediately",
        scope: "actions",
        keywords: "theme dark light mode appearance switch",
        action: toggleTheme,
      },
      {
        id: "act-playground",
        title: "Jump to Live Sticky Note Demo",
        subtitle: "Try a real interactive Carrot Note on the homepage",
        scope: "actions",
        keywords: "try demo playground interactive note",
        href: "/#playground",
      },
      {
        id: "act-compare",
        title: "Jump to Light / Dark Comparison Slider",
        subtitle: "Drag to compare Dashboard & Command Palette themes",
        scope: "actions",
        keywords: "compare slider light dark screenshots",
        href: "/#screenshots",
      },
      {
        id: "act-github",
        title: "Open GitHub Repository",
        subtitle: "shakerbr/carrot-notes — MIT open source",
        scope: "actions",
        keywords: "github source code repo open source mit",
        href: SITE.github,
        external: true,
      },
      // Downloads
      {
        id: "dl-deb",
        title: `Download ${SITE.versionTag} — Linux (.deb)`,
        subtitle: "Ubuntu, Debian, Pop!_OS, Mint",
        scope: "downloads",
        keywords: "download linux deb ubuntu debian",
        href: SITE.downloads.deb,
        external: true,
      },
      {
        id: "dl-rpm",
        title: `Download ${SITE.versionTag} — Linux (.rpm)`,
        subtitle: "Fedora, RHEL, openSUSE",
        scope: "downloads",
        keywords: "download linux rpm fedora",
        href: SITE.downloads.rpm,
        external: true,
      },
      {
        id: "dl-appimage",
        title: `Download ${SITE.versionTag} — Linux (AppImage)`,
        subtitle: "Portable universal Linux binary",
        scope: "downloads",
        keywords: "download linux appimage portable",
        href: SITE.downloads.appImage,
        external: true,
      },
      {
        id: "dl-exe",
        title: `Download ${SITE.versionTag} — Windows (.exe)`,
        subtitle: "Windows 10 & 11 NSIS installer",
        scope: "downloads",
        keywords: "download windows exe nsis installer",
        href: SITE.downloads.windowsExe,
        external: true,
      },
      {
        id: "dl-win-portable",
        title: `Download ${SITE.versionTag} — Windows Portable (.zip)`,
        subtitle: "Unzip & run — all data stays inside ./data/",
        scope: "downloads",
        keywords: "download windows portable zip usb standalone",
        href: SITE.downloads.windowsPortable,
        external: true,
      },
      {
        id: "dl-win-msi",
        title: `Download ${SITE.versionTag} — Windows (.msi)`,
        subtitle: "Windows 10 & 11 MSI installer",
        scope: "downloads",
        keywords: "download windows msi installer",
        href: SITE.downloads.windowsMsi,
        external: true,
      },
      {
        id: "dl-dmg",
        title: `Download ${SITE.versionTag} — macOS (Universal .dmg)`,
        subtitle: "Apple Silicon & Intel Macs (or Homebrew tap)",
        scope: "downloads",
        keywords: "download macos dmg apple silicon intel homebrew brew",
        href: SITE.downloads.macosDmg,
        external: true,
      },
    ],
    []
  );

  // Support Carrot Notes style prefixes: # (docs), > (actions), @ (downloads)
  const parsed = useMemo(() => {
    const raw = query.trim();
    if (raw.startsWith("#")) return { effectiveScope: "docs" as Scope, term: raw.slice(1).trim().toLowerCase() };
    if (raw.startsWith(">")) return { effectiveScope: "actions" as Scope, term: raw.slice(1).trim().toLowerCase() };
    if (raw.startsWith("@")) return { effectiveScope: "downloads" as Scope, term: raw.slice(1).trim().toLowerCase() };
    return { effectiveScope: scope, term: raw.toLowerCase() };
  }, [query, scope]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (parsed.effectiveScope !== "all" && item.scope !== parsed.effectiveScope) {
        return false;
      }
      if (!parsed.term) return true;
      const hay = `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase();
      return hay.includes(parsed.term);
    });
  }, [items, parsed]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, scope, open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("carrot:open-palette", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("carrot:open-palette", onOpenEvent);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery("");
      setScope("all");
    }
  }, [open]);

  const runItem = (item: PaletteItem) => {
    setOpen(false);
    if (item.action) {
      item.action();
      return;
    }
    if (item.href) {
      if (item.external) {
        window.open(item.href, "_blank", "noopener,noreferrer");
      } else {
        router.push(item.href);
      }
    }
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      runItem(filtered[activeIndex]);
    }
  };

  if (!open) return null;

  return (
    <div
      className="cp-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="cp-modal">
        <div className="cp-search-row">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="cp-search-icon"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search docs, actions, or downloads…"
            className="cp-input"
          />
          <kbd className="cp-esc">Esc</kbd>
        </div>

        <div className="cp-scopes">
          {(
            [
              { id: "all", label: "All" },
              { id: "docs", label: "# Docs" },
              { id: "actions", label: "> Actions" },
              { id: "downloads", label: "@ Downloads" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`cp-scope-chip${parsed.effectiveScope === chip.id ? " is-active" : ""}`}
              onClick={() => setScope(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="cp-results" role="listbox">
          {filtered.length === 0 ? (
            <div className="cp-empty">No matching docs, actions, or installers.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`cp-item${idx === activeIndex ? " is-active" : ""}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => runItem(item)}
              >
                <div className="cp-item-text">
                  <span className="cp-item-title">{item.title}</span>
                  <span className="cp-item-sub">{item.subtitle}</span>
                </div>
                <span className="cp-item-badge">{item.scope}</span>
              </button>
            ))
          )}
        </div>

        <div className="cp-footer">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Prefixes: <code>#</code> docs · <code>&gt;</code> actions · <code>@</code> installers</span>
        </div>
      </div>
    </div>
  );
}
