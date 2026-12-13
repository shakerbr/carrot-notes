# CarrotNotes Flatpak Packaging

This directory contains the Linux Flatpak manifest and AppStream metadata for `io.github.shakerbr.CarrotNotes`.

## Local Build & Install

1. Install the GNOME 49 runtime, SDK, and Rust SDK extension:

   ```bash
   flatpak install -y flathub \
     org.gnome.Platform//49 \
     org.gnome.Sdk//49 \
     org.freedesktop.Sdk.Extension.rust-stable//25.08
   ```

2. Clone Flathub's `shared-modules` once inside `packaging/flatpak/`:

   ```bash
   cd packaging/flatpak
   git clone --depth 1 https://github.com/flathub/shared-modules.git
   ```

3. Build and install locally (requires `flatpak-builder`):

   ```bash
   cd packaging/flatpak
   flatpak-builder --user --install --force-clean build-dir io.github.shakerbr.CarrotNotes.yml
   ```

3. Run:

   ```bash
   flatpak run io.github.shakerbr.CarrotNotes
   ```

## Note on Flathub Submission

For offline Flathub builds, generate `cargo-sources.json` using `flatpak-cargo-generator` and swap the `dir` source in `io.github.shakerbr.CarrotNotes.yml` for a tagged release archive.
