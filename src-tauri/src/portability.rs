use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use crate::attachments;
use serde_json::{json, Value};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const MAX_IMPORT_FILES: usize = 500;
const MAX_IMPORT_FILE_BYTES: u64 = 1024 * 1024; // 1 MB per markdown file

fn sanitize_zip_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        "Untitled Note".to_string()
    } else {
        trimmed.chars().take(80).collect()
    }
}

/// Format a note as Markdown, including lightweight YAML frontmatter when tags exist.
pub fn format_note_markdown_for_export(note: &Value) -> String {
    let content = note["content"].as_str().unwrap_or("");
    let tags: Vec<&str> = note["tags"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::trim))
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();

    if tags.is_empty() {
        content.to_string()
    } else {
        let mut out = String::from("---\ntags: [");
        out.push_str(&tags.join(", "));
        out.push_str("]\n---\n\n");
        out.push_str(content);
        out
    }
}

/// Write a `.zip` backup containing `carrotnotes_backup.json`, individual `.md` files
/// (or per-note `<Title>__<id>/note.md` bundle folders when attachments exist), and
/// `attachments/<id>/<filename>` copies.
pub fn write_notes_zip(notes_json: &str, dest_path: &Path) -> Result<usize, String> {
    write_notes_zip_with_attachments(notes_json, dest_path, None)
}

pub fn write_notes_zip_with_attachments(
    notes_json: &str,
    dest_path: &Path,
    config_dir: Option<&Path>,
) -> Result<usize, String> {
    let notes: Vec<Value> = serde_json::from_str(notes_json)
        .map_err(|e| format!("Invalid notes JSON: {}", e))?;

    let exportable: Vec<&Value> = notes
        .iter()
        .filter(|n| !n["isTemporary"].as_bool().unwrap_or(false))
        .collect();

    let file = File::create(dest_path)
        .map_err(|e| format!("Failed to create zip file: {}", e))?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    // 1. Write full structured JSON backup
    let backup_json = serde_json::to_string_pretty(&exportable)
        .map_err(|e| format!("Failed to serialize backup JSON: {}", e))?;
    zip.start_file("carrotnotes_backup.json", options)
        .map_err(|e| format!("Failed to start JSON entry in zip: {}", e))?;
    zip.write_all(backup_json.as_bytes())
        .map_err(|e| format!("Failed to write JSON to zip: {}", e))?;

    // 2. Write individual Markdown files (or per-note bundle folders with attachments) under notes/
    let mut used_names: HashSet<String> = HashSet::new();
    for note in &exportable {
        let raw_title = note["title"].as_str().unwrap_or("Untitled Note");
        let note_id = note["id"].as_str().unwrap_or("");
        let base = sanitize_zip_filename(raw_title);
        let md = format_note_markdown_for_export(note);

        let content = note["content"].as_str().unwrap_or("");
        let referenced = attachments::extract_referenced_attachments(content);
        let att_files: Vec<String> = match (config_dir, !note_id.is_empty()) {
            (Some(cfg), true) => attachments::list_note_attachments(cfg, note_id)
                .into_iter()
                .filter(|f| referenced.contains(f))
                .collect(),
            _ => Vec::new(),
        };

        if !att_files.is_empty() {
            let folder = format!("notes/{}__{}", base, note_id);
            let md_entry = format!("{}/note.md", folder);
            zip.start_file(&md_entry, options)
                .map_err(|e| format!("Failed to add {} to zip: {}", md_entry, e))?;
            zip.write_all(md.as_bytes())
                .map_err(|e| format!("Failed to write {} to zip: {}", md_entry, e))?;

            if let Some(cfg) = config_dir {
                if let Ok(att_dir) = attachments::note_attachments_dir(cfg, note_id) {
                    for att in &att_files {
                        if let Ok(bytes) = fs::read(att_dir.join(att)) {
                            let bundle_att = format!("{}/{}", folder, att);
                            zip.start_file(&bundle_att, options)
                                .map_err(|e| format!("Failed to add {} to zip: {}", bundle_att, e))?;
                            zip.write_all(&bytes)
                                .map_err(|e| format!("Failed to write {} to zip: {}", bundle_att, e))?;

                            let canonical_att = format!("attachments/{}/{}", note_id, att);
                            zip.start_file(&canonical_att, options)
                                .map_err(|e| format!("Failed to add {} to zip: {}", canonical_att, e))?;
                            zip.write_all(&bytes)
                                .map_err(|e| format!("Failed to write {} to zip: {}", canonical_att, e))?;
                        }
                    }
                }
            }
        } else {
            let mut filename = format!("notes/{}.md", base);
            let mut suffix = 2usize;
            while used_names.contains(&filename.to_lowercase()) {
                filename = format!("notes/{} ({}).md", base, suffix);
                suffix += 1;
            }
            used_names.insert(filename.to_lowercase());

            zip.start_file(&filename, options)
                .map_err(|e| format!("Failed to add {} to zip: {}", filename, e))?;
            zip.write_all(md.as_bytes())
                .map_err(|e| format!("Failed to write {} to zip: {}", filename, e))?;
        }
    }

    zip.finish()
        .map_err(|e| format!("Failed to finalize zip archive: {}", e))?;

    Ok(exportable.len())
}

/// Parse optional YAML frontmatter (`title`, `tags`) from a Markdown file.
pub fn parse_markdown_file(filename_stem: &str, raw: &str) -> (String, String, Vec<String>) {
    let mut title = filename_stem.trim().to_string();
    let mut tags: Vec<String> = Vec::new();

    let normalized = raw.replace("\r\n", "\n");
    let text_ref = normalized.as_str();

    if let Some(rest) = text_ref.strip_prefix("---\n") {
        if let Some(end_idx) = rest.find("\n---\n").or_else(|| rest.find("\n---")) {
            let fm = &rest[..end_idx];
            let after_delim = &rest[end_idx + 4..];
            let body = after_delim.trim_start_matches('\n');

            let mut in_tags_list = false;
            for line in fm.lines() {
                let trimmed = line.trim();
                if let Some(val) = trimmed.strip_prefix("title:") {
                    in_tags_list = false;
                    let cleaned = val.trim().trim_matches('"').trim_matches('\'').trim();
                    if !cleaned.is_empty() {
                        title = cleaned.to_string();
                    }
                } else if let Some(val) = trimmed.strip_prefix("tags:") {
                    let val = val.trim();
                    if val.is_empty() {
                        in_tags_list = true;
                    } else {
                        in_tags_list = false;
                        let inner = val.trim_start_matches('[').trim_end_matches(']');
                        for part in inner.split(',') {
                            let tag = part
                                .trim()
                                .trim_matches('"')
                                .trim_matches('\'')
                                .trim_start_matches('#')
                                .to_lowercase();
                            if !tag.is_empty() && !tags.contains(&tag) {
                                tags.push(tag);
                            }
                        }
                    }
                } else if in_tags_list {
                    if let Some(item) = trimmed.strip_prefix('-') {
                        let tag = item
                            .trim()
                            .trim_matches('"')
                            .trim_matches('\'')
                            .trim_start_matches('#')
                            .to_lowercase();
                        if !tag.is_empty() && !tags.contains(&tag) {
                            tags.push(tag);
                        }
                    } else if !trimmed.is_empty() {
                        in_tags_list = false;
                    }
                }
            }

            if title.is_empty() {
                title = "Untitled Note".to_string();
            }
            return (title, body.to_string(), tags);
        }
    }

    if title.is_empty() {
        title = "Untitled Note".to_string();
    }
    (title, normalized, tags)
}

fn collect_md_files(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 2 || out.len() >= MAX_IMPORT_FILES {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut paths: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
    paths.sort();

    for path in paths {
        if out.len() >= MAX_IMPORT_FILES {
            break;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            if name.eq_ignore_ascii_case("deleted") {
                continue;
            }
            collect_md_files(&path, depth + 1, out);
        } else if path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("md"))
            .unwrap_or(false)
        {
            if let Ok(meta) = fs::metadata(&path) {
                if meta.len() <= MAX_IMPORT_FILE_BYTES {
                    out.push(path);
                }
            }
        }
    }
}

/// Read notes from a `.zip` backup (`carrotnotes_backup.json` if present, otherwise `*.md` files),
/// also restoring any bundled `attachments/<note_id>/<filename>` entries when `config_dir` is provided.
pub fn read_notes_zip(zip_path: &Path) -> Result<(String, Vec<Value>), String> {
    read_notes_zip_with_attachments(zip_path, None)
}

pub fn read_notes_zip_with_attachments(
    zip_path: &Path,
    config_dir: Option<&Path>,
) -> Result<(String, Vec<Value>), String> {
    let file = File::open(zip_path)
        .map_err(|e| format!("Failed to open zip file: {}", e))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| format!("Invalid zip archive: {}", e))?;

    // Restore any canonical attachments/<note_id>/<filename> entries
    if let Some(cfg) = config_dir {
        for i in 0..archive.len() {
            let Ok(mut entry) = archive.by_index(i) else {
                continue;
            };
            if entry.is_dir() || entry.size() > attachments::MAX_ATTACHMENT_BYTES as u64 {
                continue;
            }
            let name = entry.name().to_string();
            let Some(rest) = name.strip_prefix("attachments/") else {
                continue;
            };
            let Some((raw_id, filename)) = rest.split_once('/') else {
                continue;
            };
            if filename.contains('/') || !attachments::is_valid_attachment_filename(filename) {
                continue;
            }
            if let Ok(att_dir) = attachments::note_attachments_dir(cfg, raw_id) {
                let mut buf = Vec::new();
                if entry.read_to_end(&mut buf).is_ok() && fs::create_dir_all(&att_dir).is_ok() {
                    let _ = fs::write(att_dir.join(filename), &buf);
                }
            }
        }
    }

    // Prefer full-fidelity carrotnotes_backup.json when present
    if let Ok(mut entry) = archive.by_name("carrotnotes_backup.json") {
        if entry.size() <= 50 * 1024 * 1024 {
            let mut raw = String::new();
            entry
                .read_to_string(&mut raw)
                .map_err(|e| format!("Failed to read carrotnotes_backup.json: {}", e))?;
            let parsed: Value = serde_json::from_str(&raw)
                .map_err(|e| format!("Invalid carrotnotes_backup.json: {}", e))?;
            if let Some(arr) = parsed.as_array() {
                return Ok(("backup_json".to_string(), arr.clone()));
            }
        }
    }

    // Fallback: import any .md files inside the archive
    let mut imported = Vec::new();
    for i in 0..archive.len() {
        if imported.len() >= MAX_IMPORT_FILES {
            break;
        }
        let Ok(mut entry) = archive.by_index(i) else {
            continue;
        };
        if entry.is_dir() || entry.size() > MAX_IMPORT_FILE_BYTES {
            continue;
        }
        let name = entry.name().to_string();
        if !name.to_lowercase().ends_with(".md") || name.contains("__MACOSX/") {
            continue;
        }
        let mut raw = String::new();
        if entry.read_to_string(&mut raw).is_err() {
            continue;
        }
        let stem = Path::new(&name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled Note");
        let (title, content, tags) = parse_markdown_file(stem, &raw);
        imported.push(json!({
            "title": title,
            "content": content,
            "tags": tags,
        }));
    }

    Ok(("markdown".to_string(), imported))
}

fn current_date_stamp() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let days = secs.div_euclid(86_400) + 719_468;
    let era = days.div_euclid(146_097);
    let doe = (days - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    format!("{:04}-{:02}-{:02}", year, m, d)
}

/// Export all non-temporary notes as individual `.md` files (or `<Title>__<id>/note.md`
/// bundle folders with sibling images when attachments exist) inside a newly created
/// `CarrotNotes-Markdown-YYYY-MM-DD` subfolder under `parent_dir`.
/// Returns `(count, created_folder_path)`.
pub fn write_markdown_folder(notes_json: &str, parent_dir: &Path) -> Result<(usize, PathBuf), String> {
    write_markdown_folder_with_attachments(notes_json, parent_dir, None)
}

pub fn write_markdown_folder_with_attachments(
    notes_json: &str,
    parent_dir: &Path,
    config_dir: Option<&Path>,
) -> Result<(usize, PathBuf), String> {
    if !parent_dir.is_dir() {
        return Err(format!("Not a directory: {}", parent_dir.display()));
    }
    let notes: Vec<Value> = serde_json::from_str(notes_json)
        .map_err(|e| format!("Invalid notes JSON: {}", e))?;

    let exportable: Vec<&Value> = notes
        .iter()
        .filter(|n| !n["isTemporary"].as_bool().unwrap_or(false))
        .collect();

    let date_stamp = current_date_stamp();
    let base_folder = format!("CarrotNotes-Markdown-{}", date_stamp);
    let mut target_dir = parent_dir.join(&base_folder);
    let mut folder_suffix = 2usize;
    while target_dir.exists() {
        target_dir = parent_dir.join(format!("{}-{}", base_folder, folder_suffix));
        folder_suffix += 1;
    }
    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed to create export folder {}: {}", target_dir.display(), e))?;

    let mut used_names: HashSet<String> = HashSet::new();
    for note in &exportable {
        let raw_title = note["title"].as_str().unwrap_or("Untitled Note");
        let note_id = note["id"].as_str().unwrap_or("");
        let base = sanitize_zip_filename(raw_title);
        let md = format_note_markdown_for_export(note);

        let content = note["content"].as_str().unwrap_or("");
        let referenced = attachments::extract_referenced_attachments(content);
        let att_files: Vec<String> = match (config_dir, !note_id.is_empty()) {
            (Some(cfg), true) => attachments::list_note_attachments(cfg, note_id)
                .into_iter()
                .filter(|f| referenced.contains(f))
                .collect(),
            _ => Vec::new(),
        };

        if !att_files.is_empty() {
            let bundle_dir = target_dir.join(format!("{}__{}", base, note_id));
            fs::create_dir_all(&bundle_dir)
                .map_err(|e| format!("Failed to create bundle dir {}: {}", bundle_dir.display(), e))?;
            fs::write(bundle_dir.join("note.md"), &md)
                .map_err(|e| format!("Failed to write bundle note.md: {}", e))?;
            if let Some(cfg) = config_dir {
                if let Ok(src_att_dir) = attachments::note_attachments_dir(cfg, note_id) {
                    for att_name in &att_files {
                        let src_file = src_att_dir.join(att_name);
                        if src_file.is_file() {
                            let _ = fs::copy(&src_file, bundle_dir.join(att_name));
                        }
                    }
                }
            }
        } else {
            let mut filename = format!("{}.md", base);
            let mut suffix = 2usize;
            while used_names.contains(&filename.to_lowercase()) {
                filename = format!("{} ({}).md", base, suffix);
                suffix += 1;
            }
            used_names.insert(filename.to_lowercase());

            let dest = target_dir.join(&filename);
            fs::write(&dest, md)
                .map_err(|e| format!("Failed to write {}: {}", dest.display(), e))?;
        }
    }

    Ok((exportable.len(), target_dir))
}

/// Scan a directory for `.md` files (supporting both per-note `<Title>__<id>/note.md`
/// bundle folders with sibling images and legacy flat `.md` files) and return parsed note entries.
pub fn read_markdown_folder(dir: &Path) -> Result<Vec<Value>, String> {
    read_markdown_folder_with_attachments(dir, None)
}

pub fn read_markdown_folder_with_attachments(
    dir: &Path,
    config_dir: Option<&Path>,
) -> Result<Vec<Value>, String> {
    if !dir.is_dir() {
        return Err(format!("Not a directory: {}", dir.display()));
    }
    let mut files = Vec::new();
    collect_md_files(dir, 0, &mut files);

    let mut imported = Vec::new();
    for path in files {
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let file_name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("");
        let mut bundle_id: Option<String> = None;
        let stem_owned: String = if file_name.eq_ignore_ascii_case("note.md") {
            let parent_name = path
                .parent()
                .and_then(|p| p.file_name())
                .and_then(|s| s.to_str())
                .unwrap_or("Untitled Note");
            if let Some((t_part, id_part)) = parent_name.rsplit_once("__") {
                if !id_part.is_empty() && attachments::sanitize_note_id(id_part).is_ok() {
                    bundle_id = Some(id_part.to_string());
                }
                t_part.to_string()
            } else {
                parent_name.to_string()
            }
        } else {
            path.file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Untitled Note")
                .to_string()
        };

        let (title, content, tags) = parse_markdown_file(&stem_owned, &raw);

        // If this was a bundle folder (`note.md` with sibling images), copy images into attachments/<id>/
        if let (Some(cfg), Some(parent_dir)) = (config_dir, path.parent()) {
            if file_name.eq_ignore_ascii_case("note.md") {
                if let Some(ref bid) = bundle_id {
                    if let Ok(dst) = attachments::note_attachments_dir(cfg, bid) {
                        let _ = attachments::copy_dir_attachments(parent_dir, &dst);
                    }
                }
            }
        }

        let mut note_obj = json!({
            "title": title,
            "content": content,
            "tags": tags,
        });
        if let Some(bid) = bundle_id {
            note_obj["id"] = json!(bid);
        }
        imported.push(note_obj);
    }

    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_markdown_extracts_frontmatter_title_and_tags() {
        let raw = "---\ntitle: \"Sprint Plan\"\ntags: [work, #Urgent, launch]\n---\n\n- [ ] Ship v0.3.0\n";
        let (title, body, tags) = parse_markdown_file("sprint-plan", raw);
        assert_eq!(title, "Sprint Plan");
        assert_eq!(body, "- [ ] Ship v0.3.0\n");
        assert_eq!(tags, vec!["work", "urgent", "launch"]);
    }

    #[test]
    fn parse_markdown_handles_yaml_list_tags() {
        let raw = "---\ntags:\n  - Ideas\n  - rust\n---\nHello world";
        let (title, body, tags) = parse_markdown_file("My Ideas", raw);
        assert_eq!(title, "My Ideas");
        assert_eq!(body, "Hello world");
        assert_eq!(tags, vec!["ideas", "rust"]);
    }

    #[test]
    fn write_notes_zip_creates_valid_archive() {
        let tmp = std::env::temp_dir().join(format!("carrot_zip_test_{}.zip", std::process::id()));
        let notes_json = json!([
            { "id": "n1", "title": "Weekly Plan", "content": "Hello", "tags": ["work"], "isTemporary": false },
            { "id": "n2", "title": "Temp", "content": "Skip me", "isTemporary": true }
        ])
        .to_string();

        let count = write_notes_zip(&notes_json, &tmp).expect("zip write should succeed");
        assert_eq!(count, 1);
        assert!(tmp.exists());

        let (kind, imported) = read_notes_zip(&tmp).expect("zip read should succeed");
        assert_eq!(kind, "backup_json");
        assert_eq!(imported.len(), 1);
        assert_eq!(imported[0]["title"], "Weekly Plan");

        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn write_and_read_markdown_folder_round_trip() {
        let dir = std::env::temp_dir().join(format!("carrot_md_export_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let notes_json = json!([
            { "id": "n1", "title": "Sprint Notes", "content": "Ship v0.3", "tags": ["work", "release"], "isTemporary": false },
            { "id": "n2", "title": "Temp", "content": "Ignore", "isTemporary": true }
        ])
        .to_string();

        let (exported, created_dir) =
            write_markdown_folder(&notes_json, &dir).expect("md folder export should succeed");
        assert_eq!(exported, 1);
        assert!(created_dir.is_dir());
        assert!(created_dir.starts_with(&dir));

        let imported = read_markdown_folder(&created_dir).expect("md folder import should succeed");
        assert_eq!(imported.len(), 1);
        assert_eq!(imported[0]["title"], "Sprint Notes");
        assert_eq!(imported[0]["content"], "Ship v0.3");
        assert_eq!(imported[0]["tags"], json!(["work", "release"]));

        let _ = fs::remove_dir_all(&dir);
    }
}
