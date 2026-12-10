import { Link } from "@tanstack/react-router";
import { LuCheck, LuChevronRight } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { useBallot } from "../../hooks/useBallot";
import {
  byStance,
  leadingOption,
  optionResults,
  percent,
  type Proposal,
  type Round,
} from "../../lib/vote";
import { VOTING } from "../../lib/voting";
import { ShareBar } from "./ShareBar";

export function ProposalRow({
  round,
  proposal,
  votes,
  revealed,
}: {
  round: Round;
  proposal: Proposal;
  votes: Map<number, bigint> | undefined;
  /** The option this account voted, once the Keychain showed it. */
  revealed?: number;
}) {
  const { results, total } = optionResults(proposal, votes);
  const leader = leadingOption(byStance(results));
  const closed = round.status === "Closed";
  const open = VOTING && round.status === "Open";
  const { ballot } = useBallot(round.id, open);
  const voted = open && ballot.voted.includes(proposal.id);
  const option = (index: number | undefined) =>
    proposal.options.find((o) => o.index === index)?.label;
  // How a cast vote went shows only once the Keychain revealed it.
  const picked = voted
    ? (option(revealed) ??
      (ballot.pending?.includes(proposal.id) ? "Pending" : "Voted"))
    : open
      ? option(ballot.draft[proposal.id])
      : undefined;

  return (
    <Link
      to="/vote/$roundId/$proposalId"
      params={{ roundId: round.id, proposalId: String(proposal.id) }}
      className={twMerge(
        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-4 items-center",
        (closed || picked) && "lg:grid-cols-[minmax(0,1fr)_auto_18rem]",
        // The highlight bleeds into the margin, so the text stays in line with the poll's.
        "-mx-4 px-4 py-5 rounded-xl transition-colors duration-300 hover:bg-black/4",
        "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black",
      )}
    >
      <div className="min-w-0 grid grid-cols-[1.75rem_1fr]">
        <span className="pt-px text-xs text-gray-500 tabular-nums">
          {proposal.id}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-medium">{proposal.title}</div>
          {proposal.description && (
            <p className="mt-1 max-w-200 text-xs text-gray-600 truncate">
              {proposal.description}
            </p>
          )}
        </div>
      </div>
      <LuChevronRight aria-hidden="true" className="size-4 shrink-0" />
      {picked && (
        <span className="flex items-center gap-2 text-xs font-medium max-lg:col-span-2 max-lg:ml-7 lg:pl-8">
          <LuCheck aria-hidden="true" className="size-3.5 shrink-0 text-gold" />
          <span className="sr-only">
            {voted ? "Your vote" : "Your pick, not cast yet"}:
          </span>
          {picked}
        </span>
      )}
      {closed &&
        (total > 0n ? (
          <div className="flex flex-col gap-2.5 max-lg:col-span-2 max-lg:ml-7 lg:pl-8">
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="min-w-0 text-xs font-medium line-clamp-2">
                {leader ? leader.label : "Only abstentions"}
              </span>
              {leader && (
                <span className="shrink-0 font-semibold tabular-nums">
                  {percent(leader.share)}
                </span>
              )}
            </div>
            <ShareBar
              share={leader?.share ?? 0}
              stance={leader?.stance ?? "Abstain"}
            />
          </div>
        ) : (
          <span className="text-xs text-gray-600 max-lg:col-span-2 max-lg:ml-7 lg:pl-8">
            No votes recorded
          </span>
        ))}
    </Link>
  );
}
