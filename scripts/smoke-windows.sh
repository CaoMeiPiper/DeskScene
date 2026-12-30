#!/bin/bash
# Cross-build the native Windows test runner on macOS. Never deploy this as the product.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/windows-target.sh
source scripts/release-flags.sh
suites=0
for suite in "${VITE_MATRIX_QA:-}" "${VITE_RECOVERY_QA:-}" "${VITE_PERF_QA:-}" "${VITE_STARTUP_QA:-}"; do
  if [[ "$suite" == yes ]]; then suites=$((suites + 1)); fi
done
if [[ "${VITE_IDLE_QA:-}" == yes && "${VITE_STRESS_QA:-}" == yes ]]; then
  echo 'Select one performance scenario.' >&2
  exit 2
fi
if [[ "${VITE_IDLE_QA:-}" == yes || "${VITE_STRESS_QA:-}" == yes ]] && [[ "${VITE_PERF_QA:-}" != yes ]]; then
  echo 'Select VITE_PERF_QA=yes for a performance scenario.' >&2
  exit 2
fi
if [[ "${VITE_GLASS_QA:-}" == yes && "${VITE_MATRIX_QA:-}" != yes ]]; then
  echo 'The visual comparison requires VITE_MATRIX_QA=yes.' >&2
  exit 2
fi
if (( suites > 1 )); then
  echo 'Select one isolated suite per test build.' >&2
  exit 2
fi
export VITE_SMOKE=yes
export TAURI_CONFIG='{"identifier":"studio.deskscene.smoke","productName":"DeskScene QA"}'
npm run build
(cd src-tauri && cargo build --locked --release --features smoke,custom-protocol --target "$target")
dir="${DESKSCENE_QA_DIR:-$PWD/.smoke}"
mkdir -p "$dir"
stage=$(mktemp -d "$dir/Windows-$arch-XXXXXX")
wv=$(awk '/name = "webview2-com-sys"/ {getline; gsub(/"/,"",$3);print $3;exit}' src-tauri/Cargo.lock)
cp "$CARGO_TARGET_DIR/$target/release/deskscene.exe" "$stage/probe.exe"
cp "$CARGO_HOME"/registry/src/*/webview2-com-sys-"$wv"/"$arch"/WebView2Loader.dll "$stage/"
cp docs/{THIRD_PARTY_NOTICES,WebView2-LICENSE}.txt LICENSE "$stage/"
(cd "$stage" && shasum -a 256 probe.exe WebView2Loader.dll)
printf 'Isolated Windows test build in %s\n' "$stage"
