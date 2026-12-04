import { describe, expect, it } from "vitest";
import { isEvmAddress } from "./swap";

describe("isEvmAddress", () => {
  it("accepts 0x and 40 hex digits, any case", () => {
    expect(isEvmAddress("0x52908400098527886E0F7030069857D2E4169EE7")).toBe(
      true,
    );
    expect(isEvmAddress("0xde709f2102306220921060314715629080e2fb77")).toBe(
      true,
    );
  });

  it("rejects anything else", () => {
    expect(isEvmAddress("")).toBe(false);
    expect(isEvmAddress("52908400098527886E0F7030069857D2E4169EE7")).toBe(
      false,
    );
    expect(isEvmAddress("0x52908400098527886E0F7030069857D2E4169EE")).toBe(
      false,
    );
    expect(isEvmAddress("0x52908400098527886E0F7030069857D2E4169EE77")).toBe(
      false,
    );
    expect(isEvmAddress("0x52908400098527886E0F7030069857D2E4169EEg")).toBe(
      false,
    );
    expect(isEvmAddress("bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh")).toBe(
      false,
    );
  });
});
