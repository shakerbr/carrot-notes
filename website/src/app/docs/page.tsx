import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/config";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Complete guides, feature walkthroughs, keyboard shortcuts, sync setup, and FAQ for Carrot Notes.",
};

const DOC_SECTIONS = [
  {
    heading: "Getting Started",
    cards: [
      {
        href: "/docs/install",
        title: "Install & First Launch",
        description:
          "Download for Linux (.deb, .rpm, AppImage, AUR, Flatpak), Windows (.exe, .msi, Portable .zip), and macOS (Homebrew, Universal .dmg), plus SmartScreen & Gatekeeper tips.",
      },
      {
        href: "/docs/getting-started",
        title: "Quick Start & UI Tour",
        description:
          "Understand what is what: the Dashboard, Floating Sticky Notes, System Tray, Carrot Menu, Pinnable Toolbar, Temporary Notes, and Read-Only Lock.",
      },
    ],
  },
  {
    heading: "Features & Guides",
    cards: [
      {
        href: "/docs/editor",
        title: "Editor, Formatting & Images",
        description:
          "Rich visual Markdown editing, Floating Selection Toolbar, checklists with progress bars, inline code & code blocks, clickable URLs, and inline images.",
      },
      {
        href: "/docs/command-palette",
        title: "Command Palette & Shortcuts",
        description:
          "Master Ctrl+K / ⌘K with scoped search prefixes (>, @, /, #, *, ~), global hotkeys, and the complete Windows/Linux & macOS shortcut reference.",
      },
      {
        href: "/docs/backups-and-snapshots",
        title: "Snapshots, Backups & Data",
        description:
          "Local Auto-Save Snapshots, 1-click rollback, snapshot-aware image retention, .zip and .md import/export, and exact on-disk data paths.",
      },
      {
        href: "/docs/cloud-sync",
        title: "Sync & Cloud API",
        description:
          "Local folder bundle sync, Nextcloud / WebDAV, ready-to-run Docker Compose server, HTTP API contract, two-way conflict resolution, and note schema.",
      },
    ],
  },
  {
    heading: "Help & Troubleshooting",
    cards: [
      {
        href: "/docs/faq",
        title: "FAQ & Troubleshooting",
        description:
          "Answers to common questions on privacy, Gatekeeper/SmartScreen, Wayland shortcuts, taskbar/Dock hiding, image cleanup, and migrating devices.",
      },
    ],
  },
] as const;

export default function DocsIndexPage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Documentation</h1>
        <p>
          Everything you need to install, customize, sync, and get the most out of{" "}
          <strong>{SITE.name}</strong>.
        </p>
      </header>

      <div className="docs-callout">
        <h3>Local-first by design</h3>
        <p>
          Your notes, images, and snapshots live on your machine as plain JSON and Markdown — no
          account, no telemetry, and no vendor lock-in. Syncing to a local folder, WebDAV/Nextcloud,
          or your own server is 100% optional.
        </p>
      </div>

      {DOC_SECTIONS.map((section) => (
        <section key={section.heading} style={{ marginTop: "2.25rem" }}>
          <h2 style={{ marginBottom: "1rem" }}>{section.heading}</h2>
          <div className="docs-index">
            {section.cards.map((card) => (
              <Link key={card.href} href={card.href} className="docs-index-card">
                <h3>{card.title}</h3>
                <p>{card.description}</p>
                <span className="docs-index-arrow">Read guide →</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
