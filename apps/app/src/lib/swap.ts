import {
  type Quote,
  TokenResponse,
} from "@defuse-protocol/one-click-sdk-typescript";
import { scaledBigIntDiv, scaledBigIntSub, wholeToScaledBigInt } from "./utils";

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

export const ZEC_TOKEN_ASSET_ID = "nep141:zec.omft.near";

export function abbreviateString(str: string, maxLength: number) {
  return str.length > maxLength ? `${str.slice(0, maxLength)}...` : str;
}

/** A whole-dollar string, as "$1,234.50". */
export function formatUsd(whole: string) {
  return Number(whole).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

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

/** 0x and 40 hex digits. Mixed-case checksums aren't verified. */
export function isEvmAddress(address: string) {
  return /^0x[0-9a-fA-F]{40}$/.test(address);
}
