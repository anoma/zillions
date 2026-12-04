import { queryOptions, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { WalletContext } from "../context/wallet";
import { invariant } from "../lib/invariant";
import type { Wallet } from "../lib/wallet/wallet";

export function useWallet(): Wallet {
  const wallet = useContext(WalletContext);
  invariant(wallet, "wallet is not defined");
  return wallet;
}

/**
 * Whether the account's viewing key names no shielded pool — a
 * transparent-only account (a Trezor's): it sends and receives transparently
 * only, and the shielded flows are off for it. The keychain holds the viewing
 * key and reports the pools it has a key for, none for a transparent-only one.
 *
 * `undefined` while the wallet loads: callers that act on the answer wait for
 * it rather than assume either way. A failed load throws to the route's error
 * screen rather than leaving them waiting.
 */
export function useTransparentOnly(): boolean | undefined {
  const wallet = useWallet();
  const { data } = useQuery(
    queryOptions({
      queryKey: ["transparentOnly", wallet.id],
      queryFn: async () => (await wallet.pools()).length === 0,
      staleTime: Infinity,
      throwOnError: true,
    }),
  );
  return data;
}
