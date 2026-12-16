/**
 * VoteRecords: per account and poll, the poll's voting key, the picks not
 * cast yet, and how each proposal was voted. Encrypted with the vault's
 * session key like the approval log: how someone voted is theirs alone, and
 * the vote chain only ever publishes totals.
 */
import type { KVStore } from "@zillions/storage";
import {
  bytesToBase64,
  type CastVote,
  type UnsentVote,
  type VotePicks,
  type VotePoll,
} from "@zillions/types";

import type { CryptoRecord } from "../crypto/crypto";
import type { VaultService } from "../vault";

const RECORDS_KEY = "polls";

export type PollRecord = {
  /** Set at the first cast, with the voting key. */
  poll?: VotePoll;
  /**
   * The poll's voting key, base64. Random, not derived from the seed, so
   * it's never rebuilt: lose it, and the proposals left can't be voted.
   */
  hotkey?: string;
  draft: VotePicks;
  votes: { proposal: number; option: number; at: number }[];
  /** Zatoshi delegated to the voting key at the first cast. */
  weight?: string;
  /**
   * Casts handed to a site that hasn't confirmed it queued them: a tab closed
   * before then would lose them, and their proposals can't be voted again.
   */
  unsent?: { origin: string; cast: CastVote }[];
};

type Records = Record<string, PollRecord>;

const keyOf = (account: string, poll: string) => `${account}:${poll}`;

const newHotkey = (): string =>
  bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));

export class VoteRecords {
  /** Read-modify-write; run one at a time or one overwrites another. */
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: KVStore<CryptoRecord>,
    private readonly vaultService: VaultService
  ) {}

  async get(account: string, poll: string): Promise<PollRecord | undefined> {
    return (await this.all())[keyOf(account, poll)];
  }

  /** The record of `poll`, made with a fresh voting key the first time. */
  async open(
    account: string,
    poll: VotePoll
  ): Promise<PollRecord & { hotkey: string }> {
    const record = await this.update(account, poll.id, (record) => ({
      draft: {},
      votes: [],
      ...record,
      hotkey: record?.hotkey ?? newHotkey(),
      poll,
    }));
    return record as PollRecord & { hotkey: string };
  }

  async saveDraft(account: string, poll: string, draft: VotePicks): Promise<void> {
    await this.update(account, poll, (record) => ({
      votes: [],
      ...record,
      draft,
    }));
  }

  /**
   * Records votes on proposals not voted yet, and keeps their cast until
   * `origin` confirms it queued it; a vote is never changed.
   */
  async addVotes(
    account: string,
    poll: string,
    votes: { proposal: number; option: number }[],
    weight: string,
    unsent: { origin: string; cast: CastVote }
  ): Promise<void> {
    const at = Date.now();
    await this.update(account, poll, (record) => {
      if (!record) throw new Error("No voting record for this poll");
      const voted = new Set(record.votes.map((v) => v.proposal));
      const fresh = votes.filter((v) => !voted.has(v.proposal));
      const draft = { ...record.draft };
      for (const v of fresh) delete draft[v.proposal];
      return {
        ...record,
        draft,
        votes: [...record.votes, ...fresh.map((v) => ({ ...v, at }))],
        weight: record.weight ?? weight,
        unsent: [...(record.unsent ?? []), unsent],
      };
    });
  }

  /** `origin`'s unconfirmed casts in polls still open, across `account`'s polls. */
  async unsent(account: string, origin: string, now = Date.now()): Promise<UnsentVote[]> {
    return Object.entries(await this.all()).flatMap(([key, { poll, unsent }]) =>
      key.startsWith(`${account}:`) && poll && poll.endTime * 1000 > now
        ? (unsent ?? [])
            .filter((u) => u.origin === origin)
            .map((u) => ({ poll, cast: u.cast }))
        : []
    );
  }

  /** `origin` queued cast `id`: no need to keep it any longer. */
  async markQueued(account: string, poll: string, origin: string, id: string): Promise<void> {
    await this.update(account, poll, (record) => {
      if (!record) throw new Error("No voting record for this poll");
      return {
        ...record,
        unsent: record.unsent?.filter((u) => u.origin !== origin || u.cast.id !== id),
      };
    });
  }

  /**
   * Runs `rekey` (a password change) with no write in between, then
   * re-encrypts every record under the new key: a voting key lost here can't
   * be made again.
   */
  reseal<T extends { ok: boolean }>(rekey: () => Promise<T>): Promise<T> {
    const next = this.tail.then(async () => {
      const records = await this.all();
      const result = await rekey();
      if (result.ok) await this.write(records);
      return result;
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  /**
   * Records sealed under a key the vault no longer has (a lost vault made
   * again over a surviving IndexedDB) read as none, so voting and password
   * changes keep working. Their voting keys are gone with that key anyway.
   */
  private async all(): Promise<Records> {
    const sealed = await this.store.get(RECORDS_KEY);
    try {
      return (await this.vaultService.reveal<Records>(sealed)) ?? {};
    } catch (e) {
      if (await this.vaultService.isLocked()) throw e;
      console.warn("Vote records unreadable; starting empty", e);
      return {};
    }
  }

  private update(
    account: string,
    poll: string,
    change: (record: PollRecord | undefined) => PollRecord
  ): Promise<PollRecord> {
    const next = this.tail.then(async () => {
      const records = await this.all();
      const key = keyOf(account, poll);
      const record = change(records[key]);
      await this.write({ ...records, [key]: record });
      return record;
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  private async write(records: Records): Promise<void> {
    await this.store.set(
      RECORDS_KEY,
      await this.vaultService.encryptSensitiveData(records)
    );
  }
}
