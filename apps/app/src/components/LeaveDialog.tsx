import { useId, type ReactNode } from "react";
import { ActionButton } from "./ui/ActionButton";

/**
 * Asked when `useLeaveGuard` holds a navigation: `children` says what's still
 * going on and what leaving does to it.
 */
export function LeaveDialog({
  children,
  onStay,
  onLeave,
}: {
  children: ReactNode;
  onStay: () => void;
  onLeave: () => void;
}) {
  const titleId = useId();
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-6">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-90 flex flex-col gap-3 rounded-2xl bg-surface p-6 text-center"
      >
        <h2 id={titleId} className="text-base font-semibold">
          Leave this page?
        </h2>
        <p className="text-sm text-gray-600">{children}</p>
        <div className="mt-3 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="px-4 py-2 rounded-full text-sm font-medium text-gray-600 transition-colors duration-300 hover:bg-black/5"
          >
            Leave anyway
          </button>
          <ActionButton
            type="button"
            size="sm"
            outlineColor="black"
            autoFocus
            onClick={onStay}
          >
            Stay
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
