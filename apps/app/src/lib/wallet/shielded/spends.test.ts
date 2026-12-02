import { beforeEach, expect, test, vi } from "vitest";

import type { Note, Pool, Spend, TxLocator } from "../types";

const chain = vi.hoisted(() => ({
  /** Each pool's nullifier chunks, by first byte; the last one is the tail. */
  chunks: {} as Record<string, number[][]>,
  /** Where `/spent` places each nullifier, by first byte as hex. */
  places: new Map<string, TxLocator>(),
}));

// A fake chunk body: its kind (0 full, 1 tail), then each nullifier's first byte.
vi.mock("../chain/indexer", () => ({
  NF_CHUNK_SIZE: 4,
  SPENT_BATCH: 2,
  fetchNullifierChunk: vi.fn(async (pool: Pool, chunk: number) => {
    const chunks = chain.chunks[pool];
    if (chunk >= chunks.length) return null;
    return Uint8Array.from([
      chunk === chunks.length - 1 ? 1 : 0,
      ...chunks[chunk],
    ]);
  }),
  fetchSpent: vi.fn(async (_pool: Pool, nfs: Uint8Array) =>
    Array.from(
      { length: nfs.length / 32 },
      (_, i) =>
        chain.places.get(nfs[i * 32].toString(16).padStart(2, "0")) ?? null,
    ),
  ),
}));
vi.mock("@zillions/zcore", () => ({
  nullifiers_spent: (body: Uint8Array, nfs: Uint8Array) => {
    const list = [...body.subarray(1)];
    const asked = Array.from(
      { length: nfs.length / 32 },
      (_, i) => nfs[i * 32],
    );
    return {
      hits: asked
        .map((nf, i) => ({ nf: i, index: list.indexOf(nf) }))
        .filter((h) => h.index >= 0),
      count: list.length,
      frozen: body[0] === 0,
    };
  },
}));

const { fetchNullifierChunk, fetchSpent } = await import("../chain/indexer");
const { checkSpends, locateSpends } = await import("./spends");

/** A note whose nullifier is `byte` repeated, with `byte` as its id. */
const note = (
  byte: string,
  pool: Pool,
  position: number,
  spend: Spend = { status: "unchecked" },
): Note => ({
  id: byte,
  pool,
  scope: "external",
  value: 5_000,
  nf_mine: byte.repeat(32),
  recipient: "u1ours",
  height: 3_000,
  tx_index: 1,
  output_index: 0,
  position,
  note: "",
  spend,
});

const spends = (notes: Note[]) =>
  Object.fromEntries(notes.map((n) => [n.id, n.spend]));
const reads = () =>
  vi.mocked(fetchNullifierChunk).mock.calls.map(([p, c]) => `${p} ${c}`);
const signal = new AbortController().signal;

beforeEach(() => {
  vi.clearAllMocks();
  chain.places.clear();
  chain.chunks = {
    orchard: [[0x01, 0x02, 0x03, 0x04], [0x05, 0xaa, 0x07, 0x08], [0xbb]],
    sapling: [[0xdd]],
  };
});

test("each note is checked from its own position (any for Sapling) to the tail", async () => {
  const notes = [
    note("aa", "orchard", 2),
    note("bb", "orchard", 8),
    note("cc", "orchard", 9),
    note("dd", "sapling", 100),
    note("ee", "sapling", 100),
  ];

  await checkSpends(notes, signal);

  expect(spends(notes)).toEqual({
    aa: { status: "spent" },
    bb: { status: "spent" },
    cc: { status: "unspent", checked: 9 },
    dd: { status: "spent" },
    ee: { status: "unspent", checked: 1 },
  });
  expect(reads()).toEqual(["orchard 0", "orchard 1", "orchard 2", "sapling 0"]);
});

test("an unspent note is checked only past what it was checked against; a run reads its tail once", async () => {
  const notes = [note("aa", "orchard", 2, { status: "unspent", checked: 5 })];
  const tails = new Map();

  await checkSpends(notes, signal, tails);
  await checkSpends([note("cc", "orchard", 9)], signal, tails);

  expect(spends(notes)).toEqual({ aa: { status: "spent" } });
  expect(reads()).toEqual(["orchard 1", "orchard 2"]);
});

test("a full last chunk ends where the next one is missing", async () => {
  chain.chunks.orchard.pop();
  const notes = [note("cc", "orchard", 0)];

  await checkSpends(notes, signal);

  expect(spends(notes)).toEqual({ cc: { status: "unspent", checked: 8 } });
});

test("spent notes are placed at their spending transaction, per pool in batches", async () => {
  chain.places.set("aa", { height: 3_100, tx_index: 2 });
  chain.places.set("dd", { height: 3_200, tx_index: 0 });
  const spent: Spend = { status: "spent" };
  const notes = [
    note("aa", "orchard", 0, spent),
    note("bb", "orchard", 0, spent),
    note("cc", "orchard", 0, spent),
    note("dd", "sapling", 0, spent),
    note("ee", "sapling", 0, { status: "unspent", checked: 1 }),
    note("ff", "sapling", 0, {
      status: "spent",
      at: { height: 1, tx_index: 0 },
    }),
  ];

  await locateSpends(notes, signal);

  expect(spends(notes)).toEqual({
    aa: { status: "spent", at: { height: 3_100, tx_index: 2 } },
    bb: { status: "spent" },
    cc: { status: "spent" },
    dd: { status: "spent", at: { height: 3_200, tx_index: 0 } },
    ee: { status: "unspent", checked: 1 },
    ff: { status: "spent", at: { height: 1, tx_index: 0 } },
  });
  expect(
    vi.mocked(fetchSpent).mock.calls.map(([pool, nfs]) => [pool, nfs.length]),
  ).toEqual([
    ["orchard", 64],
    ["orchard", 32],
    ["sapling", 32],
  ]);
});
