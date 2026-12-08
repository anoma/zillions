import { twMerge } from "tailwind-merge";
import { ArrowRightIcon } from "../../icons/ArrowRightIcon";

const POOL_LABEL = { shielded: "Shielded", transparent: "Transparent" };

/** A transfer's fixed source and destination pools, as one row. */
export function PoolRoute({
  from,
  to,
  fromTitle,
}: {
  from: "shielded" | "transparent";
  to: "shielded" | "transparent";
  fromTitle?: string;
}) {
  const pill = (pool: "shielded" | "transparent", title?: string) => (
    <span
      title={title}
      className={twMerge(
        "h-10 flex items-center justify-center rounded-full text-sm font-medium",
        pool === "shielded"
          ? "bg-gold text-on-gold"
          : "border border-line bg-card",
      )}
    >
      {POOL_LABEL[pool]}
    </span>
  );
  return (
    <p className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <span className="sr-only">From</span>
      {pill(from, fromTitle)}
      <span className="sr-only">to</span>
      <ArrowRightIcon aria-hidden="true" className="size-4 text-black/50" />
      {pill(to)}
    </p>
  );
}
