import type { Party } from "../lib/wallet/types";
import { useAddressKind } from "./useAddresses";

/** The pool `party` is in: its own for a pool, its address's kind for an address (undefined until known). */
export function usePartyPool(party: Party) {
  const address = "address" in party ? party.address : undefined;
  const kind = useAddressKind(address);
  if ("pool" in party) return party.pool;
  return kind === "pq" ? "transparent" : kind;
}
