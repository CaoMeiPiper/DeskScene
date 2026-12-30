#!/bin/bash
# Local ad-hoc package. Distribute with your own Developer ID and Apple notarization for public releases.
set -euo pipefail
cd "$(dirname "$0")/.."
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/src-tauri/target}"
version=$(node -p 'require("./package.json").version')
out="${DESKSCENE_RELEASE_DIR:-$PWD/release}"
mkdir -p "$out"
out=$(cd "$out" && pwd)
root=$(mktemp -d "$out/.mac-XXXXXX")
name="DeskScene-$version-macos-universal"
stage="$root/DeskScene"
mkdir -p "$stage"
unset VITE_SMOKE
source scripts/release-flags.sh
npm run tauri -- build --ci --target universal-apple-darwin --no-sign --bundles app
app="$stage/DeskScene.app"
ditto "$CARGO_TARGET_DIR/universal-apple-darwin/release/bundle/macos/DeskScene.app" "$app"
cp LICENSE "$app/Contents/Resources/LICENSE.txt"
cp docs/THIRD_PARTY_NOTICES.txt "$app/Contents/Resources"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict --verbose=2 "$app"
lipo "$app/Contents/MacOS/deskscene" -verify_arch arm64 x86_64
if grep -aFq "$HOME/" "$app/Contents/MacOS/deskscene"; then
  echo "A local build path remains in the binary." >&2
  exit 1
fi
plutil -lint "$app/Contents/Info.plist"
ln -s /Applications "$stage/Applications"
cp docs/macos.txt "$stage/使用说明.txt"
hdiutil create -volname "DeskScene" -srcfolder "$stage" -fs HFS+ -format UDZO -ov "$out/$name.dmg"
hdiutil verify "$out/$name.dmg"
printf 'macOS package in %s\n' "$out"
