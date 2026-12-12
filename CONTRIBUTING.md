<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/svg/carrot-app-icon/carrot-app-icon-dark.svg">
    <img src="docs/svg/carrot-app-icon/carrot-app-icon-light.svg" width="64" height="64" alt="Carrot Notes">
  </picture>
</p>

<h1 align="center">Contributing to Carrot Notes</h1>

<p align="center">
  Thank you for helping improve Carrot Notes.<br>
  All contributions — bug reports, ideas, docs, and code — are welcome.
</p>

---

## Ways to contribute

| Type | How |
|------|-----|
| **Bug report** | [Open an issue](https://github.com/shakerbr/carrot-notes/issues/new) with steps to reproduce, OS/desktop, and expected vs actual behavior |
| **Feature request** | [Open an issue](https://github.com/shakerbr/carrot-notes/issues/new) describing the use case, not just the solution |
| **Pull request** | Fork, branch, implement, test locally, open a PR with a clear description |
| **Documentation** | Fix typos, improve README, or clarify install steps |

---

## Development setup

### Prerequisites

- **Node.js** 18+
- **Rust** 1.77+ ([rustup](https://rustup.rs/))
- **Tauri Linux dependencies** — see [Tauri prerequisites](https://tauri.app/start/prerequisites/)

### Clone and run

```bash
git clone https://github.com/shakerbr/carrot-notes.git
cd carrot-notes
npm install
npm run dev
```

### Run tests & checks

```bash
npm run build:vendor
npm run test:js
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

### Build a release locally

```bash
npm run build
```

Packages are written to `src-tauri/target/release/bundle/`.

---

## Project structure

```
carrot-notes/
├── src/                  # Frontend (HTML, CSS, modular JS, vendor IIFE bundles)
│   ├── js/               # dashboard/, note/, shared/, markdown-helpers, line formatting
│   ├── css/              # Dashboard, note, and bundled font styles
│   ├── note.html         # Floating note window shell
│   └── index.html        # Dashboard shell
├── src-tauri/src/        # Modular Rust backend (lib, storage, sync, windows, updater,
│                         #   system, attachments, portability, snapshots, webdav, linux_windowing)
├── scripts/              # Vendor bundling (esbuild, fonts) & Node.js unit tests (scripts/tests/)
├── sync-server/          # Reference self-hosted cloud sync server (Node.js + Docker)
├── website/              # Next.js project website
├── packaging/flatpak/    # Linux Flatpak manifest
├── docs/                 # User docs (CLOUD-SYNC, WAYLAND), screenshots, and SVG brand assets
```

---

## Pull request guidelines

1. **One concern per PR** — easier to review and merge
2. **Verify locally** — run `npm run build:vendor`, `npm run test:js`, `cargo clippy -- -D warnings`, and `cargo test`
3. **Match existing style** — naming, formatting, and patterns in surrounding code
4. **No unrelated changes** — avoid drive-by refactors in the same PR
5. **Update docs (GitHub + Website)** — if features, shortcuts, preferences, or install steps change, update both the repo docs (`README.md`, `CHANGELOG.md`, `docs/`) and the matching website docs (`website/src/app/docs/`, `website/src/app/changelog/page.tsx`). For releases, follow [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) and run `npm run check:release`.

### Commit messages

Use clear, imperative subject lines:

```
Fix always-on-top when reopening an existing note window
Add search field to dashboard header
```

---

## Code notes

- **Editor** — [Tiptap](https://tiptap.dev/) with Markdown serialization; always rebuild vendor IIFE bundles (`node scripts/build-vendor.mjs`) after editing `src/js/**`
- **Rust backend** — modularized under `src-tauri/src/` (`storage.rs`, `sync.rs`, `windows.rs`, `updater.rs`, `system.rs`, `attachments.rs`, `portability.rs`, `snapshots.rs`, `webdav.rs`, `linux_windowing.rs`)
- **Strict CSP** — never add inline `<style>` tags or `on*=` attributes to `src/index.html` or `src/note.html`
- **Windows WebView2** — keep window creation commands `async` and spawn tray window opens off the main thread to avoid deadlocks

---

## Brand assets

When adding docs or UI that needs the logo, use files from [`docs/svg/`](docs/svg/) rather than raster screenshots where possible.

---

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).

<p align="center">
  <img src="docs/svg/carrots/carrot-color.svg" width="32" height="32" alt="" aria-hidden="true">
</p>
