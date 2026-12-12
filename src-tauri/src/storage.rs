use std::fs;
use std::path::{Path, PathBuf};
use tauri::{Emitter, Manager};
use tauri_plugin_dialog::DialogExt;

use crate::{attachments, portability, snapshots};

// Helper to get the notes path in the user's config folder
pub(crate) fn get_notes_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let mut path = app_handle
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?;
    
    // Ensure the folder exists
    if !path.exists() {
        fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    }
    
    path.push("notes.json");
    Ok(path)
}


// Update note open status in notes.json
pub(crate) fn update_note_open_status(app_handle: &tauri::AppHandle, id: &str, is_open: bool) -> Result<(), String> {
    let path = get_notes_path(app_handle)?;
    if path.exists() {
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        if let Ok(mut notes) = serde_json::from_str::<serde_json::Value>(&content) {
            if let Some(arr) = notes.as_array_mut() {
                let mut updated = false;
                for note in arr {
                    if let Some(note_id) = note.get("id").and_then(|i| i.as_str()) {
                        if note_id == id {
                            note["isOpen"] = serde_json::Value::Bool(is_open);
                            updated = true;
                            break;
                        }
                    }
                }
                if updated {
                    let notes_json = serde_json::to_string(&notes).map_err(|e| e.to_string())?;
                    fs::write(&path, &notes_json).map_err(|e| e.to_string())?;
                    let _ = crate::system::update_tray_menu(app_handle, &notes_json);
                    let _ = app_handle.emit("notes-changed", ());
                }
            }
        }
    }
    Ok(())
}

// Helper to get the settings path
pub(crate) fn get_settings_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
    let mut path = app_handle
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?;
    
    if !path.exists() {
        fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    }
    
    path.push("settings.json");
    Ok(path)
}

// Load notes from notes.json
#[tauri::command]
pub(crate) fn load_notes(app_handle: tauri::AppHandle) -> Result<String, String> {
    let path = get_notes_path(&app_handle)?;
    if !path.exists() {
        return Ok("[]".to_string());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

pub(crate) fn read_snapshot_config(app_handle: &tauri::AppHandle) -> snapshots::SnapshotConfig {
    let mut cfg = snapshots::SnapshotConfig::default();
    let Ok(path) = get_settings_path(app_handle) else {
        return cfg;
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return cfg;
    };
    let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return cfg;
    };
    if let Some(obj) = parsed.get("localSnapshots").and_then(|v| v.as_object()) {
        if let Some(enabled) = obj.get("enabled").and_then(|v| v.as_bool()) {
            cfg.enabled = enabled;
        }
        if let Some(mins) = obj.get("intervalMinutes").and_then(|v| v.as_u64()) {
            cfg.interval_secs = mins.clamp(1, 10080) * 60;
        }
        if let Some(max_c) = obj.get("maxCount").and_then(|v| v.as_u64()) {
            cfg.max_count = (max_c as usize).clamp(1, 200);
        }
        if let Some(on_del) = obj.get("onDelete").and_then(|v| v.as_bool()) {
            cfg.on_delete = on_del;
        }
    }
    cfg
}

// Save notes to notes.json
#[tauri::command]
pub(crate) fn save_notes(app_handle: tauri::AppHandle, notes_json: String) -> Result<(), String> {
    let path = get_notes_path(&app_handle)?;
    let previous_json = fs::read_to_string(&path).ok();
    fs::write(&path, &notes_json).map_err(|e| e.to_string())?;
    if let Ok(config_dir) = app_handle.path().app_config_dir() {
        let cfg = read_snapshot_config(&app_handle);
        let _ = snapshots::maybe_auto_snapshot_with_config(
            &config_dir,
            previous_json.as_deref(),
            &notes_json,
            cfg,
        );
        // Prune after snapshot creation so pre-delete safety snapshots retain their images
        let _ = attachments::prune_unused_attachments(&config_dir, &notes_json);
    }
    let _ = crate::system::update_tray_menu(&app_handle, &notes_json);
    Ok(())
}

#[tauri::command]
pub(crate) fn list_local_snapshots(app_handle: tauri::AppHandle) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    let list = snapshots::list_snapshots(&config_dir)?;
    serde_json::to_string(&list).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn create_local_snapshot(app_handle: tauri::AppHandle) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    let notes_path = get_notes_path(&app_handle)?;
    let current = if notes_path.exists() {
        fs::read_to_string(&notes_path).map_err(|e| e.to_string())?
    } else {
        "[]".to_string()
    };
    let meta = snapshots::create_manual_snapshot(&config_dir, &current)?;
    serde_json::to_string(&meta).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn restore_local_snapshot(app_handle: tauri::AppHandle, filename: String) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    let snapshot_json = snapshots::read_snapshot(&config_dir, &filename)?;
    let notes_path = get_notes_path(&app_handle)?;

    // Take a pre-restore safety snapshot of the current notes so rollback is itself undoable
    if notes_path.exists() {
        if let Ok(current) = fs::read_to_string(&notes_path) {
            if current != snapshot_json {
                let _ = snapshots::create_manual_snapshot(&config_dir, &current);
            }
        }
    }

    fs::write(&notes_path, &snapshot_json).map_err(|e| e.to_string())?;
    let _ = crate::system::update_tray_menu(&app_handle, &snapshot_json);
    let _ = app_handle.emit("notes-changed", ());
    Ok(snapshot_json)
}

#[tauri::command]
pub(crate) fn save_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
    base64_data: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    attachments::save_attachment(&config_dir, &note_id, &filename, &base64_data)
}

#[tauri::command]
pub(crate) fn read_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    attachments::read_attachment_data_url(&config_dir, &note_id, &filename)
}

#[tauri::command]
pub(crate) fn delete_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
) -> Result<(), String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    attachments::delete_attachment(&config_dir, &note_id, &filename)
}

#[tauri::command]
pub(crate) fn save_note_attachment_from_path(
    app_handle: tauri::AppHandle,
    note_id: String,
    file_path: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    let (filename, data_url, alt) =
        attachments::save_attachment_from_path(&config_dir, &note_id, Path::new(&file_path))?;
    Ok(serde_json::json!({
        "filename": filename,
        "dataUrl": data_url,
        "alt": alt,
    })
    .to_string())
}

#[tauri::command]
pub(crate) async fn pick_and_save_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
) -> Result<String, String> {
    let app_clone = app_handle.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("Insert Image")
            .add_filter("Images", &["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {}", e))?;

    let Some(file_path) = picked else {
        return Ok(serde_json::json!({ "cancelled": true }).to_string());
    };
    let src = file_path
        .into_path()
        .map_err(|e| format!("Invalid image path: {}", e))?;
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    let (filename, data_url, alt) =
        attachments::save_attachment_from_path(&config_dir, &note_id, &src)?;
    Ok(serde_json::json!({
        "cancelled": false,
        "filename": filename,
        "dataUrl": data_url,
        "alt": alt,
    })
    .to_string())
}

#[tauri::command]
pub(crate) fn delete_local_snapshot(app_handle: tauri::AppHandle, filename: String) -> Result<(), String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    snapshots::delete_snapshot(&config_dir, &filename)?;
    if let Ok(notes_path) = get_notes_path(&app_handle) {
        if let Ok(notes_json) = fs::read_to_string(&notes_path) {
            let _ = attachments::prune_unused_attachments(&config_dir, &notes_json);
        }
    }
    Ok(())
}

// Load settings from settings.json
#[tauri::command]
pub(crate) fn load_settings(app_handle: tauri::AppHandle) -> Result<String, String> {
    let path = get_settings_path(&app_handle)?;
    if !path.exists() {
        return Ok("{}".to_string());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

// Save settings to settings.json
#[tauri::command]
pub(crate) fn save_settings(app_handle: tauri::AppHandle, settings_json: String) -> Result<(), String> {
    let path = get_settings_path(&app_handle)?;
    fs::write(path, settings_json).map_err(|e| e.to_string())
}


pub(crate) fn read_setting_bool(app: &tauri::AppHandle, key: &str, default: bool) -> bool {
    get_settings_path(app)
        .ok()
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|val| val.get(key).and_then(|v| v.as_bool()))
        .unwrap_or(default)
}

pub(crate) fn read_setting_str(app: &tauri::AppHandle, key: &str, default: &str) -> String {
    get_settings_path(app)
        .ok()
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|val| val.get(key).and_then(|v| v.as_str()).map(|s| s.to_string()))
        .unwrap_or_else(|| default.to_string())
}

pub(crate) fn load_dashboard_always_on_top(app: &tauri::AppHandle) -> bool {
    read_setting_bool(app, "dashboardAlwaysOnTop", false)
}


#[tauri::command]
pub(crate) async fn export_notes_zip(app: tauri::AppHandle, notes_json: String) -> Result<String, String> {
    let app_clone = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("Export Carrot Notes Backup")
            .set_file_name("carrotnotes-backup.zip")
            .add_filter("ZIP Archive", &["zip"])
            .blocking_save_file()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {}", e))?;

    let Some(file_path) = picked else {
        return Ok(serde_json::json!({ "cancelled": true }).to_string());
    };
    let dest = file_path
        .into_path()
        .map_err(|e| format!("Invalid destination path: {}", e))?;

    let config_dir = app.path().app_config_dir().ok();
    let count = portability::write_notes_zip_with_attachments(
        &notes_json,
        &dest,
        config_dir.as_deref(),
    )?;
    Ok(serde_json::json!({
        "cancelled": false,
        "path": dest.to_string_lossy(),
        "count": count,
    })
    .to_string())
}

#[tauri::command]
pub(crate) async fn import_notes_zip(app: tauri::AppHandle) -> Result<String, String> {
    let app_clone = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("Import Carrot Notes Backup (.zip)")
            .add_filter("ZIP Archive", &["zip"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {}", e))?;

    let Some(file_path) = picked else {
        return Ok(serde_json::json!({ "cancelled": true, "notes": [] }).to_string());
    };
    let src = file_path
        .into_path()
        .map_err(|e| format!("Invalid zip path: {}", e))?;

    let config_dir = app.path().app_config_dir().ok();
    let (kind, notes) =
        portability::read_notes_zip_with_attachments(&src, config_dir.as_deref())?;
    Ok(serde_json::json!({
        "cancelled": false,
        "path": src.to_string_lossy(),
        "kind": kind,
        "notes": notes,
    })
    .to_string())
}

#[tauri::command]
pub(crate) async fn export_markdown_folder(
    app: tauri::AppHandle,
    notes_json: String,
) -> Result<String, String> {
    let app_clone = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("Choose Destination for Markdown Export Folder")
            .blocking_pick_folder()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {}", e))?;

    let Some(folder_path) = picked else {
        return Ok(serde_json::json!({ "cancelled": true }).to_string());
    };
    let parent_dir = folder_path
        .into_path()
        .map_err(|e| format!("Invalid folder path: {}", e))?;

    let config_dir = app.path().app_config_dir().ok();
    let (count, created_dir) = portability::write_markdown_folder_with_attachments(
        &notes_json,
        &parent_dir,
        config_dir.as_deref(),
    )?;
    Ok(serde_json::json!({
        "cancelled": false,
        "dir": created_dir.to_string_lossy(),
        "count": count,
    })
    .to_string())
}

#[tauri::command]
pub(crate) async fn import_markdown_folder(app: tauri::AppHandle) -> Result<String, String> {
    let app_clone = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app_clone
            .dialog()
            .file()
            .set_title("Import Markdown Folder")
            .blocking_pick_folder()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {}", e))?;

    let Some(folder_path) = picked else {
        return Ok(serde_json::json!({ "cancelled": true, "notes": [] }).to_string());
    };
    let dir = folder_path
        .into_path()
        .map_err(|e| format!("Invalid folder path: {}", e))?;

    let config_dir = app.path().app_config_dir().ok();
    let notes = portability::read_markdown_folder_with_attachments(&dir, config_dir.as_deref())?;
    Ok(serde_json::json!({
        "cancelled": false,
        "dir": dir.to_string_lossy(),
        "notes": notes,
    })
    .to_string())
}

