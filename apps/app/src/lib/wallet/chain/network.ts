/**
 * The build's network, checked once against what the servers it is pointed at
 * say they are. A build meant for mainnet talking to a testnet indexer would
 * otherwise derive mainnet addresses over testnet data: show none until both
 * agree.
 */

import { INDEXER_URL, NETWORK } from "../config";
import { fetchWithRetry } from "./http";
import { lightdNetwork } from "./lightwalletd";

async function check(): Promise<void> {
  const [indexer, lightd] = await Promise.allSettled([
    fetchWithRetry(`${INDEXER_URL}/network`).then((res) => {
      if (!res.ok) throw new Error(`/network answered ${res.status}`);
      return res.text();
    }),
    lightdNetwork(),
  ]);

  const saw = (result: PromiseSettledResult<string>) =>
    result.status === "fulfilled"
      ? JSON.stringify(result.value.trim().toLowerCase())
      : `${result.reason}`;

  if (indexer.status === "rejected") {
    throw new Error(
      `The indexer at ${INDEXER_URL} is not reachable: ${saw(indexer)}`,
    );
  }
  if (lightd.status === "rejected") {
    throw new Error(`The lightwalletd server is not reachable: ${saw(lightd)}`);
  }

  const indexerNetwork = indexer.value.trim().toLowerCase();
  const lightdChain = lightd.value;
  for (const [who, said] of [
    ["the indexer", indexerNetwork],
    ["lightwalletd", lightdChain],
  ] as const) {
    if (said !== NETWORK) {
      throw new Error(
        `This build targets ${NETWORK === "test" ? "testnet" : "mainnet"}, but ${who} says ${said}.`,
      );
    }
  }
}

let checked: Promise<void> | undefined;

/** Throws when the build's network disagrees with the indexer or lightwalletd. */
export const validateNetwork = (): Promise<void> =>
  (checked ??= check().catch((err) => {
    checked = undefined;
    throw err;
  }));
