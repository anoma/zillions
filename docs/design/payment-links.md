# Payment links

Status: October 2026 design; creating links is built, claiming isn't. What it does for users is
[product.md 2.10](../product.md); this is how. It follows [ZIP 324] (draft,
Sapling only, no wallet ships it) where it can; each departure is listed at
the end, to propose upstream.

## Keys

- **Link key:** 32 random bytes from `crypto.getRandomValues`, used as an
  Orchard spending key (Ironwood uses Orchard keys). Drawn again in the rare
  case zcore rejects the bytes as a spending key. The link's address is that
  key's default address: a throwaway account that holds one note. `nk` is
  the link key's nullifier key, enough to tell whether its note was spent.
- **Sealing key:** BLAKE2b-256 of the account's Orchard spending key,
  personalisation `Zillions_PayLink`. Derived in the Keychain from the seed,
  never leaves it. Permanent once a link exists.
- **Sealed link key:** `link key ⊕ BLAKE2b-256(key = sealing key, nk)`. `nk`
  is unique per link, so each pad is used once; opening is checked by
  rederiving `nk` and the address from the result.
- **Keychain calls:**
  - seal (link key → sealed): no approval. Not for Ledger accounts, whose
    seed never leaves the device. It can't open anything: unsealing
    a link needs that link's key already.
  - open (sealed, `nk` → link key): approval each time (show again, cancel).
- **The only plain copy** is the link itself. The app holds the key in
  memory while the link is shown or a cancel is signed, and never writes it
  to IndexedDB, `localStorage` or any other storage. On the claim page the
  link itself is the exception, kept in `sessionStorage` until claimed,
  since the claimer has no other copy.

## The link

`<the app's URL>claim#v=1&k=<key>&a=<ZEC>&s=<size>&n=<main|test>&t=<unix seconds>&d=<description>`

| Field | Meaning                                                                  |
| ----- | ------------------------------------------------------------------------ |
| `v`   | Format version, so a final ZIP 324 format can sit beside it              |
| `k`   | Link key, unpadded base64url                                             |
| `a`   | Amount the claimer receives                                              |
| `s`   | Ironwood tree size when the link was made: the note lands at or after it |
| `n`   | Network                                                                  |
| `t`   | When the funding was approved, unix seconds; optional for older links    |
| `d`   | Optional description                                                     |

Everything sits in the fragment, which browsers never send. The claim page
reads it, keeps it in `sessionStorage` through onboarding, and strips it
with `history.replaceState`.

## Funding

- An ordinary send (zcore `propose`, same pool selection) to the link's
  address, of `a` + the claim fee: the claim spends one note into one output,
  2 logical actions under ZIP 317, 10,000 zat.
- **Memo** ([ZIP 302] `0xFF` = application data):

  ```
  0xFF | "PAYLINK" | version (1 byte) | nk (32 bytes) | sealed link key (32 bytes) | description (UTF-8, optional)
  ```

  The memo is encrypted with the note like any other, so the link key's
  holder and our OVK can read it. With the UFVK alone that gives the
  description and whether the link was claimed, but not the link: opening
  the sealed key takes the seed.

- No change is forced: it would cost an extra output's fee.

## Claim (no Keychain signature)

1. `/ironwood/ciphertexts/⌊s / 2¹⁴⌋` and onward to the tip (usually one
   chunk; more if the funding was mined late): trial-decrypt with the link's
   incoming viewing key, giving the note, its position and rho. No note yet
   → "On its way": the funding isn't mined, so look again shortly.
2. `/ironwood/nullifiers/⌊s / 2¹⁸⌋` up to the last chunk (an Ironwood
   nullifier's index equals its action's note position, confirmed by the
   indexer team): is the note's
   nullifier there? Usually one chunk, a few for an old link; full chunks are
   immutable, so the browser caches them. Whole chunks, so the indexer never
   learns which link is checked. Spent → "Already claimed or cancelled":
   the claimer can't tell which, and doesn't need to.
3. Witness from the Ironwood tip and tree chunks, as for any spend.
4. zcore builds the PCZT: the note → a fresh Ironwood address of the
   connected account, fee = the claim fee, **OVK = the claimer's own**. zcore
   signs it with the link key (the `pczt` Signer takes a spending key),
   proves and broadcasts it.

A broadcast that fails because the note was spent meanwhile (someone else
claimed first) also ends at "Already claimed or cancelled".

The claimer's own sync isn't needed: only the link's note and one address
from the UFVK.

## Sender side

- **Finding links:** sync already opens, with our OVK, every output our
  transactions paid (`#applySent`, `#recoverSends`). One whose memo starts
  `0xFF "PAYLINK"` is a link; its row becomes "Payment link". This also
  recovers links made elsewhere or before a restore.
- **Status:** the note's nullifier, from `nk` and the recovered note, joins
  the ones sync looks up (`checkSpends`). Spent by a transaction of ours =
  Cancelled, by anyone else's = Claimed.
- **Show again / Cancel:** the Keychain opens the sealed key (approval).
  Before using it, check that its address equals, byte for byte, the address
  the funding output paid. Cancel = the claim path, paid to our own address.

## Several links at once

Status: December 2026, planned. N links of the same amount and description
(product.md 2.10), N from 1 to 50.

- **Keys:** N link keys, each sealed by its own `sealLinkKey` call (no
  approval). Each link is its own output with its own memo, so its `nk`
  and sealed key ride in that output's memo, as for one link; recovery,
  status, show again, cancel and claim work per output, unchanged.
- **Funding:** one transaction with N payments (ZIP 321 allows many), each
  `a` + the claim fee to its link's address, plus change. Fee under ZIP 317:
  5,000 zat × max(2, spends, N + 1). For 50 links that's 255,000 zat,
  against 500,000 if each were its own transaction; the 50 claim fees are
  the same either way, since each claim is its own transaction.
- **All links in a round share `s`**, so a claimer reads the same chunk as
  for one link. Observers see one Ironwood transaction with N + 1 outputs,
  not their amounts or who holds them.
- **Why 50:** two limits grow with N.

  Relay: Zebra's mempool refuses a transaction over 320,000 bytes
  (`MAX_STANDARD_TX_SIZE`, from ZIP 273's relay policy; merged 2026-12-14,
  in v8.0.1). A round is about 6,012 B plus 3,156 B per action, so one
  Ironwood bundle holds at most 99 actions: 98 links and the change. A
  100-link round, proved fine, was refused on testnet at 321,612 B. zcore
  refuses a bundle over 99 actions (`MAX_HALO2_ACTIONS`), which also caps
  an ordinary send at 99 notes. Transparent or Sapling parts add bytes the
  cap doesn't count; such a send can still be refused at broadcast.

  Proof: one Halo2 proof covers every action, and its memory grows with
  them, about 16 MiB an action. Measured on an M1 (8 cores, 16 GB) on
  2026-12-18, proving one Ironwood note into N link outputs with the
  Keychain's own prove worker (Chromium 156, extension page; Firefox 162,
  single-threaded build):

  | N   | 7 threads       | 3 threads | 1 thread | Firefox         |
  | --- | --------------- | --------- | -------- | --------------- |
  | 40  | 8.5 s, 767 MiB  | 13.2 s    | 36.2 s   | 47.4 s, 715 MiB |
  | 60  | 12.7 s, 1.1 GiB |           |          |                 |
  | 100 | 20.9 s, 1.7 GiB | 32.0 s    | 86.4 s   | 114 s, 1.6 GiB  |

  Fewer threads stand for machines with fewer cores (the Keychain uses
  cores − 1). The browser's whole resident memory peaked at 2.6–2.8 GiB
  for 100 links. 50 is the product owner's pick below the 98 ceiling: it
  leaves room for a round funded by many notes, and halves the proof's
  time and memory on a slow machine.

  The threaded build's wasm memory may grow to 4 GiB (`--max-memory` in
  `packages/zcore/build.sh`), enough for a 99-action send; it's reserved
  as address space and committed only as a proof grows into it. Wasm
  memory never shrinks, so the Keychain drops a prover left over 512 MiB
  after its proof, and the next proof rebuilds the keys (about a second
  with threads).

  A proof that runs out of memory traps one of the prover's threads, which
  reports it, and the Keychain fails the proof with `PROOF_TOO_LARGE`
  (measured: a 260-link proof fails at 30 s, when it reaches 4 GiB); a
  thread that hangs without trapping is dropped after 10 minutes. If the
  system kills the Keychain's process instead, the page gets Chrome's
  "message channel closed". The app reads all three, and an older
  Keychain's "The prover stopped answering", as a round too large for the
  machine, and asks for fewer links.

- **More than 50** is more rounds by hand, no automatic splitting: each
  round is an ordinary send, so it spends what's spendable, and waits for
  the previous round's change when that's all there is.
- **Cancel all unclaimed:** one transaction spending the round's unclaimed
  link notes into our own address, signed with their keys, opened by the
  Keychain under one approval. Its fee, 5,000 zat × max(2, K), stays under
  the K claim fees those notes carry.

## Departures from ZIP 324

- Ironwood note and Orchard keys instead of Sapling. An Orchard-family note's
  rho comes from the funding transaction, so it can't be derived from the key
  and amount as ZIP 324 does: the link carries `s` and the claimer
  trial-decrypts.
- A random key, sealed in the memo, instead of one derived from the seed
  with a counter and gap limit 3.
- The link's amount is what the claimer receives; the claim fee is on top.
- The key in base64url instead of Bech32: no new dependency, and a
  damaged key fails the spending-key check or finds no note.
- Our own URL instead of `pay.withzcash.com:65536`, which a web app can't
  catch.

[ZIP 302]: https://zips.z.cash/zip-0302
[ZIP 324]: https://zips.z.cash/zip-0324
