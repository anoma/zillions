import { Link } from "@tanstack/react-router";
import { LuCheck } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import type { VotePicks } from "../../hooks/useBallot";
import { endDate, type Round } from "../../lib/vote";
import { FormPage } from "../FormPage";
import {
  cardClassName,
  sectionLabelClassName,
  textButtonClassName,
} from "../ui/utils";

/** The votes just cast, shown once: only the Keychain keeps them. */
export function Voted({
  round,
  voted,
  picks,
}: {
  round: Round;
  voted: number[];
  picks: VotePicks;
}) {
  const shown = new Set(voted);
  return (
    <FormPage title="Your vote is in" className="max-w-2xl">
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
        <ol className="flex flex-col divide-y divide-line">
          {round.proposals
            .filter((p) => shown.has(p.id))
            .map((p) => (
              <li
                key={p.id}
                className="py-3 first:pt-0 last:pb-0 grid grid-cols-[1.5rem_1fr] text-sm"
              >
                <span className="text-xs text-gray-500 tabular-nums pt-px">
                  {p.id}
                </span>
                <div className="min-w-0">
                  <div className="text-xs text-gray-600">{p.title}</div>
                  <div className="mt-1 font-medium">
                    {p.options.find((o) => o.index === picks[p.id])?.label}
                  </div>
                </div>
              </li>
            ))}
        </ol>
        <p className="text-xs text-gray-600">
          Shown this once. Your Keychain keeps them, and shows them again with
          your password.
        </p>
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
