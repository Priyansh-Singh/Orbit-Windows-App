//! Orbit for Windows: the native side. The app itself is the web view (see ../src);
//! this file gives it files in %APPDATA%, the GitHub token and Gemini key in Windows Credential Manager,
//! the tray icon, the small always-on-top windows and start-up with Windows.

use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};

use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
};

const TRAY_ID: &str = "orbit";

/// What the native side remembers while Orbit runs.
struct Shell {
    /// Settings › Keep running in the tray when closed. The page sends it over when it starts and when it changes.
    close_to_tray: AtomicBool,
    quitting: AtomicBool,
    /// Held while a small window is being made, so two quick clicks can't make the same one twice.
    opening: Mutex<()>,
    /// When the tray panel last closed itself because something else was clicked.
    tray_closed: Mutex<Option<Instant>>,
}

/// The only files the app may touch, all in its own data folder.
const DATA_FILES: &[&str] = &[
    "orbit-data.json",
    "sync-config.json",
    "sync-state.json",
    "device.json",
    "reminders-fired.json",
    "calendars.json",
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

// MARK: The GitHub token and the Gemini key, kept in Windows Credential Manager

const GITHUB_TOKEN: &str = "github-token";
const GEMINI_KEY: &str = "gemini-key";

#[cfg(windows)]
mod secret {
    const SERVICE: &str = "Orbit for Windows";

    fn entry(name: &str) -> Result<keyring::Entry, String> {
        keyring::Entry::new(SERVICE, name).map_err(|e| e.to_string())
    }

    pub fn get(_app: &tauri::AppHandle, name: &str) -> Result<Option<String>, String> {
        match entry(name)?.get_password() {
            Ok(t) => Ok(Some(t)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn set(_app: &tauri::AppHandle, name: &str, value: &str) -> Result<(), String> {
        entry(name)?.set_password(value).map_err(|e| e.to_string())
    }

    pub fn delete(_app: &tauri::AppHandle, name: &str) -> Result<(), String> {
        match entry(name)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Elsewhere (only used while developing on Linux or macOS) they go in private files.
#[cfg(not(windows))]
mod secret {
    use std::fs;
    use tauri::Manager;

    fn path(app: &tauri::AppHandle, name: &str) -> Result<std::path::PathBuf, String> {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        Ok(dir.join(name))
    }

    pub fn get(app: &tauri::AppHandle, name: &str) -> Result<Option<String>, String> {
        match fs::read_to_string(path(app, name)?) {
            Ok(t) => Ok(Some(t)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn set(app: &tauri::AppHandle, name: &str, value: &str) -> Result<(), String> {
        let p = path(app, name)?;
        fs::write(&p, value).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o600));
        }
        Ok(())
    }

    pub fn delete(app: &tauri::AppHandle, name: &str) -> Result<(), String> {
        match fs::remove_file(path(app, name)?) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

#[tauri::command]
fn token_get(app: AppHandle) -> Result<Option<String>, String> {
    secret::get(&app, GITHUB_TOKEN)
}

#[tauri::command]
fn token_set(app: AppHandle, token: String) -> Result<(), String> {
    secret::set(&app, GITHUB_TOKEN, token.trim())
}

#[tauri::command]
fn token_delete(app: AppHandle) -> Result<(), String> {
    secret::delete(&app, GITHUB_TOKEN)
}

#[tauri::command]
fn gemini_key_get(app: AppHandle) -> Result<Option<String>, String> {
    secret::get(&app, GEMINI_KEY)
}

#[tauri::command]
fn gemini_key_set(app: AppHandle, key: String) -> Result<(), String> {
    secret::set(&app, GEMINI_KEY, key.trim())
}

#[tauri::command]
fn gemini_key_delete(app: AppHandle) -> Result<(), String> {
    secret::delete(&app, GEMINI_KEY)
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

/// A published calendar is text, and a big one is a few megabytes.
const CALENDAR_LIMIT: u64 = 20 * 1024 * 1024;

fn get_calendar(url: &str) -> Result<String, String> {
    if !url.starts_with("https://") {
        return Err("Calendar addresses start with https://".into());
    }
    let tls = ureq::tls::TlsConfig::builder()
        .provider(ureq::tls::TlsProvider::NativeTls)
        .root_certs(ureq::tls::RootCerts::PlatformVerifier)
        .build();
    let agent = ureq::Agent::config_builder()
        .https_only(true)
        .timeout_global(Some(Duration::from_secs(30)))
        .tls_config(tls)
        .build()
        .new_agent();
    agent
        .get(url)
        .header("User-Agent", "Orbit for Windows")
        .header("Accept", "text/calendar, text/plain, */*")
        .call()
        .and_then(|mut r| r.body_mut().with_config().limit(CALENDAR_LIMIT).lossy_utf8(true).read_to_string())
        // The address is a secret, so it stays out of the message.
        .map_err(|e| match e {
            ureq::Error::StatusCode(code) => format!("status {code}"),
            _ => "unreachable".into(),
        })
}

/// Runs off the main thread, so a slow calendar never holds up the window.
#[tauri::command(async)]
fn fetch_calendar(url: String) -> Result<String, String> {
    get_calendar(&url)
}

#[tauri::command]
fn set_tray_tooltip(app: AppHandle, text: String) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_tooltip(Some(text)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// The icons to choose from in Settings, by the name the page uses.
fn app_icon(name: &str) -> Option<&'static [u8]> {
    Some(match name {
        "full-orbit" => include_bytes!("../../src/appicons/full-orbit.png"),
        "spark" => include_bytes!("../../src/appicons/spark.png"),
        "ember" => include_bytes!("../../src/appicons/ember.png"),
        "moonrise" => include_bytes!("../../src/appicons/moonrise.png"),
        "comet" => include_bytes!("../../src/appicons/comet.png"),
        "nebula" => include_bytes!("../../src/appicons/nebula.png"),
        "aurora" => include_bytes!("../../src/appicons/aurora.png"),
        "supernova" => include_bytes!("../../src/appicons/supernova.png"),
        "classic" => include_bytes!("../../src/appicons/classic.png"),
        _ => return None,
    })
}

/// Changes the icon of the window, and so of the taskbar, and of the tray.
#[tauri::command]
fn set_app_icon(app: AppHandle, name: String) -> Result<(), String> {
    let bytes = app_icon(&name).ok_or_else(|| format!("Orbit has no icon called {name}"))?;
    let icon = Image::from_bytes(bytes).map_err(|e| e.to_string())?;
    if let Some(window) = app.get_webview_window("main") {
        window.set_icon(icon.clone()).map_err(|e| e.to_string())?;
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_icon(Some(icon)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn set_close_to_tray(shell: tauri::State<Shell>, on: bool) {
    shell.close_to_tray.store(on, Ordering::Relaxed);
}

/// Opens Windows voice typing (Windows + H), which types what you say into the focused text box.
#[tauri::command]
fn start_voice_typing() -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_H, VK_LWIN};
        let key = |vk: u16, flags: u32| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 } },
        };
        let keys = [key(VK_LWIN, 0), key(VK_H, 0), key(VK_H, KEYEVENTF_KEYUP), key(VK_LWIN, KEYEVENTF_KEYUP)];
        let sent = unsafe { SendInput(keys.len() as u32, keys.as_ptr(), std::mem::size_of::<INPUT>() as i32) };
        if sent as usize == keys.len() {
            Ok(())
        } else {
            Err("Windows didn't open voice typing. Press Windows + H to start it yourself.".into())
        }
    }
    #[cfg(not(windows))]
    Err("Voice typing needs Windows".into())
}

// MARK: Windows

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        let _ = app.emit("orbit:awake", true);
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

/// Windows' own "show" also moves the keyboard to the window. A reminder must never do that to what you're typing in,
/// so it's shown and hidden with the calls that leave the focus alone. (Tauri then doesn't know it's visible, which is
/// why both have to go through here.)
#[cfg(windows)]
fn set_popup_shown(hwnd: *mut std::ffi::c_void, shown: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE, SW_SHOWNOACTIVATE};
    unsafe { ShowWindow(hwnd, if shown { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
}

fn show_popup(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    {
        set_popup_shown(window.hwnd()?.0, true);
        Ok(())
    }
    #[cfg(not(windows))]
    window.show()
}

#[tauri::command]
fn hide_popup(app: AppHandle) {
    if let Some(window) = app.get_webview_window("toast") {
        #[cfg(windows)]
        if let Ok(hwnd) = window.hwnd() {
            set_popup_shown(hwnd.0, false);
        }
        #[cfg(not(windows))]
        let _ = window.hide();
    }
}

/// Whether this is the window you're working in. Tauri's own answer flickers while the web view inside takes the focus.
fn in_front(window: &Window) -> bool {
    #[cfg(windows)]
    {
        window.hwnd().is_ok_and(|h| h.0 == unsafe { windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow() })
    }
    #[cfg(not(windows))]
    window.is_focused().unwrap_or(false)
}

/// Shows one of the small windows, making it the first time.
///
/// Never call this on the main thread. Making a window there, from a plain command or from a tray or menu event,
/// blocks WebView2 for good on Windows: every button in every Orbit window stops working, title bar included.
/// Commands that get here are `#[tauri::command(async)]`; events go through `open_small_window_soon`.
fn open_small_window(app: &AppHandle, kind: &str, query: &str, near: Option<PhysicalPosition<f64>>) -> Result<(), String> {
    let Some((w, h)) = small_size(kind) else {
        return Err(format!("Orbit has no {kind} window"));
    };
    let shell = app.state::<Shell>();
    let _one_at_a_time = shell.opening.lock().unwrap_or_else(|e| e.into_inner());
    let hash = if query.is_empty() { format!("#/{kind}") } else { format!("#/{kind}?{query}") };
    let steals_focus = kind != "toast";
    if let Some(window) = app.get_webview_window(kind) {
        let js = format!("location.hash = {};", serde_json::to_string(&hash).map_err(|e| e.to_string())?);
        window.eval(&js).map_err(|e| e.to_string())?;
        if kind == "tray" || kind == "toast" {
            place(&window, kind, near);
        }
        return reveal(&window, steals_focus);
    }
    let mut builder = WebviewWindowBuilder::new(app, kind, WebviewUrl::App(format!("index.html{hash}").into()))
        .title(match kind {
            "mini" => "Orbit focus",
            "quick" => "Orbit quick add",
            "toast" => "Orbit reminder",
            _ => "Orbit tray",
        })
        .inner_size(w, h)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(steals_focus)
        .focusable(steals_focus)
        .visible(false);
    // WebView2 only opens windows that share the main window's browser arguments (tauri.conf.json).
    if let Some(args) = app.config().app.windows.first().and_then(|w| w.additional_browser_args.as_deref()) {
        builder = builder.additional_browser_args(args);
    }
    let window = builder.build().map_err(|e| e.to_string())?;
    place(&window, kind, near);
    reveal(&window, steals_focus)
}

fn reveal(window: &WebviewWindow, steals_focus: bool) -> Result<(), String> {
    if !steals_focus {
        return show_popup(window).map_err(|e| e.to_string());
    }
    window.show().map_err(|e| e.to_string())?;
    let _ = window.set_focus();
    Ok(())
}

/// `async` runs it off the main thread; see `open_small_window`.
#[tauri::command(async)]
fn open_window(app: AppHandle, kind: String, query: String) -> Result<(), String> {
    open_small_window(&app, &kind, &query, None)
}

/// For tray and menu events, which arrive on the main thread.
fn open_small_window_soon(app: &AppHandle, kind: &'static str, near: Option<PhysicalPosition<f64>>) {
    let app = app.clone();
    std::thread::spawn(move || {
        if let Err(e) = open_small_window(&app, kind, "", near) {
            eprintln!("couldn't open the {kind} window: {e}");
        }
    });
}

/// Hides every window, then asks the page to save, sync and quit; quits anyway if it doesn't answer.
fn quit_gracefully(app: &AppHandle) {
    if app.state::<Shell>().quitting.swap(true, Ordering::Relaxed) {
        return;
    }
    for window in app.webview_windows().values() {
        let _ = window.hide();
    }
    hide_popup(app.clone());
    let _ = app.emit("orbit:command", serde_json::json!({ "type": "quit" }));
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(6));
        handle.exit(0);
    });
}

/// Closing is handled here rather than in the page, so the close button, Alt + F4 and the taskbar all do the
/// same thing, even if the page is busy.
fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    let shell = app.state::<Shell>();
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            if window.label() == "toast" {
                hide_popup(app.clone());
            } else if window.label() != "main" {
                let _ = window.hide();
            } else if shell.close_to_tray.load(Ordering::Relaxed) {
                let _ = window.hide();
                let _ = app.emit("orbit:awake", false);
            } else {
                quit_gracefully(app);
            }
        }
        // Quick add and the tray panel go away when you click somewhere else. Look again after a moment: the focus also
        // leaves the window for an instant when the web view inside it takes over.
        WindowEvent::Focused(false) if window.label() == "tray" || window.label() == "quick" => {
            let window = window.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(120));
                if in_front(&window) || !window.is_visible().unwrap_or(false) {
                    return;
                }
                if window.label() == "tray" {
                    *window.state::<Shell>().tray_closed.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
                }
                let _ = window.hide();
            });
        }
        _ => {}
    }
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
            "quick" => open_small_window_soon(app, "quick", None),
            "focus" => open_small_window_soon(app, "mini", None),
            "quit" => quit_gracefully(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| match event {
            TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, position, .. } => {
                let app = tray.app_handle();
                // Pressing the icon takes the focus from an open panel, which closes it. Letting go of the button
                // must not open it again.
                let just_closed = app.state::<Shell>().tray_closed.lock().unwrap_or_else(|e| e.into_inner()).take().is_some_and(|t| t.elapsed() < Duration::from_millis(400));
                match app.get_webview_window("tray") {
                    Some(w) if w.is_visible().unwrap_or(false) => {
                        let _ = w.hide();
                    }
                    _ if just_closed => {}
                    _ => open_small_window_soon(app, "tray", Some(position)),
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
        .manage(Shell {
            close_to_tray: AtomicBool::new(true),
            quitting: AtomicBool::new(false),
            opening: Mutex::new(()),
            tray_closed: Mutex::new(None),
        })
        .on_window_event(on_window_event)
        .invoke_handler(tauri::generate_handler![
            read_data_file,
            write_data_file,
            remove_data_file,
            token_get,
            token_set,
            token_delete,
            gemini_key_get,
            gemini_key_set,
            gemini_key_delete,
            device_name,
            open_link,
            fetch_calendar,
            set_tray_tooltip,
            set_app_icon,
            quit_app,
            set_close_to_tray,
            start_voice_typing,
            show_main,
            open_window,
            hide_popup,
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
