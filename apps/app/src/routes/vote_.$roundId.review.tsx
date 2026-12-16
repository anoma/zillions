import { createFileRoute, notFound, useParams } from "@tanstack/react-router";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { ReviewPage } from "../components/vote/ReviewPage";
import { useVoteRounds } from "../hooks/useVoteRounds";
import { VOTING } from "../lib/voting";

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

  if (!VOTING || !round || round.status !== "Open") {
    throw notFound();
  }

  return <ReviewPage round={round} />;
}
