import { type ComponentProps, type ReactNode, useState } from "react";
import { GoAlert, GoCheckCircle, GoXCircle } from "react-icons/go";
import { useGetTransactionHistory } from "../hooks/useGetTransactionHistory";
import {
  type PendingTx,
  usePendingProgress,
} from "../hooks/usePendingProgress";
import { SpinnerIcon } from "../icons/SpinnerIcon";
import { TransactionReceiptCard } from "./TransactionReceiptCard";

/**
 * How a receipt's subject stands: done, still under way, failed, or needing
 * attention. Each tone has its own icon and colour.
 */
export type StatusTone = "done" | "busy" | "failed" | "attention";

const TONE_ICONS: Record<StatusTone, ReactNode> = {
  done: (
    <GoCheckCircle aria-hidden="true" className="size-4 shrink-0 text-green" />
  ),
  busy: (
    <SpinnerIcon aria-hidden="true" className="size-4 shrink-0 text-gold" />
  ),
  failed: (
    <GoXCircle aria-hidden="true" className="size-4 shrink-0 text-red-700" />
  ),
  attention: (
    <GoAlert aria-hidden="true" className="size-4 shrink-0 text-gold" />
  ),
};

const TONE_BACKGROUNDS: Record<StatusTone, string> = {
  done: "bg-green/15",
  busy: "bg-gold/15",
  failed: "bg-red-700/10",
  attention: "bg-gold/15",
};

/** The banner above a receipt: `title` in `tone`, with `detail` under it. */
export function StatusBanner({
  tone,
  title,
  detail,
}: {
  tone: StatusTone;
  title: string;
  detail?: string;
}) {
  return (
    <div className="px-10 max-sm:px-6 mt-10">
      <div
        role="status"
        className={`max-w-120 mx-auto px-5 py-4 flex items-center gap-3 rounded-lg transition-colors ${TONE_BACKGROUNDS[tone]}`}
      >
        {TONE_ICONS[tone]}
        <div>
          <div className="text-sm font-semibold">{title}</div>
          {detail && <div className="text-xs text-gray-600">{detail}</div>}
        </div>
      </div>
    </div>
  );
}

/** "Transaction submitted" with `tx`'s time left, followed in history until it's mined, then "Transaction completed". */
function SubmittedBanner({ tx }: { tx: PendingTx }) {
  const { detail } = usePendingProgress(tx);
  const mined = useGetTransactionHistory().data?.some(
    (h) => h.txid === tx.txid && h.status === "Confirmed",
  );
  return mined ? (
    <StatusBanner tone="done" title="Transaction completed" />
  ) : (
    <StatusBanner
      tone="busy"
      title="Transaction submitted"
      detail={`Processing · ${detail}`}
    />
  );
}

/** `tx`'s receipt, with a banner that follows it until it's mined if it's pending as the page opens; `children` go under it. */
export function TransactionReceipt({
  tx,
  children,
}: ComponentProps<typeof TransactionReceiptCard> & { children?: ReactNode }) {
  const [followed] = useState(tx.status === "Pending");
  return (
    <>
      {followed && <SubmittedBanner tx={tx} />}
      <TransactionReceiptCard tx={tx} />
      {children && (
        <div className="px-8 pb-10 max-sm:px-6">
          <div className="isolate mx-auto max-w-120 flex flex-col">
            {children}
          </div>
        </div>
      )}
    </>
  );
}
