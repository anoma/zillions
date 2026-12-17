import {
  QuoteRequest,
  type TokenResponse,
} from "@defuse-protocol/one-click-sdk-typescript";
import { describe, expect, it } from "vitest";
import {
  applySlippage,
  depositModeFor,
  formatChange,
  isSlippage,
  isSwapAt,
  priceImpact,
  quoteErrorMessage,
  searchTokens,
  slippageLabel,
  swapExplorerUrl,
} from "./swap";

describe("isSlippage", () => {
  it("accepts positive percents with up to 2 decimals", () => {
    for (const v of ["0.5", "1", "2.25", "10"])
      expect(isSlippage(v)).toBe(true);
  });

  it("rejects zero, blanks and extra precision", () => {
    for (const v of ["", "0", "0.00", "1.234", "-1", "1.", "abc"])
      expect(isSlippage(v)).toBe(false);
  });
});

describe("applySlippage", () => {
  it("takes the percent off, at the given decimals", () => {
    expect(applySlippage([1000000n, 6], "0.5", 6)).toEqual([995000n, 6]);
    expect(applySlippage([2n, 0], "1", 2)).toEqual([198n, 2]);
  });
});

describe("slippageLabel", () => {
  it("reads auto as Auto and percents with %", () => {
    expect(slippageLabel("auto")).toBe("Auto");
    expect(slippageLabel("0.5")).toBe("0.5%");
  });
});

describe("token picking", () => {
  const token = (symbol: string, blockchain: string) =>
    ({ symbol, blockchain }) as TokenResponse;
  const tokens = [
    token("USDC", "sol"),
    token("ETH", "arb"),
    token("USDT", "arb"),
  ];

  it("keeps every token for an empty query, the top tokens first", () => {
    expect(searchTokens(tokens, "  ")).toEqual(tokens);
    const withTop = [
      ...tokens,
      { symbol: "ETH", blockchain: "eth", assetId: "nep141:eth.omft.near" },
      { symbol: "BTC", blockchain: "btc", assetId: "nep141:btc.omft.near" },
    ] as TokenResponse[];
    expect(searchTokens(withTop, "")).toEqual([
      withTop[4],
      withTop[3],
      ...tokens,
    ]);
  });

  it("matches symbol or blockchain name", () => {
    expect(searchTokens(tokens, "usd")).toHaveLength(2);
    expect(searchTokens(tokens, "arbit")).toHaveLength(2);
    expect(searchTokens(tokens, "doge")).toEqual([]);
  });

  it("lists tokens matching every word first, then some words", () => {
    expect(searchTokens(tokens, "usdt arbitrum")).toEqual([
      tokens[2],
      tokens[1],
    ]);
    expect(searchTokens(tokens, " sol usdc ")).toEqual([tokens[0]]);
    expect(searchTokens(tokens, "eth sol")).toEqual([tokens[1], tokens[0]]);
  });

  it("breaks ties by the top tokens", () => {
    const eth = [
      { symbol: "ETH", blockchain: "near", assetId: "nep141:eth.bridge.near" },
      { symbol: "ETH", blockchain: "eth", assetId: "nep141:eth.omft.near" },
    ] as TokenResponse[];
    expect(searchTokens(eth, "eth")).toEqual([eth[1], eth[0]]);
  });

  it("puts closer matches first, symbols before blockchains", () => {
    const more = [
      token("USDC", "eth"),
      token("WETH", "arb"),
      token("ETH", "op"),
    ];
    expect(searchTokens(more, "eth")).toEqual([more[2], more[0], more[1]]);
  });
});

describe("quoteErrorMessage", () => {
  const btc = { blockchain: "btc" } as TokenResponse;
  const zec = { blockchain: "zec" } as TokenResponse;

  it("names the address 1Click rejected and its blockchain", () => {
    expect(quoteErrorMessage("refundTo is not valid", btc, zec)).toBe(
      "Invalid Bitcoin refund address",
    );
    expect(quoteErrorMessage("recipient is not valid", zec, btc)).toBe(
      "Invalid Bitcoin recipient address",
    );
  });

  it("passes other errors through", () => {
    expect(quoteErrorMessage("Amount is too low", btc, zec)).toBe(
      "Amount is too low",
    );
  });
});

describe("priceImpact", () => {
  it("is the change in dollar value, in percent", () => {
    expect(priceImpact({ amountInUsd: "100", amountOutUsd: "99" })).toBeCloseTo(
      -1,
    );
    expect(priceImpact({ amountInUsd: "0", amountOutUsd: "5" })).toBe(0);
  });

  it("formats with a sign", () => {
    expect(formatChange(0.0234)).toBe("+0.02%");
    expect(formatChange(-1.3)).toBe("-1.30%");
  });
});

describe("depositModeFor", () => {
  it("asks for a memo on chains that share deposit addresses", () => {
    for (const chain of ["stellar"])
      expect(depositModeFor(chain)).toBe(QuoteRequest.depositMode.MEMO);
  });

  it("asks for a plain address everywhere else", () => {
    for (const chain of ["btc", "eth", "sol", "zec"])
      expect(depositModeFor(chain)).toBe(QuoteRequest.depositMode.SIMPLE);
  });
});

describe("isSwapAt", () => {
  it("matches a swap by deposit address and memo", () => {
    const shared = { depositAddress: "a", depositMemo: "1" };
    expect(isSwapAt(shared, "a", "1")).toBe(true);
    expect(isSwapAt(shared, "a", "2")).toBe(false);
    expect(isSwapAt(shared, "a", undefined)).toBe(false);
    expect(isSwapAt(shared, "b", "1")).toBe(false);
  });

  it("matches a swap without a memo only when none is asked for", () => {
    const own = { depositAddress: "a" };
    expect(isSwapAt(own, "a", undefined)).toBe(true);
    expect(isSwapAt(own, "a", "1")).toBe(false);
  });
});

describe("swapExplorerUrl", () => {
  it("links to the swap at its deposit address", () => {
    expect(swapExplorerUrl("0xabc")).toBe(
      "https://explorer.near-intents.org/transactions/0xabc",
    );
  });

  it("narrows a shared deposit address by its memo", () => {
    expect(
      swapExplorerUrl(
        "GDJ4JZXZELZD737NVFORH4PSSQDWFDZTKW3AIDKHYQG23ZXBPDGGQBJK",
        "292173911",
      ),
    ).toBe(
      "https://explorer.near-intents.org/transactions/GDJ4JZXZELZD737NVFORH4PSSQDWFDZTKW3AIDKHYQG23ZXBPDGGQBJK?depositMemo=292173911",
    );
  });
});
