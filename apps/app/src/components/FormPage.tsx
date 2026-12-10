import { type ReactNode, useId } from "react";
import { twMerge } from "tailwind-merge";

/**
 * A form page: a centered column under a title. With `onSubmit`
 * the column is the `<form>`; its sections stack inside, spaced apart.
 */
export function FormPage({
  title,
  before,
  onSubmit,
  className,
  children,
}: {
  title: ReactNode;
  /** Placed ahead of the title, e.g. a back button positioned over the column. */
  before?: ReactNode;
  onSubmit?: () => void;
  /** For a page whose column isn't the usual width. */
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const Card = onSubmit ? "form" : "section";

  return (
    <div className="p-8 pt-10 max-sm:px-6">
      <Card
        aria-labelledby={titleId}
        // Isolated so ActionButton's fill, painted at z-index -1, stays above the card.
        className={twMerge(
          "relative isolate mx-auto max-w-120 flex flex-col gap-7",
          className,
        )}
        onSubmit={
          onSubmit &&
          ((e) => {
            e.preventDefault();
            onSubmit();
          })
        }
      >
        {before}
        <h1
          id={titleId}
          className="text-center text-lg font-semibold tracking-tight"
        >
          {title}
        </h1>
        {children}
      </Card>
    </div>
  );
}
