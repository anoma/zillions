/**
 * A made-up open poll, for working on voting while no real poll is open.
 * Dev server only, with `VITE_VOTE_MOCK=true` in `.env.local`.
 */
import { toOptions, type Proposal, type Round } from "./vote";

export const VOTE_POLL_MOCK =
  import.meta.env.DEV && import.meta.env.VITE_VOTE_MOCK === "true";

const DAY = 86_400;

const options = (...labels: [string, string?][]) =>
  toOptions(
    labels.map(([label, description], index) => ({
      index,
      label,
      description,
    })),
  );

const proposals: Proposal[] = [
  {
    id: 1,
    title: "Activate NU7 with the Ironwood pool by default",
    description:
      "New shielded outputs go to the Ironwood pool once NU7 activates. Orchard notes stay spendable, and wallets move funds across as they spend.",
    options: options(
      ["Support", "Activate NU7 as specified in the ZIPs."],
      ["Oppose", "Don't activate NU7 in its current form."],
      ["Abstain"],
    ),
    url: "https://forum.zcashcommunity.com",
  },
  {
    id: 2,
    title: "Extend the Dev Fund lockbox by two years",
    description:
      "Keep directing 12% of the block reward to the lockbox until the third halving, for grants that coinholders approve.",
    options: options(
      ["Accept"],
      ["Reject - end the lockbox at the halving"],
      ["Reject - send the 12% to miners instead"],
      ["Abstain"],
    ),
  },
  {
    id: 3,
    title: "Which fee rule should wallets use next?",
    description:
      "Wallets set fees by the number of inputs and outputs (ZIP 317). Coinholders pick which change to study first.",
    options: options(
      ["Keep ZIP 317 as it is"],
      ["Lower the marginal fee per action", "From 5,000 to 2,500 zatoshi."],
      ["Fees that rise with block fullness"],
      ["Abstain"],
    ),
  },
  {
    id: 4,
    title: "Fund a security audit of the shielded vote chain",
    description:
      "An independent audit of the vote chain, its helper servers and the voting circuits, before the next grant round.",
    options: options(["Yes"], ["No"], ["Abstain"]),
  },
  {
    id: 5,
    title: "Publish each option's ZEC within an hour of voting ending",
    description:
      "Coordinators commit to publishing the count within an hour of the end time, instead of within a day.",
    options: options(["Support"], ["Oppose"], ["Abstain"]),
  },
];

export const mockRound = (now = Date.now()): Round => ({
  id: "00000000000000000000000000000000000000000000000000000000000000aa",
  title: "Mock poll · NU7 and Dev Fund",
  description: "A made-up poll for trying out voting. Votes go nowhere.",
  status: "Open",
  // The tip of a synced wallet, so its Ironwood notes count.
  snapshotHeight: 100_000_000,
  endTime: Math.floor(now / 1000) + 5 * DAY,
  createdTime: Math.floor(now / 1000) - 2 * DAY,
  proposals,
  signers: ["valargroup", "zodl"],
});
