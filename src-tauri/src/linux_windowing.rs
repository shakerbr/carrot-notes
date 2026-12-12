use std::sync::OnceLock;
use std::thread;
use std::time::Duration;

use gtk::prelude::*;

static ORIGINAL_WAYLAND_DISPLAY: OnceLock<Option<String>> = OnceLock::new();

pub fn original_wayland_display() -> Option<&'static str> {
    ORIGINAL_WAYLAND_DISPLAY.get().and_then(|v| v.as_deref())
}

#[link(name = "gdk-3")]
extern "C" {
    fn gdk_x11_get_server_time(window: *mut std::ffi::c_void) -> u32;
    fn gdk_x11_window_set_user_time(window: *mut std::ffi::c_void, timestamp: u32);
}

/// Configure Linux environment before GTK/WebKit initializes (called from main.rs):
/// - Disables WebKitGTK DMA-BUF renderer by default to prevent blank webviews on NVIDIA/hybrid GPUs.
/// - Uses XWayland (GTK X11 backend) when XWayland is available (`DISPLAY` is set) so
///   saved window positions, always-on-top, dock icons, and focus activation work standalone
///   without any GNOME Shell extension. Automatically falls back to native Wayland if no X display exists.
pub fn configure_linux_windowing_env() {
    let _ = ORIGINAL_WAYLAND_DISPLAY.set(std::env::var("WAYLAND_DISPLAY").ok());

    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    let has_wayland = std::env::var_os("WAYLAND_DISPLAY").is_some()
        || std::env::var("XDG_SESSION_TYPE")
            .map(|v| v.eq_ignore_ascii_case("wayland"))
            .unwrap_or(false);
    let has_x_display = std::env::var_os("DISPLAY").is_some();
    let user_forced_backend = std::env::var_os("GDK_BACKEND").is_some();

    if has_wayland && has_x_display && !user_forced_backend {
        std::env::set_var("GDK_BACKEND", "x11");
        std::env::remove_var("WAYLAND_DISPLAY");
    }
}

/// Ensure GTK identifies the app as `carrotnotes` (matching the desktop entry and dock icon)
/// rather than the internal Cargo binary name `app`.
pub fn configure_linux_app_identity() {
    gtk::glib::set_prgname(Some("carrotnotes"));
    gtk::glib::set_application_name("Carrot Notes");
}

pub fn configure_transparent_window(window: &tauri::WebviewWindow) {
    if let Ok(gtk_window) = window.gtk_window() {
        if let Some(screen) = gtk::prelude::GtkWindowExt::screen(&gtk_window) {
            if let Some(visual) = screen.rgba_visual() {
                gtk_window.set_visual(Some(&visual));
            }
        }
        gtk_window.set_app_paintable(true);
    }
}

/// Apply taskbar visibility at the GTK level so the hint is in place before the
/// window is mapped (tao's queued request can land too late on some setups).
pub fn configure_taskbar_visibility(window: &tauri::WebviewWindow, skip_taskbar: bool) {
    if let Ok(gtk_window) = window.gtk_window() {
        gtk_window.set_skip_taskbar_hint(skip_taskbar);
        gtk_window.set_skip_pager_hint(skip_taskbar);
    }
}

/// Apply taskbar visibility live to an already-mapped window. On GNOME/Mutter
/// and KWin over X11/XWayland, dynamic `_NET_WM_STATE_SKIP_TASKBAR` changes are
/// often ignored by the dock until the window is unmapped and remapped.
pub fn apply_taskbar_visibility_live(window: &tauri::WebviewWindow, skip_taskbar: bool) {
    let Ok(gtk_window) = window.gtk_window() else {
        return;
    };
    let was_visible = gtk_window.is_visible();
    let saved_pos = if was_visible {
        current_logical_position(window)
    } else {
        None
    };

    gtk_window.set_skip_taskbar_hint(skip_taskbar);
    gtk_window.set_skip_pager_hint(skip_taskbar);

    if was_visible {
        gtk_window.hide();
        gtk_window.set_skip_taskbar_hint(skip_taskbar);
        gtk_window.set_skip_pager_hint(skip_taskbar);
        gtk_window.show();
        if let Some((px, py)) = saved_pos {
            gtk_window.move_(px.round() as i32, py.round() as i32);
        }
    }
}

fn x11_server_time(gdk_window: &gtk::gdk::Window) -> Option<u32> {
    if gdk_window.display().type_().name() != "GdkX11Display" {
        return None;
    }
    let ptr = gdk_window.as_ptr() as *mut std::ffi::c_void;
    if ptr.is_null() {
        return None;
    }
    let ts = unsafe { gdk_x11_get_server_time(ptr) };
    if ts == 0 {
        None
    } else {
        Some(ts)
    }
}

fn stamp_x11_user_time(gtk_window: &gtk::ApplicationWindow) -> Option<u32> {
    let gdk_window = gtk_window.window()?;
    let ts = x11_server_time(&gdk_window)?;
    let ptr = gdk_window.as_ptr() as *mut std::ffi::c_void;
    unsafe {
        gdk_x11_window_set_user_time(ptr, ts);
    }
    Some(ts)
}

fn current_logical_position(window: &tauri::WebviewWindow) -> Option<(f64, f64)> {
    let pos = window.outer_position().ok()?;
    let scale = window.scale_factor().unwrap_or(1.0);
    let scale = if scale > 0.0 { scale } else { 1.0 };
    Some((pos.x as f64 / scale, pos.y as f64 / scale))
}

/// Show, unminimize, and raise a window on the **currently active workspace** without
/// triggering GNOME focus-stealing prevention ("<App> is ready" notification).
///
/// When `pull_to_current_workspace` is true and the window is already visible (possibly on
/// another workspace), we unmap (`hide`) and remap (`show`) it at the same `(x, y)` position
/// so the window manager places it on the current workspace instead of switching workspaces.
pub fn present_window_cleanly(
    window: &tauri::WebviewWindow,
    pull_to_current_workspace: bool,
    restore_pos: Option<(f64, f64)>,
) {
    let was_visible = window.is_visible().unwrap_or(false);
    let target_pos = restore_pos.or_else(|| {
        if was_visible {
            current_logical_position(window)
        } else {
            None
        }
    });

    if pull_to_current_workspace && was_visible {
        let _ = window.hide();
    }

    if let Ok(gtk_window) = window.gtk_window() {
        gtk_window.set_urgency_hint(false);
        gtk_window.deiconify();

        // Realize before show() so we can stamp _NET_WM_USER_TIME before XMapWindow
        if gtk_window.window().is_none() {
            gtk_window.realize();
        }
        let mut ts = stamp_x11_user_time(&gtk_window);

        if let Some((px, py)) = target_pos {
            let _ = window.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
                px, py,
            )));
        }

        // Use Tauri's show() so GTK calls show_all() and reveals the inner WebView child
        let _ = window.show();

        // Re-apply position right after mapping so Mutter doesn't override placement
        if let Some((px, py)) = target_pos {
            let _ = window.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
                px, py,
            )));
        }

        if let Some(fresh_ts) = stamp_x11_user_time(&gtk_window) {
            ts = Some(fresh_ts);
        }

        if let Some(server_time) = ts {
            gtk_window.present_with_time(server_time);
        } else {
            gtk_window.present();
        }

        // One short deferred position confirmation in case WM finishes frame mapping a tick later
        if let Some((px, py)) = target_pos {
            let win_deferred = window.clone();
            std::thread::spawn(move || {
                thread::sleep(Duration::from_millis(60));
                let win_main = win_deferred.clone();
                let _ = win_deferred.run_on_main_thread(move || {
                    if win_main.is_visible().unwrap_or(false) {
                        let _ = win_main.set_position(tauri::Position::Logical(
                            tauri::LogicalPosition::new(px, py),
                        ));
                    }
                });
            });
        }
    } else {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn apply_linux_always_on_top(
    gtk_window: Option<gtk::ApplicationWindow>,
    always_on_top: bool,
    raise: bool,
) {
    if let Some(gtk_window) = gtk_window {
        gtk_window.set_keep_above(always_on_top);
        if raise {
            gtk_window.set_urgency_hint(false);
            if let Some(ts) = stamp_x11_user_time(&gtk_window) {
                gtk_window.present_with_time(ts);
            } else {
                gtk_window.present();
            }
        }
    }
}

pub fn schedule_always_on_top_refresh(window: tauri::WebviewWindow, always_on_top: bool) {
    if !always_on_top {
        return;
    }

    std::thread::spawn(move || {
        thread::sleep(Duration::from_millis(220));
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            if !win.is_visible().unwrap_or(false) {
                return;
            }
            if let Ok(gtk_window) = win.gtk_window() {
                // Pulse false -> true so GTK actually emits a fresh _NET_WM_STATE_ABOVE
                // ClientMessage after Mutter/KWin finishes initial window mapping.
                gtk_window.set_keep_above(false);
                gtk_window.set_keep_above(true);
            }
            let _ = win.set_always_on_top(true);
        });
    });
}
