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
      return chain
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
    return chain.flatMap((tx) =>
      tx.outputs
        .filter(
          (o) =>
            addresses.includes(o.address) &&
            !chain.some((t) =>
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

const pay = (txid: string, height: number, address: string, value = 5) =>
  chain.push({
    txid,
    height,
    inputs: [{ txid: "outside", index: 0 }],
    outputs: [{ index: 0, address, value }],
  });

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
    probes: 1,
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
  expect(cache).toMatchObject({ final: 1005 - REORG_DEPTH, probes: 0 });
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

const forced: [
  string,
  (c: TransparentCache) => Parameters<typeof syncTransparent>,
][] = [
  ["no cache", () => [undefined, "u1", 1005, 0]],
  ["a pending transparent spend", (c) => [c, "u1", 1005, 0, true]],
  [
    "a reserved internal address",
    (c) => [
      { ...c, reserved: [{ index: 3, expiryHeight: 2000 }] },
      "u1",
      1005,
      0,
    ],
  ],
  ["a tip over a day behind", (c) => [c, "u1", 1000 + 24 * 48 + 1, 0]],
  ["a tip gone back", (c) => [c, "u1", 995, 0]],
  ["the safety net", (c) => [{ ...c, probes: 50 }, "u1", 1005, 0]],
  ["a shown address past the checked ones", (c) => [c, "u1", 1005, 20]],
];

test.each(forced)(
  "%s runs a full discovery without a probe",
  async (_, args) => {
    const before = await usedWallet();
    const { cache } = await syncTransparent(...args(before));
    // The UTXOs are asked once, after the discovery.
    expect(calls().utxos).toBe(1);
    expect(calls().taddress).toBeGreaterThanOrEqual(30);
    expect(cache.probes).toBe(0);
  },
);

test("one move short of the safety net still probes", async () => {
  const before = await usedWallet();
  const { cache } = await syncTransparent(
    { ...before, probes: 49 },
    "u1",
    1005,
    0,
  );
  expect(calls()).toEqual({ taddress: 0, utxos: 1, rounds: 1 });
  expect(cache.probes).toBe(50);
});
