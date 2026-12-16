import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { ChainIcon } from "./swap/ChainIcon";
import { SymbolIcon } from "./swap/TokenIcon";

/**
 * What a token's logos are chosen by. A `TokenResponse` from 1Click's token
 * list is one; so is a token named without it, as ZEC is.
 */
type TokenLike = Pick<TokenResponse, "symbol"> & { blockchain: string };

// Construct an icon for the given token. Visually it contains two images:
// a small logo representing the blockchain on which the token resides, and
// a bigger logo representing the cryptocurrency. When a logo cannot be found
// a default logo is displayed.
export function TokenIcon({ token }: { token: TokenLike }) {
  return (
    <div className="relative inline-flex">
      {/* Main cryptocurrency logo */}
      <SymbolIcon symbol={token.symbol} />
      {/* Blockchain logo overlaid on bottom right */}
      <div className="absolute -bottom-1 -right-1 flex items-center justify-center w-1/2 h-1/2 bg-white rounded-full border border-gray-100 shadow-sm overflow-hidden">
        <ChainIcon blockchain={token.blockchain} />
      </div>
    </div>
  );
}

function abbreviateString(str: string, maxLength: number) {
  return str.length > maxLength ? `${str.slice(0, maxLength)}...` : str;
}

// Construct a labelled icon for the given token: an icon on the left and
// the token's symbol above the token's blockchain on the right.
export function LabelledTokenIcon({ token }: { token: TokenLike }) {
  return (
    <div
      className="flex items-center gap-3"
      title={`${token.symbol} on ${token.blockchain}`}
    >
      {/* The icon on the left. */}
      <TokenIcon token={token} />
      {/* The label on the right. */}
      <div className="flex flex-col items-start">
        {/* Abbreviate the symbol so the drop-down is not too wide. */}
        <span className="font-bold">{abbreviateString(token.symbol, 5)}</span>
        {/* The blockchain on which the token is residing. */}
        <span className="text-xs text-neutral-500">{token.blockchain}</span>
      </div>
    </div>
  );
}
