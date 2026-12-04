import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchRounds, fetchTally, type Round } from "../lib/vote";
import { mockRound, VOTE_POLL_MOCK } from "../lib/votePollMock";

const voteRounds = queryOptions({
  queryKey: ["voteRounds"],
  queryFn: async ({ signal }) => {
    const rounds = await fetchRounds(signal);
    return VOTE_POLL_MOCK ? [mockRound(), ...rounds] : rounds;
  },
  staleTime: 60_000,
  // fetchRounds already falls back across servers; a retry would ask them all again.
  retry: false,
});

const voteTally = (round: Round | undefined) =>
  queryOptions({
    queryKey: ["voteTally", round?.id],
    queryFn: ({ signal }) => fetchTally(round!.id, signal),
    // Nothing to ask while it's still open.
    enabled: round?.status === "Closed",
    // A closed round's count never changes.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });

export function useVoteRounds() {
  return useQuery(voteRounds);
}

/** A round's results, once counted. */
export function useVoteTally(round: Round | undefined) {
  return useQuery(voteTally(round));
}
