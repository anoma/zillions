import { describe, expect, it } from "vitest";
import { isAddressOn } from "./address";

const EVM = "0xde709f2102306220921060314715629080e2fb77";
const SOLANA = "7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV";
const BTC_SEGWIT = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";

describe("isAddressOn", () => {
  it.each([
    ["btc", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2"],
    ["btc", "3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy"],
    ["btc", BTC_SEGWIT],
    ["btc", BTC_SEGWIT.toUpperCase()],
    ["btc", "bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297"],
    ["eth", EVM],
    ["arb", EVM],
    ["sol", SOLANA],
    ["near", "alice.near"],
    ["near", "sub.alice.near"],
    ["near", "bob_1-x.tg"],
    [
      "near",
      "98793cd91a3f870fb126f66285808c7e094afcfc4eda8a970f6648cdf0dbd6de",
    ],
    ["tron", "TLyqzVGLV1srkB7dToTAEqgDSfPtXRJZYH"],
    ["doge", "DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L"],
    ["ltc", "LaMT348PWRnrqeeWArpwQPbuanpXDZGEUz"],
    ["xrp", "rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe"],
    ["stellar", "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ"],
    ["sui", `0x${"a".repeat(64)}`],
    ["ton", "EQDtFpEwcFAEcRe5mLVh2N6C0x-_hJEM7W61_JLnSF74p4q2"],
  ])("accepts a %s address", (blockchain, address) => {
    expect(isAddressOn(blockchain, address)).toBe(true);
  });

  it.each([
    ["btc", EVM],
    ["btc", "bc1qAr0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"],
    ["eth", BTC_SEGWIT],
    ["eth", SOLANA],
    ["eth", EVM.slice(0, -1)],
    ["sol", EVM],
    ["near", "Alice.near"],
    ["near", "alice..near"],
    ["near", EVM],
    ["near", "alice"],
    ["tron", EVM],
    ["doge", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2"],
    ["sui", EVM],
  ])("rejects on %s: %s", (blockchain, address) => {
    expect(isAddressOn(blockchain, address)).toBe(false);
  });

  it("accepts anything on a blockchain without a known format", () => {
    expect(isAddressOn("newchain", "whatever")).toBe(true);
  });
});
