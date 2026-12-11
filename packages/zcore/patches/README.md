# Patched crates

`../patch-crates.sh` unpacks `zakura-pasta-curves` 7.0.0-alpha.2 and
`zakura-bls12-381` 7.0.0-alpha.2 from crates.io into `../patched/`, checks them
against `SHA256SUMS` (the same checksums Cargo.lock had for them), and applies
the patch named after each. `[patch.crates-io]` in `../Cargo.toml` points
there. Prerelease crate versions can't go through the script (its `${crate%-*}`
name parse breaks on `7.0.0-alpha.2`), so they are unpacked by hand: same
steps, manual.

Former patches, dropped at the NU8 bump (2026-12-11) because ZIP 316 Revision 2
made them native in `zakura-address`/`zakura-keys` 7.0.0-alpha.2:
transparent-only unified containers. The zillions wallet models transparent-only
hardware accounts — a Trezor's — as viewing keys holding the account's P2pkh
key alone (`uvf1…`), whose default Unified Address carries the transparent
receiver alone (`tu1…`); both now encode at Revision 2 without help, and
`ReceiverRequirements::TRANSPARENT_ONLY` is public.

## `mac`: no wide multiply on wasm

Each patch changes one function: `mac` (multiply-accumulate, the core of every
field multiplication) builds its 64×64→128-bit product from four 32-bit
multiplications instead of a `u128` one. wasm has no wide multiply, so a
`u128` product becomes a call to the compiler runtime's `__multi3`, which took
46% of trial-decryption time when this patch was introduced against the
upstream `pasta_curves` and `bls12_381` crates the Zakura crates fork.
`zakura-pasta-curves` is Orchard and Ironwood's field, `zakura-bls12-381`'s
scalar is Sapling's. The change applies on every target, so `cargo test`
covers it natively too.

## Benchmark

`bench/` times `mac` on its own (the `u128` version against the new one) and a
field multiplication from each crate, in wasm, crates.io → patched:

```sh
bench/build.sh && node bench/bench.mjs
```

On an M1 (Node 24), against the upstream crates the Zakura crates fork: `mac`
−28%; pasta `Fp` and `Fq` and bls12_381 `Scalar` multiplication −33%.

To run it on GitHub's x86-64 Linux and Windows runners (and optionally macOS),
start the `field-bench` workflow from the Actions tab.

## Leaving

The goal is the same change upstream, behind `cfg(target_arch = "wasm32")`:
the Zakura forks track `zcash/pasta_curves` and `zkcrypto/bls12_381`. Wherever
the change lands first, delete this directory, `../patch-crates.sh`, the
`[patch.crates-io]` section and `.github/workflows/field-bench.yml`, and bump
the crates.
