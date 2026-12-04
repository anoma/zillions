import type { ComponentProps } from "react";
import { twMerge } from "tailwind-merge";
import { focusRingClassName } from "../ui/utils";

/** The swap flow's full-width call to action. */
export function GoldButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      {...props}
      className={twMerge(
        "h-12 w-full rounded-lg bg-gold text-sm font-medium text-on-gold cursor-pointer",
        "transition-colors duration-300 hover:bg-gold/80",
        "disabled:cursor-default disabled:bg-gold/35 disabled:text-black/50",
        focusRingClassName,
        className,
      )}
    />
  );
}
