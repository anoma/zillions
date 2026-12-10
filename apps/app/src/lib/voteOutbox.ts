/**
 * What's left to send of the votes cast in this browser: a submission the
 * vote chain hasn't taken yet, and the shares the helper servers get over
 * time until voting ends. Kept in localStorage so a reload, or a closed tab,
 * picks up where it stopped.
 *
 * Nothing here says how anyone voted: the Keychain's payloads are opaque and
 * encrypted to the poll. They only name the proposals voted on, which the
 * Keychain tells this site anyway.
 *
 * The Keychain keeps each cast until told the vote chain took it, so one
 * lost from here (cleared storage, a tab closed before it was queued) is
 * queued again on the next visit; see useRecoverResults.
 */
import type { CastVote } from "@zillions/keychain-types";
import { confirmResult } from "./keychain/keychain";
import { helperServers, sendShare, submitVotes } from "./voting";

export type QueuedShare = {
  id: string;
  account: string;
  poll: string;
  proposal: number;
  payload: string;
  /** When to send it, ms since the epoch. */
  sendAt: number;
  /** When voting ends, ms: a share after that counts for nothing. */
  endsAt: number;
  /** Helper servers that confirmed it. */
  confirmed: string[];
  /** Helper servers that failed it, most recent last. */
  failed: string[];
  /** Not before then, after a failure. */
  retryAt?: number;
};

/** A cast the vote chain hasn't taken yet, or the Keychain hasn't heard it took. */
export type QueuedSubmission = {
  account: string;
  poll: string;
  cast: CastVote;
  endsAt: number;
  /** The vote chain took it. */
  sent?: boolean;
};

type Send = {
  submit: typeof submitVotes;
  share: typeof sendShare;
  confirm?: typeof confirmResult;
};

type Outbox = { submissions: QueuedSubmission[]; shares: QueuedShare[] };

const KEY = "vote:outbox";

/** A share counts as delivered once this many helper servers confirm it. */
export const CONFIRMATIONS = 2;

const RETRY_MS = 30_000;
const HOUR = 3_600_000;

let cached: Outbox | undefined;
const listeners = new Set<() => void>();

function read(): Outbox {
  if (!cached) {
    try {
      cached = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? undefined;
    } catch {
      // Unreadable: nothing left to send.
    }
    cached ??= { submissions: [], shares: [] };
  }
  return cached;
}

function write(next: Outbox) {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Full or blocked storage: sending goes on until the page closes.
  }
  listeners.forEach((l) => l());
}

export function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Another tab sending: its writes land here as storage events.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cached = undefined;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export const outbox = read;

/**
 * When to send a share: at a random time before voting ends, so the moment a
 * vote went in says nothing about it, but leaving the poll's last 40% (at
 * most 6 hours) for retries. Inside that stretch, at once.
 */
export function sendTime(
  now: number,
  { startsAt, endsAt }: { startsAt: number; endsAt: number },
  random = Math.random(),
) {
  const latest = endsAt - Math.min(0.4 * (endsAt - startsAt), 6 * HOUR);
  return now >= latest ? now : now + random * (latest - now);
}

/** Queues a cast, once: its submission first, then its shares. */
export function enqueue(
  account: string,
  poll: string,
  /** When voting opened and ends, ms. */
  time: { startsAt: number; endsAt: number },
  cast: CastVote,
  now = Date.now(),
) {
  const { endsAt } = time;
  // Another tab may have queued it since the last storage event.
  cached = undefined;
  const { submissions, shares } = read();
  if (submissions.some((s) => s.cast.submission === cast.submission)) return;
  write({
    submissions: [...submissions, { account, poll, cast, endsAt }],
    shares: [
      ...shares,
      ...cast.shares.map((s, i) => ({
        id: `${poll}:${now}:${i}`,
        account,
        poll,
        proposal: s.proposal,
        payload: s.payload,
        sendAt: sendTime(now, time),
        endsAt,
        confirmed: [],
        failed: [],
      })),
    ],
  });
}

const delivered = (s: QueuedShare) => s.confirmed.length >= CONFIRMATIONS;

/** The helper server to try next: one that hasn't confirmed it, least recently failed first. */
export function nextServer(share: QueuedShare): string | undefined {
  const open = helperServers.filter((h) => !share.confirmed.includes(h));
  const fresh = open.filter((h) => !share.failed.includes(h));
  if (fresh.length) return fresh[0];
  return [...open].sort(
    (a, b) => share.failed.lastIndexOf(a) - share.failed.lastIndexOf(b),
  )[0];
}

/**
 * Sends what's due: submissions first (a share before its vote is
 * meaningless), then shares whose time came. Drops what voting's end made
 * pointless. Returns whether anything is left.
 */
export function deliver(
  now = Date.now(),
  send: Send = { submit: submitVotes, share: sendShare },
): Promise<boolean> {
  // One tab at a time: two would send a share to the same helper and count
  // its confirmation twice. jsdom has no locks.
  return typeof navigator.locks?.request === "function"
    ? navigator.locks.request("vote:outbox", () => deliverNow(now, send))
    : deliverNow(now, send);
}

async function deliverNow(now: number, send: Send): Promise<boolean> {
  const confirm = send.confirm ?? confirmResult;
  cached = undefined;
  update(once);
  for (const sub of read().submissions) {
    if (sub.endsAt <= now) continue;
    if (!sub.sent) {
      try {
        await send.submit(sub.cast.submission);
      } catch {
        continue;
      }
      update((o) => ({
        ...o,
        submissions: o.submissions.map((s) =>
          s.cast.submission === sub.cast.submission ? { ...s, sent: true } : s,
        ),
      }));
    }
    // Kept until the Keychain drops its copy, or the next visit sends it again.
    try {
      await confirm(sub.cast.resultId);
    } catch {
      continue;
    }
    update((o) => ({
      ...o,
      submissions: o.submissions.filter(
        (s) => s.cast.submission !== sub.cast.submission,
      ),
    }));
  }

  const waiting = new Set(
    read()
      .submissions.filter((s) => !s.sent)
      .map((s) => s.poll),
  );
  for (const share of read().shares) {
    if (
      waiting.has(share.poll) ||
      delivered(share) ||
      share.endsAt <= now ||
      share.sendAt > now ||
      (share.retryAt ?? 0) > now
    ) {
      continue;
    }
    const server = nextServer(share);
    if (!server) continue;
    let ok = true;
    try {
      await send.share(server, share.payload);
    } catch {
      ok = false;
    }
    update((o) => ({
      ...o,
      shares: o.shares.map((s) =>
        s.id !== share.id
          ? s
          : ok
            ? {
                ...s,
                confirmed: s.confirmed.includes(server)
                  ? s.confirmed
                  : [...s.confirmed, server],
                retryAt: undefined,
              }
            : { ...s, failed: [...s.failed, server], retryAt: now + RETRY_MS },
      ),
    }));
  }

  update((o) => ({
    submissions: o.submissions.filter((s) => s.endsAt > now),
    shares: o.shares.filter((s) => s.endsAt > now && !delivered(s)),
  }));
  const left = read();
  return left.submissions.length > 0 || left.shares.length > 0;
}

function update(change: (o: Outbox) => Outbox) {
  write(change(read()));
}

/** Two tabs that both queued one cast: each submission and share once. */
function once({ submissions, shares }: Outbox): Outbox {
  const first = <T>(key: (x: T) => string) => {
    const seen = new Set<string>();
    return (x: T) => !seen.has(key(x)) && Boolean(seen.add(key(x)));
  };
  return {
    submissions: submissions.filter(
      first<QueuedSubmission>((s) => s.cast.submission),
    ),
    shares: shares.filter(first<QueuedShare>((s) => s.payload)),
  };
}

/** What's still to send for `account`'s votes in `poll`. */
export function pending(o: Outbox, account: string, poll: string) {
  const mine = <T extends { account: string; poll: string }>(x: T) =>
    x.account === account && x.poll === poll;
  return {
    submissions: o.submissions.filter((s) => mine(s) && !s.sent).length,
    shares: o.shares.filter(mine).length,
  };
}
