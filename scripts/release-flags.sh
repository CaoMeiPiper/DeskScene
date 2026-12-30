# Avoid embedding the local account and dependency paths in Rust panic messages.
# Cargo uses an ASCII unit separator so a checkout path may contain spaces.
if [ -z "${RUSTFLAGS:-}" ] && [ -z "${CARGO_ENCODED_RUSTFLAGS:-}" ]; then
  export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo"$'\x1f'"--remap-path-prefix=$PWD=/deskscene"
fi
