# NU8 (Bonsai): blockers, gotchas, workarounds

Early integration branch for NU8. Every dependency pin is expected to change
before mainnet, so nothing here is final.

## Blockers

- **PQ spend.** The published wallet crates
  (`0.2.0-rc.1`) carry the PQ code; the wallet has not wired it up yet.
- **Hardware wallets.** Blocked until upstream firmware releases: Trezor
  rejects v6 transactions by version (the NU8 branch id itself is accepted);
  Ledger and Keystone reject v5 and v6 at NU8. Verdicts from source, untested
  on devices.
- **PQ receive.** Needs a lightwalletd extension upstream doesn't have
  (`pqTransparentSupport`, `GetTaddressTransactions` on `tu`).
- **Mainnet PQ.** The PQ derivation is provisional, and the wallet needs its
  own mainnet-PQ refusal; Zakura only refuses in bulk export.

## Dependency line

crates.io since 2026-12-14: crypto `7.0.0-rc.1`, `zakura-zcash-script`
`0.0.4-rc.1`, `zakura-pczt`/`zakura-client-backend` `0.2.0-rc.1` — the same
set wallet-libraries main resolves. It carries mainnet 3,685,000, testnet
4,726,000 and expiry delta 120.

Plain `7.0.0` (published the same day) doesn't resolve yet:
`zakura-transparent` 7.0.0 pins `zpq-blake2-160 =0.4.0`, while
`zakura-pq-keys` 0.2.0-rc.1 (pinned exactly by `zakura-client-backend`) pins
`=0.4.0-rc.3`. Move to 7.0.0 with the first wallet release built against it.

At every bump, re-verify both NU8 heights, `NU8_DEFAULT_TX_EXPIRY_DELTA` and
the ZIP 318 expiry grid (`packages/zcore/UPGRADING.md`).

## Gotchas

- The wallet crates compile only against the exact crypto line they name, and
  published crates lag Zakura's source: the three move as one unit.
- The NU8 default expiry delta moved between releases (150 → 120); re-check
  it and the ZIP 318 expiry grid at every bump. Addresses with an expiry
  are rejected in proposals.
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
  not hardcoded (`apps/app/src/lib/wallet/chain/blockTime.ts`). Live testing
  runs on public testnet over gRPC `https://testnet.fastz.cash:443`
  (fallback `https://use.testnet.fastz.cash:443`); faucet
  `https://faucet.testnet.valargroup.dev` (0.125 TAZ/day), no public
  JSON-RPC, fresh wallet.
- Compact blocks carry no PQ data; detection is a separate query by PQ
  address.
- PQ envelope features pull in system randomness, which wasm lacks: keep
  default features off unless PQ features are deliberate.
- `source-hash.mjs` hashes every git-tracked file, so stage patch deletions
  before `build.sh`.
