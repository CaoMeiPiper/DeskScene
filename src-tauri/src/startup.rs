//! A login item always refers to this copy of DeskScene. The webview can only
//! request these four operations. A scene file cannot supply a program or arguments.
use super::{editor, open_editor, sync_editor, Res, Session};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager, WebviewWindow};

extern "C" {
    fn ds_login_item(action: i32) -> i32;
    #[cfg(target_os = "macos")]
    fn ds_observe_login();
    #[cfg(target_os = "macos")]
    fn ds_login_launch() -> i32;
}

pub fn observe() {
    #[cfg(target_os = "macos")]
    // SAFETY: main() has not started AppKit's event loop yet.
    unsafe {
        ds_observe_login()
    }
}

fn login_marker(arg: &std::ffi::OsStr) -> bool {
    arg == "--login"
}

pub fn marked() -> bool {
    std::env::args_os().skip(1).any(|a| login_marker(&a))
}

pub fn defer() -> bool {
    // On macOS the launch event arrives during AppKit startup.
    cfg!(target_os = "macos") || marked()
}

fn at_login() -> bool {
    #[cfg(target_os = "macos")]
    // SAFETY: synchronously dispatched on the application thread.
    if unsafe { ds_login_launch() } != 0 {
        return true;
    }
    marked()
}

#[tauri::command]
pub fn login_item(window: WebviewWindow, action: String) -> Res<&'static str> {
    editor(&window)?;
    let op = match action.as_str() {
        "status" => 0,
        "enable" => 1,
        "disable" => 2,
        "settings" => 3,
        _ => return Err("未知的登录项操作".into()),
    };
    // SAFETY: a fixed operation ID, no user-supplied command or path.
    let code = unsafe { ds_login_item(op) };
    match code {
        0 => Ok("off"),
        1 => Ok("on"),
        2 => Ok("approval"),
        3 => Ok("conflict"),
        4 => Ok("unavailable"),
        5 => Ok("longPath"),
        _ if op == 3 => Err("无法打开系统启动设置，请在系统设置中查看。".into()),
        _ => Err("系统登录项操作失败，请检查应用位置和当前账户权限后重试。".into()),
    }
}

fn should_reveal(login: bool, quiet: bool) -> bool {
    !login || !quiet
}

#[tauri::command]
pub fn finish_launch(app: AppHandle, window: WebviewWindow, quiet: bool) -> Res<()> {
    editor(&window)?;
    // A user opening the tray during initialization always wins.
    if app.state::<Session>().waiting.swap(false, Ordering::AcqRel) {
        if should_reveal(at_login(), quiet) {
            open_editor(&app);
        } else {
            sync_editor(&window);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_silent_login_skips_the_initial_window() {
        for (at_login, quiet, expected) in [
            (false, false, true),
            (false, true, true),
            (true, false, true),
            (true, true, false),
        ] {
            assert_eq!(should_reveal(at_login, quiet), expected);
        }
    }
    #[test]
    fn login_flag_must_be_exact() {
        assert!(login_marker("--login".as_ref()));
        for other in [
            "login",
            "--login=1",
            "C:\\Desktop\\--login",
            "--login-other",
        ] {
            assert!(!login_marker(other.as_ref()));
        }
    }
}
