/**
 * Coinholder voting: a poll's votes are cast through the Keychain, which keeps
 * the poll's voting key and the record of how the account voted. The site
 * relays what reaches the vote chain and never stores a choice.
 */

/** The poll a vote is in, as the site read it from the vote chain. */
export type VotePoll = {
  /** Lowercase hex. */
  id: string;
  title: string;
  snapshotHeight: number;
  /** Unix seconds. */
  endTime: number;
};

/** A proposal and the option picked on it; without `option`, it's left for later. */
export type VoteChoice = {
  proposal: number;
  title: string;
  option?: { index: number; label: string };
};

/** One of the account's Ironwood notes unspent at the snapshot: the voting weight. */
export type VoteNote = {
  /** Hex. */
  nullifier: string;
  /** Zatoshi. */
  value: string;
  position: number;
};

export type CastVoteProps = {
  /** The id of the shielded account voting; the site's own when omitted. */
  account?: string;
  poll: VotePoll;
  /** Every proposal not voted on yet, in ballot order. */
  choices: VoteChoice[];
  notes: VoteNote[];
};

/** What the vote chain and its helper servers get. Opaque payloads, base64. */
export type CastVote = {
  /** Names this cast to `voteQueued`. */
  id: string;
  /** The proposals voted on now. */
  voted: number[];
  /** Zatoshi. */
  weight: string;
  /** Sent to the vote chain once. */
  submission: string;
  /** Sent to helper servers over time; they carry no choice in the clear. */
  shares: { proposal: number; payload: string }[];
};

/** A cast the site hasn't confirmed it queued, as `unsentVotes` hands it back. */
export type UnsentVote = { poll: VotePoll; cast: CastVote };

export type UnsentVotesProps = { account?: string };

export type VoteQueuedProps = VotePollProps & {
  /** The cast's `id`. */
  id: string;
};

/** The slow steps of casting, as each starts. */
export type VoteStage = "voting-key" | "delegation-proof" | "vote-proofs";

export type VotePollProps = {
  account?: string;
  /** The poll's id. */
  poll: string;
};

/** Option index per proposal id. */
export type VotePicks = Record<number, number>;

/**
 * What the site may know without the password: the picks not cast yet and
 * which proposals have a vote in, never how they were cast.
 */
export type VoteStatus = {
  draft: VotePicks;
  voted: number[];
  /** Milliseconds since the epoch, of the latest cast. */
  lastCastAt?: number;
  /** Zatoshi, once cast. */
  weight?: string;
};

export type SaveVoteDraftProps = VotePollProps & { draft: VotePicks };

/** How each proposal was voted, shown after the password. */
export type VoteRecord = { proposal: number; option: number; at: number }[];
