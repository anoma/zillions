import type {
  KeptTxSummary,
  PendingResult,
  ProvedTx,
} from "@zillions/keychain-types";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("./wallet/config", () => ({ NETWORK: "test" }));
vi.mock("@zillions/zcore", () => ({
  default: vi.fn(async () => {}),
  parse_transaction: vi.fn(),
}));
vi.mock("./keychain/keychain", () => ({
  confirmResult: vi.fn(async () => {}),
  pendingResults: vi.fn(),
}));
vi.mock("./wallet/chain/submit", () => ({ broadcastTransaction: vi.fn() }));

const { confirmResult } = await import("./keychain/keychain");
const { broadcastTransaction } = await import("./wallet/chain/submit");
const { keptPayments, sendKept, discardKept, receiptOf } =
  await import("./keptPayments");

const NOW = 1_000_000_000_000;

const summary = (fields: Partial<KeptTxSummary> = {}): KeptTxSummary => ({
  purpose: "send",
  amount: "3000",
  fee: "1000",
  to: "u1bob",
  fromTransparent: false,
  change: { shielded: "500", transparent: "0" },
  ...fields,
});

const kept = (
  id: string,
  fields: { expiryHeight?: number; account?: string; at?: number } = {},
  about: KeptTxSummary = summary(),
): PendingResult => ({
  id,
  account: fields.account ?? "acct",
  at: fields.at ?? 0,
  kind: "tx",
  tx: { txid: id, raw: "AQI=", expiryHeight: fields.expiryHeight ?? 600 },
  summary: about,
});

const wallet = (spent: string[] = []) => ({
  id: "acct",
  spendsSpent: vi.fn(async (tx: ProvedTx) => spent.includes(tx.txid)),
  submit: vi.fn(async () => ({ txid: "", expiryHeight: 0, timestamp: 0 })),
});

const deps = (results: PendingResult[], claimed = false) => ({
  list: async () => results,
  confirm: vi.fn<(id: string) => Promise<void>>(async () => {}),
  tip: async () => 500,
  claimed: vi.fn(async () => claimed),
});

beforeEach(() => {
  vi.mocked(confirmResult).mockClear();
  vi.mocked(broadcastTransaction).mockReset();
});

test("asks about a payment whose notes are still unspent", async () => {
  const d = deps([kept("a")]);
  const asked = await keptPayments(wallet(), NOW, d);
  expect(asked.map((p) => p.id)).toEqual(["a"]);
  expect(d.confirm).not.toHaveBeenCalled();
});

test("drops, unasked, a payment made again with the same notes", async () => {
  const d = deps([kept("redone"), kept("open")]);
  const w = wallet(["redone"]);
  const asked = await keptPayments(w, NOW, d);
  expect(asked.map((p) => p.id)).toEqual(["open"]);
  expect(d.confirm.mock.calls).toEqual([["redone"]]);
});

test("drops an expired payment, and a claim of a link claimed since", async () => {
  const claim = kept("claim", {}, summary({ purpose: "claim", to: undefined }));
  const d = deps([kept("expired", { expiryHeight: 500 }), claim], true);
  const w = wallet();
  expect(await keptPayments(w, NOW, d)).toEqual([]);
  expect(d.confirm.mock.calls).toEqual([["expired"], ["claim"]]);
  // A claim's note isn't the wallet's: only the chain can tell.
  expect(w.spendsSpent).not.toHaveBeenCalled();
});

test("leaves another account's payments, and one just made", async () => {
  const d = deps([
    kept("other", { account: "else" }),
    kept("fresh", { at: NOW - 1_000 }),
  ]);
  expect(await keptPayments(wallet(), NOW, d)).toEqual([]);
  expect(d.confirm).not.toHaveBeenCalled();
});

test("Send records a send as the page would have, pending with its change", async () => {
  const w = wallet();
  const [payment] = await keptPayments(w, NOW, deps([kept("a")]));
  await sendKept(w, payment);
  expect(w.submit).toHaveBeenCalledWith(
    payment.tx,
    { shielded: 500n, transparent: 0n },
    {
      tx_type: "Sent",
      value: -3000n,
      fee: 1000n,
      from: { pool: "shielded" },
      to: { address: "u1bob" },
      link: undefined,
    },
  );
  expect(broadcastTransaction).not.toHaveBeenCalled();
});

test("Send broadcasts a claim, which isn't the wallet's to hold", async () => {
  const w = wallet();
  const claim = kept("c", {}, summary({ purpose: "claim", to: undefined }));
  const [payment] = await keptPayments(w, NOW, deps([claim]));
  await sendKept(w, payment);
  expect(broadcastTransaction).toHaveBeenCalledWith(payment.tx);
  expect(w.submit).not.toHaveBeenCalled();
});

test("Discard lets the Keychain drop it", async () => {
  const [payment] = await keptPayments(wallet(), NOW, deps([kept("a")]));
  await discardKept(payment);
  expect(confirmResult).toHaveBeenCalledWith("a");
});

test("names a shield and an unshield as history does", () => {
  expect(
    receiptOf(summary({ to: undefined, fromTransparent: true })).receipt,
  ).toMatchObject({ tx_type: "Shielded", value: 3000n });
  expect(
    receiptOf(
      summary({
        to: undefined,
        change: { shielded: "0", transparent: "3000" },
      }),
    ).receipt,
  ).toMatchObject({ tx_type: "Unshielded", to: { pool: "transparent" } });
});
