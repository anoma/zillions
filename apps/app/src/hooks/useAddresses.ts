import { queryOptions, useQuery } from "@tanstack/react-query";
import initZcore, { address_kind, transparent_receiver } from "@zillions/zcore";
import { useEffect, useState } from "react";
import { keychain } from "../lib/keychain/keychain";
import { NETWORK } from "../lib/wallet/config";
import type { Wallet } from "../lib/wallet/wallet";
import { useAccount } from "./useAccount";
import { useInvalidateOnSync } from "./useInvalidateOnSync";
import { useTransparentOnly, useWallet } from "./useWallet";

/** A new shielded address per mount of the caller and per change of `round`; undefined while it's made. */
export function useFreshAddress(round = 0) {
  const account = useAccount().shielded.id;
  const transparentOnly = useTransparentOnly();
  const [fresh, setFresh] = useState<{ account: string; address: string }>();

  useEffect(() => {
    // A transparent-only account (a Trezor's) names no shielded address to
    // ask for: the keychain's would throw. While the answer is pending,
    // there's no address to show yet either.
    if (transparentOnly !== false) return;
    let live = true;
    keychain()
      .freshAddress(account)
      .then((address) => {
        if (live) setFresh({ account, address });
      })
      .catch((err) => console.error("[address] no fresh address", err));
    return () => {
      live = false;
    };
  }, [account, round, transparentOnly]);

  // Never the previous account's address while the new one is made.
  return fresh?.account === account ? fresh?.address : undefined;
}

function addressKind(address: string | undefined) {
  return queryOptions({
    queryKey: ["addressKind", NETWORK, address],
    enabled: !!address,
    staleTime: Infinity,
    queryFn: async () => {
      await initZcore();
      return (address_kind(NETWORK, address!) ?? null) as
        "shielded" | "transparent" | "pq" | null;
    },
  });
}

/**
 * Where a payment to `address` lands, as zcore reads it: `"shielded"`,
 * `"transparent"`, `"pq"` for a post-quantum transparent one, or null when
 * it isn't a valid address on this network.
 * Undefined while that's worked out or with no address.
 */
export const useAddressKind = (address: string | undefined) =>
  useQuery(addressKind(address)).data;

function transparentReceiver(address: string | undefined) {
  return queryOptions({
    queryKey: ["transparentReceiver", NETWORK, address],
    enabled: !!address,
    staleTime: Infinity,
    queryFn: async () => {
      await initZcore();
      return transparent_receiver(NETWORK, address!);
    },
  });
}

/**
 * Whether `address` is a unified one carrying a transparent receiver to pay
 * instead of the shielded ones zcore plans by default. False while that's
 * worked out, with no address, or for any other kind.
 */
export const useTransparentReceiver = (address: string | undefined) =>
  useQuery(transparentReceiver(address)).data;

export function internalAddress(wallet: Wallet) {
  return queryOptions({
    queryKey: ["internalAddress", wallet.id],
    queryFn: () => wallet.internalAddress(),
  });
}

/** `{ index, address }` of the next internal address; see `nextInternalAddress` for when it's null. */
export function useInternalAddress() {
  const options = internalAddress(useWallet());
  useInvalidateOnSync(options);
  return useQuery(options);
}
