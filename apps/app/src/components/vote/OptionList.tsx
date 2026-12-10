import { twMerge } from "tailwind-merge";
import {
  compactZec,
  leadingOption,
  type OptionResult,
  percent,
} from "../../lib/vote";
import { ShareBar } from "./ShareBar";

/** Every option of a ballot, each with its description, share and ZEC. */
export function OptionList({
  results,
  hideShares,
}: {
  results: OptionResult[];
  /** Before the count: the options alone. */
  hideShares?: boolean;
}) {
  const leader = leadingOption(results);
  return (
    <ul className={twMerge("flex flex-col", hideShares ? "gap-4" : "gap-6")}>
      {results.map((r) => {
        const leads = !hideShares && r.index === leader?.index;
        return (
          <li key={r.index}>
            <div
              className={twMerge(
                "text-xs",
                leads ? "font-semibold" : "font-medium",
              )}
            >
              {r.label}
            </div>
            {r.description && (
              <p className="mt-1 text-xs text-gray-600">{r.description}</p>
            )}
            {!hideShares && (
              <>
                <ShareBar
                  share={r.share}
                  stance={r.stance}
                  muted={!!leader && !leads}
                  className="mt-2.5"
                />
                <div className="mt-1.5 flex items-baseline justify-between gap-4 text-[11px] tabular-nums">
                  <span className="text-gray-600">{compactZec(r.zat)} ZEC</span>
                  <span
                    className={twMerge(
                      leads ? "font-semibold" : "font-medium text-gray-600",
                    )}
                  >
                    {percent(r.share)}
                  </span>
                </div>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
