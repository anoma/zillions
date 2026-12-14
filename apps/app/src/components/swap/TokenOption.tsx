import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { memo } from "react";
import { twMerge } from "tailwind-merge";
import { blockchainName } from "../../lib/swap";
import { formatUsd, usdValue } from "../../lib/utils";
import { focusRingClassName } from "../ui/utils";
import { TokenIcon } from "./TokenIcon";

/**
 * A token in the picker: its logo, symbol and blockchain, and what the user
 * holds of it. Memoised: each logo is a large inline SVG, and a keystroke in
 * the search should only build the rows it adds.
 */
export const TokenOption = memo(function TokenOption({
  token,
  balance,
  selected,
  onSelect,
}: {
  token: TokenResponse;
  /** Whole units the user holds; without it, no amount or value shows. */
  balance?: string;
  selected: boolean;
  onSelect: (token: TokenResponse) => void;
}) {
  const chain = blockchainName(token.blockchain);
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      aria-label={`${token.symbol} on ${chain}`}
      onClick={() => onSelect(token)}
      className={twMerge(
        "flex h-16 w-full items-center gap-3 rounded-sm px-3 text-left cursor-pointer",
        "transition-colors duration-200 hover:bg-black/5",
        selected && "bg-black/5",
        focusRingClassName,
        // The row's <li> clips paint (content-visibility): ring inside.
        "focus-visible:-outline-offset-2",
      )}
    >
      <TokenIcon token={token} className="size-8 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-sm font-semibold">{token.symbol}</span>
        <span className="truncate text-[0.6875rem] font-medium text-gray-500">
          {chain}
        </span>
      </span>
      {balance !== undefined && (
        <span className="flex flex-col items-end gap-0.5 text-right">
          <span className="text-sm font-semibold">{balance}</span>
          <span className="text-[0.6875rem] font-medium text-gray-500">
            {formatUsd(usdValue(balance, token.price))}
          </span>
        </span>
      )}
    </button>
  );
});
