import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useState } from "react";
import { twMerge } from "tailwind-merge";
import { blockchainName } from "../../lib/swap";
import { ChainFilter } from "./ChainFilter";
import { Modal } from "./Modal";
import { TokenOption } from "./TokenOption";

/** Pick a token to swap, searching by symbol or blockchain, filtering by blockchain. */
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
  const [blockchain, setBlockchain] = useState<string>();

  const blockchains = [...new Set(tokens.map((t) => t.blockchain))].sort(
    (a, b) => blockchainName(a).localeCompare(blockchainName(b)),
  );
  const q = query.trim().toLowerCase();
  const shown = tokens.filter(
    (t) =>
      (blockchain === undefined || t.blockchain === blockchain) &&
      (t.symbol.toLowerCase().includes(q) ||
        blockchainName(t.blockchain).toLowerCase().includes(q)),
  );

  return (
    <Modal
      title={title}
      onClose={onClose}
      className="h-[min(42rem,calc(100dvh-2rem))] max-w-140"
    >
      <div className="px-7 pt-6 pb-5">
        <input
          type="search"
          aria-label="Search assets"
          placeholder="Search"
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
      <div className="flex min-h-0 flex-1 border-t border-line">
        <ChainFilter
          blockchains={blockchains}
          value={blockchain}
          onChange={setBlockchain}
        />
        <div className="min-w-0 flex-1 overflow-y-auto px-4 pt-3 pb-6">
          {sectionLabel && (
            <h3 className="px-3 pt-1 pb-3 text-xs font-medium">
              {sectionLabel}
            </h3>
          )}
          {shown.length ? (
            <ul className="flex flex-col gap-1">
              {shown.map((token) => (
                <li key={token.assetId}>
                  <TokenOption
                    token={token}
                    selected={token.assetId === selected.assetId}
                    onSelect={() => onSelect(token)}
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
      </div>
    </Modal>
  );
}
