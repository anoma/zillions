import type { VoteRecord } from "@zillions/keychain-types";
import { useState } from "react";
import { LuCheck } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { useBallot } from "../../hooks/useBallot";
import { useOutbox } from "../../hooks/useVoteOutbox";
import { useWallet } from "../../hooks/useWallet";
import { keychain } from "../../lib/keychain/keychain";
import type { Round } from "../../lib/vote";
import { pending } from "../../lib/voteOutbox";
import { ActionButton } from "../ui/ActionButton";
import { textButtonClassName } from "../ui/utils";

/** Where this account's ballot stands in an open poll, and the way in. */
export function BallotBar({
  round,
  revealed,
  onReveal,
}: {
  round: Round;
  /** Whether the proposals show how this account voted. */
  revealed: boolean;
  onReveal: (votes: VoteRecord | undefined) => void;
}) {
  const wallet = useWallet();
  const { ballot } = useBallot(round.id);
  const left = pending(useOutbox(), wallet.id, round.id);
  const [error, setError] = useState<string>();
  const count = round.proposals.length;
  const voted = ballot.voted.length;
  const chosen = Object.keys(ballot.draft).length;
  const castOn =
    ballot.lastCastAt !== undefined &&
    new Date(ballot.lastCastAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });

  const reveal = async () => {
    setError(undefined);
    try {
      onReveal(
        await keychain().revealVotes({ account: wallet.id, poll: round.id }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {voted > 0 && (
          <p className="inline-flex items-center gap-2.5 h-12 pl-3 pr-5 rounded-full bg-card shadow-xs text-sm font-medium">
            <span className="size-6 rounded-full bg-gold/20 grid place-items-center">
              <LuCheck aria-hidden="true" className="size-3.5" />
            </span>
            {voted < count || !castOn
              ? `You voted on ${voted} of ${count}`
              : `You voted on ${castOn}`}
          </p>
        )}
        {voted < count && (
          <ActionButton
            href={`/vote/${round.id}/ballot`}
            size="md"
            className="min-w-48"
          >
            {voted
              ? "Vote on the rest"
              : chosen
                ? "Continue voting"
                : "Vote now"}
          </ActionButton>
        )}
        {voted === 0 && chosen > 0 && (
          <span className="text-sm text-gray-600 tabular-nums">
            {chosen} of {count} chosen
          </span>
        )}
        {voted > 0 && (
          <button
            type="button"
            onClick={() => (revealed ? onReveal(undefined) : void reveal())}
            className={twMerge(textButtonClassName, "text-sm font-medium")}
          >
            {revealed ? "Hide my votes" : "Show my votes"}
          </button>
        )}
      </div>
      {left.submissions > 0 || (ballot.pending?.length ?? 0) > 0 ? (
        <p className="mt-3 text-xs text-gray-600">
          Your votes aren't sent yet. They're sent again while this site is
          open.
        </p>
      ) : (
        left.shares > 0 && (
          <p className="mt-3 text-xs text-gray-600">
            Delivering your vote to the helper servers until voting ends:{" "}
            {left.shares} {left.shares === 1 ? "share" : "shares"} left. Open
            this site now and then until then.
          </p>
        )
      )}
      {error && (
        <p role="alert" className="mt-3 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
