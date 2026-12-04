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

Current line: `zakura-client-backend` 0.1.0-rc9.8 (fork of
`zcash_client_backend` 0.25.0), `zakura-primitives` 5.4.0 (`zcash_primitives`
0.31), `zakura-keys` 5.4.0 (`zcash_keys` 0.17), `zakura-protocol` 5.4.0
(`zcash_protocol` 0.11), `zakura-transparent` 5.4.0 (`zcash_transparent`
0.11), `zakura-orchard` 5.4.0 (`orchard` 0.16), `zakura-sapling-crypto` 5.4.0
(`sapling-crypto` 0.9), `zakura-pczt` 0.1.0-rc9.1 (`pczt` 0.10),
`zakura-address` 5.4.0 (`zcash_address` 0.14), `incrementalmerkletree` 0.8,
`zip32` 0.2. Mirrored storage: `zcash_client_sqlite` 0.23.

## 1. Bump together

Move the whole family to one release line at once; mixed lines don't compile
or, worse, disagree on consensus rules. Rust version: `rust-version` in
`Cargo.toml`.

If the family moves to new `zakura-pasta-curves` or `zakura-bls12-381`
versions, the patches in `patches/` stop applying (Cargo only warns that a
patch is unused): redo them for the new versions, or drop them if the crates
have the change (`patches/README.md`).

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
