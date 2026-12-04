// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { getTokens } from "../../hooks/useGetTokens";
import { AvailableBalance } from "./AvailableBalance";
import { UsdValue } from "./UsdValue";

vi.mock("../../hooks/useConfirming", async (actual) => ({
  ...(await actual<typeof import("../../hooks/useConfirming")>()),
  useReadyIn: () => 84_000,
}));

afterEach(cleanup);

function renderUsd(zat: bigint, price?: number) {
  const client = new QueryClient();
  if (price !== undefined) {
    client.setQueryData(getTokens.queryKey, [
      { assetId: "nep141:zec.omft.near", price },
    ] as never);
  }
  return render(
    <QueryClientProvider client={client}>
      <UsdValue zat={zat} />
    </QueryClientProvider>,
  );
}

test("the amount shows in US dollars at ZEC's price", () => {
  const { container } = renderUsd(150_000_000n, 412.5);
  expect(container.textContent).toBe("$618.75");
});

test("without a price the dollar line stays empty", () => {
  const { container } = renderUsd(150_000_000n);
  expect(container.textContent).toBe("");
});

test("the available amount is the Max control", () => {
  const onMax = vi.fn();
  const { rerender } = render(
    <AvailableBalance pool="shielded" waiting={0n} onMax={onMax} />,
  );
  // No amount to click until the fee is known.
  expect(screen.queryByRole("button")).toBeNull();
  rerender(
    <AvailableBalance
      amount={150_000_000n}
      waiting={0n}
      pool="shielded"
      onMax={onMax}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Use all of it, 1.5 ZEC" }),
  );
  expect(onMax).toHaveBeenCalledOnce();
});
