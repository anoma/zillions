import { createFileRoute, notFound, useParams } from "@tanstack/react-router";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { BallotPage } from "../components/vote/BallotPage";
import { useVoteRounds } from "../hooks/useVoteRounds";
import { VOTING } from "../lib/voting";

type BallotSearch = { p?: number };

export const Route = createFileRoute("/vote_/$roundId/ballot")({
  component: BallotRoute,
  validateSearch: (search: Record<string, unknown>): BallotSearch => ({
    p: Number.isInteger(Number(search.p)) ? Number(search.p) : undefined,
  }),
});

function BallotRoute() {
  const { roundId = "" } = useParams({ strict: false });
  const { p } = Route.useSearch();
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

  return <BallotPage round={round} p={p} />;
}
