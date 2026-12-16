// Checks this app's zcore against a released Keychain's: this app's zcore
// plans, the Keychain's builds, signs and proves.
//
//   node scripts/keychain-compat.mjs <released pkg/>
//
// <released pkg/> is the zcore build a Keychain release shipped; this app's is
// packages/zcore/pkg. ci.yml runs it for every release from
// MIN_KEYCHAIN_VERSION up.
//
// Covers transparent sends, shielding and payment link keys. Not covered:
// - shielded notes, claims and votes, which need chain fixtures;
// - the TypeScript side of `window.zc`: the wallet and request below are
//   written by hand, not built the way the app builds them, so only zcore
//   differences are caught.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const released = process.argv[2];
if (!released) {
  console.error("usage: node scripts/keychain-compat.mjs <released pkg/>");
  process.exit(2);
}

const load = async (dir) => {
  const url = pathToFileURL(`${resolve(dir)}/`);
  const z = await import(new URL("zcore.js", url).href);
  z.initSync({ module: readFileSync(new URL("zcore_bg.wasm", url)) });
  return z;
};
const app = await load(
  new URL("../packages/zcore/pkg", import.meta.url).pathname,
);
const keychain = await load(released);

const NETWORK = "main";
const TIP = 3_500_000;
const seed = new Uint8Array(32).fill(1);
const { ufvk } = keychain.derive_account(NETWORK, seed, 0);
const fingerprint = keychain.seed_fingerprint(seed);
const [address] = keychain.derive_transparent(NETWORK, ufvk, "external", 0, 1);
const [payee] = keychain.derive_transparent(
  NETWORK,
  keychain.derive_account(NETWORK, new Uint8Array(32).fill(2), 0).ufvk,
  "external",
  0,
  1,
);

// What the app plans from, as the Keychain's addresses and the fake chain
// (apps/app/e2e/chain.ts) give it: one coin, no notes.
const wallet = {
  tip: TIP,
  notes: [],
  utxos: [
    {
      txid: "e2".repeat(32),
      index: 0,
      value: 1_000_000,
      address,
      height: TIP - 100,
      scope: "external",
      address_index: 0,
    },
  ],
};

// An empty tree's tip, as the indexer serves it: postcard of size 0, no
// ommers or roots, then its zeroed filling chunk.
const CHUNK_BYTES = ((1 << 15) - 1) * 32;
const varint = (n) => {
  const out = [];
  for (; n >= 0x80; n = Math.floor(n / 0x80)) out.push((n % 0x80) | 0x80);
  return [...out, n];
};
const emptyTip = new Uint8Array([
  0,
  0,
  0,
  ...varint(CHUNK_BYTES),
  ...new Uint8Array(CHUNK_BYTES),
]);
const trees = Object.fromEntries(
  ["sapling", "orchard", "ironwood"].map((pool) => [
    pool,
    { tip: emptyTip, chunks: new Map() },
  ]),
);

let failed = false;
const check = async (name, run) => {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed = true;
    console.log(`FAIL ${name}: ${e?.message ?? e}`);
  }
};

const transact = (plan) => () => {
  const pczt = keychain.proposal_pczt(
    NETWORK,
    ufvk,
    fingerprint,
    0,
    wallet,
    plan.proposal,
    trees,
    0,
  );
  keychain.pczt_summary(NETWORK, pczt, ufvk);
  const signed = keychain.sign_pczt(NETWORK, pczt, seed, 0);
  const { txid } = keychain.prove_pczt(signed);
  if (!/^[0-9a-f]{64}$/.test(txid)) throw new Error(`unexpected txid ${txid}`);
};

await check("account: same viewing key", () => {
  const ours = app.derive_account(NETWORK, seed, 0).ufvk;
  if (ours !== ufvk) throw new Error("the app derives another viewing key");
});
await check(
  "send from transparent",
  transact(
    app.plan_send(NETWORK, wallet, {
      to: payee,
      amount: 100_000,
      from: "transparent",
      transparent_receiver: false,
    }),
  ),
);
await check("shield", transact(app.plan_shield(NETWORK, wallet)));
await check("payment link key", () => {
  const key = app.new_link_key();
  const { nk } = app.link_info(NETWORK, key);
  const sealed = keychain.seal_link_key(NETWORK, seed, 0, key);
  const opened = keychain.open_link_key(
    NETWORK,
    seed,
    0,
    sealed,
    Buffer.from(nk, "hex"),
  );
  if (Buffer.compare(Buffer.from(opened), Buffer.from(key)) !== 0)
    throw new Error("the Keychain opened another key");
});

if (failed) {
  console.log(
    "\nThis app doesn't work with this Keychain release: raise MIN_KEYCHAIN_VERSION (apps/app/src/lib/keychain/keychain.ts) past it, releasing the Keychain if none is.",
  );
  process.exit(1);
}
