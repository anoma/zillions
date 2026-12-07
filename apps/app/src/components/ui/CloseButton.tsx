import { GoX } from "react-icons/go";
import { twMerge } from "tailwind-merge";
import { focusRingClassName } from "./utils";

/** The round × that closes a modal, drawer or panel. */
export function CloseButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label="Close"
      onClick={onClick}
      className={twMerge(
        "grid size-8 shrink-0 place-items-center rounded-full border border-black/10 cursor-pointer",
        "transition-colors duration-300 hover:bg-gold/15",
        focusRingClassName,
        className,
      )}
    >
      <GoX className="size-4" />
    </button>
  );
}
