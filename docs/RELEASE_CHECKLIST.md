# Carrot Notes — Living Release Delivery Checklist

> **Living Document Rule:** Follow this checklist top-to-bottom for **every** release. Whenever a release introduces a new platform, package format, docs page, screenshot, interactive website widget, or workflow step, **add it to this checklist** (and to `scripts/verify-release-sync.mjs` if machine-checkable) before closing out the release.

---

## 1. Code, Security & Build Readiness
- [ ] All planned changes merged cleanly on `dev` with a clean working tree.
- [ ] If any `src/js/**`, font, or Tiptap dependency changed, rebuild vendor bundles: `npm run build:vendor`.
- [ ] Security check: zero inline `<style>` or `on*=` attributes in `src/index.html` or `src/note.html` (strict CSP `script-src 'self'`).
- [ ] Run frontend checks: `npm run test:js` and `for f in $(find src/js -name '*.js'); do node --check "$f"; done`.
- [ ] Run Rust checks: `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` and `cargo test --manifest-path src-tauri/Cargo.toml`.

## 2. Version, Config & Changelog Parity
- [ ] Bump version in `package.json` and `package-lock.json`.
- [ ] Bump version in `src-tauri/Cargo.toml` and refresh `src-tauri/Cargo.lock`.
- [ ] Bump version in `src-tauri/tauri.conf.json`.
- [ ] Update `website/src/lib/config.ts`:
  - `version` & `versionTag`
  - `releaseHighlight` (concise, scannable hero badge summary)
  - All 7 direct installer URLs (`deb`, `rpm`, `appImage`, `windowsExe`, `windowsMsi`, `windowsPortable`, `macosDmg`)
- [ ] Add dated release section to `CHANGELOG.md` (`## [X.Y.Z] - YYYY-MM-DD`).
- [ ] Add matching release entry to `website/src/app/changelog/page.tsx` (`<h2>X.Y.Z</h2>` with `Latest` badge moved from previous release).
- [ ] Add matching `<release version="X.Y.Z" date="YYYY-MM-DD">` entry to `packaging/flatpak/io.github.shakerbr.CarrotNotes.metainfo.xml` and validate with `appstreamcli validate --pedantic --no-net`.
- [ ] Update `packaging/winget/*.yaml`, `packaging/winget/README.md`, `packaging/aur/PKGBUILD`, `packaging/aur/README.md`, and `.github/ISSUE_TEMPLATE/bug_report.yml` placeholder.
- [ ] Update `README.md` install filename snippets and refresh `<lastmod>` in `website/public/sitemap.xml`.
- [ ] Verify every `.github/workflows/*.yml` parses as valid YAML before pushing a release tag.
- [ ] Verify `website/src/app/layout.tsx` busts Cloudflare edge cache with `?v=${SITE.version}` on `main.css`.

## 3. Screenshots, GIFs & Documentation Sync
- [ ] If UI or features changed, update `scripts/capture-media.mjs` (sample notes, new dialogs/tabs) and run `node scripts/capture-media.mjs`.
- [ ] Verify both `docs/screenshots/` and `website/public/assets/screenshots/` contain matching light & dark assets (`demo.gif`, `demo-dark.gif`, dashboard tabs, Command Palette, selection toolbar, tags/reminders, note themes).
- [ ] Update GitHub docs: `README.md` (light/dark `<picture>` tags, feature list, platform table), `docs/README.md`, and any affected `docs/*.md` (`CLOUD-SYNC.md`, `WAYLAND.md`).
- [ ] Update Website docs (`website/src/app/docs/**`): Getting Started, Editor, Command Palette, Backups & Snapshots, Cloud Sync, Install, FAQ.
- [ ] Audit & update **ALL Website interactive surfaces & docs** whenever a feature, package format, or distribution channel is added:
  - `website/src/app/page.tsx` (Hero, Bento feature cards, Showcase, and **`PLATFORMS` packages list**)
  - `website/src/app/docs/**` (`getting-started`, `editor`, `command-palette`, `backups-and-snapshots`, `cloud-sync`, `install`, `faq`)
  - `website/src/components/InteractiveStickyNote.tsx` (reflect any new note themes/controls/sample release text)
  - `website/src/components/CommandPalette.tsx` (add any new docs pages, actions, or `@` download formats)
  - `website/src/components/SmartDownloadButton.tsx` (add any new installer formats)
- [ ] Run automated sync guard: `npm run check:release` (must pass 100%, currently 26/26 checks).

## 4. CI, Release Tag & Live Verification
- [ ] Push `dev` and confirm GitHub Actions **CI** passes green (`App (Lint & Tests)` including `check:release` + `Website (Next.js Build)`).
- [ ] Fast-forward merge `dev` → `main` and push `main`.
- [ ] Create and push release tag `git tag vX.Y.Z && git push origin vX.Y.Z` to trigger `.github/workflows/release.yml`.
- [ ] Verify GitHub Release `vX.Y.Z` publishes all 7 verified installers/archives (`.deb`, `.rpm`, `AppImage`, `.exe`, `.msi`, Windows Portable `.zip`, `Universal .dmg`) and clean release notes.
- [ ] Confirm `Deploy website` workflow succeeds on `main`.
- [ ] Visually verify `https://carrot-notes.spidrahub.com/` in **both Light and Dark modes** (hero, `demo.gif`/`demo-dark.gif`, Smart Download dropdown, Live Sticky Note playground, Light/Dark comparison slider, `Ctrl+K` Command Palette, ScrollCarrot handle, and docs).

## 5. Post-Release & Checklist Evolution
- [ ] Update external package channels after GitHub Release assets publish:
  - `shakerbr/homebrew-tap` (`Casks/carrot-notes.rb` version + `.dmg` SHA256)
  - `microsoft/winget-pkgs` PR (`wingetcreate update shakerbr.CarrotNotes`)
  - AUR `carrotnotes-bin` (`PKGBUILD` + `.SRCINFO`) & Flathub repo (once listed)
- [ ] *(Maintainer local notes, if present)* Update gitignored `developer/LAUNCH_POSTS.md`, `developer/OUTREACH_DRAFTS.md`, and `developer/ROADMAP.md`.
- [ ] **Evolve this checklist:** Did this release add any new artifact, check, platform, or website surface? Add it above and to `scripts/verify-release-sync.mjs`.
- [ ] Log the completed delivery in the table below.

---

## Delivery History Log

| Release | Date | Status | Highlights & Checklist Additions |
| :--- | :--- | :--- | :--- |
| **v0.4.1** | 2026-12-18 | Shipped & Verified | Windows standalone Portable `.zip` (closes #21), native Wayland `GlobalShortcuts` portal + CLI flags, standalone centered Command Palette + note `Ctrl+K` + held-key repeat guard + recent/frequent action ranking, persisted Dashboard geometry, GNOME 49 Flatpak rendering fix, NSIS `RestartManager.nsh` fix for `tauri-cli 2.13.0`, Homebrew Tap, Winget/AUR manifests, and website SEO/GSC. |
| **v0.4.0** | 2026-12-12 | Shipped & Verified | Floating Selection Toolbar, rich Dashboard cards, pinnable style controls, full website UI/UX redesign, light/dark `demo.gif` & screenshots, interactive sticky note playground, theme compare slider, OS-aware Smart Download, `Ctrl+K` Command Palette, draggable ScrollCarrot handle, and automated `npm run check:release` CI guard. |
