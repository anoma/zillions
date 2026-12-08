import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

/** A line under the submit button. */
export function Notice({
  icon,
  className,
  children,
}: {
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      className={twMerge(
        "mt-3 flex items-center justify-center gap-1.5 text-sm text-center font-medium",
        className,
      )}
    >
      {icon}
      {children}
    </p>
  );
}
