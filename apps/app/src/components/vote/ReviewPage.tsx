import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { VoteStage } from "@zillions/keychain-types";
import { useState } from "react";
import { LuLock } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import {
  keychainUnsent,
  keychainVotes,
  useBallot,
  voteStatusQuery,
  type VotePicks,
} from "../../hooks/useBallot";
import { useGetBalance } from "../../hooks/useGetBalance";
import { useLeaveGuard } from "../../hooks/useLeaveGuard";
import { useOutbox } from "../../hooks/useVoteOutbox";
import { useWallet } from "../../hooks/useWallet";
import { SpinnerIcon } from "../../icons/SpinnerIcon";
import { keychain } from "../../lib/keychain/keychain";
import { endDate, type Round } from "../../lib/vote";
import { enqueue, pending } from "../../lib/voteOutbox";
import { weightOf } from "../../lib/voting";
import { FormPage } from "../FormPage";
import { LeaveDialog } from "../LeaveDialog";
import { PageError } from "../PageError";
import { PageLoader } from "../PageLoader";
import { FormError } from "../transfer/FormError";
import { ActionButton } from "../ui/ActionButton";
import { cardClassName, textButtonClassName } from "../ui/utils";
import { ZecValue } from "../ZecValue";
import { BallotSummary } from "./BallotSummary";
import { NoWeight } from "./NoWeight";
import { Voted } from "./Voted";

type Stage = "approval" | VoteStage;

const stageText: Record<Stage, string> = {
  approval: "Approve in your Keychain",
  "voting-key": "Preparing your voting key",
  "delegation-proof": "Proving your voting weight",
  "vote-proofs": "Encrypting your votes",
};

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function ReviewPage({ round }: { round: Round }) {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const { ballot, status } = useBallot(round.id);
  const balance = useGetBalance();
  const notes = useQuery(
    queryOptions({
      queryKey: ["votingNotes", wallet.id, round.snapshotHeight],
      queryFn: () => wallet.votingNotes(round.snapshotHeight),
    }),
  );
  const left = pending(useOutbox(), wallet.id, round.id);
  const [stage, setStage] = useState<Stage>();
  // What was just cast, shown once; only the Keychain keeps it.
  const [cast, setCast] = useState<{ voted: number[]; picks: VotePicks }>();
  const [error, setError] = useState<string>();
  // Closing the tab mid-cast only delays the vote: the Keychain keeps it until
  // this site has it queued, and hands it back the next time Zillions opens.
  const leaving = useLeaveGuard(stage !== undefined);

  if (status.isPending || notes.isPending) {
    return <PageLoader />;
  }
  if (status.error || notes.error) {
    return <PageError>{String(status.error ?? notes.error)}</PageError>;
  }

  if (cast) {
    return <Voted round={round} {...cast} />;
  }

  const voted = new Set(ballot.voted);
  const open = round.proposals.filter((p) => !voted.has(p.id));
  const picks = Object.fromEntries(
    Object.entries(ballot.draft).filter(([p]) => !voted.has(Number(p))),
  ) as VotePicks;
  const picked = Object.keys(picks).length;
  const firstUnpicked = open.find((p) => picks[p.id] === undefined);
  const unpicked = open.length - picked;
  // Delegated at the first cast; the notes only count until then.
  const weight = ballot.weight ? BigInt(ballot.weight) : weightOf(notes.data);
  const orchard = balance.data?.orchardBalance ?? 0n;
  const busy = stage !== undefined;
  const supported = keychainVotes();

  const vote = async () => {
    setError(undefined);
    setStage("approval");
    try {
      const result = await keychain().castVote(
        {
          account: wallet.id,
          poll: {
            id: round.id,
            title: round.title,
            snapshotHeight: round.snapshotHeight,
            endTime: round.endTime,
          },
          choices: open.map((p) => {
            const option = p.options.find((o) => o.index === picks[p.id]);
            return {
              proposal: p.id,
              title: p.title,
              option: option && { index: option.index, label: option.label },
            };
          }),
          notes: notes.data,
        },
        setStage,
      );
      // Queued first: if sending fails, the outbox tries again on its own.
      const queued = enqueue(
        wallet.id,
        round.id,
        {
          // A round without its creation time: as if it opened now.
          startsAt: (round.createdTime ?? Date.now() / 1000) * 1000,
          endsAt: round.endTime * 1000,
        },
        result,
      );
      if (queued && keychainUnsent()) {
        // Not confirmed, the Keychain hands it back on the next load to queue again.
        void keychain()
          .voteQueued({ account: wallet.id, poll: round.id, id: result.id })
          .catch(console.warn);
      }
      setCast({ voted: result.voted, picks });
      void queryClient.invalidateQueries({
        queryKey: voteStatusQuery(wallet.id, round.id).queryKey,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStage(undefined);
    }
  };

  return (
    <FormPage
      title="Review your vote"
      className="max-w-2xl"
      onSubmit={busy ? undefined : vote}
    >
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

      {left.submissions > 0 && (
        <p className="px-5 py-3 rounded-2xl bg-gold/15 text-sm">
          Your last votes aren't sent yet. They're sent again automatically
          while this site is open.
        </p>
      )}

      {firstUnpicked && picked > 0 && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 rounded-2xl bg-gold/15 text-sm">
          <span>
            {plural(unpicked, "proposal has", "proposals have")} no vote yet.
          </span>
          <Link
            to="/vote/$roundId/ballot"
            params={{ roundId: round.id }}
            search={{ p: firstUnpicked.id }}
            className={twMerge(textButtonClassName, "font-medium")}
          >
            Vote on {unpicked === 1 ? "it" : "them"}
          </Link>
        </p>
      )}

      <div className={cardClassName}>
        <BallotSummary round={round} picks={picks} voted={voted} />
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
            <dt className="text-gray-600">In Ironwood at block</dt>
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

      {weight === 0n ? (
        <NoWeight orchard={orchard} />
      ) : (
        <p className="flex items-start gap-2 px-1 text-xs text-gray-600">
          <LuLock aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
          Your ZEC stays where it is: voting moves no funds and costs no fee.
          Votes are encrypted and can't be changed once cast; how you voted
          stays in your Keychain.
        </p>
      )}

      {!supported && (
        <p className="px-5 py-3 rounded-2xl bg-black/4 text-sm">
          Update the Zillions Keychain to vote.
        </p>
      )}

      <div>
        <ActionButton
          size="md"
          className="w-full h-12"
          backgroundColor="gold-button"
          disabled={busy || picked === 0 || weight === 0n || !supported}
        >
          {busy
            ? "Voting…"
            : `Vote on ${plural(picked, "proposal", "proposals")}`}
        </ActionButton>
        {busy && (
          <div role="status" className="mt-4 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-medium">
              <SpinnerIcon className="size-4 text-gold" />
              {stageText[stage]}
            </p>
            {stage !== "approval" && (
              <p className="mt-1 text-xs text-gray-500">
                Keep this page open until it's done.
              </p>
            )}
          </div>
        )}
        {error && <FormError>{error}</FormError>}
        {leaving.status === "blocked" && (
          <LeaveDialog onStay={leaving.reset} onLeave={leaving.proceed}>
            Your Keychain is still preparing your vote, which can take a little
            while. It goes on if you leave this page. If you close Zillions now,
            your vote is sent the next time you open it, as long as voting
            hasn't ended.
          </LeaveDialog>
        )}
      </div>
    </FormPage>
  );
}
