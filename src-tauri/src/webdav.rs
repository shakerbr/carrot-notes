use reqwest::Method;
use serde_json::Value;

const WEBDAV_BACKUP_FILE: &str = "carrotnotes_backup.json";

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

/// Push filtered notes JSON to `<base_url>/carrotnotes_backup.json`, auto-creating the folder via MKCOL if needed.
pub async fn push_notes(
    base_url: &str,
    username: &str,
    password: &str,
    filtered_notes_json: &str,
) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    let file_url = build_webdav_file_url(trimmed, WEBDAV_BACKUP_FILE)?;
    let client = build_client()?;

    // Best-effort MKCOL in case the target folder doesn't exist yet (405/301/201 are all fine)
    if let Ok(mkcol) = Method::from_bytes(b"MKCOL") {
        let _ = apply_basic_auth(client.request(mkcol, format!("{}/", trimmed)), username, password)
            .send()
            .await;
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

/// Delete `<base_url>/carrotnotes_backup.json` from WebDAV. Treats 404 as already removed.
pub async fn delete_backup(
    base_url: &str,
    username: &str,
    password: &str,
) -> Result<String, String> {
    let file_url = build_webdav_file_url(base_url, WEBDAV_BACKUP_FILE)?;
    let client = build_client()?;

    let res = apply_basic_auth(client.delete(&file_url), username, password)
        .send()
        .await
        .map_err(|e| format!("WebDAV delete failed: {}", e))?;

    let status = res.status();
    if status.is_success() || status.as_u16() == 404 {
        Ok("All synced notes removed from WebDAV".to_string())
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
