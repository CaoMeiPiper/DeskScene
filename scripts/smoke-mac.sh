#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export DESKSCENE_SMOKE_DIR="${DESKSCENE_SMOKE_DIR:-$PWD/.smoke}"
mkdir -p "$DESKSCENE_SMOKE_DIR"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/src-tauri/target}"
export VITE_SMOKE=yes
npm run tauri -- build --ci --no-sign --bundles app --features smoke --config '{"identifier":"studio.deskscene.smoke","productName":"DeskScene QA"}'
APP="$CARGO_TARGET_DIR/release/bundle/macos/DeskScene QA.app"
codesign --force --sign - --timestamp=none "$APP"
"$APP/Contents/MacOS/deskscene" 2>&1 | tee "$DESKSCENE_SMOKE_DIR/run.log"
grep -q 'SMOKE main PASS' "$DESKSCENE_SMOKE_DIR/run.log"
! grep -q 'FAIL' "$DESKSCENE_SMOKE_DIR/run.log"
