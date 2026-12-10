import { useEffect, useSyncExternalStore } from "react";
import { queryClient } from "../lib/queryClient";
import { deliver, outbox, subscribe } from "../lib/voteOutbox";
import { VOTING } from "../lib/voting";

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
      const queued = outbox().submissions.length;
      void deliver()
        .then(() => {
          // A vote the vote chain took is no longer pending in the Keychain.
          if (outbox().submissions.length < queued) {
            void queryClient.invalidateQueries({ queryKey: ["voteStatus"] });
          }
        })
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

export function useOutbox() {
  return useSyncExternalStore(subscribe, outbox);
}
