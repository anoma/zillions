import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import { TotalRow } from "../PlannedFee";

/** The fee breakdown: `rows` then the total line. */
export function Breakdown({
  label,
  total,
  className,
  children,
}: {
  label?: string;
  total?: bigint;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Summary"
      className={twMerge(
        "flex flex-col gap-1.5 px-4 pt-4 border-t border-line",
        className,
      )}
    >
      {children}
      <TotalRow label={label} value={total} />
    </section>
  );
}
