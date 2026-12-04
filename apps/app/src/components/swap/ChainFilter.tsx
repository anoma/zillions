import { twMerge } from "tailwind-merge";
import { blockchainName } from "../../lib/swap";
import { focusRingClassName } from "../ui/utils";
import { ChainIcon } from "./ChainIcon";

const chipClassName = twMerge(
  "grid size-8 shrink-0 place-items-center rounded-lg cursor-pointer",
  "opacity-40 transition-opacity duration-200 hover:opacity-80",
  "aria-pressed:opacity-100",
  focusRingClassName,
);

/** The picker's sidebar: show every blockchain's tokens, or one's. */
export function ChainFilter({
  blockchains,
  value,
  onChange,
}: {
  blockchains: string[];
  /** The blockchain shown; undefined for all. */
  value: string | undefined;
  onChange: (blockchain: string | undefined) => void;
}) {
  return (
    <nav
      aria-label="Filter by blockchain"
      className="flex w-16 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-line py-3"
    >
      <button
        type="button"
        aria-pressed={value === undefined}
        onClick={() => onChange(undefined)}
        className={twMerge(chipClassName, "text-xs font-semibold")}
      >
        All
      </button>
      {blockchains.map((blockchain) => (
        <button
          key={blockchain}
          type="button"
          aria-pressed={value === blockchain}
          aria-label={blockchainName(blockchain)}
          title={blockchainName(blockchain)}
          onClick={() => onChange(blockchain)}
          className={twMerge(chipClassName, "[&_svg]:size-6")}
        >
          <ChainIcon blockchain={blockchain} />
        </button>
      ))}
    </nav>
  );
}
