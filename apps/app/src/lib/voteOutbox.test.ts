// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Note } from "./wallet/types";

type Submit = (submission: string) => Promise<void>;
type Share = (server: string, payload: string) => Promise<void>;

const HOUR = 3_600_000;
const NOW = 1_000 * HOUR;

describe("snapshotNotes", () => {
  const note = (fields: Partial<Note>): Note =>
    ({
      pool: "ironwood",
      value: 100,
      height: 10,
      position: 1,
      nf_mine: "nf",
      spend: { status: "unspent" },
      ...fields,
    }) as Note;

  test("counts Ironwood notes held at the snapshot, and nothing else", async () => {
    const { snapshotNotes } = await import("./voting");
    const notes = [
      note({ nf_mine: "held" }),
      note({ nf_mine: "orchard", pool: "orchard" }),
      note({ nf_mine: "sapling", pool: "sapling" }),
      note({ nf_mine: "later", height: 21 }),
      note({
        nf_mine: "spent-before",
        spend: { status: "spent", at: { height: 15, tx_index: 0 } },
      }),
      note({
        nf_mine: "spent-after",
        spend: { status: "spent", at: { height: 25, tx_index: 0 } },
      }),
      note({ nf_mine: "unchecked", spend: { status: "unchecked" } }),
    ];
    expect(snapshotNotes(notes, 20).map((n) => n.nullifier)).toEqual([
      "held",
      "spent-after",
      "unchecked",
    ]);
  });
});

describe("the outbox", () => {
  let outbox: typeof import("./voteOutbox");
  const cast = (proposals: number[]) => ({
    id: `cast-${proposals.join("-")}`,
    voted: proposals,
    weight: "100",
    submission: `sub-${proposals.join("-")}`,
    shares: proposals.map((p) => ({ proposal: p, payload: `share-${p}` })),
  });

  beforeEach(async () => {
    localStorage.clear();
    vi.resetModules();
    outbox = await import("./voteOutbox");
  });

  test("queues a cast once, however often it's handed back", () => {
    const time = { startsAt: NOW, endsAt: NOW + 10 * HOUR };
    expect(outbox.enqueue("acct", "poll", time, cast([1, 2]), NOW)).toBe(true);
    expect(outbox.enqueue("acct", "poll", time, cast([1, 2]), NOW)).toBe(true);
    expect(outbox.outbox().submissions).toHaveLength(1);
    expect(outbox.outbox().shares).toHaveLength(2);
  });

  test("says when a cast couldn't be kept, so the Keychain holds on to it", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const time = { startsAt: NOW, endsAt: NOW + 10 * HOUR };
    expect(outbox.enqueue("acct", "poll", time, cast([1]), NOW)).toBe(false);
    vi.restoreAllMocks();
  });

  test("sends a share at a random time, but at once near the end", () => {
    const poll = { startsAt: NOW, endsAt: NOW + 10 * HOUR };
    // The poll's last 40% is kept for retries.
    expect(outbox.sendTime(NOW, poll, 0)).toBe(NOW);
    expect(outbox.sendTime(NOW, poll, 1)).toBe(NOW + 6 * HOUR);
    // At most its last 6 hours.
    const long = { startsAt: NOW, endsAt: NOW + 100 * HOUR };
    expect(outbox.sendTime(NOW, long, 1)).toBe(NOW + 94 * HOUR);
    expect(outbox.sendTime(NOW + 7 * HOUR, poll, 0.5)).toBe(NOW + 7 * HOUR);
  });

  test("sends the vote, then each share until two helpers confirm it", async () => {
    const submit = vi.fn<Submit>(async () => {});
    const share = vi.fn<Share>(async () => {});
    outbox.enqueue(
      "acct",
      "poll",
      { startsAt: NOW - 10 * HOUR, endsAt: NOW + 2 * HOUR },
      cast([1]),
      NOW,
    );
    // Inside the last stretch, so the share is due at once.
    expect(outbox.outbox().shares[0].sendAt).toBe(NOW);

    expect(await outbox.deliver(NOW, { submit, share })).toBe(true);
    expect(submit).toHaveBeenCalledWith("sub-1");
    expect(share).toHaveBeenCalledTimes(1);
    expect(outbox.pending(outbox.outbox(), "acct", "poll")).toEqual({
      submissions: 0,
      shares: 1,
    });

    expect(await outbox.deliver(NOW, { submit, share })).toBe(false);
    expect(share.mock.calls.map((c) => c[0])).toEqual(["helper-a", "helper-b"]);
  });

  test("holds the shares until their vote is sent, and keeps trying", async () => {
    const submit = vi.fn<Submit>(async () => {
      throw new Error("offline");
    });
    const share = vi.fn<Share>(async () => {});
    outbox.enqueue(
      "acct",
      "poll",
      { startsAt: NOW - 10 * HOUR, endsAt: NOW + HOUR },
      cast([1, 2]),
      NOW,
    );
    await outbox.deliver(NOW, { submit, share });
    expect(share).not.toHaveBeenCalled();
    expect(outbox.pending(outbox.outbox(), "acct", "poll").submissions).toBe(1);

    submit.mockResolvedValue(undefined);
    await outbox.deliver(NOW + 1, { submit, share });
    expect(outbox.pending(outbox.outbox(), "acct", "poll").submissions).toBe(0);
    expect(share).toHaveBeenCalledTimes(2);
  });

  test("tries another helper after a failure, and the failed one later", async () => {
    const share = vi.fn<Share>(async (server) => {
      if (server === "helper-a") throw new Error("down");
    });
    const submit = vi.fn<Submit>(async () => {});
    outbox.enqueue(
      "acct",
      "poll",
      { startsAt: NOW - 10 * HOUR, endsAt: NOW + HOUR },
      cast([1]),
      NOW,
    );
    await outbox.deliver(NOW, { submit, share });
    // Waits before retrying after a failure.
    await outbox.deliver(NOW + 1, { submit, share });
    expect(share).toHaveBeenCalledTimes(1);

    await outbox.deliver(NOW + 60_000, { submit, share });
    await outbox.deliver(NOW + 120_000, { submit, share });
    expect(share.mock.calls.map((c) => c[0])).toEqual([
      "helper-a",
      "helper-b",
      "helper-c",
    ]);
    expect(outbox.outbox().shares).toEqual([]);
  });

  test("drops what voting's end made pointless", async () => {
    const submit = vi.fn<Submit>(async () => {
      throw new Error("offline");
    });
    outbox.enqueue(
      "acct",
      "poll",
      { startsAt: NOW - 10 * HOUR, endsAt: NOW + HOUR },
      cast([1]),
      NOW,
    );
    expect(
      await outbox.deliver(NOW + 2 * HOUR, { submit, share: vi.fn() }),
    ).toBe(false);
    expect(outbox.outbox()).toEqual({ submissions: [], shares: [] });
  });
});
