import { expect, test, vi } from "vitest";

/** Loads explorer.ts with the given network mocked into ../config. */
const load = async (network: "main" | "test") => {
  vi.resetModules();
  vi.doMock("./config", () => ({ NETWORK: network }));
  return (await import("./explorer")).explorerUrl;
};

test("testnet transactions live on testnet.zecblock.com", async () => {
  const explorerUrl = await load("test");
  expect(
    explorerUrl(
      "9c390cadf624d2222ab9d74a9f4092d0b74689c423be73c3e8e0d595c64d46ba",
    ),
  ).toBe(
    "https://testnet.zecblock.com/tx/9c390cadf624d2222ab9d74a9f4092d0b74689c423be73c3e8e0d595c64d46ba",
  );
});

test("mainnet transactions live on zecblock.com", async () => {
  const explorerUrl = await load("main");
  expect(explorerUrl("abc")).toBe("https://zecblock.com/tx/abc");
});
