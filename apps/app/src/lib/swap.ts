import {
  GetExecutionStatusResponse,
  type TransactionDetails,
} from "@defuse-protocol/one-click-sdk-typescript";
import type { Activity } from "./wallet/types";

/** 1Click's id for ZEC: every swap this wallet makes has it on one side. */
export const ZEC_TOKEN_ASSET_ID = "nep141:zec.omft.near";

const SwapState = GetExecutionStatusResponse.status;

/**
 * What each swap status means. Every status has one: a status the SDK adds
 * fails the build until it's described here.
 */
export const SWAP_STATUS_DESCRIPTIONS: Record<
  GetExecutionStatusResponse.status,
  string
> = {
  [SwapState.PENDING_DEPOSIT]: "Awaiting your token deposit",
  [SwapState.KNOWN_DEPOSIT_TX]: "Deposit transaction detected",
  [SwapState.PROCESSING]: "Swap being executed",
  [SwapState.SUCCESS]: "Tokens delivered to destination address",
  [SwapState.INCOMPLETE_DEPOSIT]: "Deposit below required amount",
  [SwapState.REFUNDED]: "Swap failed, funds returned to refund address",
  [SwapState.FAILED]: "Swap encountered an error",
};

/**
 * Shown in place of the last status once the wallet stopped asking 1Click
 * about a swap that never finished: that status may no longer be true.
 */
export const UNTRACKED_SWAP_DESCRIPTION = "Swap no longer tracked";

/** Where NEAR Intents' explorer shows the swap at `depositAddress`. */
export const swapExplorerUrl = (depositAddress: string) =>
  `https://explorer.near-intents.org/transactions/${depositAddress}`;

/**
 * The transactions in `activities` whose txid is among `hashes`. History
 * holds only this wallet's Zcash transactions, so a hash on another chain, or
 * one sync hasn't found yet, never matches.
 */
export function activitiesOf(
  hashes: TransactionDetails[] | undefined,
  activities: Activity[],
): Activity[] {
  const wanted = new Set((hashes ?? []).map(({ hash }) => hash));
  return activities.filter((tx) => wanted.has(tx.txid));
}

/**
 * The summed `value` of the transactions in `activities` whose txid is among
 * `hashes`, in zatoshi and signed as history signs it.
 */
export function totalValueOf(
  hashes: TransactionDetails[] | undefined,
  activities: Activity[],
): bigint {
  return activitiesOf(hashes, activities).reduce(
    (total, tx) => total + tx.value,
    0n,
  );
}
