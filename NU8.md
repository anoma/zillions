# NU8 (Bonsai): blockers, gotchas, workarounds

Early integration branch for NU8. Every dependency pin is expected to change
before mainnet, so nothing here is final.

## Blockers

- **Mainnet sends.** The re-pin below carries mainnet's NU8 height
  (3,685,000), but the pairing — wallet-libraries `baf6b11f` over common
  `910a1267` — exists only in this repo: upstream wallet-libraries still pins
  a common without the height. Re-pin to whatever Zakura publishes next.
- **PQ spend.** No published `zakura-pczt` compiles against the crypto
  releases that carry the current PQ code. Re-pin when Zakura releases
  matching crates.
- **Hardware wallets.** Blocked until upstream firmware releases: Trezor
  rejects v6 transactions by version (the NU8 branch id itself is accepted);
  Ledger and Keystone reject v5 and v6 at NU8. Verdicts from source, untested
  on devices.
- **PQ receive.** Needs a lightwalletd extension upstream doesn't have
  (`pqTransparentSupport`, `GetTaddressTransactions` on `tu`).
- **Mainnet PQ.** The PQ derivation is provisional, and the wallet needs its
  own mainnet-PQ refusal; Zakura only refuses in bulk export.

## The re-pin of 2026-12-14 (git sources + patched wallet-libraries)

No published pairing works: crates.io crypto `7.0.0-rc.1` has both NU8
heights, but `zakura-pczt`/`zakura-client-backend` 0.2.0-alpha.1 compile only
against crypto `7.0.0-alpha.2`, which has none; the team's suggested git
pairing (common `c5019da0` + wallet-libraries `03ec5e85`) has the testnet
height but `Nu8 => None` on mainnet; and wallet-libraries main (`baf6b11f`)
still pins a common (`2f2ab0f3`) without the mainnet height. So the wallet
builds against common `910a1267` — the first cut declaring `7.0.0`, with
mainnet 3,685,000, testnet 4,726,000, expiry delta 120 — and checks out
wallet-libraries `baf6b11f` with its common pins patched onto it.

### Steps taken, in order

1. Cloned `zakura-core/common` and `zakura-core/wallet-libraries`, compared
   every candidate ref for the NU8 heights, and picked common `910a1267` +
   wallet-libraries `baf6b11f` (no published pairing qualifies; see above).
2. `packages/zcore/Cargo.toml`: bumped every `=7.0.0-alpha.2` crypto pin to
   `=7.0.0` and `zakura-zcash-script` to `=0.0.4` (dev-deps included);
   `zakura-pczt`/`zakura-client-backend` stay `=0.2.0-alpha.1`.
3. `patch-crates.sh` checks out wallet-libraries at `baf6b11f` into
   `nu8-vendor/wl/` (repo root, gitignored — outside `packages/zcore/`, whose
   own workspace would otherwise see the tree) and applies
   `patches/wallet-libraries-baf6b11f.patch` to it. The patch touches pins
   only: every `common` pin in the workspace manifests `2f2ab0f3` → `910a1267`
   (version reqs `7.0.0-alpha.8` → `7.0.0` and `0.0.4-alpha.8` → `0.0.4` on the
   same lines), and pq-keys' `zpq-blake2-160` `=0.4.0-rc.3` → `=0.4.0` (common
   moved Bonsai to 0.4.0). The root `[workspace.dependencies]` pins must move
   with a member's direct pins: pczt inherits `orchard` from the workspace in
   one target and names it directly in another, and cargo rejects a manifest
   whose dependency resolves to different sources per target.
4. `patch-crates.sh` also builds `nu8-vendor/common-mac/`: a blobless clone of
   common at the rev pinned in `[patch.crates-io]`, `.git` stripped, trimmed
   to `pasta_curves`, `bls12_381` and `pairing` (bls12's optional workspace
   dep) under a regenerated minimal root, with the two `mac` patches applied;
   an `.applied.rev` marker keeps it idempotent. The tree is gitignored.
5. `[patch.crates-io]`: the six wallet-libraries crates point at `nu8-vendor/wl/`
   paths; pasta/bls12 at `nu8-vendor/common-mac/` paths; every other common
   crate at `git = ".../common.git", rev = "910a1267…"` (including
   `zakura-zcash-script`: crates.io has no plain `0.0.4`).
6. Added `[patch."https://github.com/zakura-core/common.git"]` redirecting
   `zakura-pasta-curves`, `zakura-bls12-381` and `zakura-pairing` to the same
   `common-mac` paths. Without it, git-sourced crates resolve their fellow
   members inside the checkout: the un-patched pasta/bls12 compile there, the
   mac patches silently miss them, and two copies of the same crate versions
   end up in the graph.

### Undoing it

When `zakura-pczt`/`zakura-client-backend` releases compile against a crypto
line with both heights (crates.io crypto `7.0.0-rc.1` already does):

1. Bump the two wallet crates in `packages/zcore/Cargo.toml`; drop every
   patch entry pointing into `nu8-vendor/` and the whole
   `[patch."https://github.com/zakura-core/common.git"]` section; delete
   `nu8-vendor/` and `patches/wallet-libraries-*.patch`.
2. The mac patches outlive the re-pin (upstream still lacks the wasm fix):
   restore the crates.io-unpacking `patch-crates.sh` and `SHA256SUMS` from
   git history (`git log -- packages/zcore/patch-crates.sh`) so the patched
   crates unpack from the registry again. The patch files are named
   `*-7.0.0-alpha.2.patch` but apply unchanged to `7.0.0` (same lines).
3. Re-verify: both NU8 heights, `NU8_DEFAULT_TX_EXPIRY_DELTA` (150 in
   alpha.2, 120 here) and the ZIP 318 expiry grid, and that `cargo update`
   doesn't fork the family across registries.

## Gotchas

- The wallet crates compile only against the exact crypto line they name, and
  published crates lag Zakura's source: the three move as one unit. The
  re-pin section above is the current workaround.
- The NU8 default expiry delta moved between releases (150 → 120); re-check
  it and the ZIP 318 expiry grid at every re-pin. Addresses with an expiry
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
- Both `nu8-vendor/` checkouts are generated: run
  `packages/zcore/patch-crates.sh` after cloning, before any cargo command.
- `source-hash.mjs` hashes every git-tracked file, so stage patch deletions
  before `build.sh`.
