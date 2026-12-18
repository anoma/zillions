import { useState } from "react";
import { twMerge } from "tailwind-merge";
import { MAX_LINKS } from "../../hooks/usePaymentLink";
import { LinkIcon } from "../../icons/LinkIcon";
import { inputClassName } from "../ui/utils";

/**
 * What replaces the address when sending as a payment link. More than one
 * link is behind a click, so a round is never made by mistake.
 */
export function PaymentLinkFields({
  count,
  onCount,
}: {
  count: number;
  onCount: (count: number) => void;
}) {
  const [several, setSeveral] = useState(false);

  return (
    <div
      role="note"
      className="flex flex-col gap-3 px-4 py-2.5 rounded-xl bg-gold/25"
    >
      <div className="flex items-center gap-3">
        <span className="shrink-0 grid place-items-center size-8 rounded-lg bg-gold text-on-gold motion-safe:animate-pop-in">
          <LinkIcon className="size-4" />
        </span>
        <p className="text-xs font-medium">
          You'll get a link instead of an address. Whoever has it can claim the
          money, so share it privately.
          {!several && (
            <>
              {" "}
              <button
                type="button"
                className="underline underline-offset-2 cursor-pointer"
                onClick={() => setSeveral(true)}
              >
                Need more than one link?
              </button>
            </>
          )}
        </p>
      </div>
      {several && (
        <label className="flex items-center justify-between gap-3 pl-11 motion-safe:animate-fade-in">
          <span className="text-xs text-balance">
            <span className="block font-semibold">Number of links</span>
            Each link holds the amount above. Up to {MAX_LINKS} at a time.
          </span>
          {/* ponytail: plain number input; a stepper when the design has one. */}
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_LINKS}
            value={count}
            autoFocus
            onChange={(e) =>
              onCount(
                Math.min(
                  MAX_LINKS,
                  Math.max(1, Math.floor(Number(e.target.value)) || 1),
                ),
              )
            }
            className={twMerge(inputClassName, "w-20 shrink-0 h-10 text-right")}
          />
        </label>
      )}
    </div>
  );
}
