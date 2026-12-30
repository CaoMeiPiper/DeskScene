# Shared LLVM-MinGW settings for the Windows release and integration test builds.
# Source from the repository root with x64 or arm64 as the script argument.
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/src-tauri/target}"
export CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}"
arch="${1:-x64}"
case "$arch" in
  x64)
    target=x86_64-pc-windows-gnullvm
    export CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER="${CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER:-x86_64-w64-mingw32-clang}"
    export CC_x86_64_pc_windows_gnullvm="${CC_x86_64_pc_windows_gnullvm:-x86_64-w64-mingw32-clang}"
    export AR_x86_64_pc_windows_gnullvm="${AR_x86_64_pc_windows_gnullvm:-x86_64-w64-mingw32-ar}"
    ;;
  arm64)
    target=aarch64-pc-windows-gnullvm
    export CARGO_TARGET_AARCH64_PC_WINDOWS_GNULLVM_LINKER="${CARGO_TARGET_AARCH64_PC_WINDOWS_GNULLVM_LINKER:-aarch64-w64-mingw32-clang}"
    export CC_aarch64_pc_windows_gnullvm="${CC_aarch64_pc_windows_gnullvm:-aarch64-w64-mingw32-clang}"
    export AR_aarch64_pc_windows_gnullvm="${AR_aarch64_pc_windows_gnullvm:-aarch64-w64-mingw32-ar}"
    ;;
  *) echo 'Select x64 or arm64.' >&2; exit 2 ;;
esac
