import { useState } from "react";
import { slippageLabel } from "../../lib/swap";
import { textButtonClassName } from "../ui/utils";
import { SlippageModal } from "./SlippageModal";
import { SummaryRow } from "./SummaryRow";

/** The summary's "Max slippage" row; its value opens the slippage modal. */
export function SlippageControl({
  value,
  onChange,
}: {
  /** "auto" or a percent, like "0.5". */
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = slippageLabel(value);
  return (
    <SummaryRow label="Max slippage">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Max slippage: ${label}`}
        onClick={() => setOpen(true)}
        className={textButtonClassName}
      >
        {label}
      </button>
      {open && (
        <SlippageModal
          value={value}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </SummaryRow>
  );
}
