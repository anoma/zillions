/**
 * Payments the Keychain proved for a page that closed before broadcasting
 * them. Never broadcast unasked: the user may have made the payment again.
 * One that can't be mined any more (expired, or its notes spent since) is
 * dropped without asking.
 */
import {
  base64ToBytes,
  type KeptTxSummary,
  type PendingResult,
  type ProvedTx,
} from "@zillions/keychain-types";
import initZcore, { parse_transaction } from "@zillions/zcore";
import { confirmResult, pendingResults } from "./keychain/keychain";
import { GRACE_MS } from "./recoverResults";
import { fetchSpent } from "./wallet/chain/indexer";
import { fetchLatestHeight } from "./wallet/chain/lightwalletd";
import { broadcastTransaction } from "./wallet/chain/submit";
import { NETWORK } from "./wallet/config";
import type { PendingActivity } from "./wallet/types";
import type { Wallet } from "./wallet/wallet";

export type KeptPayment = {
  id: string;
  tx: ProvedTx;
  summary?: KeptTxSummary;
};

type KeptWallet = Pick<Wallet, "id" | "spendsSpent" | "submit">;

type Deps = {
  list: () => Promise<PendingResult[]>;
  confirm: (id: string) => Promise<void>;
  tip: () => Promise<number>;
  /** Whether a claim's link note is spent: claimed, by this page or anyone. */
  claimed: (tx: ProvedTx, tip: number) => Promise<boolean>;
};

const hexBytes = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

async function linkClaimed(tx: ProvedTx, tip: number) {
  await initZcore();
  const { nullifiers } = parse_transaction(
    NETWORK,
    tip,
    base64ToBytes(tx.raw),
  ) as { nullifiers: string[] };
  // A claim spends the one link note, always in Ironwood.
  const spent = await fetchSpent("ironwood", hexBytes(nullifiers.join("")));
  return spent.some(Boolean);
}

const live: Deps = {
  list: pendingResults,
  confirm: confirmResult,
  tip: fetchLatestHeight,
  claimed: linkClaimed,
};

/** `wallet`'s kept payments worth asking about, oldest first. */
export async function keptPayments(
  wallet: KeptWallet,
  now = Date.now(),
  deps: Deps = live,
): Promise<KeptPayment[]> {
  const kept = (await deps.list()).flatMap((r) =>
    r.kind === "tx" && r.account === wallet.id && now - r.at >= GRACE_MS
      ? [r]
      : [],
  );
  if (kept.length === 0) return [];
  const tip = await deps.tip();
  const ask: KeptPayment[] = [];
  for (const { id, tx, summary } of kept) {
    const expired = tx.expiryHeight > 0 && tip >= tx.expiryHeight;
    const superseded =
      !expired &&
      (summary?.purpose === "claim"
        ? await deps.claimed(tx, tip)
        : await wallet.spendsSpent(tx));
    if (expired || superseded) {
      await deps.confirm(id);
    } else {
      ask.push({ id, tx, summary });
    }
  }
  return ask;
}

/** What history lists for a kept send, and what it returns to the account. */
export function receiptOf(summary: KeptTxSummary | undefined): {
  change: { shielded: bigint; transparent: bigint };
  receipt: Omit<PendingActivity, "timestamp">;
} {
  const change = {
    shielded: BigInt(summary?.change.shielded ?? 0),
    transparent: BigInt(summary?.change.transparent ?? 0),
  };
  const value = BigInt(summary?.amount ?? 0);
  const fee = BigInt(summary?.fee ?? 0);
  const from = {
    pool: summary?.fromTransparent ? "transparent" : "shielded",
  } as const;
  if (!summary || summary.to) {
    return {
      change,
      receipt: {
        tx_type: "Sent",
        value: -value,
        fee,
        from,
        to: { address: summary?.to ?? "" },
        link: summary?.link ? true : undefined,
      },
    };
  }
  if (summary.fromTransparent) {
    return {
      change,
      receipt: {
        tx_type: "Shielded",
        value,
        fee,
        from,
        to: { pool: "shielded" },
      },
    };
  }
  return {
    change,
    receipt:
      change.transparent > 0n
        ? {
            tx_type: "Unshielded",
            value,
            fee,
            from,
            to: { pool: "transparent" },
          }
        : {
            tx_type: "Migrated",
            value,
            fee,
            from,
            to: { pool: "shielded" },
          },
  };
}

/**
 * Broadcasts a kept payment as the page that asked would have, which tells
 * the Keychain it was sent. A send is recorded as pending, its notes held.
 */
export async function sendKept(wallet: KeptWallet, payment: KeptPayment) {
  if (payment.summary?.purpose === "claim") {
    await broadcastTransaction(payment.tx);
    return;
  }
  const { change, receipt } = receiptOf(payment.summary);
  await wallet.submit(payment.tx, change, receipt);
}

/** Lets the Keychain drop a kept payment the user doesn't want sent. */
export const discardKept = (payment: KeptPayment) => confirmResult(payment.id);
