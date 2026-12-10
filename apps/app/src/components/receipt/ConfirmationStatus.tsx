import { GoCheckCircle } from "react-icons/go";
import { useGetTransactionHistory } from "../../hooks/useGetTransactionHistory";
import {
  clock,
  LATE,
  type PendingTx,
  usePendingProgress,
} from "../../hooks/usePendingProgress";
import { ClockIcon } from "../../icons/ClockIcon";
import { ExpiredStatus } from "./ExpiredStatus";

/**
 * `tx` awaiting its block with the time left, followed in history until it's
 * mined, then "Transaction completed", or until it expires.
 */
export function ConfirmationStatus({ tx }: { tx: PendingTx }) {
  const { left } = usePendingProgress(tx);
  const status = useGetTransactionHistory().data?.find(
    (h) => h.txid === tx.txid,
  )?.status;
  const mined = status === "Confirmed";
  if (status === "Expired") return <ExpiredStatus />;
  return (
    <div
      role="status"
      className="min-h-16 px-4 py-3 flex items-center gap-3 rounded-[10px] bg-white dark:bg-card font-medium"
    >
      {mined ? (
        <>
          <GoCheckCircle
            aria-hidden="true"
            className="size-5.5 shrink-0 text-green"
          />
          <div className="text-xs">Transaction completed</div>
        </>
      ) : (
        <>
          <ClockIcon aria-hidden="true" className="size-5.5 shrink-0" />
          <div className="flex-1">
            <div className="text-xs">Awaiting Zcash confirmation</div>
            <div className="text-[10px] text-gray-500">
              {left === undefined ? LATE : "Updates automatically"}
            </div>
          </div>
          {left !== undefined && (
            <div className="text-right">
              <div className="text-lg leading-tight tabular-nums">
                {clock(left)}
              </div>
              <div className="text-[10px] text-gray-500">Est. time left</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
