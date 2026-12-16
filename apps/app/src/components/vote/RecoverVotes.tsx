import { useRecoverVotes } from "../../hooks/useVoteOutbox";

/** Queues votes cast in a tab that closed too soon; place it where the wallet is ready. */
export function RecoverVotes() {
  useRecoverVotes();
  return null;
}
