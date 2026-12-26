#!/bin/sh
# Builds the solver core for the browser and stores it in src/wasm, with a hash of the sources it came from.
set -eu
cd "$(dirname "$0")"
cargo build --release --lib --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir ../src/wasm target/wasm32-unknown-unknown/release/optics_core.wasm
cat Cargo.toml Cargo.lock $(ls src/*.rs src/sim/*.rs | LC_ALL=C sort) | shasum -a 256 | cut -d' ' -f1 > ../src/wasm/source.sha256
