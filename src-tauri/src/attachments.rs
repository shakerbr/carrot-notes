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

pub fn delete_attachment(
    config_dir: &Path,
    note_id: &str,
    filename: &str,
) -> Result<(), String> {
    if !is_valid_attachment_filename(filename) {
        return Err("Invalid attachment filename".to_string());
    }
    let path = note_attachments_dir(config_dir, note_id)?.join(filename);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed to delete attachment: {}", e))?;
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
}
