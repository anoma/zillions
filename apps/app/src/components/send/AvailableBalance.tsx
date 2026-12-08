import { twMerge } from "tailwind-merge";
import { SpinnerIcon } from "../../icons/SpinnerIcon";
import { zatoshiToZec } from "../../lib/utils";
import { HeldFunds } from "../HeldFunds";
import { textButtonClassName } from "../ui/utils";
import { ZecValue } from "../ZecValue";

/**
 * "Available: X ZEC", the most that can be sent after fees. The amount is the
 * Max control: clicking it fills in that same amount.
 */
export function AvailableBalance({
  amount,
  waiting,
  pool,
  onMax,
}: {
  /** Undefined while the fee is worked out, null when it can't be. */
  amount?: bigint | null;
  waiting: bigint;
  pool: "shielded" | "transparent";
  onMax: () => void;
}) {
  return (
    <div className="flex items-center gap-2 text-xs font-medium">
      <span>
        Available:{" "}
        {amount === null ? (
          <span title="Couldn't work out the fee" className="text-gray-500">
            –
          </span>
        ) : amount === undefined ? (
          <SpinnerIcon
            aria-label="Working out the fee"
            className="inline size-3 align-[-1px]"
          />
        ) : (
          <button
            type="button"
            aria-label={`Use all of it, ${zatoshiToZec(amount)} ZEC`}
            className={twMerge(
              textButtonClassName,
              "decoration-current underline-offset-2 hover:text-gold",
            )}
            onClick={onMax}
          >
            <ZecValue zat={amount} />
          </button>
        )}
      </span>
      {/* Opens leftwards: this row sits at the form's right edge. */}
      <HeldFunds
        zat={waiting}
        pool={pool}
        className="left-auto right-0 translate-x-0"
      />
    </div>
  );
}
