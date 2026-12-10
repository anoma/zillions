import { MAX_LINKS } from "../../hooks/usePaymentLink";
import { LinkIcon } from "../../icons/LinkIcon";

/** What replaces the address when sending as a payment link: the note, and how many links. */
export function PaymentLinkFields({
  count,
  onCount,
}: {
  count: number;
  onCount: (count: number) => void;
}) {
  return (
    <>
      <div
        role="note"
        className="flex items-center gap-3 px-4 py-3 rounded-xl bg-gold/25 motion-safe:animate-fade-in"
      >
        <span className="shrink-0 grid place-items-center size-8 rounded-lg bg-gold text-on-gold motion-safe:animate-pop-in">
          <LinkIcon className="size-4" />
        </span>
        <p className="text-xs font-medium">
          You'll get a link to share instead of entering an address. Anyone who
          has the link can claim the money, so share it privately.
        </p>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          Number of links
          <span className="block text-xs text-gray-600">
            Each gets the amount above, up to {MAX_LINKS} at a time
          </span>
        </span>
        {/* ponytail: plain number input; a stepper when the design has one. */}
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_LINKS}
          value={count}
          onChange={(e) =>
            onCount(
              Math.min(
                MAX_LINKS,
                Math.max(1, Math.floor(Number(e.target.value)) || 1),
              ),
            )
          }
          className="w-20 px-3 py-2 rounded-lg border border-line bg-surface text-right"
        />
      </label>
    </>
  );
}
