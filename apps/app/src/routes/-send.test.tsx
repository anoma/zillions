// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { SendPlan } from "../lib/wallet/send";

vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  Link: ({ to, ...props }: { to: string }) => <a href={to} {...props} />,
}));
vi.mock("../hooks/useAccount", () => ({
  useAccount: () => ({ transparent: { address: "t1own" } }),
}));
vi.mock("../hooks/useAddresses", () => ({
  useAddressKind: (to: string) =>
    to
      ? to.startsWith("t1")
        ? "transparent"
        : to.startsWith("tu1")
          ? "pq"
          : "shielded"
      : undefined,
  useFreshAddress: () => "u1own",
  useTransparentReceiver: () => false,
}));
vi.mock("../hooks/useWallet", () => ({ useTransparentOnly: () => false }));
let pqKeychain = false;
vi.mock("../lib/keychain/keychain", async (actual) => ({
  ...(await actual<typeof import("../lib/keychain/keychain")>()),
  supportsPqPayments: () => pqKeychain,
}));
vi.mock("../hooks/useConfirming", async (actual) => ({
  ...(await actual<typeof import("../hooks/useConfirming")>()),
  useReadyIn: () => undefined,
}));
vi.mock("../hooks/useGetBalance", () => ({
  useGetBalance: () => ({
    data: {
      shielded: { available: 100_000_000n, waiting: 0n },
      transparent: { available: 0n, waiting: 0n },
      orchardBalance: 100_000_000n,
    },
  }),
}));
vi.mock("../hooks/usePaymentLink", () => ({
  useNewLink: () => undefined,
  useCreateLink: () => ({ isPending: false, error: null }),
}));

const orchardPlan = {
  fee: 10_000,
  steps: [{ notes: [{ pool: "orchard", position: 0 }], change: [] }],
} as unknown as SendPlan;
let plan: { data?: SendPlan; isFetching: boolean } = {
  data: orchardPlan,
  isFetching: false,
};
vi.mock("../hooks/useSend", async (actual) => ({
  ...(await actual<typeof import("../hooks/useSend")>()),
  useMaxSend: () => ({ isError: false }),
  useSend: () => ({ isPending: false, stages: [], error: null }),
  useSendPlan: () => ({
    plan: { ...plan, isLoading: false, error: null },
    maxAmount: { isLoading: false, isFetching: false, error: null },
  }),
}));

window.matchMedia = (() => ({ matches: false })) as never;

const { Route } = await import("./send");
// The router plugin splits the component out, lazily loaded.
const SendRoute = Route.options.component as ComponentType & {
  preload?: () => Promise<void>;
};
await SendRoute.preload?.();

afterEach(() => {
  cleanup();
  plan = { data: orchardPlan, isFetching: false };
  pqKeychain = false;
});

const payTo = (address: string) =>
  fireEvent.change(document.getElementById("send-to-address")!, {
    target: { value: address },
  });

test("an Orchard send to a shielded recipient warns that what it takes from Orchard shows", () => {
  render(<SendRoute />);
  // No recipient yet: nothing to say about where the money goes.
  expect(screen.queryByText("This payment draws on Orchard")).toBeNull();

  payTo("u1theirs");
  expect(screen.getByText("This payment draws on Orchard")).toBeTruthy();
  expect(
    screen.getByText(
      "This transfer is shielded, but what it takes from Orchard is public",
    ),
  ).toBeTruthy();
});

test("a transparent recipient gets no Orchard warning: its amount is public anyway", () => {
  render(<SendRoute />);
  payTo("t1theirs");
  expect(screen.queryByText("This payment draws on Orchard")).toBeNull();
  expect(screen.getByText("This transfer is partly shielded")).toBeTruthy();
});

test("the warning stays while the plan reloads, and goes once it settles without Orchard", () => {
  const { rerender } = render(<SendRoute />);
  payTo("u1theirs");
  expect(screen.getByText("This payment draws on Orchard")).toBeTruthy();

  plan = { isFetching: true };
  rerender(<SendRoute />);
  expect(screen.getByText("This payment draws on Orchard")).toBeTruthy();

  plan = { isFetching: false };
  rerender(<SendRoute />);
  expect(screen.queryByText("This payment draws on Orchard")).toBeNull();
});

test("a post-quantum recipient needs a Keychain that can pay one", () => {
  render(<SendRoute />);
  payTo("tu1theirs");
  expect(
    screen.getAllByText(
      "Update the Zillions Keychain to pay post-quantum addresses.",
    ).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByText("This payment draws on Orchard")).toBeNull();
});

test("a post-quantum recipient is paid as a transparent one: public, and no message", () => {
  pqKeychain = true;
  render(<SendRoute />);
  payTo("tu1theirs");
  expect(
    screen.queryByText(
      "Update the Zillions Keychain to pay post-quantum addresses.",
    ),
  ).toBeNull();
  expect(screen.queryByText("This payment draws on Orchard")).toBeNull();
  expect(screen.getByText("This transfer is partly shielded")).toBeTruthy();
});
