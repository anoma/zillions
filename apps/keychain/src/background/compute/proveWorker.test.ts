import { expect, it, vi } from "vitest";

// Not cross-origin isolated, so the worker proves on one thread.
vi.mock("@zillions/zcore/pkg/mt/zcore.js", () => ({ default: vi.fn() }));
vi.mock("../crypto/network", () => ({ getNetwork: () => "main" }));
// A post-quantum payment's PCZT opens with these bytes.
const PQ = 0x5a;
vi.mock("@zillions/zcore", () => ({
  default: vi.fn(async () => {}),
  needs_sapling_params: vi.fn(() => false),
  warm_prover: vi.fn(),
  is_pq_pczt: vi.fn((pczt: Uint8Array) => pczt[0] === PQ),
  // As the real ones return it: `raw` a plain number array.
  prove_pczt: vi.fn(() => ({ txid: "ab", raw: [1, 2, 3], expiry_height: 9 })),
  pq_prove_pczt: vi.fn(() => ({ txid: "pq", raw: [4], expiry_height: 9 })),
}));

it("hands back a proven transaction's bytes as a transferable Uint8Array", async () => {
  const sent: { msg: unknown; transfer?: Transferable[] }[] = [];
  const self = {
    location: { origin: "chrome-extension://id" },
    onmessage: null as ((e: { data: unknown }) => Promise<void>) | null,
    postMessage: (msg: unknown, transfer?: Transferable[]) => {
      // What a real worker does: refuses anything in the list it can't transfer.
      sent.push({ msg: structuredClone(msg, { transfer }), transfer });
    },
  };
  vi.stubGlobal("self", self);
  const { startProveWorker } = await import("./proveWorker");
  startProveWorker();

  await self.onmessage!({ data: { op: "prove", pczt: new Uint8Array([7]) } });

  const [{ msg }] = sent;
  expect(msg).toEqual({
    ok: { txid: "ab", raw: new Uint8Array([1, 2, 3]), expiry_height: 9 },
  });
});

it("proves a post-quantum payment with its own prover", async () => {
  const sent: unknown[] = [];
  const self = {
    location: { origin: "chrome-extension://id" },
    onmessage: null as ((e: { data: unknown }) => Promise<void>) | null,
    postMessage: (msg: unknown) => sent.push(msg),
  };
  vi.stubGlobal("self", self);
  // The worker reads `self` as it loads.
  vi.resetModules();
  const { startProveWorker } = await import("./proveWorker");
  startProveWorker();

  await self.onmessage!({ data: { op: "prove", pczt: new Uint8Array([PQ]) } });

  expect(sent).toEqual([{ ok: { txid: "pq", raw: new Uint8Array([4]), expiry_height: 9 } }]);
});
