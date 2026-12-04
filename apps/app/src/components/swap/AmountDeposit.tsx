import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { QRCode } from "react-qr-code";
import { SpinnerIcon } from "../../icons/SpinnerIcon";
import { USD_DECIMALS } from "../../lib/swap";
import {
  scaledBigIntScale,
  scaledBigIntToWhole,
  shortenAddress,
  wholeToScaledBigInt,
} from "../../lib/utils";
import { CopyToClipboardControl } from "../CopyToClipboardControl";
import { FormPage } from "../FormPage";
import { ActionButton } from "../ui/ActionButton";
import { qrClassName } from "../ui/utils";

// A screen that requests a user to deposit the given amount at the given
// deposit address. Both a QR code and copyable address are displayed. This
// This screen is only used for inbound transfers.
export function AmountDeposit({
  amountIn,
  amountInUsd,
  fromToken,
  depositAddress,
}: {
  amountIn: string;
  amountInUsd: string;
  fromToken: TokenResponse;
  depositAddress: string;
}) {
  return (
    <FormPage title="Deposit Funds">
      <section aria-label="Your address" className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-6 py-4">
          {/* Display the amount that needs to be deposited at the deposit address. */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-sm font-medium text-neutral-700">
              Deposit Amount
            </span>
            <span className="text-3xl font-bold text-black">
              {amountIn} {fromToken.symbol}
            </span>
            <span className="text-sm font-medium text-neutral-500">
              ~ $
              {scaledBigIntToWhole(
                scaledBigIntScale(
                  wholeToScaledBigInt(amountInUsd),
                  USD_DECIMALS,
                ),
                true,
              )}{" "}
              USD
            </span>
          </div>

          {/* Display the QR code of the deposit address. */}
          <div className="mx-auto w-fit flex flex-col items-center gap-3 rounded-xl border border-line bg-card p-4 pb-3">
            {depositAddress ? (
              <QRCode
                value={depositAddress}
                size={200}
                key={depositAddress}
                bgColor="transparent"
                fgColor="#000000"
                level="M"
                title={`QR code of your deposit address`}
                className={qrClassName}
              />
            ) : (
              <div className="size-52 grid place-items-center">
                <SpinnerIcon className="size-5 text-gold" />
              </div>
            )}
            {/* Display the copyable deposit address. */}
            {depositAddress && (
              <CopyToClipboardControl
                value={depositAddress}
                className="gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors duration-300 hover:bg-gold/15"
                iconClassName="size-3.5"
              >
                <span className="font-mono text-neutral-700">
                  {shortenAddress(depositAddress, 8, 6, "…")}
                </span>
              </CopyToClipboardControl>
            )}
          </div>
        </div>
        <div className="flex gap-3 justify-center">
          {/* Allow the user to confirm that they have deposited and put this transaction in
          the background. */}
          <ActionButton href="/">I've sent the funds</ActionButton>
        </div>
      </section>
    </FormPage>
  );
}
