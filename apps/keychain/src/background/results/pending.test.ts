import type { PendingResult } from "@zillions/types";
import { beforeEach, describe, expect, it } from "vitest";

import { PendingResults } from "./pending";

const A = "https://a.example";
const B = "https://b.example";
const HOUR = 3_600_000;

let now: number;
let key: string;
let sealed: Map<string, unknown>;
let results: PendingResults;

/** Seals under `key`, as the vault's session key: a reveal under another fails. */
const vault = {
  encryptSensitiveData: async (data: unknown) => ({ key, data: JSON.stringify(data) }),
  reveal: async (s?: { key: string; data: string }) => {
    if (!s) return undefined;
    if (s.key !== key) throw new Error("An error occurred decrypting the Vault");
    return JSON.parse(s.data);
  },
};

const tx = (id: string, at = now): PendingResult => ({
  id,
  account: "acc",
  at,
  kind: "tx",
  tx: { txid: id, raw: "cmF3", expiryHeight: 100, resultId: id },
});

const vote = (id: string, endTime: number): PendingResult => ({
  id,
  account: "acc",
  at: now,
  kind: "vote",
  poll: { id: "aa", title: "NU7", snapshotHeight: 1, endTime },
  vote: { voted: [1], weight: "1", submission: "c3Vi", shares: [], resultId: id },
});

beforeEach(() => {
  now = 1_000 * HOUR;
  key = "old";
  sealed = new Map();
  results = new PendingResults(
    {
      get: async (k: string) => sealed.get(k),
      set: async (k: string, v: unknown) => void sealed.set(k, v),
    } as never,
    vault as never,
    () => now
  );
});

describe("PendingResults", () => {
  it("keeps each site's results apart, oldest first", async () => {
    await results.add(A, tx("1"));
    await results.add(B, tx("2"));
    await results.add(A, tx("3"));
    expect((await results.list(A)).map((r) => r.id)).toEqual(["1", "3"]);
    expect(await results.list(B)).toEqual([tx("2")]);
  });

  it("drops a result once its site confirms it, never another site's", async () => {
    await results.add(A, tx("1"));
    await results.add(B, tx("2"));
    await results.confirm(B, "1");
    await results.confirm(A, "1");
    await results.confirm(A, "unknown");
    expect(await results.list(A)).toEqual([]);
    expect((await results.list(B)).map((r) => r.id)).toEqual(["2"]);
  });

  it("loses no result to adds that overlap", async () => {
    await Promise.all(["1", "2", "3"].map((id) => results.add(A, tx(id))));
    expect(await results.list(A)).toHaveLength(3);
  });

  it("forgets a transaction after a day and a vote once its poll ends", async () => {
    await results.add(A, tx("old", now - 25 * HOUR));
    await results.add(A, tx("new"));
    await results.add(A, vote("open", now / 1000 + 60));
    await results.add(A, vote("ended", now / 1000));
    expect((await results.list(A)).map((r) => r.id)).toEqual(["new", "open"]);
  });

  it("re-seals every result under a new password", async () => {
    await results.add(A, tx("1"));
    const outcome = await results.reseal(async () => {
      key = "new";
      return { ok: true };
    });
    expect(outcome).toEqual({ ok: true });
    expect((await results.list(A)).map((r) => r.id)).toEqual(["1"]);
  });

  it("writes nothing when the password change fails", async () => {
    await results.add(A, tx("1"));
    const before = sealed.get("results");
    await results.reseal(async () => ({ ok: false }));
    expect(sealed.get("results")).toBe(before);
  });
});
