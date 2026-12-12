import Link from "next/link";
import { SITE } from "@/lib/config";
import ThemeScreenshot from "@/components/ThemeScreenshot";

const BENTO_FEATURES = [
  {
    title: "Frameless Floating Windows",
    description:
      "Pin notes anywhere on your desktop with saved geometry, opacity, Always on Top, and double-click Roll-Up shade mode.",
    tag: "Double-click to shade",
    href: "/docs/getting-started",
    linkLabel: "UI Tour →",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <line x1="3" y1="9" x2="21" y2="9" />
      </svg>
    ),
  },
  {
    title: "Rich Editor, Plain Markdown",
    description:
      "Format with bold, highlights, code blocks, checklists, and a Floating Selection Toolbar — saved cleanly as portable Markdown.",
    tag: "Ctrl+Shift+T",
    href: "/docs/editor",
    linkLabel: "Editor Guide →",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
  {
    title: "Inline Images & Note Bundles",
    description:
      "Paste screenshots or drag-and-drop images straight into notes, view them in a built-in lightbox, and sync cleanly in bundle folders.",
    tag: "Ctrl+Shift+I",
    href: "/docs/editor",
    linkLabel: "Images & Media →",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="9" cy="9" r="2" />
        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
      </svg>
    ),
  },
  {
    title: "Instant Command Palette",
    description:
      "Jump to any note or action in milliseconds with scoped search across titles (@), content (/), tags (#), pinned (*), and archived (~).",
    tag: "Ctrl+K",
    href: "/docs/command-palette",
    linkLabel: "Shortcuts →",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
  },
  {
    title: "Automatic Local Snapshots",
    description:
      "Never lose an edit. Rolling local backups on disk with configurable intervals, pre-delete safety copies, and 1-click restore.",
    tag: "1-click rollback",
    href: "/docs/backups-and-snapshots",
    linkLabel: "Backups →",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l4 2" />
      </svg>
    ),
  },
  {
    title: "Sync on Your Own Terms",
    description:
      "Stay 100% local, sync via a folder or native Rust Nextcloud / WebDAV, or run the included zero-dependency Docker server.",
    tag: "WebDAV · Docker",
    href: "/docs/cloud-sync",
    linkLabel: "Sync & API →",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
        <path d="M16 16h5v5" />
      </svg>
    ),
  },
];

const PLATFORMS = [
  {
    name: "Linux",
    details:
      "Verified on Ubuntu/GNOME, Kubuntu/KDE, Debian, and Fedora across Wayland and X11, with native system tray and in-app updater.",
    packages: [".deb", ".rpm", "AppImage", "Flatpak"],
  },
  {
    name: "Windows",
    details:
      "Verified on Windows 10 & 11 with a custom NSIS Update / Repair / Uninstall installer, HKCU autostart, and precision touchpad scrolling.",
    packages: [".exe (NSIS)", ".msi"],
  },
  {
    name: "macOS",
    details:
      "Verified Universal binary for Apple Silicon and Intel Macs with live Dock visibility toggle and Finder-mounted DMG updates.",
    packages: ["Universal .dmg"],
  },
];

const TECH_STACK = [
  { layer: "Runtime", tech: "Tauri 2", href: "https://tauri.app/" },
  { layer: "Backend", tech: "Rust" },
  { layer: "Editor", tech: "Tiptap", href: "https://tiptap.dev/" },
  { layer: "Frontend", tech: "Modular JS & CSS" },
  { layer: "Storage", tech: "JSON & Markdown" },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="hero-top">
            <div className="hero-floating-notes" aria-hidden="true">
              <img
                src="/assets/screenshots/note-theme-carrot-orange.png"
                alt=""
                className="hero-float-note hero-float-left-top"
                width={178}
                height={199}
              />
              <img
                src="/assets/screenshots/note-theme-lavender-purple.png"
                alt=""
                className="hero-float-note hero-float-left-bottom"
                width={162}
                height={181}
              />
              <img
                src="/assets/screenshots/note-theme-clean-dark-gray.png"
                alt=""
                className="hero-float-note hero-float-right-top"
                width={178}
                height={199}
              />
              <img
                src="/assets/screenshots/note-selection-toolbar.png"
                alt=""
                className="hero-float-note hero-float-right-bottom"
                width={172}
                height={180}
              />
            </div>

            <div className="hero-centered">
              <Link href="/changelog" className="hero-badge">
                <span className="hero-badge-dot" aria-hidden="true" />
                <span>{SITE.versionTag} — {SITE.releaseHighlight}</span>
              </Link>

              <h1 className="hero-title">
                Sticky notes that actually{" "}
                <span className="hero-title-accent">respect your desktop.</span>
              </h1>

              <p className="hero-description">
                Fast, local-first floating sticky notes built with Rust and Tauri 2.
                Write in a calm WYSIWYG editor backed by plain Markdown on disk — with
                inline images, a global Command Palette, and optional sync.
              </p>

              <div className="hero-actions">
                <a
                  href={SITE.releasesLatest}
                  className="btn btn-primary btn-lg"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Download {SITE.versionTag}
                </a>
                <Link href="/docs" className="btn btn-secondary btn-lg">
                  Read the docs
                </Link>
              </div>

              <div className="hero-meta">
                <span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  No account · Zero telemetry
                </span>
                <span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <path d="M14 2v6h6" />
                  </svg>
                  Plain Markdown on disk
                </span>
                <span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <path d="M8 21h8M12 17v4" />
                  </svg>
                  Linux · Windows · macOS
                </span>
              </div>
            </div>
          </div>

          <div className="hero-stage">
            <div className="hero-stage-bar">
              <div className="hero-stage-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span>Carrot Notes — Dashboard &amp; Floating Sticky Notes</span>
              <span>{SITE.versionTag}</span>
            </div>
            <div className="hero-stage-media">
              <img
                src="/assets/screenshots/demo.gif"
                alt="Carrot Notes interactive demo — dashboard search, tag filtering, Carrot menu pinning, in-note find, and theme switching"
              />
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="section section-alt">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Features</span>
            <h2 className="section-title">Everything you need, nothing you don&apos;t</h2>
            <p className="section-subtitle">
              Designed for speed, clarity, and data ownership — without Electron overhead or vendor lock-in.
            </p>
          </div>

          <div className="bento-grid">
            {BENTO_FEATURES.map((feature) => (
              <article key={feature.title} className="bento-card">
                <div className="bento-icon-wrap" aria-hidden="true">
                  {feature.icon}
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <div className="bento-card-footer">
                  <span className="bento-tag">{feature.tag}</span>
                  <Link href={feature.href}>{feature.linkLabel}</Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="screenshots" className="section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Interface</span>
            <h2 className="section-title">Built for calm, focused work</h2>
            <p className="section-subtitle">
              Adaptive light and dark themes, per-note color palettes, and focused tools that stay out of your way.
            </p>
          </div>

          <div className="showcase-grid">
            <article className="showcase-card">
              <div className="showcase-card-head">
                <h3>Rich Dashboard Cards</h3>
                <p>
                  Browse formatted Markdown previews, checklists, inline image thumbnails, per-note
                  fonts, and instant <code>#tag</code> filters.
                </p>
              </div>
              <div className="showcase-canvas">
                <ThemeScreenshot
                  lightSrc="/assets/screenshots/dashboard-my-notes-light.png"
                  darkSrc="/assets/screenshots/dashboard-my-notes-dark.png"
                  alt="Carrot Notes Dashboard showing rich formatted note cards and tag filters"
                />
              </div>
            </article>

            <article className="showcase-card">
              <div className="showcase-card-head">
                <h3>Global Command Palette</h3>
                <p>
                  Press <code>Ctrl+K</code> (or your Global Hotkey) for Quick Actions, window controls,
                  and scoped search prefixes.
                </p>
              </div>
              <div className="showcase-canvas">
                <ThemeScreenshot
                  lightSrc="/assets/screenshots/command-palette-light.png"
                  darkSrc="/assets/screenshots/command-palette-dark.png"
                  alt="Global Command Palette open over the Dashboard with scope filter chips"
                />
              </div>
            </article>

            <article className="showcase-card">
              <div className="showcase-card-head">
                <h3>Floating Selection Toolbar</h3>
                <p>
                  Highlight text in any sticky note to format inline styles in one click — toggleable
                  anytime with <code>Ctrl+Shift+T</code>.
                </p>
              </div>
              <div className="showcase-canvas">
                <img
                  src="/assets/screenshots/note-selection-toolbar.png"
                  alt="Floating Selection Formatting Toolbar over selected text in a sticky note"
                  loading="lazy"
                />
              </div>
            </article>

            <article className="showcase-card">
              <div className="showcase-card-head">
                <h3>Local Auto-Save Snapshots</h3>
                <p>
                  Rolling local history on disk with configurable intervals, pre-delete safety
                  snapshots, and 1-click rollback.
                </p>
              </div>
              <div className="showcase-canvas">
                <ThemeScreenshot
                  lightSrc="/assets/screenshots/dashboard-backups-light.png"
                  darkSrc="/assets/screenshots/dashboard-backups-dark.png"
                  alt="Local Auto-Save Snapshots panel with interval settings and 1-click Restore"
                />
              </div>
            </article>

            <article className="showcase-card">
              <div className="showcase-card-head">
                <h3>Tags &amp; Multi-Reminders</h3>
                <p>
                  Attach multiple scheduled reminders with native desktop notifications and organize
                  notes with <code>#tags</code>.
                </p>
              </div>
              <div className="showcase-canvas">
                <img
                  src="/assets/screenshots/note-reminders-tags.png"
                  alt="Floating sticky note with Tags bar and multiple Reminders picker"
                  loading="lazy"
                />
              </div>
            </article>

            <article className="showcase-card">
              <div className="showcase-card-head">
                <h3>Unified Sync &amp; Cloud</h3>
                <p>
                  Local Folder, Nextcloud / WebDAV, and Self-Hosted Cloud sync with live status
                  indicators and conflict resolution.
                </p>
              </div>
              <div className="showcase-canvas">
                <ThemeScreenshot
                  lightSrc="/assets/screenshots/dashboard-sync-cloud-light.png"
                  darkSrc="/assets/screenshots/dashboard-sync-cloud-dark.png"
                  alt="Dashboard Sync and Cloud settings for Local Folder, WebDAV, and Cloud"
                />
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Platforms</span>
            <h2 className="section-title">Verified on Linux, Windows &amp; macOS</h2>
            <p className="section-subtitle">
              Native installers built and tested across all three desktop operating systems on every release.
            </p>
          </div>

          <div className="platform-grid">
            {PLATFORMS.map((platform) => (
              <article key={platform.name} className="platform-card">
                <div className="platform-card-top">
                  <h3>{platform.name}</h3>
                  <span className="status-pill">Verified</span>
                </div>
                <p>{platform.details}</p>
                <div className="platform-pkgs">
                  {platform.packages.map((pkg) => (
                    <code key={pkg}>{pkg}</code>
                  ))}
                </div>
              </article>
            ))}
          </div>

          <div className="platform-footer-cta">
            <a
              href={SITE.releasesLatest}
              className="btn btn-primary btn-lg"
              target="_blank"
              rel="noopener noreferrer"
            >
              Download {SITE.versionTag}
            </a>
            <Link href="/docs/install" className="btn btn-secondary btn-lg">
              Install &amp; first-launch guide
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Under the Hood</span>
            <h2 className="section-title">Native speed, zero Electron bloat</h2>
            <p className="section-subtitle">
              A tiny Rust and Tauri 2 binary with a strict Content Security Policy and plain files you can open in any editor.
            </p>
          </div>

          <dl className="tech-strip">
            {TECH_STACK.map((item) => (
              <div key={item.layer} className="tech-item">
                <dt>{item.layer}</dt>
                <dd>
                  {item.href ? (
                    <a href={item.href} target="_blank" rel="noopener noreferrer">
                      {item.tech}
                    </a>
                  ) : (
                    item.tech
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="cta-section">
            <img
              src="/assets/svg/carrots/carrot-color.svg"
              alt=""
              width={44}
              height={44}
              className="cta-carrot"
            />
            <h2>Take back your desktop notes.</h2>
            <p>
              Free and open source under the MIT license. No accounts, no subscriptions,
              no telemetry — just fast sticky notes that belong to you.
            </p>
            <div className="cta-actions">
              <a
                href={SITE.releasesLatest}
                className="btn btn-primary btn-lg"
                target="_blank"
                rel="noopener noreferrer"
              >
                Download {SITE.versionTag}
              </a>
              <a
                href={SITE.github}
                className="btn btn-secondary btn-lg"
                target="_blank"
                rel="noopener noreferrer"
              >
                View on GitHub
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
