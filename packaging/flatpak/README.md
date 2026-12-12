# CarrotNotes Flatpak Packaging

This directory contains the Linux Flatpak manifest and AppStream metadata for `io.github.shakerbr.CarrotNotes`.

## Local Build & Install

1. Install the GNOME 47 runtime, SDK, and Rust/Node SDK extensions:

   ```bash
   flatpak install -y flathub \
     org.gnome.Platform//47 \
     org.gnome.Sdk//47 \
     org.freedesktop.Sdk.Extension.rust-stable//24.08 \
     org.freedesktop.Sdk.Extension.node20//24.08
   ```

2. Build and install locally (requires `flatpak-builder`):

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
