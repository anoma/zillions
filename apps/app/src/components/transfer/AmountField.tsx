import type { Ref } from "react";
import { twMerge } from "tailwind-merge";
import { AmountInput } from "../AmountInput";

/** The hero amount field with its error line. `id` is the input's, and prefixes the others. */
export function AmountField({
  id,
  value,
  onChange,
  error,
  describedBy,
  ref,
  unit = "ZEC",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  describedBy?: string;
  ref?: Ref<HTMLInputElement>;
  unit?: string;
}) {
  const errorId = `${id}-error`;
  return (
    <>
      <AmountInput
        id={id}
        ref={ref}
        value={value}
        unit={unit}
        // Digits have no descenders; this takes back the empty space under them.
        className={twMerge("h-20 -mb-3", error && "text-red-700")}
        maxFontSize="4.5rem"
        aria-invalid={Boolean(error)}
        aria-describedby={
          [error && errorId, describedBy].filter(Boolean).join(" ") || undefined
        }
        onChange={(e) => onChange(e.target.value)}
      />
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-sm text-center font-medium text-red-700 motion-safe:animate-fade-in"
        >
          {error}
        </p>
      )}
    </>
  );
}
