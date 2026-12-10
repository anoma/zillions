import {
  GetExecutionStatusResponse,
  type Quote,
  TokenResponse,
  type TransactionDetails,
} from "@defuse-protocol/one-click-sdk-typescript";
import {
  type Scaled,
  scaledBigIntDiv,
  scaledBigIntMul,
  scaledBigIntSub,
  wholeToScaledBigInt,
} from "./utils";
import type { Activity } from "./wallet/types";

/** 1Click's id for ZEC: every swap this wallet makes has it on one side. */
export const ZEC_TOKEN_ASSET_ID = "nep141:zec.omft.near";

const SwapState = GetExecutionStatusResponse.status;

/**
 * What each swap status means. Every status has one: a status the SDK adds
 * fails the build until it's described here.
 */
export const SWAP_STATUS_DESCRIPTIONS: Record<
  GetExecutionStatusResponse.status,
  string
> = {
  [SwapState.PENDING_DEPOSIT]: "Awaiting your token deposit",
  [SwapState.KNOWN_DEPOSIT_TX]: "Deposit transaction detected",
  [SwapState.PROCESSING]: "Swap being executed",
  [SwapState.SUCCESS]: "Tokens delivered to destination address",
  [SwapState.INCOMPLETE_DEPOSIT]: "Deposit below required amount",
  [SwapState.REFUNDED]: "Swap failed, funds returned to refund address",
  [SwapState.FAILED]: "Swap encountered an error",
};

/**
 * Shown in place of the last status once the wallet stopped asking 1Click
 * about a swap that never finished: that status may no longer be true.
 */
export const UNTRACKED_SWAP_DESCRIPTION = "Swap no longer tracked";

/** Where NEAR Intents' explorer shows the swap at `depositAddress`. */
export const swapExplorerUrl = (depositAddress: string) =>
  `https://explorer.near-intents.org/transactions/${depositAddress}`;

/**
 * The transactions in `activities` whose txid is among `hashes`. History
 * holds only this wallet's Zcash transactions, so a hash on another chain, or
 * one sync hasn't found yet, never matches.
 */
export function activitiesOf(
  hashes: TransactionDetails[] | undefined,
  activities: Activity[],
): Activity[] {
  const wanted = new Set((hashes ?? []).map(({ hash }) => hash));
  return activities.filter((tx) => wanted.has(tx.txid));
}

/**
 * The summed `value` of the transactions in `activities` whose txid is among
 * `hashes`, in zatoshi and signed as history signs it.
 */
export function totalValueOf(
  hashes: TransactionDetails[] | undefined,
  activities: Activity[],
): bigint {
  return activitiesOf(hashes, activities).reduce(
    (total, tx) => total + tx.value,
    0n,
  );
}

export const SLIPPAGE_DECIMALS = 2;

export const USD_DECIMALS = 2;

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long a quote's deposit has to be sent and mined in, by origin chain.
 * 1Click begins refunding at the deadline, and its deposit address goes
 * inactive, so the window must cover the user sending from their wallet,
 * the chain mining it, and a margin. Chains with 10-minute blocks can take
 * well over an hour to mine a deposit, or longer with a low fee.
 */
const DEPOSIT_WINDOW_MS: Partial<Record<string, number>> = {
  btc: 3 * HOUR_MS,
  bch: 3 * HOUR_MS,
};

/** Every other chain mines a deposit within minutes. */
const DEFAULT_DEPOSIT_WINDOW_MS = HOUR_MS;

/** When refunds begin for a quote paid on the given blockchain. */
export function depositDeadline(blockchain: TokenResponse.blockchain) {
  const span = DEPOSIT_WINDOW_MS[blockchain] ?? DEFAULT_DEPOSIT_WINDOW_MS;
  return new Date(Date.now() + span);
}

// Check if the given token has a valid price to prevent divide-by-zeros
export function hasPrice(t: TokenResponse): boolean {
  return Number.isFinite(t.price) && t.price > 0;
}

/**
 * How long a quote may be reviewed before Confirm refuses it: its prices go
 * stale. Nothing can have been paid to it, since the deposit address isn't
 * shown until the quote is confirmed.
 */
export const QUOTE_REVIEW_MS = 5 * 60 * 1000;

/**
 * The conversion fee in the from token's atomic units: the difference between
 * the US dollar values of the input and output amounts.
 */
export function conversionFeeOf(quote: Quote, fromToken: TokenResponse) {
  const priceUsd = wholeToScaledBigInt(fromToken.price);
  const amountInUsd = wholeToScaledBigInt(quote.amountInUsd);
  const amountOutUsd = wholeToScaledBigInt(quote.amountOutUsd);
  const fee = scaledBigIntSub(amountInUsd, amountOutUsd);
  // Finally convert the fee into the given token
  return scaledBigIntDiv(fee, priceUsd, fromToken.decimals)[0];
}

const BLOCKCHAIN_NAMES: Record<string, string> = {
  abs: "Abstract",
  adi: "ADI",
  aleo: "Aleo",
  aptos: "Aptos",
  arb: "Arbitrum",
  avax: "Avalanche",
  base: "Base",
  bch: "Bitcoin Cash",
  bera: "Berachain",
  bsc: "BNB Chain",
  btc: "Bitcoin",
  cardano: "Cardano",
  dash: "Dash",
  doge: "Dogecoin",
  eth: "Ethereum",
  fogo: "Fogo",
  gnosis: "Gnosis",
  hlevm: "HyperEVM",
  hood: "Robinhood Chain",
  hypercore: "Hyperliquid",
  ltc: "Litecoin",
  monad: "Monad",
  movement: "Movement",
  near: "NEAR",
  op: "Optimism",
  plasma: "Plasma",
  pol: "Polygon",
  scroll: "Scroll",
  sol: "Solana",
  starknet: "Starknet",
  stellar: "Stellar",
  sui: "Sui",
  ton: "TON",
  tron: "Tron",
  xlayer: "X Layer",
  xrp: "XRP Ledger",
  zec: "Zcash",
};

/** A 1Click blockchain id (`arb`) as people know it ("Arbitrum"). */
export function blockchainName(blockchain: string) {
  return BLOCKCHAIN_NAMES[blockchain] ?? blockchain.toUpperCase();
}

/** Max slippage choices, in percent; "auto" lets the app pick. */
export const SLIPPAGE_PRESETS = ["0.5", "1", "2"];
/** The tolerance "auto" stands for: 1Click needs a number. */
export const AUTO_SLIPPAGE = "0.5";
/** A slippage setting ("auto" or a percent) as the percent to quote with. */
export function slippagePercent(slippage: string) {
  return slippage === "auto" ? AUTO_SLIPPAGE : slippage;
}
/** How a slippage setting reads: "Auto" or "0.5%". */
export function slippageLabel(slippage: string) {
  return slippage === "auto" ? "Auto" : `${slippage}%`;
}
/** A positive percent with up to 2 decimal places. */
export function isSlippage(value: string) {
  return /^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0;
}

/** `amount` less `percent`%, at `decimals` places. */
export function applySlippage(
  amount: Scaled,
  percent: string,
  decimals: number,
): Scaled {
  const hundred = wholeToScaledBigInt(100);
  const kept = scaledBigIntSub(hundred, wholeToScaledBigInt(percent));
  return scaledBigIntDiv(scaledBigIntMul(amount, kept), hundred, decimals);
}

/** The blockchains the tokens are on, once each, by name. */
export function tokenBlockchains(tokens: TokenResponse[]) {
  return [...new Set(tokens.map((t) => t.blockchain))].sort((a, b) =>
    blockchainName(a).localeCompare(blockchainName(b)),
  );
}

/**
 * Whether a token is on `blockchain` (any, when undefined) and each word of
 * `query` is in its symbol, blockchain name or blockchain id, ignoring case:
 * "usdc arb" finds USDC on Arbitrum.
 */
export function matchesToken(
  token: TokenResponse,
  query: string,
  blockchain?: string,
) {
  const haystack = [
    token.symbol,
    blockchainName(token.blockchain),
    token.blockchain,
  ].map((s) => s.toLowerCase());
  return (
    (blockchain === undefined || token.blockchain === blockchain) &&
    query
      .toLowerCase()
      .split(/\s+/)
      .every((word) => haystack.some((s) => s.includes(word)))
  );
}

/** What to say when the user's refund or recipient address doesn't fit its blockchain. */
export function invalidAddressMessage(
  role: "refund" | "recipient",
  blockchain: string,
) {
  return `Invalid ${blockchainName(blockchain)} ${role} address`;
}

/**
 * 1Click's quote errors name request fields ("refundTo is not valid"); say
 * which address is wrong instead. The refund goes back on the from token's
 * blockchain, the recipient is on the to token's.
 */
export function quoteErrorMessage(
  message: string,
  fromToken: TokenResponse,
  toToken: TokenResponse,
) {
  if (/\brefundTo\b/.test(message))
    return invalidAddressMessage("refund", fromToken.blockchain);
  if (/\brecipient\b/.test(message))
    return invalidAddressMessage("recipient", toToken.blockchain);
  return message;
}

/**
 * How much the dollar value out differs from the value in, in percent: what
 * fees and the market take, negative when the user ends up with less.
 */
export function priceImpact(
  quote: Pick<Quote, "amountInUsd" | "amountOutUsd">,
) {
  const valueIn = Number(quote.amountInUsd);
  return valueIn ? (Number(quote.amountOutUsd) / valueIn - 1) * 100 : 0;
}

/** A percent change with its sign, as "+0.02%" or "-1.30%". */
export function formatChange(percent: number) {
  return `${percent >= 0 ? "+" : ""}${percent.toFixed(2)}%`;
}
