import { LuX } from "react-icons/lu";

/** What history's list and a receipt say of a transaction that expired unmined. */
export const EXPIRED_DETAIL = "The funds stayed in your wallet";

/** A receipt's status once its transaction expired unmined: nothing left the wallet. */
export function ExpiredStatus() {
  return (
    <div
      role="status"
      className="min-h-16 px-4 py-3 flex items-center gap-3 rounded-[10px] bg-white dark:bg-card font-medium"
    >
      <LuX aria-hidden="true" className="size-5.5 shrink-0 text-gray-600" />
      <div>
        <div className="text-xs">Expired before it was mined</div>
        <div className="text-[10px] text-gray-500">{EXPIRED_DETAIL}</div>
      </div>
    </div>
  );
}
