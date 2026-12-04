import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { abbreviateString } from "../../lib/swap";
import { TokenIcon } from "./TokenIcon";

// Construct a labelled icon for the given token: an icon on the left and
// the token's symbol above the token's blockchain on the right.
export function LabelledTokenIcon({ token }: { token: TokenResponse }) {
  return (
    <div
      className="flex items-center gap-3"
      title={`${token.symbol} on ${token.blockchain}`}
    >
      {/* The icon on the left. */}
      <TokenIcon token={token} className="size-8 [&_svg]:size-full" />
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
