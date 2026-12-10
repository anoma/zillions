import { beforeEach, expect, test, vi } from "vitest";

vi.mock("./lightwalletd", () => ({
  sendTransaction: vi.fn(),
  fetchTransaction: vi.fn(),
}));
vi.mock("../../keychain/keychain", () => ({ confirmResult: vi.fn() }));

const { fetchTransaction, sendTransaction } = await import("./lightwalletd");
const { confirmResult } = await import("../../keychain/keychain");
const { broadcastTransaction } = await import("./submit");

const proved = { txid: "ab", raw: "AQI=", expiryHeight: 9, resultId: "r1" };

beforeEach(() => {
  vi.mocked(sendTransaction).mockReset();
  vi.mocked(fetchTransaction).mockReset();
  vi.mocked(confirmResult).mockReset().mockResolvedValue(undefined);
});

test("tells the Keychain once it's broadcast", async () => {
  vi.mocked(sendTransaction).mockResolvedValue(undefined);
  await expect(broadcastTransaction(proved)).resolves.toMatchObject({
    txid: "ab",
  });
  expect(confirmResult).toHaveBeenCalledWith("r1");
});

test("counts one the node already has as sent", async () => {
  vi.mocked(sendTransaction).mockRejectedValue(
    new Error("Broadcast rejected: txn-already-in-mempool"),
  );
  vi.mocked(fetchTransaction).mockResolvedValue({
    data: new Uint8Array(),
    height: 0,
  });
  await expect(broadcastTransaction(proved)).resolves.toMatchObject({
    txid: "ab",
  });
  expect(fetchTransaction).toHaveBeenCalledWith("ab");
  expect(confirmResult).toHaveBeenCalledWith("r1");
});

test("fails, and keeps it, when the node rejects one it doesn't have", async () => {
  vi.mocked(sendTransaction).mockRejectedValue(
    new Error("Broadcast rejected: bad-txns"),
  );
  vi.mocked(fetchTransaction).mockRejectedValue(new Error("not found"));
  await expect(broadcastTransaction(proved)).rejects.toThrow("bad-txns");
  expect(confirmResult).not.toHaveBeenCalled();
});

test("still succeeds when the Keychain can't be told", async () => {
  vi.mocked(sendTransaction).mockResolvedValue(undefined);
  vi.mocked(confirmResult).mockRejectedValue(new Error("Keychain is locked"));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await expect(broadcastTransaction(proved)).resolves.toMatchObject({
    txid: "ab",
  });
});
