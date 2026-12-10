/**
 * PendingResults: the transactions and votes the Keychain finished for a
 * site, kept until the site confirms it sent them. Only the page that asked
 * hears the answer: if it closed meanwhile, the site's next visit sends what
 * it lost. Encrypted with the vault's session key like the vote records, as
 * a kept vote says how the account voted.
 */
import type { KVStore } from "@zillions/storage";
import type { PendingResult } from "@zillions/types";

import type { CryptoRecord } from "../crypto/crypto";
import type { VaultService } from "../vault";

const RESULTS_KEY = "results";

const TX_KEPT_MS = 24 * 60 * 60_000;

type Kept = PendingResult & { origin: string };

/**
 * Dropped unasked, so a site that never confirms can't fill the store: a
 * transaction expires within the hour, and a vote counts for nothing once its
 * poll ends. Earlier than that is the site's call, as only it reads the chain.
 */
const stale = (result: PendingResult, now: number): boolean =>
  result.kind === "tx"
    ? result.at + TX_KEPT_MS <= now
    : result.poll.endTime * 1000 <= now;

export class PendingResults {
  /** Read-modify-write; run one at a time or one overwrites another. */
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: KVStore<CryptoRecord>,
    private readonly vaultService: VaultService,
    private readonly now: () => number = Date.now
  ) {}

  async add(origin: string, result: PendingResult): Promise<void> {
    await this.update((all) => [
      ...all.filter((r) => !stale(r, this.now())),
      { ...result, origin },
    ]);
  }

  /** `origin`'s results, oldest first. */
  async list(origin: string): Promise<PendingResult[]> {
    const now = this.now();
    return (await this.all())
      .filter((r) => r.origin === origin && !stale(r, now))
      .map(({ origin, ...result }) => result as PendingResult);
  }

  /** Drops result `id` of `origin`; another site's, or none, is a no-op. */
  async confirm(origin: string, id: string): Promise<void> {
    await this.update((all) =>
      all.filter((r) => r.origin !== origin || r.id !== id)
    );
  }

  /**
   * Runs `rekey` (a password change) with no write in between, then
   * re-encrypts every result under the new key.
   */
  reseal<T extends { ok: boolean }>(rekey: () => Promise<T>): Promise<T> {
    const next = this.tail.then(async () => {
      const results = await this.all();
      const result = await rekey();
      if (result.ok) await this.write(results);
      return result;
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  private async all(): Promise<Kept[]> {
    const sealed = await this.store.get(RESULTS_KEY);
    return (await this.vaultService.reveal<Kept[]>(sealed)) ?? [];
  }

  private update(change: (all: Kept[]) => Kept[]): Promise<void> {
    const next = this.tail.then(async () => {
      await this.write(change(await this.all()));
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  private async write(results: Kept[]): Promise<void> {
    await this.store.set(
      RESULTS_KEY,
      await this.vaultService.encryptSensitiveData(results)
    );
  }
}
