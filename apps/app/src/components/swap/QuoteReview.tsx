import {
  type QuoteResponse,
  OneClickService,
  QuoteRequest,
  TokenResponse,
} from "@defuse-protocol/one-click-sdk-typescript";
import type { DefaultError, UseMutateFunction } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSendPlan } from "../../hooks/useSend";
import type { StageEntry } from "../../hooks/useSubmitStage";
import { SpinnerIcon } from "../../icons/SpinnerIcon";
import {
  QUOTE_REVIEW_MS,
  SLIPPAGE_DECIMALS,
  USD_DECIMALS,
  conversionFeeOf,
  depositDeadline,
} from "../../lib/swap";
import {
  atomicToWhole,
  scaledBigIntAdd,
  scaledBigIntMul,
  scaledBigIntScale,
  scaledBigIntToWhole,
  wholeToAtomic,
  wholeToScaledBigInt,
  zatoshiToZec,
} from "../../lib/utils";
import type { PendingTx } from "../../lib/wallet/types";
import { FormPage } from "../FormPage";
import { FormCard } from "../transfer/FormCard";
import { SubmitBlock } from "../transfer/SubmitBlock";
import { TokenIcon } from "./TokenIcon";

// This form requests a quote for the currency exchange specified by the user and
// displays the response. Essentially the input and output amount and currencies are
// displayed and the fees are broken down. The user is left to decide whether to
// proceed.
export function QuoteReview({
  fromToken,
  fromAmount,
  refundAddress,
  slippage,
  quoteResponse,
  setQuoteResponse,
  toToken,
  isOutbound,
  send,
  recipientAddress,
  onFailure,
  onConfirm,
  onSubmit,
  children,
}: {
  fromToken: TokenResponse;
  fromAmount: string;
  refundAddress: string;
  slippage: string;
  /** The quote under review; null until one is fetched, which then lands here. */
  quoteResponse: QuoteResponse | null;
  setQuoteResponse: (quoteResponse: QuoteResponse) => void;
  toToken: TokenResponse;
  isOutbound: boolean;
  recipientAddress: string;
  onFailure: ({ message }: { message: string }) => void;
  onConfirm: (isOutgoing: boolean) => void;
  onSubmit: (sendData: PendingTx) => void;
  children: React.JSX.Element;
  send: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: any;
    stages: StageEntry[];
    isPending: boolean;
    error: Error | null;
    mutate: UseMutateFunction<
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      any,
      DefaultError,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      any,
      unknown
    >;
  };
}) {
  // Long enough for a deposit on the origin chain to be sent and mined.
  const [deadline] = useState(() => depositDeadline(fromToken.blockchain));
  // Everything shown comes from the quote, so a quote kept across screens
  // shows exactly as it did when it was fetched.
  const quote = quoteResponse?.quote;
  const amountInUsd = wholeToScaledBigInt(quote?.amountInUsd ?? "0");
  const amountOutUsd = wholeToScaledBigInt(quote?.amountOutUsd ?? "0");
  const conversionFee = quote ? conversionFeeOf(quote, fromToken) : 0n;
  const amountInBigInt = BigInt(quote?.amountIn ?? "0");
  // When the quote under review arrived, by this device's clock: 1Click's
  // timestamp is from another clock, which may not agree.
  const quoteArrivedAt = useRef(0);
  useEffect(() => {
    quoteArrivedAt.current = Date.now();
  }, [quoteResponse]);

  // Once an outbound transfer has been successfully created, let the onConfirm
  // handler choose what to do.
  useEffect(() => {
    if (isOutbound && send.data) {
      onSubmit(send.data);
    }
  }, [isOutbound, send.data]);

  {
    /* The send plan is required to compute the transaction fees. */
  }
  const sendPlan = useSendPlan(
    {
      from: "shielded",
      to: quote?.depositAddress ?? "",
      amount: amountInBigInt,
      memo: undefined,
    },
    false,
    0n,
  );

  const onConfirmAux = () => {
    // A stale quote is refused before anything is recorded or sent.
    if (Date.now() - quoteArrivedAt.current > QUOTE_REVIEW_MS) {
      onFailure({ message: "Quote expired, please request a new one" });
      return;
    }
    // Let the onConfirm handler choose what to do with the confirmation
    onConfirm(isOutbound);
    if (isOutbound) {
      // Initiate the outbound transfer to the exchange deposit address
      const memo = `Swap ${quote?.amountInFormatted ?? "0"} ${fromToken.symbol} for ${toToken.symbol}.`;
      send.mutate({
        from: "shielded",
        to: quote?.depositAddress ?? "",
        amount: amountInBigInt,
        memo: undefined,
        shown: {
          tx_type: "Sent",
          value: -amountInBigInt,
          from: { pool: "shielded" },
          to: { address: quote?.depositAddress ?? "" },
          memo,
        },
      });
    }
  };

  // Fetch a new quote only when when any of the swap parameters change.
  useEffect(() => {
    // A fetch whose screen has gone (Back, or StrictMode's dev remount) must
    // neither save its quote nor report its failure.
    let cancelled = false;
    const quoteRequest = {
      dry: false,
      swapType: QuoteRequest.swapType.EXACT_INPUT,
      slippageTolerance: Number(wholeToAtomic(slippage, SLIPPAGE_DECIMALS)),
      originAsset: fromToken.assetId,
      depositType: QuoteRequest.depositType.ORIGIN_CHAIN,
      destinationAsset: toToken.assetId,
      amount: wholeToAtomic(fromAmount, fromToken.decimals).toString(),
      recipient: recipientAddress,
      recipientType: QuoteRequest.recipientType.DESTINATION_CHAIN,
      refundTo: refundAddress,
      refundType: QuoteRequest.refundType.ORIGIN_CHAIN,
      deadline: deadline.toISOString(),
    };

    // Request a quote from One Click given the exchange amounts and currencies
    // from the previous screen.
    OneClickService.getQuote(quoteRequest)
      .then((data: QuoteResponse) => {
        if (!cancelled) setQuoteResponse(data);
      })
      .catch((error) => {
        if (cancelled) return;
        onFailure({
          message:
            error.body?.message || error.message || "Failed to fetch quote",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [
    fromAmount,
    fromToken,
    refundAddress,
    slippage,
    recipientAddress,
    toToken,
  ]);

  // If the quote data is still loading, then display a spinner instead
  if (!quoteResponse) {
    return (
      <div className="size-52 grid place-items-center">
        <SpinnerIcon className="size-5 text-gold" />
      </div>
    );
  }

  return (
    <FormPage title="Review Quote" onSubmit={onConfirmAux}>
      <FormCard heading="Swap Summary">
        <div className="flex flex-col gap-4">
          {/* Display the chosen input amount and currency. */}
          <div className="flex items-center justify-between">
            <TokenIcon token={fromToken} />
            <div className="flex flex-col items-end">
              <span className="text-lg font-medium">
                {quote?.amountInFormatted ?? "0"} {fromToken.symbol}
              </span>
              <span className="text-xs text-neutral-500">
                ~ $
                {scaledBigIntToWhole(
                  scaledBigIntScale(amountInUsd, USD_DECIMALS),
                  true,
                )}{" "}
                USD
              </span>
            </div>
          </div>
          {/* Horizontal Lines with Centered, Overlapping, Transparent Down Arrow */}
          <div className="flex items-center justify-center text-neutral-400 relative z-10">
            <div className="flex-1 h-px bg-line"></div>

            {/* Negative margin (-my-6) makes the arrow extend into the top/bottom divs */}
            <div className="px-4 -my-6">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="48"
                viewBox="0 0 24 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {/* Path stretched to 48px to accommodate the overlap */}
                <path d="M12 0v48M19 41l-7 7-7-7" />
              </svg>
            </div>

            <div className="flex-1 h-px bg-line"></div>
          </div>
          {/* Display the chosen output amount and currency. */}
          <div className="flex items-center justify-between">
            <TokenIcon token={toToken} />
            <div className="flex flex-col items-end">
              <span className="text-lg font-medium">
                {quote?.amountOutFormatted ?? "0"} {toToken.symbol}
              </span>
              <span className="text-xs text-neutral-500">
                ~ $
                {scaledBigIntToWhole(
                  scaledBigIntScale(amountOutUsd, USD_DECIMALS),
                  true,
                )}{" "}
                USD
              </span>
            </div>
          </div>
        </div>
      </FormCard>

      <FormCard heading="Transaction Details">
        <div className="flex flex-col gap-4 text-sm">
          {/* Outbound transfers have their refund address fixed to this wallet.
          So only display the recipient address that the user chose. */}
          {isOutbound && (
            <div className="flex items-center justify-between">
              <span className="font-medium text-neutral-500">
                Recipient address
              </span>
              <span className="font-medium break-all">{recipientAddress}</span>
            </div>
          )}

          {/* Inbound transfers have their recipient address fixed to this wallet.
          So only display the refund address that the user chose. */}
          {!isOutbound && (
            <div className="flex items-center justify-between">
              <span className="font-medium text-neutral-500">
                Refund address
              </span>
              <span className="font-medium break-all">{refundAddress}</span>
            </div>
          )}

          <div className="h-px w-full bg-line" />

          {/* Outbound transfers incur two fees: the conversion fee and the Zcash
          transaction fee. Display these two components and their sum. */}
          {isOutbound && sendPlan.plan.data?.fee && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-500">
                  Transfer fee
                </span>
                <span className="font-medium">
                  {zatoshiToZec(BigInt(sendPlan.plan.data?.fee))}{" "}
                  {fromToken.symbol}
                </span>
              </div>

              <div className="h-px w-full bg-line" />

              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-500">
                  Conversion fee
                </span>
                <span className="font-medium">
                  {zatoshiToZec(BigInt(conversionFee))} {fromToken.symbol}
                </span>
              </div>

              <div className="h-px w-full bg-line" />

              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-500">Total fee</span>
                <div className="flex flex-col items-end">
                  <span className="text-lg font-bold text-black">
                    {zatoshiToZec(
                      conversionFee + BigInt(sendPlan.plan.data?.fee),
                    )}{" "}
                    {fromToken.symbol}
                  </span>
                  <span className="text-xs text-neutral-500">
                    ~ $
                    {scaledBigIntToWhole(
                      scaledBigIntScale(
                        scaledBigIntMul(
                          [
                            conversionFee + BigInt(sendPlan.plan.data?.fee),
                            fromToken.decimals,
                          ],
                          wholeToScaledBigInt(fromToken.price),
                        ),
                        USD_DECIMALS,
                      ),
                      true,
                    )}{" "}
                    USD
                  </span>
                </div>
              </div>

              <div className="h-px w-full bg-line" />

              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-700">
                  Total amount taken
                </span>
                <div className="flex flex-col items-end">
                  <span className="text-lg font-bold text-black">
                    {zatoshiToZec(
                      amountInBigInt + BigInt(sendPlan.plan.data?.fee),
                    )}{" "}
                    {fromToken.symbol}
                  </span>
                  <span className="text-xs text-neutral-500">
                    ~ $
                    {scaledBigIntToWhole(
                      scaledBigIntScale(
                        scaledBigIntAdd(
                          amountInUsd,
                          scaledBigIntMul(
                            [
                              BigInt(sendPlan.plan.data?.fee),
                              fromToken.decimals,
                            ],
                            wholeToScaledBigInt(fromToken.price),
                          ),
                        ),
                        USD_DECIMALS,
                      ),
                      true,
                    )}{" "}
                    USD
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Inbound transfers are simpler since this wallet only has to handle the
          conversion fee. The originating chain is the one that has to deal with the
          transaction fee. Therefore no breakdown is required. */}
          {!isOutbound && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-500">Total fee</span>
                <span className="font-medium">
                  {atomicToWhole(BigInt(conversionFee), fromToken.decimals)}{" "}
                  {fromToken.symbol}
                </span>
              </div>

              <div className="h-px w-full bg-line" />

              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-700">
                  Total amount taken
                </span>
                <div className="flex flex-col items-end">
                  <span className="text-lg font-bold text-black">
                    {quote?.amountInFormatted ?? "0"} {fromToken.symbol}
                  </span>
                  <span className="text-xs text-neutral-500">
                    ~ $
                    {scaledBigIntToWhole(
                      scaledBigIntScale(amountInUsd, USD_DECIMALS),
                      true,
                    )}{" "}
                    USD
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </FormCard>

      <div className="flex gap-3">
        {children}
        {/* Display the status of the outbound transfer. */}
        <div className="flex-1">
          <SubmitBlock
            label="Confirm"
            pending={send.isPending}
            pendingLabel={"Confirming..."}
            color={"gold-button"}
            stages={send.stages}
            error={send.error?.message}
          ></SubmitBlock>
        </div>
      </div>
    </FormPage>
  );
}
