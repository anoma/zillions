import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { formatAmount } from "../../lib/utils";
import { ReceiveRow } from "./ReceiveRow";
import { SlippageControl } from "./SlippageControl";
import { SummaryRow } from "./SummaryRow";

/** Max slippage, then the rate and minimum out once there's an amount. */
export function SwapSummary({
  fromToken,
  toToken,
  amounts,
  slippage,
  setSlippage,
}: {
  fromToken: TokenResponse;
  toToken: TokenResponse;
  /** Whole units; undefined until the user enters an amount. */
  amounts?: { from: string; to: string; minTo: string };
  slippage: string;
  setSlippage: (slippage: string) => void;
}) {
  return (
    <dl className="flex flex-col gap-2.5">
      <SlippageControl value={slippage} onChange={setSlippage} />
      <SummaryRow label="Exchange rate" muted={!amounts}>
        {amounts
          ? `${formatAmount(amounts.from)} ${fromToken.symbol} ≈ ${formatAmount(amounts.to)} ${toToken.symbol}`
          : "—"}
      </SummaryRow>
      <ReceiveRow
        symbol={toToken.symbol}
        amounts={amounts && { estimate: amounts.to, min: amounts.minTo }}
        slippage={slippage}
      />
    </dl>
  );
}
