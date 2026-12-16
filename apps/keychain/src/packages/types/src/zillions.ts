import type { SiteAccount } from "./account";
import type { PcztBase64 } from "./pczt";
import type { GenDisposableSignerResponse, Signer } from "./signer";
import type {
  AccountInfo,
  ClaimLinkProps,
  CompactChunk,
  DecryptCompactProps,
  DecryptFullProps,
  FullChunk,
  ProveStage,
  ProvedTx,
  SendTxProps,
  TransparentAddressesProps,
} from "./wallet";
import type {
  CastVote,
  CastVoteProps,
  SaveVoteDraftProps,
  UnsentVote,
  UnsentVotesProps,
  VotePollProps,
  VoteQueuedProps,
  VoteRecord,
  VoteStage,
  VoteStatus,
} from "./vote";

/**
 * Props for the PCZT sign flow.
 *
 * `pczt` is a base64-encoded PCZT (the postcard bytes from `pczt.serialize()`).
 * `signer` is optional; when omitted the keyring resolves the spend's account.
 */
export type SignProps = {
  signer?: string;
  pczt: PcztBase64;
};

export type OpenLinkKeyProps = {
  sealed: string;
  nk: string;
};

export type BalancesProps = {
  owner: string;
  tokens: string[];
};

export type PersistDisposableSignerProps = {
  address: string;
};

export type ClearDisposableSignerProps = {
  address: string;
};

export interface Zillions {
  connect(chainId?: string): Promise<void>;
  disconnect(chainId?: string): Promise<void>;
  isConnected(chainId?: string): Promise<boolean | undefined>;
  /** Locked, for a site the user connected; any other site hears false. */
  isLocked(): Promise<boolean>;
  /** The account this site is connected with; null when it has no shielded account. */
  account(): Promise<SiteAccount | null>;
  /**
   * Has the user pick, in the Keychain, the account this site uses. Resolves
   * once they confirm; the site hears `AccountChanged` and reads `account()`.
   */
  switchAccount(): Promise<void>;
  /**
   * Sign a PCZT. Returns the signed PCZT as base64 (postcard bytes).
   */
  sign(props: SignProps): Promise<PcztBase64>;
  /**
   * Seal a payment link's key (base64, 32 bytes) to the connected account, for
   * the link's funding memo. Only that account's seed opens it again.
   */
  sealLinkKey(key: string): Promise<string>;
  /**
   * Open a payment link's sealed key (hex, from its funding memo, with the
   * memo's `nk`) after the user approves; resolves with the key, base64.
   */
  openLinkKey(props: OpenLinkKeyProps): Promise<string>;
  /**
   * `openLinkKey` for many links behind one approval; resolves with their
   * keys in order. Missing on older Keychains.
   */
  openLinkKeys?(links: OpenLinkKeyProps[]): Promise<string[]>;
  /** Trial-decrypts a chunk's compact ciphertexts with the account's key. */
  decryptCompact(props: DecryptCompactProps): Promise<CompactChunk>;
  /** Reads a chunk's hits in full, and what the account sent in it. */
  decryptFull(props: DecryptFullProps): Promise<FullChunk>;
  /**
   * The pools, shown transparent index and storage key of the shielded
   * account with id `account`, the site's own when omitted.
   */
  accountInfo(account?: string): Promise<AccountInfo>;
  /** A new shielded address of the account with id `account`, unlinkable to its others. */
  freshAddress(account?: string): Promise<string>;
  transparentAddresses(props: TransparentAddressesProps): Promise<string[]>;
  /**
   * Builds a transaction from the site's wallet snapshot, has the user
   * approve it, signs and proves it; the site broadcasts it.
   */
  sendTransaction(
    props: SendTxProps,
    onStage?: (stage: ProveStage) => void
  ): Promise<ProvedTx>;
  /** Builds and proves a payment link's claim into the site's account. */
  claimLink(
    props: ClaimLinkProps,
    onStage?: (stage: ProveStage) => void
  ): Promise<ProvedTx>;
  /**
   * Has the user approve the votes in `props.choices` (a passkey account in
   * the passkey dialog), then casts them with the poll's voting key; the
   * site relays the result.
   */
  castVote(
    props: CastVoteProps,
    onStage?: (stage: VoteStage) => void
  ): Promise<CastVote>;
  /** The account's picks not cast yet in a poll, and which proposals have a vote in. */
  voteStatus(props: VotePollProps): Promise<VoteStatus>;
  /** Keeps the account's picks in a poll, encrypted, until they're cast. */
  saveVoteDraft(props: SaveVoteDraftProps): Promise<void>;
  /** How the account voted in a poll, after the user enters the password. */
  revealVotes(props: VotePollProps): Promise<VoteRecord>;
  /**
   * Casts this site hasn't confirmed it queued: the Keychain keeps each one
   * until `voteQueued`, so a tab closed mid-cast doesn't lose it.
   */
  unsentVotes(props: UnsentVotesProps): Promise<UnsentVote[]>;
  /** The site has the cast in its outbox; the Keychain lets it go. */
  voteQueued(props: VoteQueuedProps): Promise<void>;
  genDisposableKeypair(): Promise<GenDisposableSignerResponse | undefined>;
  persistDisposableKeypair(props: PersistDisposableSignerProps): Promise<void>;
  clearDisposableKeypair(props: ClearDisposableSignerProps): Promise<void>;
  version: () => string;
}

export type WindowWithZc = Window &
  typeof globalThis & {
    zc: Zillions & {
      getSigner: () => Signer;
    };
  };
