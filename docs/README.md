# Carrot Notes Documentation

The full interactive documentation hub lives at **[carrot-notes.spidrahub.com/docs](https://carrot-notes.spidrahub.com/docs)** and covers:

- **[Install & First Launch](https://carrot-notes.spidrahub.com/docs/install)** — Linux (`.deb`, `.rpm`, `AppImage`, AUR, Flatpak), Windows (`.exe`, `.msi`, Portable `.zip`), macOS (Homebrew, Universal `.dmg`), plus SmartScreen & Gatekeeper first-launch steps
- **[Quick Start & UI Tour](https://carrot-notes.spidrahub.com/docs/getting-started)** — Dashboard, Floating Sticky Notes, System Tray, Carrot Logo Menu, Pinnable Toolbar, Temporary Notes, Read-Only Mode, and Preferences
- **[Editor, Formatting & Images](https://carrot-notes.spidrahub.com/docs/editor)** — Visual Markdown editor, Floating Selection Toolbar, checklists & progress bar, code blocks, clickable URLs, and inline images
- **[Command Palette & Shortcuts](https://carrot-notes.spidrahub.com/docs/command-palette)** — `Ctrl+K` / `⌘K` scope prefixes (`>`, `@`, `/`, `#`, `*`, `~`) and the complete cross-platform keyboard shortcut table
- **[Snapshots, Backups & Data](https://carrot-notes.spidrahub.com/docs/backups-and-snapshots)** — Local Auto-Save Snapshots, snapshot-aware image retention, `.zip` / `.md` import & export, and on-disk data paths
- **[Sync & Cloud API](https://carrot-notes.spidrahub.com/docs/cloud-sync)** — Local folder bundle sync, Nextcloud / WebDAV, self-hosted Docker Compose server, and HTTP API contract
- **[FAQ & Troubleshooting](https://carrot-notes.spidrahub.com/docs/faq)** — Privacy, security prompts, recovery, Wayland, taskbar/Dock hiding, and migration

## Visual Tour

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="screenshots/demo-dark.gif">
    <img src="screenshots/demo.gif" alt="Carrot Notes live walkthrough — dashboard search, tag filtering, Carrot menu, in-note find, and themes" width="760">
  </picture>
</p>

| Dashboard (Rich Cards & Tags) | Global Command Palette (`Ctrl+K`) |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/dashboard-my-notes-dark.png"><img src="screenshots/dashboard-my-notes-light.png" alt="Dashboard with rich formatted note cards" width="340"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/command-palette-dark.png"><img src="screenshots/command-palette-light.png" alt="Global Command Palette with scope prefixes and Quick Actions" width="340"></picture> |

| Floating Selection Toolbar (`Ctrl+Shift+T`) | Local Auto-Save Snapshots |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/note-selection-toolbar-dark.png"><img src="screenshots/note-selection-toolbar-light.png" alt="Floating Selection Formatting Toolbar over selected text" width="320"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/dashboard-backups-dark.png"><img src="screenshots/dashboard-backups-light.png" alt="Local Auto-Save Snapshots with 1-click rollback" width="340"></picture> |

| Tags & Multi-Reminders | Sync & Cloud (Local / WebDAV / Self-Hosted) |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/note-reminders-tags-dark.png"><img src="screenshots/note-reminders-tags.png" alt="Per-note Tags and Reminders picker" width="320"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/dashboard-sync-cloud-dark.png"><img src="screenshots/dashboard-sync-cloud-light.png" alt="Sync and Cloud settings" width="340"></picture> |

## Repository Docs

- [CLOUD-SYNC.md](CLOUD-SYNC.md) — Self-hosted Cloud Sync HTTP API specification & note schema
- [WAYLAND.md](WAYLAND.md) — Linux Wayland & X11 windowing, transparency, and global hotkey notes
- [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) — Living release delivery checklist (enforced in CI via `npm run check:release`)
- [../CONTRIBUTING.md](../CONTRIBUTING.md) — Local development setup, tests, and PR guidelines
- [../CHANGELOG.md](../CHANGELOG.md) — Full version release history
