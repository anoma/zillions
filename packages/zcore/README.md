# @zillions/zcore

A Zcash wallet core in Rust, compiled to WebAssembly for the browser. It
covers keys and addresses, finding a wallet's notes, planning and building
transactions as PCZTs, signing, and proving, for transparent, Sapling,
Orchard and Ironwood (NU6.3).

It's stateless: no database, no network, no sync loop. The caller fetches
chain data, keeps the wallet's state, and passes in what each call needs.
Cryptography and wallet policy (note selection, fees, change) come from
librustzcash rather than being re-implemented; see
[UPGRADING.md](UPGRADING.md).

## Use

`pkg/` isn't committed: build it with `./build.sh` (see [Build](#build)) before
using the package. What ships is CI's build, not yours.

```ts
import init, { derive_account, fresh_address } from "@zillions/zcore";

await init(); // once, before any other call

const { ufvk } = derive_account("main", seed, 0);
const address = fresh_address("main", ufvk);
```

- `network` is `"main"` or `"test"`.
- `pool` is `"sapling"`, `"orchard"` or `"ironwood"`.
- Amounts are zatoshis.
- Bad input throws a JS `Error`.

The full signatures and return shapes are in [`pkg/zcore.d.ts`](pkg/zcore.d.ts).

## API

**Keys and addresses**

| Function             | Does                                                               |
| -------------------- | ------------------------------------------------------------------ |
| `derive_account`     | A seed's ZIP 32 account: viewing key and addresses                 |
| `seed_fingerprint`   | Names a seed without revealing it                                  |
| `spending_keys`      | An account's Orchard and Sapling spending keys                     |
| `fresh_address`      | A new shielded address, unlinkable to the account's others         |
| `derive_transparent` | A range of transparent addresses on the external or internal chain |
| `gap_limits`         | Unused addresses in a row that end each chain (upstream's)         |
| `address_kind`       | Whether a payment to an address lands shielded or transparent      |

**Finding notes**

| Function            | Does                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `try_decrypt`       | Trial-decrypts one chunk of compact ciphertexts (2¹⁴ notes per chunk), skipping notes an earlier read tried while they are unchanged |
| `try_decrypt_full`  | Reads a chunk in full: memos and the wallet's sends                                                                                  |
| `parse_transaction` | A raw transaction's transparent side and the nullifiers it spends                                                                    |
| `script_address`    | The address a transparent output's script pays                                                                                       |

**Sending**, in the order a send runs:

| Function                                       | Does                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `plan_send`, `plan_shield`, `plan_preparation` | Picks the notes and coins, change and fee; returns the plan encoded too                           |
| `max_send`                                     | The most a send can pay after fees                                                                |
| `plan_migration`                               | ZIP 318's plan for moving Orchard to Ironwood with privacy                                        |
| `proposal_pczt`                                | Builds the unsigned PCZT of an encoded plan exactly; needs each spent pool's note commitment tree |
| `pczt_summary`                                 | What a PCZT moves, to show before signing                                                         |
| `sign_pczt`                                    | Signs with the seed: run it wherever the seed lives                                               |
| `pczt_ledger_transaction`                      | The PCZT as the Ledger signer kit's `signPcztTransaction` takes it                                |
| `apply_ledger_signatures`                      | Puts a Ledger's spend authorizations into the PCZT, checking each                                 |
| `needs_sapling_params`                         | Whether proving needs the Sapling parameters (~51 MB)                                             |
| `prove_pczt`                                   | Proves the signed PCZT and returns the raw transaction to broadcast                               |

Proving takes seconds; run `prove_pczt` in a Web Worker. The Sapling
parameters ship in [`@zillions/sapling-params`](../sapling-params/README.md).

Chunk and tree inputs are the indexer's raw responses (`/ciphertexts`,
`/memos`, `/outgoing`, the tree tip and frozen tree chunks),
passed through unchanged.

## Build

You'll need [rustup](https://rustup.rs) and a clang that targets wasm32. On
macOS, Apple's clang can't target wasm32; `brew install llvm` and the script
picks it up.

```bash
./build.sh
```

This builds `pkg/`. Run it once after cloning and again after any zcore change.

`pkg/mt/` is a second build with the `threads` feature: Halo2 and Groth16
proofs on a pool of workers sharing one memory. It needs a cross-origin
isolated page, so only the Keychain's prover on Chrome loads it; Firefox and
the app use `pkg/`. Shared memory means rebuilding the standard library with
atomics (`-Z build-std`), which the pinned stable toolchain does under
`RUSTC_BOOTSTRAP=1`.

Orchard and Ironwood proofs come from [Zakura](https://zakura.com)'s Halo2
prover (`zakura-orchard`, `zakura-pczt`), about 3× faster in wasm than Zcash
`orchard`'s. Only the proof step uses it: the PCZT crosses to Zakura's types as
bytes and back, and Zcash `orchard`'s verifying key checks every proof before
the transaction is extracted.

Every tool is pinned: Rust in `rust-toolchain.toml`, and in `build.sh` the
`wasm-bindgen` CLI (to `Cargo.lock`'s version) and binaryen's `wasm-opt` (with
its SHA-256). `build.sh` installs the last two into `.tools/` on first run.
CI builds with the same script (`.github/workflows/build-wasm.yml`), and
Netlify and the keychain release ship CI's build
(`scripts/fetch-zcore.mjs`, [docs/design/wasm-ci-build.md](../../docs/design/wasm-ci-build.md)).

The build first runs `./patch-crates.sh`, which unpacks two patched curve crates
into `patched/` (see [patches/README.md](patches/README.md)). Cargo needs them,
so run it once on a fresh checkout before any other `cargo` command, including
rust-analyzer's.

## Test

```bash
cargo test --release
```

This includes end-to-end proofs for every pool. `./test-ziziphus.sh` also
checks a live indexer's Sapling tree against the chain's.

## License

GPL-3.0-or-later, see [LICENSE](../../LICENSE).
