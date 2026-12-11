#!/usr/bin/env bash
# Builds out/stock.wasm against the unpatched common sources at the revision
# pinned in ../../Cargo.toml, and out/patched.wasm against the mac-patched
# copies in ../../../../nu8-vendor/common-mac/ (see ../README.md).
set -euo pipefail
cd "$(dirname "$0")"

../../patch-crates.sh
mkdir -p out
wasm=target/wasm32-unknown-unknown/release/field_bench.wasm
rev=$(grep -m1 -o 'rev = "[0-9a-f]*"' ../../Cargo.toml | sed 's/rev = //;s/"//g')

cargo build -q --release --target wasm32-unknown-unknown \
    --config "patch.crates-io.zakura-pasta-curves.git=\"https://github.com/zakura-core/common.git\"" \
    --config "patch.crates-io.zakura-pasta-curves.rev=\"$rev\"" \
    --config "patch.crates-io.zakura-bls12-381.git=\"https://github.com/zakura-core/common.git\"" \
    --config "patch.crates-io.zakura-bls12-381.rev=\"$rev\""
cp "$wasm" out/stock.wasm

cargo build -q --release --target wasm32-unknown-unknown \
    --config 'patch.crates-io.zakura-pasta-curves.path="../../../../nu8-vendor/common-mac/crates/pasta_curves"' \
    --config 'patch.crates-io.zakura-bls12-381.path="../../../../nu8-vendor/common-mac/crates/bls12_381"'
cp "$wasm" out/patched.wasm
