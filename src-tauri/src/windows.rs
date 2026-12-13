use std::fs;
use tauri::{
    webview::{Color, PageLoadEvent},
    Emitter, Manager,
};

#[cfg(target_os = "linux")]
use crate::linux_windowing;
use crate::storage::{
    get_notes_path, get_settings_path, load_dashboard_always_on_top, read_setting_bool,
    update_note_open_status,
};
use crate::sync::parse_notes_array;

// Cross-platform Always on Top setter
#[cfg(target_os = "linux")]
pub(crate) fn apply_always_on_top(
    window: &tauri::WebviewWindow,
    always_on_top: bool,
    _note_id: Option<&str>,
) -> Result<(), String> {
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())?;

    let gtk_window = window.gtk_window().ok();
    let raise = window.is_visible().unwrap_or(false);
    linux_windowing::apply_linux_always_on_top(gtk_window, always_on_top, raise);

    if always_on_top {
        linux_windowing::schedule_always_on_top_refresh(window.clone(), true);
    }

    Ok(())
}

#[cfg(not(target_os = "linux"))]
pub(crate) fn apply_always_on_top(
    window: &tauri::WebviewWindow,
    always_on_top: bool,
    _note_id: Option<&str>,
) -> Result<(), String> {
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn set_always_on_top(
    window: tauri::WebviewWindow,
    always_on_top: bool,
    note_id: Option<String>,
) -> Result<(), String> {
    apply_always_on_top(&window, always_on_top, note_id.as_deref())
}

#[tauri::command]
pub(crate) fn set_all_windows_skip_taskbar(
    app_handle: tauri::AppHandle,
    skip_taskbar: bool,
) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let policy = if skip_taskbar {
            tauri::ActivationPolicy::Accessory
        } else {
            tauri::ActivationPolicy::Regular
        };
        let _ = app_handle.set_activation_policy(policy);
    }

    let dashboard_aot = load_dashboard_always_on_top(&app_handle);
    for (label, win) in app_handle.webview_windows() {
        let win_clone = win.clone();
        let note_id = label.strip_prefix("note_").map(|s| s.to_string());
        let note_aot = note_id
            .as_deref()
            .and_then(|id| load_note_window_prefs(&app_handle, id))
            .and_then(|p| p.always_on_top)
            .unwrap_or(false);
        let should_aot = if label == "main" {
            dashboard_aot
        } else {
            note_aot
        };
        let _ = win.run_on_main_thread(move || {
            let _ = win_clone.set_skip_taskbar(skip_taskbar);
            #[cfg(target_os = "linux")]
            linux_windowing::apply_taskbar_visibility_live(&win_clone, skip_taskbar);
            if should_aot {
                let _ = apply_always_on_top(&win_clone, true, note_id.as_deref());
            }
        });
    }
    Ok(())
}

const NOTE_MIN_WIDTH: f64 = 240.0;
const NOTE_MIN_HEIGHT: f64 = 280.0;
const NOTE_SHADED_HEIGHT: f64 = 48.0;

pub(crate) fn app_window_icon() -> Option<tauri::image::Image<'static>> {
    tauri::image::Image::from_bytes(include_bytes!("../icons/128x128.png"))
        .map(|img| img.to_owned())
        .ok()
}

fn note_min_size_for(shaded: bool) -> tauri::Size {
    let min_h = if shaded {
        NOTE_SHADED_HEIGHT
    } else {
        NOTE_MIN_HEIGHT
    };
    tauri::Size::Logical(tauri::LogicalSize::new(NOTE_MIN_WIDTH, min_h))
}

#[tauri::command]
pub(crate) fn set_note_shaded(
    window: tauri::WebviewWindow,
    shaded: bool,
    expanded_height: Option<f64>,
) -> Result<(), String> {
    let scale = window.scale_factor().unwrap_or(1.0).max(0.5);
    let current_w = window
        .inner_size()
        .map(|s| (s.width as f64 / scale).max(NOTE_MIN_WIDTH))
        .unwrap_or(280.0);
    let target_h = if shaded {
        NOTE_SHADED_HEIGHT
    } else {
        expanded_height.unwrap_or(300.0).max(NOTE_MIN_HEIGHT)
    };
    let _ = window.set_min_size(Some(note_min_size_for(shaded)));
    window
        .set_size(tauri::Size::Logical(tauri::LogicalSize::new(
            current_w, target_h,
        )))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Clone, Copy)]
struct NoteWindowPrefs {
    x: Option<f64>,
    y: Option<f64>,
    width: f64,
    height: f64,
    always_on_top: bool,
    shaded: bool,
}

fn load_default_note_size(app_handle: &tauri::AppHandle) -> (f64, f64) {
    let fallback = (280.0, 300.0);
    let Ok(path) = get_settings_path(app_handle) else {
        return fallback;
    };
    let Ok(settings_json) = fs::read_to_string(&path) else {
        return fallback;
    };
    let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&settings_json) else {
        return fallback;
    };
    let default_size = parsed.get("defaultSize");
    let w = default_size
        .and_then(|s| s.get("width"))
        .and_then(|v| v.as_f64())
        .unwrap_or(fallback.0);
    let h = default_size
        .and_then(|s| s.get("height"))
        .and_then(|v| v.as_f64())
        .unwrap_or(fallback.1);
    (w, h)
}

struct StoredNoteWindowPrefs {
    x: Option<f64>,
    y: Option<f64>,
    width: Option<f64>,
    height: Option<f64>,
    always_on_top: Option<bool>,
    shaded: Option<bool>,
}

fn load_note_window_prefs(app_handle: &tauri::AppHandle, id: &str) -> Option<StoredNoteWindowPrefs> {
    let path = get_notes_path(app_handle).ok()?;
    if !path.exists() {
        return None;
    }
    let notes_json = fs::read_to_string(&path).ok()?;
    let notes = parse_notes_array(&notes_json).ok()?;
    notes
        .into_iter()
        .find(|note| note.get("id").and_then(|v| v.as_str()) == Some(id))
        .map(|note| StoredNoteWindowPrefs {
            x: note.get("x").and_then(|v| v.as_f64()),
            y: note.get("y").and_then(|v| v.as_f64()),
            width: note.get("width").and_then(|v| v.as_f64()),
            height: note.get("height").and_then(|v| v.as_f64()),
            always_on_top: note.get("alwaysOnTop").and_then(|v| v.as_bool()),
            shaded: note.get("shaded").and_then(|v| v.as_bool()),
        })
}

fn resolve_note_window_prefs(
    app_handle: &tauri::AppHandle,
    id: &str,
    x: Option<f64>,
    y: Option<f64>,
    width: Option<f64>,
    height: Option<f64>,
    always_on_top: Option<bool>,
) -> NoteWindowPrefs {
    let (default_w, default_h) = load_default_note_size(app_handle);
    let stored = load_note_window_prefs(app_handle, id);

    let resolved_x = x.or_else(|| stored.as_ref().and_then(|s| s.x));
    let resolved_y = y.or_else(|| stored.as_ref().and_then(|s| s.y));
    let resolved_w = width
        .or_else(|| stored.as_ref().and_then(|s| s.width))
        .unwrap_or(default_w)
        .max(NOTE_MIN_WIDTH);
    let resolved_shaded = stored.as_ref().and_then(|s| s.shaded).unwrap_or(false);
    let resolved_h = if resolved_shaded {
        NOTE_SHADED_HEIGHT
    } else {
        height
            .or_else(|| stored.as_ref().and_then(|s| s.height))
            .unwrap_or(default_h)
            .max(NOTE_MIN_HEIGHT)
    };
    let resolved_aot = always_on_top
        .or_else(|| stored.as_ref().and_then(|s| s.always_on_top))
        .unwrap_or(false);

    NoteWindowPrefs {
        x: resolved_x,
        y: resolved_y,
        width: resolved_w,
        height: resolved_h,
        always_on_top: resolved_aot,
        shaded: resolved_shaded,
    }
}

fn apply_note_geometry(win: &tauri::WebviewWindow, prefs: NoteWindowPrefs) {
    let _ = win.set_min_size(Some(note_min_size_for(prefs.shaded)));
    let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize::new(
        prefs.width,
        prefs.height,
    )));
    if let (Some(px), Some(py)) = (prefs.x, prefs.y) {
        let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
            px, py,
        )));
    }
}

#[cfg(target_os = "linux")]
fn present_window_on_top(
    window: &tauri::WebviewWindow,
    pull_to_current_workspace: bool,
    restore_pos: Option<(f64, f64)>,
) {
    linux_windowing::present_window_cleanly(window, pull_to_current_workspace, restore_pos);
}

#[cfg(not(target_os = "linux"))]
fn present_window_on_top(
    window: &tauri::WebviewWindow,
    _pull_to_current_workspace: bool,
    restore_pos: Option<(f64, f64)>,
) {
    if let Some((px, py)) = restore_pos {
        let _ = window.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
            px, py,
        )));
    }
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}


/// Show, unminimize, and raise the dashboard window cleanly on the current workspace.
pub(crate) fn focus_main_window(app: &tauri::AppHandle) {
    let aot = load_dashboard_always_on_top(app);
    let skip_taskbar = !read_setting_bool(app, "notesInTaskbar", true);
    let persisted = load_persisted_dashboard_bounds(app);
    if let Some(window) = app.get_webview_window("main") {
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            let _ = win.set_skip_taskbar(skip_taskbar);
            #[cfg(target_os = "linux")]
            linux_windowing::configure_taskbar_visibility(&win, skip_taskbar);
            let restore_pos = persisted.and_then(|(_, p)| p);
            if let Some(((w, h), _)) = persisted {
                if !STANDALONE_PALETTE_ACTIVE.load(std::sync::atomic::Ordering::SeqCst) {
                    let _ = win.set_min_size(Some(tauri::LogicalSize::new(480.0, 480.0)));
                    let _ = win.set_size(tauri::LogicalSize::new(w, h));
                }
            }
            present_window_on_top(&win, true, restore_pos);
            if aot {
                let _ = apply_always_on_top(&win, true, None);
            }
        });
    }
}

fn reveal_note_window_now(
    window: tauri::WebviewWindow,
    note_id: String,
    prefs: NoteWindowPrefs,
) {
    let win = window.clone();
    let _ = window.run_on_main_thread(move || {
        if win.is_visible().unwrap_or(false) {
            return;
        }
        apply_note_geometry(&win, prefs);
        let pos = prefs.x.zip(prefs.y);
        present_window_on_top(&win, false, pos);
        let _ = apply_always_on_top(&win, prefs.always_on_top, Some(&note_id));
    });
}

// Spawns a new independent note window with specific position, size, and always-on-top state.
// Must be `async` so WebviewWindowBuilder::build() runs off the main UI thread (prevents WebView2 deadlock on Windows).
#[tauri::command]
pub(crate) async fn open_note_window(
    app_handle: tauri::AppHandle,
    id: String,
    x: Option<f64>,
    y: Option<f64>,
    width: Option<f64>,
    height: Option<f64>,
    always_on_top: Option<bool>,
) -> Result<(), String> {
    let label = format!("note_{}", id);
    let skip_taskbar = !read_setting_bool(&app_handle, "notesInTaskbar", true);
    let prefs = resolve_note_window_prefs(&app_handle, &id, x, y, width, height, always_on_top);

    // If the window already exists, pull it to the current workspace at its position, raise cleanly, and apply always-on-top
    if let Some(win) = app_handle.get_webview_window(&label) {
        let win_clone = win.clone();
        let id_clone = id.clone();
        win.run_on_main_thread(move || {
            let was_visible = win_clone.is_visible().unwrap_or(false);
            let _ = win_clone.set_min_size(Some(note_min_size_for(prefs.shaded)));
            let _ = win_clone.set_skip_taskbar(skip_taskbar);
            #[cfg(target_os = "linux")]
            linux_windowing::configure_taskbar_visibility(&win_clone, skip_taskbar);
            if !was_visible {
                apply_note_geometry(&win_clone, prefs);
            }
            let pos = if was_visible { None } else { prefs.x.zip(prefs.y) };
            present_window_on_top(&win_clone, true, pos);
            let _ = apply_always_on_top(&win_clone, prefs.always_on_top, Some(&id_clone));
        })
        .map_err(|e| e.to_string())?;
        return Ok(());
    }

    let window_title = format!("CarrotNote|{}", id);
    let reveal_id = id.clone();
    let min_h = if prefs.shaded {
        NOTE_SHADED_HEIGHT
    } else {
        NOTE_MIN_HEIGHT
    };

    let mut win_builder = tauri::WebviewWindowBuilder::new(
        &app_handle,
        &label,
        tauri::WebviewUrl::App(format!("note.html?id={}", id).into()),
    )
    .title(&window_title)
    .inner_size(prefs.width, prefs.height)
    .min_inner_size(NOTE_MIN_WIDTH, min_h)
    .decorations(false)
    .transparent(true)
    .shadow(cfg!(not(target_os = "windows")))
    .background_color(Color(0, 0, 0, 0))
    .resizable(true)
    .visible(false)
    .skip_taskbar(skip_taskbar)
    .on_page_load(move |window, payload| {
        if payload.event() != PageLoadEvent::Finished {
            return;
        }
        reveal_note_window_now(window, reveal_id.clone(), prefs);
    });
    if let Some(icon) = app_window_icon() {
        win_builder = win_builder.icon(icon).map_err(|e| e.to_string())?;
    }
    if let (Some(px), Some(py)) = (prefs.x, prefs.y) {
        win_builder = win_builder.position(px, py);
    }

    if prefs.always_on_top {
        win_builder = win_builder.always_on_top(true);
    }

    let win = win_builder.build().map_err(|e| e.to_string())?;

    #[cfg(target_os = "linux")]
    linux_windowing::configure_transparent_window(&win);
    #[cfg(target_os = "linux")]
    linux_windowing::configure_taskbar_visibility(&win, skip_taskbar);

    // Hook window destruction to update status in notes.json and notify dashboard
    let app_handle_clone = app_handle.clone();
    let id_clone = id.clone();
    win.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            let _ = update_note_open_status(&app_handle_clone, &id_clone, false);
        }
    });

    Ok(())
}

#[tauri::command]
pub(crate) fn reveal_note_window(
    app_handle: tauri::AppHandle,
    id: String,
    always_on_top: Option<bool>,
) -> Result<(), String> {
    let label = format!("note_{}", id);
    let win = app_handle
        .get_webview_window(&label)
        .ok_or_else(|| format!("Note window '{}' not found", label))?;
    let prefs = resolve_note_window_prefs(&app_handle, &id, None, None, None, None, always_on_top);

    if win.is_visible().unwrap_or(false) {
        let win_clone = win.clone();
        let id_clone = id.clone();
        win.run_on_main_thread(move || {
            present_window_on_top(&win_clone, true, None);
            let _ = apply_always_on_top(&win_clone, prefs.always_on_top, Some(&id_clone));
        })
        .map_err(|e| e.to_string())?;
        return Ok(());
    }

    reveal_note_window_now(win, id, prefs);
    Ok(())
}

// Closes an active note window programmatically
#[tauri::command]
pub(crate) async fn close_note_window(app_handle: tauri::AppHandle, id: String) -> Result<(), String> {
    let label = format!("note_{}", id);
    if let Some(win) = app_handle.get_webview_window(&label) {
        win.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn focus_open_note_windows(app_handle: tauri::AppHandle) -> Result<usize, String> {
    let mut focused = 0usize;
    for (label, win) in app_handle.webview_windows() {
        if label.starts_with("note_") {
            win.unminimize().ok();
            win.show().ok();
            win.set_focus().ok();
            focused += 1;
        }
    }
    Ok(focused)
}


type DashboardBounds = ((f64, f64), Option<(f64, f64)>);

static SAVED_DASHBOARD_BOUNDS: std::sync::Mutex<Option<DashboardBounds>> =
    std::sync::Mutex::new(None);
static STANDALONE_PALETTE_ACTIVE: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

fn dashboard_geometry_path(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    let dir = app.path().app_config_dir().ok()?;
    if !dir.exists() {
        let _ = std::fs::create_dir_all(&dir);
    }
    Some(dir.join("dashboard_geometry.json"))
}

pub(crate) fn load_persisted_dashboard_bounds(app: &tauri::AppHandle) -> Option<DashboardBounds> {
    if let Ok(guard) = SAVED_DASHBOARD_BOUNDS.lock() {
        if let Some(cached) = *guard {
            return Some(cached);
        }
    }
    let path = dashboard_geometry_path(app)?;
    let raw = std::fs::read_to_string(path).ok()?;
    let val: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let w = val.get("width")?.as_f64()?.max(480.0);
    let h = val.get("height")?.as_f64()?.max(480.0);
    let pos = match (val.get("x").and_then(|v| v.as_f64()), val.get("y").and_then(|v| v.as_f64())) {
        (Some(x), Some(y)) if x.is_finite() && y.is_finite() => Some((x, y)),
        _ => None,
    };
    let bounds = ((w, h), pos);
    if let Ok(mut guard) = SAVED_DASHBOARD_BOUNDS.lock() {
        *guard = Some(bounds);
    }
    Some(bounds)
}

pub(crate) fn capture_and_persist_dashboard_bounds(app: &tauri::AppHandle, win: &tauri::WebviewWindow) {
    if STANDALONE_PALETTE_ACTIVE.load(std::sync::atomic::Ordering::SeqCst) {
        return;
    }
    if !win.is_visible().unwrap_or(false) {
        return;
    }
    let scale = win.scale_factor().unwrap_or(1.0).max(0.5);
    let Ok(phys_size) = win.inner_size() else {
        return;
    };
    let w = phys_size.width as f64 / scale;
    let h = phys_size.height as f64 / scale;
    if w < 475.0 || h < 475.0 {
        return;
    }
    let pos = win
        .outer_position()
        .ok()
        .map(|p| (p.x as f64 / scale, p.y as f64 / scale));
    let bounds = ((w, h), pos);
    if let Ok(mut guard) = SAVED_DASHBOARD_BOUNDS.lock() {
        if *guard == Some(bounds) {
            return;
        }
        *guard = Some(bounds);
    }
    if let Some(path) = dashboard_geometry_path(app) {
        let payload = serde_json::json!({
            "width": w.round(),
            "height": h.round(),
            "x": pos.map(|(x, _)| x.round()),
            "y": pos.map(|(_, y)| y.round()),
        });
        let _ = std::fs::write(path, payload.to_string());
    }
}

pub(crate) fn apply_persisted_dashboard_bounds_on_startup(app: &tauri::AppHandle, win: &tauri::WebviewWindow) {
    let Some(((w, h), pos)) = load_persisted_dashboard_bounds(app) else {
        return;
    };
    let _ = win.set_min_size(Some(tauri::LogicalSize::new(480.0, 480.0)));
    let _ = win.set_size(tauri::LogicalSize::new(w, h));
    if let Some((px, py)) = pos {
        let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
            px, py,
        )));
    }
}

fn compute_centered_palette_pos(win: &tauri::WebviewWindow) -> Option<(f64, f64)> {
    let monitor = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| win.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor().max(0.5);
    let mp = monitor.position();
    let ms = monitor.size();
    let mx = mp.x as f64 / scale;
    let my = mp.y as f64 / scale;
    let mw = ms.width as f64 / scale;
    let mh = ms.height as f64 / scale;
    let x = mx + ((mw - 440.0) / 2.0).max(0.0);
    let y = my + ((mh - 420.0) / 2.0).max(0.0);
    Some((x, y))
}

pub(crate) fn enter_standalone_palette_size(app: &tauri::AppHandle) {
    // Capture current dashboard bounds (or load persisted ones if dashboard started hidden)
    if let Some(window) = app.get_webview_window("main") {
        capture_and_persist_dashboard_bounds(app, &window);
        let _ = load_persisted_dashboard_bounds(app);
        STANDALONE_PALETTE_ACTIVE.store(true, std::sync::atomic::Ordering::SeqCst);
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            let _ = win.set_min_size(Some(tauri::LogicalSize::new(420.0, 260.0)));
            let _ = win.set_size(tauri::LogicalSize::new(440.0, 420.0));
            if let Some((px, py)) = compute_centered_palette_pos(&win) {
                let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
                    px, py,
                )));
            }
        });
    }
}

pub(crate) fn show_standalone_palette(app: &tauri::AppHandle) {
    let aot = load_dashboard_always_on_top(app);
    let skip_taskbar = !read_setting_bool(app, "notesInTaskbar", true);
    if let Some(window) = app.get_webview_window("main") {
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            let _ = win.set_skip_taskbar(skip_taskbar);
            #[cfg(target_os = "linux")]
            linux_windowing::configure_taskbar_visibility(&win, skip_taskbar);
            let _ = win.set_min_size(Some(tauri::LogicalSize::new(420.0, 260.0)));
            let _ = win.set_size(tauri::LogicalSize::new(440.0, 420.0));
            let center_pos = compute_centered_palette_pos(&win);
            present_window_on_top(&win, true, center_pos);
            let _ = win.set_size(tauri::LogicalSize::new(440.0, 420.0));
            if aot {
                let _ = apply_always_on_top(&win, true, None);
            }
        });
    }
}

pub(crate) fn restore_dashboard_size(app: &tauri::AppHandle) -> Option<DashboardBounds> {
    STANDALONE_PALETTE_ACTIVE.store(false, std::sync::atomic::Ordering::SeqCst);
    let ((w, h), pos) = load_persisted_dashboard_bounds(app)?;
    if let Some(window) = app.get_webview_window("main") {
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            let _ = win.set_min_size(Some(tauri::LogicalSize::new(480.0, 480.0)));
            let _ = win.set_size(tauri::LogicalSize::new(w, h));
            if let Some((px, py)) = pos {
                let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(
                    px, py,
                )));
            }
        });
        // Re-confirm size & position once Mutter finishes remapping the window
        let win_deferred = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(80));
            let win_main = win_deferred.clone();
            let _ = win_deferred.run_on_main_thread(move || {
                if STANDALONE_PALETTE_ACTIVE.load(std::sync::atomic::Ordering::SeqCst) {
                    return;
                }
                let _ = win_main.set_min_size(Some(tauri::LogicalSize::new(480.0, 480.0)));
                let _ = win_main.set_size(tauri::LogicalSize::new(w, h));
                if let Some((px, py)) = pos {
                    let _ = win_main.set_position(tauri::Position::Logical(
                        tauri::LogicalPosition::new(px, py),
                    ));
                }
            });
        });
    }
    Some(((w, h), pos))
}

#[tauri::command]
pub(crate) fn open_dashboard(app_handle: tauri::AppHandle) -> Result<(), String> {
    let restored = restore_dashboard_size(&app_handle);
    if let Some(window) = app_handle.get_webview_window("main") {
        let _ = window.emit("show-dashboard", ());
    }
    if let Some(((w, h), pos)) = restored {
        let aot = load_dashboard_always_on_top(&app_handle);
        let skip_taskbar = !read_setting_bool(&app_handle, "notesInTaskbar", true);
        if let Some(window) = app_handle.get_webview_window("main") {
            let win = window.clone();
            let _ = window.run_on_main_thread(move || {
                let _ = win.set_skip_taskbar(skip_taskbar);
                #[cfg(target_os = "linux")]
                linux_windowing::configure_taskbar_visibility(&win, skip_taskbar);
                let _ = win.set_min_size(Some(tauri::LogicalSize::new(480.0, 480.0)));
                let _ = win.set_size(tauri::LogicalSize::new(w, h));
                present_window_on_top(&win, true, pos);
                let _ = win.set_size(tauri::LogicalSize::new(w, h));
                if aot {
                    let _ = apply_always_on_top(&win, true, None);
                }
            });
        }
    } else {
        focus_main_window(&app_handle);
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn hide_dashboard(app_handle: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app_handle.get_webview_window("main") {
        let _ = window.hide();
    }
    restore_dashboard_size(&app_handle);
    Ok(())
}

#[tauri::command]
pub(crate) fn close_all_note_windows(app_handle: tauri::AppHandle) -> Result<usize, String> {
    let mut closed = 0usize;
    for (label, window) in app_handle.webview_windows() {
        if label.starts_with("note_") {
            let _ = window.close();
            closed += 1;
        }
    }
    if let Ok(path) = get_notes_path(&app_handle) {
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(mut notes) = serde_json::from_str::<Vec<serde_json::Value>>(&raw) {
                for note in &mut notes {
                    if let Some(obj) = note.as_object_mut() {
                        obj.insert("isOpen".to_string(), serde_json::Value::Bool(false));
                    }
                }
                if let Ok(updated) = serde_json::to_string(&notes) {
                    let _ = fs::write(&path, &updated);
                }
            }
        }
    }
    let _ = app_handle.emit("notes-changed", ());
    Ok(closed)
}

