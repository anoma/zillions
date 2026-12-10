import { useEffect } from "react";
import { isLockedError, KeychainEvent } from "../lib/keychain/keychain";
import { queryClient } from "../lib/queryClient";
import { recoverResults } from "../lib/recoverResults";

const EVERY_MS = 30_000;

/**
 * Sends the votes the Keychain cast for a page that closed first, once the
 * site is connected. Asked again now and then, as a page reloaded mid-proof
 * comes back before the Keychain is done.
 */
export function useRecoverResults(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    let running = false;
    const tick = () => {
      if (running) return;
      running = true;
      void recoverResults()
        .then((votes) => {
          if (votes) {
            void queryClient.invalidateQueries({ queryKey: ["voteStatus"] });
          }
        })
        .catch((e) => {
          if (!isLockedError(e)) console.warn(e);
        })
        .finally(() => (running = false));
    };
    tick();
    const timer = setInterval(tick, EVERY_MS);
    window.addEventListener(KeychainEvent.ExtensionUnlocked, tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener(KeychainEvent.ExtensionUnlocked, tick);
    };
  }, [ready]);
}
