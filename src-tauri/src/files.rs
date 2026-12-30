use crate::store::{err, Res, Store};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Write},
    path::{Component, Path, PathBuf},
    process::Command,
    time::UNIX_EPOCH,
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

fn kind(ext: &str, dir: bool) -> &'static str {
    if dir && ext != "app" {
        return "folder";
    }
    match ext {
        "app" | "exe" | "lnk" | "url" | "webloc" | "desktop" | "msi" => "app",
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "heic" | "svg" | "tiff" | "bmp" | "avif"
        | "ico" | "raw" | "psd" => "image",
        "pdf" | "doc" | "docx" | "pages" | "md" | "txt" | "rtf" | "xlsx" | "xls" | "csv"
        | "tsv" | "numbers" | "pptx" | "ppt" | "key" | "epub" | "odt" => "document",
        "zip" | "rar" | "tar" | "gz" | "xz" | "7z" | "dmg" | "pkg" | "zst" => "archive",
        "wav" | "mp3" | "m4a" | "aac" | "flac" | "ogg" | "aiff" => "audio",
        "mov" | "mp4" | "mkv" | "avi" | "webm" | "m4v" => "video",
        "go" | "js" | "ts" | "tsx" | "jsx" | "rs" | "json" | "java" | "swift" | "py" | "css"
        | "html" | "vue" | "cpp" | "c" | "toml" | "yaml" | "sh" | "xml" => "code",
        _ => "other",
    }
}
fn child(root: &Path, name: &str) -> Res<PathBuf> {
    let parts = Path::new(name);
    if !matches!(parts.components().next(), Some(Component::Normal(_)))
        || parts.components().count() != 1
        || parts.file_name().and_then(|s| s.to_str()) != Some(name)
        || name.contains(['/', '\0'])
    {
        return Err("文件名不在当前分区中".into());
    }
    #[cfg(windows)]
    if name.contains(['\\', ':']) {
        return Err("文件名无效".into());
    }
    Ok(root.join(parts))
}
fn item(p: &Path, token: Option<&str>) -> Value {
    let name = p.file_name().unwrap_or(p.as_os_str()).to_string_lossy();
    let meta = fs::metadata(p).ok();
    let ext = p
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    let mtime = meta
        .as_ref()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|t| t.as_millis() as u64)
        .unwrap_or(0);
    let dir = meta.as_ref().is_some_and(|m| m.is_dir());
    json!({"id":token.unwrap_or(&name),"name":name,"kind":kind(&ext,dir),"ext":ext,"size":meta.as_ref().map_or(0,|m|if dir{0}else{m.len()}),"modified":mtime,"missing":meta.is_none()})
}
fn folder(app: &AppHandle, store: &Store, src: &str) -> Res<PathBuf> {
    match src {
        "desktop" => app.path().desktop_dir().map_err(err),
        "downloads" => app.path().download_dir().map_err(err),
        "documents" => app.path().document_dir().map_err(err),
        _ => store.resolve(src),
    }
}
fn target(app: &AppHandle, store: &Store, src: &str, id: &str) -> Res<PathBuf> {
    if src == "pins" {
        return store.resolve(id);
    }
    let p = folder(app, store, src)?;
    if id.is_empty() {
        return Ok(p);
    }
    child(&p, id)
}
pub fn list(app: &AppHandle, store: &Store, src: &str, pins: &[String]) -> Res<Value> {
    if src == "pins" {
        let items=pins.iter().take(1000).map(|id|match store.resolve(id){Ok(p)=>item(&p,Some(id)),Err(_)=>json!({"name":"引用失效","id":id,"missing":true,"ext":"","modified":0,"size":0,"kind":"other"})}).collect::<Vec<_>>();
        return Ok(json!({"label":"快捷收纳","count":items.len(),"items":items,"truncated":false}));
    }
    if src == "none" {
        return Ok(json!({"label":"未绑定","count":0,"items":[],"truncated":false}));
    }
    let p = folder(app, store, src)?;
    let dir =
        fs::read_dir(&p).map_err(|e| format!("无法读取文件夹，请检查权限或重新绑定。 {e}"))?;
    let mut items = Vec::new();
    let mut count = 0;
    for entry in dir.flatten() {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        if name.starts_with('.')
            || name.eq_ignore_ascii_case("desktop.ini")
            || name.eq_ignore_ascii_case("thumbs.db")
        {
            continue;
        }
        count += 1;
        if items.len() < 8000 {
            items.push(item(&entry.path(), None))
        }
    }
    Ok(json!({"label":p.to_string_lossy(),"items":items,"count":count,"truncated":count>8000}))
}
pub fn file_action(
    app: &AppHandle,
    store: &Store,
    src: &str,
    id: &str,
    action: &str,
) -> Res<Value> {
    let path = target(app, store, src, id)?;
    if !path.exists() {
        return Err("找不到文件，可能已被移动。".into());
    }
    match action {
        "pin" => return Ok(json!(store.grant(&path)?)),
        "icon" => return Ok(json!(crate::native::app_icon(&path)?)),
        "preview" => return Ok(json!(bitmap(&path, 4 * 1024 * 1024)?.1)),
        "open" | "reveal" => {}
        _ => return Err("未知文件操作".into()),
    }
    #[cfg(target_os = "macos")]
    let mut cmd = Command::new("/usr/bin/open");
    #[cfg(windows)]
    let mut cmd = Command::new("explorer.exe");
    #[cfg(not(any(windows, target_os = "macos")))]
    let mut cmd = Command::new("xdg-open");
    #[cfg(target_os = "macos")]
    {
        if action == "reveal" {
            cmd.arg("-R");
        }
        cmd.arg("--").arg(&path);
    }
    #[cfg(windows)]
    {
        if action == "reveal" {
            cmd.arg("/select,").arg(&path);
        } else {
            return crate::native::launch(&path).map(|_| Value::Null);
        }
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    cmd.arg(path);
    let mut process = cmd.spawn().map_err(err)?;
    std::thread::spawn(move || {
        let _ = process.wait();
    });
    Ok(Value::Null)
}
fn read_small(path: &Path, max: u64) -> Res<Vec<u8>> {
    let file = fs::File::open(path).map_err(err)?;
    let meta = file.metadata().map_err(err)?;
    if !meta.is_file() || meta.len() > max {
        return Err(format!("请选择小于 {} MB 的普通文件", max / 1024 / 1024));
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    file.take(max + 1).read_to_end(&mut bytes).map_err(err)?;
    if bytes.len() as u64 > max {
        return Err("文件过大".into());
    }
    Ok(bytes)
}
fn bitmap(path: &Path, max: u64) -> Res<(Vec<u8>, String)> {
    let bytes = read_small(path, max)?;
    let name = mime(&bytes)?;
    let b64 = format!("data:image/{name};base64,{}", STANDARD.encode(&bytes));
    Ok((bytes, b64))
}
fn mime(b: &[u8]) -> Res<&'static str> {
    if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        Ok("png")
    } else if b.starts_with(&[255, 216, 255]) {
        Ok("jpeg")
    } else if b.starts_with(b"RIFF") && b.get(8..12) == Some(b"WEBP") {
        Ok("webp")
    } else {
        Err("支持 PNG、JPEG 和 WebP 图片。".into())
    }
}
pub fn pick(app: &AppHandle, store: &Store, mode: &str) -> Res<Value> {
    let dialog = app.dialog().file();
    if mode == "pins" {
        let Some(files) = dialog.blocking_pick_files() else {
            return Ok(Value::Null);
        };
        let mut ids = Vec::new();
        for path in files.iter().take(300) {
            if let Some(p) = path.as_path() {
                ids.push(store.grant(p)?)
            }
        }
        return Ok(json!(ids));
    }
    let path = match mode {
        "folder" => dialog.blocking_pick_folder(),
        "json" => dialog
            .add_filter("DeskScene JSON", &["json"])
            .blocking_pick_file(),
        "image" | "icon" => dialog
            .add_filter("图片", &["png", "jpg", "jpeg", "webp"])
            .blocking_pick_file(),
        _ => return Err("未知选择类型".into()),
    };
    let Some(file) = path.and_then(|f| f.into_path().ok()) else {
        return Ok(Value::Null);
    };
    match mode {
        "folder" => Ok(
            json!({"id":store.grant(&file)?,"name":file.file_name().unwrap_or_default().to_string_lossy()}),
        ),
        "image" => {
            let bytes = read_small(&file, 16 * 1024 * 1024)?;
            Ok(json!(store.put_image(mime(&bytes)?, &bytes)?))
        }
        "icon" => Ok(json!(bitmap(&file, 4 * 1024 * 1024)?.1)),
        "json" => serde_json::from_slice(&read_small(&file, 3 * 1024 * 1024)?).map_err(err),
        _ => Err("未知类型".into()),
    }
}
pub fn get_image(store: &Store, id: &str) -> Res<String> {
    let (ext, b) = store.image(id)?;
    Ok(format!("data:image/{ext};base64,{}", STANDARD.encode(&b)))
}
pub fn save_export(app: &AppHandle, kind: &str, text: &str) -> Res<bool> {
    let (title, ext, bytes) = match kind {
        "scene" | "theme" | "plugin" => {
            let _: Value = serde_json::from_str(text).map_err(err)?;
            ("DeskScene.json", "json", text.as_bytes().to_vec())
        }
        "preview" => {
            let b = STANDARD
                .decode(
                    text.strip_prefix("data:image/png;base64,")
                        .ok_or("图片格式不正确")?,
                )
                .map_err(err)?;
            if mime(&b)? != "png" {
                return Err("仅支持 PNG".into());
            }
            ("DeskScene.png", "png", b)
        }
        _ => return Err("不支持的导出类型".into()),
    };
    if bytes.len() > 20 * 1024 * 1024 {
        return Err("文件太大".into());
    }
    let choice = app
        .dialog()
        .file()
        .set_file_name(title)
        .add_filter("DeskScene", &[ext])
        .blocking_save_file();
    let Some(path) = choice.and_then(|p| p.into_path().ok()) else {
        return Ok(false);
    };
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(ext))
    {
        return Err(format!("请保留 .{ext} 扩展名"));
    }
    let mut file = fs::File::create(&path).map_err(err)?;
    file.write_all(&bytes).map_err(err)?;
    file.sync_all().map_err(err)?;
    Ok(true)
}
pub fn initial_pins(store: &Store) -> Vec<String> {
    #[cfg(target_os = "macos")]
    let files = vec![
        "/System/Applications/Notes.app",
        "/Applications/Safari.app",
        "/System/Applications/Utilities/Terminal.app",
        "/System/Applications/Calendar.app",
        "/System/Applications/Preview.app",
        "/System/Applications/Calculator.app",
    ];
    #[cfg(windows)]
    let files = vec![
        r"C:\Windows\explorer.exe",
        r"C:\Windows\System32\notepad.exe",
        r"C:\Windows\System32\calc.exe",
        r"C:\Windows\System32\mspaint.exe",
        r"C:\Windows\System32\cmd.exe",
        r"C:\Windows\System32\SnippingTool.exe",
    ];
    #[cfg(not(any(windows, target_os = "macos")))]
    let files = Vec::<&str>::new();
    files
        .into_iter()
        .filter_map(|f| store.grant(Path::new(f)).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn enforces_a_single_child() {
        for bad in [
            "..",
            ".",
            "../..",
            "x/y",
            "/absolute",
            "hi/",
            "dir/../child",
            "./name",
            "",
        ] {
            assert!(child(Path::new("root"), bad).is_err(), "{bad}");
        }
        assert!(child(Path::new("root"), "日记 1.txt").is_ok());
    }
    #[test]
    fn types() {
        assert_eq!(kind("pdf", false), "document");
        assert_eq!(kind("app", true), "app");
        assert_eq!(kind("pdf", true), "folder")
    }
    #[test]
    fn ignores_fake_images() {
        assert!(mime(b"<svg/>").is_err());
        assert!(mime(b"xx").is_err());
    }
}
