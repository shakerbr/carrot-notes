# Wayland & Linux Windowing Notes

Carrot Notes is designed to work out of the box on modern Linux desktops — including **GNOME (Wayland)**, **KDE Plasma (Wayland)**, **Debian**, and **Fedora** — without requiring any compositor extensions.

## How Carrot Notes Handles Wayland

Native Wayland compositors intentionally restrict clients from positioning their own windows (`x`/`y`), toggling always-on-top programmatically, or registering global hotkeys without compositor-specific portals.

To keep sticky-note positioning, always-on-top, global hotkeys, and clean focus restoration working reliably, Carrot Notes automatically configures its GTK/WebKit environment at startup (see `src-tauri/src/linux_windowing.rs`):

1. **Automatic XWayland preference when available:** If both `WAYLAND_DISPLAY` and `DISPLAY` (XWayland) are present and you haven't explicitly set `GDK_BACKEND`, Carrot Notes sets `GDK_BACKEND=x11`. This enables:
   - Restoring exact `(x, y)` window coordinates and sizes per note
   - Instant always-on-top toggling from the note toolbar or tray
   - Raising windows cleanly on the active workspace without GNOME's `"<App> is ready"` notification
   - Reliable global hotkeys on X11, plus automatic **XDG `GlobalShortcuts` Portal** support (`org.freedesktop.portal.GlobalShortcuts`) on GNOME 48+ / KDE Plasma 6 Wayland sessions
   - CLI trigger flags (`carrotnotes --toggle-dashboard`, `carrotnotes --new-note`, `carrotnotes --command-palette`) for custom desktop environment keybindings on any Wayland compositor (GNOME, KDE, Hyprland, Sway)
2. **Automatic native Wayland fallback:** On pure Wayland sessions without XWayland (`DISPLAY` unset), Carrot Notes runs natively on Wayland.
3. **WebKitGTK DMA-BUF workaround:** Sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` by default (unless you override it) to avoid blank/flickering WebViews on NVIDIA and hybrid GPU setups.

## Overriding Behavior

You can override any default via environment variables before launching `carrotnotes`:

```bash
# Force native Wayland backend (disables automatic XWayland fallback)
GDK_BACKEND=wayland carrotnotes

# Re-enable WebKitGTK DMA-BUF hardware rendering
WEBKIT_DISABLE_DMABUF_RENDERER=0 carrotnotes
```

## Known Differences Under Pure Native Wayland (`GDK_BACKEND=wayland`)

| Feature | X11 / XWayland (default) | Pure Native Wayland |
|---|---|---|
| Window drag & edge resize | Works | Works (via programmatic `startDragging` / `startResizeDragging`) |
| Saved note size (`width`/`height`) | Works | Works |
| Saved note position (`x`/`y`) | Works | Controlled by compositor (Wayland spec limitation) |
| Always-on-top per note | Works | Depends on compositor support |
| Global hotkey | Works (X11 + XDG GlobalShortcuts portal on Wayland) | Works via XDG GlobalShortcuts portal or DE shortcut (`carrotnotes --toggle-dashboard` / `--new-note` / `--command-palette`) |
| System tray icon | Works (AppIndicator) | Works (requires AppIndicator extension on GNOME) |

## Desktop-Specific Tips

- **GNOME:** Install the **AppIndicator and KStatusNotifierItem Support** extension (pre-installed on Ubuntu) if you want the system tray icon visible in the top bar.
- **KDE Plasma (Wayland):** Works out of the box with XWayland. If you force native Wayland, you can set KWin window rules for `carrotnotes` if you want pinned notes always on top.
- **Fractional scaling:** Under XWayland with fractional scaling, if text appears slightly soft, try `GDK_BACKEND=wayland carrotnotes` to use native Wayland HiDPI rendering.
