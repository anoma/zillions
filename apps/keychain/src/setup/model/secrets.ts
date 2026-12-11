/**
 * Setup secret model: the recovery phrase and its word-count.
 */
import type { AccountSecret } from "../../ipc/contract";

export type MnemonicLength = 12 | 24;

/** Build the wire `AccountSecret` from UI state. */
export const toAccountSecret = (input: {
  mnemonic: string[];
  mnemonicLength: MnemonicLength;
  passphrase: string;
}): AccountSecret => ({
  t: "Mnemonic",
  seedPhrase: input.mnemonic.slice(0, input.mnemonicLength),
  passphrase: input.passphrase,
});
