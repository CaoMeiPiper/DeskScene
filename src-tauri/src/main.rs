#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod metrics;
mod native;
mod startup;
mod store;

use serde_json::{json, Value};
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::Instant,
};
use store::{err, Res, Store};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, DragDropEvent, Emitter, Manager, WebviewEvent, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[cfg(feature = "smoke")]
struct SmokeRoot(PathBuf);

struct Session {
    active: Mutex<HashMap<String, Value>>,
    drops: Mutex<HashMap<String, (Instant, Vec<PathBuf>)>>,
    resident: AtomicBool,
    quitting: AtomicBool,
    connected: AtomicBool,
    waiting: AtomicBool,
    #[cfg(windows)]
    first_reveal: AtomicBool,
}
impl Session {
    fn new() -> Self {
        Self {
            active: Mutex::default(),
            drops: Mutex::default(),
            resident: AtomicBool::new(true),
            quitting: AtomicBool::new(false),
            connected: AtomicBool::new(false),
            waiting: AtomicBool::new(startup::defer()),
            #[cfg(windows)]
            first_reveal: AtomicBool::new(true),
        }
    }
}
fn editor(win: &WebviewWindow) -> Res<()> {
    if win.label() == "main" {
        Ok(())
    } else {
        Err("该操作仅在工作台可用".into())
    }
}
// A hidden top-level HWND can leave the embedded document visible. Tell the
// controller directly, without suspending JS: tray commands, position recovery
// and desktop edits must continue to work while the workbench is tucked away.
#[cfg(windows)]
fn sync_editor(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::Interface;
    let Ok(visible) = window.is_visible() else {
        return;
    };
    let visible = visible && !window.is_minimized().unwrap_or(false);
    let _ = window.with_webview(move |webview| {
        // SAFETY: Tauri executes this callback on the webview's UI thread.
        // Keep all COM references on that thread, including on older runtimes.
        unsafe {
            let controller = webview.controller();
            let mut previous = Default::default();
            if controller.IsVisible(&mut previous).is_err() || previous.as_bool() != visible {
                let _ = controller.SetIsVisible(visible);
            }
            if let Ok(view) = controller.CoreWebView2() {
                if let Ok(view) = view.cast::<ICoreWebView2_19>() {
                    let target = if visible {
                        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                    } else {
                        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                    };
                    let mut previous = Default::default();
                    if view.MemoryUsageTargetLevel(&mut previous).is_err() || previous != target {
                        let _ = view.SetMemoryUsageTargetLevel(target);
                    }
                }
            }
        }
    });
}

#[cfg(not(windows))]
fn sync_editor(_: &WebviewWindow) {}

fn open_editor(app: &AppHandle) {
    let session = app.state::<Session>();
    session.waiting.store(false, Ordering::Release);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        #[cfg(windows)]
        if session.first_reveal.swap(false, Ordering::AcqRel) {
            fit_initial_editor(app);
        }
        sync_editor(&w);
        let _ = w.set_focus();
    }
}
fn signal(app: &AppHandle, msg: &str) {
    let _ = app.emit_to("main", "desk-control", msg);
}
fn note_drop(app: &AppHandle, label: &str, paths: &[PathBuf]) {
    if let Ok(mut map) = app.state::<Session>().drops.lock() {
        map.insert(
            label.to_owned(),
            (Instant::now(), paths.iter().take(300).cloned().collect()),
        );
    }
}
#[tauri::command]
fn screens(window: WebviewWindow) -> Res<Vec<native::Screen>> {
    editor(&window)?;
    Ok(native::displays())
}
#[tauri::command]
async fn storage(
    window: WebviewWindow,
    app: AppHandle,
    op: String,
    data: String,
    offset: usize,
) -> Res<Value> {
    #[cfg(feature = "smoke")]
    if op == "probe" {
        use std::io::Write;
        let line = format!("SMOKE {} {}", window.label(), data);
        // A Windows GUI binary launched from Explorer has no terminal.
        // Keep the report next to this test's isolated database.
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(app.state::<SmokeRoot>().0.join("results.log"))
            .map_err(err)?;
        writeln!(file, "{line}").map_err(err)?;
        println!("{line}");
        return Ok(Value::Null);
    }
    editor(&window)?;
    #[cfg(feature = "smoke")]
    if op == "recovery-fixture" {
        let val = |key: &str| {
            std::env::var(key)
                .ok()
                .and_then(|v| v.parse::<i32>().ok())
                .unwrap_or(-1)
        };
        match data.as_str() {
            "close" => window.close().map_err(err)?,
            "minimize" => window.minimize().map_err(err)?,
            "quit" => signal(&app, "exit"),
            "original" => signal(&app, "original"),
            "visible" => return Ok(json!(window.is_visible().map_err(err)?)),
            "login" => return Ok(json!(startup::marked())),
            #[cfg(windows)]
            "login-conflict" => {
                extern "C" {
                    fn ds_login_conflict_test() -> i32;
                }
                // SAFETY: no parameters, uses the smoke build's isolated volatile key.
                return Ok(json!(unsafe { ds_login_conflict_test() } != 0));
            }
            _ => {}
        }
        return Ok(
            json!({"round":val("DESKSCENE_QA_PASS"),"pid":val("DESKSCENE_QA_PID"),"icons":val("DESKSCENE_QA_ICONS"),"sx":val("DESKSCENE_QA_SX"),"sy":val("DESKSCENE_QA_SY")}),
        );
    }
    tauri::async_runtime::spawn_blocking(move || {
        let store = app.state::<Store>();
        #[cfg(feature = "smoke")]
        if op == "fixture" {
            let p = app.state::<SmokeRoot>().0.join("Folder");
            std::fs::create_dir_all(p.join("Projects")).map_err(err)?;
            for name in [
                "week.md",
                "test.RS",
                "mix.zip",
                "misc.data",
                "memo.MP4",
                ".hidden",
            ] {
                std::fs::write(p.join(name), "DeskScene").map_err(err)?;
            }
            let image = include_bytes!("../icons/32x32.png");
            std::fs::write(p.join("tiny.png"), image).map_err(err)?;
            return Ok(json!({"folder":store.grant(&p)?,"wall":store.put_image("png",image)?}));
        }
        match op.as_str() {
            "read" => Ok(json!(store.load(offset)?)),
            "original" => Ok(json!(store.original()?)),
            "save-original" => Ok(json!(store.save_original(&data, offset)?)),
            "revision" => Ok(json!(store.revision(offset)?)),
            "save" => {
                store.save(&data)?;
                Ok(Value::Null)
            }
            "history" => Ok(json!(store.history()?)),
            "apps" => Ok(json!(files::initial_pins(&store))),
            _ => Err("未知数据操作".into()),
        }
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn directory(app: AppHandle, source: String, pins: Vec<String>) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        files::list(&app, &app.state::<Store>(), &source, &pins)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn file_op(app: AppHandle, source: String, id: String, op: String) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        files::file_action(&app, &app.state::<Store>(), &source, &id, &op)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn pick(app: AppHandle, mode: String) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || files::pick(&app, &app.state::<Store>(), &mode))
        .await
        .map_err(err)?
}
#[tauri::command]
async fn wallpaper_image(app: AppHandle, id: String) -> Res<String> {
    tauri::async_runtime::spawn_blocking(move || files::get_image(&app.state::<Store>(), &id))
        .await
        .map_err(err)?
}
#[tauri::command]
fn accept_drop(window: WebviewWindow, app: AppHandle) -> Res<Value> {
    let state = app.state::<Session>();
    let (stamp, paths) = state
        .drops
        .lock()
        .map_err(err)?
        .remove(window.label())
        .ok_or("拖放已过期，请重新拖入。")?;
    if stamp.elapsed().as_secs() > 60 {
        return Err("请重新拖入。".into());
    }
    let store = app.state::<Store>();
    let mut items = Vec::new();
    for p in paths {
        if let Ok(id) = store.grant(&p) {
            items.push(json!({"id":id,"name":p.file_name().unwrap_or_default().to_string_lossy(),"folder":p.is_dir()&&p.extension().is_none_or(|e|e!="app")}));
        }
    }
    Ok(json!(items))
}
#[tauri::command]
async fn export_file(
    window: WebviewWindow,
    app: AppHandle,
    kind: String,
    text: String,
) -> Res<bool> {
    editor(&window)?;
    tauri::async_runtime::spawn_blocking(move || files::save_export(&app, &kind, &text))
        .await
        .map_err(err)?
}
#[tauri::command]
fn system_windows(window: WebviewWindow, prompt: bool) -> Res<Vec<native::DesktopWindow>> {
    editor(&window)?;
    native::windows(prompt)
}
#[tauri::command]
fn arrange_windows(window: WebviewWindow, moves: Vec<native::DesktopWindow>) -> Res<usize> {
    editor(&window)?;
    native::move_windows(moves)
}
#[tauri::command]
fn system_icons(window: WebviewWindow, quiet: Option<bool>) -> Res<Vec<native::IconPoint>> {
    editor(&window)?;
    native::icons(quiet.unwrap_or(false))
}
#[tauri::command]
fn arrange_icons(window: WebviewWindow, points: Vec<native::IconPoint>) -> Res<usize> {
    editor(&window)?;
    native::put_icons(points)
}
#[tauri::command]
fn music(direction: i32) -> Res<()> {
    native::player(direction)
}
#[tauri::command]
async fn stats(app: AppHandle) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || app.state::<metrics::Metrics>().read())
        .await
        .map_err(err)?
}
#[tauri::command]
fn hit_test(window: WebviewWindow, rects: Vec<native::Rect>, full: bool) -> Res<()> {
    native::hit(&window, &rects, full)
}
#[tauri::command]
fn get_surface(window: WebviewWindow, app: AppHandle) -> Res<Value> {
    let state = app.state::<Session>();
    let live = state
        .active
        .lock()
        .map_err(err)?
        .get(window.label())
        .cloned()
        .ok_or("桌面已关闭")?;
    let id = live["screen"].as_str().ok_or("屏幕信息缺失")?;
    if let Some(s) = native::displays().into_iter().find(|s| s.id == id) {
        native::hit(&window, &[], false)?;
        native::plane(&window, &s)?;
    }
    Ok(live)
}
#[tauri::command]
fn surface_event(window: WebviewWindow, app: AppHandle, payload: Value) -> Res<()> {
    if !window.label().starts_with("desk-") {
        return Err("非桌面来源".into());
    }
    let state = app.state::<Session>();
    let maps = state.active.lock().map_err(err)?;
    let data = maps.get(window.label()).ok_or("桌面已关闭")?;
    let event = json!({"screen":data["screen"],"scene":data["scene"]["id"],"action":payload});
    drop(maps);
    if payload["type"] == "edit" {
        open_editor(&app)
    }
    app.emit_to("main", "desk-edit", event).map_err(err)
}

#[tauri::command]
async fn set_surfaces(window: WebviewWindow, app: AppHandle, contents: Vec<Value>) -> Res<usize> {
    editor(&window)?;
    if contents.len() > 12 {
        return Err("最多同时使用 12 块屏幕。".into());
    }
    let state = app.state::<Session>();
    let mut keep = Vec::new();
    for data in contents {
        let Some(id) = data["screen"].as_str() else {
            continue;
        };
        let label = format!("desk-{}", uuid::Uuid::new_v4().simple());
        let existing = state
            .active
            .lock()
            .map_err(err)?
            .iter()
            .find(|(_, v)| v["screen"] == id)
            .map(|(k, _)| k.clone());
        let label = existing.unwrap_or(label);
        keep.push(label.clone());
        let previous = state
            .active
            .lock()
            .map_err(err)?
            .insert(label.clone(), data.clone());
        if let Some(w) = app.get_webview_window(&label) {
            if previous.as_ref() == Some(&data) {
                continue;
            }
            app.emit_to(label.as_str(), "desk-refresh", &data)
                .map_err(err)?;
            if previous
                .as_ref()
                .is_some_and(|old| old["monitor"] == data["monitor"])
            {
                continue;
            }
            let screen = id.to_owned();
            let win = w.clone();
            w.run_on_main_thread(move || {
                if let Some(s) = native::displays().into_iter().find(|s| s.id == screen) {
                    let _ = native::plane(&win, &s);
                }
            })
            .map_err(err)?;
        } else {
            let builder =
                WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
                    .title("DeskScene · Desktop")
                    .decorations(false)
                    .shadow(false)
                    .transparent(true)
                    .inner_size(720.0, 480.0)
                    .resizable(false)
                    .skip_taskbar(true)
                    .accept_first_mouse(true)
                    .focused(false)
                    .visible(false)
                    .maximizable(false)
                    .minimizable(false)
                    .closable(false);
            #[cfg(windows)]
            let builder = builder.always_on_bottom(true);
            if let Err(e) = builder.build() {
                state.active.lock().map_err(err)?.remove(&label);
                return Err(e.to_string());
            }
        }
    }
    state
        .active
        .lock()
        .map_err(err)?
        .retain(|k, _| keep.contains(k));
    for (label, w) in app.webview_windows() {
        if label.starts_with("desk-") && !keep.contains(&label) {
            w.destroy().map_err(err)?
        }
    }
    Ok(keep.len())
}
#[tauri::command]
fn ui_action(app: AppHandle, window: WebviewWindow, action: String) -> Res<()> {
    match action.as_str() {
        "show" => open_editor(&app),
        "hide" => {
            editor(&window)?;
            window.hide().map_err(err)?;
            sync_editor(&window);
        }
        "exit" => {
            editor(&window)?;
            if let Err(reason) = app.state::<Store>().checkpoint() {
                // The WAL is durable too. Never block exit after a successful save.
                eprintln!("DeskScene checkpoint skipped: {reason}");
            }
            app.state::<Session>()
                .quitting
                .store(true, Ordering::Relaxed);
            app.exit(0);
        }
        _ => return Err("未知操作".into()),
    }
    Ok(())
}
fn bindings(count: usize, function_keys: bool) -> Vec<(String, String)> {
    let mut result = if function_keys {
        vec![
            ("Ctrl+Shift+F10".to_string(), "show".to_owned()),
            ("Ctrl+Shift+F11".to_string(), "toggle".to_owned()),
        ]
    } else {
        vec![
            ("Ctrl+Alt+KeyD".to_string(), "show".to_owned()),
            ("Ctrl+Alt+KeyH".to_string(), "toggle".to_owned()),
        ]
    };
    for i in 1..=count.min(9) {
        let key = if function_keys {
            format!("Ctrl+Shift+F{i}")
        } else {
            format!("Ctrl+Alt+Digit{i}")
        };
        result.push((key, format!("scene-{i}")));
    }
    result
}

#[cfg(any(windows, test))]
fn exceeds_work_area(outer: (u32, u32), work: (u32, u32)) -> bool {
    work.0 > 0 && work.1 > 0 && (outer.0 > work.0 || outer.1 > work.1)
}

// Windows can clamp the outer window to the display but leave its bottom behind
// the taskbar. Check only on launch, never on a tray restore or shortcut.
#[cfg(windows)]
fn fit_initial_editor(app: &AppHandle) {
    let Some(w) = app.get_webview_window("main") else {
        return;
    };
    if let (Ok(Some(monitor)), Ok(size)) = (w.current_monitor(), w.outer_size()) {
        let work = monitor.work_area().size;
        if exceeds_work_area((size.width, size.height), (work.width, work.height)) {
            let _ = w.maximize();
        }
    }
}

#[tauri::command]
async fn configure(
    app: AppHandle,
    window: WebviewWindow,
    resident: bool,
    shortcuts: bool,
    count: usize,
    function_keys: bool,
) -> Res<Vec<String>> {
    editor(&window)?;
    app.state::<Session>()
        .resident
        .store(resident, Ordering::Relaxed);
    app.state::<Session>()
        .connected
        .store(true, Ordering::Release);
    let keys = app.global_shortcut();
    keys.unregister_all().map_err(err)?;
    let mut conflicts = Vec::new();
    if shortcuts && !cfg!(feature = "smoke") {
        for (key, msg) in bindings(count, function_keys) {
            if keys
                .on_shortcut(key.as_str(), move |app, _, event| {
                    if event.state == ShortcutState::Pressed {
                        if msg == "show" {
                            open_editor(app)
                        } else {
                            signal(app, &msg)
                        }
                    }
                })
                .is_err()
            {
                conflicts.push(key)
            }
        }
    }
    Ok(conflicts)
}
fn tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "打开 DeskScene", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "显示 / 收起桌面", true, None::<&str>)?;
    let recover = MenuItem::with_id(app, "original", "恢复原始桌面", true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", "下一个场景", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "exit", "退出 DeskScene", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &toggle, &next, &recover, &quit])?;
    let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/32x32.png"))?;
    let _tray = TrayIconBuilder::new()
        .icon(icon)
        .tooltip("DeskScene")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => open_editor(app),
            "toggle" => signal(app, "toggle"),
            "next" => signal(app, "next"),
            "original" => signal(app, "original"),
            "exit" => signal(app, "exit"),
            _ => {}
        })
        .build(app)?;
    Ok(())
}
fn main() {
    startup::observe();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if !args.iter().any(|s| s == "--login") {
                open_editor(app)
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(Session::new())
        .manage(metrics::Metrics::new())
        .setup(|app| {
            #[cfg(feature = "smoke")]
            let path = {
                let handle = app.handle().clone();
                let test_run = std::env::var("DESKSCENE_RECOVERY_RUN")
                    .ok()
                    .and_then(|s| uuid::Uuid::parse_str(&s).ok());
                let timeout = if option_env!("VITE_STRESS_QA") == Some("yes") {
                    780
                } else if option_env!("VITE_PERF_QA") == Some("yes") {
                    340
                } else if option_env!("VITE_MATRIX_QA") == Some("yes") {
                    210
                } else if test_run.is_some() || option_env!("VITE_STARTUP_QA") == Some("yes") {
                    95
                } else {
                    35
                };
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(timeout));
                    eprintln!("SMOKE timeout");
                    handle.exit(124);
                });
                let root = match std::env::var_os("DESKSCENE_SMOKE_DIR") {
                    Some(path) => PathBuf::from(path),
                    None => std::env::current_exe()?
                        .parent()
                        .ok_or_else(|| std::io::Error::other("Missing test folder"))?
                        .join("QA-results"),
                };
                root.join(
                    test_run
                        .unwrap_or_else(uuid::Uuid::new_v4)
                        .simple()
                        .to_string(),
                )
            };
            #[cfg(not(feature = "smoke"))]
            let path = app.path().app_data_dir()?;
            std::fs::create_dir_all(&path)?;
            #[cfg(feature = "smoke")]
            app.manage(SmokeRoot(path.clone()));
            app.manage(
                Store::open(&path.join("deskscene.sqlite3")).map_err(std::io::Error::other)?,
            );
            tray(app.handle())?;
            if !app.state::<Session>().waiting.load(Ordering::Acquire) {
                open_editor(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, ev| match ev {
            WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
                let state = window.state::<Session>();
                if state.connected.load(Ordering::Acquire)
                    && !state.quitting.load(Ordering::Relaxed)
                {
                    api.prevent_close();
                    if state.resident.load(Ordering::Relaxed) {
                        if window.hide().is_ok() {
                            if let Some(main) = window.app_handle().get_webview_window("main") {
                                sync_editor(&main);
                            }
                        }
                        signal(window.app_handle(), "save");
                    } else {
                        signal(window.app_handle(), "exit")
                    }
                }
            }
            #[cfg(windows)]
            WindowEvent::Resized(_) if window.label() == "main" => {
                if let Some(main) = window.app_handle().get_webview_window("main") {
                    sync_editor(&main);
                }
            }
            WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
                note_drop(window.app_handle(), window.label(), paths)
            }
            _ => {}
        })
        .on_webview_event(|view, ev| {
            if let WebviewEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = ev {
                note_drop(view.app_handle(), view.label(), paths)
            }
        })
        .invoke_handler(tauri::generate_handler![
            storage,
            startup::login_item,
            startup::finish_launch,
            screens,
            directory,
            file_op,
            pick,
            accept_drop,
            export_file,
            wallpaper_image,
            system_windows,
            arrange_windows,
            system_icons,
            arrange_icons,
            music,
            stats,
            hit_test,
            get_surface,
            surface_event,
            set_surfaces,
            configure,
            ui_action
        ])
        .build(tauri::generate_context!())
        .expect("DeskScene initialization failed");
    app.run(|_app, _event| {
        if let tauri::RunEvent::ExitRequested { ref api, .. } = _event {
            let state = _app.state::<Session>();
            if state.connected.load(Ordering::Acquire) && !state.quitting.load(Ordering::Relaxed) {
                api.prevent_exit();
                signal(_app, "exit");
            }
        }
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = _event {
            open_editor(_app);
        }
    });
}

#[cfg(test)]
mod editor_tests {
    use super::*;
    #[test]
    fn fits_even_when_the_taskbar_is_the_only_obstruction() {
        assert!(exceeds_work_area((1024, 768), (1024, 720)));
        assert!(exceeds_work_area((1276, 875), (1024, 1080)));
        assert!(!exceeds_work_area((1276, 875), (1920, 1032)));
        assert!(!exceeds_work_area((1024, 720), (1024, 720)));
        assert!(!exceeds_work_area((1276, 875), (0, 0)));
    }
    #[test]
    fn the_two_schemes_have_unique_and_parseable_accelerators() {
        use tauri_plugin_global_shortcut::Shortcut;
        for function in [false, true] {
            let list = bindings(29, function);
            assert_eq!(list.len(), 11);
            let ids = list
                .iter()
                .map(|(k, _)| k.parse::<Shortcut>().unwrap().id())
                .collect::<std::collections::HashSet<_>>();
            assert_eq!(ids.len(), 11);
            assert_eq!(list[10].1, "scene-9");
            assert_eq!(bindings(0, function).len(), 2);
            assert!(list.iter().all(|(k, _)| k.contains("Alt") != function));
        }
        let actions = bindings(3, true);
        assert_eq!(actions[0], ("Ctrl+Shift+F10".into(), "show".into()));
        assert_eq!(actions[1], ("Ctrl+Shift+F11".into(), "toggle".into()));
        assert_eq!(actions[4], ("Ctrl+Shift+F3".into(), "scene-3".into()));
    }
}
