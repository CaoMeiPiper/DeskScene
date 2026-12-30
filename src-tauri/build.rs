fn main() {
    println!("cargo:rerun-if-changed=native/bridge.h");
    let os = std::env::var("CARGO_CFG_TARGET_OS").unwrap();
    let mut native = cc::Build::new();
    if std::env::var_os("CARGO_FEATURE_SMOKE").is_some() {
        native.define("DESKSCENE_SMOKE", None);
    }
    if os == "macos" {
        println!("cargo:rerun-if-changed=native/mac.m");
        native
            .file("native/mac.m")
            .flag("-fobjc-arc")
            .flag("-Wno-deprecated-declarations")
            .compile("desk_native");
        for fw in [
            "Cocoa",
            "ApplicationServices",
            "CoreGraphics",
            "ServiceManagement",
        ] {
            println!("cargo:rustc-link-lib=framework={fw}");
        }
    }
    if os == "windows" {
        println!("cargo:rerun-if-changed=native/windows.c");
        native
            .file("native/windows.c")
            .define("UNICODE", None)
            .define("_UNICODE", None)
            .compile("desk_native");
        for lib in [
            "advapi32", "ole32", "oleaut32", "uuid", "user32", "shell32", "gdi32", "dwmapi",
            "shlwapi",
        ] {
            println!("cargo:rustc-link-lib={lib}");
        }
    }
    tauri_build::build()
}
