import {
  createFileRoute,
  Link,
  notFound,
  useParams,
} from "@tanstack/react-router";
import { useState } from "react";
import { LuCheck, LuLock } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { FormPage } from "../components/FormPage";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { FormError } from "../components/TransferForm";
import { ZecValue } from "../components/ZecValue";
import { ActionButton } from "../components/ui/ActionButton";
import {
  cardClassName,
  sectionLabelClassName,
  textButtonClassName,
} from "../components/ui/utils";
import { type Choices, useBallot } from "../hooks/useBallot";
import { useVoteRounds } from "../hooks/useVoteRounds";
import { SpinnerIcon } from "../icons/SpinnerIcon";
import { endDate, type Round } from "../lib/vote";
import {
  type CastStage,
  castVotes,
  mockVotingWeight,
  VOTING,
} from "../lib/voteMock";

export const Route = createFileRoute("/vote_/$roundId/review")({
  component: ReviewRoute,
});

function ReviewRoute() {
  const { roundId = "" } = useParams({ strict: false });
  const rounds = useVoteRounds();
  const round = rounds.data?.find((r) => r.id === roundId);

  if (rounds.isPending) {
    return <PageLoader />;
  }

  if (!rounds.isSuccess) {
    return <PageError>{String(rounds.error)}</PageError>;
  }

  if (!VOTING || !round) {
    throw notFound();
  }

  return <ReviewPage round={round} />;
}

const stageText = (stage: CastStage) => {
  switch (stage.step) {
    case "preparing":
      return "Checking your ZEC at the snapshot";
    case "approval":
      return "Approve in your Keychain";
    case "proving":
      return `Encrypting your votes · ${stage.done + 1} of ${stage.total}`;
    case "submitting":
      return "Sending your votes";
  }
};

function ReviewPage({ round }: { round: Round }) {
  const { ballot, markCast } = useBallot(round.id);
  const [stage, setStage] = useState<CastStage>();
  const [error, setError] = useState<string>();
  const weight = mockVotingWeight;

  if (ballot.cast) {
    return <Voted round={round} choices={ballot.cast.choices} />;
  }

  const chosen = Object.keys(ballot.choices).length;
  const skipped = round.proposals.length - chosen;
  const firstSkipped = round.proposals.find(
    (p) => ballot.choices[p.id] === undefined,
  );
  const pending = stage !== undefined;

  const vote = async () => {
    setError(undefined);
    try {
      await castVotes(chosen, setStage);
      markCast(weight);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStage(undefined);
    }
  };

  return (
    <FormPage title="Review your vote" onSubmit={pending ? undefined : vote}>
      <p className="-mt-2 text-center text-sm text-gray-600">
        {round.title} ·{" "}
        <Link
          to="/vote/$roundId/ballot"
          params={{ roundId: round.id }}
          className={twMerge(textButtonClassName, "font-medium text-black")}
        >
          Back to voting
        </Link>
      </p>

      {firstSkipped && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 rounded-2xl bg-gold/15 text-sm">
          <span>
            {skipped} {skipped === 1 ? "proposal has" : "proposals have"} no
            vote yet.
          </span>
          <Link
            to="/vote/$roundId/ballot"
            params={{ roundId: round.id }}
            search={{ p: firstSkipped.id }}
            className={twMerge(textButtonClassName, "font-medium")}
          >
            Vote on {skipped === 1 ? "it" : "them"}
          </Link>
        </p>
      )}

      <div className={cardClassName}>
        <BallotSummary round={round} choices={ballot.choices} editable />
      </div>

      <div className={cardClassName}>
        <dl className="flex flex-col gap-3 text-sm">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-gray-600">Voting with</dt>
            <dd className="font-semibold">
              <ZecValue zat={weight} />
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-gray-600">Held at block</dt>
            <dd className="font-medium tabular-nums">
              {round.snapshotHeight.toLocaleString()}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-gray-600">Voting ends</dt>
            <dd className="font-medium">{endDate(round)}</dd>
          </div>
        </dl>
      </div>

      <p className="flex items-start gap-2 px-1 text-xs text-gray-600">
        <LuLock aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
        Your ZEC stays where it is: voting moves no funds and costs no fee.
        Votes are encrypted and can't be changed once cast.
      </p>

      <div>
        <ActionButton
          size="md"
          className="w-full h-12"
          backgroundColor="gold-button"
          disabled={pending || chosen === 0}
        >
          {pending
            ? "Voting…"
            : `Vote on ${chosen} ${chosen === 1 ? "proposal" : "proposals"}`}
        </ActionButton>
        {pending && (
          <div role="status" className="mt-4 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-medium">
              <SpinnerIcon className="size-4 text-gold" />
              {stageText(stage)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Keep this page open until it's done.
            </p>
          </div>
        )}
        {error && <FormError>{error}</FormError>}
      </div>
    </FormPage>
  );
}

/** Each proposal with the option picked, or none. */
function BallotSummary({
  round,
  choices,
  editable,
}: {
  round: Round;
  choices: Choices;
  editable?: boolean;
}) {
  return (
    <ol className="flex flex-col divide-y divide-line">
      {round.proposals.map((p) => {
        const option = p.options.find((o) => o.index === choices[p.id]);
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
                    !option && "text-gray-500 font-normal",
                  )}
                >
                  {option ? option.label : "No vote"}
                </span>
                {editable && (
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

function Voted({ round, choices }: { round: Round; choices: Choices }) {
  return (
    <FormPage title="Your vote is in">
      <div className="-mt-2 flex flex-col items-center gap-3">
        <span className="size-10 rounded-full bg-gold/20 grid place-items-center">
          <LuCheck aria-hidden="true" className="size-5" />
        </span>
        <p className="text-center text-sm text-gray-600 text-balance">
          Results for {round.title} are published when voting ends on{" "}
          {endDate(round)}.
        </p>
      </div>
      <div className={cardClassName}>
        <h2 className={sectionLabelClassName}>Your votes</h2>
        <BallotSummary round={round} choices={choices} />
      </div>
      <Link
        to="/vote"
        search={{ poll: round.id }}
        className={twMerge(
          textButtonClassName,
          "self-center text-sm font-medium",
        )}
      >
        Back to the poll
      </Link>
    </FormPage>
  );
}
