# Carrot Notes Documentation

The full interactive documentation hub lives at **[carrot-notes.spidrahub.com/docs](https://carrot-notes.spidrahub.com/docs)** and covers:

- **[Install & First Launch](https://carrot-notes.spidrahub.com/docs/install)** — Linux (`.deb`, `.rpm`, `AppImage`, Flatpak), Windows (`.exe`, `.msi`), macOS (Universal `.dmg`), plus SmartScreen & Gatekeeper first-launch steps
- **[Quick Start & UI Tour](https://carrot-notes.spidrahub.com/docs/getting-started)** — Dashboard, Floating Sticky Notes, System Tray, Carrot Logo Menu, Pinnable Toolbar, Temporary Notes, Read-Only Mode, and Preferences
- **[Editor, Formatting & Images](https://carrot-notes.spidrahub.com/docs/editor)** — WYSIWYG Markdown, Floating Selection Toolbar, checklists & progress bar, code blocks, clickable URLs, and inline images
- **[Command Palette & Shortcuts](https://carrot-notes.spidrahub.com/docs/command-palette)** — `Ctrl+K` / `⌘K` scope prefixes (`>`, `@`, `/`, `#`, `*`, `~`) and the complete cross-platform keyboard shortcut table
- **[Snapshots, Backups & Data](https://carrot-notes.spidrahub.com/docs/backups-and-snapshots)** — Local Auto-Save Snapshots, snapshot-aware image retention, `.zip` / `.md` import & export, and on-disk data paths
- **[Sync & Cloud API](https://carrot-notes.spidrahub.com/docs/cloud-sync)** — Local folder bundle sync, Nextcloud / WebDAV, self-hosted Docker Compose server, and HTTP API contract
- **[FAQ & Troubleshooting](https://carrot-notes.spidrahub.com/docs/faq)** — Privacy, security prompts, recovery, Wayland, taskbar/Dock hiding, and migration

## Visual Tour

<p align="center">
  <img src="screenshots/demo.gif" alt="Carrot Notes live walkthrough — dashboard search, tag filtering, Carrot menu, in-note find, and themes" width="760">
</p>

| Dashboard (Rich Cards & Tags) | Global Command Palette (`Ctrl+K`) |
| :---: | :---: |
| <img src="screenshots/dashboard-my-notes-dark.png" alt="Dashboard with rich formatted note cards" width="340"> | <img src="screenshots/command-palette-dark.png" alt="Global Command Palette with scope prefixes and Quick Actions" width="340"> |

| Floating Selection Toolbar (`Ctrl+Shift+T`) | Local Auto-Save Snapshots |
| :---: | :---: |
| <img src="screenshots/note-selection-toolbar.png" alt="Floating Selection Formatting Toolbar over selected text" width="320"> | <img src="screenshots/dashboard-backups-dark.png" alt="Local Auto-Save Snapshots with 1-click rollback" width="340"> |

| Tags & Multi-Reminders | Sync & Cloud (Local / WebDAV / Self-Hosted) |
| :---: | :---: |
| <img src="screenshots/note-reminders-tags.png" alt="Per-note Tags and Reminders picker" width="320"> | <img src="screenshots/dashboard-sync-cloud-dark.png" alt="Sync and Cloud settings" width="340"> |

## Repository Docs

- [CLOUD-SYNC.md](CLOUD-SYNC.md) — Self-hosted Cloud Sync HTTP API specification & note schema
- [WAYLAND.md](WAYLAND.md) — Linux Wayland & X11 windowing, transparency, and global hotkey notes
- [../CONTRIBUTING.md](../CONTRIBUTING.md) — Local development setup, tests, and PR guidelines
- [../CHANGELOG.md](../CHANGELOG.md) — Full version release history
