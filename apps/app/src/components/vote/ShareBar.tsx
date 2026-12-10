import { twMerge } from "tailwind-merge";
import type { VoteOption } from "../../lib/vote";

// Literal class names, so Tailwind finds them. A choice has no lean: ink.
const stanceColors: Record<VoteOption["stance"], string> = {
  For: "bg-vote-for",
  Against: "bg-vote-against",
  Abstain: "bg-vote-abstain",
  Choice: "bg-black",
};

/** One option's share of the ZEC voted. Decorative: the share is in text beside it. */
export function ShareBar({
  share,
  stance,
  muted,
  className,
}: {
  share: number;
  stance: VoteOption["stance"];
  /** Fades an option that didn't lead, so the leader stands out. */
  muted?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={twMerge(
        "h-1.5 w-full rounded-full overflow-hidden bg-black/8",
        className,
      )}
    >
      {share > 0 && (
        <div
          className={twMerge(
            "h-full min-w-1 rounded-full",
            stanceColors[stance],
            muted && "opacity-40",
          )}
          style={{ width: `${share * 100}%` }}
        />
      )}
    </div>
  );
}
