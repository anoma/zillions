import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { keychain, retryUnlessLocked } from "../lib/keychain/keychain";
import { deliver, enqueue, outbox, subscribe } from "../lib/voteOutbox";
import { VOTING } from "../lib/voting";
import { keychainUnsent } from "./useBallot";
import { useWallet } from "./useWallet";

const EVERY_MS = 30_000;

/**
 * Sends what's left of the votes cast in this browser while any page of the
 * app is open: a reload or a closed tab picks up where it stopped.
 */
export function useDeliverVotes() {
  useEffect(() => {
    if (!VOTING) return;
    let running = false;
    const tick = () => {
      if (running) return;
      running = true;
      void deliver()
        .catch(console.warn)
        .finally(() => (running = false));
    };
    tick();
    const timer = setInterval(tick, EVERY_MS);
    // A vote just cast is sent at once, not on the next tick.
    const unsubscribe = subscribe(tick);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);
}

/**
 * Queues the casts the Keychain still holds for this site: ones whose tab
 * closed before it queued them. Runs again on focus, so an unlock picks them up.
 */
export function useRecoverVotes() {
  const wallet = useWallet();
  useQuery({
    queryKey: ["unsentVotes", wallet.id],
    enabled: VOTING && keychainUnsent(),
    queryFn: async () => {
      const unsent = await keychain().unsentVotes({ account: wallet.id });
      for (const { poll, cast } of unsent) {
        // When it opened isn't kept: share times spread from now instead.
        const time = { startsAt: Date.now(), endsAt: poll.endTime * 1000 };
        if (enqueue(wallet.id, poll.id, time, cast)) {
          await keychain().voteQueued({
            account: wallet.id,
            poll: poll.id,
            id: cast.id,
          });
        }
      }
      return unsent.length;
    },
    retry: retryUnlessLocked,
  });
}

export function useOutbox() {
  return useSyncExternalStore(subscribe, outbox);
}
