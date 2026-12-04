import { wholeToScaledBigInt, type Scaled } from "../lib/utils";
import { useGetTokens } from "./useGetTokens";

const ZEC_ASSET_ID = "nep141:zec.omft.near";

/** ZEC's US dollar price from 1Click's token list, while it has one. */
export function useZecUsdPrice(): Scaled | undefined {
  const zec = useGetTokens().data?.find((t) => t.assetId === ZEC_ASSET_ID);
  if (!zec || !Number.isFinite(zec.price) || zec.price <= 0) return undefined;
  return wholeToScaledBigInt(zec.price);
}
