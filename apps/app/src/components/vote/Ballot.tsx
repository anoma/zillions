import { twMerge } from "tailwind-merge";
import type { Proposal } from "../../lib/vote";

/** A proposal's options as a choice of one; read-only once the vote is cast. */
export function Ballot({
  proposal,
  value,
  onChange,
  disabled,
}: {
  proposal: Proposal;
  value: number | undefined;
  onChange: (option: number) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-2">
      <legend className="sr-only">Your vote on {proposal.title}</legend>
      {proposal.options.map((o) => {
        const checked = value === o.index;
        return (
          <label
            key={o.index}
            className={twMerge(
              "px-4 py-3.5 grid grid-cols-[1rem_1fr] gap-x-3 rounded-xl bg-white shadow-xs",
              "ring-1 ring-transparent transition-[box-shadow,opacity,background-color] duration-100",
              !disabled &&
                "cursor-pointer hover:ring-line-strong hover:opacity-100",
              checked && "ring-2 ring-gold hover:ring-gold",
              disabled && !checked && "opacity-40",
            )}
          >
            <input
              type="radio"
              name={`proposal-${proposal.id}`}
              checked={checked}
              onChange={() => onChange(o.index)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={twMerge(
                "mt-px size-4 rounded-full border border-line-strong grid place-items-center",
                "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-black",
                checked && "border-black",
              )}
            >
              {checked && <span className="size-2 rounded-full bg-black" />}
            </span>
            <span className="min-w-0">
              <span
                className={twMerge(
                  "block text-sm",
                  checked ? "font-semibold" : "font-medium",
                )}
              >
                {o.label}
              </span>
              {o.description && (
                <span className="mt-1 block text-xs text-gray-600">
                  {o.description}
                </span>
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
