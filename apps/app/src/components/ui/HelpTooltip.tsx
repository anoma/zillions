import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { LuCircleHelp } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { focusRingClassName } from "./utils";

/**
 * A "?" button that shows a short note on click, tap, Enter or Space; Escape,
 * a click outside or tabbing away hides it. A toggletip rather than a hover
 * tooltip: it works by touch and keyboard, and the note stays put while read.
 */
export function HelpTooltip({
  label,
  children,
  align = "end",
  className,
}: {
  /** The button's accessible name, like "About slippage". */
  label: string;
  /** The note. Keep it to a sentence or two of plain text. */
  children: ReactNode;
  /** Which edge of the note lines up with the button. */
  align?: "start" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const noteId = useId();

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [open]);

  return (
    <span
      ref={ref}
      className={twMerge("relative inline-flex align-middle", className)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        // Escape here closes only the note, not a modal it sits in.
        e.stopPropagation();
        setOpen(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={noteId}
        onClick={() => setOpen(!open)}
        className={twMerge(
          // The padding grows the hit area to 24px; the margin keeps the row's height.
          "-m-1 grid place-items-center rounded-full p-1 cursor-pointer text-gray-500",
          "transition-colors duration-300 hover:text-black aria-expanded:text-black",
          focusRingClassName,
        )}
      >
        <LuCircleHelp aria-hidden="true" className="size-3.5" />
      </button>
      {/* A live region that's always there, so screen readers announce the note as it fills. */}
      <span id={noteId} role="status">
        {open && (
          <span
            className={twMerge(
              "absolute bottom-full z-20 mb-2 w-56 px-3 py-2",
              "rounded-[10px] border border-line-strong bg-card shadow-[0_4px_20px_rgb(0_0_0/0.08)]",
              "text-left text-[10px] leading-snug font-normal text-gray-600",
              "motion-safe:animate-fade-in",
              align === "end" ? "-right-1" : "-left-1",
            )}
          >
            {children}
          </span>
        )}
      </span>
    </span>
  );
}
