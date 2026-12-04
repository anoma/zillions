import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useState } from "react";
import { twMerge } from "tailwind-merge";
import { ChevronDownIcon } from "../../icons/ChevronDownIcon";
import { abbreviateString } from "../../lib/swap";
import { focusRingClassName } from "../ui/utils";
import { LabelledTokenIcon } from "./LabelledTokenIcon";
import { TokenIcon } from "./TokenIcon";

// Display a drop-down element for selecting tokens. It displays the given
// token, and when a different token is selected in the drop-down, the given
// lambda is called. If readOnly is true, then the arrow disappears and a
// drop-down is no longer displayed upon clicks. The drop-down menu is
// populated by the supplied list of tokens.
export function CurrencySelector({
  tokens,
  token,
  setToken,
  readOnly = false,
  onChange,
}: {
  tokens: TokenResponse[];
  token: TokenResponse;
  setToken: (token: TokenResponse) => void;
  readOnly?: boolean;
  onChange: (token?: TokenResponse) => void;
}) {
  // Represents whether the drop-down is currently open or not
  const [dropdownOpen, setDropdownOpen] = useState(false);
  return (
    <div
      className="relative shrink-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setDropdownOpen(false);
        }
      }}
    >
      {/* The currently selected item in the drop-down. */}
      <button
        type="button"
        disabled={readOnly}
        aria-label={`${token.symbol} on ${token.blockchain}`}
        aria-expanded={readOnly ? undefined : dropdownOpen}
        onClick={() => setDropdownOpen(!dropdownOpen)}
        title={`${token.symbol} on ${token.blockchain}`}
        className={twMerge(
          "flex items-center gap-2.5 rounded-lg py-1 pr-1 text-xl font-medium",
          "enabled:cursor-pointer",
          focusRingClassName,
        )}
      >
        <TokenIcon token={token} className="size-8 [&_svg]:size-full" />
        {abbreviateString(token.symbol, 8)}
        {!readOnly && (
          <ChevronDownIcon aria-hidden="true" className="size-3.5" />
        )}
      </button>
      {/* The drop-down list populated by the supplied tokens. */}
      {dropdownOpen && (
        <div className="absolute z-10 w-full min-w-max mt-1 bg-card border border-line rounded-xl shadow-lg max-h-60 overflow-y-auto">
          {tokens.map((c: TokenResponse) => (
            <button
              key={c.assetId}
              type="button"
              onClick={() => {
                if (onChange && c !== token) onChange(c);
                // Button click sets the actively displayed token
                setToken(c);
                setDropdownOpen(false);
              }}
              className={twMerge(
                "flex w-full items-center gap-3 p-3 text-sm transition-colors hover:bg-neutral-100",
                token.assetId === c.assetId ? "bg-neutral-50" : "",
              )}
            >
              <LabelledTokenIcon token={c} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
