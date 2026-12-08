import type { ComponentProps } from "react";
import { twMerge } from "tailwind-merge";
import { fitFontSize } from "../lib/utils";
import { placeholderClassName } from "./ui/utils";

/** The unit after a hero amount, sized relative to it. */
export function AmountUnit({ unit = "ZEC" }: { unit?: string }) {
  return <span className="ml-[0.4em] text-[0.4em]">{unit}</span>;
}

/**
 * The big ZEC amount field with its unit beside it; the font shrinks to fit
 * the value. The field is as wide as the number, so the unit follows it.
 */
export function AmountInput({
  value,
  className,
  maxFontSize = "6rem",
  unit = "ZEC",
  ...props
}: ComponentProps<"input"> & {
  value: string;
  maxFontSize?: string;
  unit?: string;
}) {
  return (
    <div
      className={twMerge(
        "@container flex items-center justify-center",
        className,
      )}
    >
      {/* Chrome won't set an input's line-height below normal; the sizer and
          unit match it so all three share a baseline. While empty, the unit
          follows the placeholder's colour. */}
      <div
        className={twMerge(
          "flex items-baseline leading-[normal] font-medium transition-colors duration-300 ease-out-circ",
          "has-placeholder-shown:text-black/35 has-[input:placeholder-shown:hover:not(:focus)]:text-black/60",
        )}
        style={{
          fontSize: fitFontSize(value.length + 2, maxFontSize),
        }}
      >
        <span className="grid">
          {/* Sizes the cell to the number, plus the input's placeholder padding; the input fills it. */}
          <span
            aria-hidden="true"
            className={twMerge(
              "col-start-1 row-start-1 invisible whitespace-pre",
              !value && "pl-[0.06em]",
            )}
          >
            {value || "0"}
          </span>
          <input
            name="amount"
            type="text"
            inputMode="decimal"
            aria-label={`Amount in ${unit}`}
            placeholder="0"
            autoComplete="off"
            // Desktop only: on touch screens it would pop the keyboard over the form.
            autoFocus={matchMedia("(pointer: fine)").matches}
            className={twMerge(
              // Zero intrinsic width, so the sizer alone sets the cell's width.
              "col-start-1 row-start-1 w-0 min-w-full bg-transparent outline-none",
              // A hair of padding keeps the caret off the placeholder's edge.
              "placeholder-shown:pl-[0.06em]",
              placeholderClassName,
            )}
            value={value}
            {...props}
          />
        </span>
        {unit && <AmountUnit unit={unit} />}
      </div>
    </div>
  );
}

/** A fixed hero amount, drawn like `AmountInput`. */
export function AmountDisplay({
  value,
  className,
  maxFontSize = "4.5rem",
  unit = "ZEC",
}: {
  value: string;
  className?: string;
  maxFontSize?: string;
  unit?: string;
}) {
  return (
    <div
      className={twMerge(
        "@container h-20 flex items-center justify-center",
        className,
      )}
    >
      <span
        className="flex items-baseline leading-none font-medium"
        style={{
          fontSize: fitFontSize(value.length + 2, maxFontSize),
        }}
      >
        {value}
        {unit && <AmountUnit unit={unit} />}
      </span>
    </div>
  );
}
