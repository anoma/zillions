/**
 * Casting votes: the delegation the spending key signs (once per poll), then
 * a proof and the helper shares per vote.
 *
 * A stand-in until `zcore` carries the voting circuits (spike E18 in
 * docs/design/voting-experiments.md): it waits about as long as the real
 * proofs take and returns random payloads, so the vote chain the site talks to
 * must be a mock too. Nothing here holds or returns a choice in the clear.
 */
import { bytesToBase64, type VoteStage } from "@zillions/types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const payload = (bytes: number) =>
  bytesToBase64(crypto.getRandomValues(new Uint8Array(bytes)));

/** Helper servers each vote's shares go to. */
const SHARES_PER_VOTE = 3;

export type CastInput = {
  /** The account's seed and ZIP-32 index: its spending key signs the delegation. */
  seed: Uint8Array;
  hdIndex: number;
  /** The poll's voting key, base64. */
  hotkey: string;
  /** False after the poll's first cast: the delegation is done then. */
  delegate: boolean;
  votes: { proposal: number; option: number }[];
};

export async function castVotes(
  { delegate, votes }: CastInput,
  onStage: (stage: VoteStage) => void
): Promise<{
  submission: string;
  shares: { proposal: number; payload: string }[];
}> {
  onStage("voting-key");
  await sleep(400);
  if (delegate) {
    onStage("delegation-proof");
    await sleep(1_100);
  }
  onStage("vote-proofs");
  await sleep(550 * votes.length);
  return {
    submission: payload(1_024),
    shares: votes.flatMap((v) =>
      Array.from({ length: SHARES_PER_VOTE }, () => ({
        proposal: v.proposal,
        payload: payload(160),
      }))
    ),
  };
}
