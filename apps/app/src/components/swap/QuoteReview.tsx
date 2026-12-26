import {
  QuoteRequest,
  TokenResponse,
} from "@defuse-protocol/one-click-sdk-typescript";
import type { DefaultError, UseMutateFunction } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { LuArrowDown } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { useSendPlan } from "../../hooks/useSend";
import type { StageEntry } from "../../hooks/useSubmitStage";
import {
  OneClickProxy,
  type AccessibleQuoteResponse,
} from "../../lib/oneClick";
import {
  conversionFeeOf,
  depositDeadline,
  depositModeFor,
  formatChange,
  priceImpact,
  QUOTE_REVIEW_MS,
  quoteErrorMessage,
  SLIPPAGE_DECIMALS,
  slippageLabel,
  slippagePercent,
  USD_DECIMALS,
} from "../../lib/swap";
import {
  atomicToWhole,
  formatAmount,
  formatUsd,
  scaledBigIntMul,
  scaledBigIntScale,
  scaledBigIntToWhole,
  shortenAddress,
  wholeToAtomic,
  wholeToScaledBigInt,
} from "../../lib/utils";
import type { PendingTx } from "../../lib/wallet/types";
import { SubmitProgress } from "../transfer/SubmitProgress";
import { Modal } from "../ui/Modal";
import { AmountDeposit } from "./AmountDeposit";
import { GoldButton } from "./GoldButton";
import { QuoteAmount } from "./QuoteAmount";
import { ReceiveRow } from "./ReceiveRow";
import { SummaryRow } from "./SummaryRow";

// Requests a quote for the exchange the user specified and, once it's in, shows
// it in a modal: the amounts in and out, the rate and fees. The user is left to
// decide whether to proceed.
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
  onClose,
  depositing = false,
}: {
  fromToken: TokenResponse;
  fromAmount: string;
  refundAddress: string;
  /** "auto" or a percent, like "0.5". */
  slippage: string;
  /** The quote under review; null until one is fetched, which then lands here. */
  quoteResponse: AccessibleQuoteResponse | null;
  setQuoteResponse: (quoteResponse: AccessibleQuoteResponse) => void;
  toToken: TokenResponse;
  isOutbound: boolean;
  recipientAddress: string;
  onFailure: ({ message }: { message: string }) => void;
  onConfirm: (isOutgoing: boolean) => void;
  onSubmit: (sendData: PendingTx) => void;
  /** Back to the form, the quote unused. */
  onClose: () => void;
  /** The swap is confirmed and waits on the user's deposit. */
  depositing?: boolean;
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
  const conversionFee = quote ? conversionFeeOf(quote, fromToken) : 0n;
  const amountInBigInt = BigInt(quote?.amountIn ?? "0");
  const [reviewGone, setReviewGone] = useState(false);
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
      slippageTolerance: Number(
        wholeToAtomic(slippagePercent(slippage), SLIPPAGE_DECIMALS),
      ),
      originAsset: fromToken.assetId,
      depositType: QuoteRequest.depositType.ORIGIN_CHAIN,
      // Chains that share a deposit address between swaps tell them apart by
      // a memo, which the quote then carries as `depositMemo`.
      depositMode: depositModeFor(fromToken.blockchain),
      destinationAsset: toToken.assetId,
      amount: wholeToAtomic(fromAmount, fromToken.decimals).toString(),
      recipient: recipientAddress,
      recipientType: QuoteRequest.recipientType.DESTINATION_CHAIN,
      refundTo: refundAddress,
      refundType: QuoteRequest.refundType.ORIGIN_CHAIN,
      deadline: deadline.toISOString(),
      confidentiality: QuoteRequest.confidentiality.ADVANCED,
    };

    // Request a quote from One Click given the exchange amounts and currencies
    // from the previous screen.
    OneClickProxy.getQuote(quoteRequest)
      .then((data: AccessibleQuoteResponse) => {
        if (!cancelled) setQuoteResponse(data);
      })
      .catch((error) => {
        if (cancelled) return;
        onFailure({
          message: quoteErrorMessage(
            error.body?.message || error.message || "Failed to fetch quote",
            fromToken,
            toToken,
          ),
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

  // The form's button says "Loading..." until the quote is in.
  if (!quote) return null;

  const networkFee = isOutbound ? sendPlan.plan.data?.fee : undefined;
  // In the from token's atomic units, with what they're worth.
  const amountWithUsd = (atomic: bigint) =>
    `${atomicToWhole(atomic, fromToken.decimals)} ${fromToken.symbol} (${formatUsd(
      scaledBigIntToWhole(
        scaledBigIntScale(
          scaledBigIntMul(
            [atomic, fromToken.decimals],
            wholeToScaledBigInt(fromToken.price),
          ),
          USD_DECIMALS,
        ),
        true,
      ),
    )})`;
  const impact = priceImpact(quote);
  const address = isOutbound ? recipientAddress : refundAddress;

  return (
    <Modal
      title={depositing ? "Deposit Funds" : "Review Swap"}
      // An outbound transfer under way finishes on this screen.
      onClose={send.isPending ? () => {} : onClose}
      className="max-w-100"
    >
      {/* The review fades out as the deposit fades in, in the same cell; the
      review leaves once faded so the modal takes the deposit's height. */}
      <div className="grid">
        {!reviewGone && (
          <form
            inert={depositing}
            onTransitionEnd={(e) => {
              if (depositing && e.target === e.currentTarget)
                setReviewGone(true);
            }}
            className={twMerge(
              "col-start-1 row-start-1 flex flex-col px-7 pt-6 pb-7",
              "transition-opacity duration-300 ease-out",
              depositing && "opacity-0",
            )}
            onSubmit={(e) => {
              e.preventDefault();
              if (!send.isPending) onConfirmAux();
            }}
          >
            <div className="flex flex-col gap-2">
              <QuoteAmount
                token={fromToken}
                amount={quote.amountInFormatted}
                usd={quote.amountInUsd}
              />
              <LuArrowDown aria-hidden="true" className="ml-2 size-6 -mt-1.5" />
              <QuoteAmount
                token={toToken}
                amount={quote.amountOutFormatted}
                usd={quote.amountOutUsd}
              />
            </div>

            <dl className="mt-15 mb-2 flex flex-col gap-2.5">
              <SummaryRow label="Exchange rate">
                {formatAmount(quote.amountInFormatted)} {fromToken.symbol} ≈{" "}
                {formatAmount(quote.amountOutFormatted)} {toToken.symbol}
              </SummaryRow>
              <SummaryRow label="Max slippage">
                {slippageLabel(slippage)}
              </SummaryRow>
              <ReceiveRow
                symbol={toToken.symbol}
                amounts={{
                  estimate: quote.amountOutFormatted,
                  min: atomicToWhole(
                    BigInt(quote.minAmountOut),
                    toToken.decimals,
                  ),
                }}
                slippage={slippage}
              />
              <SummaryRow label="Price impact">
                <span className={impact >= 0 ? "text-green-700" : undefined}>
                  {formatChange(impact)}
                </span>
              </SummaryRow>
              {/* Inbound fees are only the conversion's: the origin chain charges
          its own transaction fee. Outbound also pays the Zcash transfer fee. */}
              <SummaryRow label="Fees">
                {isOutbound
                  ? networkFee !== undefined &&
                    amountWithUsd(conversionFee + BigInt(networkFee))
                  : amountWithUsd(conversionFee)}
              </SummaryRow>
              {isOutbound && networkFee !== undefined && (
                <SummaryRow label="Total sent">
                  {amountWithUsd(amountInBigInt + BigInt(networkFee))}
                </SummaryRow>
              )}
              <SummaryRow
                label={isOutbound ? "Recipient address" : "Refund address"}
              >
                <span title={address}>{shortenAddress(address, 7, 5)}</span>
              </SummaryRow>
            </dl>

            <GoldButton
              type="submit"
              disabled={send.isPending}
              className="mt-8"
            >
              {send.isPending ? "Swapping..." : "Swap"}
            </GoldButton>
            {send.isPending && <SubmitProgress stages={send.stages} />}
            {send.error && (
              <p
                role="alert"
                className="mt-3 text-center text-xs font-medium text-red-700"
              >
                {send.error.message}
              </p>
            )}
          </form>
        )}
        {depositing && quote.depositAddress && (
          <div className="col-start-1 row-start-1 transition-[opacity,translate] delay-150 duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none">
            <AmountDeposit
              amountIn={quote.amountInFormatted}
              amountInUsd={quote.amountInUsd}
              fromToken={fromToken}
              depositAddress={quote.depositAddress}
              depositMemo={quote.depositMemo}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
