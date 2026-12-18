use std::fs;
use auto_launch::AutoLaunchBuilder;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    Emitter, Manager,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[cfg(target_os = "linux")]
use crate::linux_windowing;
use crate::attachments;
use crate::storage::get_settings_path;
use crate::windows::focus_main_window;

// Dynamically updates the system tray menu with lists of Pinned and Recent notes
pub(crate) fn update_tray_menu(app_handle: &tauri::AppHandle, notes_json: &str) -> Result<(), String> {
    let tray = match app_handle.tray_by_id("main_tray") {
        Some(t) => t,
        None => return Ok(()),
    };

    let notes: serde_json::Value = serde_json::from_str(notes_json)
        .map_err(|e| e.to_string())?;

    let notes_arr = match notes.as_array() {
        Some(arr) => arr,
        None => return Ok(()),
    };

    let mut pinned_notes = Vec::new();
    let mut recent_notes = Vec::new();

    for note in notes_arr {
        let id = note.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let title = note.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled Note");
        let pinned = note.get("pinned").and_then(|v| v.as_bool()).unwrap_or(false);
        
        if !id.is_empty() {
            if pinned {
                pinned_notes.push((id.to_string(), title.to_string()));
            } else {
                recent_notes.push((id.to_string(), title.to_string()));
            }
        }
    }

    pinned_notes.reverse();
    recent_notes.reverse();
    if recent_notes.len() > 5 {
        recent_notes.truncate(5);
    }

    let create_note_i = MenuItemBuilder::with_id("create_note", "Create New Note").build(app_handle).map_err(|e| e.to_string())?;
    let show_notes_i = MenuItemBuilder::with_id("show_notes", "Show All Notes").build(app_handle).map_err(|e| e.to_string())?;
    let quit_i = MenuItemBuilder::with_id("quit", "Quit").build(app_handle).map_err(|e| e.to_string())?;

    let mut menu_builder = MenuBuilder::new(app_handle)
        .item(&create_note_i)
        .item(&show_notes_i);

    if !pinned_notes.is_empty() {
        menu_builder = menu_builder.separator();
        let pinned_header = MenuItemBuilder::with_id("pinned_header", "★ Pinned Notes:")
            .enabled(false)
            .build(app_handle)
            .map_err(|e| e.to_string())?;
        menu_builder = menu_builder.item(&pinned_header);
        
        for (id, title) in pinned_notes {
            let item = MenuItemBuilder::with_id(format!("open_note_{}", id), format!("  {}", title))
                .build(app_handle)
                .map_err(|e| e.to_string())?;
            menu_builder = menu_builder.item(&item);
        }
    }

    if !recent_notes.is_empty() {
        menu_builder = menu_builder.separator();
        let recent_header = MenuItemBuilder::with_id("recent_header", "↺ Recent Notes:")
            .enabled(false)
            .build(app_handle)
            .map_err(|e| e.to_string())?;
        menu_builder = menu_builder.item(&recent_header);
        
        for (id, title) in recent_notes {
            let item = MenuItemBuilder::with_id(format!("open_note_{}", id), format!("  {}", title))
                .build(app_handle)
                .map_err(|e| e.to_string())?;
            menu_builder = menu_builder.item(&item);
        }
    }

    let menu = menu_builder
        .separator()
        .item(&quit_i)
        .build()
        .map_err(|e| e.to_string())?;

    tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    Ok(())
}


#[cfg(any(target_os = "windows", test))]
fn normalize_windows_exe_path(path: &str) -> String {
    if let Some(unc) = path.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{}", unc)
    } else if let Some(stripped) = path.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        path.to_string()
    }
}

fn build_auto_launch(app_handle: &tauri::AppHandle) -> Result<auto_launch::AutoLaunch, String> {
    let mut builder = AutoLaunchBuilder::new();
    builder.set_app_name(&app_handle.package_info().name);

    let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;

    #[cfg(target_os = "windows")]
    {
        let exe_path = normalize_windows_exe_path(&current_exe.to_string_lossy());
        builder.set_app_path(&exe_path);
        // Always register under HKCU\Software\Microsoft\Windows\CurrentVersion\Run so
        // enabling never requires elevation or gets stuck in HKLM after an installer launch.
        builder.set_windows_enable_mode(auto_launch::WindowsEnableMode::CurrentUser);
    }

    #[cfg(target_os = "macos")]
    {
        let exe_path = current_exe
            .canonicalize()
            .unwrap_or(current_exe)
            .to_string_lossy()
            .to_string();
        builder.set_app_path(&exe_path);
        builder.set_macos_launch_mode(auto_launch::MacOSLaunchMode::LaunchAgent);
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(appimage) = app_handle
            .env()
            .appimage
            .and_then(|p| p.to_str().map(|s| s.to_string()))
        {
            builder.set_app_path(&appimage);
        } else {
            builder.set_app_path(&current_exe.to_string_lossy());
        }
        builder.set_linux_launch_mode(auto_launch::LinuxLaunchMode::XdgAutostart);
    }

    builder.build().map_err(|e| e.to_string())
}

#[cfg(not(debug_assertions))]
pub(crate) fn refresh_autostart_if_enabled(app_handle: &tauri::AppHandle) {
    if let Ok(autolaunch) = build_auto_launch(app_handle) {
        if matches!(autolaunch.is_enabled(), Ok(true)) {
            let _ = autolaunch.enable();
        }
    }
}

#[tauri::command]
pub(crate) fn get_autostart_enabled(app_handle: tauri::AppHandle) -> Result<bool, String> {
    let autolaunch = build_auto_launch(&app_handle)?;
    autolaunch.is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn set_autostart_enabled(app_handle: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
    #[cfg(debug_assertions)]
    if enabled {
        return Err(
            "Start on Boot cannot be enabled from a debug/dev build; enable it from the installed app."
                .to_string(),
        );
    }

    let autolaunch = build_auto_launch(&app_handle)?;
    if enabled {
        autolaunch.enable().map_err(|e| e.to_string())?;
    } else {
        match autolaunch.disable() {
            Err(auto_launch::Error::Io(e)) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(e.to_string()),
            Ok(()) => {}
        }
    }
    autolaunch.is_enabled().map_err(|e| e.to_string())
}


pub(crate) fn send_desktop_notification(title: &str, body: &str) {
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("notify-send")
            .args([
                "--app-name=Carrot Notes",
                "--icon=carrotnotes",
                title,
                body,
            ])
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn();
    }

    #[cfg(target_os = "macos")]
    {
        let script = format!(
            "display notification {:?} with title {:?}",
            body, title
        );
        let _ = std::process::Command::new("osascript")
            .args(["-e", &script])
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn();
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let escape_xml = |s: &str| {
            s.replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;")
                .replace('"', "&quot;")
                .replace('\'', "&apos;")
        };
        let xml_title = escape_xml(title);
        let xml_body = escape_xml(body);
        let ps = format!(
            "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null; \
             $xml = New-Object Windows.Data.Xml.Dom.XmlDocument; \
             $xml.LoadXml('<toast><visual><binding template=\"ToastText02\"><text id=\"1\">{}</text><text id=\"2\">{}</text></binding></visual></toast>'); \
             $toast = [Windows.UI.Notifications.ToastNotification]::new($xml); \
             [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('CarrotNotes').Show($toast);",
            xml_title, xml_body
        );
        let _ = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn();
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        let _ = (title, body);
    }
}


#[tauri::command]
pub(crate) fn get_app_info(app_handle: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let data_dir = crate::storage::get_app_data_dir(&app_handle)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "dataDir": data_dir,
        "portable": crate::storage::is_portable_mode(),
    }))
}

#[tauri::command]
pub(crate) fn get_platform_info(app_handle: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let os = std::env::consts::OS;
    let (super_key_label, alt_key_label, primary_mod_label, primary_mod_symbol, path_sep) =
        match os {
            "windows" => ("Win", "Alt", "Ctrl", "Ctrl+", "\\"),
            "macos" => ("Cmd", "Option", "Cmd", "⌘", "/"),
            _ => ("Super", "Alt", "Ctrl", "Ctrl+", "/"),
        };

    let sample_sync_dir = if os == "windows" {
        dirs::document_dir()
            .map(|p| p.join("CarrotNotes").to_string_lossy().into_owned())
            .unwrap_or_else(|| "C:\\Users\\You\\Documents\\CarrotNotes".to_string())
    } else {
        "~/Documents/CarrotNotes".to_string()
    };

    let data_dir = crate::storage::get_app_data_dir(&app_handle)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();

    Ok(serde_json::json!({
        "os": os,
        "superKeyLabel": super_key_label,
        "altKeyLabel": alt_key_label,
        "primaryModLabel": primary_mod_label,
        "primaryModSymbol": primary_mod_symbol,
        "pathSep": path_sep,
        "sampleSyncDir": sample_sync_dir,
        "dataDir": data_dir,
    }))
}


pub(crate) fn open_target_in_os(target: &str) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let try_spawn = |program: &str, args: &[&str]| -> Result<(), std::io::Error> {
            let mut cmd = std::process::Command::new(program);
            cmd.args(args)
                .env_remove("GDK_BACKEND")
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null());
            if let Some(wl) = linux_windowing::original_wayland_display() {
                cmd.env("WAYLAND_DISPLAY", wl);
            }
            cmd.spawn().map(|_| ())
        };

        try_spawn("gio", &["open", target])
            .or_else(|_| try_spawn("xdg-open", &[target]))
            .map_err(|e| format!("Failed to open target: {}", e))
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(target)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Failed to open target: {}", e))
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", target])
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Failed to open target: {}", e))
    }
}

#[tauri::command]
pub(crate) fn open_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
) -> Result<(), String> {
    if !attachments::is_valid_attachment_filename(&filename) {
        return Err("Invalid attachment filename".to_string());
    }
    let safe_id = attachments::sanitize_note_id(&note_id)?;
    let config_dir = crate::storage::get_app_data_dir(&app_handle)?;
    let path = attachments::note_attachments_dir(&config_dir, &note_id)?.join(&filename);
    if !path.is_file() {
        return Err("Attachment file not found".to_string());
    }
    // Copy into a world-readable temp preview folder so sandboxed/Snap/Flatpak
    // image viewers (which block ~/.config/ dot-directories) can open it cleanly.
    let preview_dir = std::env::temp_dir().join("carrotnotes-preview");
    fs::create_dir_all(&preview_dir)
        .map_err(|e| format!("Failed to create preview dir: {}", e))?;
    let preview_path = preview_dir.join(format!("{}_{}", safe_id, filename));
    fs::copy(&path, &preview_path)
        .map_err(|e| format!("Failed to prepare image preview: {}", e))?;
    open_target_in_os(&preview_path.to_string_lossy())
}


#[tauri::command]
pub(crate) fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("mailto:"))
    {
        return Err("Unsupported URL scheme".to_string());
    }
    open_target_in_os(trimmed)
}

static LAST_SHORTCUT_TRIGGER: std::sync::Mutex<Option<std::time::Instant>> =
    std::sync::Mutex::new(None);
static ACTIVE_SHORTCUT_TRIGGER_KEY: std::sync::Mutex<Option<String>> =
    std::sync::Mutex::new(None);

fn extract_shortcut_trigger_key(shortcut_str: &str) -> Option<String> {
    shortcut_str
        .split('+')
        .map(str::trim)
        .rfind(|s| !s.is_empty())
        .map(|k| {
            let lower = k.to_ascii_lowercase();
            lower
                .strip_prefix("key")
                .filter(|rest| rest.len() == 1)
                .unwrap_or(&lower)
                .to_string()
        })
}

pub(crate) fn open_command_palette_inner(app_handle: &tauri::AppHandle, from_global: bool) {
    if let Some(window) = app_handle.get_webview_window("main") {
        let dashboard_focused =
            window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false);
        let standalone = !dashboard_focused;
        let trigger_key = if from_global {
            ACTIVE_SHORTCUT_TRIGGER_KEY
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .unwrap_or_default()
        } else {
            String::new()
        };
        let _ = window.emit(
            "open-command-palette",
            serde_json::json!({
                "standalone": standalone,
                "fromGlobal": from_global,
                "triggerKey": trigger_key,
            }),
        );
        if standalone {
            crate::windows::enter_standalone_palette_size(app_handle);
            // Brief 35ms yield so WebKitGTK applies body.palette-only-mode before mapping
            let app_clone = app_handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(35));
                crate::windows::show_standalone_palette(&app_clone);
            });
        } else {
            focus_main_window(app_handle);
        }
    }
}

#[tauri::command]
pub(crate) fn open_command_palette(app_handle: tauri::AppHandle) -> Result<(), String> {
    open_command_palette_inner(&app_handle, false);
    Ok(())
}

pub(crate) fn trigger_shortcut_action(app_handle: &tauri::AppHandle, action: &str) {
    // Debounce 250ms so if both X11 XGrabKey and the Wayland GlobalShortcuts portal
    // fire on an X11 window, the action only executes once.
    if let Ok(mut guard) = LAST_SHORTCUT_TRIGGER.lock() {
        let now = std::time::Instant::now();
        if let Some(prev) = *guard {
            if now.duration_since(prev) < std::time::Duration::from_millis(250) {
                return;
            }
        }
        *guard = Some(now);
    }

    if action == "toggle_dashboard" {
        if let Some(window) = app_handle.get_webview_window("main") {
            let visible = window.is_visible().unwrap_or(false);
            let focused = window.is_focused().unwrap_or(false);
            if visible && focused {
                let _ = window.hide();
            } else {
                crate::windows::restore_dashboard_size(app_handle);
                let _ = window.emit("show-dashboard", ());
                focus_main_window(app_handle);
            }
        }
    } else if action == "command_palette" {
        open_command_palette_inner(app_handle, true);
    } else if let Some(window) = app_handle.get_webview_window("main") {
        let _ = window.emit("create-note", ());
    }
}

fn register_global_shortcut_inner(
    app_handle: &tauri::AppHandle,
    enabled: bool,
    shortcut_str: &str,
    action: &str,
) -> Result<String, String> {
    let gs = app_handle.global_shortcut();
    let _ = gs.unregister_all();

    if !enabled {
        if let Ok(mut guard) = ACTIVE_SHORTCUT_TRIGGER_KEY.lock() {
            *guard = None;
        }
        #[cfg(target_os = "linux")]
        if crate::linux_windowing::original_wayland_display().is_some() {
            crate::wayland_shortcuts::sync_wayland_shortcut(
                app_handle.clone(),
                false,
                "",
                action,
            );
        }
        return Ok("Global shortcut disabled".to_string());
    }

    let trimmed = shortcut_str.trim();
    if trimmed.is_empty() {
        return Err("Shortcut cannot be empty".to_string());
    }

    let parsed: Shortcut = trimmed
        .parse()
        .map_err(|e| format!("Invalid shortcut '{}': {:?}", trimmed, e))?;
    if let Ok(mut guard) = ACTIVE_SHORTCUT_TRIGGER_KEY.lock() {
        *guard = extract_shortcut_trigger_key(trimmed);
    }
    let action_owned = action.to_string();

    let x11_result = gs.on_shortcut(parsed, move |app, _shortcut, event| {
        if event.state() != ShortcutState::Pressed {
            return;
        }
        trigger_shortcut_action(app, &action_owned);
    });

    #[cfg(target_os = "linux")]
    let on_wayland = crate::linux_windowing::original_wayland_display().is_some();
    #[cfg(not(target_os = "linux"))]
    let on_wayland = false;

    #[cfg(target_os = "linux")]
    if on_wayland {
        crate::wayland_shortcuts::sync_wayland_shortcut(
            app_handle.clone(),
            true,
            trimmed,
            action,
        );
    }

    if let Err(e) = x11_result {
        if !on_wayland {
            return Err(format!(
                "Could not register {} (may already be in use by your desktop): {}",
                trimmed, e
            ));
        }
        log::warn!(
            "X11 global shortcut registration failed under Wayland (portal active): {}",
            e
        );
    }

    Ok(format!("Active: {}", trimmed))
}


#[tauri::command]
pub(crate) fn quit_app(app_handle: tauri::AppHandle) {
    app_handle.exit(0);
}

#[tauri::command]
pub(crate) fn restart_app(app_handle: tauri::AppHandle) {
    app_handle.restart();
}

#[tauri::command]
pub(crate) fn apply_global_shortcut(
    app_handle: tauri::AppHandle,
    enabled: bool,
    shortcut: String,
    action: String,
) -> Result<String, String> {
    register_global_shortcut_inner(&app_handle, enabled, &shortcut, &action)
}

pub(crate) fn restore_saved_global_shortcut(app_handle: &tauri::AppHandle) {
    let Ok(path) = get_settings_path(app_handle) else {
        return;
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return;
    };
    let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return;
    };
    let Some(gs) = parsed.get("globalShortcut") else {
        return;
    };
    let enabled = gs.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
    if !enabled {
        return;
    }
    let shortcut = gs
        .get("shortcut")
        .and_then(|v| v.as_str())
        .unwrap_or("Alt+Shift+N");
    let action = gs
        .get("action")
        .and_then(|v| v.as_str())
        .unwrap_or("create_note");

    if let Err(err) = register_global_shortcut_inner(app_handle, true, shortcut, action) {
        log::warn!("Failed to restore saved global shortcut: {}", err);
    }
}


#[tauri::command]
pub(crate) fn send_reminder_notification(title: String, body: String) {
    send_desktop_notification(&title, &body);
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_windows_exe_path_strips_verbatim_prefixes() {
        assert_eq!(
            normalize_windows_exe_path(r"\\?\C:\Users\Shaker\AppData\Local\carrotnotes\carrotnotes.exe"),
            r"C:\Users\Shaker\AppData\Local\carrotnotes\carrotnotes.exe"
        );
        assert_eq!(
            normalize_windows_exe_path(r"\\?\UNC\server\share\carrotnotes.exe"),
            r"\\server\share\carrotnotes.exe"
        );
        assert_eq!(
            normalize_windows_exe_path(r"C:\Program Files\carrotnotes\carrotnotes.exe"),
            r"C:\Program Files\carrotnotes\carrotnotes.exe"
        );
    }
}
