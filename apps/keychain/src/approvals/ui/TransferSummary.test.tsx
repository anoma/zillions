import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TransferSummary } from "./TransferSummary";

it("shows a round of links as what each claimer gets, the claim fees apart", () => {
  const link = { address: "u1link", value: "110000", mine: false };
  const html = renderToStaticMarkup(
    <TransferSummary
      summary={{
        transparentInputs: [],
        transparentOutputs: [],
        saplingInputs: [],
        saplingOutputs: [],
        orchardInputs: [],
        orchardOutputs: [],
        ironwoodInputs: [{ value: "1000000", mine: true }],
        ironwoodOutputs: [link, link, link, { address: "u1me", value: "650000", mine: true }],
        fee: "20000",
        paymentLink: true,
        raw: {},
      }}
    />
  ).replace(/<[^>]+>/g, " ");
  expect(html).toContain("3 payment links, each");
  // 3 × 0.0011 funded: 0.001 for each claimer, 3 × 0.0001 claim fees.
  expect(html).toMatch(/0\.001\s+ZEC/);
  expect(html).toContain("Claim fees");
  expect(html).toContain("Whoever claims each link");
});
