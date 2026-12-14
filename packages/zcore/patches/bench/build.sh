#!/usr/bin/env bash
# Builds out/stock.wasm against the crates.io curve crates and out/patched.wasm
# against ../../patched/.
set -euo pipefail
cd "$(dirname "$0")"

../../patch-crates.sh
mkdir -p out
wasm=target/wasm32-unknown-unknown/release/field_bench.wasm

cargo build -q --release --target wasm32-unknown-unknown
cp "$wasm" out/stock.wasm

cargo build -q --release --target wasm32-unknown-unknown \
    --config 'patch.crates-io.zakura-pasta-curves.path="../../patched/zakura-pasta-curves-7.0.0-rc.1"' \
    --config 'patch.crates-io.zakura-bls12-381.path="../../patched/zakura-bls12-381-7.0.0-rc.1"'
cp "$wasm" out/patched.wasm
