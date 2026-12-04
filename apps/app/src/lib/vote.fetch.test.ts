// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type ChainRound, fetchRounds, fetchTally } from "./vote";

// The NU7.1 Poll's production registry entry, 2026-11-27.
const id = "290ce255ee4c4d63457a55b3e72e07c579e44b6e578438a01c3eaad5c158991e";
const eaPk = "WLdUCvtz2YemIvsO9Yz13CRaH4PlH06RCPYFnLkRVKg=";
const entry = {
  auth_version: 2,
  ea_pk: eaPk,
  signatures: [
    {
      key_id: "valargroup",
      alg: "ed25519",
      sig: "a319gs15PZt6vZa2o+9b/eBR0bxYpezgAbE+6R2oMjzlHLwR+FgxVadiB+xQup76XEdA/BbRPTs7qrLsuUZ6BA==",
    },
  ],
};
const layout = {
  pir_depth: 20,
  tier0_layers: 12,
  tier1_layers: 8,
  poly_len: 4096,
};

const base64FromHex = (hex: string) =>
  btoa(
    String.fromCharCode(
      ...(hex.match(/../g) ?? []).map((b) => parseInt(b, 16)),
    ),
  );

const chainRound = (
  roundId: string,
  status = 3,
): ChainRound & Record<string, unknown> => ({
  vote_round_id: base64FromHex(roundId),
  title: "NU7.1 Poll",
  status,
  snapshot_height: 1,
  vote_end_time: 1,
  ea_pk: eaPk,
  proposals: [
    {
      id: 1,
      title: "A",
      options: [{ label: "Support" }, { index: 1, label: "Oppose" }],
    },
  ],
  dkg_contributions: ["kept off the cache"],
});

// Rounds other than the NU7.1 Poll, unsigned, as test rounds in the registry are to us.
const others = ["aa", "bb", "cc", "dd"].map((b) => b.repeat(32));

let rounds: ChainRound[];
const requests: string[] = [];

beforeEach(() => {
  localStorage.clear();
  requests.length = 0;
  rounds = [chainRound(id), ...others.map((o) => chainRound(o))];
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(url.replace(/^https:\/\/[^/]+/, ""));
    const path = new URL(url).pathname;
    const body = path.endsWith("dynamic-voting-config.json")
      ? {
          pir_layout: layout,
          rounds: Object.fromEntries(
            rounds.map((_, i) => [i ? others[i - 1] : id, entry]),
          ),
        }
      : path.endsWith("/rounds")
        ? { rounds }
        : path.includes("/round/")
          ? { round: rounds.find((r) => path.endsWith(hexOf(r))) ?? null }
          : path.includes("/tally-results/")
            ? {
                results: [
                  { proposal_id: 1, total_value: 8 },
                  { proposal_id: 1, vote_decision: 1, total_value: 2 },
                ],
              }
            : undefined;
    return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const hexOf = (r: ChainRound) =>
  Array.from(atob(r.vote_round_id), (c) =>
    c.charCodeAt(0).toString(16).padStart(2, "0"),
  ).join("");

test("a first visit reads the round list once; later ones only the registry", async () => {
  expect((await fetchRounds()).map((r) => r.id)).toEqual([id]);
  expect(requests).toEqual([
    "/prod/dynamic-voting-config.json",
    "/shielded-vote/v1/rounds",
  ]);
  expect(localStorage.getItem("vote:closed-rounds")).not.toContain("dkg");

  requests.length = 0;
  expect((await fetchRounds()).map((r) => r.id)).toEqual([id]);
  expect(requests).toEqual(["/prod/dynamic-voting-config.json"]);
});

test("a round new to the registry is read on its own; an open one each time", async () => {
  await fetchRounds();
  const fresh = "ee".repeat(32);
  others.push(fresh);
  rounds.push(chainRound(fresh, 1));

  // Twice: an open round isn't kept, so the second visit asks again.
  for (let visit = 0; visit < 2; visit++) {
    requests.length = 0;
    await fetchRounds();
    expect(requests).toEqual([
      "/prod/dynamic-voting-config.json",
      `/shielded-vote/v1/round/${fresh}`,
    ]);
  }
  others.pop();
});

test("a counted tally is read once", async () => {
  const first = await fetchTally(id);
  requests.length = 0;
  expect(await fetchTally(id)).toEqual(first);
  expect(requests).toEqual([]);
  expect(first.get(1)?.get(1)).toBe(2n * 12_500_000n);
});
