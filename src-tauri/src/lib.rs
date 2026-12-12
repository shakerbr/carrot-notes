use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{TrayIconBuilder, TrayIconEvent},
    webview::{Color, PageLoadEvent},
    Emitter, Manager,
};
use auto_launch::AutoLaunchBuilder;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[cfg(target_os = "linux")]
pub mod linux_windowing;
pub mod attachments;
pub mod portability;
mod snapshots;
mod webdav;

// Helper to get the notes path in the user's config folder
fn get_notes_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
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

// Helper to resolve paths like ~/Documents or ~\Documents
fn resolve_path(path_str: &str) -> PathBuf {
    if path_str == "~" || path_str.starts_with("~/") || path_str.starts_with("~\\") {
        if let Some(home) = dirs::home_dir() {
            if path_str == "~" {
                return home;
            } else {
                return home.join(&path_str[2..]);
            }
        }
    }
    PathBuf::from(path_str)
}

fn sanitize_filename(name: &str) -> String {
    let sanitized: String = name.chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    sanitized.trim().to_string()
}

const BACKUP_FILENAME: &str = "carrotnotes_backup.json";
const DELETED_SUBDIR: &str = "deleted";

fn note_md_filename(title: &str, id: &str) -> String {
    format!("{}_{}.md", sanitize_filename(title), id)
}

fn extract_note_id_from_md_filename(filename: &str) -> Option<String> {
    if !filename.ends_with(".md") {
        return None;
    }
    let base = &filename[..filename.len() - 3];
    base.rfind("_note_")
        .map(|idx| base[idx + 1..].to_string())
}

fn parse_notes_array(notes_json: &str) -> Result<Vec<serde_json::Value>, String> {
    let value: serde_json::Value = serde_json::from_str(notes_json)
        .map_err(|e| format!("Failed to parse notes JSON: {}", e))?;
    value
        .as_array()
        .cloned()
        .ok_or_else(|| "Notes JSON is not an array".to_string())
}

fn load_backup_notes(backup_path: &Path) -> Result<Vec<serde_json::Value>, String> {
    if !backup_path.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(backup_path)
        .map_err(|e| format!("Failed to read sync backup: {}", e))?;
    parse_notes_array(&content)
}

fn find_md_for_id(target_dir: &Path, id: &str) -> Option<PathBuf> {
    let entries = fs::read_dir(target_dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path.file_name()?.to_str()?;
        if extract_note_id_from_md_filename(name).as_deref() == Some(id) {
            return Some(path);
        }
    }
    None
}

fn title_from_md_filename(filename: &str) -> String {
    let base = filename.strip_suffix(".md").unwrap_or(filename);
    if let Some(idx) = base.rfind("_note_") {
        let title = base[..idx].replace('_', " ");
        if title.trim().is_empty() {
            "Untitled Note".to_string()
        } else {
            title
        }
    } else {
        "Untitled Note".to_string()
    }
}

fn build_minimal_note_from_md(path: &Path, id: &str) -> Option<serde_json::Value> {
    let content = fs::read_to_string(path).ok()?;
    let filename = path.file_name()?.to_str()?;
    Some(serde_json::json!({
        "id": id,
        "title": title_from_md_filename(filename),
        "content": content,
        "isTemporary": false,
        "isOpen": false
    }))
}

fn archive_note_to_deleted(
    target_dir: &Path,
    note: &serde_json::Value,
    root_md: Option<&Path>,
) -> Result<(), String> {
    let deleted_dir = target_dir.join(DELETED_SUBDIR);
    fs::create_dir_all(&deleted_dir)
        .map_err(|e| format!("Failed to create deleted directory: {}", e))?;

    let id = note
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    let json_path = deleted_dir.join(format!("{}.json", id));
    fs::write(
        &json_path,
        serde_json::to_string_pretty(note).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("Failed to write deleted note metadata: {}", e))?;

    if let Some(md_path) = root_md {
        if md_path.exists() {
            let file_name = md_path
                .file_name()
                .ok_or_else(|| "Invalid markdown path".to_string())?;
            let dest = deleted_dir.join(file_name);
            if dest.exists() {
                fs::remove_file(&dest).ok();
            }
            if fs::rename(md_path, &dest).is_err() {
                fs::copy(md_path, &dest)
                    .and_then(|_| fs::remove_file(md_path))
                    .map_err(|e| format!("Failed to move note markdown to deleted: {}", e))?;
            }
        }
    }

    Ok(())
}

fn remove_root_md_files_for_id(target_dir: &Path, id: &str) -> Result<(), String> {
    let entries = match fs::read_dir(target_dir) {
        Ok(entries) => entries,
        Err(_) => return Ok(()),
    };

    let bundle_suffix_double = format!("__{}", id);
    let bundle_suffix_bracket = format!("[{}]", id);
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if path.is_file() {
            if extract_note_id_from_md_filename(name).as_deref() == Some(id) {
                fs::remove_file(&path).ok();
            }
        } else if path.is_dir()
            && (name.ends_with(&bundle_suffix_double) || name.ends_with(&bundle_suffix_bracket))
        {
            fs::remove_dir_all(&path).ok();
        }
    }

    Ok(())
}

fn archive_removed_notes(
    target_dir: &Path,
    old_backup_notes: &[serde_json::Value],
    active_ids: &HashSet<String>,
) -> Result<(), String> {
    for old_note in old_backup_notes {
        let Some(id) = old_note.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        if active_ids.contains(id) {
            continue;
        }
        let md_path = find_md_for_id(target_dir, id);
        archive_note_to_deleted(target_dir, old_note, md_path.as_deref())?;
    }
    Ok(())
}

fn archive_orphan_markdown_files(
    target_dir: &Path,
    active_ids: &HashSet<String>,
    old_backup_notes: &[serde_json::Value],
) -> Result<(), String> {
    let entries = match fs::read_dir(target_dir) {
        Ok(entries) => entries,
        Err(_) => return Ok(()),
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name == BACKUP_FILENAME || !name.ends_with(".md") {
            continue;
        }
        let Some(id) = extract_note_id_from_md_filename(name) else {
            continue;
        };
        if active_ids.contains(&id) {
            continue;
        }

        let note = old_backup_notes
            .iter()
            .find(|note| note.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            .cloned()
            .or_else(|| build_minimal_note_from_md(&path, &id));

        if let Some(note) = note {
            archive_note_to_deleted(target_dir, &note, Some(&path))?;
        }
    }

    Ok(())
}

// Update note open status in notes.json
fn update_note_open_status(app_handle: &tauri::AppHandle, id: &str, is_open: bool) -> Result<(), String> {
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
                    let _ = update_tray_menu(app_handle, &notes_json);
                    let _ = app_handle.emit("notes-changed", ());
                }
            }
        }
    }
    Ok(())
}

// Helper to get the settings path
fn get_settings_path(app_handle: &tauri::AppHandle) -> Result<PathBuf, String> {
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
fn load_notes(app_handle: tauri::AppHandle) -> Result<String, String> {
    let path = get_notes_path(&app_handle)?;
    if !path.exists() {
        return Ok("[]".to_string());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

fn read_snapshot_config(app_handle: &tauri::AppHandle) -> snapshots::SnapshotConfig {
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
fn save_notes(app_handle: tauri::AppHandle, notes_json: String) -> Result<(), String> {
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
    let _ = update_tray_menu(&app_handle, &notes_json);
    Ok(())
}

#[tauri::command]
fn list_local_snapshots(app_handle: tauri::AppHandle) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    let list = snapshots::list_snapshots(&config_dir)?;
    serde_json::to_string(&list).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_local_snapshot(app_handle: tauri::AppHandle) -> Result<String, String> {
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
fn restore_local_snapshot(app_handle: tauri::AppHandle, filename: String) -> Result<String, String> {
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
    let _ = update_tray_menu(&app_handle, &snapshot_json);
    let _ = app_handle.emit("notes-changed", ());
    Ok(snapshot_json)
}

#[tauri::command]
fn save_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
    base64_data: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    attachments::save_attachment(&config_dir, &note_id, &filename, &base64_data)
}

#[tauri::command]
fn read_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    attachments::read_attachment_data_url(&config_dir, &note_id, &filename)
}

#[tauri::command]
fn delete_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
) -> Result<(), String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    attachments::delete_attachment(&config_dir, &note_id, &filename)
}

#[tauri::command]
fn save_note_attachment_from_path(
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
async fn pick_and_save_note_attachment(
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
fn delete_local_snapshot(app_handle: tauri::AppHandle, filename: String) -> Result<(), String> {
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
    snapshots::delete_snapshot(&config_dir, &filename)?;
    if let Ok(notes_path) = get_notes_path(&app_handle) {
        if let Ok(notes_json) = fs::read_to_string(&notes_path) {
            let _ = attachments::prune_unused_attachments(&config_dir, &notes_json);
        }
    }
    Ok(())
}

// Dynamically updates the system tray menu with lists of Pinned and Recent notes
fn update_tray_menu(app_handle: &tauri::AppHandle, notes_json: &str) -> Result<(), String> {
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

// Load settings from settings.json
#[tauri::command]
fn load_settings(app_handle: tauri::AppHandle) -> Result<String, String> {
    let path = get_settings_path(&app_handle)?;
    if !path.exists() {
        return Ok("{}".to_string());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

// Save settings to settings.json
#[tauri::command]
fn save_settings(app_handle: tauri::AppHandle, settings_json: String) -> Result<(), String> {
    let path = get_settings_path(&app_handle)?;
    fs::write(path, settings_json).map_err(|e| e.to_string())
}

fn notes_json_for_sync(notes_json: &str) -> Result<String, String> {
    let notes_arr = parse_notes_array(notes_json)?;
    let filtered: Vec<_> = notes_arr
        .into_iter()
        .filter(|note| {
            !note
                .get("isTemporary")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
        })
        .collect();

    serde_json::to_string(&filtered).map_err(|e| format!("Failed to serialize notes JSON: {}", e))
}

// Sync notes to local folder (temporary notes are excluded; deleted notes move to deleted/)
#[tauri::command]
fn sync_to_local_directory(
    app_handle: tauri::AppHandle,
    dir_path: String,
    notes_json: String,
) -> Result<(), String> {
    if dir_path.trim().is_empty() {
        return Err("Directory path is empty".to_string());
    }

    let notes_json = notes_json_for_sync(&notes_json)?;
    let new_notes = parse_notes_array(&notes_json)?;

    let target_dir = resolve_path(&dir_path);
    if !target_dir.exists() {
        fs::create_dir_all(&target_dir).map_err(|e| format!("Failed to create sync directory: {}", e))?;
    }

    let backup_path = target_dir.join(BACKUP_FILENAME);
    let old_backup_notes = load_backup_notes(&backup_path)?;

    let active_ids: HashSet<String> = new_notes
        .iter()
        .filter_map(|note| note.get("id").and_then(|v| v.as_str()).map(String::from))
        .collect();

    archive_removed_notes(&target_dir, &old_backup_notes, &active_ids)?;
    archive_orphan_markdown_files(&target_dir, &active_ids, &old_backup_notes)?;

    fs::write(&backup_path, &notes_json)
        .map_err(|e| format!("Failed to write master backup file: {}", e))?;

    let config_dir = app_handle.path().app_config_dir().ok();

    for note in &new_notes {
        let id = note.get("id").and_then(|v| v.as_str()).unwrap_or("unknown");
        let title = note
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("Untitled Note");
        let content = note.get("content").and_then(|v| v.as_str()).unwrap_or("");

        let referenced = attachments::extract_referenced_attachments(content);
        let att_files: Vec<String> = config_dir
            .as_deref()
            .map(|cfg| {
                attachments::list_note_attachments(cfg, id)
                    .into_iter()
                    .filter(|f| referenced.contains(f))
                    .collect()
            })
            .unwrap_or_default();

        remove_root_md_files_for_id(&target_dir, id)?;

        if !att_files.is_empty() {
            let safe_title = {
                let s = sanitize_filename(title);
                if s.is_empty() { "Untitled Note".to_string() } else { s }
            };
            let bundle_dir = target_dir.join(format!("{}__{}", safe_title, id));
            fs::create_dir_all(&bundle_dir)
                .map_err(|e| format!("Failed to create note bundle folder: {}", e))?;
            fs::write(bundle_dir.join("note.md"), content)
                .map_err(|e| format!("Failed to write bundled markdown note: {}", e))?;
            if let Some(cfg) = config_dir.as_deref() {
                if let Ok(src_att) = attachments::note_attachments_dir(cfg, id) {
                    for att_name in &att_files {
                        let src_file = src_att.join(att_name);
                        if src_file.is_file() {
                            let _ = fs::copy(&src_file, bundle_dir.join(att_name));
                        }
                    }
                }
            }
        } else {
            let filename = note_md_filename(title, id);
            let file_path = target_dir.join(&filename);
            fs::write(file_path, content)
                .map_err(|e| format!("Failed to write markdown note: {}", e))?;
        }
    }

    Ok(())
}

fn prepare_restored_note(mut note: serde_json::Value) -> Result<String, String> {
    if let Some(obj) = note.as_object_mut() {
        obj.insert("isOpen".to_string(), serde_json::Value::Bool(false));
        if !obj.contains_key("isTemporary") {
            obj.insert("isTemporary".to_string(), serde_json::Value::Bool(false));
        }
    }
    serde_json::to_string(&note).map_err(|e| e.to_string())
}

fn collect_restorable_notes(
    current_notes_json: &str,
    backup_notes: &[serde_json::Value],
    deleted_dir: Option<&Path>,
) -> Result<Vec<serde_json::Value>, String> {
    let current_notes = parse_notes_array(current_notes_json).unwrap_or_default();
    let current_by_id: HashMap<String, &serde_json::Value> = current_notes
        .iter()
        .filter_map(|note| {
            note.get("id")
                .and_then(|v| v.as_str())
                .map(|id| (id.to_string(), note))
        })
        .collect();

    let mut results: Vec<serde_json::Value> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    for sync_note in backup_notes {
        let Some(id) = sync_note.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        if id.is_empty() {
            continue;
        }

        let sync_title = sync_note
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("Untitled Note");
        let sync_content = sync_note
            .get("content")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        if let Some(current) = current_by_id.get(id) {
            let current_title = current
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let current_content = current
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if sync_title != current_title || sync_content != current_content {
                results.push(serde_json::json!({
                    "id": id,
                    "title": sync_title,
                    "source": "sync",
                    "reason": "modified_locally"
                }));
                seen_ids.insert(id.to_string());
            }
        } else {
            results.push(serde_json::json!({
                "id": id,
                "title": sync_title,
                "source": "sync",
                "reason": "deleted_locally"
            }));
            seen_ids.insert(id.to_string());
        }
    }

    if let Some(deleted_dir) = deleted_dir {
        if deleted_dir.exists() {
            for entry in fs::read_dir(deleted_dir).map_err(|e| e.to_string())? {
                let path = entry.map_err(|e| e.to_string())?.path();
                if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
                    continue;
                }
                let Some(id) = path.file_stem().and_then(|stem| stem.to_str()) else {
                    continue;
                };
                if seen_ids.contains(id) || current_by_id.contains_key(id) {
                    continue;
                }

                let note: serde_json::Value = serde_json::from_str(
                    &fs::read_to_string(&path).map_err(|e| e.to_string())?,
                )
                .map_err(|e| format!("Failed to parse deleted note metadata: {}", e))?;

                results.push(serde_json::json!({
                    "id": id,
                    "title": note.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled Note"),
                    "source": "deleted",
                    "reason": "archived"
                }));
                seen_ids.insert(id.to_string());
            }
        }
    }

    Ok(results)
}

#[tauri::command]
fn list_restorable_sync_notes(dir_path: String, current_notes_json: String) -> Result<String, String> {
    let target_dir = resolve_path(&dir_path);
    if !target_dir.exists() {
        return Ok("[]".to_string());
    }

    let backup_path = target_dir.join(BACKUP_FILENAME);
    let backup_notes = load_backup_notes(&backup_path)?;
    let deleted_dir = target_dir.join(DELETED_SUBDIR);
    let results = collect_restorable_notes(&current_notes_json, &backup_notes, Some(&deleted_dir))?;
    serde_json::to_string(&results).map_err(|e| e.to_string())
}

fn build_cloud_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {}", e))
}

async fn fetch_cloud_sync_notes(endpoint: String, token: String) -> Result<Vec<serde_json::Value>, String> {
    if endpoint.trim().is_empty() {
        return Err("Cloud endpoint URL is empty".to_string());
    }

    let client = build_cloud_http_client()?;
    let request = apply_cloud_auth(
        client.get(&endpoint).header("Accept", "application/json"),
        &token,
    );

    let res = request.send().await.map_err(|e| e.to_string())?;
    let status = res.status();
    let body = res.text().await.map_err(|e| e.to_string())?;

    if !status.is_success() {
        return Err(format!("Cloud fetch failed (Status {}): {}", status, body));
    }

    parse_notes_array(&body)
}

#[tauri::command]
async fn list_restorable_cloud_notes(
    endpoint: String,
    token: String,
    current_notes_json: String,
) -> Result<String, String> {
    let backup_notes = fetch_cloud_sync_notes(endpoint, token).await?;
    let results = collect_restorable_notes(&current_notes_json, &backup_notes, None)?;
    serde_json::to_string(&results).map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_restorable_webdav_notes(
    url: String,
    username: String,
    password: String,
    current_notes_json: String,
) -> Result<String, String> {
    let backup_notes = webdav::pull_notes(&url, &username, &password).await?;
    let results = collect_restorable_notes(&current_notes_json, &backup_notes, None)?;
    serde_json::to_string(&results).map_err(|e| e.to_string())
}

#[tauri::command]
fn restore_note_from_sync(dir_path: String, note_id: String, source: String) -> Result<String, String> {
    let target_dir = resolve_path(&dir_path);
    let mut note = match source.as_str() {
        "deleted" => {
            let json_path = target_dir
                .join(DELETED_SUBDIR)
                .join(format!("{}.json", note_id));
            if !json_path.exists() {
                return Err(format!("Deleted note {} was not found in sync folder", note_id));
            }
            serde_json::from_str(
                &fs::read_to_string(&json_path).map_err(|e| e.to_string())?,
            )
            .map_err(|e| format!("Failed to parse deleted note metadata: {}", e))?
        }
        _ => {
            let backup_path = target_dir.join(BACKUP_FILENAME);
            load_backup_notes(&backup_path)?
                .into_iter()
                .find(|note| note.get("id").and_then(|v| v.as_str()) == Some(note_id.as_str()))
                .ok_or_else(|| format!("Note {} was not found in sync backup", note_id))?
        }
    };

    if source == "deleted" {
        if let Some(md_path) = find_md_for_id(&target_dir.join(DELETED_SUBDIR), &note_id) {
            if let Ok(content) = fs::read_to_string(&md_path) {
                if let Some(obj) = note.as_object_mut() {
                    obj.insert("content".to_string(), serde_json::Value::String(content));
                }
            }
        }
    }

    prepare_restored_note(note)
}

#[tauri::command]
async fn restore_note_from_cloud(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
    note_id: String,
) -> Result<String, String> {
    let mut backup_notes = fetch_cloud_sync_notes(endpoint, token).await?;
    if let Ok(config_dir) = app_handle.path().app_config_dir() {
        attachments::extract_and_strip_embedded_attachments(&config_dir, &mut backup_notes);
    }
    let note = backup_notes
        .into_iter()
        .find(|note| note.get("id").and_then(|v| v.as_str()) == Some(note_id.as_str()))
        .ok_or_else(|| format!("Note {} was not found in cloud sync backup", note_id))?;

    prepare_restored_note(note)
}

#[tauri::command]
async fn restore_note_from_webdav(
    app_handle: tauri::AppHandle,
    url: String,
    username: String,
    password: String,
    note_id: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().ok();
    let backup_notes =
        webdav::pull_notes_with_attachments(&url, &username, &password, config_dir.as_deref())
            .await?;
    let note = backup_notes
        .into_iter()
        .find(|note| note.get("id").and_then(|v| v.as_str()) == Some(note_id.as_str()))
        .ok_or_else(|| format!("Note {} was not found in WebDAV sync backup", note_id))?;

    prepare_restored_note(note)
}

fn clear_directory_contents(dir: &Path) -> Result<usize, String> {
    if !dir.exists() {
        return Ok(0);
    }

    let mut removed = 0usize;
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.is_dir() {
            fs::remove_dir_all(&path).map_err(|e| e.to_string())?;
        } else {
            fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
        removed += 1;
    }

    Ok(removed)
}

#[tauri::command]
fn clean_local_sync_trash(dir_path: String) -> Result<String, String> {
    if dir_path.trim().is_empty() {
        return Err("Directory path is empty".to_string());
    }

    let target_dir = resolve_path(&dir_path);
    let deleted_dir = target_dir.join(DELETED_SUBDIR);
    let removed = clear_directory_contents(&deleted_dir)?;

    Ok(format!(
        "Removed {} item(s) from local deleted folder",
        removed
    ))
}

#[tauri::command]
fn remove_all_local_sync(dir_path: String) -> Result<String, String> {
    if dir_path.trim().is_empty() {
        return Err("Directory path is empty".to_string());
    }

    let target_dir = resolve_path(&dir_path);
    if !target_dir.exists() {
        return Ok("Local sync folder is already empty".to_string());
    }

    let mut removed = 0usize;

    let backup_path = target_dir.join(BACKUP_FILENAME);
    if backup_path.exists() {
        fs::remove_file(&backup_path).map_err(|e| e.to_string())?;
        removed += 1;
    }

    if let Ok(entries) = fs::read_dir(&target_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().and_then(|ext| ext.to_str()) == Some("md") {
                fs::remove_file(&path).map_err(|e| e.to_string())?;
                removed += 1;
            } else if path.is_dir() && path.join("note.md").is_file() {
                fs::remove_dir_all(&path).map_err(|e| e.to_string())?;
                removed += 1;
            }
        }
    }

    let deleted_dir = target_dir.join(DELETED_SUBDIR);
    if deleted_dir.exists() {
        removed += clear_directory_contents(&deleted_dir)?;
        fs::remove_dir(&deleted_dir).ok();
    }

    Ok(format!("Removed all local sync content ({} items)", removed))
}

fn cloud_deleted_endpoint(endpoint: &str) -> String {
    endpoint.trim_end_matches('/').to_string() + "/deleted"
}

fn apply_cloud_auth(
    request: reqwest::RequestBuilder,
    token: &str,
) -> reqwest::RequestBuilder {
    if token.trim().is_empty() {
        request
    } else {
        request.header("Authorization", format!("Bearer {}", token))
    }
}

#[tauri::command]
async fn clean_cloud_sync_trash(endpoint: String, token: String) -> Result<String, String> {
    if endpoint.trim().is_empty() {
        return Err("Cloud endpoint URL is empty".to_string());
    }

    let delete_url = cloud_deleted_endpoint(&endpoint);
    let client = build_cloud_http_client()?;
    let request = apply_cloud_auth(client.delete(&delete_url), &token);
    let res = request.send().await.map_err(|e| e.to_string())?;

    let status = res.status();
    let body = res.text().await.unwrap_or_default();

    if status.is_success() {
        Ok("Cloud deleted folder cleaned".to_string())
    } else {
        Err(format!(
            "Cloud trash cleanup failed (Status {}): {}",
            status, body
        ))
    }
}

#[tauri::command]
async fn remove_all_cloud_sync(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
) -> Result<String, String> {
    sync_notes_to_cloud(app_handle, endpoint, token, "[]".to_string()).await?;
    Ok("All notes removed from cloud sync".to_string())
}

#[tauri::command]
async fn remove_all_webdav_sync(
    url: String,
    username: String,
    password: String,
) -> Result<String, String> {
    webdav::delete_backup(&url, &username, &password).await
}

// Cross-platform Always on Top setter
#[cfg(target_os = "linux")]
fn apply_always_on_top(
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
fn apply_always_on_top(
    window: &tauri::WebviewWindow,
    always_on_top: bool,
    _note_id: Option<&str>,
) -> Result<(), String> {
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_always_on_top(
    window: tauri::WebviewWindow,
    always_on_top: bool,
    note_id: Option<String>,
) -> Result<(), String> {
    apply_always_on_top(&window, always_on_top, note_id.as_deref())
}

#[tauri::command]
fn set_all_windows_skip_taskbar(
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

fn app_window_icon() -> Option<tauri::image::Image<'static>> {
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
fn set_note_shaded(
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

fn read_setting_bool(app: &tauri::AppHandle, key: &str, default: bool) -> bool {
    get_settings_path(app)
        .ok()
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|val| val.get(key).and_then(|v| v.as_bool()))
        .unwrap_or(default)
}

fn read_setting_str(app: &tauri::AppHandle, key: &str, default: &str) -> String {
    get_settings_path(app)
        .ok()
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|val| val.get(key).and_then(|v| v.as_str()).map(|s| s.to_string()))
        .unwrap_or_else(|| default.to_string())
}

fn load_dashboard_always_on_top(app: &tauri::AppHandle) -> bool {
    read_setting_bool(app, "dashboardAlwaysOnTop", false)
}

/// Show, unminimize, and raise the dashboard window cleanly on the current workspace.
fn focus_main_window(app: &tauri::AppHandle) {
    let aot = load_dashboard_always_on_top(app);
    let skip_taskbar = !read_setting_bool(app, "notesInTaskbar", true);
    if let Some(window) = app.get_webview_window("main") {
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            let _ = win.set_skip_taskbar(skip_taskbar);
            #[cfg(target_os = "linux")]
            linux_windowing::configure_taskbar_visibility(&win, skip_taskbar);
            present_window_on_top(&win, true, None);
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
async fn open_note_window(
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
fn reveal_note_window(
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
async fn close_note_window(app_handle: tauri::AppHandle, id: String) -> Result<(), String> {
    let label = format!("note_{}", id);
    if let Some(win) = app_handle.get_webview_window(&label) {
        win.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}


// Sync notes to cloud URL using HTTP POST (temporary notes are excluded)
#[tauri::command]
fn test_local_sync_dir(dir_path: String) -> Result<String, String> {
    if dir_path.trim().is_empty() {
        return Err("Local folder path is empty".to_string());
    }
    let target = resolve_path(&dir_path);
    if target.exists() {
        if !target.is_dir() {
            return Err("Path exists but is not a directory".to_string());
        }
        fs::read_dir(&target).map_err(|e| format!("Cannot access folder: {}", e))?;
        return Ok("Local folder is accessible".to_string());
    }

    let mut ancestor = target.parent();
    while let Some(parent) = ancestor {
        if parent.exists() {
            if parent.is_dir() {
                return Ok("Path is valid (folder will be created on first sync)".to_string());
            }
            return Err("Parent path is not a directory".to_string());
        }
        ancestor = parent.parent();
    }
    Err("Invalid local folder path".to_string())
}

#[tauri::command]
async fn test_cloud_sync_connection(endpoint: String, token: String) -> Result<String, String> {
    let notes = fetch_cloud_sync_notes(endpoint, token).await?;
    let count = notes.len();
    Ok(format!(
        "Connected ({} note{} on server)",
        count,
        if count == 1 { "" } else { "s" }
    ))
}

#[tauri::command]
async fn cloud_pull_notes(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
) -> Result<String, String> {
    let mut notes = fetch_cloud_sync_notes(endpoint, token).await?;
    if let Ok(config_dir) = app_handle.path().app_config_dir() {
        attachments::extract_and_strip_embedded_attachments(&config_dir, &mut notes);
    }
    serde_json::to_string(&notes).map_err(|e| e.to_string())
}

#[tauri::command]
async fn webdav_test_connection(
    url: String,
    username: String,
    password: String,
) -> Result<String, String> {
    webdav::test_connection(&url, &username, &password).await
}

#[tauri::command]
async fn webdav_pull_notes(
    app_handle: tauri::AppHandle,
    url: String,
    username: String,
    password: String,
) -> Result<String, String> {
    let config_dir = app_handle.path().app_config_dir().ok();
    let notes =
        webdav::pull_notes_with_attachments(&url, &username, &password, config_dir.as_deref())
            .await?;
    serde_json::to_string(&notes).map_err(|e| e.to_string())
}

#[tauri::command]
async fn webdav_push_notes(
    app_handle: tauri::AppHandle,
    url: String,
    username: String,
    password: String,
    notes_json: String,
) -> Result<String, String> {
    let filtered = notes_json_for_sync(&notes_json)?;
    let config_dir = app_handle.path().app_config_dir().ok();
    webdav::push_notes_with_attachments(
        &url,
        &username,
        &password,
        &filtered,
        config_dir.as_deref(),
    )
    .await
}

#[tauri::command]
async fn sync_notes_to_cloud(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
    notes_json: String,
) -> Result<String, String> {
    if endpoint.trim().is_empty() {
        return Err("Cloud endpoint URL is empty".to_string());
    }
    let filtered = notes_json_for_sync(&notes_json)?;
    let payload = if let Ok(config_dir) = app_handle.path().app_config_dir() {
        attachments::embed_referenced_attachments_in_notes_json(&config_dir, &filtered)?
    } else {
        filtered
    };
    let client = build_cloud_http_client()?;
    let request = apply_cloud_auth(
        client
            .post(&endpoint)
            .header("Content-Type", "application/json")
            .body(payload),
        &token,
    );
    let res = request.send().await.map_err(|e| e.to_string())?;

    let status = res.status();
    let body = res.text().await.map_err(|e| e.to_string())?;

    if status.is_success() {
        Ok(body)
    } else {
        Err(format!("Cloud sync failed (Status {}): {}", status, body))
    }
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
fn refresh_autostart_if_enabled(app_handle: &tauri::AppHandle) {
    if let Ok(autolaunch) = build_auto_launch(app_handle) {
        if matches!(autolaunch.is_enabled(), Ok(true)) {
            let _ = autolaunch.enable();
        }
    }
}

#[tauri::command]
fn get_autostart_enabled(app_handle: tauri::AppHandle) -> Result<bool, String> {
    let autolaunch = build_auto_launch(&app_handle)?;
    autolaunch.is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn set_autostart_enabled(app_handle: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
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

const GITHUB_RELEASES_LATEST_API: &str =
    "https://api.github.com/repos/shakerbr/carrot-notes/releases/latest";

fn parse_semver(version: &str) -> Option<(u64, u64, u64)> {
    let cleaned = version.trim().trim_start_matches('v').trim_start_matches('V');
    let core = cleaned.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

fn is_newer_version(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(cur), Some(lat)) => lat > cur,
        _ => false,
    }
}

fn send_desktop_notification(title: &str, body: &str) {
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

fn detect_install_mode() -> &'static str {
    #[cfg(target_os = "linux")]
    {
        if std::env::var("FLATPAK_ID")
            .map(|v| !v.trim().is_empty())
            .unwrap_or(false)
            || Path::new("/.flatpak-info").exists()
        {
            return "flatpak";
        }
        if std::env::var("APPIMAGE")
            .map(|v| !v.trim().is_empty())
            .unwrap_or(false)
        {
            return "appimage";
        }
        if Path::new("/usr/bin/dpkg").exists() {
            return "deb";
        }
        if Path::new("/usr/bin/rpm").exists() {
            return "rpm";
        }
        "browser"
    }
    #[cfg(target_os = "windows")]
    {
        "windows"
    }
    #[cfg(target_os = "macos")]
    {
        "dmg"
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "macos")))]
    {
        "browser"
    }
}

fn select_release_asset(
    assets: &[serde_json::Value],
    install_mode: &str,
) -> Option<(String, String)> {
    let find_matching = |predicate: &dyn Fn(&str) -> bool| -> Option<(String, String)> {
        assets.iter().find_map(|asset| {
            let name = asset.get("name")?.as_str()?;
            let url = asset.get("browser_download_url")?.as_str()?;
            if predicate(&name.to_lowercase()) {
                Some((name.to_string(), url.to_string()))
            } else {
                None
            }
        })
    };

    match install_mode {
        "appimage" => find_matching(&|n| n.ends_with(".appimage")),
        "deb" => find_matching(&|n| n.ends_with(".deb")),
        "rpm" => find_matching(&|n| n.ends_with(".rpm")),
        "windows" => find_matching(&|n| n.ends_with(".exe"))
            .or_else(|| find_matching(&|n| n.ends_with(".msi"))),
        "dmg" => find_matching(&|n| n.ends_with(".dmg")),
        _ => {
            #[cfg(target_os = "macos")]
            {
                find_matching(&|n| n.ends_with(".dmg"))
            }
            #[cfg(target_os = "windows")]
            {
                find_matching(&|n| n.ends_with(".exe"))
                    .or_else(|| find_matching(&|n| n.ends_with(".msi")))
            }
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            {
                find_matching(&|n| n.ends_with(".appimage") || n.ends_with(".deb") || n.ends_with(".rpm"))
            }
        }
    }
}

#[tauri::command]
async fn check_for_updates(notify: Option<bool>) -> Result<serde_json::Value, String> {
    let current_version = env!("CARGO_PKG_VERSION");
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent(format!("CarrotNotes/{}", current_version))
        .build()
        .map_err(|e| e.to_string())?;

    let res = client
        .get(GITHUB_RELEASES_LATEST_API)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Could not reach update server: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("Update check returned HTTP {}", res.status()));
    }

    let payload: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;
    let tag_name = payload
        .get("tag_name")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Release tag missing in response".to_string())?;
    let latest_version = tag_name.trim_start_matches('v').trim_start_matches('V');
    let release_url = payload
        .get("html_url")
        .and_then(|v| v.as_str())
        .unwrap_or("https://github.com/shakerbr/carrot-notes/releases/latest")
        .to_string();
    let release_notes = payload
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let assets = payload
        .get("assets")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let install_mode = detect_install_mode();
    let selected = select_release_asset(&assets, install_mode);
    let (asset_name, download_url, effective_mode) = match selected {
        Some((name, url)) => (name, url, install_mode),
        None => (String::new(), release_url.clone(), "browser"),
    };

    let update_available = is_newer_version(current_version, latest_version);
    if update_available && notify.unwrap_or(false) {
        send_desktop_notification(
            "Carrot Notes Update Available",
            &format!(
                "Version v{} is available (you have v{}). Open Carrot Notes to update.",
                latest_version, current_version
            ),
        );
    }

    Ok(serde_json::json!({
        "updateAvailable": update_available,
        "currentVersion": current_version,
        "latestVersion": latest_version,
        "releaseUrl": release_url,
        "downloadUrl": download_url,
        "assetName": asset_name,
        "installMode": effective_mode,
        "releaseNotes": release_notes,
    }))
}

#[tauri::command]
async fn install_update(
    app_handle: tauri::AppHandle,
    download_url: String,
    asset_name: String,
    install_mode: String,
) -> Result<String, String> {
    let trimmed_url = download_url.trim();
    if !(trimmed_url.starts_with("https://github.com/shakerbr/carrot-notes/")
        || trimmed_url.starts_with("https://objects.githubusercontent.com/"))
    {
        return Err("Untrusted update download URL".to_string());
    }

    if install_mode == "browser" || install_mode == "flatpak" || asset_name.trim().is_empty() {
        open_external_url(trimmed_url.to_string())?;
        return Ok("Opened release download in your browser".to_string());
    }

    let emit_progress = |stage: &str, downloaded: u64, total: Option<u64>, message: &str| {
        let percent = total
            .and_then(|t| downloaded.saturating_mul(100).checked_div(t))
            .map(|p| p.min(100) as u8);
        let _ = app_handle.emit(
            "update-progress",
            serde_json::json!({
                "stage": stage,
                "downloaded": downloaded,
                "total": total,
                "percent": percent,
                "message": message,
            }),
        );
    };

    emit_progress("downloading", 0, None, "Connecting to GitHub...");

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .user_agent(format!("CarrotNotes/{}", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| {
            let msg = e.to_string();
            emit_progress("error", 0, None, &msg);
            msg
        })?;

    let mut res = client
        .get(trimmed_url)
        .send()
        .await
        .map_err(|e| {
            let msg = format!("Download failed: {}", e);
            emit_progress("error", 0, None, &msg);
            msg
        })?;

    if !res.status().is_success() {
        let msg = format!("Download failed (HTTP {})", res.status());
        emit_progress("error", 0, None, &msg);
        return Err(msg);
    }

    let total_bytes = res.content_length();
    let mut bytes = Vec::with_capacity(total_bytes.unwrap_or(0) as usize);
    let mut downloaded: u64 = 0;
    let mut last_emit = std::time::Instant::now();
    let mut last_pct: Option<u8> = None;

    emit_progress("downloading", 0, total_bytes, "Downloading update...");

    while let Some(chunk) = res.chunk().await.map_err(|e| {
        let msg = format!("Failed reading update payload: {}", e);
        emit_progress("error", downloaded, total_bytes, &msg);
        msg
    })? {
        bytes.extend_from_slice(&chunk);
        downloaded = bytes.len() as u64;
        let current_pct = total_bytes
            .and_then(|t| downloaded.saturating_mul(100).checked_div(t))
            .map(|p| p.min(100) as u8);
        if current_pct != last_pct || last_emit.elapsed() >= std::time::Duration::from_millis(90) {
            emit_progress("downloading", downloaded, total_bytes, "Downloading update...");
            last_pct = current_pct;
            last_emit = std::time::Instant::now();
        }
    }

    emit_progress("downloading", downloaded, total_bytes.or(Some(downloaded)), "Download complete");

    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::PermissionsExt;

        if install_mode == "appimage" {
            emit_progress("installing", downloaded, total_bytes.or(Some(downloaded)), "Installing AppImage...");
            let appimage_path = std::env::var("APPIMAGE").map_err(|_| {
                let msg = "APPIMAGE path not set".to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;
            let target = PathBuf::from(&appimage_path);
            let staged = target.with_extension("AppImage.new");
            fs::write(&staged, &bytes).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;
            fs::set_permissions(&staged, fs::Permissions::from_mode(0o755)).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;
            fs::rename(&staged, &target).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            emit_progress("restarting", downloaded, total_bytes.or(Some(downloaded)), "Restarting Carrot Notes...");
            let _ = std::process::Command::new(&target)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn();
            app_handle.exit(0);
            return Ok("Updated AppImage and relaunching".to_string());
        }

        if install_mode == "deb" {
            emit_progress(
                "installing",
                downloaded,
                total_bytes.or(Some(downloaded)),
                "Installing package (authenticate if prompted)...",
            );
            let safe_name = asset_name
                .chars()
                .map(|c| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
                .collect::<String>();
            let deb_path = std::env::temp_dir().join(safe_name);
            fs::write(&deb_path, &bytes).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            let status = std::process::Command::new("pkexec")
                .args(["apt-get", "install", "-y", &deb_path.to_string_lossy()])
                .status()
                .map_err(|e| {
                    let msg = format!("Failed to launch installer: {}", e);
                    emit_progress("error", downloaded, total_bytes, &msg);
                    msg
                })?;

            let _ = fs::remove_file(&deb_path);

            if !status.success() {
                let msg = "Package installation was cancelled or failed".to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                return Err(msg);
            }

            emit_progress("restarting", downloaded, total_bytes.or(Some(downloaded)), "Restarting Carrot Notes...");
            let relaunch_bin = if Path::new("/usr/bin/carrotnotes").exists() {
                PathBuf::from("/usr/bin/carrotnotes")
            } else {
                std::env::current_exe().unwrap_or_else(|_| PathBuf::from("carrotnotes"))
            };
            let _ = std::process::Command::new(relaunch_bin)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn();
            app_handle.exit(0);
            return Ok("Update installed and relaunching".to_string());
        }

        if install_mode == "rpm" {
            emit_progress(
                "installing",
                downloaded,
                total_bytes.or(Some(downloaded)),
                "Installing RPM package (authenticate if prompted)...",
            );
            let safe_name = asset_name
                .chars()
                .map(|c| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
                .collect::<String>();
            let rpm_path = std::env::temp_dir().join(safe_name);
            fs::write(&rpm_path, &bytes).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            let rpm_str = rpm_path.to_string_lossy().into_owned();
            let status = if Path::new("/usr/bin/dnf").exists() {
                std::process::Command::new("pkexec")
                    .args(["dnf", "install", "-y", &rpm_str])
                    .status()
            } else if Path::new("/usr/bin/zypper").exists() {
                std::process::Command::new("pkexec")
                    .args(["zypper", "--non-interactive", "install", "--allow-unsigned-rpm", &rpm_str])
                    .status()
            } else {
                std::process::Command::new("pkexec")
                    .args(["rpm", "-Uvh", &rpm_str])
                    .status()
            }
            .map_err(|e| {
                let msg = format!("Failed to launch installer: {}", e);
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            let _ = fs::remove_file(&rpm_path);

            if !status.success() {
                let msg = "Package installation was cancelled or failed".to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                return Err(msg);
            }

            emit_progress("restarting", downloaded, total_bytes.or(Some(downloaded)), "Restarting Carrot Notes...");
            let relaunch_bin = if Path::new("/usr/bin/carrotnotes").exists() {
                PathBuf::from("/usr/bin/carrotnotes")
            } else {
                std::env::current_exe().unwrap_or_else(|_| PathBuf::from("carrotnotes"))
            };
            let _ = std::process::Command::new(relaunch_bin)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn();
            app_handle.exit(0);
            return Ok("Update installed and relaunching".to_string());
        }
    }

    #[cfg(target_os = "windows")]
    {
        if install_mode == "windows" {
            emit_progress(
                "installing",
                downloaded,
                total_bytes.or(Some(downloaded)),
                "Launching Windows installer...",
            );
            let safe_name = asset_name
                .chars()
                .map(|c| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
                .collect::<String>();
            let installer_path = std::env::temp_dir().join(&safe_name);
            fs::write(&installer_path, &bytes).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            let launch_res = if safe_name.to_lowercase().ends_with(".msi") {
                std::process::Command::new("msiexec")
                    .args(["/i", &installer_path.to_string_lossy()])
                    .stdin(std::process::Stdio::null())
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .spawn()
            } else {
                std::process::Command::new(&installer_path)
                    .args(["/P", "/UPDATE"])
                    .stdin(std::process::Stdio::null())
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .spawn()
            };

            launch_res.map_err(|e| {
                let msg = format!("Failed to launch installer: {}", e);
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            emit_progress(
                "restarting",
                downloaded,
                total_bytes.or(Some(downloaded)),
                "Closing Carrot Notes to complete update...",
            );
            app_handle.exit(0);
            return Ok("Installer launched".to_string());
        }
    }

    #[cfg(target_os = "macos")]
    {
        if install_mode == "dmg" {
            emit_progress(
                "installing",
                downloaded,
                total_bytes.or(Some(downloaded)),
                "Opening update disk image...",
            );
            let safe_name = asset_name
                .chars()
                .map(|c| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
                .collect::<String>();
            let dmg_path = std::env::temp_dir().join(&safe_name);
            fs::write(&dmg_path, &bytes).map_err(|e| {
                let msg = e.to_string();
                emit_progress("error", downloaded, total_bytes, &msg);
                msg
            })?;

            std::process::Command::new("open")
                .arg(&dmg_path)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn()
                .map_err(|e| {
                    let msg = format!("Failed to open disk image: {}", e);
                    emit_progress("error", downloaded, total_bytes, &msg);
                    msg
                })?;

            return Ok("Opened disk image — drag Carrot Notes to Applications to finish updating".to_string());
        }
    }

    let _ = (app_handle, bytes);
    open_external_url(trimmed_url.to_string())?;
    Ok("Opened release download in your browser".to_string())
}

#[tauri::command]
fn get_app_info(app_handle: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let data_dir = app_handle
        .path()
        .app_config_dir()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "dataDir": data_dir,
    }))
}

#[tauri::command]
fn get_platform_info(app_handle: tauri::AppHandle) -> Result<serde_json::Value, String> {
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

    let data_dir = app_handle
        .path()
        .app_config_dir()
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

#[tauri::command]
async fn pick_sync_directory(
    app: tauri::AppHandle,
    initial_dir: Option<String>,
) -> Result<Option<String>, String> {
    let app_clone = app.clone();
    let start_dir = initial_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(resolve_path)
        .filter(|p| p.is_dir());

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = app_clone
            .dialog()
            .file()
            .set_title("Choose Local Sync Folder");
        if let Some(dir) = start_dir {
            dialog = dialog.set_directory(dir);
        }
        dialog.blocking_pick_folder()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {}", e))?;

    match picked {
        Some(fp) => {
            let path = fp
                .into_path()
                .map_err(|e| format!("Invalid folder path: {}", e))?;
            Ok(Some(path.to_string_lossy().into_owned()))
        }
        None => Ok(None),
    }
}

fn open_target_in_os(target: &str) -> Result<(), String> {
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
fn open_note_attachment(
    app_handle: tauri::AppHandle,
    note_id: String,
    filename: String,
) -> Result<(), String> {
    if !attachments::is_valid_attachment_filename(&filename) {
        return Err("Invalid attachment filename".to_string());
    }
    let safe_id = attachments::sanitize_note_id(&note_id)?;
    let config_dir = app_handle.path().app_config_dir().map_err(|e| e.to_string())?;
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
fn focus_open_note_windows(app_handle: tauri::AppHandle) -> Result<usize, String> {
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

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("mailto:"))
    {
        return Err("Unsupported URL scheme".to_string());
    }
    open_target_in_os(trimmed)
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
        return Ok("Global shortcut disabled".to_string());
    }

    let trimmed = shortcut_str.trim();
    if trimmed.is_empty() {
        return Err("Shortcut cannot be empty".to_string());
    }

    let parsed: Shortcut = trimmed
        .parse()
        .map_err(|e| format!("Invalid shortcut '{}': {:?}", trimmed, e))?;
    let action_owned = action.to_string();

    gs.on_shortcut(parsed, move |app, _shortcut, event| {
        if event.state() != ShortcutState::Pressed {
            return;
        }
        if action_owned == "toggle_dashboard" {
            if let Some(window) = app.get_webview_window("main") {
                let visible = window.is_visible().unwrap_or(false);
                let focused = window.is_focused().unwrap_or(false);
                if visible && focused {
                    let _ = window.hide();
                } else {
                    focus_main_window(app);
                }
            }
        } else if action_owned == "command_palette" {
            focus_main_window(app);
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.emit("open-command-palette", ());
            }
        } else if let Some(window) = app.get_webview_window("main") {
            let _ = window.emit("create-note", ());
        }
    })
    .map_err(|e| {
        format!(
            "Could not register {} (may already be in use by your desktop): {}",
            trimmed, e
        )
    })?;

    Ok(format!("Active: {}", trimmed))
}

#[tauri::command]
fn open_dashboard(app_handle: tauri::AppHandle) -> Result<(), String> {
    focus_main_window(&app_handle);
    Ok(())
}

#[tauri::command]
fn hide_dashboard(app_handle: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app_handle.get_webview_window("main") {
        let _ = window.hide();
    }
    Ok(())
}

#[tauri::command]
fn close_all_note_windows(app_handle: tauri::AppHandle) -> Result<usize, String> {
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

#[tauri::command]
fn quit_app(app_handle: tauri::AppHandle) {
    app_handle.exit(0);
}

#[tauri::command]
fn restart_app(app_handle: tauri::AppHandle) {
    app_handle.restart();
}

#[tauri::command]
fn apply_global_shortcut(
    app_handle: tauri::AppHandle,
    enabled: bool,
    shortcut: String,
    action: String,
) -> Result<String, String> {
    register_global_shortcut_inner(&app_handle, enabled, &shortcut, &action)
}

fn restore_saved_global_shortcut(app_handle: &tauri::AppHandle) {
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
async fn export_notes_zip(app: tauri::AppHandle, notes_json: String) -> Result<String, String> {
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
async fn import_notes_zip(app: tauri::AppHandle) -> Result<String, String> {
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
async fn export_markdown_folder(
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
async fn import_markdown_folder(app: tauri::AppHandle) -> Result<String, String> {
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

#[tauri::command]
fn send_reminder_notification(title: String, body: String) {
    send_desktop_notification(&title, &body);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            #[cfg(target_os = "linux")]
            linux_windowing::configure_linux_app_identity();

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // System Tray Setup (Initial fallback menu)
            let create_note_i = MenuItemBuilder::with_id("create_note", "Create New Note").build(app)?;
            let show_notes_i = MenuItemBuilder::with_id("show_notes", "Show All Notes").build(app)?;
            let quit_i = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

            let menu = MenuBuilder::new(app)
                .item(&create_note_i)
                .item(&show_notes_i)
                .separator()
                .item(&quit_i)
                .build()?;

            let tray_icon_bytes = include_bytes!("../icons/tray-white.png");
            let tray_image = tauri::image::Image::from_bytes(tray_icon_bytes)
                .expect("Failed to load tray icon bytes");

            let _tray = TrayIconBuilder::with_id("main_tray")
                .icon(tray_image)
                .menu(&menu)
                .on_menu_event(move |app, event| {
                    let id = event.id();
                    if id == "quit" {
                        app.exit(0);
                    } else if id == "show_notes" {
                        focus_main_window(app);
                    } else if id == "create_note" {
                        if let Some(window) = app.get_webview_window("main") {
                            // Non-intrusive creation: emit event in background, don't show dashboard!
                            let _ = window.emit("create-note", ());
                        }
                    } else if id.as_ref().starts_with("open_note_") {
                        let note_id = id.as_ref()["open_note_".len()..].to_string();
                        let _ = update_note_open_status(app, &note_id, true);
                        let app_clone = app.clone();
                        // Spawn off the main thread so WebviewWindowBuilder::build() never deadlocks WebView2 on Windows
                        tauri::async_runtime::spawn(async move {
                            let _ = open_note_window(
                                app_clone,
                                note_id,
                                None,
                                None,
                                None,
                                None,
                                None,
                            )
                            .await;
                        });
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: tauri::tray::MouseButton::Left,
                        button_state: tauri::tray::MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let visible = window.is_visible().unwrap_or(false);
                            let focused = window.is_focused().unwrap_or(false);
                            if visible && focused {
                                let _ = window.hide();
                            } else {
                                focus_main_window(app);
                            }
                        }
                    }
                })
                .build(app)?;

            // Populate system tray menu dynamically on startup
            let initial_notes = match get_notes_path(app.handle()) {
                Ok(path) => {
                    if path.exists() {
                        fs::read_to_string(path).unwrap_or_else(|_| "[]".to_string())
                    } else {
                        "[]".to_string()
                    }
                }
                Err(_) => "[]".to_string(),
            };
            let _ = update_tray_menu(app.handle(), &initial_notes);

            // Configure icon/transparency & prevent dashboard "main" window from destroying on close; hide instead
            if let Some(window) = app.get_webview_window("main") {
                if let Some(icon) = app_window_icon() {
                    let _ = window.set_icon(icon);
                }
                let _ = window.set_background_color(Some(Color(0, 0, 0, 0)));
                #[cfg(target_os = "windows")]
                let _ = window.set_shadow(false);
                #[cfg(target_os = "linux")]
                linux_windowing::configure_transparent_window(&window);

                // Tray-only mode: when "Show Windows in Taskbar" is off, keep every
                // app window (dashboard included) out of the taskbar
                let skip_taskbar = !read_setting_bool(app.handle(), "notesInTaskbar", true);
                if skip_taskbar {
                    let _ = window.set_skip_taskbar(true);
                    #[cfg(target_os = "linux")]
                    linux_windowing::configure_taskbar_visibility(&window, true);
                    #[cfg(target_os = "macos")]
                    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                }

                // The "main" window is created hidden (tauri.conf.json); show it unless
                // the user opted to start minimized to the system tray (for dashboard or both)
                let start_in_tray = read_setting_bool(app.handle(), "startInTray", false);
                let tray_mode = read_setting_str(app.handle(), "startInTrayMode", "both");
                if !(start_in_tray && tray_mode != "notes") {
                    let _ = window.show();
                    let _ = window.set_focus();
                    if load_dashboard_always_on_top(app.handle()) {
                        let _ = apply_always_on_top(&window, true, None);
                    }
                }

                let window_clone = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = window_clone.hide();
                    }
                });
            }

            // Restore saved global shortcut if enabled
            restore_saved_global_shortcut(app.handle());

            // In release builds, refresh the OS autostart entry if already enabled so
            // switching installers (e.g. MSI <-> NSIS on Windows, moved AppImage on Linux,
            // or relocated .app on macOS) never leaves a stale boot path behind.
            #[cfg(not(debug_assertions))]
            refresh_autostart_if_enabled(app.handle());

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_notes,
            save_notes,
            load_settings,
            save_settings,
            get_autostart_enabled,
            set_autostart_enabled,
            open_dashboard,
            hide_dashboard,
            close_all_note_windows,
            quit_app,
            restart_app,
            apply_global_shortcut,
            get_app_info,
            get_platform_info,
            pick_sync_directory,
            open_external_url,
            check_for_updates,
            install_update,
            set_always_on_top,
            set_all_windows_skip_taskbar,
            set_note_shaded,
            open_note_window,
            reveal_note_window,
            close_note_window,
            sync_notes_to_cloud,
            test_local_sync_dir,
            test_cloud_sync_connection,
            cloud_pull_notes,
            webdav_test_connection,
            webdav_pull_notes,
            webdav_push_notes,
            sync_to_local_directory,
            list_restorable_sync_notes,
            list_restorable_cloud_notes,
            list_restorable_webdav_notes,
            restore_note_from_sync,
            restore_note_from_cloud,
            restore_note_from_webdav,
            clean_local_sync_trash,
            remove_all_local_sync,
            clean_cloud_sync_trash,
            remove_all_cloud_sync,
            remove_all_webdav_sync,
            export_notes_zip,
            import_notes_zip,
            export_markdown_folder,
            import_markdown_folder,
            list_local_snapshots,
            create_local_snapshot,
            restore_local_snapshot,
            delete_local_snapshot,
            save_note_attachment,
            read_note_attachment,
            delete_note_attachment,
            save_note_attachment_from_path,
            pick_and_save_note_attachment,
            open_note_attachment,
            focus_open_note_windows,
            send_reminder_notification
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_filename_strips_unsafe_chars() {
        let traversed = sanitize_filename("../etc/passwd");
        assert!(!traversed.contains('/'));
        assert!(!traversed.contains(".."));
        assert_eq!(traversed, "___etc_passwd");
        assert_eq!(sanitize_filename("My Note: 2026!"), "My Note_ 2026_");
        assert_eq!(sanitize_filename("   "), "");
    }

    #[test]
    fn note_md_filename_round_trips_id() {
        let fname = note_md_filename("Shopping List", "note_1718900000000");
        assert_eq!(fname, "Shopping List_note_1718900000000.md");
        assert_eq!(
            extract_note_id_from_md_filename(&fname).as_deref(),
            Some("note_1718900000000")
        );
        assert_eq!(extract_note_id_from_md_filename("readme.txt"), None);
    }

    #[test]
    fn notes_json_for_sync_filters_temporary_notes() {
        let input = serde_json::json!([
            { "id": "1", "title": "Keep", "isTemporary": false },
            { "id": "2", "title": "Scratch", "isTemporary": true },
            { "id": "3", "title": "Default" }
        ])
        .to_string();

        let filtered = notes_json_for_sync(&input).expect("should filter notes");
        let parsed: Vec<serde_json::Value> = serde_json::from_str(&filtered).unwrap();
        let ids: Vec<&str> = parsed
            .iter()
            .filter_map(|n| n.get("id").and_then(|v| v.as_str()))
            .collect();
        assert_eq!(ids, vec!["1", "3"]);
    }

    #[test]
    fn cloud_deleted_endpoint_normalizes_trailing_slash() {
        assert_eq!(
            cloud_deleted_endpoint("https://sync.example.com/notes"),
            "https://sync.example.com/notes/deleted"
        );
        assert_eq!(
            cloud_deleted_endpoint("https://sync.example.com/notes/"),
            "https://sync.example.com/notes/deleted"
        );
    }

    #[test]
    fn resolve_path_expands_tilde_cross_platform() {
        if let Some(home) = dirs::home_dir() {
            assert_eq!(resolve_path("~"), home);
            assert_eq!(resolve_path("~/Notes"), home.join("Notes"));
            assert_eq!(resolve_path("~\\Notes"), home.join("Notes"));
        }
        assert_eq!(resolve_path("/tmp/carrot"), PathBuf::from("/tmp/carrot"));
    }

    #[test]
    fn collect_restorable_notes_detects_deleted_and_modified() {
        let current = serde_json::json!([
            { "id": "a", "title": "Same", "content": "hello", "updatedAt": 100 },
            { "id": "b", "title": "Edited", "content": "new text", "updatedAt": 200 }
        ])
        .to_string();

        let backup = vec![
            serde_json::json!({ "id": "a", "title": "Same", "content": "hello", "updatedAt": 100 }),
            serde_json::json!({ "id": "b", "title": "Edited", "content": "old text", "updatedAt": 150 }),
            serde_json::json!({ "id": "c", "title": "Deleted", "content": "gone", "updatedAt": 90 }),
        ];

        let restorable = collect_restorable_notes(&current, &backup, None).unwrap();
        assert_eq!(restorable.len(), 2);

        let ids_and_reasons: Vec<(&str, &str)> = restorable
            .iter()
            .map(|r| {
                (
                    r.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                    r.get("reason").and_then(|v| v.as_str()).unwrap_or(""),
                )
            })
            .collect();
        assert!(ids_and_reasons.contains(&("b", "modified_locally")));
        assert!(ids_and_reasons.contains(&("c", "deleted_locally")));
    }

    #[test]
    fn semver_comparison_detects_newer_releases() {
        assert!(is_newer_version("0.1.1", "v0.1.2"));
        assert!(is_newer_version("0.1.2", "0.2.0"));
        assert!(is_newer_version("0.9.9", "1.0.0"));
        assert!(!is_newer_version("0.1.2", "v0.1.2"));
        assert!(!is_newer_version("0.2.0", "0.1.9"));
    }

    #[test]
    fn select_release_asset_matches_each_platform_and_prefers_nsis_exe() {
        let assets = vec![
            serde_json::json!({ "name": "carrotnotes_0.4.0_x64_en-US.msi", "browser_download_url": "https://github.com/shakerbr/carrot-notes/releases/download/v0.4.0/carrotnotes.msi" }),
            serde_json::json!({ "name": "carrotnotes_0.4.0_x64-setup.exe", "browser_download_url": "https://github.com/shakerbr/carrot-notes/releases/download/v0.4.0/carrotnotes-setup.exe" }),
            serde_json::json!({ "name": "carrotnotes_0.4.0_amd64.deb", "browser_download_url": "https://github.com/shakerbr/carrot-notes/releases/download/v0.4.0/carrotnotes.deb" }),
            serde_json::json!({ "name": "carrotnotes-0.4.0-1.x86_64.rpm", "browser_download_url": "https://github.com/shakerbr/carrot-notes/releases/download/v0.4.0/carrotnotes.rpm" }),
            serde_json::json!({ "name": "carrotnotes_0.4.0_amd64.AppImage", "browser_download_url": "https://github.com/shakerbr/carrot-notes/releases/download/v0.4.0/carrotnotes.AppImage" }),
            serde_json::json!({ "name": "carrotnotes_0.4.0_universal.dmg", "browser_download_url": "https://github.com/shakerbr/carrot-notes/releases/download/v0.4.0/carrotnotes.dmg" }),
        ];

        assert_eq!(
            select_release_asset(&assets, "windows").map(|(n, _)| n),
            Some("carrotnotes_0.4.0_x64-setup.exe".to_string())
        );
        assert_eq!(
            select_release_asset(&assets, "deb").map(|(n, _)| n),
            Some("carrotnotes_0.4.0_amd64.deb".to_string())
        );
        assert_eq!(
            select_release_asset(&assets, "rpm").map(|(n, _)| n),
            Some("carrotnotes-0.4.0-1.x86_64.rpm".to_string())
        );
        assert_eq!(
            select_release_asset(&assets, "appimage").map(|(n, _)| n),
            Some("carrotnotes_0.4.0_amd64.AppImage".to_string())
        );
        assert_eq!(
            select_release_asset(&assets, "dmg").map(|(n, _)| n),
            Some("carrotnotes_0.4.0_universal.dmg".to_string())
        );
    }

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
