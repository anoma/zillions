import { twMerge } from "tailwind-merge";
import { HeldFunds } from "../HeldFunds";
import { pillButtonClassName } from "../ui/utils";
import { ZecValue } from "../ZecValue";

export function BalanceWithMax({
  balance,
  waiting,
  pool,
  isMax,
  onToggleMax,
}: {
  balance: bigint;
  waiting: bigint;
  pool: "shielded" | "transparent";
  isMax: boolean;
  onToggleMax: () => void;
}) {
  return (
    <div className="flex items-center justify-center gap-2 text-xs font-medium">
      <span>
        Balance: <ZecValue zat={balance} />
      </span>
      {/* Opens leftwards: this row sits at the card's right edge. */}
      <HeldFunds
        zat={waiting}
        pool={pool}
        className="left-auto right-0 translate-x-0"
      />
      <button
        type="button"
        className={twMerge(
          pillButtonClassName,
          isMax &&
            "bg-black text-white border-black hover:bg-black hover:border-black",
        )}
        aria-pressed={isMax}
        onClick={onToggleMax}
      >
        Max
      </button>
    </div>
  );
}
