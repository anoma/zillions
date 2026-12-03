import { twMerge } from "tailwind-merge";
import type { Proposal, Round } from "../../lib/vote";
import { focusRingClassName } from "../ui/utils";

/** A segment per proposal: filled once voted, the current one in gold. */
export function BallotProgress({
  round,
  done,
  current,
  onSelect,
}: {
  round: Round;
  done: Set<number>;
  current: Proposal;
  onSelect: (proposal: Proposal) => void;
}) {
  return (
    <ol aria-label="Proposals" className="mt-6 flex gap-1">
      {round.proposals.map((p, i) => {
        const voted = done.has(p.id);
        const isCurrent = p.id === current.id;
        return (
          <li key={p.id} className="flex-1 min-w-0">
            <button
              type="button"
              onClick={() => onSelect(p)}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`Proposal ${i + 1}: ${p.title}, ${voted ? "voted" : "no vote yet"}`}
              title={p.title}
              className={twMerge(
                "group block w-full py-2 cursor-pointer rounded-sm",
                focusRingClassName,
              )}
            >
              <span
                className={twMerge(
                  "block h-1.5 rounded-full transition-colors duration-300",
                  isCurrent
                    ? "bg-gold"
                    : voted
                      ? "bg-black group-hover:bg-black/70"
                      : "bg-black/10 group-hover:bg-black/20",
                )}
              />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
