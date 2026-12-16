/**
 * What a PCZT summary adds up to: per-pool outputs, payments versus the
 * account's own change, and the amount the approval leads with.
 */
import type {
  PcztShieldedIo,
  PcztSummary,
  PcztTransparentIo,
} from "@zillions/types";

import type { DeviceKind } from "../../ipc/contract";

export type PcztIo = PcztTransparentIo | PcztShieldedIo;

export const outputPools = (summary: PcztSummary) =>
  [
    { pool: "Transparent", outputs: summary.transparentOutputs },
    { pool: "Sapling", outputs: summary.saplingOutputs },
    { pool: "Orchard", outputs: summary.orchardOutputs },
    { pool: "Ironwood", outputs: summary.ironwoodOutputs },
  ] as const;

export const poolFlows = (summary: PcztSummary) =>
  [
    {
      title: "Transparent",
      inputs: summary.transparentInputs,
      outputs: summary.transparentOutputs,
    },
    {
      title: "Sapling",
      inputs: summary.saplingInputs,
      outputs: summary.saplingOutputs,
    },
    {
      title: "Orchard",
      inputs: summary.orchardInputs,
      outputs: summary.orchardOutputs,
    },
    {
      title: "Ironwood",
      inputs: summary.ironwoodInputs,
      outputs: summary.ironwoodOutputs,
    },
  ] as const;

export const total = (ios: PcztIo[]): bigint =>
  ios.reduce((sum, io) => sum + BigInt(io.value ?? 0), 0n);

/** Outputs the account's viewing key doesn't prove are its own. */
export const payments = (summary: PcztSummary): PcztIo[] =>
  outputPools(summary).flatMap(({ outputs }) =>
    outputs.filter((o) => !o.mine)
  );

/** What each pool receives, for pools that receive anything. */
export const keptByPool = (summary: PcztSummary) =>
  outputPools(summary)
    .map(({ pool, outputs }) => ({ pool, value: total(outputs) }))
    .filter(({ value }) => value > 0n);

/** What an unshield makes transparent, or 0 when the transaction isn't one. */
export const unshielded = (summary: PcztSummary): bigint =>
  payments(summary).length === 0 && summary.transparentInputs.length === 0 ?
    total(summary.transparentOutputs)
  : 0n;

/** The amount paid out, else what an unshield makes transparent, else the amount moved within the wallet. */
export const transferAmount = (summary: PcztSummary): bigint => {
  const paid = payments(summary);
  if (paid.length > 0) return total(paid);
  return (
    unshielded(summary) ||
    total(outputPools(summary).flatMap(({ outputs }) => outputs))
  );
};

/** Funded with a payment link, so its claimer receives exactly the link's amount. */
export const CLAIM_FEE = 10_000n;

// ZIP 317 charges 5_000 zatoshi per logical action, so honest fees stay far below this.
export const HIGH_FEE_ZATOSHI = 1_000_000n;

/** The fee is whatever the PCZT's creator leaves between inputs and outputs. */
export const isHighFee = (summary: PcztSummary): boolean =>
  BigInt(summary.fee) > HIGH_FEE_ZATOSHI;

const NU8_BRANCH_ID = 0x42e13092;

/** Devices whose firmware may predate NU8: the Keychain can't tell before signing. */
const BEFORE_NU8: Partial<Record<DeviceKind, string>> = {
  keystone: "Keystone",
};

/** The device's name when its firmware may not sign this transaction. */
export const deviceBehind = (
  summary: PcztSummary,
  device: DeviceKind | undefined
): string | undefined =>
  summary.branchId === NU8_BRANCH_ID && device ? BEFORE_NU8[device] : undefined;

export const flowCount = (summary: PcztSummary): number =>
  poolFlows(summary).reduce(
    (count, { inputs, outputs }) => count + inputs.length + outputs.length,
    0
  );

export const isEmpty = (summary: PcztSummary): boolean =>
  flowCount(summary) === 0;

export const summaryAsText = (summary: PcztSummary): string =>
  JSON.stringify(summary.raw, null, 2);
