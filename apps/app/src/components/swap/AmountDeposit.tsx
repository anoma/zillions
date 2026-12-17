import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useNavigate } from "@tanstack/react-router";
import { QRCode } from "react-qr-code";
import { shortenAddress } from "../../lib/utils";
import { CopyToClipboardControl } from "../CopyToClipboardControl";
import { qrClassName } from "../ui/utils";
import { GoldButton } from "./GoldButton";
import { QuoteAmount } from "./QuoteAmount";

// Asks the user to deposit the given amount at the given deposit address, as a
// QR code and a copyable address, with the deposit memo below it on chains
// that need one. Only inbound swaps have a deposit to make.
export function AmountDeposit({
  amountIn,
  amountInUsd,
  fromToken,
  depositAddress,
  depositMemo,
}: {
  amountIn: string;
  amountInUsd: string;
  fromToken: TokenResponse;
  depositAddress: string;
  /**
   * Required with the address on chains that share it between swaps: a
   * deposit sent without it isn't credited to this swap.
   */
  depositMemo?: string;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col px-7 pt-6 pb-7">
      <p className="text-xs font-medium">
        {depositMemo
          ? "Send exactly this amount to the address below, including the memo, to complete the swap."
          : "Send exactly this amount to the address below to complete the swap."}
      </p>
      <div className="mx-auto mt-5">
        <QuoteAmount token={fromToken} amount={amountIn} usd={amountInUsd} />
      </div>

      <div className="mt-6 flex flex-col items-center gap-3 rounded-[10px] bg-card p-5 pb-3 dark:bg-surface">
        <QRCode
          value={depositAddress}
          size={180}
          bgColor="transparent"
          fgColor="#000000"
          level="M"
          title="QR code of the deposit address"
          className={qrClassName}
        />
        <CopyToClipboardControl
          value={depositAddress}
          className="gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors duration-300 hover:bg-gold/15"
          iconClassName="size-3.5"
        >
          <span className="font-mono text-neutral-700">
            {shortenAddress(depositAddress, 8, 6, "…")}
          </span>
        </CopyToClipboardControl>
        {depositMemo && (
          <div className="flex flex-col items-center gap-1 border-t border-line pt-3 w-full">
            <span className="text-xs font-medium text-gray-600">
              Memo (required)
            </span>
            <CopyToClipboardControl
              value={depositMemo}
              className="gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors duration-300 hover:bg-gold/15"
              iconClassName="size-3.5"
            >
              <span className="font-mono text-neutral-700 wrap-anywhere">
                {depositMemo}
              </span>
            </CopyToClipboardControl>
          </div>
        )}
      </div>

      {/* The swap is tracked in the background from here on. */}
      <GoldButton
        type="button"
        className="mt-6"
        onClick={() => void navigate({ to: "/" })}
      >
        I've sent the funds
      </GoldButton>
    </div>
  );
}
