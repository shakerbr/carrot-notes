use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_LOCAL_SNAPSHOTS: usize = 25;
pub const AUTO_SNAPSHOT_MIN_INTERVAL_SECS: u64 = 300; // 5 minutes

#[derive(Debug, Clone, Copy)]
pub struct SnapshotConfig {
    pub enabled: bool,
    pub interval_secs: u64,
    pub max_count: usize,
    pub on_delete: bool,
}

impl Default for SnapshotConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            interval_secs: AUTO_SNAPSHOT_MIN_INTERVAL_SECS,
            max_count: MAX_LOCAL_SNAPSHOTS,
            on_delete: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotMeta {
    pub filename: String,
    pub created_at: u64,
    pub note_count: usize,
    pub size_bytes: u64,
    pub preview_titles: Vec<String>,
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn snapshots_dir(config_dir: &Path) -> Result<PathBuf, String> {
    let dir = config_dir.join("snapshots");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed to create snapshots dir: {}", e))?;
    }
    Ok(dir)
}

pub fn is_valid_snapshot_filename(name: &str) -> bool {
    if name.contains('/') || name.contains('\\') || name.contains("..") {
        return false;
    }
    let Some(middle) = name.strip_prefix("notes_").and_then(|s| s.strip_suffix(".json")) else {
        return false;
    };
    !middle.is_empty() && middle.chars().all(|c| c.is_ascii_digit())
}

fn parse_timestamp_from_filename(name: &str) -> Option<u64> {
    if !is_valid_snapshot_filename(name) {
        return None;
    }
    let middle = name.strip_prefix("notes_")?.strip_suffix(".json")?;
    middle.parse::<u64>().ok()
}

fn count_and_preview_notes(notes_json: &str) -> (usize, Vec<String>) {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(notes_json) else {
        return (0, Vec::new());
    };
    let Some(arr) = val.as_array() else {
        return (0, Vec::new());
    };
    let preview: Vec<String> = arr
        .iter()
        .take(3)
        .map(|n| {
            let t = n
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if t.is_empty() {
                "Untitled Note".to_string()
            } else {
                t.to_string()
            }
        })
        .collect();
    (arr.len(), preview)
}

fn list_snapshot_files_sorted_desc(dir: &Path) -> Vec<(u64, String, PathBuf)> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut files: Vec<(u64, String, PathBuf)> = entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            if !path.is_file() {
                return None;
            }
            let name = path.file_name()?.to_str()?.to_string();
            let ts = parse_timestamp_from_filename(&name)?;
            Some((ts, name, path))
        })
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| b.1.cmp(&a.1)));
    files
}

fn prune_old_snapshots(dir: &Path, max_keep: usize) {
    let files = list_snapshot_files_sorted_desc(dir);
    for (_, _, path) in files.into_iter().skip(max_keep) {
        let _ = fs::remove_file(path);
    }
}

fn write_snapshot_file_with_limit(
    dir: &Path,
    notes_json: &str,
    ts_ms: u64,
    max_keep: usize,
) -> Result<SnapshotMeta, String> {
    let mut candidate_ts = ts_ms;
    let mut filename = format!("notes_{:013}.json", candidate_ts);
    let mut path = dir.join(&filename);
    while path.exists() {
        candidate_ts = candidate_ts.saturating_add(1);
        filename = format!("notes_{:013}.json", candidate_ts);
        path = dir.join(&filename);
    }
    fs::write(&path, notes_json).map_err(|e| format!("Failed to write snapshot: {}", e))?;
    prune_old_snapshots(dir, max_keep.clamp(1, 200));
    let (note_count, preview_titles) = count_and_preview_notes(notes_json);
    Ok(SnapshotMeta {
        filename,
        created_at: candidate_ts,
        note_count,
        size_bytes: notes_json.len() as u64,
        preview_titles,
    })
}

fn write_snapshot_file(dir: &Path, notes_json: &str, ts_ms: u64) -> Result<SnapshotMeta, String> {
    write_snapshot_file_with_limit(dir, notes_json, ts_ms, MAX_LOCAL_SNAPSHOTS)
}

/// Automatically saves a rolling snapshot when `save_notes` runs, throttled to
/// avoid disk spam while still capturing pre-deletion safety snapshots immediately.
pub fn maybe_auto_snapshot_with_config(
    config_dir: &Path,
    previous_json: Option<&str>,
    new_json: &str,
    cfg: SnapshotConfig,
) -> Result<bool, String> {
    maybe_auto_snapshot_at_with_config(config_dir, previous_json, new_json, now_epoch_ms(), cfg)
}

#[cfg(test)]
pub fn maybe_auto_snapshot_at(
    config_dir: &Path,
    previous_json: Option<&str>,
    new_json: &str,
    now_ms: u64,
) -> Result<bool, String> {
    maybe_auto_snapshot_at_with_config(
        config_dir,
        previous_json,
        new_json,
        now_ms,
        SnapshotConfig::default(),
    )
}

pub fn maybe_auto_snapshot_at_with_config(
    config_dir: &Path,
    previous_json: Option<&str>,
    new_json: &str,
    now_ms: u64,
    cfg: SnapshotConfig,
) -> Result<bool, String> {
    if !cfg.enabled && !cfg.on_delete {
        return Ok(false);
    }

    let dir = snapshots_dir(config_dir)?;
    let existing = list_snapshot_files_sorted_desc(&dir);
    let latest_bytes = existing
        .first()
        .and_then(|(_, _, p)| fs::read_to_string(p).ok());
    let latest_ts = existing.first().map(|(ts, _, _)| *ts);

    let (new_count, _) = count_and_preview_notes(new_json);

    // If a note was just deleted, preserve the pre-deletion state immediately
    // if it isn't already identical to the latest snapshot.
    if cfg.on_delete {
        if let Some(prev) = previous_json {
            let (prev_count, _) = count_and_preview_notes(prev);
            if prev_count > new_count && latest_bytes.as_deref() != Some(prev) {
                write_snapshot_file_with_limit(&dir, prev, now_ms, cfg.max_count)?;
                return Ok(true);
            }
        }
    }

    if !cfg.enabled {
        return Ok(false);
    }

    // Skip if identical to the latest snapshot or if notes list is completely empty
    // and no snapshot exists yet.
    if latest_bytes.as_deref() == Some(new_json) {
        return Ok(false);
    }
    if existing.is_empty() && new_count == 0 {
        return Ok(false);
    }

    let elapsed_secs = latest_ts
        .map(|ts| now_ms.saturating_sub(ts) / 1000)
        .unwrap_or(u64::MAX);

    if elapsed_secs >= cfg.interval_secs {
        write_snapshot_file_with_limit(&dir, new_json, now_ms, cfg.max_count)?;
        return Ok(true);
    }

    Ok(false)
}

pub fn create_manual_snapshot(config_dir: &Path, notes_json: &str) -> Result<SnapshotMeta, String> {
    let dir = snapshots_dir(config_dir)?;
    write_snapshot_file(&dir, notes_json, now_epoch_ms())
}

pub fn list_snapshots(config_dir: &Path) -> Result<Vec<SnapshotMeta>, String> {
    let dir = snapshots_dir(config_dir)?;
    let files = list_snapshot_files_sorted_desc(&dir);
    let mut metas = Vec::with_capacity(files.len());
    for (ts, filename, path) in files {
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        let (note_count, preview_titles) = count_and_preview_notes(&content);
        metas.push(SnapshotMeta {
            filename,
            created_at: ts,
            note_count,
            size_bytes: content.len() as u64,
            preview_titles,
        });
    }
    Ok(metas)
}

pub fn read_snapshot(config_dir: &Path, filename: &str) -> Result<String, String> {
    if !is_valid_snapshot_filename(filename) {
        return Err("Invalid snapshot filename".to_string());
    }
    let path = snapshots_dir(config_dir)?.join(filename);
    if !path.exists() {
        return Err("Snapshot file not found".to_string());
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed to read snapshot: {}", e))?;
    // Validate JSON array before restoring
    let val: serde_json::Value = serde_json::from_str(&content)
        .map_err(|e| format!("Snapshot contains invalid JSON: {}", e))?;
    if !val.is_array() {
        return Err("Snapshot JSON is not a valid notes array".to_string());
    }
    Ok(content)
}

pub fn delete_snapshot(config_dir: &Path, filename: &str) -> Result<(), String> {
    if !is_valid_snapshot_filename(filename) {
        return Err("Invalid snapshot filename".to_string());
    }
    let path = snapshots_dir(config_dir)?.join(filename);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed to delete snapshot: {}", e))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_test_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "carrotnotes_snap_test_{}_{}",
            tag,
            now_epoch_ms()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn snapshot_filename_validation_blocks_path_traversal() {
        assert!(is_valid_snapshot_filename("notes_1700000000000.json"));
        assert!(!is_valid_snapshot_filename("../notes_1700000000000.json"));
        assert!(!is_valid_snapshot_filename("notes_abc.json"));
        assert!(!is_valid_snapshot_filename("other_1700000000000.json"));
        assert!(!is_valid_snapshot_filename("notes_1700000000000.txt"));
    }

    #[test]
    fn auto_snapshot_throttles_rapid_saves_and_prunes_oldest() {
        let dir = temp_test_dir("throttle");
        let n1 = r#"[{"id":"1","title":"Alpha"}]"#;
        let n2 = r#"[{"id":"1","title":"Alpha edited"}]"#;

        // First save creates a snapshot
        assert!(maybe_auto_snapshot_at(&dir, None, n1, 1_000_000).unwrap());
        // Save 30 seconds later is throttled
        assert!(!maybe_auto_snapshot_at(&dir, Some(n1), n2, 1_030_000).unwrap());
        // Save 6 minutes later creates a new snapshot
        assert!(maybe_auto_snapshot_at(&dir, Some(n1), n2, 1_360_000).unwrap());

        let list = list_snapshots(&dir).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].preview_titles, vec!["Alpha edited"]);

        // Creating more than MAX_LOCAL_SNAPSHOTS prunes oldest
        for i in 0..(MAX_LOCAL_SNAPSHOTS + 5) {
            let payload = format!(r#"[{{"id":"1","title":"Rev {}"}}]"#, i);
            let ts = 2_000_000 + (i as u64) * 400_000;
            assert!(maybe_auto_snapshot_at(&dir, None, &payload, ts).unwrap());
        }
        assert_eq!(list_snapshots(&dir).unwrap().len(), MAX_LOCAL_SNAPSHOTS);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn auto_snapshot_captures_pre_delete_state_when_note_count_drops() {
        let dir = temp_test_dir("predelete");
        let two_notes = r#"[{"id":"1","title":"Keep"},{"id":"2","title":"Important"}]"#;
        let one_note = r#"[{"id":"1","title":"Keep"}]"#;

        // Initial snapshot had 1 note, then user added 2nd note (throttled), then deleted it
        assert!(maybe_auto_snapshot_at(&dir, None, one_note, 1_000_000).unwrap());
        assert!(!maybe_auto_snapshot_at(&dir, Some(one_note), two_notes, 1_010_000).unwrap());
        // Deleting a note immediately saves the 2-note pre-deletion state
        assert!(maybe_auto_snapshot_at(&dir, Some(two_notes), one_note, 1_020_000).unwrap());

        let list = list_snapshots(&dir).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].note_count, 2);
        assert_eq!(list[0].preview_titles, vec!["Keep", "Important"]);

        let _ = fs::remove_dir_all(&dir);
    }
}
