import type { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { describe, expect, it } from "vitest";
import {
  applySlippage,
  formatChange,
  isSlippage,
  matchesToken,
  priceImpact,
  quoteErrorMessage,
  slippageLabel,
  tokenBlockchains,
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

  it("lists each blockchain once, by name", () => {
    expect(tokenBlockchains(tokens)).toEqual(["arb", "sol"]);
  });

  it("matches symbol or blockchain name, within a blockchain", () => {
    expect(tokens.filter((t) => matchesToken(t, "usd"))).toHaveLength(2);
    expect(tokens.filter((t) => matchesToken(t, "arbit"))).toHaveLength(2);
    expect(tokens.filter((t) => matchesToken(t, "usd", "arb"))).toEqual([
      tokens[2],
    ]);
  });

  it("matches each word against symbol or network", () => {
    expect(tokens.filter((t) => matchesToken(t, "usd arbitrum"))).toEqual([
      tokens[2],
    ]);
    expect(tokens.filter((t) => matchesToken(t, " sol usdc "))).toEqual([
      tokens[0],
    ]);
    expect(tokens.filter((t) => matchesToken(t, "eth sol"))).toEqual([]);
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
