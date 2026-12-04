import { createFileRoute } from "@tanstack/react-router";
import { twMerge } from "tailwind-merge";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { inputClassName } from "../components/ui/utils";
import { RoundSection } from "../components/vote/RoundSection";
import { StatusTabs } from "../components/vote/StatusTabs";
import { useNow } from "../hooks/useNow";
import { useVoteRounds } from "../hooks/useVoteRounds";
import {
  statusFilters,
  type Proposal,
  type Round,
  type StatusFilter,
} from "../lib/vote";

type VoteSearch = { status?: StatusFilter; poll?: string; q?: string };

export const Route = createFileRoute("/vote")({
  component: VoteRoute,
  validateSearch: (search: Record<string, unknown>): VoteSearch => ({
    status: statusFilters.find((s) => s === search.status),
    poll: typeof search.poll === "string" ? search.poll : undefined,
    q: typeof search.q === "string" ? search.q : undefined,
  }),
});

// "Open" takes in polls being counted: their results aren't out either.
const matchesStatus = (round: Round, status: StatusFilter) =>
  status === "all" || (status === "closed") === (round.status === "Closed");

const matchesQuery = (proposal: Proposal, q: string) =>
  `${proposal.title}\n${proposal.description}`
    .toLowerCase()
    .includes(q.toLowerCase());

function VoteRoute() {
  const { status = "all", poll: roundId, q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const rounds = useVoteRounds();
  const now = useNow(60_000);

  if (rounds.isPending) {
    return <PageLoader />;
  }

  if (!rounds.isSuccess) {
    return <PageError>{String(rounds.error)}</PageError>;
  }

  const setSearch = (next: VoteSearch) =>
    navigate({
      search: (prev) => ({ ...prev, ...next }),
      replace: true,
    });

  const shown = rounds.data
    .filter((r) => matchesStatus(r, status))
    .filter((r) => !roundId || r.id === roundId)
    .map((r) => ({
      round: r,
      proposals: q
        ? r.proposals.filter((p) => matchesQuery(p, q))
        : r.proposals,
    }))
    .filter((r) => r.proposals.length > 0);

  return (
    <section
      aria-labelledby="vote-title"
      className="p-10 pt-8 max-sm:px-6 overflow-auto"
    >
      <h2 id="vote-title" className="text-2xl font-semibold tracking-tight">
        Vote
      </h2>
      <p className="mt-2 max-w-160 text-sm text-gray-600">
        Polls of Zcash coinholders, each on one or more proposals. Votes count
        by the ZEC held and stay private: only each option's total is published,
        once voting ends.
      </p>

      <div className="mt-8 pb-6 flex flex-wrap items-center gap-3 border-b border-line-strong">
        <StatusTabs
          value={status}
          counts={{
            all: rounds.data.length,
            open: rounds.data.filter((r) => r.status !== "Closed").length,
            closed: rounds.data.filter((r) => r.status === "Closed").length,
          }}
          onChange={(s) => setSearch({ status: s === "all" ? undefined : s })}
        />
        <select
          aria-label="Poll"
          value={roundId ?? ""}
          onChange={(e) => setSearch({ poll: e.target.value || undefined })}
          className={twMerge(
            inputClassName,
            "w-auto max-w-64 h-10 pr-8 text-sm cursor-pointer",
          )}
        >
          <option value="">All polls</option>
          {rounds.data.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search proposals"
          placeholder="Search proposals"
          value={q}
          onChange={(e) => setSearch({ q: e.target.value || undefined })}
          className={twMerge(inputClassName, "h-10 text-sm sm:w-64 sm:ml-auto")}
        />
      </div>

      {shown.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-600">
          No proposals match these filters
        </p>
      ) : (
        shown.map(({ round, proposals }) => (
          <RoundSection
            key={round.id}
            round={round}
            proposals={proposals}
            searching={q !== ""}
            now={now}
          />
        ))
      )}
    </section>
  );
}
