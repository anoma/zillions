import { beforeEach, expect, test, vi } from "vitest";
import type { TransparentCache } from "./transparent";

interface Tx {
  txid: string;
  height: number;
  inputs: { txid: string; index: number }[];
  outputs: { index: number; address: string; value: number }[];
}

// The fake chain: transactions mined so far, each output paid to an address.
let chain: Tx[] = [];
// The server answers from its own tip, which can be past the one a sync read.
let serverTip = Infinity;
const mined = () => chain.filter((tx) => tx.height <= serverTip);

// Calls made in the same macrotask share a round trip.
let rounds = 0;
let round: Promise<void> | undefined;
const roundTrip = () =>
  (round ??= new Promise<void>((resolve) => {
    rounds++;
    setTimeout(() => {
      round = undefined;
      resolve();
    });
  }));

const touches = (tx: Tx, address: string) =>
  tx.outputs.some((o) => o.address === address) ||
  tx.inputs.some((i) =>
    chain.some(
      (prev) =>
        prev.txid === i.txid &&
        prev.outputs.some((o) => o.index === i.index && o.address === address),
    ),
  );

vi.mock("../keychain/keychain", () => ({
  keychain: () => ({
    transparentAddresses: async ({
      scope,
      from,
      count,
    }: {
      scope: string;
      from: number;
      count: number;
    }) => Array.from({ length: count }, (_, i) => `${scope}/${from + i}`),
  }),
}));
vi.mock("@zillions/zcore", () => ({
  default: vi.fn(async () => {}),
  gap_limits: () => ({ external: 10, internal: 5 }),
  parse_transaction: (_: string, __: number, data: Uint8Array) => {
    const tx = chain.find((t) => t.txid === new TextDecoder().decode(data))!;
    return { ...tx, value_balance: 0, expiry_height: 0 };
  },
}));
vi.mock("./chain/lightwalletd", () => ({
  fetchAddressTransactions: vi.fn(
    async (address: string, from: number, to: number) => {
      await roundTrip();
      return mined()
        .filter(
          (tx) => tx.height >= from && tx.height <= to && touches(tx, address),
        )
        .map((tx) => ({
          data: new TextEncoder().encode(tx.txid),
          height: tx.height,
        }));
    },
  ),
  // Like the real one, an empty list asks nothing.
  fetchUtxos: vi.fn(async (addresses: string[]) => {
    if (!addresses.length) return [];
    await roundTrip();
    return mined().flatMap((tx) =>
      tx.outputs
        .filter(
          (o) =>
            addresses.includes(o.address) &&
            !mined().some((t) =>
              t.inputs.some((i) => i.txid === tx.txid && i.index === o.index),
            ),
        )
        .map((o) => ({
          address: o.address,
          txid: tx.txid,
          index: o.index,
          value: o.value,
          height: tx.height,
        })),
    );
  }),
}));

const { fetchAddressTransactions, fetchUtxos } =
  await import("./chain/lightwalletd");
const { syncTransparent, REORG_DEPTH } = await import("./transparent");
const { NU7, sawTip } = await import("./chain/blockTime");

// Production's 25 s blocks: the full-discovery span is counted in them.
sawTip(NU7);
/** Blocks a probe may settle after the last full discovery: 20 minutes of 25 s. */
const PROBE_SPAN = 48;

const pay = (txid: string, height: number, address: string, value = 5) =>
  chain.push({
    txid,
    height,
    inputs: [{ txid: "outside", index: 0 }],
    outputs: [{ index: 0, address, value }],
  });

/** Spends our output `txid:0` to an outside address. */
const spend = (txid: string, height: number, of: string) =>
  chain.push({
    txid,
    height,
    inputs: [{ txid: of, index: 0 }],
    outputs: [{ index: 0, address: "elsewhere", value: 4 }],
  });

const ids = (view: { txs: { txid: string }[] }) =>
  view.txs.map((t) => t.txid).sort();

const calls = () => ({
  taddress: vi.mocked(fetchAddressTransactions).mock.calls.length,
  utxos: vi.mocked(fetchUtxos).mock.calls.filter(([a]) => a.length).length,
  rounds,
});

/** A used wallet, last external #4 and internal #2, synced at `tip`. */
async function usedWallet(tip = 1000) {
  pay("in", 100, "external/4");
  pay("change", 120, "internal/2", 3);
  const { cache } = await syncTransparent(undefined, "u1", tip, 0);
  vi.clearAllMocks();
  rounds = 0;
  return cache;
}

beforeEach(() => {
  chain = [];
  serverTip = Infinity;
  rounds = 0;
  vi.clearAllMocks();
});

test("first boot of a used wallet: 30 address lookups in 2 round trips, then the UTXOs", async () => {
  pay("in", 100, "external/4");
  pay("change", 120, "internal/2", 3);
  const { cache, view } = await syncTransparent(undefined, "u1", 1000, 0);
  expect(calls()).toEqual({ taddress: 30, utxos: 1, rounds: 3 });
  expect(cache.chains).toEqual({
    external: { lastUsed: 4, checked: 20 },
    internal: { lastUsed: 2, checked: 10 },
  });
  expect(view.utxos).toHaveLength(2);
});

test("first boot of an empty wallet asks one gap window a chain", async () => {
  await syncTransparent(undefined, "u1", 1000, 0);
  expect(calls()).toEqual({ taddress: 15, utxos: 1, rounds: 2 });
});

test("boot with unchanged UTXOs makes one GetAddressUtxos call and keeps `final`", async () => {
  const before = await usedWallet();
  const { cache, view } = await syncTransparent(before, "u1", 1005, 0);
  expect(calls()).toEqual({ taddress: 0, utxos: 1, rounds: 1 });
  // Every checked address: each chain's next gap window included.
  expect(vi.mocked(fetchUtxos).mock.calls[0][0]).toHaveLength(30);
  expect(cache).toMatchObject({
    tip: 1005,
    final: before.final,
    chains: before.chains,
    txs: before.txs,
  });
  expect(view.txs).toHaveLength(2);
});

test("an unmoved tip asks nothing", async () => {
  const before = await usedWallet();
  await syncTransparent(before, "u1", 1000, 0);
  expect(calls()).toEqual({ taddress: 0, utxos: 0, rounds: 0 });
});

test("a changed UTXO set runs a full discovery in one round, reusing the probe's UTXOs", async () => {
  const before = await usedWallet();
  pay("late", 1003, "external/1");
  const { cache, view } = await syncTransparent(before, "u1", 1005, 0);
  expect(calls()).toEqual({ taddress: 30, utxos: 1, rounds: 2 });
  // Checked addresses ask only above `final`.
  expect(vi.mocked(fetchAddressTransactions).mock.calls[0][1]).toBe(
    before.final + 1,
  );
  expect(cache.final).toBe(1005 - REORG_DEPTH);
  expect(view.txs.map((t) => t.txid).sort()).toEqual(["change", "in", "late"]);
  expect(view.utxos).toHaveLength(3);
});

test("a spend of ours, seen as a coin gone, runs a full discovery", async () => {
  const before = await usedWallet();
  chain.push({
    txid: "spend",
    height: 1002,
    inputs: [{ txid: "in", index: 0 }],
    outputs: [{ index: 0, address: "elsewhere", value: 4 }],
  });
  const { view } = await syncTransparent(before, "u1", 1005, 0);
  expect(calls().taddress).toBe(30);
  expect(view.txs.find((t) => t.txid === "spend")).toMatchObject({
    spent: 5n,
  });
  expect(view.utxos).toHaveLength(1);
});

test("a receipt on the first unused address is found by the probe", async () => {
  const before = await usedWallet();
  pay("fresh", 1003, "external/5");
  const { cache, view } = await syncTransparent(before, "u1", 1005, 0);
  expect(cache.chains.external.lastUsed).toBe(5);
  expect(view.txs.find((t) => t.txid === "fresh")).toMatchObject({
    receiving: 5n,
  });
});

test("a receipt at the probe's last address walks one more window and asks its UTXOs", async () => {
  const before = await usedWallet();
  pay("far", 1003, "external/14");
  const { cache, view } = await syncTransparent(before, "u1", 1005, 0);
  expect(cache.chains.external).toEqual({ lastUsed: 14, checked: 30 });
  expect(calls()).toEqual({ taddress: 40, utxos: 2, rounds: 4 });
  expect(vi.mocked(fetchUtxos).mock.lastCall![0]).toHaveLength(10);
  expect(view.utxos).toHaveLength(3);
});

test("windows the cache already needs are asked in one round trip", async () => {
  const before: TransparentCache = {
    tip: 900,
    final: 300,
    chains: {
      external: { lastUsed: 24, checked: 40 },
      internal: { lastUsed: -1, checked: 5 },
    },
    txs: [],
    utxos: [],
  };
  await syncTransparent(before, "u1", 1000, 0, true);
  expect(calls()).toEqual({ taddress: 45, utxos: 1, rounds: 2 });
});

test("a first boot whose shown address is far asks up to it at once", async () => {
  await syncTransparent(undefined, "u1", 1000, 25);
  expect(calls()).toEqual({ taddress: 35, utxos: 1, rounds: 2 });
});

test("a full discovery asks at most 50 addresses of a chain at once", async () => {
  const before = await usedWallet();
  // Shown at #115: the external chain's 120 addresses are all needed now.
  const { cache } = await syncTransparent(before, "u1", 1005, 115);
  // External in 50, 50 and 20 beside internal's 10, then the UTXOs.
  expect(calls()).toEqual({ taddress: 130, utxos: 1, rounds: 4 });
  expect(cache.chains.external).toEqual({ lastUsed: 4, checked: 120 });
  // Only the addresses checked before ask above `final`, in every slice.
  const above = vi
    .mocked(fetchAddressTransactions)
    .mock.calls.filter(([, from]) => from === before.final + 1)
    .map(([address]) => address);
  expect(above).toHaveLength(30);
  expect(above).not.toContain("external/20");
});

test("use at the last address of each window walks on: #0, #10, #20", async () => {
  pay("a", 90, "external/0");
  pay("b", 100, "external/10");
  pay("c", 110, "external/20");
  const { cache } = await syncTransparent(undefined, "u1", 1000, 0);
  expect(cache.chains.external).toEqual({ lastUsed: 20, checked: 40 });
});

test("a walk three windows past the probe", async () => {
  const before = await usedWallet();
  pay("p14", 1003, "external/14");
  pay("p24", 1003, "external/24");
  pay("p34", 1003, "external/34");
  const { cache, view } = await syncTransparent(before, "u1", 1005, 0);
  expect(cache.chains.external).toEqual({ lastUsed: 34, checked: 50 });
  expect(calls()).toEqual({ taddress: 60, utxos: 2, rounds: 6 });
  expect(view.utxos).toHaveLength(5);
});

test("a skipped discovery keeps the whole view, transactions above `final` too", async () => {
  pay("in", 100, "external/4");
  pay("recent", 950, "internal/2", 3);
  pay("brief", 960, "external/1");
  spend("briefOut", 970, "brief");
  const first = await syncTransparent(undefined, "u1", 1000, 0);
  vi.clearAllMocks();
  const next = await syncTransparent(first.cache, "u1", 1005, 0);
  expect(calls().taddress).toBe(0);
  expect(next.view).toEqual(first.view);
  expect(ids(next.view)).toEqual(["brief", "briefOut", "in", "recent"]);
  expect(next.cache).toEqual({ ...first.cache, tip: 1005 });
});

test("a spend with change, same coin count, runs a full discovery and lists it once", async () => {
  const before = await usedWallet();
  chain.push({
    txid: "spend",
    height: 1002,
    inputs: [{ txid: "in", index: 0 }],
    outputs: [
      { index: 0, address: "elsewhere", value: 1 },
      { index: 1, address: "internal/3", value: 4 },
    ],
  });
  const { view } = await syncTransparent(before, "u1", 1005, 0);
  expect(calls().taddress).toBe(30);
  // Found through external/4's input and internal/3's output alike.
  expect(view.txs.filter((t) => t.txid === "spend")).toEqual([
    expect.objectContaining({ spent: 5n, received: 4n, to: "elsewhere" }),
  ]);
  expect(view.utxos.map((u) => u.txid).sort()).toEqual(["change", "spend"]);
});

test("a reorg moving a coin above `final` to another height runs a full discovery", async () => {
  pay("in", 100, "external/4");
  pay("recent", 950, "external/2");
  const { cache: before } = await syncTransparent(undefined, "u1", 1000, 0);
  chain.find((t) => t.txid === "recent")!.height = 955;
  vi.clearAllMocks();
  const { view, cache } = await syncTransparent(before, "u1", 1001, 0);
  // External's 20 and internal's 5: no change address used yet.
  expect(calls().taddress).toBe(25);
  expect(view.txs.find((t) => t.txid === "recent")?.height).toBe(955);
  expect(cache.utxos.find((u) => u.txid === "recent")?.height).toBe(955);
});

test("a reorg dropping a coin above `final` drops it from history", async () => {
  pay("in", 100, "external/4");
  pay("recent", 950, "external/2");
  const { cache: before } = await syncTransparent(undefined, "u1", 1000, 0);
  chain = chain.filter((t) => t.txid !== "recent");
  const { view } = await syncTransparent(before, "u1", 1001, 0);
  expect(ids(view)).toEqual(["in"]);
  expect(view.utxos.map((u) => u.txid)).toEqual(["in"]);
});

test("a coin mined past the tip discovery asked up to reaches history on the next move", async () => {
  const before = await usedWallet();
  // The server is a block ahead of the tip this sync read.
  serverTip = 1006;
  pay("ahead", 1006, "external/1");
  const first = await syncTransparent(before, "u1", 1005, 0);
  expect(first.cache.utxos.map((u) => u.txid)).toContain("ahead");
  expect(ids(first.view)).toEqual(["change", "in"]);

  const second = await syncTransparent(first.cache, "u1", 1010, 0);
  expect(ids(second.view)).toEqual(["ahead", "change", "in"]);

  // Covered now: the next move settles with the probe.
  vi.clearAllMocks();
  await syncTransparent(second.cache, "u1", 1015, 0);
  expect(calls().taddress).toBe(0);
});

test(`probes settle up to ${PROBE_SPAN} blocks past the last full discovery, however many ran`, async () => {
  const before = await usedWallet();
  const a = await syncTransparent(before, "u1", 1040, 0);
  const b = await syncTransparent(a.cache, "u1", 1000 + PROBE_SPAN, 0);
  expect(calls().taddress).toBe(0);
  expect(b.cache.final).toBe(before.final);
  await syncTransparent(b.cache, "u1", 1000 + PROBE_SPAN + 1, 0);
  expect(calls().taddress).toBe(30);
});

test("the next full discovery shows a coin received and spent between probes", async () => {
  const before = await usedWallet();
  pay("flash", 1002, "external/1");
  spend("flashOut", 1003, "flash");
  const probed = await syncTransparent(before, "u1", 1040, 0);
  expect(ids(probed.view)).toEqual(["change", "in"]);
  const full = await syncTransparent(
    probed.cache,
    "u1",
    1000 + PROBE_SPAN + 1,
    0,
  );
  expect(ids(full.view)).toEqual(["change", "flash", "flashOut", "in"]);
});

test("the next full discovery fetches again what a reorg moved above `final`", async () => {
  pay("in", 100, "external/4");
  pay("brief", 420, "external/1");
  spend("briefOut", 430, "brief");
  const { cache: before } = await syncTransparent(undefined, "u1", 1000, 0);
  // Out of the UTXOs' sight: the probe can't tell.
  chain.find((t) => t.txid === "briefOut")!.height = 435;
  const probed = await syncTransparent(before, "u1", 1000 + PROBE_SPAN, 0);
  const full = await syncTransparent(
    probed.cache,
    "u1",
    1000 + PROBE_SPAN + 1,
    0,
  );
  expect(full.view.txs.find((t) => t.txid === "briefOut")?.height).toBe(435);
});

test("a cache stored with the old `probes` count loads, probes, and drops it", async () => {
  const before = await usedWallet();
  const old = { ...before, probes: 50 } as TransparentCache;
  const { cache, view } = await syncTransparent(old, "u1", 1005, 0);
  expect(calls()).toEqual({ taddress: 0, utxos: 1, rounds: 1 });
  expect(cache).toEqual({ ...before, tip: 1005 });
  expect(ids(view)).toEqual(["change", "in"]);
});

const forced: [
  string,
  (c: TransparentCache) => Parameters<typeof syncTransparent>,
  number,
][] = [
  ["no cache", () => [undefined, "u1", 1005, 0], 30],
  ["a pending transparent spend", (c) => [c, "u1", 1005, 0, true], 30],
  [
    "a reserved internal address",
    (c) => [
      { ...c, reserved: [{ index: 3, expiryHeight: 2000 }] },
      "u1",
      1005,
      0,
    ],
    30,
  ],
  // A boot 12 hours on, as one tip move.
  ["a tip 12 hours of blocks on", (c) => [c, "u1", 1000 + 1728, 0], 30],
  ["a tip gone back", (c) => [c, "u1", 995, 0], 30],
  // External reaches #29 for it: 30 lookups, and internal's 10.
  ["a shown address past the checked ones", (c) => [c, "u1", 1005, 20], 40],
];

test.each(forced)(
  "%s runs a full discovery without a probe",
  async (_, args, lookups) => {
    const before = await usedWallet();
    const { cache } = await syncTransparent(...args(before));
    // The UTXOs are asked once, after the discovery.
    expect(calls().utxos).toBe(1);
    expect(calls().taddress).toBe(lookups);
    expect(cache.final).toBe(args(before)[2] - REORG_DEPTH);
  },
);
