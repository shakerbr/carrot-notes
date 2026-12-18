use std::fs;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{TrayIconBuilder, TrayIconEvent},
    webview::Color,
    Emitter, Manager,
};

#[cfg(target_os = "linux")]
pub mod linux_windowing;
#[cfg(target_os = "linux")]
mod wayland_shortcuts;
pub mod attachments;
pub mod portability;
mod snapshots;
pub mod storage;
mod sync;
mod system;
mod updater;
mod webdav;
mod windows;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|a| a == "--toggle-dashboard" || a == "--toggle") {
                system::trigger_shortcut_action(app, "toggle_dashboard");
            } else if args.iter().any(|a| a == "--new-note") {
                system::trigger_shortcut_action(app, "create_note");
            } else if args.iter().any(|a| a == "--command-palette" || a == "--palette") {
                system::trigger_shortcut_action(app, "command_palette");
            } else {
                windows::focus_main_window(app);
            }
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
                        windows::restore_dashboard_size(app);
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.emit("show-dashboard", ());
                        }
                        windows::focus_main_window(app);
                    } else if id == "create_note" {
                        if let Some(window) = app.get_webview_window("main") {
                            // Non-intrusive creation: emit event in background, don't show dashboard!
                            let _ = window.emit("create-note", ());
                        }
                    } else if id.as_ref().starts_with("open_note_") {
                        let note_id = id.as_ref()["open_note_".len()..].to_string();
                        let _ = storage::update_note_open_status(app, &note_id, true);
                        let app_clone = app.clone();
                        // Spawn off the main thread so WebviewWindowBuilder::build() never deadlocks WebView2 on Windows
                        tauri::async_runtime::spawn(async move {
                            let _ = windows::open_note_window(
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
                                windows::restore_dashboard_size(app);
                                let _ = window.emit("show-dashboard", ());
                                windows::focus_main_window(app);
                            }
                        }
                    }
                })
                .build(app)?;

            // Populate system tray menu dynamically on startup
            let initial_notes = match storage::get_notes_path(app.handle()) {
                Ok(path) => {
                    if path.exists() {
                        fs::read_to_string(path).unwrap_or_else(|_| "[]".to_string())
                    } else {
                        "[]".to_string()
                    }
                }
                Err(_) => "[]".to_string(),
            };
            let _ = system::update_tray_menu(app.handle(), &initial_notes);

            // Configure icon/transparency & prevent dashboard "main" window from destroying on close; hide instead
            if let Some(window) = app.get_webview_window("main") {
                if let Some(icon) = windows::app_window_icon() {
                    let _ = window.set_icon(icon);
                }
                let _ = window.set_background_color(Some(Color(0, 0, 0, 0)));
                #[cfg(target_os = "windows")]
                let _ = window.set_shadow(false);
                #[cfg(target_os = "linux")]
                linux_windowing::configure_transparent_window(&window);

                // Tray-only mode: when "Show Windows in Taskbar" is off, keep every
                // app window (dashboard included) out of the taskbar
                let skip_taskbar = !storage::read_setting_bool(app.handle(), "notesInTaskbar", true);
                if skip_taskbar {
                    let _ = window.set_skip_taskbar(true);
                    #[cfg(target_os = "linux")]
                    linux_windowing::configure_taskbar_visibility(&window, true);
                    #[cfg(target_os = "macos")]
                    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                }

                // Restore saved Dashboard size & position before showing
                windows::apply_persisted_dashboard_bounds_on_startup(app.handle(), &window);

                // The "main" window is created hidden (tauri.conf.json); show it unless
                // the user opted to start minimized to the system tray (for dashboard or both)
                let start_in_tray = storage::read_setting_bool(app.handle(), "startInTray", false);
                let tray_mode = storage::read_setting_str(app.handle(), "startInTrayMode", "both");
                if !(start_in_tray && tray_mode != "notes") {
                    let _ = window.show();
                    windows::apply_persisted_dashboard_bounds_on_startup(app.handle(), &window);
                    let _ = window.set_focus();
                    if storage::load_dashboard_always_on_top(app.handle()) {
                        let _ = windows::apply_always_on_top(&window, true, None);
                    }
                }

                let window_clone = window.clone();
                let app_handle_for_events = app.handle().clone();
                window.on_window_event(move |event| match event {
                    tauri::WindowEvent::CloseRequested { api, .. } => {
                        windows::capture_and_persist_dashboard_bounds(
                            &app_handle_for_events,
                            &window_clone,
                        );
                        api.prevent_close();
                        let _ = window_clone.hide();
                    }
                    tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => {
                        windows::capture_and_persist_dashboard_bounds(
                            &app_handle_for_events,
                            &window_clone,
                        );
                    }
                    _ => {}
                });
            }

            // Restore saved global shortcut if enabled
            system::restore_saved_global_shortcut(app.handle());

            // In release builds, refresh the OS autostart entry if already enabled so
            // switching installers (e.g. MSI <-> NSIS on Windows, moved AppImage on Linux,
            // or relocated .app on macOS) never leaves a stale boot path behind.
            #[cfg(not(debug_assertions))]
            system::refresh_autostart_if_enabled(app.handle());

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage::load_notes,
            storage::save_notes,
            storage::load_settings,
            storage::save_settings,
            system::get_autostart_enabled,
            system::set_autostart_enabled,
            windows::open_dashboard,
            windows::hide_dashboard,
            windows::close_all_note_windows,
            system::quit_app,
            system::restart_app,
            system::apply_global_shortcut,
            system::open_command_palette,
            system::get_app_info,
            system::get_platform_info,
            sync::pick_sync_directory,
            system::open_external_url,
            updater::check_for_updates,
            updater::install_update,
            windows::set_always_on_top,
            windows::set_all_windows_skip_taskbar,
            windows::set_note_shaded,
            windows::open_note_window,
            windows::reveal_note_window,
            windows::close_note_window,
            sync::sync_notes_to_cloud,
            sync::test_local_sync_dir,
            sync::test_cloud_sync_connection,
            sync::cloud_pull_notes,
            sync::webdav_test_connection,
            sync::webdav_pull_notes,
            sync::webdav_push_notes,
            sync::sync_to_local_directory,
            sync::list_restorable_sync_notes,
            sync::list_restorable_cloud_notes,
            sync::list_restorable_webdav_notes,
            sync::restore_note_from_sync,
            sync::restore_note_from_cloud,
            sync::restore_note_from_webdav,
            sync::clean_local_sync_trash,
            sync::remove_all_local_sync,
            sync::clean_cloud_sync_trash,
            sync::remove_all_cloud_sync,
            sync::remove_all_webdav_sync,
            storage::export_notes_zip,
            storage::import_notes_zip,
            storage::export_markdown_folder,
            storage::import_markdown_folder,
            storage::list_local_snapshots,
            storage::create_local_snapshot,
            storage::restore_local_snapshot,
            storage::delete_local_snapshot,
            storage::save_note_attachment,
            storage::read_note_attachment,
            storage::delete_note_attachment,
            storage::save_note_attachment_from_path,
            storage::pick_and_save_note_attachment,
            system::open_note_attachment,
            windows::focus_open_note_windows,
            system::send_reminder_notification
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
