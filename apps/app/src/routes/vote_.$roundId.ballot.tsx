import {
  createFileRoute,
  Link,
  Navigate,
  notFound,
  useParams,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LuArrowLeft, LuArrowRight } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { ActionButton } from "../components/ui/ActionButton";
import {
  focusRingClassName,
  textButtonClassName,
} from "../components/ui/utils";
import { Ballot } from "../components/vote/Ballot";
import { RoundStatusLabel } from "../components/vote/VoteResults";
import { type Choices, useBallot } from "../hooks/useBallot";
import { useNow } from "../hooks/useNow";
import { useVoteRounds } from "../hooks/useVoteRounds";
import { ExternalLinkIcon } from "../icons/ExternalLinkIcon";
import type { Proposal, Round } from "../lib/vote";
import { VOTING } from "../lib/voteMock";

/** A quiet pill for moving around the ballot; Confirm takes its place, in gold, once there's a pick to save. */
const navButtonClassName = twMerge(
  "inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-card text-sm font-medium shadow-xs cursor-pointer",
  "transition-colors duration-300 hover:bg-black/8 disabled:opacity-40 disabled:cursor-default disabled:hover:bg-card",
  focusRingClassName,
);

type BallotSearch = { p?: number };

export const Route = createFileRoute("/vote_/$roundId/ballot")({
  component: BallotRoute,
  validateSearch: (search: Record<string, unknown>): BallotSearch => ({
    p: Number.isInteger(Number(search.p)) ? Number(search.p) : undefined,
  }),
});

function BallotRoute() {
  const { roundId = "" } = useParams({ strict: false });
  const rounds = useVoteRounds();
  const round = rounds.data?.find((r) => r.id === roundId);

  if (rounds.isPending) {
    return <PageLoader />;
  }

  if (!rounds.isSuccess) {
    return <PageError>{String(rounds.error)}</PageError>;
  }

  if (!VOTING || !round || round.status !== "Open") {
    throw notFound();
  }

  return <BallotPage round={round} />;
}

/** The first proposal after `index` without a vote; undefined past the last. */
const nextUnvoted = (round: Round, choices: Choices, index: number) =>
  round.proposals.slice(index + 1).find((p) => choices[p.id] === undefined);

function BallotPage({ round }: { round: Round }) {
  const { p } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { ballot, choose } = useBallot(round.id);
  const now = useNow(60_000);
  // A pick waits here until it's confirmed; `id` ties it to its proposal.
  const [draft, setDraft] = useState<{ id: number; option: number }>();

  const { choices } = ballot;
  const proposal =
    round.proposals.find((x) => x.id === p) ??
    round.proposals.find((x) => choices[x.id] === undefined) ??
    round.proposals[0];
  const index = round.proposals.indexOf(proposal);
  const voted = Object.keys(choices).length;
  const count = round.proposals.length;
  const saved = choices[proposal.id];
  const picked = draft?.id === proposal.id ? draft.option : saved;
  const changed = picked !== undefined && picked !== saved;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [proposal.id]);

  if (ballot.cast) {
    return (
      <Navigate to="/vote/$roundId/review" params={{ roundId: round.id }} />
    );
  }

  const goTo = (next: Proposal | undefined) =>
    next
      ? navigate({ search: { p: next.id } })
      : navigate({
          to: "/vote/$roundId/review",
          params: { roundId: round.id },
        });

  const confirm = () => {
    if (picked === undefined) return;
    choose(proposal.id, picked);
    goTo(nextUnvoted(round, { ...choices, [proposal.id]: picked }, index));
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

        <Progress
          round={round}
          choices={choices}
          current={proposal}
          onSelect={goTo}
        />
        <div className="mt-3 flex items-center justify-between gap-4 text-xs font-medium">
          <RoundStatusLabel round={round} now={now} />
          <span className="text-gray-600 tabular-nums">
            {voted} of {count} voted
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
          />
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
                onClick={() => goTo(nextUnvoted(round, choices, index))}
                className={navButtonClassName}
              >
                {nextUnvoted(round, choices, index) ? "Next" : "Review"}
                <LuArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/** A segment per proposal: filled once voted, the current one in gold. */
function Progress({
  round,
  choices,
  current,
  onSelect,
}: {
  round: Round;
  choices: Choices;
  current: Proposal;
  onSelect: (proposal: Proposal) => void;
}) {
  return (
    <ol aria-label="Proposals" className="mt-6 flex gap-1">
      {round.proposals.map((p, i) => {
        const voted = choices[p.id] !== undefined;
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
