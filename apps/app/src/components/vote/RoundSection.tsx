import type { VoteRecord } from "@zillions/keychain-types";
import { useState } from "react";
import { LuLock } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { useVoteTally } from "../../hooks/useVoteRounds";
import { endDate, type Proposal, type Round } from "../../lib/vote";
import { VOTING } from "../../lib/voting";
import { textButtonClassName } from "../ui/utils";
import { BallotBar } from "./BallotBar";
import { ProposalRow } from "./ProposalRow";
import { RoundStatusLabel } from "./RoundStatusLabel";

/** How many proposals a long poll shows until it's opened up. */
const PREVIEW = 5;

export function RoundSection({
  round,
  proposals,
  searching,
  now,
}: {
  round: Round;
  proposals: Proposal[];
  searching: boolean;
  now: number;
}) {
  const tally = useVoteTally(round);
  const [expanded, setExpanded] = useState(false);
  // How this account voted, once the Keychain showed it; gone on Hide or reload.
  const [revealed, setRevealed] = useState<VoteRecord>();
  const headingId = `poll-${round.id}`;
  const count = round.proposals.length;
  // A search shows every match; one hidden past the fold would read as none.
  const folded = !searching && !expanded && proposals.length > PREVIEW + 1;
  const shown = folded ? proposals.slice(0, PREVIEW) : proposals;

  return (
    <section
      aria-labelledby={headingId}
      className="mt-16 pt-10 border-t border-line-strong first-of-type:mt-10 first-of-type:pt-0 first-of-type:border-t-0"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
        <RoundStatusLabel round={round} now={now} />
        <span className="text-gray-500">
          {proposals.length < count
            ? `${proposals.length} of ${count} proposals match`
            : `${count} ${count === 1 ? "proposal" : "proposals"}`}
        </span>
      </div>
      <h3 id={headingId} className="mt-4 text-xl font-semibold tracking-tight">
        {round.title}
      </h3>
      {round.description && round.description !== round.title && (
        <p className="mt-2 max-w-160 text-sm text-gray-600 line-clamp-2">
          {round.description}
        </p>
      )}
      {round.status !== "Closed" && (
        <p className="mt-4 flex items-center gap-2 text-xs text-gray-600">
          <LuLock aria-hidden="true" className="size-3 shrink-0" />
          {round.status === "Open"
            ? `Votes stay encrypted until voting ends on ${endDate(round)}. Results are published then.`
            : "Voting has ended. Results are published once the votes are counted."}
        </p>
      )}
      {VOTING && round.status === "Open" && (
        <BallotBar
          round={round}
          revealed={revealed !== undefined}
          onReveal={setRevealed}
        />
      )}
      {tally.error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          Couldn't load the results: {tally.error.message}
        </p>
      )}
      <ol
        aria-label={`Proposals in ${round.title}`}
        className="mt-8 border-t border-line divide-y divide-line"
      >
        {shown.map((p) => (
          <li key={p.id}>
            <ProposalRow
              round={round}
              proposal={p}
              votes={tally.data?.get(p.id)}
              revealed={revealed?.find((v) => v.proposal === p.id)?.option}
            />
          </li>
        ))}
      </ol>
      {folded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className={twMerge(textButtonClassName, "mt-5 text-sm font-medium")}
        >
          Show all {proposals.length} proposals
        </button>
      )}
    </section>
  );
}
