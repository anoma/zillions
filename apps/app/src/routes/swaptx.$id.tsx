import {
  GetExecutionStatusResponse,
  TokenResponse,
} from "@defuse-protocol/one-click-sdk-typescript";
import {
  createFileRoute,
  Link,
  notFound,
  useParams,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { GoAlert, GoCheckCircle, GoXCircle } from "react-icons/go";
import { twMerge } from "tailwind-merge";
import { CopyToClipboardControl } from "../components/CopyToClipboardControl";
import { FormPage } from "../components/FormPage";
import { PageError } from "../components/PageError";
import { PageLoader } from "../components/PageLoader";
import { FeeRow } from "../components/PlannedFee";
import { LabelledTokenIcon } from "../components/TokenIcon";
import { Breakdown, FormCard } from "../components/TransferForm";
import { ZecValue } from "../components/ZecValue";
import { useGetSwaps } from "../hooks/useGetSwaps";
import { useGetTokens } from "../hooks/useGetTokens";
import { useGetTransactionHistory } from "../hooks/useGetTransactionHistory";
import { useWallet } from "../hooks/useWallet";
import { ArrowsLeftRight } from "../icons/ArrowsLeftRight";
import { ExternalLinkIcon } from "../icons/ExternalLinkIcon";
import { SpinnerIcon } from "../icons/SpinnerIcon";
import { ZcashIcon } from "../icons/ZcashIcon";
import {
  activitiesOf,
  SWAP_STATUS_DESCRIPTIONS,
  swapExplorerUrl,
  UNTRACKED_SWAP_DESCRIPTION,
  ZEC_TOKEN_ASSET_ID,
} from "../lib/swap";
import { fitFontSize, zatoshiToZec } from "../lib/utils";
import { typeName } from "../lib/wallet/activity";
import type { Activity } from "../lib/wallet/types";
import { isStatusTracked, type SwapStatus } from "../lib/wallet/wallet";

export const Route = createFileRoute("/swaptx/$id")({
  component: SwapTransactionRoute,
});

/** The same field as the transaction receipt's hash and message. */
const copyFieldClassName =
  "justify-between gap-4 px-4 py-3 rounded-lg border border-line bg-card transition-colors duration-300 hover:border-line-strong";

const linkClassName =
  "inline-flex items-center gap-1 text-xs font-medium rounded-sm underline decoration-transparent underline-offset-2 transition-colors duration-300 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

/** ZEC's logos, without waiting for 1Click's token list to name it. */
const ZEC_TOKEN = { symbol: "ZEC", blockchain: TokenResponse.blockchain.ZEC };

const SwapState = GetExecutionStatusResponse.status;

/** An amount in atomic units as 1Click writes it, or nothing if it isn't one. */
function atomic(amount: string | undefined): bigint | undefined {
  if (!amount) return undefined;
  try {
    return BigInt(amount);
  } catch {
    return undefined;
  }
}

/**
 * A swap the wallet recorded, found by its deposit address: its status from
 * 1Click, and the wallet's own transactions it stands for in history.
 */
function SwapTransactionRoute() {
  const { id = "" } = useParams({ strict: false });
  const wallet = useWallet();
  const swaps = useGetSwaps();
  const transactionHistory = useGetTransactionHistory();
  const swap = swaps.data?.find((s) => s.depositAddress === id);
  // The tokens name the other side of the swap. Only asked for once the swap
  // is known to be this wallet's.
  const tokens = useGetTokens(Boolean(swap)).data ?? [];

  if (swaps.isPending || transactionHistory.isPending) {
    return <PageLoader />;
  }

  if (!swaps.isSuccess) {
    return <PageError>{String(swaps.error)}</PageError>;
  }

  if (!transactionHistory.isSuccess) {
    return <PageError>{String(transactionHistory.error)}</PageError>;
  }

  if (swap) {
    return (
      <SwapReceipt
        swap={swap}
        tokens={tokens}
        activities={transactionHistory.data}
      />
    );
  }

  // Recorded, but 1Click hasn't answered for it yet: polling goes on until it
  // does, and this page follows.
  if (wallet.getSwaps()?.some((s) => s.depositAddress === id)) {
    return <UnreportedSwap depositAddress={id} />;
  }

  throw notFound();
}

/** How the swap stands, in the place and style of the receipt's banner. */
function SwapStatusBanner({ swap }: { swap: SwapStatus }) {
  const tracked = isStatusTracked(swap);
  // A status newer than this build is shown as 1Click names it.
  const description = tracked
    ? (SWAP_STATUS_DESCRIPTIONS[swap.status] ?? swap.status)
    : UNTRACKED_SWAP_DESCRIPTION;

  let tone: "done" | "busy" | "failed" | "attention";
  let title: string;
  if (!tracked) {
    tone = "attention";
    title = "Swap status unknown";
  } else if (swap.status === SwapState.SUCCESS) {
    tone = "done";
    title = "Swap completed";
  } else if (swap.status === SwapState.REFUNDED) {
    tone = "failed";
    title = "Swap refunded";
  } else if (swap.status === SwapState.FAILED) {
    tone = "failed";
    title = "Swap failed";
  } else if (swap.status === SwapState.INCOMPLETE_DEPOSIT) {
    tone = "attention";
    title = "Deposit incomplete";
  } else {
    tone = "busy";
    title = "Swap in progress";
  }

  const icon = {
    done: <GoCheckCircle className="size-4 shrink-0 text-green" />,
    busy: <SpinnerIcon className="size-4 shrink-0 text-gold" />,
    failed: <GoXCircle className="size-4 shrink-0 text-red-700" />,
    attention: <GoAlert className="size-4 shrink-0 text-gold" />,
  }[tone];

  return (
    <div className="px-10 max-sm:px-6 mt-10">
      <div
        role="status"
        className={twMerge(
          "max-w-120 mx-auto px-5 py-4 flex items-center gap-3 rounded-lg transition-colors",
          tone === "done"
            ? "bg-green/15"
            : tone === "failed"
              ? "bg-red-700/10"
              : "bg-gold/15",
        )}
      >
        <span aria-hidden="true" className="flex">
          {icon}
        </span>
        <div>
          <div className="text-sm font-semibold">{title}</div>
          <div className="text-xs text-gray-600">{description}</div>
        </div>
      </div>
    </div>
  );
}

/** One side of the swap: its token's logos and name, and how much of it. */
function SwapSide({
  label,
  token,
  children,
  note,
}: {
  label: string;
  token: { symbol: string; blockchain: string };
  children: ReactNode;
  note?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="sr-only">{label}</span>
      <LabelledTokenIcon token={token} />
      <div className="flex flex-col items-end text-right">
        <span className="text-lg font-medium wrap-anywhere">{children}</span>
        {note && <span className="text-xs text-neutral-500">{note}</span>}
      </div>
    </div>
  );
}

/** A labelled value that copies itself, as the receipt's hash does. */
function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <CopyToClipboardControl value={value} className={copyFieldClassName}>
      <span className="text-xs font-medium">
        <span className="block text-gray-600">{label}</span>
        <span className="block mt-0.5 tracking-tight wrap-anywhere">
          {value}
        </span>
      </span>
    </CopyToClipboardControl>
  );
}

function ExplorerLink({ depositAddress }: { depositAddress: string }) {
  return (
    <a
      href={swapExplorerUrl(depositAddress)}
      target="_blank"
      rel="noopener noreferrer"
      className={twMerge("mt-2 self-center", linkClassName)}
    >
      View on explorer
      <ExternalLinkIcon aria-hidden="true" className="size-3" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/**
 * The wallet's own transactions behind the swap: history lists the swap in
 * their place, so this is where they're found. Each opens its receipt.
 */
function SwapLegs({ legs }: { legs: Activity[] }) {
  if (!legs.length) return null;
  return (
    <div className="px-4 py-3 rounded-lg border border-line bg-card text-xs font-medium">
      <div className="text-gray-600">Wallet transactions</div>
      <ul className="mt-1 divide-y divide-line">
        {legs.map((tx) => (
          <li key={tx.txid}>
            <Link
              to="/tx/$id"
              params={{ id: tx.txid }}
              className="group -mx-2 px-2 py-2 grid grid-cols-[1fr_auto] items-center gap-x-3 rounded-sm transition-colors duration-300 hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black"
            >
              <span>
                {typeName(tx)}
                {tx.status !== "Confirmed" && (
                  <span className="text-gray-600"> · {tx.status}</span>
                )}
              </span>
              <ZecValue
                zat={tx.value < 0n ? -tx.value : tx.value}
                className="text-gray-600"
              />
              <span className="col-span-full mt-0.5 font-normal tracking-tight wrap-anywhere underline decoration-transparent underline-offset-2 transition-colors duration-300 group-hover:decoration-current">
                {tx.txid}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SwapReceipt({
  swap,
  tokens,
  activities,
}: {
  swap: SwapStatus;
  tokens: TokenResponse[];
  activities: Activity[];
}) {
  const { quote, quoteRequest, timestamp } = swap.quoteResponse;
  const details = swap.swapDetails;

  // The wallet's transactions behind the swap, on either side: the ones
  // history hides behind its swap row.
  const legs = activitiesOf(
    [
      ...(details?.originChainTxHashes ?? []),
      ...(details?.destinationChainTxHashes ?? []),
    ],
    activities,
  );
  // What they moved, signed as history signs it, and the fees they paid.
  const moved = legs.reduce((total, tx) => total + tx.value, 0n);
  const fees = legs.reduce((total, tx) => total + tx.fee, 0n);

  // Until a transaction of the wallet's own shows what the swap took or
  // gave, the quote says what it's expected to.
  const expectedZec = swap.outbound
    ? atomic(quote.amountIn)
    : (atomic(details?.amountOut) ?? atomic(quote.amountOut));
  const zec = legs.length ? (moved < 0n ? -moved : moved) : expectedZec;
  const zecExpected = !legs.length;

  // The other side, named by 1Click's token list once it's here.
  const otherAsset = swap.outbound
    ? quoteRequest.destinationAsset
    : quoteRequest.originAsset;
  const other = tokens.find((t) => t.assetId === otherAsset) ?? {
    symbol: otherAsset,
    blockchain: "unknown",
  };
  // What 1Click reports was swapped, or else what it quoted.
  const reportedOther = swap.outbound
    ? details?.amountOutFormatted
    : details?.amountInFormatted;
  const otherAmount =
    reportedOther ||
    (swap.outbound ? quote.amountOutFormatted : quote.amountInFormatted);
  const otherExpected = !reportedOther;
  const zecToken =
    tokens.find((t) => t.assetId === ZEC_TOKEN_ASSET_ID) ?? ZEC_TOKEN;
  const originSymbol = swap.outbound ? zecToken.symbol : other.symbol;
  const destinationSymbol = swap.outbound ? other.symbol : zecToken.symbol;

  const zecSide = (
    <SwapSide
      label={swap.outbound ? "From" : "To"}
      token={zecToken}
      note={
        zecExpected
          ? swap.outbound
            ? "Quoted"
            : "Expected"
          : swap.outbound
            ? "Sent from your wallet"
            : "Deposited to your wallet"
      }
    >
      {zec !== undefined ? <ZecValue zat={zec} /> : "–"}
    </SwapSide>
  );
  const otherSide = (
    <SwapSide
      label={swap.outbound ? "To" : "From"}
      token={other}
      note={otherExpected ? "Quoted" : undefined}
    >
      {otherAmount ? `${otherAmount} ${other.symbol}` : "–"}
    </SwapSide>
  );

  // +2 for the half-size " ZEC" suffix, +2 for the logo before it.
  const valueChars = zatoshiToZec(zec ?? 0n).length + 4;
  const created = new Date(timestamp);
  const refunded = details?.refundedAmountFormatted;

  return (
    <>
      <SwapStatusBanner swap={swap} />
      <FormPage title="Swap receipt">
        <section
          aria-label="Swap"
          className="@container flex flex-col items-center gap-2 text-center"
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <ArrowsLeftRight aria-hidden="true" className="size-4" />
            Swap · {originSymbol} → {destinationSymbol}
          </div>
          <div
            className="py-3 flex items-center gap-[0.25em] leading-none font-medium"
            style={{ fontSize: fitFontSize(valueChars, "3.75rem") }}
          >
            {/* The ZEC logo, sized to the amount beside it. */}
            <ZcashIcon aria-hidden="true" className="size-[0.8em] shrink-0" />
            {zec !== undefined ? <ZecValue zat={zec} /> : "–"}
          </div>
          {zecExpected && (
            <div className="-mt-1 text-xs text-gray-600">
              {swap.outbound ? "Quoted" : "Expected"} · not in your wallet yet
            </div>
          )}
          {!isNaN(created.getTime()) && (
            <div className="text-xs text-gray-600">
              Quote created{" "}
              <time dateTime={created.toISOString()}>
                {created.toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </div>
          )}
        </section>

        {/* Origin above destination, as the swap form's review shows them. */}
        <FormCard heading="Swap summary" headingId="swap-summary">
          <div className="flex flex-col gap-3 px-4 py-4 rounded-xl border border-line bg-card">
            {swap.outbound ? zecSide : otherSide}
            <div
              aria-hidden="true"
              className="flex items-center gap-4 text-black/50"
            >
              <div className="flex-1 h-px bg-line" />
              <span>↓</span>
              <div className="flex-1 h-px bg-line" />
            </div>
            {swap.outbound ? otherSide : zecSide}
          </div>
        </FormCard>

        {/* As a send's receipt: what went to the swap, its fee, and the sum. */}
        {swap.outbound && legs.length > 0 && (
          <Breakdown label="Total spent" total={-moved + fees}>
            <FeeRow label="Sent to swap" fee={-moved} pending={false} />
            <FeeRow fee={fees} pending={false} />
          </Breakdown>
        )}

        <FormCard heading="Details" headingId="swap-details">
          {refunded && (
            <div className="px-4 py-3 rounded-lg border border-line bg-card text-xs font-medium">
              <span className="block text-gray-600">Refunded</span>
              {/* Refunds go back in the asset that was deposited. */}
              <span className="block mt-0.5">
                {refunded} {originSymbol}
              </span>
            </div>
          )}
          {swap.outbound ? (
            <CopyField
              label="Recipient address"
              value={quoteRequest.recipient}
            />
          ) : (
            <CopyField label="Refund address" value={quoteRequest.refundTo} />
          )}
          <SwapLegs legs={legs} />
          <CopyField label="Deposit address" value={swap.depositAddress} />
          <ExplorerLink depositAddress={swap.depositAddress} />
        </FormCard>
      </FormPage>
    </>
  );
}

/** A swap 1Click hasn't reported on yet: only what the wallet recorded. */
function UnreportedSwap({ depositAddress }: { depositAddress: string }) {
  return (
    <FormPage title="Swap receipt">
      <p className="px-4 py-3 rounded-lg border border-line bg-card text-xs text-center text-gray-600">
        Waiting for this swap's status. Its details will show here once NEAR
        Intents reports on it.
      </p>
      <FormCard heading="Details" headingId="swap-details">
        <CopyField label="Deposit address" value={depositAddress} />
        <ExplorerLink depositAddress={depositAddress} />
      </FormCard>
    </FormPage>
  );
}
