import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useEffect, useState } from "react";
import { LuArrowDownUp } from "react-icons/lu";
import { twMerge } from "tailwind-merge";
import { useAccount } from "../../hooks/useAccount";
import { useFreshAddress } from "../../hooks/useAddresses";
import { useGetBalance } from "../../hooks/useGetBalance";
import { useGetTokens } from "../../hooks/useGetTokens";
import { useSendPlan } from "../../hooks/useSend";
import { NearLogo } from "../../icons/NearLogo";
import { ShieldCheckIcon } from "../../icons/ShieldCheckIcon";
import { isAddressOn } from "../../lib/address";
import {
  applySlippage,
  blockchainName,
  hasPrice,
  invalidAddressMessage,
  slippagePercent,
  USD_DECIMALS,
  ZEC_TOKEN_ASSET_ID,
} from "../../lib/swap";
import {
  atomicToWhole,
  formatUsd,
  scaledBigIntDiv,
  scaledBigIntMul,
  scaledBigIntScale,
  scaledBigIntToWhole,
  wholeToAtomic,
  wholeToScaledBigInt,
} from "../../lib/utils";
import { AmountDisplay, AmountInput } from "../AmountInput";
import { FormPage } from "../FormPage";
import { PageLoader } from "../PageLoader";
import { Notice } from "../transfer/Notice";
import { focusRingClassName, textButtonClassName } from "../ui/utils";
import { ZecValue } from "../ZecValue";
import { AddressControl } from "./AddressControl";
import { CurrencySelector } from "./CurrencySelector";
import { GoldButton } from "./GoldButton";
import { SwapSummary } from "./SwapSummary";

// Display a form allowing a user to select the input amount and currency and also
// the output currency of a swap. The form automatically displays what output amount
// the user should expect to get.
export function SwapForm({
  onSubmit,
  setFromToken,
  setToToken,
  fromToken,
  toToken,
  isOutbound,
  setIsOutbound,
  fromAmount,
  setFromAmount,
  refundAddress,
  setRefundAddress,
  slippage,
  setSlippage,
  error,
  setError,
  recipientAddress,
  setRecipientAddress,
  loading = false,
}: {
  onSubmit: () => void;
  setFromToken: (token: TokenResponse) => void;
  setToToken: (token: TokenResponse) => void;
  fromToken: TokenResponse;
  toToken: TokenResponse;
  isOutbound: boolean;
  setIsOutbound: (isOutbound: boolean) => void;
  fromAmount: string;
  setFromAmount: (amount: string) => void;
  refundAddress: string;
  setRefundAddress: (address: string) => void;
  /** "auto" or a percent, like "0.5". */
  slippage: string;
  setSlippage: (slippage: string) => void;
  error: string | undefined;
  setError: (error: string | undefined) => void;
  recipientAddress: string;
  setRecipientAddress: (address: string) => void;
  /** A quote is being fetched for what's entered. */
  loading?: boolean;
}) {
  const account = useAccount();
  const shielded = useFreshAddress();
  const balance = useGetBalance();
  const tokensQuery = useGetTokens();
  const tokens = (tokensQuery.data ?? []).filter(hasPrice);
  // ZEC on Zcash is this wallet's own side of every swap, never the other.
  const pickable = tokens.filter((t) => t.assetId !== ZEC_TOKEN_ASSET_ID);
  const from = "shielded";
  // The refund or recipient address modal: its control and the form's
  // button both open it.
  const [addressOpen, setAddressOpen] = useState(false);

  // Attempt to convert the input amount into a big integer
  let amountInBigInt = 0n;
  let amountInError: string | undefined;
  try {
    // Empty shows the "0" placeholder and counts as nothing entered.
    amountInBigInt = wholeToAtomic(fromAmount || "0", fromToken.decimals);
  } catch {
    amountInError = "Not a valid amount";
  }

  // Compute the transaction fee that will be applied to the swap. This is only
  // used for outbound transfers.
  const sendPlan = useSendPlan(
    {
      from,
      to: account.transparent.address,
      // Mask the input amount for inbound transfers
      amount: isOutbound ? amountInBigInt : 0n,
      memo: undefined,
    },
    false,
    0n,
  );
  // Also compute the maximum amount that can be spent. THis is only used for
  // outbound transfers.
  const maxSendPlan = useSendPlan(
    {
      from,
      to: account.transparent.address,
      // Mask the input amount for inbound transfers
      amount: isOutbound ? amountInBigInt : 0n,
      memo: undefined,
    },
    true,
    0n,
  );
  // Disable the usage of balances that are not confirmed
  const waitingBalance = 0n;
  // Max is the whole balance: what's spendable now, plus what's confirming.
  const maxAmount = maxSendPlan.maxAmount.data
    ? maxSendPlan.maxAmount.data + waitingBalance
    : maxSendPlan.maxAmount.isError && waitingBalance
      ? waitingBalance
      : undefined;
  amountInError ??= sendPlan.ceiling ? sendPlan.plan.error?.message : undefined;

  // Refresh the chosen tokens' prices from the list, cached or just fetched.
  useEffect(() => {
    setFromToken(
      tokens.find((token) => token.assetId === fromToken.assetId) ?? fromToken,
    );
    setToToken(
      tokens.find((token) => token.assetId === toToken.assetId) ?? toToken,
    );
  }, [tokensQuery.data]);

  // Report a list that couldn't be fetched, once per failure.
  useEffect(() => {
    const error = tokensQuery.error;
    if (!error) return;
    setError(
      (error as { body?: { message?: string } }).body?.message ||
        error.message ||
        "Failed to fetch tokens",
    );
  }, [tokensQuery.error]);

  // Compute the currency conversions
  const fromTokenPriceAtomic = wholeToScaledBigInt(fromToken.price);
  const toTokenPriceAtomic = wholeToScaledBigInt(toToken.price);
  const totalPrice = scaledBigIntMul(
    [amountInBigInt, fromToken.decimals],
    fromTokenPriceAtomic,
  );
  const toAmount = scaledBigIntDiv(
    totalPrice,
    toTokenPriceAtomic,
    toToken.decimals,
  );

  // The output once the worst allowed slippage is taken off.
  const minToAmount = applySlippage(
    toAmount,
    slippagePercent(slippage),
    toToken.decimals,
  );

  // Swap the from amount and token with the to amount and token. Additionally
  // the refund address is needed from the user for inbound swaps whereas a
  // recipient address is needed for outbound swaps.
  const reverseExchange = () => {
    const tmpToken = fromToken;
    const tmpAmount = scaledBigIntToWhole(toAmount);
    setFromToken(toToken);
    setToToken(tmpToken);
    setFromAmount(toAmount[0] === 0n ? "" : tmpAmount);
    if (!isOutbound) {
      // Outbound transfer refunds are automatically returned to this wallet.
      // So only the recipient address is required from the user.
      setRecipientAddress("");
      setRefundAddress(shielded ?? "");
    } else {
      // Inbound transfers automatically directed to this wallet. So only the
      // refund address is required from the user.
      setRecipientAddress(shielded ?? "");
      setRefundAddress("");
    }
    setIsOutbound(!isOutbound);
  };

  // If the token data is still loading, then display a spinner instead
  if (tokensQuery.isPending) {
    return <PageLoader />;
  }

  const addressMissing = isOutbound
    ? recipientAddress === ""
    : refundAddress === "";
  // Refunds go back on the from token's blockchain; recipients are on the to token's.
  const addressRole = isOutbound ? "recipient" : "refund";
  const addressChain = isOutbound ? toToken.blockchain : fromToken.blockchain;
  const givenAddress = isOutbound ? recipientAddress : refundAddress;
  const addressInvalid =
    givenAddress !== "" && !isAddressOn(addressChain, givenAddress);
  const validateAddress = (address: string) =>
    isAddressOn(addressChain, address)
      ? undefined
      : `Enter a valid ${blockchainName(addressChain)} address`;

  // The one thing stopping a quote, if any, shown as the button's label.
  const problem =
    amountInError ??
    error ??
    (amountInBigInt === 0n
      ? "Enter an amount"
      : addressMissing
        ? isOutbound
          ? "Add recipient address"
          : "Add refund address"
        : addressInvalid
          ? invalidAddressMessage(addressRole, addressChain)
          : undefined);
  // An address to add or fix is the last problem left: the button opens its
  // modal rather than standing disabled.
  const addressIsProblem =
    !amountInError &&
    !error &&
    amountInBigInt !== 0n &&
    (addressMissing || addressInvalid);
  const fromUsd = formatUsd(
    scaledBigIntToWhole(scaledBigIntScale(totalPrice, USD_DECIMALS), true),
  );
  const fromBalance = balance.data?.[from].balance ?? 0n;

  // Shown only for the side whose address the user must give: refunds land
  // back in this wallet when sending ZEC out, and ZEC coming in lands here.
  const address = isOutbound ? (
    <AddressControl
      label="Add recipient address"
      title="Recipient Address"
      description="The swapped tokens will be sent to this address"
      placeholder={`Enter ${blockchainName(addressChain)} address...`}
      validate={validateAddress}
      open={addressOpen}
      setOpen={setAddressOpen}
      value={recipientAddress}
      onChange={(v) => {
        setRecipientAddress(v);
        setError(undefined);
      }}
    />
  ) : (
    <AddressControl
      label="Add refund address"
      title="Refund Address"
      description="If the swap fails you will be refunded to this address"
      placeholder={`Enter ${blockchainName(addressChain)} address...`}
      validate={validateAddress}
      open={addressOpen}
      setOpen={setAddressOpen}
      value={refundAddress}
      onChange={(v) => {
        setRefundAddress(v);
        setError(undefined);
      }}
    />
  );

  return (
    <FormPage
      title="Swap"
      onSubmit={() => {
        if (!problem && !loading) onSubmit();
      }}
    >
      <div className="mt-6 flex flex-col">
        <section aria-labelledby="swap-from-label" className="flex flex-col">
          <div className="flex items-center justify-between gap-4 text-xs font-medium">
            <h2 id="swap-from-label">
              <label htmlFor="swap-from-amount">From</label>
            </h2>
            {/* Only ZEC is held here: other tokens come from outside wallets,
                whose balances this wallet can't see. Outbound, the from token is ZEC. */}
            {isOutbound && (
              <p id="swap-available">
                Available:{" "}
                <button
                  type="button"
                  aria-pressed={amountInBigInt === maxAmount}
                  onClick={() => {
                    if (maxAmount !== undefined) {
                      setFromAmount(
                        atomicToWhole(maxAmount, fromToken.decimals),
                      );
                    }
                  }}
                  className={twMerge(
                    textButtonClassName,
                    "underline decoration-dotted decoration-current underline-offset-2",
                  )}
                >
                  <ZecValue zat={fromBalance} />
                </button>
              </p>
            )}
          </div>
          <div className="mt-3 flex items-center gap-4">
            <CurrencySelector
              tokens={pickable}
              token={fromToken}
              setToken={setFromToken}
              readOnly={isOutbound}
              pickerTitle="Your assets to swap"
              onChange={() => {
                setError(undefined);
              }}
            />
            <AmountInput
              id="swap-from-amount"
              value={fromAmount}
              unit=""
              aria-label={`Amount in ${fromToken.symbol}`}
              aria-invalid={Boolean(amountInError)}
              aria-describedby={
                [amountInError && "swap-submit", isOutbound && "swap-available"]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              maxFontSize="3.75rem"
              className={twMerge(
                "h-16 min-w-0 flex-1 justify-end",
                amountInError && "text-red-700",
              )}
              onChange={(e) => {
                setFromAmount(e.target.value);
                setError(undefined);
              }}
            />
          </div>
          <p className="mt-1.5 text-right text-xs font-medium text-gray-500">
            {fromUsd}
          </p>
          {!isOutbound && <div className="mt-4">{address}</div>}
        </section>

        <div className="my-2 flex items-center">
          <div className="h-px flex-1 bg-line-strong" />
          <button
            type="button"
            aria-label="Switch direction"
            onClick={reverseExchange}
            className={twMerge(
              "mx-1.5 rounded-md p-0.5 text-gold cursor-pointer",
              "transition-opacity duration-300 hover:opacity-70",
              focusRingClassName,
            )}
          >
            <LuArrowDownUp aria-hidden="true" className="size-10" />
          </button>
          <div className="h-px flex-1 bg-line-strong" />
        </div>

        <section
          aria-labelledby="swap-to-label"
          className="-mt-4 flex flex-col"
        >
          <h2 id="swap-to-label" className="text-xs font-medium">
            To
          </h2>
          <div className="mt-3 flex items-center gap-4">
            <CurrencySelector
              tokens={pickable}
              token={toToken}
              setToken={setToToken}
              readOnly={!isOutbound}
              pickerTitle="Asset to receive"
              pickerSectionLabel="All assets"
              onChange={() => {
                setError(undefined);
              }}
            />
            <AmountDisplay
              value={scaledBigIntToWhole(toAmount)}
              unit=""
              maxFontSize="3.75rem"
              className="h-16 min-w-0 flex-1 justify-end"
            />
          </div>
          <p className="mt-1.5 text-right text-xs font-medium text-gray-500">
            {fromUsd}
          </p>
          {isOutbound && <div className="mt-4">{address}</div>}
        </section>
      </div>

      <div className="mt-6 border-t border-line-strong pt-6">
        <GoldButton
          id="swap-submit"
          type={addressIsProblem ? "button" : "submit"}
          onClick={addressIsProblem ? () => setAddressOpen(true) : undefined}
          aria-haspopup={addressIsProblem ? "dialog" : undefined}
          disabled={(Boolean(problem) && !addressIsProblem) || loading}
          aria-live="polite"
        >
          {loading ? "Loading..." : (problem ?? "Review Swap")}
        </GoldButton>
        <div className="mt-5">
          <SwapSummary
            fromToken={fromToken}
            toToken={toToken}
            amounts={
              amountInBigInt > 0n && !amountInError
                ? {
                    from: fromAmount,
                    to: scaledBigIntToWhole(toAmount),
                    minTo: scaledBigIntToWhole(minToAmount),
                  }
                : undefined
            }
            slippage={slippage}
            setSlippage={setSlippage}
          />
        </div>
        <Notice
          className="text-xs"
          icon={
            <ShieldCheckIcon aria-hidden="true" className="size-4 text-gold" />
          }
        >
          {/* ZEC coming in lands shielded; going out, the deposit address is transparent. */}
          {isOutbound
            ? "This swap is partly shielded"
            : "This swap is shielded"}
        </Notice>
      </div>

      <div className="mt-8 flex flex-col items-center gap-1.5">
        <span className="text-[0.625rem] font-medium text-gray-500">
          Powered by
        </span>
        <NearLogo
          role="img"
          aria-label="NEAR"
          className="h-4.5 text-gray-400"
        />
      </div>
    </FormPage>
  );
}
