use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::thread;

use zbus::blocking::{Connection, Proxy};
use zbus::zvariant::{OwnedObjectPath, OwnedValue, Str, Value};

static ACTIVE_GENERATION: AtomicU64 = AtomicU64::new(0);
static ACTIVE_SESSION_PATH: Mutex<Option<String>> = Mutex::new(None);

/// Convert Tauri/Electron-style shortcut strings (e.g. `Alt+Shift+N`, `Ctrl+Space`,
/// `Super+Shift+K`) into XDG Desktop Portal `GlobalShortcuts` `preferred_trigger` format
/// (e.g. `ALT+SHIFT+n`, `CTRL+space`, `LOGO+SHIFT+k`).
pub fn tauri_shortcut_to_xdg_trigger(shortcut: &str) -> String {
    let mut parts: Vec<String> = Vec::new();
    for raw in shortcut.split('+') {
        let token = raw.trim();
        if token.is_empty() {
            continue;
        }
        let lower = token.to_ascii_lowercase();
        let mapped = match lower.as_str() {
            "ctrl" | "control" | "commandorcontrol" | "cmdorctrl" => "CTRL".to_string(),
            "alt" | "option" => "ALT".to_string(),
            "shift" => "SHIFT".to_string(),
            "super" | "meta" | "cmd" | "command" | "win" | "logo" => "LOGO".to_string(),
            "space" => "space".to_string(),
            "enter" | "return" => "Return".to_string(),
            "esc" | "escape" => "Escape".to_string(),
            "tab" => "Tab".to_string(),
            "backspace" => "BackSpace".to_string(),
            "delete" | "del" => "Delete".to_string(),
            "up" | "arrowup" => "Up".to_string(),
            "down" | "arrowdown" => "Down".to_string(),
            "left" | "arrowleft" => "Left".to_string(),
            "right" | "arrowright" => "Right".to_string(),
            _ if lower.starts_with('f')
                && lower.len() <= 3
                && lower[1..].chars().all(|c| c.is_ascii_digit()) =>
            {
                token.to_ascii_uppercase()
            }
            _ if token.len() == 1 => lower,
            _ => token.to_string(),
        };
        parts.push(mapped);
    }
    parts.join("+")
}

fn action_description(action: &str) -> &'static str {
    match action {
        "toggle_dashboard" => "Toggle Carrot Notes Dashboard",
        "command_palette" => "Open Carrot Notes Command Palette",
        _ => "Create New Carrot Note",
    }
}

fn close_previous_session() {
    let prev = ACTIVE_SESSION_PATH
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());
    let Some(path) = prev else {
        return;
    };
    if let Ok(conn) = Connection::session() {
        if let Ok(proxy) = Proxy::new(
            &conn,
            "org.freedesktop.portal.Desktop",
            path.as_str(),
            "org.freedesktop.portal.Session",
        ) {
            let _: Result<(), _> = proxy.call("Close", &());
        }
    }
}

/// Register or clear a native Wayland global shortcut via `org.freedesktop.portal.GlobalShortcuts`
/// (supported on GNOME 48+ / Ubuntu and KDE Plasma 6). Runs asynchronously on a background thread
/// so UI calls never block if the desktop shows a one-time permission prompt.
pub fn sync_wayland_shortcut(
    app_handle: tauri::AppHandle,
    enabled: bool,
    shortcut_str: &str,
    action: &str,
) {
    let gen = ACTIVE_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    close_previous_session();

    if !enabled {
        return;
    }

    let trigger = tauri_shortcut_to_xdg_trigger(shortcut_str);
    if trigger.is_empty() {
        return;
    }

    let action_owned = action.to_string();
    let desc = action_description(action).to_string();

    thread::spawn(move || {
        if let Err(err) = run_portal_session(app_handle, gen, trigger, action_owned, desc) {
            log::warn!("Wayland GlobalShortcuts portal unavailable/failed: {}", err);
        }
    });
}

fn portal_request_path(conn: &Connection, handle_token: &str) -> Result<String, String> {
    let unique = conn
        .unique_name()
        .ok_or_else(|| "D-Bus connection missing unique name".to_string())?;
    let sender = unique.as_str().trim_start_matches(':').replace('.', "_");
    Ok(format!(
        "/org/freedesktop/portal/desktop/request/{}/{}",
        sender, handle_token
    ))
}

fn run_portal_session(
    app_handle: tauri::AppHandle,
    gen: u64,
    trigger: String,
    action: String,
    description: String,
) -> Result<(), String> {
    let conn = Connection::session().map_err(|e| format!("D-Bus session error: {}", e))?;
    let portal = Proxy::new(
        &conn,
        "org.freedesktop.portal.Desktop",
        "/org/freedesktop/portal/desktop",
        "org.freedesktop.portal.GlobalShortcuts",
    )
    .map_err(|e| format!("GlobalShortcuts proxy error: {}", e))?;

    let token = format!("carrotnotes_gs_{}_{}", std::process::id(), gen);
    let session_token = format!("carrotnotes_sess_{}_{}", std::process::id(), gen);

    // Subscribe to the deterministic Request::Response path BEFORE calling CreateSession
    // (per XDG Desktop Portal spec) so fast portal replies are never missed.
    let expected_req_path = portal_request_path(&conn, &token)?;
    let req_proxy = Proxy::new(
        &conn,
        "org.freedesktop.portal.Desktop",
        expected_req_path.as_str(),
        "org.freedesktop.portal.Request",
    )
    .map_err(|e| format!("Request proxy error: {}", e))?;
    let mut responses = req_proxy
        .receive_signal("Response")
        .map_err(|e| format!("Response signal error: {}", e))?;

    let mut create_opts: HashMap<&str, Value<'_>> = HashMap::new();
    create_opts.insert("handle_token", Value::from(token.as_str()));
    create_opts.insert("session_handle_token", Value::from(session_token.as_str()));

    let _req_path: OwnedObjectPath = portal
        .call("CreateSession", &(create_opts,))
        .map_err(|e| format!("CreateSession failed: {}", e))?;

    let response_msg = responses
        .next()
        .ok_or_else(|| "CreateSession response stream closed".to_string())?;
    let (code, results): (u32, HashMap<String, OwnedValue>) = response_msg
        .body()
        .deserialize()
        .map_err(|e| format!("CreateSession deserialize error: {}", e))?;
    if code != 0 {
        return Err(format!("CreateSession rejected with code {}", code));
    }

    let session_handle_str: String = results
        .get("session_handle")
        .and_then(|v| <&str>::try_from(v).ok().map(String::from))
        .ok_or_else(|| "CreateSession response missing session_handle".to_string())?;

    if ACTIVE_GENERATION.load(Ordering::SeqCst) != gen {
        return Ok(());
    }
    if let Ok(mut guard) = ACTIVE_SESSION_PATH.lock() {
        *guard = Some(session_handle_str.clone());
    }

    let session_obj_path = OwnedObjectPath::try_from(session_handle_str.as_str())
        .map_err(|e| format!("Invalid session path: {}", e))?;

    // Subscribe to Activated BEFORE calling BindShortcuts so we never miss early events
    let activated_stream = portal
        .receive_signal("Activated")
        .map_err(|e| format!("Activated signal error: {}", e))?;

    let shortcut_id_str = format!(
        "carrotnotes_{}_{}",
        action,
        trigger
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .collect::<String>()
    );

    let mut shortcut_meta: HashMap<&str, Value<'_>> = HashMap::new();
    shortcut_meta.insert("description", Value::from(description.as_str()));
    shortcut_meta.insert("preferred_trigger", Value::from(trigger.as_str()));

    let shortcuts: Vec<(&str, HashMap<&str, Value<'_>>)> =
        vec![(shortcut_id_str.as_str(), shortcut_meta)];

    let bind_token = format!("carrotnotes_bind_{}_{}", std::process::id(), gen);
    let mut bind_opts: HashMap<&str, Value<'_>> = HashMap::new();
    bind_opts.insert("handle_token", Value::from(bind_token.as_str()));

    let _bind_req: OwnedObjectPath = portal
        .call(
            "BindShortcuts",
            &(session_obj_path, shortcuts, Str::from(""), bind_opts),
        )
        .map_err(|e| format!("BindShortcuts failed: {}", e))?;

    log::info!(
        "Wayland GlobalShortcuts portal bound '{}' ({}) on session {}",
        trigger,
        action,
        session_handle_str
    );

    for msg in activated_stream {
        if ACTIVE_GENERATION.load(Ordering::SeqCst) != gen {
            break;
        }
        let Ok((evt_session, shortcut_id, _ts, _opts)): Result<
            (OwnedObjectPath, String, u64, HashMap<String, OwnedValue>),
            _,
        > = msg.body().deserialize()
        else {
            continue;
        };
        if evt_session.as_str() == session_handle_str && shortcut_id == shortcut_id_str {
            let app_main = app_handle.clone();
            let action_main = action.clone();
            let _ = app_handle.run_on_main_thread(move || {
                crate::system::trigger_shortcut_action(&app_main, &action_main);
            });
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_tauri_shortcuts_to_xdg_triggers() {
        assert_eq!(tauri_shortcut_to_xdg_trigger("Alt+Shift+N"), "ALT+SHIFT+n");
        assert_eq!(
            tauri_shortcut_to_xdg_trigger("Ctrl+Alt+Space"),
            "CTRL+ALT+space"
        );
        assert_eq!(tauri_shortcut_to_xdg_trigger("Super+K"), "LOGO+k");
        assert_eq!(tauri_shortcut_to_xdg_trigger("Ctrl+F12"), "CTRL+F12");
    }
}
