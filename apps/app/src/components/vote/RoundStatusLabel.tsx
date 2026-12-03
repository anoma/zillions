import { timeLeft, type Round } from "../../lib/vote";

/** Where a round is, in words, with when it ends or ended; an open one as a pill. */
export function RoundStatusLabel({
  round,
  now,
}: {
  round: Round;
  now: number;
}) {
  if (round.status === "Open") {
    return (
      <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-gold/20 text-black">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
        Open · ends {timeLeft(round.endTime, now)}
      </span>
    );
  }
  if (round.status === "Counting") {
    return (
      <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-black/5">
        Counting votes
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-black/5 text-gray-700">
      Closed ·{" "}
      {new Date(round.endTime * 1000).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}
    </span>
  );
}
