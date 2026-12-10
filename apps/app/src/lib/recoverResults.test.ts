// @vitest-environment jsdom
import type { PendingResult } from "@zillions/keychain-types";
import { beforeEach, expect, test, vi } from "vitest";

const NOW = 1_000_000_000_000;

const vote = (id: string, endTime: number, at = 0): PendingResult => ({
  id,
  account: "acct",
  at,
  kind: "vote",
  poll: { id: "poll", title: "NU7", snapshotHeight: 1, endTime },
  vote: { voted: [1], weight: "1", submission: `sub-${id}`, shares: [] },
});

let recover: typeof import("./recoverResults");
let outbox: typeof import("./voteOutbox");

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  recover = await import("./recoverResults");
  outbox = await import("./voteOutbox");
});

const deps = (kept: PendingResult[]) => ({
  list: async () => kept,
  confirm: vi.fn<(id: string) => Promise<void>>(async () => {}),
});

test("queues a kept vote once, with its id for the outbox to confirm", async () => {
  const d = deps([vote("v", NOW / 1000 + 3600)]);
  expect(await recover.recoverResults(NOW, d)).toBe(true);
  await recover.recoverResults(NOW, d);
  const { submissions } = outbox.outbox();
  expect(submissions).toHaveLength(1);
  expect(submissions[0]).toMatchObject({
    account: "acct",
    poll: "poll",
    endsAt: NOW + 3_600_000,
    cast: { submission: "sub-v", resultId: "v" },
  });
  expect(d.confirm).not.toHaveBeenCalled();
});

test("drops a vote whose poll ended", async () => {
  const d = deps([vote("v", NOW / 1000)]);
  await recover.recoverResults(NOW, d);
  expect(d.confirm).toHaveBeenCalledWith("v");
  expect(outbox.outbox().submissions).toEqual([]);
});

test("leaves a vote the page that asked may still be sending, and every payment", async () => {
  const d = deps([
    vote("fresh", NOW / 1000 + 3600, NOW - recover.GRACE_MS + 1),
    {
      id: "t",
      account: "acct",
      at: 0,
      kind: "tx",
      tx: { txid: "t", raw: "", expiryHeight: 9 },
    },
  ]);
  expect(await recover.recoverResults(NOW, d)).toBe(false);
  expect(outbox.outbox().submissions).toEqual([]);
  expect(d.confirm).not.toHaveBeenCalled();
});
