import type { ReactNode } from "react";
import { slippageLabel } from "../../lib/swap";
import { HelpTooltip } from "../ui/HelpTooltip";
import { SummaryRow } from "./SummaryRow";

/** The summary's "You receive" row: the amount left after max slippage, with a note on what slippage is. */
export function ReceiveRow({
  slippage,
  muted,
  children,
}: {
  slippage: string;
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <SummaryRow label="You receive (estimate)" muted={muted}>
      <span className="inline-flex items-center gap-1.5">
        {children}
        <HelpTooltip label="About this estimate">
          The least you get after max slippage ({slippageLabel(slippage)}).
          Slippage is how far the price may move before the swap settles.
        </HelpTooltip>
      </span>
    </SummaryRow>
  );
}
