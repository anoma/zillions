import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { LuCircleHelp } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { focusRingClassName } from "./utils";

/** Gap between the button and the note, and the least gap to the viewport's edge. */
const GAP = 8;

/**
 * A "?" button that shows a short note on click, tap, Enter or Space; Escape,
 * a click outside, tabbing away or scrolling hides it. A toggletip rather than
 * a hover tooltip: it works by touch and keyboard, and the note stays put
 * while read.
 */
export function HelpTooltip({
  label,
  children,
  className,
}: {
  /** The button's accessible name, like "About slippage". */
  label: string;
  /** The note. Keep it to a sentence or two of plain text. */
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number }>();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const noteId = useId();

  // The note lives in <body>, so a faded row, a clipping modal or a sibling's
  // stacking context can't dim, cut or cover it; it's placed by hand instead.
  useLayoutEffect(() => {
    const button = buttonRef.current;
    const note = noteRef.current;
    if (!open || !button || !note) return setPosition(undefined);
    const anchor = button.getBoundingClientRect();
    const { width, height } = note.getBoundingClientRect();
    const above = anchor.top - GAP - height;
    const top = above >= GAP ? above : anchor.bottom + GAP;
    const left = Math.min(
      Math.max(anchor.right - width, GAP),
      window.innerWidth - width - GAP,
    );
    setPosition({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (noteRef.current?.contains(target)) return;
      close();
    };
    document.addEventListener("pointerdown", onOutside);
    // Capture, to hear scrolls of any container, not only the page.
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={noteId}
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !open) return;
          // Escape here closes only the note, not a modal it sits in.
          e.stopPropagation();
          setOpen(false);
        }}
        className={twMerge(
          // The padding grows the hit area to 24px; the margin keeps the row's height.
          "-m-1 inline-grid place-items-center rounded-full p-1 align-middle cursor-pointer text-gray-500",
          "transition-colors duration-300 hover:text-black aria-expanded:text-black",
          focusRingClassName,
          className,
        )}
      >
        <LuCircleHelp aria-hidden="true" className="size-3.5" />
      </button>
      {/* A live region that's always there, so screen readers announce the note as it fills. */}
      {createPortal(
        <span id={noteId} role="status">
          {open && (
            <span
              ref={noteRef}
              style={position}
              className={twMerge(
                "fixed z-[60] w-56 px-3 py-2",
                "rounded-[10px] border border-line-strong bg-card shadow-[0_4px_20px_rgb(0_0_0/0.08)]",
                "text-left text-[10px] leading-snug font-normal text-gray-600",
                // Measured unseen first, then shown where it fits.
                !position && "invisible",
                position && "motion-safe:animate-fade-in",
              )}
            >
              {children}
            </span>
          )}
        </span>,
        document.body,
      )}
    </>
  );
}
