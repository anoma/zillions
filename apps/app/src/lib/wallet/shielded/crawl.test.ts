import { afterEach, beforeEach, expect, test, vi } from "vitest";

type FakeWorker = {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
};
const workers: FakeWorker[] = [];

// A worker that answers only when a test says so.
vi.mock("./worker.ts?worker", () => ({
  default: class {
    onmessage = null;
    onerror = null;
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() {
      workers.push(this);
    }
  },
}));

const zc = vi.hoisted(() => ({
  decryptCompact: vi.fn(),
  decryptFull: vi.fn(),
}));
vi.mock("../../keychain/keychain", () => ({ keychain: () => zc }));
const indexer = vi.hoisted(() => ({ fetchChunk: vi.fn() }));
vi.mock("../chain/indexer", () => indexer);

const { chunkChannel, crawlChunks } = await import("./crawl");

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  workers.length = 0;
  zc.decryptCompact.mockReset();
  zc.decryptFull.mockReset();
  indexer.fetchChunk
    .mockReset()
    .mockImplementation(async (kind: string) =>
      new TextEncoder().encode(kind.slice(0, 3)),
    );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Keychain reads held open, each answered or failed by the test. */
function heldReads() {
  const asks: {
    chunk: number;
    resolve: (v: unknown) => void;
    reject: (e: unknown) => void;
  }[] = [];
  zc.decryptCompact.mockImplementation(
    ({ chunk }: { chunk: number }) =>
      new Promise((resolve, reject) => asks.push({ chunk, resolve, reject })),
  );
  return asks;
}
const noHits = { count: 1, min_height: 1, from: 0, digest: "d", hits: [] };
const flush = () => vi.advanceTimersByTimeAsync(0);

test("an abort kills the link's chunks in flight and ends the crawl quietly", async () => {
  const abort = new AbortController();
  const onChunk = vi.fn();
  const crawl = crawlChunks({
    key: { ufvk: "uview-link" },
    pool: "ironwood",
    from: 0,
    to: 9,
    signal: abort.signal,
    workers: () => 2,
    onChunk,
  });
  await vi.waitFor(() => expect(workers).toHaveLength(2));

  abort.abort();

  await expect(crawl).resolves.toBeUndefined();
  expect(onChunk).not.toHaveBeenCalled();
  workers.forEach((w) => expect(w.terminate).toHaveBeenCalled());
});

test("the account's chunks go to the keychain, and only hits are read in full", async () => {
  const compact = { count: 9, min_height: 100, from: 4, digest: "dd" };
  zc.decryptCompact.mockResolvedValueOnce({ ...compact, hits: [] });
  const channel = chunkChannel();
  const tried = { chunk: 7, count: 4, digest: "cc" };

  expect(
    await channel.run({
      key: { account: "u1" },
      chunk: 7,
      pool: "orchard",
      tried,
    }),
  ).toEqual({
    chunk: 7,
    hits: [],
    sent: [],
    minHeight: 100,
    tried: { chunk: 7, count: 9, digest: "dd" },
    skipped: 4,
  });
  expect(zc.decryptCompact).toHaveBeenCalledWith({
    account: "u1",
    pool: "orchard",
    chunk: 7,
    ciphertexts: btoa("cip"),
    tried: { count: 4, digest: "cc" },
  });
  expect(zc.decryptFull).not.toHaveBeenCalled();

  zc.decryptCompact.mockResolvedValueOnce({
    ...compact,
    hits: [{ index: 3 }, { index: 5 }],
  });
  zc.decryptFull.mockResolvedValueOnce({ hits: ["h"], sent: ["s"] });
  // Another chunk's notes tried say nothing of this one.
  const read = await channel.run({
    key: { account: "u1" },
    chunk: 8,
    pool: "orchard",
    tried,
  });
  expect(zc.decryptCompact).toHaveBeenLastCalledWith(
    expect.objectContaining({ chunk: 8, tried: undefined }),
  );
  expect(zc.decryptFull).toHaveBeenCalledWith({
    account: "u1",
    pool: "orchard",
    chunk: 8,
    ciphertexts: btoa("cip"),
    memos: btoa("mem"),
    // Only a sends read opens outgoing ciphertexts.
    outgoing: "",
    hits: [3, 5],
  });
  expect(read).toMatchObject({ chunk: 8, hits: ["h"], sent: ["s"] });
  expect(workers).toHaveLength(0);
});

test("a sends read skips the compact pass and opens the outgoing ciphertexts", async () => {
  zc.decryptFull.mockResolvedValueOnce({ hits: [], sent: ["s"] });
  const read = await chunkChannel().run({
    key: { account: "u1" },
    chunk: 2,
    pool: "ironwood",
    sends: [1, 4],
  });
  expect(zc.decryptCompact).not.toHaveBeenCalled();
  expect(zc.decryptFull).toHaveBeenLastCalledWith(
    expect.objectContaining({
      chunk: 2,
      hits: [],
      outgoing: btoa("out"),
      sends: [1, 4],
    }),
  );
  expect(read).toEqual({ chunk: 2, hits: [], sent: ["s"] });
});

test("an abort ends a keychain read at once, without waiting for the keychain", async () => {
  zc.decryptCompact.mockReturnValueOnce(new Promise(() => {}));
  const abort = new AbortController();
  const read = chunkChannel(abort.signal).run({
    key: { account: "u1" },
    chunk: 3,
    pool: "orchard",
  });
  await vi.waitFor(() =>
    expect(zc.decryptCompact).toHaveBeenLastCalledWith(
      expect.objectContaining({ chunk: 3 }),
    ),
  );
  abort.abort(new Error("stopped"));
  await expect(read).rejects.toThrow("stopped");
});

test("a keychain that never answers is asked once more, then the crawl fails", async () => {
  vi.useFakeTimers();
  zc.decryptCompact.mockReturnValue(new Promise(() => {}));
  const crawl = crawlChunks({
    key: { account: "u1" },
    pool: "orchard",
    from: 0,
    to: 0,
    onChunk: vi.fn(),
  });
  const failed = expect(crawl).rejects.toThrow(
    "No answer in 300000 ms from orchard chunk 0 via the Keychain",
  );

  await vi.advanceTimersByTimeAsync(299_000);
  expect(zc.decryptCompact).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(zc.decryptCompact).toHaveBeenCalledTimes(2);
  expect(warn).toHaveBeenCalledWith(
    "[sync] reading orchard chunk 0 via the Keychain once more",
    expect.anything(),
  );
  await vi.advanceTimersByTimeAsync(300_000);
  await failed;
});

test("a link worker that never answers is killed, and its chunk read in a fresh one", async () => {
  vi.useFakeTimers();
  const read = chunkChannel().run({
    key: { ufvk: "uview-link" },
    chunk: 5,
    pool: "ironwood",
  });

  await vi.advanceTimersByTimeAsync(300_000);
  expect(workers).toHaveLength(2);
  expect(workers[0].terminate).toHaveBeenCalled();
  const fresh = workers[1];
  expect(fresh.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ chunk: 5 }),
  );
  const answer = { chunk: 5, hits: [], sent: [] };
  fresh.onmessage!(new MessageEvent("message", { data: answer }));
  expect(await read).toEqual(answer);
});

test("an abort just before the deadline wins, and starts no fresh worker", async () => {
  vi.useFakeTimers();
  const abort = new AbortController();
  const read = chunkChannel(abort.signal).run({
    key: { ufvk: "uview-link" },
    chunk: 3,
    pool: "ironwood",
  });
  const stopped = expect(read).rejects.toThrow("stopped");

  await vi.advanceTimersByTimeAsync(299_999);
  abort.abort(new Error("stopped"));
  await vi.advanceTimersByTimeAsync(1);
  await stopped;
  await vi.advanceTimersByTimeAsync(600_000);
  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
});

test("a read's own error isn't asked again", async () => {
  vi.useFakeTimers();
  zc.decryptCompact.mockRejectedValue(new Error("locked"));
  await expect(
    chunkChannel().run({ key: { account: "u1" }, chunk: 3, pool: "orchard" }),
  ).rejects.toThrow("locked");
  expect(zc.decryptCompact).toHaveBeenCalledTimes(1);

  const read = chunkChannel().run({
    key: { ufvk: "uview-link" },
    chunk: 3,
    pool: "ironwood",
  });
  const failed = expect(read).rejects.toThrow("boom");
  workers[0].onmessage!(
    new MessageEvent("message", { data: { error: "boom" } }),
  );
  await failed;
  await vi.advanceTimersByTimeAsync(600_000);
  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
});

test("a keychain read stuck fetching is cancelled by the deadline, then by an abort", async () => {
  vi.useFakeTimers();
  indexer.fetchChunk.mockReturnValue(new Promise(() => {}));
  const abort = new AbortController();
  const read = chunkChannel(abort.signal).run({
    key: { account: "u1" },
    chunk: 3,
    pool: "orchard",
  });
  const stopped = expect(read).rejects.toThrow("stopped");

  await vi.advanceTimersByTimeAsync(300_000);
  expect(indexer.fetchChunk).toHaveBeenCalledTimes(2);
  const [first, second] = indexer.fetchChunk.mock.calls.map(
    (call) => call[3] as AbortSignal,
  );
  expect(first.aborted).toBe(true);
  expect(second.aborted).toBe(false);

  abort.abort(new Error("stopped"));
  await stopped;
  expect(second.aborted).toBe(true);
});

test("chunks reach onChunk newest-first, a retried one once, its late first answer dropped", async () => {
  vi.useFakeTimers();
  const asks = heldReads();
  const onChunk = vi.fn();
  const crawl = crawlChunks({
    key: { account: "u1" },
    pool: "orchard",
    from: 6,
    to: 9,
    workers: () => 2,
    onChunk,
  });
  await flush();
  expect(asks.map((a) => a.chunk)).toEqual([9, 8]);
  for (const i of [1, 2, 3]) {
    asks[i].resolve(noHits);
    await flush();
  }
  expect(asks.map((a) => a.chunk)).toEqual([9, 8, 7, 6]);
  // 9 holds the rest back.
  expect(onChunk).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(300_000);
  expect(asks.map((a) => a.chunk)).toEqual([9, 8, 7, 6, 9]);
  asks[4].resolve({ ...noHits, digest: "second" });
  await flush();
  asks[0].resolve({ ...noHits, digest: "late" });
  await flush();
  await expect(crawl).resolves.toBeUndefined();
  expect(onChunk.mock.calls.map(([r]) => r.chunk)).toEqual([9, 8, 7, 6]);
  expect(onChunk.mock.calls[0][0].tried.digest).toBe("second");
});

test("once a chunk fails the crawl, the others stop and deliver nothing", async () => {
  vi.useFakeTimers();
  const asks = heldReads();
  const onChunk = vi.fn();
  const crawl = crawlChunks({
    key: { account: "u1" },
    pool: "orchard",
    from: 0,
    to: 9,
    workers: () => 2,
    onChunk,
  });
  const failed = expect(crawl).rejects.toThrow("locked");
  await flush();
  asks[0].resolve(noHits);
  await flush();
  asks[1].resolve(noHits);
  await flush();
  expect(asks.map((a) => a.chunk)).toEqual([9, 8, 7, 6]);

  asks[3].reject(new Error("locked"));
  await failed;
  // 7's channel was stopped; its answer comes too late.
  asks[2].resolve(noHits);
  await vi.advanceTimersByTimeAsync(700_000);
  expect(onChunk.mock.calls.map(([r]) => r.chunk)).toEqual([9, 8]);
  expect(asks).toHaveLength(4);
});
