import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useDeferredValue, useMemo, useState } from "react";
import { twMerge } from "tailwind-merge";
import { searchTokens } from "../../lib/swap";
import { Modal } from "../ui/Modal";
import { TokenOption } from "./TokenOption";

/** Pick a token to swap, searching by symbol or blockchain. */
export function TokenPickerModal({
  title,
  sectionLabel,
  tokens,
  selected,
  onSelect,
  onClose,
}: {
  title: string;
  /** Heads the list, when given. */
  sectionLabel?: string;
  tokens: TokenResponse[];
  selected: TokenResponse;
  onSelect: (token: TokenResponse) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  // The list re-renders after the keystroke paints, so typing never waits on it.
  const deferredQuery = useDeferredValue(query);

  const shown = useMemo(
    () => searchTokens(tokens, deferredQuery),
    [tokens, deferredQuery],
  );

  return (
    <Modal
      title={title}
      onClose={onClose}
      className="h-[min(42rem,calc(100dvh-2rem))] max-w-102"
    >
      <div className="px-7 pt-6 pb-5">
        <input
          type="search"
          aria-label="Search assets"
          placeholder="Search by asset or chain"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus={matchMedia("(pointer: fine)").matches}
          autoComplete="off"
          spellCheck={false}
          className={twMerge(
            "h-11 w-full rounded-lg bg-black/8 px-4 font-medium outline-none",
            "[&::-webkit-search-cancel-button]:appearance-none",
            // 16px on phones: iOS zooms into any smaller field on focus.
            "text-base sm:text-sm placeholder:text-black/50",
            "focus-visible:outline-2 focus-visible:outline-black/20",
          )}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line px-4 pt-3 pb-6">
        {sectionLabel && (
          <h3 className="px-3 pt-1 pb-3 text-xs font-medium">{sectionLabel}</h3>
        )}
        {shown.length ? (
          <ul className="flex flex-col gap-1">
            {shown.map((token) => (
              // Rows out of view skip layout and paint until scrolled to.
              <li
                key={token.assetId}
                className="[contain-intrinsic-size:auto_4rem] [content-visibility:auto]"
              >
                <TokenOption
                  token={token}
                  selected={token.assetId === selected.assetId}
                  onSelect={onSelect}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-6 text-center text-sm text-gray-500">
            No assets match.
          </p>
        )}
      </div>
    </Modal>
  );
}
