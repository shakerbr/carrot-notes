# Changelog

All notable changes to [Carrot Notes](https://github.com/shakerbr/carrot-notes) are documented in this file.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.4.1] — 2026-12-18

### Added

- **Windows Standalone Portable Mode (`.zip`)** — placing a `portable.txt` (or `.portable`) marker next to `carrotnotes.exe` stores all notes, settings, snapshots, inline attachments, Dashboard geometry, and Windows WebView2 cache inside a local `data/` folder instead of `%APPDATA%` / `%LOCALAPPDATA%`; GitHub Releases now automatically bundle `carrotnotes_<version>_x64_portable.zip` (closes #21)
- **Native Wayland Global Shortcuts Portal (`org.freedesktop.portal.GlobalShortcuts`)** — global hotkeys now work across every Wayland and X11 window on GNOME 48+ / Ubuntu and KDE Plasma 6 without XWayland grab restrictions, alongside CLI trigger flags (`--toggle-dashboard` / `--toggle`, `--new-note`, `--command-palette` / `--palette`) for custom compositor shortcuts on any Linux DE/WM
- **Standalone Centered Command Palette & Note Window `Ctrl+K`** — triggering the Command Palette via global hotkey or `Ctrl+K` (`⌘+K`) inside any sticky note window now opens a compact, centered floating palette (`440×420`) without revealing the full Dashboard behind it, with smart **Open / Toggle Dashboard** and **Close / Hide Dashboard to Tray** actions pinned near the top
- **Recency & Frequency Command Palette Ranking** — default Command Palette actions now rank your **last 3 used actions** first (`Recent`), followed by **most frequently used** actions (`Frequent`), persisted across restarts (covered by expanded JS unit tests — 10 tests)
- **Persisted Dashboard Window Geometry** — the Dashboard's `(x, y)` position and `(width, height)` size are now saved to `dashboard_geometry.json` and restored reliably across restarts, tray hide/show, and standalone Command Palette switches
- **Cross-Platform Distribution Packaging** — added official macOS **Homebrew Tap** (`shakerbr/homebrew-tap`), Windows **Winget** manifests (`packaging/winget/`), Arch Linux **AUR** `PKGBUILD` (`packaging/aur/`), updated Flathub manifest (`io.github.shakerbr.CarrotNotes` with `flathub/shared-modules` `libappindicator-gtk3`), and website SEO (`robots.txt`, `sitemap.xml`, OpenGraph/Twitter social cards)

### Fixed

- **Global hotkey key-repeat leak into Command Palette** — opening the Command Palette with a held global hotkey (e.g. `Ctrl+Shift+Super+N`) no longer leaks repeated trigger characters (`nnnnn...`) into the search input
- **Command Palette Dashboard tab navigation** — fixed `switchTab` tab ID resolution (`notes` → `tab-notes`, `settings` → `tab-preferences`, `sync` → `tab-sync`, `about` → `tab-about`) so **Open / Toggle Dashboard**, **Go to Preferences**, and `#tag` filters always land on the right tab

---

## [0.4.0] — 2026-12-12

### Added

- **Floating Selection Formatting Toolbar** — selecting text inside any sticky note reveals a compact glassmorphic pill toolbar (**Bold**, **Italic**, **Underline**, **Strikethrough**, **Highlight**, **Inline Code**, **Clear Formatting**) positioned above the selection, toggleable via **Preferences → Note Behavior & Features → Editor → Floating Selection Toolbar**, the Carrot menu, or `Ctrl+Shift+T` (`⌘⇧T`)
- **Rich Dashboard Note Cards** — dashboard preview cards now render full markdown formatting, inline image thumbnails, `Ctrl+Enter` / `Shift+Enter` line breaks, custom editor-matched checklists, theme-matched highlights/markers, and each note's actual font family (including custom fonts)
- **Pinnable Style Toolbar Controls & Shortcuts** — **Change Color** (`Ctrl+Shift+P`), **Font Styles** (`Ctrl+Shift+F`), and **Format Text** (`Ctrl+Shift+M`) can now be unpinned from the note titlebar via right-click (hiding from the Carrot menu when pinned and appearing in the Carrot menu when unpinned)
- **Complete Visual Documentation Hub & Repository Health** — built full interactive guides (`Quick Start`, `Editor & Images`, `Command Palette & Shortcuts`, `Snapshots & Backups`, `Sync & Cloud`, `Install & First Launch`, and `FAQ`) powered by fresh HiDPI screenshots and `demo.gif`, plus GitHub Issue/PR templates, Dependabot, `SECURITY.md`, `CODE_OF_CONDUCT.md`, and `.editorconfig`
- **Frontend Node.js unit test suite (`npm run test:js`)** — added `scripts/tests/frontend-utils.test.mjs` covering color contrast/blending utilities, command palette fuzzy scoring & scope parsing, remote sync conflict reconciliation, and markdown preview preprocessing, wired into GitHub Actions CI alongside expanded Rust unit tests (27 Rust + 9 JS tests)
- **First-launch documentation for Windows & macOS** — documented Windows SmartScreen ("More info → Run anyway") and macOS Gatekeeper ("Open Anyway" / `xattr -cr /Applications/carrotnotes.app`) in `README.md` and the website Install Guide

### Changed

- **Modularized Rust backend** — split the monolithic `src-tauri/src/lib.rs` (3,194 lines → 241 lines) into dedicated `storage.rs`, `sync.rs`, `windows.rs`, `updater.rs`, and `system.rs` modules alongside existing `attachments.rs`, `portability.rs`, `snapshots.rs`, `webdav.rs`, and `linux_windowing.rs`
- **Website UI polish** — removed ambient and button/card glows for a cleaner flat-elevated aesthetic, consolidated the duplicate header download CTA, improved light-mode badge contrast, and updated the Platform table to reflect verified Linux, Windows, and macOS builds

### Fixed

- **macOS Dock visibility toggle** — "Show Windows in Taskbar" now switches `tauri::ActivationPolicy` between `Accessory` and `Regular` on macOS (at startup and live when toggled) so the Dock icon hides/shows properly
- **Windows Precision Touchpad scrolling** — pointer-scroll now silently focuses the hovered scrollable container (with capture-phase `wheel` fallback and immediate focus on tab switch) so Win32 DirectManipulation never stays stuck on a clicked header or tab button

---

## [0.3.4] — 2026-12-12

### Added

- **Inline images & attachments (Per-Note Bundle Folders)** — paste (`Ctrl+V` / `⌘+V`, including copied image files from OS file managers), drag-and-drop, or pick via **Formatting → Insert Image** (`Ctrl+Shift+I` / `⌘+Shift+I`); includes an in-note **Image Preview Lightbox** with **Open Full Size** in the system viewer, hover remove button, per-note `<Title>__<id>/note.md` bundle folders across local sync and exports, full attachment sync & stale-image cleanup across **Local Sync, WebDAV, and Cloud Server**, and **snapshot-aware local retention** so restoring an older snapshot keeps its images intact
- **Global Quick-Search / Command Palette** — press `Ctrl+K` / `⌘+K` in the dashboard (or assign **Open Command Palette (Quick Search)** to your Global Hotkey in Preferences) with Quick Actions first, full window/app actions (Open/Hide Dashboard, Bring Open Notes to Front, Open/Close All Notes, Sync All, Theme & Read-Only toggles, Restart, Quit), and optional scope prefixes / clickable filter chips (`>` Actions, `@` Titles, `/` Content snippets, `#` Tags, `*` Pinned, `~` Archived)
- **Local Auto-Save Backup Snapshots** — rolling local backups of `notes.json` with configurable automation switches (**Auto-save snapshots**, **Snapshot before deleting a note**), interval selector (`5 min` up to `1 week`), `Keep Max` cap, scrollable history list, and 1-click rollback (saving a pre-restore safety snapshot first)
- **Inline Code & Fenced Code Blocks** — added **Inline Code** (`Ctrl+E`) and **Code Block** (`Ctrl+Alt+C`) to the Formatting menu, right-click menu, keyboard shortcuts modal, and paste handler (pasting `` ```lang\n...\n``` `` auto-converts into a styled code block)

### Changed

- **Custom Windows NSIS installer maintenance flow** — added a custom NSIS template (`src-tauri/nsis/installer.nsi`) showing clear **Update / Repair / Uninstall** options when Carrot Notes is already installed (and exiting cleanly when Uninstall is chosen), plus `/P /UPDATE` passive in-place updates when triggered from the in-app updater

### Fixed

- **Windows touchpad two-finger scroll following pointer position** — added a pointer-aware wheel router so two-finger scrolling always scrolls the scrollable container under the cursor (Preferences, Archive, Keyboard Shortcuts modal, Carrot logo menu, dropdowns) even when WebView2 dispatches wheel events to the last-clicked header/tab button
- **Unified custom scrollbars across the app** — matched custom inset pill scrollbars across Keyboard Shortcuts modal, custom `<select>` dropdown menus, Local Snapshots, Restore/Conflict lists, and note reminder popovers
- **`Shift+Enter` / `Ctrl+Enter` line break cursor & auto-scroll** — replaced TipTap's nested `setHardBreak()` chain with a single atomic ProseMirror transaction + `scrollIntoView`, immediate browser caret blink reset, and viewport check so the caret appears solid immediately and scrolls into view just like `Enter`

---

## [0.3.3] — 2026-12-12

### Added

- **Roll-Up / Shade mode** on floating notes — double-click a note's header or use the Carrot (logo) menu (pinnable to the titlebar) to roll a note up into a compact header strip while preserving its expanded height, with a global enable/disable toggle in Preferences
- **Clickable URLs inside notes** — `Ctrl+Click` / `⌘+Click` (or single-click in Read-Only mode) any link or plain-text URL to open it in your default browser, with a floating hover hint pill
- **Checklist progress bar & Clear completed** — floating notes with checklists show a live completion bar (`done/total`) and a one-click **Clear completed** action, with global enable/disable, default-for-new-notes preference, and per-note Carrot menu toggle
- **Dedicated Archive view & actions** — archive/unarchive notes from note cards, right-click menu, or the Carrot (logo) menu, with a dedicated **Archive** view toggle in the dashboard stats bar, plus **Show Archive in Note Menu** and conditional **Close Note When Archived** preferences
- **Keyboard Shortcuts cheat sheet** — click the `?` header button or press `?` in the dashboard for a platform-aware shortcuts reference modal
- **Start Minimized to Tray** with 3-way target selector (`Dashboard` | `Notes` | `Both`) — choose whether startup minimizes the dashboard, keeps previously open note windows closed, or starts completely silent in the tray
- **Default Always on Top** preference — automatically pin newly created notes Always on Top
- **Show Windows in Taskbar** toggle in Preferences — hide dashboard and note windows from the taskbar/pager, applied live to all already-open windows without restarting (including Linux GTK/XWayland live remap)
- **Cross-platform in-app updater** — added native in-app download + install with live progress bar for **Windows** (`.exe` NSIS preferred over `.msi`, launches installer & exits cleanly), **Linux `.rpm`** (Fedora/openSUSE via `dnf`/`zypper`/`rpm` + relaunch), and **macOS** (`.dmg` download + Finder mount), alongside existing `.deb` and `AppImage` support
- **Installer icons across all targets** — included `64x64` & `512x512` PNGs in `bundle.icon` and explicit `bundle.windows.nsis.installerIcon` (`icons/icon.ico`) so Windows NSIS/MSI, macOS DMG, and Linux `.deb`/`.rpm`/`AppImage` all carry crisp Carrot Notes icons

### Changed

- **Redesigned Preferences page** — organized into clean cards with a top quick-filter pill bar (`All | General | Notes | Defaults | Fonts | Colors`), sub-group separators under **Note Behavior & Features**, compact rows, and a refined **Global Hotkey** configuration panel
- **Reorganized Carrot (logo) menu** — grouped into 4 clean sections (**Actions**, **Organize**, **View & Window**, **Lifecycle**) with accent-highlighted active icons, contextual hints (`Close`, `Strict`, `Dbl-Click`), and a scroll height guard for compact notes
- **Synced note card & context menu icons** — replaced the Float Note checkbox icon with matching pop-out / close-window icons across cards and context menus
- **UI polish & motion** — removed glow effects and button hover-raise jumps, fixed hover-in/hover-out symmetry and icon transition sync across dashboard tabs, buttons, and note menus

### Fixed

- **Start on Boot across Windows, Linux, and macOS** — switched Windows registration to `CurrentUser` (`HKCU\...\Run`, avoiding elevated-installer `HKLM` traps) with `\\?\` verbatim path stripping, added automatic startup path refresh in release builds so switching installers (MSI ↔ NSIS, moved AppImage, or relocated `.app`) never leaves a stale boot path, guarded debug/dev builds from overwriting OS autostart entries, and surfaced errors in Preferences instead of failing silently
- Note windows persist changes against the on-disk notes file instead of stale in-window copies (PR #3)
- Live taskbar visibility toggle on Linux XWayland/GTK now updates already-mapped windows immediately while preserving window position and Always-on-Top state

---

## [0.3.2] — 2026-12-12

### Fixed

- **Windows WebView2 deadlock on note window open** — converted `open_note_window` and `close_note_window` to `async` Tauri commands and spawned tray note opens off the main UI thread so `WebviewWindowBuilder::build()` never deadlocks the Windows message loop (which previously froze note opening, window close, and tray quit on Windows)
- **Windows tray icon double-toggle** — filtered tray left-click handling to `MouseButtonState::Up` so clicking the system tray icon toggles the dashboard once instead of twice
- **Linux Dashboard Always on Top on first open** — pulsed GTK `set_keep_above(false -> true)` after window mapping and re-applied `dashboardAlwaysOnTop` on startup and tray reopen so Always on Top works immediately without toggling off/on

---

## [0.3.1] — 2026-12-12

### Added

- **Native Sync Directory Picker** — added a **Browse** button next to the Local Sync Directory input powered by the native OS folder dialog (`pick_sync_directory`)
- **Platform-Aware Shortcuts & Paths** — added `get_platform_info` and `src/js/shared/platform.js` so modifier pills, shortcut recorder labels, tooltips, and example paths automatically show `Win` on Windows, `Cmd`/`Option` on macOS, and `Super`/`Alt` on Linux

### Fixed

- **Installed release bundle & CSP** — pre-bundled `dashboard.js` and `note.js` into IIFE bundles via `esbuild` (`scripts/build-vendor.mjs`) with `document.readyState` guards, and moved `note.html`'s inline `<style>` into `src/css/note.css` so Tauri's strict CSP never injects style nonces or breaks installed builds
- **Windows frameless window border** — disabled native DWM shadow on transparent Windows windows (`tauri.conf.json` + `open_note_window`) so rounded corners render cleanly without a rectangular outer border
- **Dashboard Always on Top** — routes through the cross-platform Rust `set_always_on_top` command for consistent behavior across Windows, macOS, and Linux

---

## [0.3.0] — 2026-12-11

### Added

- **Tags & Tag Filtering** — add `#tags` per note via a collapsible Tags bar with autocomplete; filter notes in the Dashboard with one-click tag pills
- **Multi-Reminders & Custom Date/Time Picker** — attach multiple reminders per note with an on-demand Reminders bar, overdue strikethrough + clear button, unified custom calendar + time picker popover, and native desktop notifications (Linux, macOS, Windows)
- **Symmetric Import & Export** — full-fidelity `.zip` backup export & import (JSON + Markdown) alongside plain Markdown (`.md`) folder export & import
- **Native Nextcloud / WebDAV Sync** — built-in Rust WebDAV provider (`PROPFIND` / `GET` / `MKCOL` / `PUT` / `DELETE`) with two-way sync, Restore from Sync, and Danger Zone support
- **Sync Conflict Resolution UI** — side-by-side comparison modal when local and remote notes diverge, letting you **Keep Local**, **Keep Remote**, or **Keep Both**
- **Self-Hosted Sync Server + Docker Compose (`sync-server/`)** — lightweight zero-dependency Node.js companion server with Bearer token auth, atomic writes, and `deleted/` archiving
- **Custom Right-Click Context Menus** — themed context menus for both floating notes and the Dashboard
- **Dashboard Always on Top** — toggle Always on Top directly from the Dashboard header
- **Cross-Platform Packaging** — GitHub Actions release matrix for Linux (`.deb`, `.rpm`, AppImage), Windows (`.msi`, `.exe`), and macOS (Universal `.dmg`), plus a Linux Flatpak manifest (`packaging/flatpak/`)

### Improved

- **Redesigned Sync & Cloud Tab** — unified 3-way segmented Sync Destinations card (`Local Folder | WebDAV | Cloud Server`) with live startup auto-test status dots (green / yellow / red), consistent Test + Sync actions, disabled-source graying in dropdowns, and a collapsible Danger Zone
- **Security & Architecture Hardening** — enforced strict Content Security Policy (`script-src 'self'`, zero inline event handlers), modularized frontend into focused ES modules, and added [Wayland & Linux windowing docs](docs/WAYLAND.md)

---

## [0.2.1] — 2026-12-11

### Added

- **Text Highlighting (`Ctrl+Shift+H` / `⌘⇧H`)** — highlight text in notes with native `==text==` Markdown persistence, Format menu toggle, and active-format pill
- **Streaming Update Progress** — live download progress bar with percentage and MB readout in both the Dashboard update banner and About tab
- **Close Note in Carrot Menu** — close the active note window directly from the Carrot logo menu or with `Ctrl+W` / `⌘W`
- **Automated CI & Release Pipeline** — GitHub Actions workflows for lint/tests/website build on push/PR and automated Linux `.deb`/`.rpm`/`.AppImage` builds + website sync on `v*.*.*` tags

### Improved

- **Full Color-Scheme Coverage** — built-in themes and custom hex colors now apply seamlessly across all dropdowns (Carrot, Color, Font, Format), find bar inputs, search match highlights, and text highlights (including luminance-aware dark custom themes)
- **Cleaner Carrot Menu Pin Icons** — pinned tools use solid theme-accent pin icons and unpinned tools use outlined icons with no surrounding box
- **Refreshed Website & Docs** — updated feature highlights, install metadata, and README to cover all v0.2 capabilities

---

## [0.2.0] — 2026-12-11

### Added

- **Full-text Dashboard Search** — instant multi-word filtering across note titles and body content with highlighted matches (`Ctrl+F` / `⌘F` to focus, `Esc` to clear)
- **In-Note Find (`Ctrl+F` / `⌘F`)** — search inside any open note with ProseMirror match highlighting (active + passive highlights across formatted text), live `1/N` match counter, and `Enter` / `Shift+Enter` navigation
- **Custom Global Hotkey** — configure a system-wide shortcut in Preferences to create a new note or toggle the dashboard, with an interactive key recorder and clickable modifier pills (`Ctrl`, `Alt`, `Shift`, `Super`)
- **Carrot Note Menu & Pin-to-Toolbar** — click the Carrot logo in any note header to open a quick menu with **Open Dashboard**, **Find in Note**, **Save**, **Read-Only**, and **Always on Top**, OS-aware shortcut hints, and aligned pin toggles to customize which tools sit on the toolbar

### Improved

- **Dashboard stats & empty states** — live library counters (`notes`, `floating`, `pinned`, or `N of M matches`), section count badges, cleaner pinned-only layout, and polished empty states

---

## [0.1.2] — 2026-12-11

### Added

- **Single-instance guard** — relaunching Carrot Notes focuses the existing dashboard instead of creating duplicate tray icons
- **Start on Boot** toggle in Preferences (cross-platform via `tauri-plugin-autostart`)
- **In-app Auto-Updater** — checks GitHub Releases when online, notifies via desktop notification + in-app banner, and updates `.deb` / AppImage directly from the app
- **Redesigned About tab** — live version badge, quick links, keyboard shortcuts reference, data folder path with copy button, and manual update check
- Rust unit test suite for sync, restore, filename sanitization, and semver comparison

### Fixed

- Notes opened from the system tray now restore saved `(x, y)` position, size, and always-on-top state immediately
- Opening the dashboard or notes from the tray raises them cleanly on the **current workspace** at the same position without GNOME's "Window is ready" notification
- Removed 10px transparent outer gutter and XWayland `drop-shadow` filter that caused Blur My Shell halos and WebKitGTK compositing artifacts
- Fixed XSS escaping on dashboard preview cards, enabled local-only CSP, and added 15s HTTP timeouts on cloud sync requests
- Cross-platform polish: `Cmd+S` save shortcut on macOS, `~\` path expansion on Windows, standalone Linux windowing with zero GNOME Shell extensions
- README install notes: run `apt update` before `.deb` install when dependencies are missing

---

## [0.1.1] — 2026-06-20

### Fixed

- Dashboard minimum width increased by 20px (480px) to prevent cramped layout
- Bundled Inter and Caveat fonts ship with the app — handwriting and UI fonts work on distros without system fonts installed

### Added

- [Cloud sync API documentation](docs/CLOUD-SYNC.md) for self-hosted servers

---

## [0.1.0] — 2026-06-20

<p align="left">
  <a href="https://github.com/shakerbr/carrot-notes/releases/tag/v0.1.0">
    <img src="https://img.shields.io/badge/Release-v0.1.0-F06E10?style=flat-square" alt="v0.1.0">
  </a>
</p>

**First public release** — floating sticky notes for Linux with rich editing, local-first storage, and optional sync.

### Notes & editor

- Floating sticky note windows — frameless UI, drag, resize, always-on-top
- Notion-style WYSIWYG editor ([Tiptap](https://tiptap.dev/)) with Markdown on disk
- Rich formatting: bold, italic, underline, strikethrough
- Bullet lists, numbered lists, and interactive checklists
- Keyboard shortcuts for formatting and save
- Per-note themes, custom colors, fonts, and font sizes
- Temporary notes — excluded from sync until renamed
- Autosave and manual save with unsaved indicators
- Read-only mode — global, default-on-new, and per-note lock

### Dashboard & desktop

- Dashboard to create, preview, float, pin, rename, duplicate, and delete notes
- System / Light / Dark appearance
- System tray with pinned and recent notes
- Note windows in the dock / taskbar (Linux)
- Window position and size persistence

### Sync & backup

- Local folder sync — JSON backup + individual `.md` files
- Self-hosted cloud sync — HTTP POST with Bearer token
- Sync triggers: manual, on save, or scheduled
- Deleted notes archived to `deleted/` folder on sync
- Restore from sync — local folder and cloud sources
- Danger zone for sync cleanup with typed confirmation

### Linux & packaging

- `.deb`, AppImage, and `.rpm` bundle targets
- GNOME Wayland always-on-top via XWayland — no shell extension required
- Smooth note window open without flash
- Soft window shadows on transparent frames

---

[Unreleased]: https://github.com/shakerbr/carrot-notes/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/shakerbr/carrot-notes/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/shakerbr/carrot-notes/releases/tag/v0.2.1
[0.2.0]: https://github.com/shakerbr/carrot-notes/releases/tag/v0.2.0
[0.1.2]: https://github.com/shakerbr/carrot-notes/releases/tag/v0.1.2
[0.1.1]: https://github.com/shakerbr/carrot-notes/releases/tag/v0.1.1
[0.1.0]: https://github.com/shakerbr/carrot-notes/releases/tag/v0.1.0
