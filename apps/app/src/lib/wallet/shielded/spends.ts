/**
 * Which of our notes were spent, from the indexer's `/nullifiers` chunks:
 * each note is checked against every nullifier revealed since it was
 * created, then placed at its spending transaction.
 */

import { nullifiers_spent } from "@zillions/zcore";

import {
  fetchNullifierChunk,
  fetchSpent,
  NF_CHUNK_SIZE,
  SPENT_BATCH,
} from "../chain/indexer";
import type { Note } from "../types";

/** Notes' nullifiers as the indexer takes them: 32 bytes each, back to back. */
export const packNullifiers = (notes: Note[]) =>
  Uint8Array.from(
    notes.flatMap((n) => n.nf_mine.match(/../g)!.map((b) => parseInt(b, 16))),
  );

/**
 * The tail chunks one run has read, by `pool:chunk`: a tail is cached for 3 s
 * only, and a run checks many notes against it.
 */
export type NullifierTails = Map<string, Uint8Array>;

/** A nullifier chunk: the tail read once per run, a full one left to the HTTP cache since it never changes. */
async function nullifierChunk(
  pool: Note["pool"],
  chunk: number,
  tails: NullifierTails,
) {
  const key = `${pool}:${chunk}`;
  const held = tails.get(key);
  if (held) return held;
  const body = await fetchNullifierChunk(pool, chunk);
  // Variant 1, raw: the tail.
  if (body?.[0] === 1) tails.set(key, body);
  return body;
}

/**
 * The first nullifier a note's spend can be: past those it was checked
 * against, else its own position (Orchard, Ironwood), else 0 (Sapling).
 */
const firstUnchecked = (note: Note) =>
  note.spend.status === "unspent" && note.spend.checked !== undefined
    ? note.spend.checked
    : note.pool === "sapling"
      ? 0
      : note.position;

type NullifierCheck = {
  hits: { nf: number; index: number }[];
  count: number;
  frozen: boolean;
};

/**
 * Marks each of `notes` spent if its nullifier was revealed, or unspent as of
 * the newest nullifier read. Stops early once `signal` aborts.
 */
export async function checkSpends(
  notes: Note[],
  signal: AbortSignal,
  tails: NullifierTails = new Map(),
) {
  for (const pool of new Set(notes.map((n) => n.pool))) {
    let left = notes
      .filter((n) => n.pool === pool)
      .map((note) => ({ note, from: firstUnchecked(note) }));
    const first = Math.min(...left.map((l) => l.from));
    for (let chunk = Math.floor(first / NF_CHUNK_SIZE); left.length; chunk++) {
      if (signal.aborted) return;
      const end = (chunk + 1) * NF_CHUNK_SIZE;
      const asked = left.filter((l) => l.from < end);
      if (!asked.length) continue;
      const body = await nullifierChunk(pool, chunk, tails);
      const check: NullifierCheck = body
        ? nullifiers_spent(body, packNullifiers(asked.map((l) => l.note)))
        : { hits: [], count: 0, frozen: false };
      const spent = new Set(check.hits.map((h) => asked[h.nf].note));
      for (const note of spent) note.spend = { status: "spent" };
      left = left.filter((l) => !spent.has(l.note));
      if (!check.frozen) {
        const checked = chunk * NF_CHUNK_SIZE + check.count;
        for (const { note } of left)
          note.spend = { status: "unspent", checked };
        break;
      }
    }
  }
}

/**
 * Places each spent note not placed yet at its spending transaction. One the
 * indexer can't place yet stays unplaced, and is asked about next sync.
 * ponytail: asks `/spent`, which tells the indexer which spent nullifiers are
 * ours, until it serves `/{pool}/locators/{chunk}`.
 */
export async function locateSpends(notes: Note[], signal: AbortSignal) {
  const unplaced = notes.filter(
    (n) => n.spend.status === "spent" && !n.spend.at,
  );
  for (const pool of new Set(unplaced.map((n) => n.pool))) {
    const ours = unplaced.filter((n) => n.pool === pool);
    for (let i = 0; i < ours.length; i += SPENT_BATCH) {
      if (signal.aborted) return;
      const batch = ours.slice(i, i + SPENT_BATCH);
      const places = await fetchSpent(pool, packNullifiers(batch));
      batch.forEach((note, j) => {
        const at = places[j];
        if (at) note.spend = { status: "spent", at };
      });
    }
  }
}
