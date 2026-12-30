use crate::store::{err, Res};
use serde::{Deserialize, Serialize};
use std::ffi::{c_char, c_void, CStr, CString};
use tauri::WebviewWindow;

#[repr(C)]
#[derive(Debug, Serialize, Deserialize, Copy, Clone, Default)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}
#[derive(Serialize, Clone)]
pub struct Screen {
    pub id: String,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub scale: f64,
    pub primary: bool,
}
#[derive(Serialize, Deserialize)]
pub struct DesktopWindow {
    pub id: String,
    pub app: String,
    pub key: String,
    pub title: String,
    pub frame: Rect,
    #[serde(default)]
    pub maximized: bool,
    #[serde(default)]
    pub instance: String,
}
#[derive(Serialize, Deserialize)]
pub struct IconPoint {
    pub id: String,
    pub x: i32,
    pub y: i32,
}
#[repr(C)]
struct IconArg {
    id: *const c_char,
    x: i32,
    y: i32,
}
type ScreenCb = extern "C" fn(*mut c_void, *const c_char, *const c_char, Rect, f64, i32);
type WindowCb = extern "C" fn(
    *mut c_void,
    *const c_char,
    *const c_char,
    *const c_char,
    *const c_char,
    Rect,
    i32,
    u64,
);
type IconCb = extern "C" fn(*mut c_void, *const c_char, i32, i32);
extern "C" {
    fn ds_displays(context: *mut c_void, cb: ScreenCb);
    fn ds_windows(context: *mut c_void, cb: WindowCb, prompt: i32) -> i32;
    fn ds_move(id: *const c_char, r: Rect, maximized: i32, instance: u64) -> i32;
    #[cfg(target_os = "macos")]
    fn ds_finder_ready() -> i32;
    fn ds_icons(ctx: *mut c_void, cb: IconCb) -> i32;
    fn ds_set_icons(items: *const IconArg, count: usize) -> i32;
    fn ds_player(command: i32) -> i32;
    fn ds_plane(window: *mut c_void, frame: Rect);
    fn ds_hit(window: *mut c_void, rects: *const Rect, count: usize, full: i32);
    #[cfg(windows)]
    fn ds_open(path: *const u16) -> i32;
}
#[cfg(windows)]
pub fn launch(p: &std::path::Path) -> Res<()> {
    use std::os::windows::ffi::OsStrExt;
    let buf = p
        .as_os_str()
        .encode_wide()
        .chain(Some(0))
        .collect::<Vec<_>>();
    if unsafe { ds_open(buf.as_ptr()) } == 0 {
        Ok(())
    } else {
        Err("无法用系统默认应用打开".into())
    }
}
fn string(p: *const c_char) -> String {
    if p.is_null() {
        String::new()
    } else {
        unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned()
    }
}
// Each platform enumerates synchronously and never retains the context or pointers.
extern "C" fn add_screen(
    ctx: *mut c_void,
    id: *const c_char,
    name: *const c_char,
    b: Rect,
    scale: f64,
    primary: i32,
) {
    let v = unsafe { &mut *ctx.cast::<Vec<Screen>>() };
    v.push(Screen {
        id: string(id),
        name: string(name),
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        scale: scale.max(1.0),
        primary: primary != 0,
    });
}
pub fn displays() -> Vec<Screen> {
    let mut v = Vec::<Screen>::new();
    unsafe { ds_displays((&mut v as *mut Vec<Screen>).cast(), add_screen) };
    v.sort_by_key(|s| !s.primary);
    v
}
extern "C" fn add_window(
    ctx: *mut c_void,
    id: *const c_char,
    app: *const c_char,
    key: *const c_char,
    title: *const c_char,
    frame: Rect,
    maximized: i32,
    instance: u64,
) {
    let v = unsafe { &mut *ctx.cast::<Vec<DesktopWindow>>() };
    v.push(DesktopWindow {
        id: string(id),
        app: string(app),
        key: string(key),
        title: string(title),
        frame,
        maximized: maximized != 0,
        instance: instance.to_string(),
    });
}
pub fn windows(prompt: bool) -> Res<Vec<DesktopWindow>> {
    let mut v = Vec::new();
    let code = unsafe {
        ds_windows(
            (&mut v as *mut Vec<DesktopWindow>).cast(),
            add_window,
            prompt as i32,
        )
    };
    if code == -2 {
        return Err(
            "需在「系统设置 → 隐私与安全性 → 辅助功能」允许 DeskScene，再重新扫描。".into(),
        );
    }
    if code < 0 {
        return Err("系统窗口列表暂不可用。".into());
    }
    Ok(v)
}
fn near_screen(x: i32, y: i32, screens: &[Screen], margin: i32) -> bool {
    screens.iter().any(|s| {
        x >= s.x - margin
            && y >= s.y - margin
            && x <= s.x + s.width + margin
            && y <= s.y + s.height + margin
    })
}
pub fn move_windows(moves: Vec<DesktopWindow>) -> Res<usize> {
    let screens = displays();
    if moves.len() > 128 {
        return Err("要排列的窗口过多。".into());
    }
    let mut moved = 0;
    for m in moves {
        let r = m.frame;
        if !(100..=65535).contains(&r.w)
            || !(70..=65535).contains(&r.h)
            || !near_screen(r.x, r.y, &screens, 96)
        {
            continue;
        }
        let id = CString::new(m.id).map_err(err)?;
        let instance = if m.instance.is_empty() {
            0
        } else {
            m.instance.parse::<u64>().map_err(err)?
        };
        let code = unsafe { ds_move(id.as_ptr(), r, m.maximized as i32, instance) };
        if code == -2 {
            return Err("请先授予辅助功能权限。".into());
        }
        if code == 0 {
            moved += 1
        }
    }
    Ok(moved)
}
extern "C" fn add_icon(ctx: *mut c_void, id: *const c_char, x: i32, y: i32) {
    let v = unsafe { &mut *ctx.cast::<Vec<IconPoint>>() };
    v.push(IconPoint {
        id: string(id),
        x,
        y,
    })
}
pub fn icons(_quiet: bool) -> Res<Vec<IconPoint>> {
    #[cfg(target_os = "macos")]
    if _quiet && unsafe { ds_finder_ready() } == 0 {
        return Err("请先在「窗口与图标」读取一次 Finder 图标以授权。".into());
    }
    let mut v = Vec::new();
    match unsafe { ds_icons((&mut v as *mut Vec<IconPoint>).cast(), add_icon) } {
        -2 => Err("请在「隐私与安全性 → 自动化」中允许 DeskScene 控制 Finder。".into()),
        n if n < 0 => Err("无法连接资源管理器的桌面视图。".into()),
        _ => Ok(v),
    }
}
pub fn put_icons(items: Vec<IconPoint>) -> Res<usize> {
    if items.len() > 12000 {
        return Err("单次排列最多 12000 个图标。".into());
    }
    let screens = displays();
    let filtered = items
        .into_iter()
        .filter(|i| near_screen(i.x, i.y, &screens, 96))
        .collect::<Vec<_>>();
    if filtered.is_empty() {
        return Ok(0);
    }
    let names: Vec<_> = filtered
        .iter()
        .map(|p| CString::new(p.id.clone()))
        .collect::<Result<Vec<_>, _>>()
        .map_err(err)?;
    let args = names
        .iter()
        .zip(filtered)
        .map(|(s, i)| IconArg {
            id: s.as_ptr(),
            x: i.x,
            y: i.y,
        })
        .collect::<Vec<_>>();
    match unsafe { ds_set_icons(args.as_ptr(), args.len()) } {
        -2 => Err("Finder 拒绝操作，请检查自动化权限和桌面排列设置。".into()),
        -3 => Err("请先在桌面右键菜单的「查看」中取消自动排列图标。".into()),
        n if n < 0 => Err("系统没有接受图标位置。".into()),
        n => Ok(n as usize),
    }
}
pub fn player(command: i32) -> Res<()> {
    match unsafe { ds_player(command.clamp(-1, 1)) } {
        0 => Ok(()),
        -2 => Err("需要授权音乐应用的自动化访问。".into()),
        _ => Err("请先打开音乐播放器。Mac 支持音乐或 Spotify。".into()),
    }
}
fn handle(window: &WebviewWindow) -> Res<*mut c_void> {
    #[cfg(target_os = "macos")]
    {
        window.ns_window().map_err(err)
    }
    #[cfg(windows)]
    {
        window.hwnd().map(|h| h.0).map_err(err)
    }
}
pub fn plane(window: &WebviewWindow, s: &Screen) -> Res<()> {
    let r = Rect {
        x: s.x,
        y: s.y,
        w: s.width,
        h: s.height,
    };
    unsafe { ds_plane(handle(window)?, r) }
    Ok(())
}
pub fn hit(window: &WebviewWindow, rects: &[Rect], full: bool) -> Res<()> {
    if !window.label().starts_with("desk-") || rects.len() > 128 {
        return Err("无效的桌面区域。".into());
    }
    unsafe { ds_hit(handle(window)?, rects.as_ptr(), rects.len(), full as i32) }
    Ok(())
}

pub fn app_icon(p: &std::path::Path) -> Res<String> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    let mut bytes = vec![0u8; 96 * 96 * 4];
    #[cfg(windows)]
    let status = {
        use std::os::windows::ffi::OsStrExt;
        extern "C" {
            fn ds_app_icon(path: *const u16, out: *mut u8) -> i32;
        }
        let name = p
            .as_os_str()
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<_>>();
        unsafe { ds_app_icon(name.as_ptr(), bytes.as_mut_ptr()) }
    };
    #[cfg(target_os = "macos")]
    let status = {
        extern "C" {
            fn ds_app_icon(path: *const c_char, out: *mut u8) -> i32;
        }
        let name = CString::new(p.to_string_lossy().as_bytes()).map_err(err)?;
        unsafe { ds_app_icon(name.as_ptr(), bytes.as_mut_ptr()) }
    };
    if status == 0 {
        return Err("没有可用图标".into());
    }
    for p in bytes.as_chunks_mut::<4>().0 {
        let a = p[3] as u32;
        if a > 0 && a != 255 {
            for c in p.iter_mut().take(3) {
                *c = ((*c as u32) * 255 / a).min(255) as u8
            }
        }
    }
    Ok(STANDARD.encode(bytes))
}
