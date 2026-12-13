# Carrot Notes — Arch Linux (AUR) `carrotnotes-bin`

This directory contains the AUR `PKGBUILD` for `carrotnotes-bin`.

## Publish to AUR

1. Register an account at https://aur.archlinux.org and add your SSH public key.
2. Clone the empty AUR repository:
   ```bash
   git clone ssh://aur@aur.archlinux.org/carrotnotes-bin.git
   ```
3. Copy `PKGBUILD` into it, generate `.SRCINFO`, and push:
   ```bash
   cp packaging/aur/PKGBUILD carrotnotes-bin/
   cd carrotnotes-bin
   makepkg --printsrcinfo > .SRCINFO
   git add PKGBUILD .SRCINFO
   git commit -m "Release v0.4.0"
   git push
   ```

Once published, Arch / EndeavourOS / Manjaro users can install with:

```bash
yay -S carrotnotes-bin
```
