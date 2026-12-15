// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { Activity } from "../lib/wallet/types";

let history: Pick<Activity, "txid" | "status">[] = [];
vi.mock("../hooks/useGetTransactionHistory", () => ({
  useGetTransactionHistory: () => ({ data: history }),
}));
const { TransactionReceipt } = await import("./TransactionReceipt");

afterEach(cleanup);

const client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

test("the status counts down until history has the transaction mined, then says it's completed", () => {
  const tx = {
    txid: "t1",
    tx_type: "Sent" as const,
    status: "Pending" as const,
    value: -1_000n,
    fee: 100n,
    timestamp: Math.floor(Date.now() / 1000),
    from: { pool: "shielded" as const },
    to: { address: "u1theirs" },
  };
  const { rerender } = render(<TransactionReceipt tx={tx} />, {
    wrapper,
  });
  expect(screen.getByRole("status").textContent).toMatch(
    /^Awaiting Zcash confirmationUpdates automatically\d+:\d\dEst\. time left$/,
  );
  expect(screen.getByRole("heading").textContent).toBe("Transaction Sent");

  history = [{ txid: "t1", status: "Confirmed" }];
  rerender(<TransactionReceipt tx={{ ...tx, status: "Confirmed" }} />);
  expect(screen.getByRole("status").textContent).toBe("Transaction completed");
});

test("a receipt opened once it's mined has no status line", () => {
  render(
    <TransactionReceipt
      tx={{
        txid: "t2",
        tx_type: "Sent",
        status: "Confirmed",
        value: -1_000n,
        fee: 100n,
        timestamp: 1,
        from: { pool: "shielded" },
        to: { address: "u1theirs" },
      }}
    />,
    { wrapper },
  );
  expect(screen.queryByRole("status")).toBeNull();
});

test("a payment link's receipt lists the claim fee apart from what the claimer receives", () => {
  render(
    <TransactionReceipt
      tx={{
        txid: "t3",
        tx_type: "Sent",
        link: true,
        status: "Confirmed",
        value: -20_000n,
        fee: 10_000n,
        timestamp: 1,
        from: { pool: "shielded" },
        to: { address: "u1link" },
      }}
    />,
    { wrapper },
  );
  const text = document.body.textContent;
  expect(text).toContain("Link amount0.0002");
  expect(text).toContain("Claim fee0.0001");
  expect(text).toContain("Transaction fee0.0001");
  expect(text).toContain("Total spent0.0004");
  // The link's own address means nothing to its sender.
  expect(text).toContain("Payment link");
  expect(text).not.toContain("u1link");
  expect(text).not.toContain("Recipients");
});

test("a round of links' receipt counts a claim fee per link", () => {
  render(
    <TransactionReceipt
      tx={{
        txid: "t5",
        tx_type: "Sent",
        link: true,
        links: 2,
        status: "Confirmed",
        value: -20_000n,
        fee: 15_000n,
        timestamp: 1,
        from: { pool: "shielded" },
        to: { address: "u1link" },
      }}
    />,
    { wrapper },
  );
  const text = document.body.textContent;
  expect(text).toContain("2 Payment Links Created");
  expect(text).toContain("Links (2 × 0.0001 ZEC)0.0002");
  expect(text).toContain("Claim fees0.0002");
  expect(text).toContain("Total spent0.00055");
  expect(text).toContain("2 payment links");
  expect(text).not.toContain("Recipients");
});

const pendingSend = {
  txid: "t4",
  tx_type: "Sent" as const,
  status: "Pending" as const,
  value: -1_000n,
  fee: 100n,
  timestamp: Math.floor(Date.now() / 1000),
  from: { pool: "shielded" as const },
  to: { address: "u1theirs" },
};
/** The class of the mark above the title: a check, or a cross once expired. */
const mark = () =>
  screen.getByRole("heading").querySelector("[aria-hidden]")!.className;

test("a receipt followed while pending says once it expired that the funds stayed, under a cross", () => {
  history = [];
  const { rerender } = render(<TransactionReceipt tx={pendingSend} />, {
    wrapper,
  });
  expect(screen.getByRole("heading").textContent).toBe("Transaction Sent");
  expect(mark()).toContain("bg-success/50");

  history = [{ txid: "t4", status: "Expired" }];
  rerender(<TransactionReceipt tx={pendingSend} />);
  expect(screen.getByRole("status").textContent).toBe(
    "Expired before it was minedThe funds stayed in your wallet",
  );
  expect(screen.getByRole("heading").textContent).toBe("Transaction Expired");
  expect(mark()).toContain("bg-black/10");
});

test("an expired transaction's detail page says the funds stayed, under a cross", () => {
  history = [];
  render(<TransactionReceipt tx={{ ...pendingSend, status: "Expired" }} />, {
    wrapper,
  });
  expect(screen.getByRole("heading").textContent).toBe("Transaction Expired");
  expect(mark()).toContain("bg-black/10");
  expect(screen.getByRole("status").textContent).toBe(
    "Expired before it was minedThe funds stayed in your wallet",
  );
});
