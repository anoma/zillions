# NU8 (Bonsai): blockers, gotchas, workarounds

Early integration branch for NU8. Every dependency pin is expected to change
before mainnet, so nothing here is final.

## Blockers

- **Testnet sends.** `zakura-pczt` 0.2.0-alpha.1 pins the crypto crates at
  `7.0.0-alpha.2`, which has no NU8 activation height (`Nu8 => None` on both
  networks), so `BranchId::for_height` returns Nu7 at any Bonsai-testnet
  height and nodes reject the transaction. Ongoing effort: re-pin the family
  as matching alphas land — alpha.6 is the first with the 4,726,000 testnet
  height, and it needs a `zakura-pczt` built against it.
- **PQ spend.** No published `zakura-pczt` compiles against the crypto alphas
  that carry the current PQ code. Re-pin when Zakura releases matching crates.
- **Hardware wallets.** Blocked until upstream firmware releases: Trezor
  rejects v6 transactions by version (the NU8 branch id itself is accepted);
  Ledger and Keystone reject v5 and v6 at NU8. Verdicts from source, untested
  on devices.
- **PQ receive.** Needs a lightwalletd extension upstream doesn't have
  (`pqTransparentSupport`, `GetTaddressTransactions` on `tu`).
- **Mainnet PQ.** No mainnet NU8 height exists yet and the PQ derivation is
  provisional. The wallet needs its own mainnet-PQ refusal; Zakura only
  refuses in bulk export.

## Gotchas

- `zakura-pczt`/`zakura-client-backend` 0.2.0-alpha.1 require the crypto
  crates at exactly `7.0.0-alpha.2`; newer crypto alphas don't compile with
  them. The three move as one unit, and published crates lag Zakura's source.
- The NU8 default expiry delta moved between alphas (150 → 120); re-check it
  and the ZIP 318 expiry grid at every re-pin. Addresses with an expiry are
  rejected in proposals.
- The PQ envelope wire format moved (v3 → v4) between Zakura source trees:
  app and keychain must run the same build.
- PQ typecode `0x04` is not assigned through the ZIP process, so PQ addresses
  issued now may not be durable. Testnet and regtest share PQ keys.
- The PQ viewing key exposes no receiver accessor; the wallet tracks PQ
  receivers itself. A seed restore stops at the first unused PQ key index, so
  the wallet must record how far it issued, and count signatures per key (no
  library does: 2^21 regular / 2^28 custody).
- v5 and v6 stay valid at NU8; only the branch id changes (`0x42E13092`). v5
  must remain supported throughout.
- PQ transactions need v7 (NU8 only) and a separate PCZT envelope: no
  Sapling/Orchard bundles, zero lock time, and the full funding transactions
  attached. The signing callback gives a digest and no key origin, so the
  keychain maps public keys back to its own records.
- From NU8, a transaction with Sapling outputs may spend only Sapling funds:
  shield-to-Sapling stops, reported as `SaplingOutputWithExternalInput`.
- A PQ input is ~7.9 kB and costs at least 10,000 zats. PQ change is paid
  back to the just-spent key, spending its signature budget again and linking
  the two transactions.
- Bonsai testnet resets: read activation heights live (`getblockchaininfo`),
  not hardcoded (`apps/app/src/lib/wallet/chain/blockTime.ts`).
- Compact blocks carry no PQ data; detection is a separate query by PQ
  address.
- PQ envelope features pull in system randomness, which wasm lacks: keep
  default features off unless PQ features are deliberate.
- `patch-crates.sh` can't fetch prerelease versions (its `${crate%-*}` name
  parse breaks on `7.0.0-alpha.2`); unpack those by hand. `source-hash.mjs`
  hashes every git-tracked file, so stage patch deletions before `build.sh`.
  The two `mac` wasm performance patches still apply on alpha.2, same lines.
