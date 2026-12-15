import { beforeEach, expect, it, vi } from "vitest";
import type { SendPlan } from "./send";

const planPq = vi.hoisted(() => vi.fn());
vi.mock("@zillions/zcore", () => ({
  default: vi.fn(async () => {}),
  plan_pq_payment: planPq,
}));

vi.mock("./chain/indexer", () => ({
  CHUNK_SIZE: 1000,
  fetchTreeTip: vi.fn(),
  fetchTreeChunk: vi.fn(async () => new Uint8Array()),
}));

const { fetchTreeTip } = await import("./chain/indexer");
const tipOf = (size: number) => ({ size, body: new Uint8Array() });

/** A plan spending one Ironwood note at `position`. */
const planAt = (position: number) =>
  ({
    fee: 0,
    steps: [
      {
        notes: [{ pool: "ironwood", position }],
        inputs: [{ pool: "ironwood" }],
        payments: [],
        change: [],
      },
    ],
  }) as unknown as SendPlan;

const settle = () => new Promise((resolve) => setTimeout(resolve));

// The tip cache is module state: a fresh module per test.
let send: typeof import("./send");
beforeEach(async () => {
  vi.useRealTimers();
  vi.mocked(fetchTreeTip).mockReset();
  vi.resetModules();
  send = await import("./send");
  vi.spyOn(console, "log").mockImplementation(() => {});
});

it("reuses a prefetched tip until it's stale or short of the notes", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.mocked(fetchTreeTip).mockResolvedValue(tipOf(50));

  send.prefetchTrees(planAt(10));
  send.prefetchTrees(planAt(20));
  await settle();
  expect(fetchTreeTip).toHaveBeenCalledTimes(1);

  // A note past the cached tip needs a newer one.
  vi.mocked(fetchTreeTip).mockResolvedValue(tipOf(100));
  send.prefetchTrees(planAt(60));
  await settle();
  expect(fetchTreeTip).toHaveBeenCalledTimes(2);

  vi.advanceTimersByTime(5 * 60_000);
  send.prefetchTrees(planAt(60));
  await settle();
  expect(fetchTreeTip).toHaveBeenCalledTimes(3);
});

it("tells a plan that spends Orchard notes, in any step, from one that doesn't", () => {
  const spending = (...pools: string[][]) =>
    send.spendsOrchard({
      steps: pools.map((step) => ({
        notes: step.map((pool, position) => ({ pool, position })),
      })),
    } as unknown as SendPlan);
  expect(spending(["orchard", "orchard"])).toBe(true);
  expect(spending(["ironwood", "orchard"])).toBe(true);
  expect(spending(["sapling"], ["orchard"])).toBe(true);
  expect(spending(["ironwood", "sapling"])).toBe(false);
  // Transparent coins are inputs, never notes.
  expect(spending([])).toBe(false);
  expect(send.spendsOrchard(undefined)).toBe(false);
});

it("fetches again after a failed tip", async () => {
  vi.mocked(fetchTreeTip).mockRejectedValueOnce(new Error("504"));
  vi.mocked(fetchTreeTip).mockResolvedValue(tipOf(50));
  send.prefetchTrees(planAt(10));
  await settle();
  send.prefetchTrees(planAt(10));
  await settle();
  expect(fetchTreeTip).toHaveBeenCalledTimes(2);
});

it("pays a post-quantum address as zcore quotes it, with the trees its notes need", async () => {
  const quote = planPq.mockReturnValue({
    amount: 50_000,
    fee: 55_000,
    change: 95_000,
    notes: [3],
    coins: [],
  });
  vi.mocked(fetchTreeTip).mockResolvedValue(tipOf(10));
  const wallet = { tip: 1, notes: [], utxos: [] };
  const pay = {
    from: "shielded",
    to: "tu1pq",
    amount: 50_000n,
    pq: true,
  } as const;

  const { tx, plan } = await send.sendTx(wallet, pay, 2);
  expect(quote).toHaveBeenCalledWith("main", wallet, {
    to: "tu1pq",
    amount: 50_000,
    max: false,
    from: "shielded",
  });
  expect(plan.fee).toBe(55_000);
  expect(plan.steps[0]).toMatchObject({
    notes: [{ pool: "ironwood", position: 3 }],
    payments: [{ pool: "transparent", value: 50_000 }],
    change: [{ pool: "ironwood", value: 95_000 }],
  });
  expect(tx).toMatchObject({
    pq: { to: "tu1pq", amount: 50_000, max: false, from: "shielded" },
    changeIndex: 2,
  });
  expect(Object.keys(tx.trees)).toEqual(["ironwood"]);

  quote.mockReturnValue({
    amount: 140_000,
    fee: 60_000,
    change: 0,
    notes: [3],
    coins: [],
  });
  expect(await send.maxSend(wallet, pay)).toBe(140_000n);
  expect(quote).toHaveBeenLastCalledWith(
    "main",
    wallet,
    expect.objectContaining({ max: true }),
  );
});
