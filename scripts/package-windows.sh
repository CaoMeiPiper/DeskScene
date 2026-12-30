#!/bin/bash
# Cross-package from macOS using LLVM-MinGW and Rust gnullvm targets.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/windows-target.sh
version=$(node -p 'require("./package.json").version')
out="${DESKSCENE_RELEASE_DIR:-$PWD/release}"
mkdir -p "$out"
out=$(cd "$out" && pwd)
archive="DeskScene-$version-windows-$arch"
root=$(mktemp -d "$out/.win-XXXXXX")
stage="$root/DeskScene"
mkdir -p "$stage"
unset VITE_SMOKE
source scripts/release-flags.sh
npm run build
(cd src-tauri && cargo build --locked --release --features custom-protocol --target "$target")
cp "$CARGO_TARGET_DIR/$target/release/deskscene.exe" "$stage/DeskScene.exe"
wv=$(awk '/name = "webview2-com-sys"/ {getline; gsub(/"/,"",$3);print $3;exit}' src-tauri/Cargo.lock)
cp "$CARGO_HOME"/registry/src/*/webview2-com-sys-"$wv"/"$arch"/WebView2Loader.dll "$stage/"
cp LICENSE "$stage/LICENSE.txt"
cp docs/windows.txt "$stage/ReadMe.txt"
cp docs/{THIRD_PARTY_NOTICES,WebView2-LICENSE}.txt "$stage/"
makensis -V3 -DARCH="$arch" -DVERSION="$version" -DSTAGE="$stage" -DOUTPUT="$out/$archive-setup.exe" scripts/windows-installer.nsi
(cd "$root" && /usr/bin/zip -q -X -r "$out/$archive-portable.zip" DeskScene)
unzip -tq "$out/$archive-portable.zip"
python3 scripts/verify-windows.py "$out/$archive-setup.exe" "$out/$archive-portable.zip" "$arch"
file "$stage"/{DeskScene.exe,WebView2Loader.dll} "$out/$archive-setup.exe"
printf 'Windows packages in %s\n' "$out"
