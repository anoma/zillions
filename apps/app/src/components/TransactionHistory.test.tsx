// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { Activity } from "../lib/wallet/types";

let history: Activity[] = [];
vi.mock("../hooks/useGetTransactionHistory", () => ({
  useGetTransactionHistory: () => ({
    isPending: false,
    isSuccess: true,
    data: history,
  }),
}));
vi.mock("../hooks/useGetSwaps", () => ({ useGetSwaps: () => ({ data: [] }) }));
vi.mock("../hooks/useGetTokens", () => ({ useGetTokens: () => ({}) }));
vi.mock("../hooks/useAddresses", () => ({ useAddressKind: () => undefined }));
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<object>()),
  Link: ({
    children,
    className,
  }: {
    children: ReactNode;
    className?: string;
  }) => (
    <a href="#" className={className}>
      {children}
    </a>
  ),
}));
const { TransactionHistory } = await import("./TransactionHistory");

afterEach(cleanup);

test("an expired transaction's row says the funds stayed, its amount struck through", () => {
  history = [
    {
      txid: "t1",
      tx_type: "Sent",
      status: "Expired",
      value: -1_000n,
      fee: 100n,
      timestamp: 1_700_000_000,
      block_height: 0,
      confirmations: 0,
      pool: "mixed",
      from: { pool: "shielded" },
      to: { address: "u1theirs" },
      memo: undefined,
    },
  ];
  render(<TransactionHistory title="History" />);
  const row = screen.getByRole("link");
  expect(row.textContent).toContain(
    " · Expired. The funds stayed in your wallet",
  );
  const amount = screen.getByText("0.00001").closest("div")!;
  expect(amount.className).toContain("line-through");
});
