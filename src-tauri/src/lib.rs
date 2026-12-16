//! Orbit for Windows: the native side. The app itself is the web view (see ../src);
//! this file gives it files in %APPDATA%, the GitHub token in Windows Credential Manager,
//! the tray icon, the small always-on-top windows and start-up with Windows.

use std::{fs, path::PathBuf, time::Duration};

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

const TRAY_ID: &str = "orbit";

/// The only files the app may touch, all in its own data folder.
const DATA_FILES: &[&str] = &[
    "orbit-data.json",
    "sync-config.json",
    "sync-state.json",
    "device.json",
    "reminders-fired.json",
];

fn data_path(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    if !DATA_FILES.contains(&name) {
        return Err(format!("Orbit doesn't keep a file called {name}"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}

#[tauri::command]
fn read_data_file(app: AppHandle, name: String) -> Result<Option<String>, String> {
    let path = data_path(&app, &name)?;
    match fs::read_to_string(&path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Writes next to the file, then swaps it in, so a crash or power cut never leaves half a file.
#[tauri::command]
fn write_data_file(app: AppHandle, name: String, contents: String) -> Result<(), String> {
    let path = data_path(&app, &name)?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, contents.as_bytes()).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_data_file(app: AppHandle, name: String) -> Result<(), String> {
    let path = data_path(&app, &name)?;
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

// MARK: The GitHub token, kept in Windows Credential Manager

#[cfg(windows)]
mod token {
    const SERVICE: &str = "Orbit for Windows";
    const USER: &str = "github-token";

    fn entry() -> Result<keyring::Entry, String> {
        keyring::Entry::new(SERVICE, USER).map_err(|e| e.to_string())
    }

    pub fn get(_app: &tauri::AppHandle) -> Result<Option<String>, String> {
        match entry()?.get_password() {
            Ok(t) => Ok(Some(t)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn set(_app: &tauri::AppHandle, token: &str) -> Result<(), String> {
        entry()?.set_password(token).map_err(|e| e.to_string())
    }

    pub fn delete(_app: &tauri::AppHandle) -> Result<(), String> {
        match entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Elsewhere (only used while developing on Linux or macOS) the token goes in a private file.
#[cfg(not(windows))]
mod token {
    use std::fs;
    use tauri::Manager;

    fn path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        Ok(dir.join("github-token"))
    }

    pub fn get(app: &tauri::AppHandle) -> Result<Option<String>, String> {
        match fs::read_to_string(path(app)?) {
            Ok(t) => Ok(Some(t)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn set(app: &tauri::AppHandle, token: &str) -> Result<(), String> {
        let p = path(app)?;
        fs::write(&p, token).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o600));
        }
        Ok(())
    }

    pub fn delete(app: &tauri::AppHandle) -> Result<(), String> {
        match fs::remove_file(path(app)?) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

#[tauri::command]
fn token_get(app: AppHandle) -> Result<Option<String>, String> {
    token::get(&app)
}

#[tauri::command]
fn token_set(app: AppHandle, token: String) -> Result<(), String> {
    token::set(&app, token.trim())
}

#[tauri::command]
fn token_delete(app: AppHandle) -> Result<(), String> {
    token::delete(&app)
}

// MARK: The PC

#[tauri::command]
fn device_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| "Windows PC".to_string())
}

#[tauri::command]
fn open_link(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Orbit only opens https links".into());
    }
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_tooltip(Some(text)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

// MARK: Windows

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[tauri::command]
fn show_main(app: AppHandle) {
    show_main_window(&app);
}

/// Logical size of each small window.
fn small_size(kind: &str) -> Option<(f64, f64)> {
    match kind {
        "mini" => Some((300.0, 400.0)),
        "quick" => Some((620.0, 320.0)),
        "tray" => Some((340.0, 520.0)),
        "toast" => Some((380.0, 150.0)),
        _ => None,
    }
}

/// The part of the screen not covered by the taskbar.
fn work_area(window: &WebviewWindow) -> Option<(PhysicalPosition<i32>, PhysicalSize<u32>, f64)> {
    let monitor = window.current_monitor().ok().flatten().or_else(|| window.primary_monitor().ok().flatten())?;
    let area = monitor.work_area();
    Some((area.position, area.size, monitor.scale_factor()))
}

fn place(window: &WebviewWindow, kind: &str, near: Option<PhysicalPosition<f64>>) {
    let Some((w, h)) = small_size(kind) else { return };
    let Some((origin, size, scale)) = work_area(window) else { return };
    let (pw, ph) = ((w * scale) as i32, (h * scale) as i32);
    let margin = (12.0 * scale) as i32;
    let right = origin.x + size.width as i32;
    let bottom = origin.y + size.height as i32;
    let (x, y) = match kind {
        "quick" => (origin.x + (size.width as i32 - pw) / 2, origin.y + (size.height as i32) / 4),
        "tray" => {
            let x = near.map(|p| p.x as i32 - pw / 2).unwrap_or(right - pw - margin);
            (x.clamp(origin.x + margin, right - pw - margin), bottom - ph - margin)
        }
        _ => (right - pw - margin, bottom - ph - margin),
    };
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

fn open_small_window(app: &AppHandle, kind: &str, query: &str, near: Option<PhysicalPosition<f64>>) -> Result<(), String> {
    let Some((w, h)) = small_size(kind) else {
        return Err(format!("Orbit has no {kind} window"));
    };
    let hash = if query.is_empty() { format!("#/{kind}") } else { format!("#/{kind}?{query}") };
    let steals_focus = kind != "toast";
    if let Some(window) = app.get_webview_window(kind) {
        let js = format!("location.hash = {};", serde_json::to_string(&hash).map_err(|e| e.to_string())?);
        window.eval(&js).map_err(|e| e.to_string())?;
        if kind == "tray" || kind == "toast" {
            place(&window, kind, near);
        }
        window.show().map_err(|e| e.to_string())?;
        if steals_focus {
            let _ = window.set_focus();
        }
        return Ok(());
    }
    let window = WebviewWindowBuilder::new(app, kind, WebviewUrl::App(format!("index.html{hash}").into()))
        .title(match kind {
            "mini" => "Orbit focus",
            "quick" => "Orbit quick add",
            "toast" => "Orbit reminder",
            _ => "Orbit",
        })
        .inner_size(w, h)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(steals_focus)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    place(&window, kind, near);
    window.show().map_err(|e| e.to_string())?;
    if steals_focus {
        let _ = window.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn open_window(app: AppHandle, kind: String, query: String) -> Result<(), String> {
    open_small_window(&app, &kind, &query, None)
}

/// Asks the page to save and quit; quits anyway if it doesn't answer.
fn quit_gracefully(app: &AppHandle) {
    let _ = app.emit("orbit:command", serde_json::json!({ "type": "quit" }));
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(3));
        handle.exit(0);
    });
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Orbit", true, None::<&str>)?;
    let quick = MenuItem::with_id(app, "quick", "Quick add", true, None::<&str>)?;
    let focus = MenuItem::with_id(app, "focus", "Focus timer", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Orbit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quick, &focus, &PredefinedMenuItem::separator(app)?, &quit])?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Orbit")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main_window(app),
            "quick" => {
                let _ = open_small_window(app, "quick", "", None);
            }
            "focus" => {
                let _ = open_small_window(app, "mini", "", None);
            }
            "quit" => quit_gracefully(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| match event {
            TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, position, .. } => {
                let app = tray.app_handle();
                let visible = app.get_webview_window("tray").and_then(|w| w.is_visible().ok()).unwrap_or(false);
                if visible {
                    if let Some(w) = app.get_webview_window("tray") {
                        let _ = w.hide();
                    }
                } else {
                    let _ = open_small_window(app, "tray", "", Some(position));
                }
            }
            TrayIconEvent::DoubleClick { button: MouseButton::Left, .. } => show_main_window(tray.app_handle()),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main_window(app)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            read_data_file,
            write_data_file,
            remove_data_file,
            token_get,
            token_set,
            token_delete,
            device_name,
            open_link,
            set_tray_tooltip,
            quit_app,
            show_main,
            open_window,
        ])
        .setup(|app| {
            build_tray(app.handle())?;
            // Started with Windows: stay in the tray until the user opens Orbit.
            if !std::env::args().any(|a| a == "--hidden") {
                show_main_window(app.handle());
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Orbit");
}
