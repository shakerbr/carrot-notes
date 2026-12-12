use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::Path;

use reqwest::Method;
use serde_json::Value;

use crate::attachments;

const WEBDAV_BACKUP_FILE: &str = "carrotnotes_backup.json";
const WEBDAV_ATTACHMENTS_DIR: &str = "attachments";
const WEBDAV_ATTACHMENTS_MANIFEST: &str = "attachments/manifest.json";

/// Normalize a WebDAV directory URL (strip trailing slashes) and append a relative file path.
pub fn build_webdav_file_url(base_url: &str, filename: &str) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("WebDAV URL is empty".to_string());
    }
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err("WebDAV URL must start with http:// or https://".to_string());
    }
    Ok(format!("{}/{}", trimmed, filename.trim_start_matches('/')))
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {}", e))
}

fn apply_basic_auth(
    req: reqwest::RequestBuilder,
    username: &str,
    password: &str,
) -> reqwest::RequestBuilder {
    let user = username.trim();
    if user.is_empty() {
        req
    } else {
        req.basic_auth(user, Some(password))
    }
}

/// Test connectivity and credentials against a WebDAV folder URL.
pub async fn test_connection(
    base_url: &str,
    username: &str,
    password: &str,
) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("WebDAV URL is empty".to_string());
    }
    let _ = build_webdav_file_url(trimmed, WEBDAV_BACKUP_FILE)?;
    let client = build_client()?;

    // Try PROPFIND Depth: 0 (standard WebDAV / Nextcloud check)
    let propfind = Method::from_bytes(b"PROPFIND")
        .map_err(|e| format!("Invalid WebDAV method: {}", e))?;
    let res = apply_basic_auth(
        client
            .request(propfind, format!("{}/", trimmed))
            .header("Depth", "0"),
        username,
        password,
    )
    .send()
    .await
    .map_err(|e| format!("Connection failed: {}", e))?;

    let status = res.status();
    if status.is_success() || status.as_u16() == 207 {
        return Ok("Connected to WebDAV folder".to_string());
    }
    if status.as_u16() == 404 {
        return Ok("Server reachable (folder will be created on first sync)".to_string());
    }
    if status.as_u16() == 401 || status.as_u16() == 403 {
        return Err(format!("Authentication failed (HTTP {})", status.as_u16()));
    }
    Err(format!("WebDAV check failed (HTTP {})", status.as_u16()))
}

/// Pull `carrotnotes_backup.json` from a WebDAV folder. Returns `[]` if not created yet (404).
pub async fn pull_notes(
    base_url: &str,
    username: &str,
    password: &str,
) -> Result<Vec<Value>, String> {
    let file_url = build_webdav_file_url(base_url, WEBDAV_BACKUP_FILE)?;
    let client = build_client()?;

    let res = apply_basic_auth(
        client.get(&file_url).header("Accept", "application/json"),
        username,
        password,
    )
    .send()
    .await
    .map_err(|e| format!("WebDAV pull failed: {}", e))?;

    let status = res.status();
    if status.as_u16() == 404 {
        return Ok(Vec::new());
    }
    let body = res.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!(
            "WebDAV pull failed (HTTP {}): {}",
            status.as_u16(),
            body.chars().take(180).collect::<String>()
        ));
    }
    let parsed: Value = serde_json::from_str(&body)
        .map_err(|e| format!("Invalid JSON in remote WebDAV backup: {}", e))?;
    parsed
        .as_array()
        .cloned()
        .ok_or_else(|| "Remote WebDAV backup must be a JSON array".to_string())
}

async fn webdav_mkcol(client: &reqwest::Client, url: &str, username: &str, password: &str) {
    if let Ok(mkcol) = Method::from_bytes(b"MKCOL") {
        let _ = apply_basic_auth(client.request(mkcol, url), username, password)
            .send()
            .await;
    }
}

async fn fetch_remote_manifest(
    client: &reqwest::Client,
    base_url: &str,
    username: &str,
    password: &str,
) -> BTreeMap<String, Vec<String>> {
    let Ok(url) = build_webdav_file_url(base_url, WEBDAV_ATTACHMENTS_MANIFEST) else {
        return BTreeMap::new();
    };
    let Ok(res) = apply_basic_auth(
        client.get(&url).header("Accept", "application/json"),
        username,
        password,
    )
    .send()
    .await
    else {
        return BTreeMap::new();
    };
    if !res.status().is_success() {
        return BTreeMap::new();
    }
    let Ok(body) = res.text().await else {
        return BTreeMap::new();
    };
    serde_json::from_str::<BTreeMap<String, Vec<String>>>(&body).unwrap_or_default()
}

/// Pull notes and download any missing referenced attachments from WebDAV.
pub async fn pull_notes_with_attachments(
    base_url: &str,
    username: &str,
    password: &str,
    config_dir: Option<&Path>,
) -> Result<Vec<Value>, String> {
    let notes = pull_notes(base_url, username, password).await?;
    let Some(cfg) = config_dir else {
        return Ok(notes);
    };
    let client = build_client()?;
    for note in &notes {
        let Some(note_id) = note.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        let Ok(safe_id) = attachments::sanitize_note_id(note_id) else {
            continue;
        };
        let content = note.get("content").and_then(|v| v.as_str()).unwrap_or("");
        let referenced = attachments::extract_referenced_attachments(content);
        if referenced.is_empty() {
            continue;
        }
        let existing: HashSet<String> = attachments::list_note_attachments(cfg, note_id)
            .into_iter()
            .collect();
        for fname in referenced {
            if existing.contains(&fname) {
                continue;
            }
            let rel = format!("{}/{}/{}", WEBDAV_ATTACHMENTS_DIR, safe_id, fname);
            let Ok(file_url) = build_webdav_file_url(base_url, &rel) else {
                continue;
            };
            if let Ok(res) = apply_basic_auth(client.get(&file_url), username, password)
                .send()
                .await
            {
                if res.status().is_success() {
                    if let Ok(bytes) = res.bytes().await {
                        let _ =
                            attachments::save_attachment_bytes_exact(cfg, note_id, &fname, &bytes);
                    }
                }
            }
        }
    }
    Ok(notes)
}

/// Push filtered notes JSON to `<base_url>/carrotnotes_backup.json`, upload newly
/// referenced attachments, and DELETE any stale/removed attachments from WebDAV.
pub async fn push_notes_with_attachments(
    base_url: &str,
    username: &str,
    password: &str,
    filtered_notes_json: &str,
    config_dir: Option<&Path>,
) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    let file_url = build_webdav_file_url(trimmed, WEBDAV_BACKUP_FILE)?;
    let client = build_client()?;

    webdav_mkcol(&client, &format!("{}/", trimmed), username, password).await;

    // Sync attachments (upload new, delete removed) when config_dir is provided
    if let Some(cfg) = config_dir {
        if let Ok(notes) = serde_json::from_str::<Vec<Value>>(filtered_notes_json) {
            let mut desired: BTreeMap<String, Vec<String>> = BTreeMap::new();
            for note in &notes {
                let Some(note_id) = note.get("id").and_then(|v| v.as_str()) else {
                    continue;
                };
                let Ok(safe_id) = attachments::sanitize_note_id(note_id) else {
                    continue;
                };
                let content = note.get("content").and_then(|v| v.as_str()).unwrap_or("");
                let referenced = attachments::extract_referenced_attachments(content);
                let mut files: Vec<String> = attachments::list_note_attachments(cfg, note_id)
                    .into_iter()
                    .filter(|f| referenced.contains(f))
                    .collect();
                files.sort();
                if !files.is_empty() {
                    desired.insert(safe_id, files);
                }
            }

            let remote_manifest = fetch_remote_manifest(&client, trimmed, username, password).await;

            // 1. Upload any attachments not yet present in remote manifest
            if !desired.is_empty() {
                if let Ok(att_root_url) = build_webdav_file_url(trimmed, WEBDAV_ATTACHMENTS_DIR) {
                    webdav_mkcol(&client, &format!("{}/", att_root_url), username, password).await;
                }
                for (safe_id, files) in &desired {
                    let existing_remote: HashSet<&str> = remote_manifest
                        .get(safe_id)
                        .map(|v| v.iter().map(|s| s.as_str()).collect())
                        .unwrap_or_default();
                    let missing: Vec<&String> = files
                        .iter()
                        .filter(|f| !existing_remote.contains(f.as_str()))
                        .collect();
                    if missing.is_empty() {
                        continue;
                    }
                    let note_dir_rel = format!("{}/{}", WEBDAV_ATTACHMENTS_DIR, safe_id);
                    if let Ok(note_dir_url) = build_webdav_file_url(trimmed, &note_dir_rel) {
                        webdav_mkcol(&client, &format!("{}/", note_dir_url), username, password)
                            .await;
                    }
                    if let Ok(local_dir) = attachments::note_attachments_dir(cfg, safe_id) {
                        for fname in missing {
                            let local_path = local_dir.join(fname);
                            if let Ok(bytes) = fs::read(&local_path) {
                                let rel =
                                    format!("{}/{}/{}", WEBDAV_ATTACHMENTS_DIR, safe_id, fname);
                                if let Ok(put_url) = build_webdav_file_url(trimmed, &rel) {
                                    let _ = apply_basic_auth(
                                        client
                                            .put(&put_url)
                                            .header(
                                                "Content-Type",
                                                attachments::mime_for_filename(fname),
                                            )
                                            .body(bytes),
                                        username,
                                        password,
                                    )
                                    .send()
                                    .await;
                                }
                            }
                        }
                    }
                }
            }

            // 2. Delete stale/removed attachments from WebDAV
            for (safe_id, old_files) in &remote_manifest {
                let keep: HashSet<&str> = desired
                    .get(safe_id)
                    .map(|v| v.iter().map(|s| s.as_str()).collect())
                    .unwrap_or_default();
                for old_fname in old_files {
                    if !keep.contains(old_fname.as_str()) {
                        let rel = format!("{}/{}/{}", WEBDAV_ATTACHMENTS_DIR, safe_id, old_fname);
                        if let Ok(del_url) = build_webdav_file_url(trimmed, &rel) {
                            let _ = apply_basic_auth(client.delete(&del_url), username, password)
                                .send()
                                .await;
                        }
                    }
                }
                if keep.is_empty() {
                    let rel_dir = format!("{}/{}/", WEBDAV_ATTACHMENTS_DIR, safe_id);
                    if let Ok(del_dir_url) = build_webdav_file_url(trimmed, &rel_dir) {
                        let _ = apply_basic_auth(client.delete(&del_dir_url), username, password)
                            .send()
                            .await;
                    }
                }
            }

            // 3. Update or clean up manifest.json
            if let Ok(manifest_url) = build_webdav_file_url(trimmed, WEBDAV_ATTACHMENTS_MANIFEST) {
                if desired.is_empty() {
                    if !remote_manifest.is_empty() {
                        let _ = apply_basic_auth(client.delete(&manifest_url), username, password)
                            .send()
                            .await;
                    }
                } else if let Ok(manifest_json) = serde_json::to_string(&desired) {
                    let _ = apply_basic_auth(
                        client
                            .put(&manifest_url)
                            .header("Content-Type", "application/json")
                            .body(manifest_json),
                        username,
                        password,
                    )
                    .send()
                    .await;
                }
            }
        }
    }

    let res = apply_basic_auth(
        client
            .put(&file_url)
            .header("Content-Type", "application/json")
            .body(filtered_notes_json.to_string()),
        username,
        password,
    )
    .send()
    .await
    .map_err(|e| format!("WebDAV push failed: {}", e))?;

    let status = res.status();
    if status.is_success() {
        Ok("Synced to WebDAV".to_string())
    } else {
        let body = res.text().await.unwrap_or_default();
        Err(format!(
            "WebDAV push failed (HTTP {}): {}",
            status.as_u16(),
            body.chars().take(180).collect::<String>()
        ))
    }
}

/// Delete `<base_url>/carrotnotes_backup.json` and any synced `attachments/` from WebDAV. Treats 404 as already removed.
pub async fn delete_backup(
    base_url: &str,
    username: &str,
    password: &str,
) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    let file_url = build_webdav_file_url(trimmed, WEBDAV_BACKUP_FILE)?;
    let client = build_client()?;

    // Clean up remote attachments directory and manifest first (best-effort)
    let remote_manifest = fetch_remote_manifest(&client, trimmed, username, password).await;
    for (safe_id, files) in &remote_manifest {
        for fname in files {
            let rel = format!("{}/{}/{}", WEBDAV_ATTACHMENTS_DIR, safe_id, fname);
            if let Ok(u) = build_webdav_file_url(trimmed, &rel) {
                let _ = apply_basic_auth(client.delete(&u), username, password).send().await;
            }
        }
        let dir_rel = format!("{}/{}/", WEBDAV_ATTACHMENTS_DIR, safe_id);
        if let Ok(u) = build_webdav_file_url(trimmed, &dir_rel) {
            let _ = apply_basic_auth(client.delete(&u), username, password).send().await;
        }
    }
    if let Ok(u) = build_webdav_file_url(trimmed, WEBDAV_ATTACHMENTS_MANIFEST) {
        let _ = apply_basic_auth(client.delete(&u), username, password).send().await;
    }
    if let Ok(u) = build_webdav_file_url(trimmed, &format!("{}/", WEBDAV_ATTACHMENTS_DIR)) {
        let _ = apply_basic_auth(client.delete(&u), username, password).send().await;
    }

    let res = apply_basic_auth(client.delete(&file_url), username, password)
        .send()
        .await
        .map_err(|e| format!("WebDAV delete failed: {}", e))?;

    let status = res.status();
    if status.is_success() || status.as_u16() == 404 {
        Ok("All synced notes and attachments removed from WebDAV".to_string())
    } else {
        let body = res.text().await.unwrap_or_default();
        Err(format!(
            "WebDAV delete failed (HTTP {}): {}",
            status.as_u16(),
            body.chars().take(180).collect::<String>()
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_webdav_file_url_normalizes_slashes() {
        assert_eq!(
            build_webdav_file_url(
                "https://cloud.example.com/remote.php/dav/files/alice/CarrotNotes///",
                "carrotnotes_backup.json"
            )
            .unwrap(),
            "https://cloud.example.com/remote.php/dav/files/alice/CarrotNotes/carrotnotes_backup.json"
        );
    }

    #[test]
    fn build_webdav_file_url_rejects_invalid_scheme() {
        assert!(build_webdav_file_url("ftp://example.com/notes", "a.json").is_err());
        assert!(build_webdav_file_url("   ", "a.json").is_err());
    }
}
