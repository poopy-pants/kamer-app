// Kamer desktop shell. Plans stay local: no telemetry, no accounts. The only network call is the
// update check against the project's GitHub releases when the app opens.
use std::sync::Mutex;
use tauri::Emitter;
#[cfg(any(target_os = "macos", target_os = "ios"))]
use tauri::Manager;

/// Plan files Kamer was asked to open (double-clicked in Finder/Explorer, or passed on the command line)
/// before the window was ready to take them.
#[derive(Default)]
struct Pending(Mutex<Vec<String>>);

fn is_plan(p: &str) -> bool {
    let l = p.to_lowercase();
    l.ends_with(".kamer")
}

/// The window asks for these once it has loaded; later opens arrive as an "open-plan" event.
#[tauri::command]
fn take_opened_files(pending: tauri::State<Pending>) -> Vec<String> {
    std::mem::take(&mut *pending.0.lock().unwrap())
}

/// Restart after an update. On macOS, reopen the app bundle through Launch Services once this
/// copy has quit, the same way the Dock or Finder would. Restarting the program file directly makes
/// the Dock treat the new copy as a different app and show a second Kamer icon.
#[tauri::command]
fn relaunch_app(app: tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    {
        if let Ok(exe) = std::env::current_exe() {
            // .../Kamer.app/Contents/MacOS/kamer -> .../Kamer.app
            if let Some(bundle) = exe.ancestors().nth(3) {
                if bundle.extension().map(|e| e == "app").unwrap_or(false) {
                    let spawned = std::process::Command::new("/bin/sh")
                        .arg("-c")
                        .arg(r#"while kill -0 "$0" 2>/dev/null; do sleep 0.2; done; open "$1""#)
                        .arg(std::process::id().to_string())
                        .arg(bundle)
                        .spawn();
                    if spawned.is_ok() {
                        app.exit(0);
                        return;
                    }
                }
            }
        }
    }
    app.restart();
}

/// Kamer's icon in the Dock or the taskbar while it's open. Any name but these puts back the one it came with.
#[tauri::command]
fn set_icon(app: tauri::AppHandle, icon: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let picture: Option<&'static [u8]> = match icon.as_str() {
            "orange" => Some(include_bytes!("../icons/choices/orange.png")),
            "navy" => Some(include_bytes!("../icons/choices/navy.png")),
            "light" => Some(include_bytes!("../icons/choices/light.png")),
            // a test copy isn't a proper app, so it has no icon of its own to go back to: macOS would show a plain block
            #[cfg(debug_assertions)]
            _ => Some(include_bytes!("../icons/source/kamer-icon.png")),
            #[cfg(not(debug_assertions))]
            _ => None,
        };
        app.run_on_main_thread(move || {
            use objc2::{AllocAnyThread, MainThreadMarker};
            use objc2_app_kit::{NSApplication, NSImage};
            use objc2_foundation::NSData;
            let Some(main) = MainThreadMarker::new() else { return };
            let image = picture.and_then(|p| NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(p)));
            unsafe { NSApplication::sharedApplication(main).setApplicationIconImage(image.as_deref()) };
        })
        .map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "macos"))]
    {
        use tauri::Manager;
        let image = match icon.as_str() {
            "orange" => Some(tauri::include_image!("icons/choices/orange.png")),
            "navy" => Some(tauri::include_image!("icons/choices/navy.png")),
            "light" => Some(tauri::include_image!("icons/choices/light.png")),
            _ => app.default_window_icon().cloned(),
        };
        if let Some(image) = image {
            for w in app.webview_windows().values() {
                w.set_icon(image.clone()).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    }
}

/// The Mac menu bar: the usual app, Edit, View and Window menus, plus a File menu whose
/// choices are sent to the window as a "menu" event (the window does the work).
/// Built on every platform so it is checked everywhere, but only set on macOS.
#[allow(dead_code)]
fn mac_menu<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> tauri::Result<tauri::menu::Menu<R>> {
    use tauri::menu::{AboutMetadata, MenuBuilder, MenuItemBuilder, SubmenuBuilder};
    let item = |id: &str, text: &str, accel: Option<&str>| {
        let b = MenuItemBuilder::with_id(id, text);
        match accel {
            Some(a) => b.accelerator(a).build(app),
            None => b.build(app),
        }
    };
    let kamer = SubmenuBuilder::new(app, "Kamer")
        .about(Some(AboutMetadata::default()))
        .separator()
        .item(&item("settings", "Settings…", Some("CmdOrCtrl+,"))?)
        .separator()
        .services()
        .separator()
        .hide()
        .hide_others()
        .show_all()
        .separator()
        .quit()
        .build()?;
    let file = SubmenuBuilder::new(app, "File")
        .item(&item("new", "New Plan…", Some("CmdOrCtrl+N"))?)
        .item(&item("open", "Open…", Some("CmdOrCtrl+O"))?)
        .separator()
        .item(&item("save", "Save", Some("CmdOrCtrl+S"))?)
        .item(&item("save-as", "Save As…", Some("CmdOrCtrl+Shift+S"))?)
        .separator()
        .item(&item("export-png", "Export as Picture…", Some("CmdOrCtrl+E"))?)
        .item(&item("print", "Print or Save as PDF…", Some("CmdOrCtrl+P"))?)
        .item(&item("export-svg", "Export as Drawing…", None)?)
        .separator()
        .close_window()
        .build()?;
    let edit = SubmenuBuilder::new(app, "Edit")
        .item(&item("undo", "Undo", Some("CmdOrCtrl+Z"))?)
        .item(&item("redo", "Redo", Some("CmdOrCtrl+Shift+Z"))?)
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;
    let view = SubmenuBuilder::new(app, "View").fullscreen().build()?;
    let help = SubmenuBuilder::new(app, "Help")
        .item(&item("keys", "Keyboard Shortcuts", None)?)
        .build()?;
    let window = SubmenuBuilder::new(app, "Window").minimize().maximize().build()?;
    MenuBuilder::new(app).items(&[&kamer, &file, &edit, &view, &window, &help]).build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Windows and Linux pass a double-clicked file as an argument.
    let from_args: Vec<String> = std::env::args().skip(1).filter(|a| is_plan(a)).collect();

    let builder = tauri::Builder::default()
        .manage(Pending(Mutex::new(from_args)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![take_opened_files, relaunch_app, set_icon])
        .setup(|_app| {
            #[cfg(target_os = "macos")]
            {
                let menu = mac_menu(_app.handle())?;
                _app.set_menu(menu)?;
            }
            Ok(())
        })
        .on_menu_event(|app, event| {
            // Built-in items (copy, paste, quit…) are handled by the system; ours go to the window.
            let _ = app.emit("menu", event.id().0.clone());
        });
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .build(tauri::generate_context!())
        .expect("error while running Kamer")
        .run(|_app, _event| {
            // macOS hands over double-clicked files as an event instead.
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = &_event {
                let paths: Vec<String> = urls
                    .iter()
                    .filter_map(|u| u.to_file_path().ok())
                    .map(|p| p.to_string_lossy().to_string())
                    .filter(|p| is_plan(p))
                    .collect();
                if paths.is_empty() {
                    return;
                }
                _app.state::<Pending>().0.lock().unwrap().extend(paths.clone());
                let _ = _app.emit("open-plan", paths);
                if let Some(w) = _app.get_webview_window("main") {
                    let _ = w.set_focus();
                }
            }
        });
}
