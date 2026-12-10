import { twMerge } from "tailwind-merge";
import { statusFilters, type StatusFilter } from "../../lib/vote";
import { focusRingClassName } from "../ui/utils";

export function StatusTabs({
  value,
  counts,
  onChange,
}: {
  value: StatusFilter;
  counts: Record<StatusFilter, number>;
  onChange: (value: StatusFilter) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Status"
      className="flex p-1 gap-1 rounded-full bg-black/5"
    >
      {statusFilters.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          onClick={() => onChange(s)}
          className={twMerge(
            "h-8 px-4 rounded-full text-sm font-medium capitalize cursor-pointer",
            "transition-colors duration-300 text-gray-600 hover:text-black",
            value === s && "bg-card text-black shadow-xs",
            focusRingClassName,
          )}
        >
          {s}
          <span className="ml-1.5 text-xs text-gray-500 tabular-nums">
            {counts[s]}
          </span>
        </button>
      ))}
    </div>
  );
}
