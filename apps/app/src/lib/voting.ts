/**
 * Casting a vote, the app's side: the account's voting weight at a poll's
 * snapshot, and the vote chain the Keychain's votes go to. The Keychain
 * approves, keeps the voting key and proves; this page only relays.
 *
 * The vote chain here is a stand-in, as the Keychain's proofs are (see its
 * background/vote/engine.ts): nothing is sent.
 */
import type { VoteNote } from "@zillions/keychain-types";
import type { Note } from "./wallet/types";

// Temporary: on in every build, so the team can try voting on a deploy
// preview. Back to `import.meta.env.DEV` before this reaches production.
export const VOTING = true;

/**
 * The notes that vote: Ironwood only, as the vote chain counts no other pool,
 * received by the snapshot and not spent by then. A note whose spend the sync
 * hasn't checked yet counts; the vote chain proves each is unspent anyway.
 */
export function snapshotNotes(
  notes: Note[],
  snapshotHeight: number,
): VoteNote[] {
  return notes
    .filter(
      (n) =>
        n.pool === "ironwood" &&
        n.height <= snapshotHeight &&
        !(n.spend.status === "spent" && n.spend.at.height <= snapshotHeight),
    )
    .map((n) => ({
      nullifier: n.nf_mine,
      value: String(n.value),
      position: n.position,
    }));
}

export const weightOf = (notes: VoteNote[]) =>
  notes.reduce((sum, n) => sum + BigInt(n.value), 0n);

/** The helper servers a vote's shares go to. */
export const helperServers = ["helper-a", "helper-b", "helper-c"];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sends the Keychain's votes to the vote chain. */
export async function submitVotes(submission: string): Promise<void> {
  if (!submission) throw new Error("Nothing to send");
  await sleep(1_200);
}

/** Sends one share to helper `server`; resolves once the server confirms it. */
export async function sendShare(
  server: string,
  payload: string,
): Promise<void> {
  if (!helperServers.includes(server) || !payload) {
    throw new Error(`Unknown helper server ${server}`);
  }
  await sleep(250);
}
