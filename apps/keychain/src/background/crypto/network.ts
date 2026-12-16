/**
 * The network ("main" | "test") both apps build against, from the repo root
 * `.env` (`ZCASH_NETWORK`), injected at build time (wxt.config.ts) and checked
 * by the app against the indexer and lightwalletd at startup.
 */
export const getNetwork = (): "main" | "test" => {
  const network = process.env.ZCASH_NETWORK;
  if (network !== "main" && network !== "test") {
    throw new Error(
      `unknown network ${network ? JSON.stringify(network) : "(unset)"}`,
    );
  }
  return network;
};
