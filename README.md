<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/svg/carrot-app-icon/carrot-app-icon-dark.svg">
    <img src="docs/svg/carrot-app-icon/carrot-app-icon-light.svg" width="128" height="128" alt="Carrot Notes">
  </picture>
</p>

<h1 align="center">Carrot Notes</h1>

<p align="center">
  <strong>Lightweight floating sticky notes for Linux, Windows, and macOS.</strong><br>
  Rich editing · Tags &amp; reminders · Local-first &amp; WebDAV sync
</p>

<p align="center">
  <a href="https://github.com/shakerbr/carrot-notes/releases"><img src="https://img.shields.io/github/v/release/shakerbr/carrot-notes?style=flat-square&color=F06E10" alt="Release"></a>
  <a href="https://github.com/shakerbr/carrot-notes/stargazers"><img src="https://img.shields.io/github/stars/shakerbr/carrot-notes?style=flat-square&color=F06E10" alt="GitHub Stars"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-F06E10?style=flat-square" alt="License"></a>
  <a href="#platform-support"><img src="https://img.shields.io/badge/Platform-Linux%20%7C%20Windows%20%7C%20macOS-2ea043?style=flat-square" alt="Platform"></a>
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Built%20with-Tauri%202-24C8DB?style=flat-square" alt="Tauri"></a>
</p>

<p align="center">
  <a href="https://carrot-notes.spidrahub.com"><strong>Website &amp; Live Demo</strong></a>
  ·
  <a href="https://carrot-notes.spidrahub.com/docs"><strong>Docs &amp; FAQ</strong></a>
  ·
  <a href="https://github.com/shakerbr/carrot-notes/releases"><strong>Download</strong></a>
  ·
  <a href="#install"><strong>Install</strong></a>
  ·
  <a href="#screenshots"><strong>Screenshots</strong></a>
  ·
  <a href="CHANGELOG.md"><strong>Changelog</strong></a>
  ·
  <a href="CONTRIBUTING.md"><strong>Contributing</strong></a>
</p>

---

## Overview

Carrot Notes is a **local-first desktop sticky-notes app** built with [Tauri](https://tauri.app/) and Rust. Each note lives in its own floating window — resize it, pin it, keep it always on top — while you write in a clean, Notion-style editor. Under the hood, content is stored as **Markdown**, so your notes stay portable and under your control.

No account required. No vendor lock-in. Optional sync to a folder or your own server.

---

## Screenshots

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/demo-dark.gif">
    <img src="docs/screenshots/demo.gif" width="760" alt="Carrot Notes demo — instant search, Carrot menu, in-note find, and themes">
  </picture>
</p>

### Dashboard

Manage all your notes from one place — create, float, archive, pin, and preview at a glance.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-my-notes-dark.png">
    <img src="docs/screenshots/dashboard-my-notes-light.png" width="400" alt="Dashboard — My Notes">
  </picture>
</p>

### Floating notes

Each note is its own window. Pick a theme, resize, and keep it on your desktop.

<p align="center">
  <img src="docs/screenshots/note-theme-carrot-orange.png" width="200" alt="Note — Carrot Orange theme">
  &nbsp;
  <img src="docs/screenshots/note-theme-clean-dark-gray.png" width="200" alt="Note — Clean Dark Gray theme">
  &nbsp;
  <img src="docs/screenshots/note-theme-lavender-purple.png" width="200" alt="Note — Lavender Purple theme">
</p>

### Tags & reminders

Attach multiple reminders and `#tags` to any note — with an on-demand reminders bar, custom date & time picker, and native desktop notifications.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/note-reminders-tags-dark.png">
    <img src="docs/screenshots/note-reminders-tags.png" width="320" alt="Floating note with Reminders bar and checklist">
  </picture>
</p>

### Sync & Cloud

Unified sync destinations (**Local Folder**, **Nextcloud / WebDAV**, and **Cloud Server**) with live status dots, two-way conflict resolution, symmetric `.zip`/`.md` import & export, restore from backup, and a collapsible danger zone.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-sync-cloud-dark.png">
    <img src="docs/screenshots/dashboard-sync-cloud-light.png" width="400" alt="Dashboard — Sync and Cloud settings">
  </picture>
</p>

### Preferences

Appearance, autosave, default formatting, custom fonts, and note colors.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-preferences-dark.png">
    <img src="docs/screenshots/dashboard-preferences-light.png" width="400" alt="Dashboard — Preferences">
  </picture>
</p>

---

## Features

<table>
<tr>
<td width="50%" valign="top">

### Notes & editor

- Independent floating note windows with **Roll-Up / Shade mode** and custom right-click menus
- Rich visual editing (powered by Tiptap, saved as plain Markdown) — bold, italic, underline, strikethrough, **highlight**, **inline code**, and **fenced code blocks**
- **Floating Selection Formatting Toolbar** (`Ctrl+Shift+T`) for instant text styling
- **Inline images & attachments** — paste, drag-and-drop, or pick (`Ctrl+Shift+I`) with in-note lightbox & OS viewer
- **Tags & multi-reminders** per note with native desktop notifications
- Interactive checklists with live **completion progress bar**, bullets, numbered lists, and clickable URLs
- In-note find (`Ctrl+F`), customizable pinnable toolbar buttons (`Change Color`, `Font Styles`, `Format Text` + shortcuts), and read-only lock
- Per-note themes, custom fonts, saved geometry, and autosave/manual save

</td>
<td width="50%" valign="top">

### Dashboard & desktop

- **Global Command Palette** (`Ctrl+K` or Global Hotkey) with Quick Actions and scope prefixes (`>`, `@`, `/`, `#`, `*`, `~`)
- Rich note preview cards showing live formatting, inline images, checklists, and per-note fonts
- Instant full-text search, one-click `#tag` filtering, pinned notes, and dedicated **Archive** view
- Always on Top, **Start Minimized to Tray**, and live **Show Windows in Taskbar / Dock** toggle
- Platform-aware Keyboard Shortcuts modal (`?`) & customizable Global Hotkey
- Cross-platform in-app updater with live download progress (Linux, Windows, macOS)
- Start on Boot, single-instance guard, and System / Light / Dark appearance

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Sync & backup

- **Local Auto-Save Snapshots** — rolling backups with configurable intervals, retention cap, snapshot-aware image retention, and 1-click rollback
- **Local folder sync** — JSON backup + per-note bundle folders (`<Title>__<id>/`) with images
- **Nextcloud / WebDAV** — native Rust WebDAV client with attachment sync & cleanup
- **Self-hosted Cloud** — REST API + optional Docker Compose server ([`sync-server/`](sync-server/))
- **Conflict resolution modal** — side-by-side Keep Local / Keep Remote / Keep Both
- **Import & Export** — `.zip` backup archives & plain Markdown (`.md`) folders with attachments

</td>
<td width="50%" valign="top">

### Data & privacy

- Notes, snapshots, and attachments stored locally on your machine
- Full-fidelity `.zip` and plain `.md` portability with zero lock-in
- Strict Content Security Policy (`script-src 'self'`)
- No telemetry, no accounts, no bundled cloud service
- Temporary notes never leave your device until named

</td>
</tr>
</table>

---

## Platform support

| Platform | Status | Packages |
|----------|--------|----------|
| **Linux** | Verified — Ubuntu/GNOME, Kubuntu/KDE, Debian, Fedora (Wayland & X11) | `.deb`, `.rpm`, AppImage, [Flatpak](packaging/flatpak/), [AUR](packaging/aur/) |
| **Windows** | Verified — Windows 10 & 11 (custom Update / Repair / Uninstall installer + Portable `.zip`) | `.exe` (NSIS), `.msi`, Portable `.zip`, [Winget manifest](packaging/winget/) |
| **macOS** | Verified — Apple Silicon & Intel (Universal binary) | Universal `.dmg`, [Homebrew Tap](https://github.com/shakerbr/homebrew-tap) |

> Hardware-verified across **Linux, Windows, and macOS** (see [**Wayland & Linux windowing notes**](docs/WAYLAND.md) and [**Install & First Launch**](https://carrot-notes.spidrahub.com/docs/install)).

---

## Install

Download the latest release from [**GitHub Releases**](https://github.com/shakerbr/carrot-notes/releases).

### Debian / Ubuntu (`.deb`)

```bash
sudo apt update
sudo apt install ./carrotnotes_0.4.1_amd64.deb
```

> **Troubleshooting:** On fresh installs or live sessions (e.g. Kubuntu, Ubuntu, Debian), `apt install` may report unmet dependencies such as `libayatana-appindicator3-1` or `libwebkit2gtk-4.1-0`. Run **`sudo apt update`** first (and on Ubuntu/Kubuntu live sessions, **`sudo add-apt-repository universe -y`**) to refresh package indexes. If problems persist, use the **AppImage** below (no system packages required).

### AppImage (portable Linux)

```bash
chmod +x carrotnotes_0.4.1_amd64.AppImage
./carrotnotes_0.4.1_amd64.AppImage
```

### macOS (Homebrew or Universal `.dmg`)

Install via the official Homebrew tap (recommended — avoids the Gatekeeper prompt):

```bash
brew install --cask --no-quarantine shakerbr/tap/carrot-notes
```

Or download `carrotnotes_0.4.1_universal.dmg` from GitHub Releases and drag `carrotnotes` into `Applications`.
- *First launch (macOS Gatekeeper):* Since the app is not Apple-notarized, macOS may show *"Apple could not verify carrotnotes"*. Click **Done**, then open **System Settings → Privacy & Security → Security** and click **Open Anyway** (one-time per version), or run `xattr -cr /Applications/carrotnotes.app` in Terminal.

### Windows & Other Packaging

- **Windows:** Download `carrotnotes_0.4.1_x64-setup.exe` (or `.msi`) from GitHub Releases — or use the standalone **Portable `.zip`** (`carrotnotes_0.4.1_x64_portable.zip`: unzip anywhere and run `carrotnotes.exe`; keeping `portable.txt` next to the `.exe` stores all notes, settings, snapshots, attachments, and WebView2 state inside `.\data\`).
  - *First launch (Windows SmartScreen):* Since Carrot Notes is an independent, unsigned open-source app, Windows may show *"Windows protected your PC"*. Click **More info → Run anyway**.
  - Winget manifests are maintained in [`packaging/winget/`](packaging/winget/).
- **Flatpak (Linux):** See [`packaging/flatpak/README.md`](packaging/flatpak/README.md).
- **Arch Linux (AUR):** See [`packaging/aur/README.md`](packaging/aur/README.md).

---

## Build from source

**Requirements:** Node.js 18+, Rust 1.77+, and [Tauri prerequisites](https://tauri.app/start/prerequisites/) for Linux.

```bash
git clone https://github.com/shakerbr/carrot-notes.git
cd carrot-notes
npm install
npm run build
```

Built packages are output to `src-tauri/target/release/bundle/`.

### Development

```bash
npm run dev
```

---

## Configuration

| Data | Default location |
|------|------------------|
| Notes | `~/.config/com.shakerbr.carrotnotes/notes.json` |
| Settings | `~/.config/com.shakerbr.carrotnotes/settings.json` |
| Sync folder | User-defined (contains `.md` files + `carrotnotes_backup.json`) |

### Self-hosted cloud sync

See **[docs/CLOUD-SYNC.md](docs/CLOUD-SYNC.md)** for the HTTP API contract, note JSON schema, and a minimal example server.

---

## Known limitations

- Best tested on **GNOME**; other Linux desktops may differ
- **Cloud sync** requires your own server — no official Carrot cloud
- **Desktop only** — no mobile or web client yet
- Early release — [issues and feedback](https://github.com/shakerbr/carrot-notes/issues) welcome

---

## Tech stack

| Layer | Technology |
|-------|------------|
| UI | HTML, CSS, JavaScript |
| Editor | [Tiptap](https://tiptap.dev/) (Rich visual + Markdown) |
| Runtime | [Tauri 2](https://tauri.app/) |
| Backend | Rust |
| Fonts | [Inter](https://fonts.google.com/specimen/Inter), [Caveat](https://fonts.google.com/specimen/Caveat) |

---

## Brand assets

Marketing and brand files live in [`docs/`](docs/):

| Asset | Path |
|-------|------|
| Screenshots | `docs/screenshots/` |
| App icon (light background) | `docs/svg/carrot-app-icon/carrot-app-icon-light-bg-effect.svg` |
| App icon (dark background) | `docs/svg/carrot-app-icon/carrot-app-icon-dark-bg-effect.svg` |
| Carrot mark (color) | `docs/svg/carrots/carrot-color.svg` |
| Carrot mark (mono) | `docs/svg/carrots/carrot-white.svg`, `docs/svg/carrots/carrot-black.svg` |

---

## Contributing

Contributions are welcome — bug reports, feature ideas, and pull requests.

See [**CONTRIBUTING.md**](CONTRIBUTING.md) for development setup and guidelines.

---

## License

[MIT](LICENSE) © [Shaker Br](https://github.com/shakerbr)

<p align="center">
  <img src="docs/svg/carrots/carrot-color.svg" width="32" height="32" alt="Carrot Notes" />
</p>
