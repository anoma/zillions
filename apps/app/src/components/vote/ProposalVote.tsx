import { useNavigate } from "@tanstack/react-router";
import { useBallot } from "../../hooks/useBallot";
import type { Proposal, Round } from "../../lib/vote";
import { ActionButton } from "../ui/ActionButton";

/** This account's vote on the proposal, and the way into the ballot. */
export function ProposalVote({
  round,
  proposal,
}: {
  round: Round;
  proposal: Proposal;
}) {
  const navigate = useNavigate();
  const { ballot } = useBallot(round.id);
  const voted = ballot.voted.includes(proposal.id);
  const sending = ballot.pending?.includes(proposal.id);
  const picked = proposal.options.find(
    (o) => o.index === ballot.draft[proposal.id],
  );

  return (
    <div className="mt-6 pt-6 border-t border-line flex flex-wrap items-center justify-between gap-4">
      <p className="text-sm">
        <span className="text-gray-600">
          {voted
            ? "Your vote"
            : picked
              ? "Your pick, not cast yet"
              : "Your vote"}
        </span>
        <span className="block mt-0.5 font-medium">
          {voted
            ? sending
              ? "Pending"
              : "Cast"
            : (picked?.label ?? "None yet")}
        </span>
      </p>
      {!voted && (
        <ActionButton
          size="sm"
          onClick={() =>
            navigate({
              to: "/vote/$roundId/ballot",
              params: { roundId: round.id },
              search: { p: proposal.id },
            })
          }
        >
          {picked ? "Change your vote" : "Vote now"}
        </ActionButton>
      )}
    </div>
  );
}
