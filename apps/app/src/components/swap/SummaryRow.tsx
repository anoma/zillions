import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

/** A label and its value, one line of the swap summary. */
export function SummaryRow({
  label,
  muted,
  children,
}: {
  label: string;
  /** Faded, for values not known yet. */
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={twMerge(
        "flex items-center justify-between gap-4 text-[10px] font-semibold transition-opacity duration-200",
        muted && "opacity-50",
      )}
    >
      <dt>{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
