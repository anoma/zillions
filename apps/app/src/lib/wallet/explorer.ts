import { NETWORK } from "./config";

/** Where this build's network serves a transaction, by explorer byte order txid. */
export const explorerUrl = (txid: string) =>
  `https://${NETWORK === "test" ? "testnet." : ""}zecblock.com/tx/${txid}`;
