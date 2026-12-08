import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { formatAmount, formatUsd } from "../../lib/utils";
import { TokenIcon } from "./TokenIcon";

/** One side of a quote: the token, how much of it, and what that's worth. */
export function QuoteAmount({
  token,
  amount,
  usd,
}: {
  token: TokenResponse;
  /** Whole units. */
  amount: string;
  /** Whole dollars. */
  usd: string;
}) {
  return (
    <div className="flex items-start gap-5">
      <TokenIcon token={token} className="size-10 shrink-0" />
      <div className="flex min-w-0 flex-col mt-0.5">
        <span className="truncate text-2xl leading-tight font-medium">
          {formatAmount(amount)}{" "}
          <span className="text-base">{token.symbol}</span>
        </span>
        <span className="text-xs font-medium text-gray-500">
          {formatUsd(usd)}
        </span>
      </div>
    </div>
  );
}
