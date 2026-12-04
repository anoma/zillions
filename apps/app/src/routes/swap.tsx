import {
  type QuoteResponse,
  TokenResponse,
} from "@defuse-protocol/one-click-sdk-typescript";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AmountDeposit } from "../components/swap/AmountDeposit";
import { QuoteReview } from "../components/swap/QuoteReview";
import { SwapForm } from "../components/swap/SwapForm";
import { TransactionReceipt } from "../components/TransactionReceipt";
import { useFreshAddress } from "../hooks/useAddresses";
import { getSwaps } from "../hooks/useGetSwaps";
import { useSend } from "../hooks/useSend";
import { useWallet } from "../hooks/useWallet";
import { ZEC_TOKEN_ASSET_ID, slippagePercent } from "../lib/swap";
import type { PendingTx } from "../lib/wallet/types";

const Stage = {
  Swap: "SWAP",
  ReviewQuote: "REVIEW_QUOTE",
  DepositAmount: "DEPOSIT_AMOUNT",
  SendAmount: "SEND_AMOUNT",
};

export const Route = createFileRoute("/swap")({
  component: SwapRoute,
});

// A series of screens that allow users to specify and effect both inbound and outbound
// cryptocurrency swaps.
function SwapRoute() {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const shielded = useFreshAddress();
  // The default from token to use before the available tokens have been received
  // from the One Click endpoint.
  const [fromToken, setFromToken] = useState<TokenResponse>({
    assetId: "nep141:btc.omft.near",
    symbol: "BTC",
    blockchain: TokenResponse.blockchain.BTC,
    price: 73978,
    priceUpdatedAt: "2026-11-11T11:20:05.389Z",
    coingeckoId: "bitcoin",
    decimals: 8,
  });
  const [error, setError] = useState<string | undefined>();
  const [fromAmount, setFromAmount] = useState("0");
  const [refundAddress, setRefundAddress] = useState<string>("");
  const [recipientAddress, setRecipientAddress] = useState<string>("");
  const [slippage, setSlippage] = useState("auto");
  // The default to token to use before the available tokens have been received
  // from the One Click endpoint.
  const [toToken, setToToken] = useState<TokenResponse>({
    assetId: ZEC_TOKEN_ASSET_ID,
    decimals: 8,
    blockchain: TokenResponse.blockchain.ZEC,
    symbol: "ZEC",
    price: 1315.9,
    priceUpdatedAt: "2026-11-06T13:22:31.003Z",
    coingeckoId: "zcash",
  });

  const [isOutbound, setIsOutbound] = useState(false);
  const [stage, setStage] = useState(Stage.Swap);
  // The quote being reviewed, kept here so it survives screen changes: going
  // back from the deposit screen must show the same deposit address.
  const [quoteResponse, setQuoteResponse] = useState<QuoteResponse | null>(
    null,
  );
  const quote = quoteResponse?.quote;

  const send = useSend();

  useEffect(() => {
    (async () => {
      if (!isOutbound && shielded !== undefined && shielded !== "") {
        setRecipientAddress(shielded);
      }
    })();
  }, [shielded, isOutbound]);

  if (stage == Stage.Swap) {
    // Step one: solicit the user to enter the amount and cryptocurrency they
    // want to exchange
    const onGetQuote = () => {
      // Forget any earlier quote so ReviewQuote fetches one for these inputs.
      setQuoteResponse(null);
      // Move to the ReviewQuote screen
      setStage(Stage.ReviewQuote);
    };

    return (
      <SwapForm
        onSubmit={onGetQuote}
        setFromToken={setFromToken}
        setToToken={setToToken}
        fromToken={fromToken}
        toToken={toToken}
        isOutbound={isOutbound}
        setIsOutbound={setIsOutbound}
        fromAmount={fromAmount}
        setFromAmount={setFromAmount}
        refundAddress={refundAddress}
        setRefundAddress={setRefundAddress}
        slippage={slippage}
        setSlippage={setSlippage}
        error={error}
        setError={setError}
        recipientAddress={recipientAddress}
        setRecipientAddress={setRecipientAddress}
      />
    );
  } else if (stage == Stage.ReviewQuote) {
    // Step two: display the quote provided by the One Click endpoint, break down
    // the swap fees, and get the user to confirm whether they'd like to proceed.
    const onFailure = (data: { message: string }) => {
      setError(data.message);
      setStage(Stage.Swap);
    };

    const onSubmit = (sendData: PendingTx) => {
      if (!quote?.depositAddress) {
        throw new Error(
          "onSubmit has been triggered when the quote has not yet been prepared",
        );
      }
      // Record the outbound transaction ID to deduplicate entries in the
      // transaction history.
      // Asked about once stored, so the new swap's row appears straight away.
      void wallet
        .pushSwap(quote?.depositAddress, isOutbound, [
          { hash: sendData.txid, explorerUrl: "" },
        ])
        .then(() => queryClient.invalidateQueries(getSwaps(wallet)));
      // Move to the SendAmount screen.
      setStage(Stage.SendAmount);
    };

    const onConfirm = (isOutbound: boolean) => {
      if (!quote?.depositAddress) {
        throw new Error(
          "onConfirm has been triggered when the quote has not yet been prepared",
        );
      }
      // Record the swap address so that this wallet can monitor it in the background
      // and provide status updates
      void wallet
        .pushSwap(quote?.depositAddress, isOutbound, [])
        .then(() => queryClient.invalidateQueries(getSwaps(wallet)));
      if (!isOutbound) {
        // Move to the deposit amount screen
        setStage(Stage.DepositAmount);
      }
    };

    return (
      <QuoteReview
        fromToken={fromToken}
        quoteResponse={quoteResponse}
        setQuoteResponse={setQuoteResponse}
        toToken={toToken}
        send={send}
        recipientAddress={recipientAddress}
        fromAmount={fromAmount}
        slippage={slippagePercent(slippage)}
        refundAddress={refundAddress}
        isOutbound={isOutbound}
        onFailure={onFailure}
        onConfirm={onConfirm}
        onSubmit={onSubmit}
      >
        {/* Provide a back button in case the user would like to modify the cryptocurrency
        exchange. */}
        <button
          type="button"
          onClick={() => setStage(Stage.Swap)}
          className="rounded-xl border border-line bg-card px-6 py-3 text-sm font-medium transition-colors hover:bg-neutral-50 focus:border-black focus:outline-none"
        >
          Back
        </button>
      </QuoteReview>
    );
  } else if (stage == Stage.DepositAmount) {
    // Step three: display amount the user needs to deposit and the address they
    // need to deposit at. Activated only for inbound transfers.
    if (!quote?.depositAddress) {
      throw new Error(
        "Deposit amount screen rendered when the quote has not yet been prepared",
      );
    }

    return (
      <AmountDeposit
        amountInUsd={quote?.amountInUsd ?? "0"}
        amountIn={quote?.amountInFormatted ?? "0"}
        fromToken={fromToken}
        depositAddress={quote?.depositAddress}
      />
    );
  } else if (send.data && stage == Stage.SendAmount) {
    // Step three: the outbound transfer has already been submitted, so just
    // print the Zcash transaction rreceipt.
    return <TransactionReceipt tx={{ ...send.data, status: "Pending" }} />;
  }
}
