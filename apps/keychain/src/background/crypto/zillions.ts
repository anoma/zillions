/**
 * Zcash keys from a seed, via `@zillions/zcore`: the account's viewing key
 * and default addresses, the seed fingerprint, the spending-key reveal, and
 * PCZT signing. Offline key math, used by the setup tab and the background.
 */
import initZcore, {
  apply_ledger_signatures,
  claim_pczt,
  combine_pczts,
  derive_account,
  derive_account_from_ufvk,
  derive_transparent,
  fresh_address,
  gap_limits,
  is_pq_pczt,
  link_info,
  open_link_key,
  pczt_keystone_fw_version,
  pczt_ledger_transaction,
  pczt_summary,
  pczt_trezor_transaction,
  pq_payment_pczt,
  pq_pczt_summary,
  pq_sign_pczt,
  proposal_pczt,
  seal_link_key,
  seed_fingerprint,
  sign_pczt,
  spending_keys,
  ufvk_from_transparent_xpub,
  ufvk_pools,
} from "@zillions/zcore";
import type { PcztTransaction } from "@ledgerhq/device-signer-kit-zcash";
import type {
  ClaimLinkProps,
  PcztSummary,
  Pool,
  SendTxProps,
  TxTrees,
} from "@zillions/types";
import { base64ToBytes, bytesToBase64 } from "@zillions/types";
import browser from "webextension-polyfill";

import { getNetwork } from "./network";

let initialized: Promise<unknown> | undefined;

/** Initialize the zcore wasm module. Idempotent; await before any call. */
export const initZillionsSdk = (): Promise<unknown> => {
  // Copied by the `build:publicAssets` hook in wxt.config.ts.
  return (initialized ??= initZcore({
    module_or_path: browser.runtime.getURL("/wasm/zcore_bg.wasm"),
  }));
};

export { getNetwork };

/**
 * Addresses in a row past the last one used that wallets restoring a phrase
 * check, per transparent scope (0 external, 1 internal): upstream
 * zcash_keys' defaults. zcore never counts another scope as the account's.
 */
export const transparentGapLimits = (): Record<number, number> => {
  const { external, internal } = gap_limits() as { external: number; internal: number };
  return { 0: external, 1: internal };
};

/** An account's public side: what the app is given to watch it. */
export type DerivedKeys = {
  /** Encoded UFVK (`uview1…`): a viewing key, not a public key. */
  ufvk: string;
  /** The default address's transparent receiver. */
  transparent?: string;
  /** The default unified address, Orchard + Sapling. */
  unified: string;
};

/** The account at ZIP-32 index `hdIndex` of `seed`. */
export const deriveAccount = async (
  seed: Uint8Array,
  hdIndex: number
): Promise<DerivedKeys> => {
  await initZillionsSdk();
  return derive_account(getNetwork(), seed, hdIndex);
};

/** The account a device's UFVK export names: same keys, no seed. */
export const deriveAccountFromUfvk = async (
  ufvk: string
): Promise<DerivedKeys> => {
  await initZillionsSdk();
  return derive_account_from_ufvk(getNetwork(), ufvk);
};

/**
 * The transparent-only viewing key a Trezor's account xpub names: the
 * extended public key at `m/44'/coin'/account'`, as the device's key export
 * hands it over, encoded as a Revision 2 UFVK with only a P2PKH item
 * (`uvf1…`). The xpub's version bytes name a network but aren't read: the
 * account key is their whole payload, and this call's network decides the
 * encoding.
 */
export const ufvkFromTransparentXpub = async (
  xpub: string
): Promise<string> => {
  await initZillionsSdk();
  return ufvk_from_transparent_xpub(getNetwork(), xpub);
};

/** The shielded pools `ufvk` has a key for — empty for a transparent-only
 * key, which then has no shielded address to show or derive. */
export const ufvkPools = async (ufvk: string): Promise<Pool[]> => {
  await initZillionsSdk();
  return ufvk_pools(getNetwork(), ufvk) as Pool[];
};

/**
 * A new shielded address of the account `ufvk` names, unlinkable to its
 * others. From the viewing key alone: no password, no network.
 */
export const freshAddress = async (ufvk: string): Promise<string> => {
  await initZillionsSdk();
  return fresh_address(getNetwork(), ufvk);
};

/**
 * Compute the ZIP-32 seed fingerprint for a seed as a lowercase hex string.
 * Safe to store publicly — it identifies the seed without revealing it.
 */
export const computeSeedFingerprint = (seed: Uint8Array): string =>
  seed_fingerprint(seed);

/**
 * The fingerprint an account with no seed here (a device account's) is
 * stored and shown to sites with. The app needs 32 bytes to build
 * a PCZT, and a fixed placeholder would tell sites how the keys are held.
 */
export const randomFingerprint = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");

/** What `randomFingerprint` replaced: zeros for a Ledger, "" in older builds. */
export const isPlaceholderFingerprint = (fingerprint: string): boolean =>
  /^(00){32}$|^$/.test(fingerprint);

/** Both encodings of an account's spending secret (see `spendingKeys`). */
export type SpendingKeys = {
  /**
   * The full unified spending key (transparent + Sapling + Orchard), as the
   * librustzcash byte encoding hex. Complete and account-scoped, but
   * non-canonical — not importable by other wallets.
   */
  orchard: string;
  /**
   * The Sapling extended spending key, Bech32 (`secret-extended-key-main1…`).
   * A standard, portable/importable encoding — but Sapling pool ONLY.
   */
  sapling: string;
};

/**
 * Derive both spending-key encodings from `seed` at `hdIndex`. Backs the
 * popup's "Spending Key" reveal, which shows the Sapling and Orchard forms
 * side by side. Account-scoped: does NOT reveal the seed phrase or siblings.
 */
export const spendingKeys = (seed: Uint8Array, hdIndex: number): SpendingKeys =>
  spending_keys(getNetwork(), seed, hdIndex);

/** The address a payment link's key (base64) holds its note at. */
export const linkAddress = (key: string): string =>
  (link_info(getNetwork(), base64ToBytes(key)) as { address: string }).address;

/** A payment link's key (base64) sealed to the seed's account `hdIndex`. */
export const sealLinkKey = (
  key: string,
  seed: Uint8Array,
  hdIndex: number
): string =>
  bytesToBase64(seal_link_key(getNetwork(), seed, hdIndex, base64ToBytes(key)));

const hexToBytes = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

/** A payment link's key, base64, from its seal and `nk` (both hex). */
export const openLinkKey = (
  sealed: string,
  nk: string,
  seed: Uint8Array,
  hdIndex: number
): string =>
  bytesToBase64(
    open_link_key(getNetwork(), seed, hdIndex, hexToBytes(sealed), hexToBytes(nk))
  );

/**
 * Signs every input of `pczt` (base64) that the seed's account `hdIndex`
 * holds, transparent and shielded alike; throws if it holds none.
 */
export const signPczt = (
  pczt: string,
  seed: Uint8Array,
  hdIndex: number
): string => {
  const bytes = base64ToBytes(pczt);
  const sign = is_pq_pczt(bytes) ? pq_sign_pczt : sign_pczt;
  return bytesToBase64(sign(getNetwork(), bytes, seed, hdIndex));
};

/** Whether `pczt` (base64) pays a post-quantum address: a v3 PCZT no device reads yet. */
export const isPqPczt = async (pczt: string): Promise<boolean> => {
  await initZillionsSdk();
  return is_pq_pczt(base64ToBytes(pczt));
};

/**
 * What a PCZT (base64) moves, for the approval screen. Shielded inputs are
 * per-pool totals; each output is `mine` when `ufvk`, the signing account's
 * viewing key, proves it lands back in the account.
 */
export const buildPcztSummary = async (
  pczt: string,
  ufvk: string
): Promise<PcztSummary> => {
  await initZillionsSdk();
  const bytes = base64ToBytes(pczt);
  const summarize = is_pq_pczt(bytes) ? pq_pczt_summary : pczt_summary;
  const summary = summarize(getNetwork(), bytes, ufvk);
  return { ...summary, raw: summary };
};

/**
 * `pczt` (base64) as a Ledger's Zcash app reads it, for the account at
 * ZIP-32 index `hdIndex`. Throws on Sapling, which a Ledger can't sign.
 *
 * Every seed fingerprint goes to the device as zeros, whatever the PCZT
 * names: a Ledger can't report its own, and zeros are what every Ledger
 * account was set up with and signed under before they got a random one.
 */
export const ledgerTransaction = (
  pczt: string,
  hdIndex: number
): PcztTransaction => {
  const tx = pczt_ledger_transaction(
    getNetwork(),
    base64ToBytes(pczt),
    hdIndex
  ) as PcztTransaction;
  const zeros = () => new Uint8Array(32);
  for (const input of tx.transparentInputs) input.derivation.seedFingerprint = zeros();
  for (const output of tx.transparentOutputs) {
    if (output.derivation) output.derivation.seedFingerprint = zeros();
  }
  for (const action of [
    ...(tx.orchardBundle?.actions ?? []),
    ...(tx.ironwoodBundle?.actions ?? []),
  ]) {
    action.seedFingerprint = zeros();
  }
  return tx;
};

/** A transparent input or output's BIP-32 path, hardened as the device takes
 * it, in connect's proto spelling (`address_n`). */
export type TrezorPath = number[];

/** The device's own BIP-44 path names each coin it signs; change names one
 * of its own addresses, the rest pay an outside address. Amounts are plain
 * numbers — zatoshi totals sit far below the safe range. */
export type TrezorSignTransaction = {
  coin: "zec" | "taz";
  version: number;
  versionGroupId: number;
  branchId: number;
  locktime?: number;
  expiry: number;
  inputs: {
    address_n: TrezorPath;
    prev_hash: string;
    prev_index: number;
    amount: number;
    sequence?: number;
    script_type: "SPENDADDRESS";
  }[];
  outputs: {
    address?: string;
    address_n?: TrezorPath;
    amount: number;
    script_type: "PAYTOADDRESS";
  }[];
};

/**
 * `pczt` (base64) as `@trezor/connect-core`'s `signTransaction` takes it, for
 * a transparent-only Trezor account. Throws on shielded pools, which a
 * Trezor can't sign, before the device hears about any of it.
 */
export const trezorTransaction = async (
  pczt: string
): Promise<TrezorSignTransaction> => {
  await initZillionsSdk();
  const tx = pczt_trezor_transaction(getNetwork(), base64ToBytes(pczt)) as
    | {
        inputs: ({ amount: bigint } & Record<string, unknown>)[];
        outputs: ({ amount: bigint } & Record<string, unknown>)[];
      }
    | undefined;
  if (!tx) throw new Error("Unrecognized Trezor transaction");
  // The mapper hands amounts over as BigInts; zatoshi totals sit far below
  // Number's safe range, and connect's validator takes plain numbers.
  const amount = (value: bigint): number => {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("Transaction amount too large");
    }
    return Number(value);
  };
  return {
    ...tx,
    inputs: tx.inputs.map(({ amount: value, ...rest }) => ({
      ...rest,
      amount: amount(value),
    })),
    outputs: tx.outputs.map(({ amount: value, ...rest }) => ({
      ...rest,
      amount: amount(value),
    })),
  } as TrezorSignTransaction;
};

/**
 * A device's signatures over a PCZT, hex, in the order the Ledger signer kit
 * returns them: one per Orchard and per Ironwood spend the PCZT leaves
 * unsigned, one per transparent input (DER, then the sighash type byte).
 * Only the device module and this façade know the shape — over the IPC
 * boundary the signing output travels as an opaque `deviceData` string. A
 * Trezor's `signTransaction` fills the same `transparent` list, so its
 * signatures apply through here too, the shielded ones empty.
 */
export type LedgerSignatures = {
  orchard: string[];
  ironwood: string[];
  transparent: string[];
};

/**
 * A Keystone's firmware version ("13.0.8" — the device displays major minus
 * 10), from the stamp its signed PCZT responses carry. Undefined when the
 * response has no readable stamp: firmware too old to report it.
 */
export const keystoneFwVersion = async (
  pczt: string
): Promise<string | undefined> => {
  await initZillionsSdk();
  return pczt_keystone_fw_version(base64ToBytes(pczt));
};

/**
 * `pczt` (base64) with a device's signatures in; throws if one doesn't sign
 * it. The binding signatures are the app's to add when it extracts.
 */
export const applyDeviceSignatures = (
  pczt: string,
  signatures: LedgerSignatures
): string =>
  bytesToBase64(apply_ledger_signatures(base64ToBytes(pczt), signatures));

/**
 * `pczt1` (base64, what a Keystone scanned back: signatures, but not the
 * proof keys) merged into `pczt0` (the keyring's full copy). Throws if they
 * aren't the same transaction.
 */
export const combinePczts = async (
  pczt0: string,
  pczt1: string
): Promise<string> => {
  await initZillionsSdk();
  return bytesToBase64(
    combine_pczts(base64ToBytes(pczt0), base64ToBytes(pczt1))
  );
};

/** The external index of the transparent address `ufvk`'s account shows, if any. */
export const shownTransparentIndex = async (
  ufvk: string
): Promise<number | undefined> => {
  await initZillionsSdk();
  const derived = derive_account_from_ufvk(getNetwork(), ufvk) as {
    transparent_index?: number;
  };
  return derived.transparent_index ?? undefined;
};

/** `count` transparent addresses of `ufvk`'s account in `scope`, from index `from`. */
export const transparentAddresses = async (
  ufvk: string,
  scope: "external" | "internal",
  from: number,
  count: number
): Promise<string[]> => {
  await initZillionsSdk();
  return derive_transparent(getNetwork(), ufvk, scope, from, count);
};

/** Tree data as zcore reads it, from its base64 crossing. */
const zcoreTrees = (trees: TxTrees) =>
  Object.fromEntries(
    Object.entries(trees).map(([pool, t]) => [
      pool,
      {
        tip: base64ToBytes(t.tip),
        chunks: new Map(t.chunks.map(([id, body]) => [id, base64ToBytes(body)])),
        bucket: t.bucket,
      },
    ])
  );

/**
 * The unsigned PCZT (base64) of the plan `props` carries, from `ufvk`'s
 * account at `hdIndex` of the seed `seedFingerprint` names.
 */
export const buildPczt = async (
  props: SendTxProps,
  ufvk: string,
  seedFingerprint: string,
  hdIndex: number
): Promise<string> => {
  await initZillionsSdk();
  if (props.pq) {
    return bytesToBase64(
      pq_payment_pczt(
        getNetwork(),
        ufvk,
        props.wallet,
        props.pq,
        zcoreTrees(props.trees),
        props.changeIndex
      )
    );
  }
  return bytesToBase64(
    proposal_pczt(
      getNetwork(),
      ufvk,
      seedFingerprint,
      hdIndex,
      props.wallet,
      base64ToBytes(props.proposal),
      zcoreTrees(props.trees),
      props.changeIndex
    )
  );
};

/**
 * A payment link's claim into a fresh address of `ufvk`'s account, signed
 * by the link's key: a PCZT (base64) ready to prove.
 */
export const buildClaimPczt = async (
  props: ClaimLinkProps,
  ufvk: string
): Promise<string> => {
  await initZillionsSdk();
  const network = getNetwork();
  return bytesToBase64(
    claim_pczt(
      network,
      base64ToBytes(props.key),
      props.note,
      BigInt(props.position),
      zcoreTrees(props.trees),
      fresh_address(network, ufvk),
      ufvk,
      props.tip
    )
  );
};
