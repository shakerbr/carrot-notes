use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_ATTACHMENT_BYTES: usize = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif",
];

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn sanitize_note_id(note_id: &str) -> Result<String, String> {
    let cleaned: String = note_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if cleaned.is_empty() || cleaned.contains("..") {
        return Err("Invalid note ID".to_string());
    }
    Ok(cleaned)
}

pub fn is_valid_attachment_filename(filename: &str) -> bool {
    if filename.is_empty()
        || filename.len() > 160
        || filename.contains('/')
        || filename.contains('\\')
        || filename.contains("..")
        || filename.contains('\0')
    {
        return false;
    }
    let Some(ext) = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
    else {
        return false;
    };
    ALLOWED_EXTENSIONS.contains(&ext.as_str())
}

pub fn mime_for_filename(filename: &str) -> &'static str {
    match Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .as_deref()
    {
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("svg") => "image/svg+xml",
        Some("bmp") => "image/bmp",
        Some("ico") => "image/x-icon",
        Some("avif") => "image/avif",
        _ => "image/png",
    }
}

pub fn attachments_root(config_dir: &Path) -> PathBuf {
    config_dir.join("attachments")
}

pub fn note_attachments_dir(config_dir: &Path, note_id: &str) -> Result<PathBuf, String> {
    let safe_id = sanitize_note_id(note_id)?;
    Ok(attachments_root(config_dir).join(safe_id))
}

pub fn list_note_attachments(config_dir: &Path, note_id: &str) -> Vec<String> {
    let Ok(dir) = note_attachments_dir(config_dir, note_id) else {
        return Vec::new();
    };
    if !dir.exists() {
        return Vec::new();
    }
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut files: Vec<String> = entries
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            if !p.is_file() {
                return None;
            }
            let name = p.file_name()?.to_str()?.to_string();
            if is_valid_attachment_filename(&name) {
                Some(name)
            } else {
                None
            }
        })
        .collect();
    files.sort();
    files
}

pub fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

pub fn base64_decode(input: &str) -> Result<Vec<u8>, String> {
    let mut vals: Vec<u8> = Vec::with_capacity(input.len());
    for b in input.bytes() {
        if b.is_ascii_whitespace() {
            continue;
        }
        if b == b'=' {
            vals.push(64);
            continue;
        }
        let v = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return Err("Invalid base64 character".to_string()),
        };
        vals.push(v);
    }
    if vals.len() % 4 != 0 {
        return Err("Invalid base64 length".to_string());
    }
    let mut out = Vec::with_capacity((vals.len() / 4) * 3);
    for chunk in vals.chunks_exact(4) {
        let (a, b, c, d) = (chunk[0], chunk[1], chunk[2], chunk[3]);
        if a == 64 || b == 64 {
            return Err("Invalid base64 padding".to_string());
        }
        out.push((a << 2) | (b >> 4));
        if c != 64 {
            out.push((b << 4) | (c >> 2));
            if d != 64 {
                out.push((c << 6) | d);
            }
        }
    }
    Ok(out)
}

pub fn save_attachment(
    config_dir: &Path,
    note_id: &str,
    filename_hint: &str,
    base64_data: &str,
) -> Result<String, String> {
    let raw_b64 = base64_data
        .split_once(',')
        .map(|(_, rest)| rest)
        .unwrap_or(base64_data);
    let bytes = base64_decode(raw_b64)?;
    if bytes.is_empty() {
        return Err("Attachment is empty".to_string());
    }
    if bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err("Attachment exceeds 15 MB limit".to_string());
    }

    let ext = Path::new(filename_hint)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .filter(|e| ALLOWED_EXTENSIONS.contains(&e.as_str()))
        .unwrap_or_else(|| "png".to_string());

    let dir = note_attachments_dir(config_dir, note_id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create attachments dir: {}", e))?;

    let mut ts = now_epoch_ms();
    let mut filename = format!("img-{}.{}", ts, ext);
    let mut path = dir.join(&filename);
    while path.exists() {
        ts = ts.saturating_add(1);
        filename = format!("img-{}.{}", ts, ext);
        path = dir.join(&filename);
    }

    fs::write(&path, &bytes).map_err(|e| format!("Failed to write attachment: {}", e))?;
    Ok(filename)
}

pub fn save_attachment_from_path(
    config_dir: &Path,
    note_id: &str,
    source_path: &Path,
) -> Result<(String, String, String), String> {
    if !source_path.is_file() {
        return Err("Selected file does not exist".to_string());
    }
    let ext = source_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .filter(|e| ALLOWED_EXTENSIONS.contains(&e.as_str()))
        .ok_or_else(|| "Unsupported image format".to_string())?;

    let bytes = fs::read(source_path).map_err(|e| format!("Failed to read image file: {}", e))?;
    if bytes.is_empty() {
        return Err("Image file is empty".to_string());
    }
    if bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err("Image exceeds 15 MB limit".to_string());
    }

    let dir = note_attachments_dir(config_dir, note_id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create attachments dir: {}", e))?;

    let mut ts = now_epoch_ms();
    let mut filename = format!("img-{}.{}", ts, ext);
    let mut dest = dir.join(&filename);
    while dest.exists() {
        ts = ts.saturating_add(1);
        filename = format!("img-{}.{}", ts, ext);
        dest = dir.join(&filename);
    }

    fs::write(&dest, &bytes).map_err(|e| format!("Failed to save attachment: {}", e))?;
    let mime = mime_for_filename(&filename);
    let data_url = format!("data:{};base64,{}", mime, base64_encode(&bytes));
    let alt = source_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("image")
        .to_string();
    Ok((filename, data_url, alt))
}

pub fn save_attachment_bytes_exact(
    config_dir: &Path,
    note_id: &str,
    filename: &str,
    bytes: &[u8],
) -> Result<(), String> {
    if !is_valid_attachment_filename(filename) {
        return Err("Invalid attachment filename".to_string());
    }
    if bytes.is_empty() || bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err("Invalid attachment size".to_string());
    }
    let dir = note_attachments_dir(config_dir, note_id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create attachments dir: {}", e))?;
    fs::write(dir.join(filename), bytes)
        .map_err(|e| format!("Failed to write attachment: {}", e))
}

pub fn save_attachment_data_url_exact(
    config_dir: &Path,
    note_id: &str,
    filename: &str,
    data_url: &str,
) -> Result<(), String> {
    let b64_part = data_url
        .split_once(',')
        .map(|(_, right)| right)
        .unwrap_or(data_url);
    let bytes = base64_decode(b64_part)?;
    save_attachment_bytes_exact(config_dir, note_id, filename, &bytes)
}

/// For Cloud JSON sync push: embeds ONLY currently referenced attachments inside
/// each note's `attachments` map. Removed images are omitted automatically.
pub fn embed_referenced_attachments_in_notes_json(
    config_dir: &Path,
    notes_json: &str,
) -> Result<String, String> {
    let mut notes: Vec<serde_json::Value> = serde_json::from_str(notes_json)
        .map_err(|e| format!("Invalid notes JSON: {}", e))?;
    for note in &mut notes {
        let Some(obj) = note.as_object_mut() else {
            continue;
        };
        obj.remove("attachments");
        let Some(note_id) = obj.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()) else {
            continue;
        };
        let content = obj
            .get("content")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let referenced = extract_referenced_attachments(content);
        if referenced.is_empty() {
            continue;
        }
        let mut att_map = serde_json::Map::new();
        for fname in list_note_attachments(config_dir, &note_id) {
            if referenced.contains(&fname) {
                if let Ok(data_url) = read_attachment_data_url(config_dir, &note_id, &fname) {
                    att_map.insert(fname, serde_json::Value::String(data_url));
                }
            }
        }
        if !att_map.is_empty() {
            obj.insert("attachments".to_string(), serde_json::Value::Object(att_map));
        }
    }
    serde_json::to_string(&notes).map_err(|e| e.to_string())
}

/// For Cloud JSON sync pull/restore: writes any embedded `attachments` map files
/// to local storage and strips the inline base64 map from the note objects.
pub fn extract_and_strip_embedded_attachments(
    config_dir: &Path,
    notes: &mut [serde_json::Value],
) {
    for note in notes {
        let Some(obj) = note.as_object_mut() else {
            continue;
        };
        let Some(att_val) = obj.remove("attachments") else {
            continue;
        };
        let Some(note_id) = obj.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()) else {
            continue;
        };
        if let Some(att_map) = att_val.as_object() {
            for (fname, val) in att_map {
                if let Some(data_url) = val.as_str() {
                    let _ = save_attachment_data_url_exact(config_dir, &note_id, fname, data_url);
                }
            }
        }
    }
}

pub fn read_attachment_data_url(
    config_dir: &Path,
    note_id: &str,
    filename: &str,
) -> Result<String, String> {
    if !is_valid_attachment_filename(filename) {
        return Err("Invalid attachment filename".to_string());
    }
    let path = note_attachments_dir(config_dir, note_id)?.join(filename);
    if !path.exists() {
        return Err("Attachment not found".to_string());
    }
    let bytes = fs::read(&path).map_err(|e| format!("Failed to read attachment: {}", e))?;
    let mime = mime_for_filename(filename);
    Ok(format!("data:{};base64,{}", mime, base64_encode(&bytes)))
}

pub fn cleanup_preview_file(safe_note_id: &str, filename: &str) {
    let preview_path = std::env::temp_dir()
        .join("carrotnotes-preview")
        .join(format!("{}_{}", safe_note_id, filename));
    let _ = fs::remove_file(preview_path);
}

pub fn cleanup_preview_files_for_note(safe_note_id: &str) {
    let preview_dir = std::env::temp_dir().join("carrotnotes-preview");
    let prefix = format!("{}_", safe_note_id);
    if let Ok(entries) = fs::read_dir(&preview_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                    if name.starts_with(&prefix) {
                        let _ = fs::remove_file(&p);
                    }
                }
            }
        }
    }
}

fn collect_referenced_from_notes_json(
    notes_json: &str,
    out: &mut HashMap<String, HashSet<String>>,
) -> bool {
    let Ok(notes) = serde_json::from_str::<Vec<serde_json::Value>>(notes_json) else {
        return false;
    };
    for note in &notes {
        let Some(raw_id) = note.get("id").and_then(|v| v.as_str()) else {
            continue;
        };
        let Ok(safe_id) = sanitize_note_id(raw_id) else {
            continue;
        };
        let content = note.get("content").and_then(|v| v.as_str()).unwrap_or("");
        let refs = extract_referenced_attachments(content);
        let entry = out.entry(safe_id).or_default();
        entry.extend(refs);
    }
    true
}

fn collect_snapshot_referenced_attachments(
    config_dir: &Path,
    out: &mut HashMap<String, HashSet<String>>,
) {
    let snaps_dir = config_dir.join("snapshots");
    let Ok(entries) = fs::read_dir(&snaps_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.starts_with("snap-") || !name.ends_with(".json") {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&path) {
            let _ = collect_referenced_from_notes_json(&raw, out);
        }
    }
}

pub fn delete_attachment(
    config_dir: &Path,
    note_id: &str,
    filename: &str,
) -> Result<(), String> {
    if !is_valid_attachment_filename(filename) {
        return Err("Invalid attachment filename".to_string());
    }
    let safe_id = sanitize_note_id(note_id)?;
    cleanup_preview_file(&safe_id, filename);

    // Keep the local file if any saved snapshot still references it so snapshot rollback stays intact
    let mut snap_refs: HashMap<String, HashSet<String>> = HashMap::new();
    collect_snapshot_referenced_attachments(config_dir, &mut snap_refs);
    if snap_refs
        .get(&safe_id)
        .map(|s| s.contains(filename))
        .unwrap_or(false)
    {
        return Ok(());
    }

    let dir = note_attachments_dir(config_dir, note_id)?;
    let path = dir.join(filename);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed to delete attachment: {}", e))?;
    }
    if fs::read_dir(&dir)
        .map(|mut d| d.next().is_none())
        .unwrap_or(false)
    {
        let _ = fs::remove_dir(&dir);
    }
    Ok(())
}

pub fn copy_dir_attachments(src_dir: &Path, dst_dir: &Path) -> Result<usize, String> {
    if !src_dir.exists() {
        return Ok(0);
    }
    let mut count = 0usize;
    let entries = fs::read_dir(src_dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !is_valid_attachment_filename(name) {
            continue;
        }
        fs::create_dir_all(dst_dir).map_err(|e| e.to_string())?;
        fs::copy(&path, dst_dir.join(name)).map_err(|e| e.to_string())?;
        count += 1;
    }
    Ok(count)
}

/// Extracts all valid local attachment filenames referenced via Markdown image
/// syntax `![alt](filename)` inside a note's content.
pub fn extract_referenced_attachments(content: &str) -> HashSet<String> {
    let mut refs = HashSet::new();
    let bytes = content.as_bytes();
    let mut i = 0;
    while i + 4 < bytes.len() {
        if bytes[i] == b'!' && bytes[i + 1] == b'[' {
            if let Some(close_bracket) = content[i + 2..].find("](") {
                let target_start = i + 2 + close_bracket + 2;
                if let Some(close_paren) = content[target_start..].find(')') {
                    let raw = content[target_start..target_start + close_paren].trim();
                    // Strip optional title part: `filename.png "title"` -> `filename.png`
                    let token = raw.split_whitespace().next().unwrap_or("");
                    let clean = token.trim_matches(|c| c == '<' || c == '>');
                    if is_valid_attachment_filename(clean) {
                        refs.insert(clean.to_string());
                    }
                    i = target_start + close_paren + 1;
                    continue;
                }
            }
        }
        i += 1;
    }
    refs
}

/// Deletes attachment files no longer referenced by any active note in `notes_json`
/// OR any saved local snapshot in `config_dir/snapshots/`, and removes empty note
/// attachment directories.
pub fn prune_unused_attachments(config_dir: &Path, notes_json: &str) -> usize {
    let mut retained_refs: HashMap<String, HashSet<String>> = HashMap::new();
    if !collect_referenced_from_notes_json(notes_json, &mut retained_refs) {
        return 0;
    }
    collect_snapshot_referenced_attachments(config_dir, &mut retained_refs);

    let root = attachments_root(config_dir);
    let Ok(note_dirs) = fs::read_dir(&root) else {
        return 0;
    };

    let mut removed = 0usize;
    for entry in note_dirs.flatten() {
        let dir_path = entry.path();
        if !dir_path.is_dir() {
            continue;
        }
        let Some(dir_name) = dir_path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        match retained_refs.get(dir_name) {
            None => {
                if let Ok(files) = fs::read_dir(&dir_path) {
                    removed += files.flatten().count();
                }
                let _ = fs::remove_dir_all(&dir_path);
                cleanup_preview_files_for_note(dir_name);
            }
            Some(referenced) => {
                if let Ok(files) = fs::read_dir(&dir_path) {
                    for file_entry in files.flatten() {
                        let fpath = file_entry.path();
                        if !fpath.is_file() {
                            continue;
                        }
                        let Some(fname) = fpath.file_name().and_then(|n| n.to_str()) else {
                            continue;
                        };
                        if !referenced.contains(fname) && fs::remove_file(&fpath).is_ok() {
                            cleanup_preview_file(dir_name, fname);
                            removed += 1;
                        }
                    }
                }
                if fs::read_dir(&dir_path)
                    .map(|mut d| d.next().is_none())
                    .unwrap_or(false)
                {
                    let _ = fs::remove_dir(&dir_path);
                }
            }
        }
    }
    removed
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "carrotnotes_att_test_{}_{}",
            tag,
            now_epoch_ms()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn base64_round_trip_handles_padding() {
        for sample in [b"".as_slice(), b"a", b"ab", b"abc", b"hello world!", &[0, 255, 128, 64, 1]] {
            let encoded = base64_encode(sample);
            let decoded = base64_decode(&encoded).unwrap();
            assert_eq!(decoded, sample);
        }
    }

    #[test]
    fn attachment_filename_validation_blocks_traversal() {
        assert!(is_valid_attachment_filename("img-123.png"));
        assert!(is_valid_attachment_filename("screenshot.WEBP"));
        assert!(!is_valid_attachment_filename("../secret.png"));
        assert!(!is_valid_attachment_filename("sub/img.png"));
        assert!(!is_valid_attachment_filename("payload.exe"));
    }

    #[test]
    fn save_and_read_attachment_round_trip() {
        let dir = temp_dir("roundtrip");
        let fake_png = b"\x89PNG\r\n\x1a\nhello";
        let data_url_in = format!("data:image/png;base64,{}", base64_encode(fake_png));
        let saved = save_attachment(&dir, "note_42", "clip.png", &data_url_in).unwrap();
        assert!(saved.starts_with("img-") && saved.ends_with(".png"));

        let listed = list_note_attachments(&dir, "note_42");
        assert_eq!(listed, vec![saved.clone()]);

        let read_back = read_attachment_data_url(&dir, "note_42", &saved).unwrap();
        assert_eq!(read_back, data_url_in);

        delete_attachment(&dir, "note_42", &saved).unwrap();
        assert!(list_note_attachments(&dir, "note_42").is_empty());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn prune_unused_attachments_removes_unreferenced_files_and_deleted_notes() {
        let dir = temp_dir("prune");
        let fake_png = b"\x89PNG\r\n\x1a\nhello";
        let data_url = format!("data:image/png;base64,{}", base64_encode(fake_png));
        let keep_file = save_attachment(&dir, "note_1", "keep.png", &data_url).unwrap();
        let drop_file = save_attachment(&dir, "note_1", "drop.png", &data_url).unwrap();
        let _orphan = save_attachment(&dir, "note_deleted", "old.png", &data_url).unwrap();

        let notes_json = serde_json::json!([
            {
                "id": "note_1",
                "title": "Test",
                "content": format!("Hello ![kept]({}) world", keep_file)
            }
        ])
        .to_string();

        let removed = prune_unused_attachments(&dir, &notes_json);
        assert!(removed >= 2);
        assert_eq!(list_note_attachments(&dir, "note_1"), vec![keep_file]);
        assert!(!list_note_attachments(&dir, "note_1").contains(&drop_file));
        assert!(list_note_attachments(&dir, "note_deleted").is_empty());
        assert!(!note_attachments_dir(&dir, "note_deleted").unwrap().exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn prune_retains_attachments_referenced_by_snapshots_until_snapshot_deleted() {
        let dir = temp_dir("snap_retain");
        let fake_png = b"\x89PNG\r\n\x1a\nhello";
        let data_url = format!("data:image/png;base64,{}", base64_encode(fake_png));
        let snap_img = save_attachment(&dir, "note_1", "history.png", &data_url).unwrap();

        // Save a snapshot that references snap_img
        let snaps_dir = dir.join("snapshots");
        fs::create_dir_all(&snaps_dir).unwrap();
        let snap_path = snaps_dir.join("snap-1700000000000.json");
        let snap_json = serde_json::json!([
            {
                "id": "note_1",
                "title": "Test",
                "content": format!("![old]({})", snap_img)
            }
        ])
        .to_string();
        fs::write(&snap_path, &snap_json).unwrap();

        // Active note no longer references snap_img
        let active_json = serde_json::json!([
            { "id": "note_1", "title": "Test", "content": "Image removed" }
        ])
        .to_string();

        // Both delete_attachment and prune_unused_attachments must retain snap_img while snapshot exists
        delete_attachment(&dir, "note_1", &snap_img).unwrap();
        assert_eq!(list_note_attachments(&dir, "note_1"), vec![snap_img.clone()]);
        assert_eq!(prune_unused_attachments(&dir, &active_json), 0);
        assert_eq!(list_note_attachments(&dir, "note_1"), vec![snap_img.clone()]);

        // Once the snapshot is deleted, prune garbage-collects snap_img
        fs::remove_file(&snap_path).unwrap();
        assert_eq!(prune_unused_attachments(&dir, &active_json), 1);
        assert!(list_note_attachments(&dir, "note_1").is_empty());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn embed_and_extract_attachments_round_trip_for_remote_sync() {
        let src_dir = temp_dir("embed_src");
        let dst_dir = temp_dir("embed_dst");
        let fake_png = b"\x89PNG\r\n\x1a\nremote-sync-payload";
        let data_url = format!("data:image/png;base64,{}", base64_encode(fake_png));
        let filename = save_attachment(&src_dir, "note_sync", "pic.png", &data_url).unwrap();

        let notes_json = serde_json::json!([
            {
                "id": "note_sync",
                "title": "Synced",
                "content": format!("See ![pic]({})", filename)
            }
        ])
        .to_string();

        let embedded = embed_referenced_attachments_in_notes_json(&src_dir, &notes_json).unwrap();
        let mut embedded_val: Vec<serde_json::Value> = serde_json::from_str(&embedded).unwrap();
        assert!(embedded_val[0].get("attachments").is_some());

        extract_and_strip_embedded_attachments(&dst_dir, &mut embedded_val);
        assert!(embedded_val[0].get("attachments").is_none());

        let restored = read_attachment_data_url(&dst_dir, "note_sync", &filename).unwrap();
        assert_eq!(restored, data_url);

        let _ = fs::remove_dir_all(&src_dir);
        let _ = fs::remove_dir_all(&dst_dir);
    }
}
