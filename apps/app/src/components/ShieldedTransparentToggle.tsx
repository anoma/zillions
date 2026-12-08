import type { KeyboardEvent } from "react";
import { twMerge } from "tailwind-merge";

const OPTIONS = [
  { isTransparent: false, label: "Shielded" },
  { isTransparent: true, label: "Transparent" },
];

/** Shielded/Transparent segmented control: a radio group, a dark tab sliding on a grey track. */
export function ShieldedTransparentToggle({
  id,
  isTransparent,
  setIsTransparent,
  label,
  size = "md",
}: {
  /** Given to the selected option, so a `<label>` can focus it. */
  id?: string;
  isTransparent: boolean;
  setIsTransparent: (value: boolean) => void;
  label?: string;
  /** `sm` for tight spots like the account drawer. */
  size?: "md" | "sm";
}) {
  const sm = size === "sm";
  // Arrow keys move between the two options, as in any radio group.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      return;
    }
    e.preventDefault();
    const next = !isTransparent;
    setIsTransparent(next);
    e.currentTarget.querySelectorAll("button")[next ? 1 : 0]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={twMerge(
        "relative h-11 w-full grid grid-cols-2 rounded-[10px] bg-black/5 text-sm",
        sm && "h-8 rounded-lg text-xs",
      )}
    >
      <span
        aria-hidden="true"
        className={twMerge(
          // Stays dark in dark mode too, where `black` is the light ink.
          "absolute inset-y-0 left-0 w-1/2 rounded-[10px] bg-black dark:bg-line-strong",
          "transition-[translate] duration-300 ease-out",
          sm && "rounded-lg",
          isTransparent && "translate-x-full",
        )}
      />
      {OPTIONS.map((option) => {
        const selected = option.isTransparent === isTransparent;
        return (
          <button
            key={option.label}
            type="button"
            role="radio"
            id={selected ? id : undefined}
            // Keeps the option's own name; a <label> pointing here would replace it.
            aria-label={option.label}
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => setIsTransparent(option.isTransparent)}
            className={twMerge(
              "relative rounded-[10px] font-medium transition-colors duration-300",
              sm && "rounded-lg",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black",
              selected
                ? twMerge(
                    "cursor-default",
                    option.isTransparent
                      ? "text-surface dark:text-black"
                      : "text-gold",
                  )
                : "cursor-pointer text-black/45 hover:text-black/70",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
