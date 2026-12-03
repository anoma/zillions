import { createFileRoute, notFound, useParams } from "@tanstack/react-router";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { ProposalPage } from "../components/vote/ProposalPage";
import { useVoteRounds } from "../hooks/useVoteRounds";

export const Route = createFileRoute("/vote_/$roundId/$proposalId")({
  component: ProposalRoute,
});

function ProposalRoute() {
  const { roundId = "", proposalId = "" } = useParams({ strict: false });
  const rounds = useVoteRounds();
  const round = rounds.data?.find((r) => r.id === roundId);
  const proposal = round?.proposals.find((p) => String(p.id) === proposalId);

  if (rounds.isPending) {
    return <PageLoader />;
  }

  if (!rounds.isSuccess) {
    return <PageError>{String(rounds.error)}</PageError>;
  }

  if (!round || !proposal) {
    throw notFound();
  }

  return <ProposalPage round={round} proposal={proposal} />;
}
