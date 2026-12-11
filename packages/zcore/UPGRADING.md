# Upgrading the Zcash stack

zcore keeps Zcash's cryptography and wallet policy in the upstream code: it
calls the Zakura crate family — forks of the librustzcash crates, published to
crates.io as `zakura-*` — rather than re-implementing it. A few pieces are
ported or mirrored because upstream's versions need its storage; each is
listed below with the source it follows. A bump isn't done until every item
has been re-compared.

Trust: Zakura is the only implementation zcore runs. Proofs are verified with
Zakura's verifying keys and nothing else; no independent implementation
cross-checks the result. If Zakura's cryptography or consensus rules were
wrong, nothing in this repo would catch it — the upstream librustzcash crates
are the reference to re-read against, but they never execute.

Current line: `zakura-client-backend` 0.2.0-alpha.1 (fork of
`zcash_client_backend` 0.25.0), `zakura-primitives` 7.0.0-alpha.2
(`zcash_primitives` 0.31), `zakura-keys` 7.0.0-alpha.2 (`zcash_keys` 0.17),
`zakura-protocol` 7.0.0-alpha.2 (`zcash_protocol` 0.11),
`zakura-transparent` 7.0.0-alpha.2 (`zcash_transparent` 0.11),
`zakura-orchard` 7.0.0-alpha.2 (`orchard` 0.16), `zakura-sapling-crypto`
7.0.0-alpha.2 (`sapling-crypto` 0.9), `zakura-pczt` 0.2.0-alpha.1 (`pczt`
0.10), `zakura-address` 7.0.0-alpha.2 (`zcash_address` 0.14),
`incrementalmerkletree` 0.8, `zip32` 0.2. Mirrored storage:
`zcash_client_sqlite` 0.23.

## 1. Bump together

Move the whole family to one release line at once; mixed lines don't compile
or, worse, disagree on consensus rules. Rust version: `rust-version` in
`Cargo.toml`.

`zakura-pczt` and `zakura-client-backend` pin the crypto crates they were
built against exactly (the 0.2.0-alpha.1 pair requires `7.0.0-alpha.2`), so
those three move as one unit and the crypto crates cannot lead them: a newer
crypto alpha does not compile with an older `zakura-pczt`. Re-pin the whole
unit when crates.io has a consistent triple (tracked in `NU8.md`).

If the family moves to new `zakura-pasta-curves` or `zakura-bls12-381`
versions, the patches in `patches/` stop applying (Cargo only warns that a
patch is unused): redo them for the new versions, or drop them if the crates
have the change (`patches/README.md`). Note `patch-crates.sh` cannot fetch
prerelease versions — its `${crate%-*}` name parse breaks on version strings
like `7.0.0-alpha.2` — so unpack prerelease crates by hand. And stage or
commit deletions of patch files before `build.sh`: `source-hash.mjs` hashes
every git-tracked file and fails with `ENOENT` on a deleted-but-unstaged one.

## 2. Re-compare what zcore ports or mirrors

| zcore                       | follows                                                                         | what to check                                                                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `send.rs` `propose`         | backend `propose_transfer`; crossing from 0.25.0 `wallet.rs` lines 777–950      | the migration-only crossing attempt and its fallback, transaction size limits (upstream's `check_transaction_size` is gone from Zakura), anything new before or after input selection |
| `send.rs` `propose_shield`  | backend `propose_shielding`                                                     | threshold, coinbase filter, size check                                                                                                                                                |
| `send.rs` `max_amount`      | backend `input_selection.rs` `propose_send_max` (crate-private)                 | switch to it once public; until then the binary search and its dust-gap step                                                                                                          |
| `build.rs` `pczt`           | backend `build_proposed_transaction` and `create_pczt_from_proposal`            | bundle padding, ZIP 318 expiry, outgoing viewing key policy, change per pool (Orchard's post-NU6.3 change rule), ZIP 32 / BIP 44 paths, user addresses                                |
| `wallet.rs` (`InputSource`) | sqlite `lib.rs` `impl InputSource`, `wallet/common.rs`, `wallet/transparent.rs` | new or changed trait methods; dust, ordering and confirmation rules (pinned by `wallet.rs` tests)                                                                                     |
| `roles.rs` `sign`           | `pczt` signer / verifier                                                        | Sapling proof generation key per key scope, any new pool                                                                                                                              |

## 3. For a network upgrade

- New pools or note plaintext versions: decryption domains (`lib.rs`), the
  spendable-note encoding (`notes.rs`), tree hashing (`witness.rs`), signing
  (`roles.rs`), and the app's pool list.
- Consensus branch for parsing (`transparent_tx.rs`) and building.
- Fee rules (ZIP 317) and ZIP 318 parameters: nothing to change if upstream
  carries them, but check the shielding threshold still makes sense.
- Block limits the planner must respect that upstream doesn't check:
  `check_block_limits` in `send.rs`.
- A new block time or a height with one: `chain/blockTime.ts` in the app, and
  anything counted in blocks that stands for a time (`docs/design/migration.md`).
- The NU8 bump (2026-12-11; `NU8.md` at the repo root has the detail): the
  branch id is `Nu8` (`0x42E13092`) while v5/v6 stay valid, so
  parsing and building need the right branch id, not a new format. The alpha
  line's activation heights lag the network — `7.0.0-alpha.2` knows `Nu8` but
  has no activation height for either network, so `BranchId::for_height` keeps
  returning `Nu7` until the re-pin at alpha.6+. The default expiry delta moved
  mid-line (`150` in alpha.2, `120` in the alpha.8 source) — re-check the ZIP
  318 expiry grid (`crosses_on_the_nu7_grid` in `build.rs`) at every re-pin.
  From NU8, a transaction with Sapling outputs may spend only Sapling funds:
  shield-to-Sapling stops, and the backend reports it as
  `SaplingOutputWithExternalInput`.

## 4. Verify

```sh
cargo test --release            # includes end-to-end proofs for every pool
cargo audit                     # CI also runs it daily
./test-ziziphus.sh              # live ziziphus data against the chain
./build.sh                      # then smoke-test /send (plan, Max) and /shield
```

`test-ziziphus.sh` runs the ignored `real_ziziphus` test (see `witness.rs`)
on the dev indexer's Sapling tree and lightwalletd's; `INDEXER_URL` and
`GRPC_URL` point it elsewhere.
