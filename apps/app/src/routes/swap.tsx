import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QuoteReview } from "../components/swap/QuoteReview";
import { SwapForm } from "../components/swap/SwapForm";
import { TransactionReceipt } from "../components/TransactionReceipt";
import { useFreshAddress } from "../hooks/useAddresses";
import { getSwaps } from "../hooks/useGetSwaps";
import { useSend } from "../hooks/useSend";
import { useWallet } from "../hooks/useWallet";
import { type AccessibleQuoteResponse } from "../lib/oneClick";
import { ZEC_TOKEN_ASSET_ID } from "../lib/swap";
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
  const [fromAmount, setFromAmount] = useState("");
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
  const [quoteResponse, setQuoteResponse] =
    useState<AccessibleQuoteResponse | null>(null);
  const quote = quoteResponse?.quote;

  const send = useSend();

  useEffect(() => {
    (async () => {
      if (!isOutbound && shielded !== undefined && shielded !== "") {
        setRecipientAddress(shielded);
      }
    })();
  }, [shielded, isOutbound]);

  if (
    stage == Stage.Swap ||
    stage == Stage.ReviewQuote ||
    stage == Stage.DepositAmount
  ) {
    // Step one: solicit the user to enter the amount and cryptocurrency they
    // want to exchange. Step two, the quote review, opens over it once the
    // quote is in: the fees and amounts, and the user's go-ahead. For inbound
    // swaps, step three, the deposit instructions, replace it in the modal.
    const reviewing = stage != Stage.Swap;
    const onGetQuote = () => {
      // Forget any earlier quote so ReviewQuote fetches one for these inputs.
      setQuoteResponse(null);
      // Fetch the quote; its review opens once it arrives.
      setStage(Stage.ReviewQuote);
    };

    const onFailure = (data: { message: string }) => {
      setError(data.message);
      setStage(Stage.Swap);
    };

    const onSubmit = (sendData: PendingTx) => {
      if (!quoteResponse || !quote?.depositAddress) {
        throw new Error(
          "onSubmit has been triggered when the quote has not yet been prepared",
        );
      }
      // Record the outbound transaction ID to deduplicate entries in the
      // transaction history.
      // Asked about once stored, so the new swap's row appears straight away.
      void wallet
        .pushSwap(
          quote.depositAddress,
          quoteResponse.accessToken,
          isOutbound,
          [{ hash: sendData.txid, explorerUrl: "" }],
          quote.depositMemo,
        )
        .then(() => queryClient.invalidateQueries(getSwaps(wallet)));
      // Move to the SendAmount screen.
      setStage(Stage.SendAmount);
    };

    const onConfirm = (isOutbound: boolean) => {
      if (!quoteResponse || !quote?.depositAddress) {
        throw new Error(
          "onConfirm has been triggered when the quote has not yet been prepared",
        );
      }
      // Record the swap address, and its memo on chains that need one, so that
      // this wallet can monitor it in the background and provide status updates
      void wallet
        .pushSwap(
          quote.depositAddress,
          quoteResponse.accessToken,
          isOutbound,
          [],
          quote.depositMemo,
        )
        .then(() => queryClient.invalidateQueries(getSwaps(wallet)));
      if (!isOutbound) {
        // The review modal turns into the deposit instructions.
        setStage(Stage.DepositAmount);
      }
    };

    return (
      <>
        {/* Editing the form refetches the quote under review, which could
            swap the deposit address after the user already paid the old one. */}
        <div inert={reviewing}>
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
            loading={reviewing && !quoteResponse}
          />
        </div>
        {reviewing && (
          <QuoteReview
            fromToken={fromToken}
            quoteResponse={quoteResponse}
            setQuoteResponse={setQuoteResponse}
            toToken={toToken}
            send={send}
            recipientAddress={recipientAddress}
            fromAmount={fromAmount}
            slippage={slippage}
            refundAddress={refundAddress}
            isOutbound={isOutbound}
            onFailure={onFailure}
            onConfirm={onConfirm}
            onSubmit={onSubmit}
            onClose={() => setStage(Stage.Swap)}
            depositing={stage == Stage.DepositAmount}
          />
        )}
      </>
    );
  } else if (send.data && stage == Stage.SendAmount) {
    // Step three: the outbound transfer has already been submitted, so just
    // print the Zcash transaction rreceipt.
    return <TransactionReceipt tx={{ ...send.data, status: "Pending" }} />;
  }
}
