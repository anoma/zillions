import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

/**
 * A section of the form's card, with a heading row and room for a control
 * beside it. With `htmlFor` the heading is the label of that control.
 */
export function FormCard({
  heading,
  headingId,
  htmlFor,
  aside,
  className,
  children,
}: {
  heading: ReactNode;
  headingId?: string;
  htmlFor?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={headingId}
      className={twMerge("flex flex-col gap-2", className)}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="text-xs font-medium">
          {htmlFor ? <label htmlFor={htmlFor}>{heading}</label> : heading}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
