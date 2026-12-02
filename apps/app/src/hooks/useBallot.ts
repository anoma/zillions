import { useCallback, useSyncExternalStore } from "react";
import { useWallet } from "./useWallet";

/** Option index per proposal id. */
export type Choices = Record<number, number>;

export type Ballot = {
  /** Picked, not yet cast. */
  choices: Choices;
  /** What was cast, once it was. */
  cast?: { at: number; choices: Choices; weight: string };
};

const empty: Ballot = { choices: {} };
const listeners = new Set<() => void>();
// useSyncExternalStore needs the same object back until it changes.
const snapshots = new Map<string, Ballot>();

function read(key: string): Ballot {
  if (!snapshots.has(key)) {
    let ballot = empty;
    try {
      ballot = JSON.parse(localStorage.getItem(key) ?? "null") ?? empty;
    } catch {
      // Unreadable: start over.
    }
    snapshots.set(key, ballot);
  }
  return snapshots.get(key)!;
}

function write(key: string, ballot: Ballot) {
  snapshots.set(key, ballot);
  try {
    localStorage.setItem(key, JSON.stringify(ballot));
  } catch {
    // Full or blocked storage: the picks last until the page reloads.
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** This account's picks in a poll, kept across visits until they're cast. */
export function useBallot(roundId: string) {
  const wallet = useWallet();
  const key = `vote:ballot:${wallet.id}:${roundId}`;
  const ballot = useSyncExternalStore(subscribe, () => read(key));

  const choose = useCallback(
    (proposalId: number, option: number) => {
      const ballot = read(key);
      write(key, {
        ...ballot,
        choices: { ...ballot.choices, [proposalId]: option },
      });
    },
    [key],
  );

  const markCast = useCallback(
    (weight: bigint) => {
      const { choices } = read(key);
      write(key, {
        choices: {},
        cast: { at: Date.now(), choices, weight: String(weight) },
      });
    },
    [key],
  );

  const reset = useCallback(() => write(key, empty), [key]);

  return { ballot, choose, markCast, reset };
}
