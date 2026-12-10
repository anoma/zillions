import { Link } from "@tanstack/react-router";
import { LuCheck } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import type { VotePicks } from "../../hooks/useBallot";
import type { Round } from "../../lib/vote";
import { textButtonClassName } from "../ui/utils";

/**
 * Each proposal with the option picked, "Voted" once cast ("Pending" until
 * the vote chain has it), or no vote.
 */
export function BallotSummary({
  round,
  picks,
  voted,
  pending,
}: {
  round: Round;
  picks: VotePicks;
  voted: Set<number>;
  pending: Set<number>;
}) {
  return (
    <ol className="flex flex-col divide-y divide-line">
      {round.proposals.map((p) => {
        const done = voted.has(p.id);
        const option = p.options.find((o) => o.index === picks[p.id]);
        return (
          <li
            key={p.id}
            className="py-3 first:pt-0 last:pb-0 grid grid-cols-[1.5rem_1fr] text-sm"
          >
            <span className="text-xs text-gray-500 tabular-nums pt-px">
              {p.id}
            </span>
            <div className="min-w-0">
              <div className="text-xs text-gray-600">{p.title}</div>
              <div className="mt-1 flex items-baseline justify-between gap-4">
                <span
                  className={twMerge(
                    "font-medium",
                    !option && !done && "text-gray-500 font-normal",
                  )}
                >
                  {pending.has(p.id) ? (
                    "Pending"
                  ) : done ? (
                    <span className="inline-flex items-center gap-1.5">
                      <LuCheck
                        aria-hidden="true"
                        className="size-3.5 text-gold"
                      />
                      Voted
                    </span>
                  ) : option ? (
                    option.label
                  ) : (
                    "No vote"
                  )}
                </span>
                {!done && (
                  <Link
                    to="/vote/$roundId/ballot"
                    params={{ roundId: round.id }}
                    search={{ p: p.id }}
                    className={twMerge(textButtonClassName, "text-xs")}
                  >
                    {option ? "Change" : "Choose"}
                  </Link>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
