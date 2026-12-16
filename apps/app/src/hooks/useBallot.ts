import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { VotePicks, VoteStatus } from "@zillions/keychain-types";
import { useCallback } from "react";
import { keychain, retryUnlessLocked } from "../lib/keychain/keychain";
import { useWallet } from "./useWallet";

export type { VotePicks };

/** A Keychain from before voting has none of its calls. */
export const keychainVotes = () => typeof keychain().castVote === "function";

/** A Keychain from before it kept casts until the site queued them. */
export const keychainUnsent = () =>
  typeof keychain().unsentVotes === "function";

export const voteStatusQuery = (
  account: string,
  poll: string,
  enabled = true,
) =>
  queryOptions({
    queryKey: ["voteStatus", account, poll],
    enabled,
    queryFn: (): Promise<VoteStatus> =>
      keychainVotes()
        ? keychain().voteStatus({ account, poll })
        : Promise.resolve({ draft: {}, voted: [] }),
    retry: retryUnlessLocked,
  });

const empty: VoteStatus = { draft: {}, voted: [] };

/**
 * This account's ballot in a poll, as the Keychain keeps it: the picks not
 * cast yet, and which proposals have a vote in. How they were voted stays in
 * the Keychain until the user asks for it with the password.
 */
export function useBallot(roundId: string, enabled = true) {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const query = voteStatusQuery(wallet.id, roundId, enabled);
  const status = useQuery(query);

  const save = useMutation({
    mutationFn: (draft: VotePicks) =>
      keychain().saveVoteDraft({ account: wallet.id, poll: roundId, draft }),
    // Back to what the Keychain holds if it refused.
    onError: () => queryClient.invalidateQueries({ queryKey: query.queryKey }),
  });
  const { mutate } = save;

  const choose = useCallback(
    (proposal: number, option: number) => {
      const current = queryClient.getQueryData(query.queryKey) ?? empty;
      const draft = { ...current.draft, [proposal]: option };
      queryClient.setQueryData(query.queryKey, { ...current, draft });
      mutate(draft);
    },
    [queryClient, query.queryKey, mutate],
  );

  return { ballot: status.data ?? empty, status, choose };
}
