import { PROOF_TOO_LARGE } from "@zillions/types";
import { beforeAll, expect, it, vi } from "vitest";

import { PROVER_THREAD_DIED } from "./types";

vi.mock("./gpu", () => ({ gpuSecrets: vi.fn() }));

/** Workers that hold every message until the test answers it. */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  terminated = false;
  posted: unknown[] = [];
  constructor(readonly url: string) {
    FakeWorker.all.push(this);
  }
  postMessage(message: unknown) {
    this.posted.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: unknown) {
    this.onmessage?.({ data });
  }
}
const busy = (url: string) =>
  FakeWorker.all.find((w) => w.url === url && !w.terminated)!;

let pool: typeof import("./pool");
beforeAll(async () => {
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("navigator", { hardwareConcurrency: 1 });
  pool = await import("./pool");
});

const compact = {
  op: "compact",
  ufvk: "uview",
  pool: "orchard",
  chunk: 0,
  body: "",
  from: 0,
  tried: "",
} as const;

it("stops proofs and leaves chunk reads running", async () => {
  const read = pool.runJob(compact, () => {});
  const proof = pool.runJob({ op: "prove", pczt: "" }, () => {});
  await vi.waitFor(() => expect(busy("/prove-worker.js")).toBeDefined());

  pool.stopProving();
  await expect(proof).rejects.toThrow("Keychain is locked");
  busy("/decrypt-worker.js").reply({ ok: { hits: [] } });
  expect(await read).toEqual({ hits: [] });
});

it("stops chunk reads too on a full stop", async () => {
  const read = pool.runJob(compact, () => {});
  pool.stopAll();
  await expect(read).rejects.toThrow("Keychain is locked");
});

it("runs a proof asked for during a warm-up once the keys are built", async () => {
  const stages: string[] = [];
  const warm = pool.runJob({ op: "warm" }, () => {});
  const proof = pool.runJob({ op: "prove", pczt: "" }, (s) => stages.push(s));
  expect(stages).toEqual(["proving-key"]);
  await vi.waitFor(() => expect(busy("/prove-worker.js")).toBeDefined());
  const prover = busy("/prove-worker.js");
  expect(prover.posted).toEqual([{ op: "warm" }]);

  prover.reply({ ok: null });
  await warm;
  await vi.waitFor(() => expect(prover.posted).toHaveLength(2));
  prover.reply({ ok: { txid: "ab", raw: new Uint8Array(), expiry_height: 1 } });
  expect(await proof).toMatchObject({ txid: "ab" });
  pool.stopProving();
});

const proved = (memory?: number) => ({
  ok: { txid: "ab", raw: new Uint8Array(), expiry_height: 1 },
  memory,
});

it("fails a proof at once when one of its pool threads dies", async () => {
  const proof = pool.runJob({ op: "prove", pczt: "" }, () => {});
  await vi.waitFor(() => expect(busy("/prove-worker.js")).toBeDefined());
  const prover = busy("/prove-worker.js");
  const thread = new BroadcastChannel(PROVER_THREAD_DIED);
  thread.postMessage("RuntimeError: unreachable");
  thread.close();
  await expect(proof).rejects.toThrow(PROOF_TOO_LARGE);
  expect(prover.terminated).toBe(true);
});

it("names a trap in the prover's own thread as too large", async () => {
  const proof = pool.runJob({ op: "prove", pczt: "" }, () => {});
  await vi.waitFor(() => expect(busy("/prove-worker.js")).toBeDefined());
  busy("/prove-worker.js").reply({ error: "unreachable" });
  await expect(proof).rejects.toThrow(PROOF_TOO_LARGE);
});

it("keeps the prover after a small proof and lets it go after a large one", async () => {
  const small = pool.runJob({ op: "prove", pczt: "" }, () => {});
  await vi.waitFor(() => expect(busy("/prove-worker.js")).toBeDefined());
  const prover = busy("/prove-worker.js");
  prover.reply(proved(150 * 2 ** 20));
  await small;
  expect(prover.terminated).toBe(false);

  const large = pool.runJob({ op: "prove", pczt: "" }, () => {});
  await vi.waitFor(() => expect(prover.posted).toHaveLength(2));
  prover.reply(proved(1727 * 2 ** 20));
  expect(await large).toMatchObject({ txid: "ab" });
  expect(prover.terminated).toBe(true);
});

it("drops a threaded proof that stops answering, and its worker", async () => {
  vi.stubGlobal("crossOriginIsolated", true);
  vi.useFakeTimers();
  try {
    const proof = pool.runJob({ op: "prove", pczt: "" }, () => {});
    await vi.waitFor(() => expect(busy("/prove-worker.js")).toBeDefined());
    const hung = busy("/prove-worker.js");
    vi.advanceTimersByTime(600_000);
    await expect(proof).rejects.toThrow(PROOF_TOO_LARGE);
    expect(hung.terminated).toBe(true);

    const next = pool.runJob({ op: "prove", pczt: "" }, () => {});
    await vi.waitFor(() => expect(busy("/prove-worker.js")).not.toBe(hung));
    busy("/prove-worker.js").reply({
      ok: { txid: "ab", raw: new Uint8Array(), expiry_height: 1 },
    });
    expect(await next).toMatchObject({ txid: "ab" });
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

