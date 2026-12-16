import {
  GetExecutionStatusResponse,
  QuoteRequest,
  TokenResponse,
  type Quote,
  type TransactionDetails,
} from "@defuse-protocol/one-click-sdk-typescript";
import {
  scaledBigIntDiv,
  scaledBigIntMul,
  scaledBigIntSub,
  wholeToScaledBigInt,
  type Scaled,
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

/**
 * Whether `swap` is the one at `depositAddress` with `depositMemo`. On chains
 * that share a deposit address between swaps, the memo tells them apart; a
 * swap with an address of its own has no memo.
 */
export function isSwapAt(
  swap: { depositAddress: string; depositMemo?: string },
  depositAddress: string,
  depositMemo: string | undefined,
) {
  return (
    swap.depositAddress === depositAddress && swap.depositMemo === depositMemo
  );
}

/**
 * Where NEAR Intents' explorer shows the swap at `depositAddress`, narrowed
 * by `depositMemo` on chains that share a deposit address between swaps.
 */
export function swapExplorerUrl(depositAddress: string, depositMemo?: string) {
  const url = new URL(
    `https://explorer.near-intents.org/transactions/${encodeURIComponent(depositAddress)}`,
  );
  if (depositMemo !== undefined)
    url.searchParams.set("depositMemo", depositMemo);
  return url.href;
}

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

/**
 * Origin chains whose deposits 1Click tells apart by a memo, not by address:
 * many swaps share one deposit address there, and a deposit sent without its
 * memo isn't credited to the swap. The ones 1Click's SDK names.
 */
const MEMO_DEPOSIT_BLOCKCHAINS = new Set<string>([
  TokenResponse.blockchain.STELLAR,
]);

/** The deposit mode to quote a swap paid on the given blockchain with. */
export function depositModeFor(blockchain: string) {
  return MEMO_DEPOSIT_BLOCKCHAINS.has(blockchain)
    ? QuoteRequest.depositMode.MEMO
    : QuoteRequest.depositMode.SIMPLE;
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

/**
 * The 20 largest coins by CoinGecko market cap on 2026-12-14, as 1Click asset
 * ids, largest first. Curated: meme coins, wrapped copies (WBTC, cbBTC,
 * wstETH, USDT0) and ZEC, the other side of every swap, are left out. One per
 * coin: on its own chain, else Ethereum's, else the only chain 1Click lists
 * it on (USDe, USDG). NEAR is wNEAR, 1Click's NEAR on NEAR. Hard-coded: ranks shift slowly, and looking them up would tell another
 * service who runs the wallet.
 */
const TOP_TOKEN_ASSET_IDS = [
  "nep141:btc.omft.near", // BTC
  "nep141:eth.omft.near", // ETH
  "nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near", // USDT
  "nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near", // USDC
  "nep141:bnb.omdep.near", // BNB
  "nep141:xrp.omft.near", // XRP
  "nep141:sol.omft.near", // SOL
  "nep141:tron.omft.near", // TRX
  "nep141:eth-0x514910771af9ca656af840dff83e8264ecf986ca.omft.near", // LINK
  "nep141:hood-0x5d3a1ff2b6bab83b63cd9ad0787074081a52ef34.omft.near", // USDe
  "nep141:cardano.omft.near", // ADA
  "nep245:v2_1.omni.hot.tg:1100_111bzQBB5v7AhLyPMDwS8uJgQV24KaAPXtwyVWu2KXbbfQU6NXRCz", // XLM
  "nep141:eth-0x6b175474e89094c44da98b954eedeac495271d0f.omft.near", // DAI
  "nep141:bch.omft.near", // BCH
  "nep141:wrap.near", // wNEAR
  "nep141:ltc.omft.near", // LTC
  "nep141:eth-0x68749665ff8d2d112fa859aa293f07a622782f38.omft.near", // XAUT
  "nep141:avax.omdep.near", // AVAX
  "nep141:hood-0x5fc5360d0400a0fd4f2af552add042d716f1d168.omft.near", // USDG
  "nep141:eth-0x1f9840a85d5af5bf1d1762f925bdaddc4201f984.omft.near", // UNI
];

const TOP_TOKEN_RANK = new Map(TOP_TOKEN_ASSET_IDS.map((id, i) => [id, i]));

/** The top tokens first, largest first; the rest after, in order. */
function topTokensFirst(tokens: TokenResponse[]) {
  const rank = (t: TokenResponse) =>
    TOP_TOKEN_RANK.get(t.assetId) ?? TOP_TOKEN_ASSET_IDS.length;
  return tokens.toSorted((a, b) => rank(a) - rank(b));
}

/** How closely `word` matches `text`: 3 equal, 2 a prefix, 1 inside, 0 not at all. */
function wordScore(text: string, word: string) {
  if (text === word) return 3;
  if (text.startsWith(word)) return 2;
  return text.includes(word) ? 1 : 0;
}

/**
 * The tokens with at least one word of `query` in their symbol, blockchain
 * name or blockchain id, ignoring case. Tokens that match more words come
 * first, then closer matches, then symbol matches, then the top tokens:
 * "usdc near" lists USDC on NEAR, then other USDC and NEAR tokens. An empty
 * query keeps every token, the top tokens first.
 */
export function searchTokens(tokens: TokenResponse[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return topTokensFirst(tokens);

  return topTokensFirst(tokens)
    .map((token) => {
      const symbol = token.symbol.toLowerCase();
      const chainName = blockchainName(token.blockchain).toLowerCase();
      let matched = 0;
      let score = 0;
      let symbolScore = 0;
      for (const word of words) {
        const inSymbol = wordScore(symbol, word);
        const best = Math.max(
          inSymbol,
          wordScore(chainName, word),
          wordScore(token.blockchain, word),
        );
        if (best) matched++;
        score += best;
        symbolScore += inSymbol;
      }
      return { token, matched, score, symbolScore };
    })
    .filter((r) => r.matched)
    .sort(
      (a, b) =>
        b.matched - a.matched ||
        b.score - a.score ||
        b.symbolScore - a.symbolScore,
    )
    .map((r) => r.token);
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
