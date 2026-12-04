import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useState } from "react";
import { twMerge } from "tailwind-merge";
import { ChevronDownIcon } from "../../icons/ChevronDownIcon";
import { blockchainName } from "../../lib/swap";
import { abbreviateString } from "../../lib/utils";
import { focusRingClassName } from "../ui/utils";
import { TokenIcon } from "./TokenIcon";
import { TokenPickerModal } from "./TokenPickerModal";

/**
 * The chosen token, which opens the token picker. Read-only, it only shows
 * the token: the side of a swap that is always ZEC.
 */
export function CurrencySelector({
  tokens,
  token,
  setToken,
  readOnly = false,
  onChange,
  pickerTitle,
  pickerSectionLabel,
}: {
  tokens: TokenResponse[];
  token: TokenResponse;
  setToken: (token: TokenResponse) => void;
  readOnly?: boolean;
  onChange: (token?: TokenResponse) => void;
  pickerTitle: string;
  pickerSectionLabel?: string;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const label = `${token.symbol} on ${blockchainName(token.blockchain)}`;
  return (
    <div className="shrink-0">
      <button
        type="button"
        disabled={readOnly}
        aria-label={label}
        aria-haspopup={readOnly ? undefined : "dialog"}
        onClick={() => setPickerOpen(true)}
        title={label}
        className={twMerge(
          "flex items-center gap-2.5 rounded-lg py-1 pr-1 text-xl font-medium",
          "enabled:cursor-pointer",
          focusRingClassName,
        )}
      >
        <TokenIcon token={token} className="size-8" />
        {abbreviateString(token.symbol, 8)}
        {!readOnly && (
          <ChevronDownIcon aria-hidden="true" className="size-3.5" />
        )}
      </button>
      {pickerOpen && (
        <TokenPickerModal
          title={pickerTitle}
          sectionLabel={pickerSectionLabel}
          tokens={tokens}
          selected={token}
          onSelect={(picked) => {
            if (picked.assetId !== token.assetId) onChange(picked);
            setToken(picked);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
