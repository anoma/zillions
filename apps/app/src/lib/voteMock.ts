/**
 * Stand-ins for the Keychain's side of a vote, until it can cast one: the
 * voting weight and the steps of casting are made up, and nothing is sent.
 * So voting is offered on the dev server only.
 */

export const VOTING = import.meta.env.DEV;

/** The ZEC this account held at the snapshot, in zatoshi. */
export const mockVotingWeight = 1_284_500_000n;

export type CastStage =
  | { step: "preparing" }
  | { step: "approval" }
  | { step: "proving"; done: number; total: number }
  | { step: "submitting" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Walks through what a real vote does, at roughly the speed it takes: proving
 * the voting weight, the Keychain approval, a proof per vote, then sending.
 */
export async function castVotes(
  count: number,
  onStage: (stage: CastStage) => void,
) {
  onStage({ step: "preparing" });
  await sleep(1500);
  onStage({ step: "approval" });
  await sleep(2500);
  for (let done = 0; done < count; done++) {
    onStage({ step: "proving", done, total: count });
    await sleep(700);
  }
  onStage({ step: "submitting" });
  await sleep(1200);
}
