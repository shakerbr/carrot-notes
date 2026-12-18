// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    app_lib::storage::configure_portable_env();

    #[cfg(target_os = "linux")]
    {
        app_lib::linux_windowing::configure_linux_windowing_env();
        app_lib::linux_windowing::configure_linux_app_identity();
    }

    app_lib::run();
}
