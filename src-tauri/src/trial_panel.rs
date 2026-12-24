use tauri::AppHandle;
#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
use tauri::Manager;

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
const PANEL_WIDTH: f64 = 650.0;
#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
const PANEL_HEIGHT: f64 = 72.0;

pub fn create_trial_panel(app: &AppHandle) {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    if crate::settings::is_trial_build() {
        create_windows_trial_panel(app);
    }
}

pub fn show_trial_panel(app: &AppHandle) -> Result<(), String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        if !crate::settings::is_trial_build() {
            return Err("Trial panel is unavailable in this build".into());
        }
        let panel = app
            .get_webview_window("trial_panel")
            .ok_or_else(|| "Trial panel window was not created".to_string())?;
        set_windows_panel_nonactivating(&panel)?;
        panel
            .show()
            .map_err(|error| format!("Failed to show trial panel: {error}"))?;
        set_windows_panel_topmost(&panel)?;
        return Ok(());
    }

    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    Err("Trial panel is only available in Windows x64 trial builds".into())
}

pub fn hide_trial_panel(app: &AppHandle) -> Result<(), String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        let panel = app
            .get_webview_window("trial_panel")
            .ok_or_else(|| "Trial panel window was not created".to_string())?;
        return panel
            .hide()
            .map_err(|error| format!("Failed to hide trial panel: {error}"));
    }

    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    Err("Trial panel is only available in Windows x64 trial builds".into())
}

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
fn create_windows_trial_panel(app: &AppHandle) {
    let position = crate::overlay::calculate_overlay_position(app, PANEL_WIDTH, PANEL_HEIGHT)
        .unwrap_or((24.0, 24.0));
    let mut builder = tauri::WebviewWindowBuilder::new(
        app,
        "trial_panel",
        tauri::WebviewUrl::App("src/trial/index.html".into()),
    )
    .title("Машенька")
    .position(position.0, position.1)
    .inner_size(PANEL_WIDTH, PANEL_HEIGHT)
    .resizable(false)
    .maximizable(false)
    .minimizable(false)
    .closable(false)
    .decorations(false)
    .shadow(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .focusable(false)
    .focused(false)
    .visible(false);

    if let Some(data_dir) = crate::portable::data_dir() {
        builder = builder.data_directory(data_dir.join("trial-webview"));
    }

    match builder.build() {
        Ok(panel) => {
            if let Err(error) = set_windows_panel_nonactivating(&panel) {
                log::error!("Failed to configure trial panel activation: {error}");
            }
        }
        Err(error) => log::error!("Failed to create trial panel: {error}"),
    }
}

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
fn set_windows_panel_nonactivating(panel: &tauri::WebviewWindow) -> Result<(), String> {
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    let hwnd = panel
        .hwnd()
        .map_err(|error| format!("Failed to get trial panel handle: {error}"))?;
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let required_style = WS_EX_NOACTIVATE.0 as isize | WS_EX_TOOLWINDOW.0 as isize;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | required_style);
        if GetWindowLongPtrW(hwnd, GWL_EXSTYLE) & required_style != required_style {
            return Err("Trial panel could not be configured as non-activating".into());
        }
    }
    set_windows_panel_topmost(panel)
}

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
fn set_windows_panel_topmost(panel: &tauri::WebviewWindow) -> Result<(), String> {
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };

    let hwnd = panel
        .hwnd()
        .map_err(|error| format!("Failed to get trial panel handle: {error}"))?;
    unsafe {
        SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE,
        )
        .map_err(|error| format!("Failed to keep trial panel on top: {error}"))?;
    }
    Ok(())
}
