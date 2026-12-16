import { slippageLabel } from "../../lib/swap";
import { formatAmount } from "../../lib/utils";
import { HelpTooltip } from "../ui/HelpTooltip";
import { SummaryRow } from "./SummaryRow";

/** The summary's "You receive" row: the quoted amount, with a note on the least that max slippage leaves. */
export function ReceiveRow({
  symbol,
  amounts,
  slippage,
}: {
  symbol: string;
  /** Whole units; undefined until there's a quote. */
  amounts?: { estimate: string; min: string };
  slippage: string;
}) {
  return (
    <SummaryRow label="You receive (estimate)" muted={!amounts}>
      <span className="inline-flex items-center gap-1.5">
        {amounts ? `${formatAmount(amounts.estimate)} ${symbol}` : "—"}
        <HelpTooltip label="About this estimate">
          {amounts && (
            <strong className="block mb-1 font-semibold text-black">
              At least {formatAmount(amounts.min)} {symbol} (estimate)
            </strong>
          )}
          Max slippage ({slippageLabel(slippage)}) is how far the price may move
          before the swap settles. If it moves further, your funds are refunded.
        </HelpTooltip>
      </span>
    </SummaryRow>
  );
}
