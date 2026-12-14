import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { twMerge } from "tailwind-merge";
import { useEscapeKey } from "../../hooks/useEscapeKey";
import { CloseButton } from "./CloseButton";

/** A titled dialog over a blurred page; closes on Esc, the ×, or a click outside. */
export function Modal({
  title,
  onClose,
  className,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Sizes the dialog. */
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();

  useEscapeKey(onClose);

  return createPortal(
    <div
      className="fixed inset-0 z-50 grid place-items-center p-4"
      // React bubbles events through portals to the opener: keep a form in
      // the modal from also submitting the form the modal was opened from.
      onSubmit={(e) => e.stopPropagation()}
    >
      <div
        className="absolute inset-0 bg-black/20 dark:bg-surface/60 backdrop-blur-sm transition-opacity duration-300 starting:opacity-0"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={twMerge(
          // Isolated so ActionButton's fill, painted at z-index -1, stays above the surface.
          "relative isolate flex w-full flex-col overflow-hidden",
          "rounded-[10px] bg-surface shadow-[0_4px_34px_rgb(0_0_0/0.25)]",
          // The dark page is the same surface: lift the modal off it.
          "dark:border dark:border-line-strong dark:bg-card",
          "transition-[opacity,scale] duration-300 ease-out-circ starting:scale-95 starting:opacity-0",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-4 px-7 pt-7">
          <h2 id={titleId} className="font-montaga text-xl">
            {title}
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
