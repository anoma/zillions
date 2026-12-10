import type { CastVote, VotePoll } from "./vote";
import type { ProvedTx } from "./wallet";

/** What a kept transaction does, read from it before proving; amounts in zatoshi. */
export type KeptTxSummary = {
  /** "claim": a payment link claimed into the account. */
  purpose: "send" | "claim";
  /** Paid to others; with no payment, what moves within the account. */
  amount: string;
  fee: string;
  /** The first address paid that isn't the account's. */
  to?: string;
  /** Its one payment funds a payment link sealed here. */
  link?: boolean;
  /** It spends transparent coins. */
  fromTransparent: boolean;
  /** What comes back to the account. */
  change: { shielded: string; transparent: string };
};

/**
 * A result the Keychain finished for a site and keeps, encrypted, until the
 * site confirms it sent it: a page closed while the Keychain worked sends it
 * on its next visit. The Keychain makes no network calls, so the site judges
 * when one has expired, and confirms it to drop it.
 */
export type PendingResult = {
  id: string;
  /** The shielded account it was made for. */
  account: string;
  /** Milliseconds since the epoch. */
  at: number;
} & (
  | {
      kind: "tx";
      tx: ProvedTx;
      /** Absent when the Keychain couldn't read the transaction. */
      summary?: KeptTxSummary;
    }
  | { kind: "vote"; poll: VotePoll; vote: CastVote }
);
