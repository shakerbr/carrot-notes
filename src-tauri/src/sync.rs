use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use tauri_plugin_dialog::DialogExt;

use crate::{attachments, webdav};

// Helper to resolve paths like ~/Documents or ~\Documents
pub(crate) fn resolve_path(path_str: &str) -> PathBuf {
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

pub(crate) fn sanitize_filename(name: &str) -> String {
    let sanitized: String = name.chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' })
        .collect();
    sanitized.trim().to_string()
}

const BACKUP_FILENAME: &str = "carrotnotes_backup.json";
const DELETED_SUBDIR: &str = "deleted";

pub(crate) fn note_md_filename(title: &str, id: &str) -> String {
    format!("{}_{}.md", sanitize_filename(title), id)
}

pub(crate) fn extract_note_id_from_md_filename(filename: &str) -> Option<String> {
    if !filename.ends_with(".md") {
        return None;
    }
    let base = &filename[..filename.len() - 3];
    base.rfind("_note_")
        .map(|idx| base[idx + 1..].to_string())
}

pub(crate) fn parse_notes_array(notes_json: &str) -> Result<Vec<serde_json::Value>, String> {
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

pub(crate) fn remove_root_md_files_for_id(target_dir: &Path, id: &str) -> Result<(), String> {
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


pub(crate) fn notes_json_for_sync(notes_json: &str) -> Result<String, String> {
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
pub(crate) fn sync_to_local_directory(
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

    let config_dir = crate::storage::get_app_data_dir(&app_handle).ok();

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

pub(crate) fn collect_restorable_notes(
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
pub(crate) fn list_restorable_sync_notes(dir_path: String, current_notes_json: String) -> Result<String, String> {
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
pub(crate) async fn list_restorable_cloud_notes(
    endpoint: String,
    token: String,
    current_notes_json: String,
) -> Result<String, String> {
    let backup_notes = fetch_cloud_sync_notes(endpoint, token).await?;
    let results = collect_restorable_notes(&current_notes_json, &backup_notes, None)?;
    serde_json::to_string(&results).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn list_restorable_webdav_notes(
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
pub(crate) fn restore_note_from_sync(dir_path: String, note_id: String, source: String) -> Result<String, String> {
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
pub(crate) async fn restore_note_from_cloud(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
    note_id: String,
) -> Result<String, String> {
    let mut backup_notes = fetch_cloud_sync_notes(endpoint, token).await?;
    if let Ok(config_dir) = crate::storage::get_app_data_dir(&app_handle) {
        attachments::extract_and_strip_embedded_attachments(&config_dir, &mut backup_notes);
    }
    let note = backup_notes
        .into_iter()
        .find(|note| note.get("id").and_then(|v| v.as_str()) == Some(note_id.as_str()))
        .ok_or_else(|| format!("Note {} was not found in cloud sync backup", note_id))?;

    prepare_restored_note(note)
}

#[tauri::command]
pub(crate) async fn restore_note_from_webdav(
    app_handle: tauri::AppHandle,
    url: String,
    username: String,
    password: String,
    note_id: String,
) -> Result<String, String> {
    let config_dir = crate::storage::get_app_data_dir(&app_handle).ok();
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
pub(crate) fn clean_local_sync_trash(dir_path: String) -> Result<String, String> {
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
pub(crate) fn remove_all_local_sync(dir_path: String) -> Result<String, String> {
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

pub(crate) fn cloud_deleted_endpoint(endpoint: &str) -> String {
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
pub(crate) async fn clean_cloud_sync_trash(endpoint: String, token: String) -> Result<String, String> {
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
pub(crate) async fn remove_all_cloud_sync(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
) -> Result<String, String> {
    sync_notes_to_cloud(app_handle, endpoint, token, "[]".to_string()).await?;
    Ok("All notes removed from cloud sync".to_string())
}

#[tauri::command]
pub(crate) async fn remove_all_webdav_sync(
    url: String,
    username: String,
    password: String,
) -> Result<String, String> {
    webdav::delete_backup(&url, &username, &password).await
}


// Sync notes to cloud URL using HTTP POST (temporary notes are excluded)
#[tauri::command]
pub(crate) fn test_local_sync_dir(dir_path: String) -> Result<String, String> {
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
pub(crate) async fn test_cloud_sync_connection(endpoint: String, token: String) -> Result<String, String> {
    let notes = fetch_cloud_sync_notes(endpoint, token).await?;
    let count = notes.len();
    Ok(format!(
        "Connected ({} note{} on server)",
        count,
        if count == 1 { "" } else { "s" }
    ))
}

#[tauri::command]
pub(crate) async fn cloud_pull_notes(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
) -> Result<String, String> {
    let mut notes = fetch_cloud_sync_notes(endpoint, token).await?;
    if let Ok(config_dir) = crate::storage::get_app_data_dir(&app_handle) {
        attachments::extract_and_strip_embedded_attachments(&config_dir, &mut notes);
    }
    serde_json::to_string(&notes).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn webdav_test_connection(
    url: String,
    username: String,
    password: String,
) -> Result<String, String> {
    webdav::test_connection(&url, &username, &password).await
}

#[tauri::command]
pub(crate) async fn webdav_pull_notes(
    app_handle: tauri::AppHandle,
    url: String,
    username: String,
    password: String,
) -> Result<String, String> {
    let config_dir = crate::storage::get_app_data_dir(&app_handle).ok();
    let notes =
        webdav::pull_notes_with_attachments(&url, &username, &password, config_dir.as_deref())
            .await?;
    serde_json::to_string(&notes).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn webdav_push_notes(
    app_handle: tauri::AppHandle,
    url: String,
    username: String,
    password: String,
    notes_json: String,
) -> Result<String, String> {
    let filtered = notes_json_for_sync(&notes_json)?;
    let config_dir = crate::storage::get_app_data_dir(&app_handle).ok();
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
pub(crate) async fn sync_notes_to_cloud(
    app_handle: tauri::AppHandle,
    endpoint: String,
    token: String,
    notes_json: String,
) -> Result<String, String> {
    if endpoint.trim().is_empty() {
        return Err("Cloud endpoint URL is empty".to_string());
    }
    let filtered = notes_json_for_sync(&notes_json)?;
    let payload = if let Ok(config_dir) = crate::storage::get_app_data_dir(&app_handle) {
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


#[tauri::command]
pub(crate) async fn pick_sync_directory(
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
    fn remove_root_md_files_for_id_cleans_bundles_and_legacy_files() {
        let dir = std::env::temp_dir().join(format!(
            "carrotnotes_sync_clean_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();

        let legacy = dir.join("Old Note_note_1.md");
        let bundle = dir.join("Old Note__note_1");
        let other = dir.join("Keep Note_note_2.md");
        fs::write(&legacy, "# Old").unwrap();
        fs::create_dir_all(bundle.join("images")).unwrap();
        fs::write(bundle.join("Old Note.md"), "# Old").unwrap();
        fs::write(&other, "# Keep").unwrap();

        remove_root_md_files_for_id(&dir, "note_1").unwrap();
        assert!(!legacy.exists());
        assert!(!bundle.exists());
        assert!(other.exists());

        let _ = fs::remove_dir_all(&dir);
    }
}
