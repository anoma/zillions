import { beforeEach, describe, expect, it, vi } from "vitest";

import { VoteRecords } from "./records";

let sealed: Map<string, unknown>;
let locked: boolean;
let readable: boolean;
let records: VoteRecords;

beforeEach(() => {
  sealed = new Map();
  locked = false;
  readable = true;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  records = new VoteRecords(
    {
      get: async (k: string) => sealed.get(k),
      set: async (k: string, v: unknown) => void sealed.set(k, v),
    } as never,
    {
      isLocked: async () => locked,
      encryptSensitiveData: async (data: unknown) => JSON.stringify(data),
      reveal: async (s?: string) => {
        if (locked) throw new Error("Vault is locked");
        if (!readable) throw new Error("An error occurred decrypting the Vault");
        return s ? JSON.parse(s) : undefined;
      },
    } as never
  );
});

describe("records sealed under a key the vault no longer has", () => {
  beforeEach(async () => {
    await records.saveDraft("acc", "aa", { 1: 0 });
    readable = false;
  });

  it("read as none", async () => {
    expect(await records.get("acc", "aa")).toBeUndefined();
  });

  it("are replaced by the next write", async () => {
    await records.saveDraft("acc", "bb", { 2: 1 });
    readable = true;
    expect(await records.get("acc", "aa")).toBeUndefined();
    expect((await records.get("acc", "bb"))?.draft).toEqual({ 2: 1 });
  });

  it("don't stop a password change", async () => {
    const result = await records.reseal(async () => ({ ok: true }));
    expect(result).toEqual({ ok: true });
  });
});

describe("a cast not confirmed queued", () => {
  const poll = { id: "aa", title: "NU7", snapshotHeight: 100, endTime: 2_000 };
  const cast = { id: "c1", voted: [1], weight: "5", submission: "s", shares: [] };
  const NOW = 1_000_000;

  beforeEach(async () => {
    await records.open("acc", poll);
    await records.addVotes("acc", "aa", [{ proposal: 1, option: 0 }], "5", {
      origin: "https://site.example",
      cast,
    });
  });

  it("goes back to the site that cast it, and only that site", async () => {
    expect(await records.unsent("acc", "https://site.example", NOW)).toEqual([{ poll, cast }]);
    expect(await records.unsent("acc", "https://other.example", NOW)).toEqual([]);
    expect(await records.unsent("other", "https://site.example", NOW)).toEqual([]);
  });

  it("is let go only when that site confirms", async () => {
    await records.markQueued("acc", "aa", "https://other.example", "c1");
    expect(await records.unsent("acc", "https://site.example", NOW)).toHaveLength(1);
    await records.markQueued("acc", "aa", "https://site.example", "c1");
    expect(await records.unsent("acc", "https://site.example", NOW)).toEqual([]);
  });

  it("isn't handed back once voting has ended", async () => {
    expect(await records.unsent("acc", "https://site.example", 2_000_000)).toEqual([]);
  });
});

it("still refuses while the vault is locked", async () => {
  await records.saveDraft("acc", "aa", { 1: 0 });
  locked = true;
  await expect(records.get("acc", "aa")).rejects.toThrow("locked");
});
