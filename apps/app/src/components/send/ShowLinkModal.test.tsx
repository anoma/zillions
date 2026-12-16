// @vitest-environment jsdom
import type { UseMutationResult } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { ShowLinkModal } from "./ShowLinkModal";

afterEach(cleanup);

const revealed = (data?: string[]) =>
  ({
    data,
    isPending: !data,
    mutate: () => {},
  }) as unknown as UseMutationResult<string[], Error, void>;

test("a round asks once for all its links, then lists them", () => {
  const { rerender } = render(
    <ShowLinkModal
      reveal={revealed()}
      links={3}
      amount={10_000n}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText(/these 3 links again/)).toBeTruthy();

  const urls = ["a", "b", "c"].map(
    (k) => `https://zillions.money/claim#k=${k}`,
  );
  rerender(
    <ShowLinkModal
      reveal={revealed(urls)}
      links={3}
      amount={10_000n}
      onClose={() => {}}
    />,
  );
  const list = screen.getByLabelText("Your payment links");
  expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Download CSV" })).toBeTruthy();
});

test("one link shows its QR code", () => {
  render(
    <ShowLinkModal
      reveal={revealed(["https://zillions.money/claim#k=a"])}
      links={1}
      amount={10_000n}
      onClose={() => {}}
    />,
  );
  expect(screen.getByLabelText("Your payment link")).toBeTruthy();
});
