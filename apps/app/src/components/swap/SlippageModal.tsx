import { useState } from "react";
import { twMerge } from "tailwind-merge";
import { SLIPPAGE_PRESETS, isSlippage, slippageLabel } from "../../lib/swap";
import { Modal } from "../ui/Modal";
import { focusRingClassName } from "../ui/utils";

const optionClassName = twMerge(
  "flex h-14 w-full items-center rounded-[5px] bg-card px-5 text-left text-sm font-semibold dark:bg-surface",
  "transition-colors duration-200",
);

/** Pick the swap's max slippage: auto, a preset, or a custom percent. */
export function SlippageModal({
  value,
  onChange,
  onClose,
}: {
  /** "auto" or a percent, like "0.5". */
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
}) {
  const isCustom = value !== "auto" && !SLIPPAGE_PRESETS.includes(value);
  const [custom, setCustom] = useState(isCustom ? value : "");
  const customSelected = isCustom || isSlippage(custom);

  const pick = (choice: string) => {
    onChange(choice);
    onClose();
  };

  return (
    <Modal title="Slippage settings" onClose={onClose} className="max-w-100">
      <ul className="flex flex-col gap-1.5 px-7 pt-6 pb-7">
        {["auto", ...SLIPPAGE_PRESETS].map((choice) => (
          <li key={choice}>
            <button
              type="button"
              aria-pressed={value === choice && !customSelected}
              onClick={() => pick(choice)}
              className={twMerge(
                optionClassName,
                "cursor-pointer hover:bg-gold/30 aria-pressed:bg-gold dark:aria-pressed:bg-gold",
                focusRingClassName,
              )}
            >
              {slippageLabel(choice)}
            </button>
          </li>
        ))}
        <li>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isSlippage(custom)) pick(custom);
            }}
          >
            <label
              className={twMerge(
                optionClassName,
                "justify-between gap-4 cursor-text",
                customSelected && "bg-gold dark:bg-gold",
              )}
            >
              Custom
              <span className="flex items-center gap-1">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={custom}
                  onChange={(e) => {
                    setCustom(e.target.value);
                    if (isSlippage(e.target.value)) onChange(e.target.value);
                  }}
                  aria-invalid={custom !== "" && !isSlippage(custom)}
                  autoComplete="off"
                  className={twMerge(
                    "w-16 bg-transparent text-right outline-none placeholder:text-black/20",
                    "aria-invalid:text-red-700",
                  )}
                />
                %
              </span>
            </label>
          </form>
        </li>
      </ul>
    </Modal>
  );
}
