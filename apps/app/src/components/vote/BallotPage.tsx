import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LuArrowLeft, LuArrowRight } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { useBallot, type VotePicks } from "../../hooks/useBallot";
import { useNow } from "../../hooks/useNow";
import { ExternalLinkIcon } from "../../icons/ExternalLinkIcon";
import type { Proposal, Round } from "../../lib/vote";
import { PageError } from "../PageError";
import { PageLoader } from "../PageLoader";
import { ActionButton } from "../ui/ActionButton";
import { focusRingClassName, textButtonClassName } from "../ui/utils";
import { Ballot } from "./Ballot";
import { BallotProgress } from "./BallotProgress";
import { RoundStatusLabel } from "./RoundStatusLabel";

/** A quiet pill for moving around the ballot; Confirm takes its place, in gold, once there's a pick to save. */
const navButtonClassName = twMerge(
  "inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-card text-sm font-medium shadow-xs cursor-pointer",
  "transition-colors duration-300 hover:bg-black/8 disabled:opacity-40 disabled:cursor-default disabled:hover:bg-card",
  focusRingClassName,
);

/** The first proposal after `index` neither picked nor voted; undefined past the last. */
const nextOpen = (round: Round, done: Set<number>, index: number) =>
  round.proposals.slice(index + 1).find((p) => !done.has(p.id));

export function BallotPage({
  round,
  p,
}: {
  round: Round;
  /** The proposal asked for, by id. */
  p: number | undefined;
}) {
  const navigate = useNavigate();
  const { ballot, status, choose } = useBallot(round.id);
  const now = useNow(60_000);
  // A pick waits here until it's confirmed; `id` ties it to its proposal.
  const [draft, setDraft] = useState<{ id: number; option: number }>();

  const choices: VotePicks = ballot.draft;
  const cast = new Set(ballot.voted);
  const done = new Set([...cast, ...Object.keys(choices).map(Number)]);
  const proposal =
    round.proposals.find((x) => x.id === p) ??
    round.proposals.find((x) => !done.has(x.id)) ??
    round.proposals[0];
  const index = round.proposals.indexOf(proposal);
  const count = round.proposals.length;
  const locked = cast.has(proposal.id);
  const saved = choices[proposal.id];
  const picked = draft?.id === proposal.id ? draft.option : saved;
  const changed = picked !== undefined && picked !== saved;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [proposal.id]);

  if (status.isPending) {
    return <PageLoader />;
  }
  if (status.error) {
    return <PageError>{String(status.error)}</PageError>;
  }
  // Every proposal has a vote in: nothing left to pick.
  if (cast.size >= count) {
    return <Navigate to="/vote" search={{ poll: round.id }} />;
  }

  const goTo = (next: Proposal | undefined) =>
    next
      ? navigate({
          to: "/vote/$roundId/ballot",
          params: { roundId: round.id },
          search: { p: next.id },
        })
      : navigate({
          to: "/vote/$roundId/review",
          params: { roundId: round.id },
        });

  const confirm = () => {
    if (picked === undefined) return;
    choose(proposal.id, picked);
    goTo(nextOpen(round, new Set([...done, proposal.id]), index));
  };

  return (
    <article className="p-10 pt-8 max-sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm font-medium">
          <Link
            to="/vote"
            search={{ poll: round.id }}
            className={twMerge(textButtonClassName, "min-w-0 truncate")}
          >
            {round.title}
          </Link>
          <Link
            to="/vote/$roundId/review"
            params={{ roundId: round.id }}
            className={navButtonClassName}
          >
            Review
            <LuArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>

        <BallotProgress
          round={round}
          done={done}
          current={proposal}
          onSelect={goTo}
        />
        <div className="mt-3 flex items-center justify-between gap-4 text-xs font-medium">
          <RoundStatusLabel round={round} now={now} />
          <span className="text-gray-600 tabular-nums">
            {done.size} of {count} chosen
          </span>
        </div>

        <header className="mt-12">
          <p className="text-xs font-medium text-gray-500 tabular-nums">
            Proposal {index + 1} of {count}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance">
            {proposal.title}
          </h1>
        </header>
        {proposal.description && (
          <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap text-gray-700">
            {proposal.description}
          </p>
        )}
        {proposal.url && (
          <a
            href={proposal.url}
            target="_blank"
            rel="noopener noreferrer"
            className={twMerge(
              textButtonClassName,
              "mt-3 inline-flex items-center gap-1 text-sm font-medium",
            )}
          >
            Read the full proposal
            <ExternalLinkIcon aria-hidden="true" className="size-3" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}

        <div className="mt-8">
          <Ballot
            // A fresh fieldset per proposal, so focus doesn't carry over.
            key={proposal.id}
            proposal={proposal}
            value={picked}
            onChange={(option) => setDraft({ id: proposal.id, option })}
            disabled={locked}
          />
          {locked && (
            <p className="mt-4 text-sm text-gray-600">
              {ballot.pending?.includes(proposal.id)
                ? "Your vote on this proposal is pending: it's sent while this site is open."
                : "You voted on this proposal."}{" "}
              Votes can't be changed, and how you voted stays in your Keychain.
            </p>
          )}
        </div>

        <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-sm font-medium">
          <div>
            <button
              type="button"
              disabled={index === 0}
              onClick={() => goTo(round.proposals[index - 1])}
              className={navButtonClassName}
            >
              <LuArrowLeft aria-hidden="true" className="size-3.5" />
              Previous
            </button>
          </div>
          <button
            type="button"
            onClick={() => goTo(round.proposals[index + 1])}
            className={twMerge(
              textButtonClassName,
              "text-gray-600 hover:text-black",
            )}
          >
            Skip
          </button>
          <div className="justify-self-end">
            {changed ? (
              <ActionButton size="sm" className="h-10" onClick={confirm}>
                Confirm
              </ActionButton>
            ) : (
              <button
                type="button"
                onClick={() => goTo(nextOpen(round, done, index))}
                className={navButtonClassName}
              >
                {nextOpen(round, done, index) ? "Next" : "Review"}
                <LuArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
