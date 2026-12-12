use std::fs;
use std::path::{Path, PathBuf};
use tauri::Emitter;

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


pub(crate) fn detect_install_mode() -> &'static str {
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
pub(crate) async fn check_for_updates(notify: Option<bool>) -> Result<serde_json::Value, String> {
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
        crate::system::send_desktop_notification(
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
pub(crate) async fn install_update(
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
        crate::system::open_external_url(trimmed_url.to_string())?;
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
    crate::system::open_external_url(trimmed_url.to_string())?;
    Ok("Opened release download in your browser".to_string())
}


#[cfg(test)]
mod tests {
    use super::*;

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
    fn parse_semver_handles_prerelease_and_invalid_strings() {
        assert_eq!(parse_semver("v1.2.3-beta.1+build.4"), Some((1, 2, 3)));
        assert_eq!(parse_semver("0.4"), Some((0, 4, 0)));
        assert_eq!(parse_semver("not-a-version"), None);
    }

    #[test]
    fn select_release_asset_falls_back_to_msi_when_exe_missing() {
        let assets = vec![serde_json::json!({
            "name": "carrotnotes_0.4.0_x64_en-US.msi",
            "browser_download_url": "https://example.com/carrotnotes.msi"
        })];
        assert_eq!(
            select_release_asset(&assets, "windows").map(|(n, _)| n),
            Some("carrotnotes_0.4.0_x64_en-US.msi".to_string())
        );
    }
}
