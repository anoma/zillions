/**
 * Runtime validators for IPC responses.
 *
 * The transport returns an `unknown` from the other realm; these guards verify
 * its shape before the UI trusts it as a typed `IpcResponse<K>`. Dependency-free
 * — each validator asserts only the fields the Setup flow consumes.
 */
import type {
  PcztSummary,
  SiteAccount,
  ZCashKeychainAccount,
} from "@zillions/types";

import type {
  AccountStore,
  ApprovalLogEntry,
  ActiveAccount,
  ConnectedSite,
  DerivedAccount,
  DeviceSignTx,
  IpcKind,
  IpcResponse,
  LockState,
  MnemonicValidation,
  ResetPasswordResult,
  StoredAccount,
} from "./contract";

class ResponseShapeError extends Error {
  constructor(kind: string, detail: string) {
    super(`Malformed IPC response for "${kind}": ${detail}`);
    this.name = "ResponseShapeError";
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

const isAccountStore = (v: unknown): v is AccountStore =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.alias === "string" &&
  typeof v.address === "string" &&
  typeof v.owner === "string" &&
  typeof v.type === "string";

const isDerivedAccount = (v: unknown): v is DerivedAccount =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.alias === "string" &&
  typeof v.address === "string" &&
  typeof v.type === "string";

const isMnemonicValidation = (v: unknown): v is MnemonicValidation =>
  isRecord(v) && typeof v.isValid === "boolean";

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

const isConnectedSiteArray = (v: unknown): v is ConnectedSite[] =>
  Array.isArray(v) &&
  v.every(
    (x) =>
      isRecord(x) &&
      typeof x.origin === "string" &&
      typeof x.accountId === "string" &&
      isStringArray(x.shared)
  );

const isStoredAccount = (v: unknown): v is StoredAccount =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.alias === "string" &&
  typeof v.address === "string" &&
  typeof v.owner === "string" &&
  typeof v.type === "string";

const isStoredAccountArray = (v: unknown): v is StoredAccount[] =>
  Array.isArray(v) && v.every(isStoredAccount);

const isLockState = (v: unknown): v is LockState =>
  isRecord(v) &&
  typeof v.passwordInitialized === "boolean" &&
  typeof v.isLocked === "boolean";

const isResetPasswordResult = (v: unknown): v is ResetPasswordResult =>
  isRecord(v) &&
  (v.ok === true ||
    (v.ok === false && (v.error === "bad-password" || v.error === "keystore")));

const isActiveAccountOrNull = (v: unknown): v is ActiveAccount | null =>
  v === null ||
  (isRecord(v) && typeof v.id === "string" && typeof v.type === "string");

const isPublicAccount = (v: unknown): v is ZCashKeychainAccount =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.alias === "string" &&
  typeof v.address === "string";

const isSiteAccount = (v: unknown): v is SiteAccount =>
  isRecord(v) && isPublicAccount(v.transparent) && isPublicAccount(v.shielded);

// Outputs must say whose they are: the approval's "Sending ..." line rests on it.
const isOutputArray = (v: unknown): boolean =>
  Array.isArray(v) &&
  v.every((o) => isRecord(o) && typeof o.mine === "boolean");

const isDeviceSignTxOrNull = (v: unknown): v is DeviceSignTx | null =>
  v === null ||
  (isRecord(v) &&
    typeof v.device === "string" &&
    typeof v.pczt === "string" &&
    typeof v.hdIndex === "number" &&
    typeof v.viewingKey === "string");

const isPcztSummary = (v: unknown): v is PcztSummary =>
  isRecord(v) &&
  typeof v.fee === "string" &&
  Array.isArray(v.transparentInputs) &&
  isOutputArray(v.transparentOutputs) &&
  Array.isArray(v.saplingInputs) &&
  isOutputArray(v.saplingOutputs) &&
  Array.isArray(v.orchardInputs) &&
  isOutputArray(v.orchardOutputs) &&
  Array.isArray(v.ironwoodInputs) &&
  isOutputArray(v.ironwoodOutputs);

const isApprovalLogEntry = (v: unknown): v is ApprovalLogEntry =>
  isRecord(v) &&
  typeof v.id === "string" &&
  typeof v.at === "number" &&
  typeof v.origin === "string" &&
  typeof v.kind === "string" &&
  typeof v.outcome === "string";

/**
 * Validate (and narrow) a raw response for a given channel. Throws
 * `ResponseShapeError` if the background returned something off-contract.
 */
export const validateResponse = <K extends IpcKind>(
  kind: K,
  value: unknown
): IpcResponse<K> => {
  switch (kind) {
    case "vault/isPasswordInitialized":
      if (typeof value !== "boolean")
        throw new ResponseShapeError(kind, "expected boolean");
      return value as IpcResponse<K>;

    case "vault/createPassword":
    case "vault/lock":
    case "keyring/setActiveAccount":
    case "keyring/deleteAccount":
    case "dapp/connect":
    case "dapp/disconnect":
    case "dapp/switchAccount":
    case "approvals/submitOpenLinkKey":
    case "approvals/submitVote":
    case "dapp/saveVoteDraft":
    case "dapp/voteQueued":
    case "approvals/resolveConnection":
    case "approvals/resolveDisconnection":
    case "approvals/revokeConnection":
    case "approvals/submitSignTx":
    case "approvals/rejectSignTx":
    case "approvals/submitSwitchAccount":
    case "approvals/clearLog":
    case "settings/setAutoLock":
    case "settings/setSyncWhileLocked":
      // void — accept undefined/null
      return undefined as IpcResponse<K>;

    case "settings/getAutoLock":
      if (typeof value !== "number")
        throw new ResponseShapeError(kind, "expected number");
      return value as IpcResponse<K>;

    case "settings/getSyncWhileLocked":
      if (typeof value !== "boolean")
        throw new ResponseShapeError(kind, "expected boolean");
      return value as IpcResponse<K>;

    case "approvals/log":
      if (!Array.isArray(value) || !value.every(isApprovalLogEntry))
        throw new ResponseShapeError(kind, "expected ApprovalLogEntry[]");
      return value as IpcResponse<K>;

    case "vault/lockState":
      if (!isLockState(value))
        throw new ResponseShapeError(kind, "expected LockState");
      return value as IpcResponse<K>;

    case "vault/unlock":
    case "vault/checkPassword":
    case "vault/lost":
    case "vault/requiresAuth":
    case "dapp/isConnected":
    case "dapp/isLocked":
    case "approvals/isConnectionApproved":
      if (typeof value !== "boolean")
        throw new ResponseShapeError(kind, "expected boolean");
      return value as IpcResponse<K>;

    case "dapp/sign":
      if (typeof value !== "string")
        throw new ResponseShapeError(kind, "expected string (base64 PCZT)");
      return value as IpcResponse<K>;

    case "dapp/decryptCompact":
      if (!isRecord(value) || !Array.isArray(value.hits) || typeof value.digest !== "string")
        throw new ResponseShapeError(kind, "expected CompactChunk");
      return value as IpcResponse<K>;

    case "dapp/decryptFull":
      if (!isRecord(value) || !Array.isArray(value.hits) || !Array.isArray(value.sent))
        throw new ResponseShapeError(kind, "expected FullChunk");
      return value as IpcResponse<K>;

    case "dapp/accountInfo":
      if (
        !isRecord(value) ||
        !isStringArray(value.pools) ||
        typeof value.storageKey !== "string"
      )
        throw new ResponseShapeError(kind, "expected AccountInfo");
      return value as IpcResponse<K>;

    case "dapp/transparentAddresses":
      if (!isStringArray(value))
        throw new ResponseShapeError(kind, "expected string[]");
      return value as IpcResponse<K>;

    case "dapp/sendTransaction":
    case "dapp/claimLink":
      if (
        !isRecord(value) ||
        typeof value.txid !== "string" ||
        typeof value.raw !== "string" ||
        typeof value.expiryHeight !== "number"
      )
        throw new ResponseShapeError(kind, "expected ProvedTx");
      return value as IpcResponse<K>;

    case "dapp/castVote":
      if (
        !isRecord(value) ||
        typeof value.id !== "string" ||
        !Array.isArray(value.voted) ||
        typeof value.weight !== "string" ||
        typeof value.submission !== "string" ||
        !Array.isArray(value.shares)
      )
        throw new ResponseShapeError(kind, "expected CastVote");
      return value as IpcResponse<K>;

    case "dapp/voteStatus":
      if (!isRecord(value) || !isRecord(value.draft) || !Array.isArray(value.voted))
        throw new ResponseShapeError(kind, "expected VoteStatus");
      return value as IpcResponse<K>;

    case "dapp/revealVotes":
      if (!Array.isArray(value))
        throw new ResponseShapeError(kind, "expected VoteRecord");
      return value as IpcResponse<K>;

    case "dapp/unsentVotes":
      if (!Array.isArray(value))
        throw new ResponseShapeError(kind, "expected UnsentVote[]");
      return value as IpcResponse<K>;

    case "approvals/queryVote":
      if (
        !isRecord(value) ||
        (value.kind !== "cast" && value.kind !== "reveal") ||
        !isRecord(value.poll) ||
        !Array.isArray(value.choices)
      )
        throw new ResponseShapeError(kind, "expected PendingVote");
      return value as IpcResponse<K>;

    case "dapp/freshAddress":
      if (typeof value !== "string")
        throw new ResponseShapeError(kind, "expected string (address)");
      return value as IpcResponse<K>;

    case "dapp/sealLinkKey":
    case "dapp/openLinkKey":
      if (typeof value !== "string")
        throw new ResponseShapeError(kind, "expected string (base64 seal)");
      return value as IpcResponse<K>;

    case "dapp/openLinkKeys":
      if (!Array.isArray(value) || !value.every((k) => typeof k === "string"))
        throw new ResponseShapeError(kind, "expected string[] (base64 keys)");
      return value as IpcResponse<K>;

    case "approvals/queryPcztSummary":
      if (!isPcztSummary(value))
        throw new ResponseShapeError(kind, "expected PcztSummary");
      return value as IpcResponse<K>;

    case "approvals/queryDeviceSignTx":
      if (!isDeviceSignTxOrNull(value))
        throw new ResponseShapeError(kind, "expected DeviceSignTx | null");
      return value as IpcResponse<K>;

    case "dapp/account":
      if (value !== null && !isSiteAccount(value))
        throw new ResponseShapeError(kind, "expected SiteAccount | null");
      return value as IpcResponse<K>;

    case "approvals/connectedSites":
      if (!isConnectedSiteArray(value))
        throw new ResponseShapeError(kind, "expected ConnectedSite[]");
      return value as IpcResponse<K>;

    case "vault/resetPassword":
      if (!isResetPasswordResult(value))
        throw new ResponseShapeError(kind, "expected ResetPasswordResult");
      return value as IpcResponse<K>;

    case "keyring/revealMnemonic":
      if (typeof value !== "string")
        throw new ResponseShapeError(kind, "expected string");
      return value as IpcResponse<K>;

    case "keyring/revealSpendingKey":
      if (
        !isRecord(value) ||
        typeof value.orchard !== "string" ||
        typeof value.sapling !== "string"
      )
        throw new ResponseShapeError(kind, "expected SpendingKeys");
      return value as IpcResponse<K>;

    case "keyring/renameAccount":
      if (!isStoredAccount(value))
        throw new ResponseShapeError(kind, "expected StoredAccount");
      return value as IpcResponse<K>;

    case "keyring/queryAccounts":
      if (!isStoredAccountArray(value))
        throw new ResponseShapeError(kind, "expected StoredAccount[]");
      return value as IpcResponse<K>;

    case "keyring/getActiveAccount":
      if (!isActiveAccountOrNull(value))
        throw new ResponseShapeError(kind, "expected ActiveAccount | null");
      return value as IpcResponse<K>;

    case "keyring/generateMnemonic":
      if (!isStringArray(value))
        throw new ResponseShapeError(kind, "expected string[]");
      return value as IpcResponse<K>;

    case "keyring/validateMnemonic":
      if (!isMnemonicValidation(value))
        throw new ResponseShapeError(kind, "expected MnemonicValidation");
      return value as IpcResponse<K>;

    case "keyring/saveAccountSecret":
      if (!isAccountStore(value))
        throw new ResponseShapeError(kind, "expected AccountStore");
      return value as IpcResponse<K>;

    case "keyring/deriveShieldedAccount":
      if (!isDerivedAccount(value))
        throw new ResponseShapeError(kind, "expected DerivedAccount");
      return value as IpcResponse<K>;

    case "keyring/saveDeviceAccount":
      if (
        !isRecord(value) ||
        !isAccountStore(value.parentAccount) ||
        (value.shieldedAccount !== undefined &&
          !isDerivedAccount(value.shieldedAccount)) ||
        typeof value.alreadyImported !== "boolean"
      )
        throw new ResponseShapeError(kind, "expected saved device account");
      return value as IpcResponse<K>;

    default: {
      // Exhaustiveness: if a channel is added to the contract without a
      // validator, this line fails to compile.
      const _never: never = kind;
      throw new ResponseShapeError(String(_never), "no validator registered");
    }
  }
};
