import Link from "next/link";
import { SITE } from "@/lib/config";
import AppIcon from "@/components/AppIcon";
import CodeBlock from "@/components/CodeBlock";
import ThemeScreenshot from "@/components/ThemeScreenshot";

const FEATURES = [
  {
    title: "Notes & editor",
    icon: (
      <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
    items: [
      "Independent floating note windows with Roll-Up / Shade mode and custom context menus",
      "WYSIWYG editing — bold, italic, underline, strikethrough, highlight, inline code, and code blocks",
      "Floating Selection Formatting Toolbar (Ctrl+Shift+T) and pinnable style controls",
      "Inline images & attachments (paste, drag-and-drop, picker) with lightbox & OS viewer",
      "Tags & multi-reminders per note with native desktop notifications",
      "Interactive checklists with live progress bar, clickable URLs, and in-note find (Ctrl+F)",
      "Per-note color schemes, custom fonts, autosave, and read-only lock",
    ],
  },
  {
    title: "Dashboard & desktop",
    icon: (
      <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
      </svg>
    ),
    items: [
      "Global Command Palette (Ctrl+K or Global Hotkey) with scoped search prefixes",
      "Rich note preview cards with formatting, inline images, checklists, and custom fonts",
      "Instant full-text search, #tag filtering, pinned notes, and dedicated Archive view",
      "Always on Top, Start Minimized to Tray, and live Taskbar / Dock visibility toggle",
      "Cross-platform in-app updater with live download progress (Linux, Windows, macOS)",
      "Start on Boot, single-instance guard, and System / Light / Dark appearance",
      "Keyboard Shortcuts cheat sheet (?) and system tray quick menu",
    ],
  },
  {
    title: "Sync & backup",
    icon: (
      <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
        <path d="M16 16h5v5" />
      </svg>
    ),
    items: [
      "Local Auto-Save Snapshots with configurable intervals, retention cap, and 1-click rollback",
      "Local folder — JSON backup + per-note bundle folders with inline images",
      "Nextcloud / WebDAV — native Rust WebDAV client with attachment sync & cleanup",
      "Self-hosted Cloud — REST API + Docker Compose reference server",
      "Conflict resolution modal — Keep Local, Keep Remote, or Keep Both",
      "Symmetric .zip backup & Markdown (.md) folder import/export",
    ],
    link: { href: "/docs/cloud-sync", label: "Self-hosted cloud sync API →" },
  },
  {
    title: "Data & privacy",
    icon: (
      <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
    items: [
      "Notes stored locally on your machine",
      "Full-fidelity .zip and plain Markdown (.md) portability",
      "Strict Content Security Policy (script-src 'self')",
      "No telemetry, no accounts, and no bundled cloud service",
      "Temporary notes never leave your device until named",
    ],
  },
];

const TECH_STACK = [
  { layer: "UI", tech: "HTML, CSS, JavaScript" },
  { layer: "Editor", tech: "Tiptap", href: "https://tiptap.dev/" },
  { layer: "Runtime", tech: "Tauri 2", href: "https://tauri.app/" },
  { layer: "Backend", tech: "Rust" },
  { layer: "Fonts", tech: "Inter, Caveat", href: "https://fonts.google.com/specimen/Inter" },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-content">
            <div className="hero-badge">
              <span className="hero-badge-dot" />
              {SITE.versionTag} — {SITE.releaseHighlight}
            </div>

            <p className="hero-tagline">{SITE.tagline}</p>
            <h1 className="hero-title">{SITE.name}</h1>
            <p className="hero-subtitle">{SITE.subtitle}</p>
            <p className="hero-description">
              A local-first desktop sticky-notes app built with Tauri and Rust.
              Each note lives in its own floating window — resize it, pin it,
              keep it always on top — while you write in a clean, Notion-style
              editor. Content is stored as Markdown, so your notes stay portable
              and under your control.
            </p>

            <div className="hero-actions">
              <a
                href={SITE.releasesLatest}
                className="btn btn-primary btn-lg"
                target="_blank"
                rel="noopener noreferrer"
              >
                Download {SITE.versionTag}
              </a>
              <Link href="/docs/install" className="btn btn-secondary btn-lg">
                Install guide
              </Link>
            </div>

            <div className="hero-meta">
              <span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                No account required
              </span>
              <span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6" />
                </svg>
                Markdown on disk
              </span>
              <span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <path d="M8 21h8M12 17v4" />
                </svg>
                Linux · Windows · macOS
              </span>
            </div>
          </div>

          <div className="hero-visual">
            <AppIcon className="hero-icon" width={200} height={200} />
            <img
              src="/assets/screenshots/note-theme-carrot-orange.png"
              alt="Carrot Orange note window"
              className="hero-note hero-note-a"
              width={160}
              height={179}
            />
            <img
              src="/assets/screenshots/note-theme-clean-dark-gray.png"
              alt="Clean Dark Gray note window"
              className="hero-note hero-note-b"
              width={160}
              height={179}
            />
            <img
              src="/assets/screenshots/note-theme-lavender-purple.png"
              alt="Lavender Purple note window"
              className="hero-note hero-note-c"
              width={160}
              height={179}
            />
          </div>
        </div>
      </section>

      <section id="features" className="section section-alt">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Features</span>
            <h2 className="section-title">Everything you need, nothing you don&apos;t</h2>
            <p className="section-subtitle">
              No vendor lock-in. Optional sync to a folder or your own server.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map((group) => (
              <article key={group.title} className="feature-card">
                <h3>
                  {group.icon}
                  {group.title}
                </h3>
                <ul className="feature-list">
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                {"link" in group && group.link ? (
                  <p className="feature-card-link">
                    <Link href={group.link.href}>{group.link.label}</Link>
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="screenshots" className="section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Screenshots</span>
            <h2 className="section-title">See it in action</h2>
            <p className="section-subtitle">
              Floating notes, a full dashboard, sync settings, and rich formatting — all on your desktop.
            </p>
          </div>

          <div className="screenshots-stack">
            <article className="screenshot-card">
              <div className="screenshot-card-text">
                <h3>Live walkthrough</h3>
                <p>
                  Instant dashboard search, Carrot logo menu with customizable toolbar pins,
                  in-note find, and theme switching.
                </p>
              </div>
              <div className="screenshot-media">
                <img
                  src="/assets/screenshots/demo.gif"
                  alt="Carrot Notes interactive demo — dashboard search, Carrot menu, in-note find, and themes"
                  className="screenshot-img"
                  style={{ width: "100%", maxWidth: "820px", borderRadius: "12px" }}
                />
              </div>
            </article>

            <div className="screenshots-pair">
              <article className="screenshot-card">
                <div className="screenshot-card-text">
                  <h3>Floating notes</h3>
                  <p>Each note is its own window. Pick a theme, resize, and keep it on your desktop.</p>
                </div>
                <div className="screenshot-notes-stack">
                  <img
                    src="/assets/screenshots/note-theme-lavender-purple.png"
                    alt=""
                    className="screenshot-img screenshot-stack-item screenshot-stack-back"
                    loading="lazy"
                  />
                  <img
                    src="/assets/screenshots/note-theme-clean-dark-gray.png"
                    alt=""
                    className="screenshot-img screenshot-stack-item screenshot-stack-mid"
                    loading="lazy"
                  />
                  <img
                    src="/assets/screenshots/note-theme-carrot-orange.png"
                    alt="Floating note windows in Carrot Orange, dark gray, and lavender themes"
                    className="screenshot-img screenshot-stack-item screenshot-stack-front"
                    loading="lazy"
                  />
                </div>
              </article>

              <article className="screenshot-card">
                <div className="screenshot-card-text">
                  <h3>Tags &amp; reminders</h3>
                  <p>Organize with #tags and attach multiple reminders per note with a custom date &amp; time picker and native notifications.</p>
                </div>
                <div className="screenshot-media">
                  <img
                    src="/assets/screenshots/note-reminders-tags.png"
                    alt="Floating note with Reminders bar and checklist"
                    className="screenshot-img"
                    loading="lazy"
                  />
                </div>
              </article>
            </div>

            <div className="screenshots-trio">
              <article className="screenshot-card">
                <div className="screenshot-card-text">
                  <h3>Dashboard</h3>
                  <p>
                    Search, preview, float, pin, and organize all your notes from one clean view.
                  </p>
                </div>
                <div className="screenshot-media">
                  <ThemeScreenshot
                    lightSrc="/assets/screenshots/dashboard-my-notes-light.png"
                    darkSrc="/assets/screenshots/dashboard-my-notes-dark.png"
                    alt="Carrot Notes dashboard — My Notes"
                    className="screenshot-img"
                  />
                </div>
              </article>

              <article className="screenshot-card">
                <div className="screenshot-card-text">
                  <h3>Sync &amp; Cloud</h3>
                  <p>
                    Unified Local Folder, Nextcloud / WebDAV, and self-hosted Cloud sync with live status
                    dots, conflict resolution, and .zip/.md import &amp; export.{" "}
                    <Link href="/docs/cloud-sync">Self-hosted cloud sync API →</Link>
                  </p>
                </div>
                <div className="screenshot-media">
                  <ThemeScreenshot
                    lightSrc="/assets/screenshots/dashboard-sync-cloud-light.png"
                    darkSrc="/assets/screenshots/dashboard-sync-cloud-dark.png"
                    alt="Dashboard — Sync and Cloud settings"
                    className="screenshot-img"
                  />
                </div>
              </article>

              <article className="screenshot-card">
                <div className="screenshot-card-text">
                  <h3>Preferences</h3>
                  <p>Appearance, global hotkey, Start on Boot, autosave, custom fonts, and note colors.</p>
                </div>
                <div className="screenshot-media">
                  <ThemeScreenshot
                    lightSrc="/assets/screenshots/dashboard-preferences-light.png"
                    darkSrc="/assets/screenshots/dashboard-preferences-dark.png"
                    alt="Dashboard — Preferences"
                    className="screenshot-img"
                  />
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Platform</span>
            <h2 className="section-title">Verified on Linux, Windows &amp; macOS</h2>
            <p className="section-subtitle">
              Built with Tauri and Rust — hardware-tested across all three desktop platforms with native installers on every release.
            </p>
          </div>

          <div className="table-scroll">
            <table className="platform-table">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th>Status</th>
                  <th>Packages</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Linux</strong></td>
                  <td className="status-primary">
                    Verified — Ubuntu/GNOME, Kubuntu/KDE, Debian, Fedora (Wayland &amp; X11)
                  </td>
                  <td>.deb, .rpm, AppImage, Flatpak</td>
                </tr>
                <tr>
                  <td><strong>Windows</strong></td>
                  <td className="status-primary">
                    Verified — Windows 10 &amp; 11 (custom Update / Repair / Uninstall installer)
                  </td>
                  <td>.exe (NSIS), .msi</td>
                </tr>
                <tr>
                  <td><strong>macOS</strong></td>
                  <td className="status-primary">
                    Verified — Apple Silicon &amp; Intel (Universal binary)
                  </td>
                  <td>Universal .dmg</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">{SITE.versionTag}</span>
            <h2 className="section-title">Get started in minutes</h2>
            <p className="section-subtitle">
              Download the latest release from GitHub — or jump to the full install guide.
            </p>
          </div>

          <div className="install-compact">
            <a
              href={SITE.releasesLatest}
              className="btn btn-primary btn-lg"
              target="_blank"
              rel="noopener noreferrer"
            >
              Download {SITE.versionTag}
            </a>
            <CodeBlock>{`sudo apt update && sudo apt install ./carrotnotes_${SITE.version}_amd64.deb`}</CodeBlock>
            <p className="install-compact-link">
              <Link href="/docs/install" className="text-link">
                Full install guide →
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Tech stack</span>
            <h2 className="section-title">Modern, lightweight stack</h2>
          </div>

          <dl className="tech-grid">
            {TECH_STACK.map((item) => (
              <div key={item.layer} className="tech-item">
                <dt>{item.layer}</dt>
                <dd>
                  {item.href ? (
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-link">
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

      <section className="section">
        <div className="container">
          <div className="cta-section">
            <img
              src="/assets/svg/carrots/carrot-color.svg"
              alt=""
              width={48}
              height={48}
              className="cta-carrot"
            />
            <h2>Ready to stick some notes?</h2>
            <p>
              Download Carrot Notes for free. No account, no cloud required —
              just floating sticky notes that work the way you do.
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
