import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/config";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release history and notable changes for Carrot Notes.",
};

export default function ChangelogPage() {
  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <header className="page-header">
        <h1>Changelog</h1>
        <p>
          All notable changes to{" "}
          <a href={SITE.github} target="_blank" rel="noopener noreferrer">
            Carrot Notes
          </a>{" "}
          are documented here. The project follows{" "}
          <a href="https://keepachangelog.com/en/1.1.0/" target="_blank" rel="noopener noreferrer">
            Keep a Changelog
          </a>{" "}
          and{" "}
          <a href="https://semver.org/spec/v2.0.0.html" target="_blank" rel="noopener noreferrer">
            Semantic Versioning
          </a>
          .
        </p>
      </header>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.4.1</h2>
          <span className="version-badge">Latest</span>
          <span className="changelog-date">December 18, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Windows Standalone Portable Mode (<code>.zip</code>)</strong> — placing{" "}
              <code>portable.txt</code> (or <code>.portable</code>) next to{" "}
              <code>carrotnotes.exe</code> stores all notes, settings, snapshots, attachments,
              Dashboard geometry, and WebView2 data inside a local <code>.\data\</code> folder
              instead of <code>%APPDATA%</code>. Automatically published as{" "}
              <code>carrotnotes_0.4.1_x64_portable.zip</code> (closes #21)
            </li>
            <li>
              <strong>Native Wayland Global Shortcuts Portal</strong> — full cross-window global
              hotkeys on GNOME 48+ / Ubuntu and KDE Plasma 6 via{" "}
              <code>org.freedesktop.portal.GlobalShortcuts</code>, plus CLI trigger flags (
              <code>--toggle-dashboard</code>, <code>--new-note</code>,{" "}
              <code>--command-palette</code>)
            </li>
            <li>
              <strong>Standalone Centered Command Palette &amp; Note <code>Ctrl+K</code></strong>{" "}
              — opens as a compact, centered floating palette (<code>440×420</code>) without
              flashing the Dashboard behind it, works inside sticky note windows, and ranks your{" "}
              <strong>last 3 used actions</strong> (<code>Recent</code>) followed by most used (
              <code>Frequent</code>)
            </li>
            <li>
              <strong>Persisted Dashboard Window Geometry</strong> — saves and restores Dashboard{" "}
              <code>(x, y)</code> position and size across restarts, tray hide/show, and standalone
              Command Palette transitions
            </li>
            <li>
              <strong>Packaging &amp; Discoverability</strong> — official macOS Homebrew Tap (
              <code>shakerbr/homebrew-tap</code>), Windows Winget manifests, Arch AUR{" "}
              <code>PKGBUILD</code>, GNOME 49 Flatpak runtime fixes, and website SEO (
              <code>robots.txt</code>, <code>sitemap.xml</code>, OpenGraph/Twitter cards)
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Fixed</h3>
          <ul>
            <li>
              <strong>Global hotkey key-repeat leak</strong> — held trigger keys (e.g.{" "}
              <code>Ctrl+Shift+Super+N</code>) no longer leak repeated characters into the Command
              Palette input
            </li>
            <li>
              <strong>Command Palette tab navigation</strong> — fixed tab ID aliases so{" "}
              <strong>Open / Toggle Dashboard</strong>, <strong>Preferences</strong>,{" "}
              <strong>Sync</strong>, and <code>#tag</code> filters always open the right tab
            </li>
            <li>
              <strong>GNOME 49 Flatpak rendering</strong> — switched to{" "}
              <code>shared-modules/libappindicator-gtk3</code>, <code>--socket=x11</code>,{" "}
              <code>WEBKIT_DISABLE_DMABUF_RENDERER=0</code>, and <code>EGL_PLATFORM=x11</code>
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.4.1`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.4.1
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.4.0</h2>
          <span className="changelog-date">December 12, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Floating Selection Formatting Toolbar</strong> — highlight text in any sticky
              note to get a glass pill toolbar (Bold, Italic, Underline, Strikethrough, Highlight,
              Inline Code, Clear Formatting), toggleable via <code>Ctrl+Shift+T</code> /{" "}
              <code>⌘⇧T</code>, the Carrot menu, or{" "}
              <strong>Preferences → Editor</strong>
            </li>
            <li>
              <strong>Rich Dashboard Note Cards</strong> — preview cards now render formatted
              Markdown, inline image thumbnails, <code>Shift/Ctrl+Enter</code> line breaks,
              editor-matched checklists, theme-matched highlights, and per-note/custom fonts
            </li>
            <li>
              <strong>Pinnable Style Toolbar Controls &amp; Shortcuts</strong> —{" "}
              <strong>Change Color</strong> (<code>Ctrl+Shift+P</code>),{" "}
              <strong>Font Styles</strong> (<code>Ctrl+Shift+F</code>), and{" "}
              <strong>Format Text</strong> (<code>Ctrl+Shift+M</code>) can be unpinned via
              right-click, moving seamlessly between the titlebar and Carrot menu
            </li>
            <li>
              <strong>Visual Documentation Hub &amp; Expanded Tests</strong> — complete visual
              guides with fresh HiDPI screenshots and walkthrough GIF, plus 27 Rust + 9 Node.js
              automated tests running in CI
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Changed &amp; Fixed</h3>
          <ul>
            <li>
              <strong>Modularized Rust Backend</strong> — split <code>lib.rs</code> (3,194 → 241
              lines) into dedicated storage, sync, windows, updater, and system modules
            </li>
            <li>
              <strong>macOS Dock &amp; Windows Touchpad Fixes</strong> — live{" "}
              <code>ActivationPolicy</code> Dock toggle on macOS, hover-focused Win32
              DirectManipulation scrolling on Windows, and first-launch SmartScreen/Gatekeeper
              install guides
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.4.0`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.4.0
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.3.4</h2>
          <span className="changelog-date">December 12, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Inline Images &amp; Attachments</strong> — paste, drag-and-drop, or pick
              images (<code>Ctrl+Shift+I</code> / <code>⌘+Shift+I</code>) with an in-note lightbox
              preview, Open Full Size system viewer, per-note bundle folders, full attachment sync
              &amp; cleanup across Local, WebDAV, and Cloud, and snapshot-aware retention
            </li>
            <li>
              <strong>Global Command Palette</strong> — press <code>Ctrl+K</code> /{" "}
              <code>⌘+K</code> (or bind to your Global Hotkey) for instant Quick Actions, window
              controls, and scoped search prefixes (<code>&gt;</code> Actions, <code>@</code>{" "}
              Titles, <code>/</code> Content, <code>#</code> Tags, <code>*</code> Pinned,{" "}
              <code>~</code> Archived)
            </li>
            <li>
              <strong>Local Auto-Save Backup Snapshots</strong> — rolling local backups with
              configurable auto-save switches, intervals, retention cap, and 1-click rollback
            </li>
            <li>
              <strong>Inline Code &amp; Fenced Code Blocks</strong> — added{" "}
              <code>Ctrl+E</code> inline code, <code>Ctrl+Alt+C</code> code blocks, and smart{" "}
              <code>```</code> paste conversion
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Changed &amp; Fixed</h3>
          <ul>
            <li>
              <strong>Custom Windows NSIS Installer</strong> — interactive Update / Repair /
              Uninstall maintenance flow when reinstalling over an existing version
            </li>
            <li>
              <strong>Unified scrollbars &amp; pointer-aware scrolling</strong> — consistent custom
              scrollbars across modals and popovers, plus <code>Shift+Enter</code> caret blink &amp;
              auto-scroll polish
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.3.4`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.3.4
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.3.3</h2>
          <span className="changelog-date">December 12, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Roll-Up / Shade mode</strong> — double-click a sticky note header to collapse
              it into a compact strip while preserving its expanded height
            </li>
            <li>
              <strong>Clickable URLs &amp; Checklist Progress Bar</strong> —{" "}
              <code>Ctrl+Click</code> / <code>⌘+Click</code> links in notes, live checklist
              completion bar with one-click Clear completed, dedicated Archive view, and Keyboard
              Shortcuts cheat sheet (<code>?</code>)
            </li>
            <li>
              <strong>Cross-Platform In-App Updater &amp; Tray Controls</strong> — native download
              &amp; install for Windows, Linux (<code>.deb</code>, <code>.rpm</code>,{" "}
              <code>AppImage</code>), and macOS (<code>.dmg</code>), Start Minimized to Tray modes,
              and live Show Windows in Taskbar toggle
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Fixed</h3>
          <ul>
            <li>
              <strong>Start on Boot across Windows, Linux &amp; macOS</strong> — switched Windows to
              per-user <code>HKCU</code> autostart with automatic path refresh on installer switches
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.3.3`}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.3.3
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.3.2</h2>
          <span className="changelog-date">December 12, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Fixed</h3>
          <ul>
            <li>
              <strong>Windows WebView2 deadlock</strong> — made <code>open_note_window</code> and{" "}
              <code>close_note_window</code> async and moved tray note spawning off the main UI
              thread so opening notes on Windows never freezes the message loop (fixing note
              opening, window close, and tray quit)
            </li>
            <li>
              <strong>Windows tray left-click</strong> — filtered tray clicks to{" "}
              <code>MouseButtonState::Up</code> so left-clicking the tray icon toggles the
              dashboard cleanly once
            </li>
            <li>
              <strong>Linux Dashboard Always on Top on first open</strong> — pulsed GTK{" "}
              <code>set_keep_above</code> after initial window mapping and re-applied Always on Top
              on startup and tray reopen so it works immediately without toggling off/on
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.3.2`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.3.2
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.3.1</h2>
          <span className="changelog-date">December 12, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Native Sync Directory Picker</strong> — click <strong>Browse</strong> in
              Sync &amp; Cloud → Local Folder to pick a sync folder with your OS file dialog
            </li>
            <li>
              <strong>Platform-Aware Shortcuts &amp; Paths</strong> — global shortcut modifier
              pills, recorder labels, tooltips, and example paths automatically adapt to{" "}
              <code>Win</code> on Windows, <code>Cmd</code> / <code>Option</code> on macOS, and{" "}
              <code>Super</code> / <code>Alt</code> on Linux
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Fixed</h3>
          <ul>
            <li>
              <strong>Installed release bundle &amp; CSP</strong> — pre-bundled Dashboard and Note
              scripts via <code>esbuild</code> (eliminating ES module <code>DOMContentLoaded</code>{" "}
              and custom-protocol races) and moved <code>note.html</code> inline styles to CSS so
              strict CSP never blocks note windows in installed builds
            </li>
            <li>
              <strong>Windows frameless window border</strong> — disabled native DWM shadow on
              Windows transparent windows so rounded corners render cleanly without a rectangular
              outer border
            </li>
            <li>
              <strong>Dashboard Always on Top</strong> — routes through the cross-platform Rust
              handler for reliable behavior across Windows, macOS, and Linux
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.3.1`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.3.1
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.3.0</h2>
          <span className="changelog-date">December 11, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Tags &amp; Tag Filter Bar</strong> — organize notes with custom tags and
              filter them in one click from the Dashboard
            </li>
            <li>
              <strong>Multiple Per-Note Reminders</strong> — schedule multiple reminders per note
              with a single-piece Date &amp; Time popover and native desktop notifications
            </li>
            <li>
              <strong>Nextcloud / WebDAV Sync</strong> — native Rust WebDAV client with
              auto-tested 3-state status indicators across Local Folder, WebDAV, and Cloud Server
            </li>
            <li>
              <strong>Two-Way Sync &amp; Conflict Resolution</strong> — side-by-side modal to keep
              local, keep remote, or keep both copies when notes diverge
            </li>
            <li>
              <strong>Self-Hosted Sync Server</strong> — zero-dependency Node.js server with
              Dockerfile and Docker Compose in <code>sync-server/</code>
            </li>
            <li>
              <strong>Symmetric Backup &amp; Portability</strong> — export and import{" "}
              <code>.zip</code> archives or Markdown (<code>.md</code>) folders with YAML
              frontmatter
            </li>
            <li>
              <strong>Custom Context Menus &amp; Dashboard Always on Top</strong> — themed
              right-click menus across notes and dashboard, plus a Dashboard Always-on-Top toggle
            </li>
            <li>
              <strong>Cross-Platform Releases</strong> — Windows (<code>.exe</code>,{" "}
              <code>.msi</code>), macOS Universal (<code>.dmg</code>), Linux (<code>.deb</code>,{" "}
              <code>.rpm</code>, <code>AppImage</code>), and Flatpak manifest
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Security &amp; Architecture</h3>
          <ul>
            <li>
              Enforced strict Content Security Policy (<code>script-src &apos;self&apos;</code>),
              removed all inline event handlers, and split frontend JS into focused modules
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.3.0`}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.3.0
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.2.1</h2>
          <span className="changelog-date">December 11, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Text Highlighting</strong> — highlight text with <code>Ctrl+Shift+H</code> /{" "}
              <code>⌘⇧H</code> or <code>==text==</code> Markdown syntax
            </li>
            <li>
              <strong>Streaming Update Progress</strong> — live download progress bar with
              percentage and MB readout in the update banner and About tab
            </li>
            <li>
              <strong>Close Note in Carrot Menu</strong> — close any note from the Carrot menu or
              with <code>Ctrl+W</code> / <code>⌘W</code>
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Improved</h3>
          <ul>
            <li>
              Full color-scheme coverage across dropdown menus, find bar, search highlights, and
              text highlights (including custom hex themes)
            </li>
            <li>
              Cleaner Carrot menu pin icons — solid accent when pinned, outlined when unpinned
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.2.1`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.2.1
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.2.0</h2>
          <span className="changelog-date">December 11, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <strong>Full-text Dashboard Search</strong> — instant multi-word filtering across note
              titles and body content with highlighted matches (<code>Ctrl+F</code> / <code>⌘F</code>)
            </li>
            <li>
              <strong>In-Note Find</strong> — search inside any open note with ProseMirror match
              highlighting, live <code>1/N</code> counter, and <code>Enter</code> /{" "}
              <code>Shift+Enter</code> navigation
            </li>
            <li>
              <strong>Custom Global Hotkey</strong> — record a system-wide shortcut in Preferences
              (including clickable <code>Ctrl</code>, <code>Alt</code>, <code>Shift</code>,{" "}
              <code>Super</code> modifier pills) to create a new note or toggle the dashboard
            </li>
            <li>
              <strong>Carrot Note Menu &amp; Pin-to-Toolbar</strong> — click the Carrot logo in any
              note header for quick actions (Open Dashboard, Find, Save, Read-Only, Always on Top),
              OS-aware shortcut hints, and aligned pin toggles
            </li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Improved</h3>
          <ul>
            <li>
              Dashboard library stats pills, section count badges, cleaner pinned-only layout, and
              polished empty states
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.2.0`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.2.0
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.1.2</h2>
          <span className="changelog-date">December 11, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>Single-instance guard — no more duplicate tray icons on relaunch</li>
            <li>Start on Boot toggle in Preferences (cross-platform)</li>
            <li>In-app Auto-Updater with desktop notifications, update banner, and one-click install</li>
            <li>Redesigned About tab with live version, shortcuts, links, and data folder copy</li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Fixed</h3>
          <ul>
            <li>Tray-opened notes now restore saved position, size, and always-on-top state immediately</li>
            <li>Opening dashboard or notes from the tray raises them cleanly on the current workspace with no spurious notification</li>
            <li>Eliminated outer transparent gutter / Blur My Shell halo and WebKitGTK rendering artifacts</li>
            <li>Hardened dashboard XSS escaping, enabled CSP, and added cloud sync HTTP timeouts</li>
          </ul>
        </div>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.1.1</h2>
          <span className="changelog-date">June 20, 2026</span>
        </div>

        <div className="changelog-section">
          <h3>Fixed</h3>
          <ul>
            <li>
              Bundled Inter and Caveat fonts — handwriting and UI fonts work without system fonts
            </li>
            <li>Dashboard minimum width increased to 480px</li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Added</h3>
          <ul>
            <li>
              <Link href="/docs/cloud-sync">Cloud sync API documentation</Link> for self-hosted servers
            </li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.1.1`}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.1.1
          </a>
        </p>
      </article>

      <article className="changelog-entry">
        <div className="changelog-version">
          <h2>0.1.0</h2>
          <span className="changelog-date">June 20, 2026</span>
        </div>
        <p style={{ color: "var(--text-muted)", marginBottom: "1.5rem" }}>
          <strong>First public release</strong> — floating sticky notes for Linux with
          rich editing, local-first storage, and optional sync.
        </p>

        <div className="changelog-section">
          <h3>Notes & editor</h3>
          <ul>
            <li>Floating sticky note windows — frameless UI, drag, resize, always-on-top</li>
            <li>Notion-style WYSIWYG editor (Tiptap) with Markdown on disk</li>
            <li>Rich formatting: bold, italic, underline, strikethrough</li>
            <li>Bullet lists, numbered lists, and interactive checklists</li>
            <li>Keyboard shortcuts for formatting and save</li>
            <li>Per-note themes, custom colors, fonts, and font sizes</li>
            <li>Temporary notes — excluded from sync until renamed</li>
            <li>Autosave and manual save with unsaved indicators</li>
            <li>Read-only mode — global, default-on-new, and per-note lock</li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Dashboard & desktop</h3>
          <ul>
            <li>Dashboard to create, preview, float, pin, rename, duplicate, and delete notes</li>
            <li>System / Light / Dark appearance</li>
            <li>System tray with pinned and recent notes</li>
            <li>Note windows in the dock / taskbar (Linux)</li>
            <li>Window position and size persistence</li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Sync & backup</h3>
          <ul>
            <li>Local folder sync — JSON backup + individual .md files</li>
            <li>Self-hosted cloud sync — HTTP POST with Bearer token</li>
            <li>Sync triggers: manual, on save, or scheduled</li>
            <li>Deleted notes archived to deleted/ folder on sync</li>
            <li>Restore from sync — local folder and cloud sources</li>
            <li>Danger zone for sync cleanup with typed confirmation</li>
          </ul>
        </div>

        <div className="changelog-section">
          <h3>Linux & packaging</h3>
          <ul>
            <li>.deb, AppImage, and .rpm bundle targets</li>
            <li>GNOME Wayland always-on-top via XWayland — no shell extension required</li>
            <li>Smooth note window open without flash</li>
            <li>Soft window shadows on transparent frames</li>
          </ul>
        </div>

        <p style={{ marginTop: "1.5rem" }}>
          <a
            href={`${SITE.releases}/tag/v0.1.0`}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download v0.1.0
          </a>
        </p>
      </article>

      <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
        <Link href="/">← Back to home</Link>
      </p>
    </div>
  );
}
