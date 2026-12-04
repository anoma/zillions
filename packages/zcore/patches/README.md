# Patched crates

`../patch-crates.sh` unpacks `zakura-address` 5.4.0, `zakura-keys` 5.4.0,
`zakura-pasta-curves` 5.4.0 and `zakura-bls12-381` 5.4.0 from crates.io into
`../patched/`, checks them against `SHA256SUMS` (the same checksums
Cargo.lock had for them), and applies the patch named after each.
`[patch.crates-io]` in `../Cargo.toml` points there.

## `zakura-address` and `zakura-keys`: transparent-only unified containers

ZIP 316 requires a Unified Address and the viewing keys that name one to
carry a shielded item, and Zakura enforces it at every level: construction
and decode in `zakura-address` (`ParseError::OnlyTransparent`), address
requests in `zakura-keys` (`ReceiverRequirements::unsafe_new` panics,
`UnifiedAddress::from_receivers` refuses). The zillions wallet models
transparent-only hardware accounts — a Trezor's — as exactly such containers:
a viewing key holding the account's P2pkh key alone (`uvf1…`, ZIP 316
Revision 2's UFVK encoding), whose default Unified Address carries the
transparent receiver alone (`tu1…`, Revision 2's transparent-including HRP).
Both live in the Keychain, are shown and spent from there, and are never
shared with another wallet, so the patches

- add a `SealedContainer::ONLY_TRANSPARENT_OK` flag to `zakura-address`
  (default `false`, as before) that `Ufvk` and Unified Address set, and the
  `TRANSPARENT_ONLY_HRP`s those two encode with and decode from — Revision
  2's `uvf` and `tu`, per upstream `zcash_address` 0.14, where the revision
  system they mirror comes from. A transparent-only container under a
  Revision 0 HRP (`u1…`, `uview1…`) still fails to decode. This leaves `Uivk`
  and every other invariant (typecode order, duplicates, P2pkh-with-P2sh) as
  strict as they were; and
- let `zakura-keys` build the transparent-only request (`unsafe_new` trusts
  its caller, as its name always said) and hand back the address
  `from_receivers` makes.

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
