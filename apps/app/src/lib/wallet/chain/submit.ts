/**
 * The last leg of every transaction: the keychain builds, signs and proves
 * it, holding the keys that takes, and this page broadcasts it through
 * lightwalletd.
 */

import {
  base64ToBytes,
  type ProveStage as KeychainProveStage,
  type ProvedTx,
} from "@zillions/keychain-types";
import { confirmResult } from "../../keychain/keychain";
import { minedBy } from "./blockTime";
import { fetchTransaction, sendTransaction } from "./lightwalletd";

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Proves but never broadcasts, for testing sends with real notes. Dev builds
 * only: `vite build` ignores it.
 */
const DRY_RUN = import.meta.env.DEV && import.meta.env.VITE_DRY_RUN === "true";
if (DRY_RUN) {
  console.log("[submit] dry run is on: sends are proven, never broadcast");
}

/** The slow steps of a submission, in order; any the transaction doesn't need are skipped. */
export type ProveStage = KeychainProveStage | "broadcast";

/**
 * Broadcasts a transaction the keychain proved; returns it raw, with its id
 * and expiry height. One the node already has counts as sent: the Keychain
 * keeps each proved transaction until told it was broadcast, so a page that
 * closed in between, or another tab, may broadcast it again.
 */
export async function broadcastTransaction(
  proved: ProvedTx,
  onStage: (stage: ProveStage) => void = () => {},
) {
  const raw = base64ToBytes(proved.raw);
  onStage("broadcast");
  if (DRY_RUN) {
    console.log(
      `[submit] dry run, not broadcast: txid ${proved.txid}, raw ${hex(raw)}`,
    );
    // Or the next visit would broadcast what the Keychain kept of it.
    await confirmResult(proved.resultId).catch(console.warn);
    // Thrown, not returned: the wallet then holds no notes as spent.
    throw new Error("Dry run: the transaction was proven but not broadcast");
  }
  try {
    await sendTransaction(raw);
  } catch (e) {
    const known = await fetchTransaction(proved.txid).then(
      () => true,
      () => false,
    );
    if (!known) throw e;
  }
  // Sent either way: a failed confirm only means it's broadcast again later.
  await confirmResult(proved.resultId).catch(console.warn);
  return {
    txid: proved.txid,
    raw,
    expiryHeight: minedBy(proved.expiryHeight),
  };
}
