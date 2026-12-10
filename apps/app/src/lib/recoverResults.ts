/**
 * Sends the votes the Keychain cast for this site while no page was there to
 * take them: the tab closed, or reloaded, while the Keychain proved. It keeps
 * each result until told it was sent. Payments wait for the user instead
 * (see keptPayments): a vote moves no money, so it goes unasked.
 */
import type { PendingResult } from "@zillions/keychain-types";
import { confirmResult, pendingResults } from "./keychain/keychain";
import { enqueue } from "./voteOutbox";

/** Younger results are left to the page that asked, still sending them. */
export const GRACE_MS = 60_000;

type Deps = {
  list: () => Promise<PendingResult[]>;
  confirm: (id: string) => Promise<void>;
};

const live: Deps = { list: pendingResults, confirm: confirmResult };

/**
 * Queues kept votes, which the outbox confirms once the vote chain takes
 * them, and drops those whose poll ended. One tab at a time: another already
 * at it leaves nothing to do. Returns whether any vote changed state.
 */
export function recoverResults(
  now = Date.now(),
  deps: Deps = live,
): Promise<boolean> {
  return typeof navigator.locks?.request === "function"
    ? navigator.locks.request(
        "results:recover",
        { ifAvailable: true },
        (lock) => (lock ? recoverNow(now, deps) : false),
      )
    : recoverNow(now, deps);
}

async function recoverNow(now: number, deps: Deps): Promise<boolean> {
  let votes = false;
  for (const result of await deps.list()) {
    if (result.kind !== "vote" || now - result.at < GRACE_MS) continue;
    const endsAt = result.poll.endTime * 1000;
    if (endsAt <= now) {
      await deps.confirm(result.id);
    } else {
      // Its opening time isn't kept: its shares go as if it opened now.
      enqueue(
        result.account,
        result.poll.id,
        { startsAt: now, endsAt },
        { ...result.vote, resultId: result.id },
        now,
      );
    }
    votes = true;
  }
  return votes;
}
