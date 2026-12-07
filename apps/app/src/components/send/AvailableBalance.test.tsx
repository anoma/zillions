// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AvailableBalance } from "./AvailableBalance";

vi.mock("../../hooks/useConfirming", async (actual) => ({
  ...(await actual<typeof import("../../hooks/useConfirming")>()),
  useReadyIn: () => 84_000,
}));

afterEach(cleanup);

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

test("a fee that can't be worked out shows a dash, not a spinner forever", () => {
  render(
    <AvailableBalance
      amount={null}
      waiting={0n}
      pool="transparent"
      onMax={vi.fn()}
    />,
  );
  expect(screen.getByTitle("Couldn't work out the fee").textContent).toBe("–");
  expect(screen.queryByLabelText("Working out the fee")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
