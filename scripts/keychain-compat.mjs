// Checks this app's zcore against the released Keychain's: the app plans,
// the released Keychain builds, signs and proves, as across `window.zc`.
//
//   node scripts/keychain-compat.mjs <released pkg/> <released version>
//
// <released pkg/> is the zcore build the Keychain's release shipped; this
// app's is packages/zcore/pkg. An app whose MIN_KEYCHAIN_VERSION is past the
// released version refuses that Keychain anyway, so it isn't checked.
//
// Covers transparent sends, shielding and payment link keys. Shielded notes,
// claims and votes aren't covered yet: they need chain fixtures.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [released, version] = process.argv.slice(2);
if (!released || !version) {
  console.error(
    "usage: node scripts/keychain-compat.mjs <released pkg/> <released version>",
  );
  process.exit(2);
}

const min = readFileSync(
  new URL("../apps/app/src/lib/keychain/keychain.ts", import.meta.url),
  "utf8",
).match(/MIN_KEYCHAIN_VERSION = "(.+?)"/)?.[1];
if (!min) throw new Error("no MIN_KEYCHAIN_VERSION in keychain.ts");
const parts = (v) => v.split(".").map(Number);
const newer = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  const i = x.findIndex((n, i) => n !== y[i]);
  return i >= 0 && x[i] > y[i];
};
if (newer(min, version)) {
  console.log(
    `skipped: the app needs Keychain ${min}, past the released ${version}`,
  );
  process.exit(0);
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
    "\nThis app doesn't work with the released Keychain: release the Keychain and raise MIN_KEYCHAIN_VERSION (apps/app/src/lib/keychain/keychain.ts).",
  );
  process.exit(1);
}
