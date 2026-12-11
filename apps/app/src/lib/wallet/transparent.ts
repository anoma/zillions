/**
 * Transparent balance and history: addresses the keychain derives from the
 * viewing key, their activity read from lightwalletd. What a sync learns is kept, so
 * the next one asks only about blocks since, and nothing at an unmoved tip.
 */

import initZcore, { gap_limits, parse_transaction } from "@zillions/zcore";
import { keychain } from "../keychain/keychain";
import { publicActivity } from "./activity";
import { blockSeconds } from "./chain/blockTime";
import {
  fetchAddressTransactions,
  fetchBlock,
  fetchLatestHeight,
  fetchTransaction,
  fetchUtxos,
  type RawTransaction,
  type Utxo,
} from "./chain/lightwalletd";
import { NETWORK } from "./config";

/** Unused addresses in a row that end a chain, from zcore once it's loaded. */
const gapLimits = () => gap_limits() as Record<Scope, number>;

/** Blocks below the tip a reorg can still replace: ZIP 218's rollback floor from NU7. */
export const REORG_DEPTH = 600;

const SCOPES = ["external", "internal"] as const;

type Scope = (typeof SCOPES)[number];

/**
 * Chain time after the last full discovery that the UTXO probe may settle
 * alone: it misses a coin received and spent between two looks (by another
 * wallet on the phrase), so such a coin reaches history this late at most.
 * At 25 s blocks a used wallet's ~30 calls come back every 48 blocks.
 */
const FULL_EVERY_SECONDS = 20 * 60;

/** `GetTaddressTransactions` asked at once per chain: a CDN rate-limits a burst, and retries would come back in step. */
const LOOKUPS_AT_ONCE = 50;

/** Most addresses the keychain gives out per call. */
const ADDRESS_BATCH = 1000;

/** Transparent addresses `from` on, `count` of them, of the shielded account with id `account`. */
async function derive(
  account: string,
  scope: Scope,
  from: number,
  count: number,
) {
  const out: string[] = [];
  for (let at = from; at < from + count; at += ADDRESS_BATCH) {
    out.push(
      ...(await keychain().transparentAddresses({
        account,
        scope,
        from: at,
        count: Math.min(ADDRESS_BATCH, from + count - at),
      })),
    );
  }
  return out;
}

/** A UTXO with where its address sits on the account's chains: what spending it needs. */
export type OwnUtxo = Utxo & { scope: Scope; address_index: number };

let ready: Promise<unknown> | undefined;

/** `parse_transaction`'s result. Txids are in explorer byte order. */
export interface ParsedTx {
  txid: string;
  /** `address` is the sender's, when the input spends a P2PKH coin. */
  inputs: { txid: string; index: number; address?: string }[];
  outputs: { index: number; value: number; address?: string }[];
  /** What leaves the shielded pools, net: the fee is this plus the inputs' value less the outputs'. */
  value_balance: number;
  /** 0 for none. */
  expiry_height: number;
}

export interface TransparentCache {
  tip: number;
  /** Heights up to here are past any reorg; the ones above are fetched again. */
  final: number;
  /** Per chain: the highest address index used, and how many were checked. */
  chains: Record<Scope, { lastUsed: number; checked: number }>;
  txs: (ParsedTx & { height: number })[];
  utxos: Utxo[];
  /** Internal addresses paid by transactions not yet seen mined, until they expire. */
  reserved?: { index: number; expiryHeight: number }[];
}

const emptyCache = (): TransparentCache => ({
  tip: 0,
  final: 0,
  chains: {
    external: { lastUsed: -1, checked: 0 },
    internal: { lastUsed: -1, checked: 0 },
  },
  txs: [],
  utxos: [],
});

/** One transaction's effect on the wallet's transparent funds. */
export interface TransparentTx {
  txid: string;
  height: number;
  /** Paid to our addresses. */
  received: bigint;
  /** Of `received`, what our receiving (external) addresses got: not change. */
  receiving: bigint;
  /** Our earlier outputs this transaction spent. */
  spent: bigint;
  /** Where they went: ours if paid to us, else the outside address it paid. */
  to?: string;
  /** It spent no transparent coin: its funds came from a shielded pool. */
  shielded?: true;
}

/**
 * One chain's activity up to `tip`, at least through address `reach`, until
 * its gap limit of addresses in a row show none; addresses already checked
 * are asked only about blocks above `final`. Every window the chain already
 * needs is asked together, `LOOKUPS_AT_ONCE` at a time; later ones only
 * while use turns up near the end.
 */
async function discover(
  account: string,
  scope: Scope,
  tip: number,
  final: number,
  known: TransparentCache["chains"][Scope],
  reach: number,
) {
  const txs: RawTransaction[] = [];
  let { lastUsed } = known;
  const gap = gapLimits()[scope];
  let from = 0;
  while (from <= Math.max(lastUsed + gap, reach)) {
    const to = (Math.floor(Math.max(lastUsed + gap, reach) / gap) + 1) * gap;
    const batch = await derive(account, scope, from, to - from);
    const activity: RawTransaction[][] = [];
    for (let at = 0; at < batch.length; at += LOOKUPS_AT_ONCE) {
      activity.push(
        ...(await Promise.all(
          batch
            .slice(at, at + LOOKUPS_AT_ONCE)
            .map((address, i) =>
              fetchAddressTransactions(
                address,
                from + at + i < known.checked ? final + 1 : 1,
                tip,
              ),
            ),
        )),
      );
    }
    activity.forEach((found, i) => {
      if (!found.length) return;
      lastUsed = Math.max(lastUsed, from + i);
      txs.push(...found);
    });
    from = to;
  }
  return { txs, chain: { lastUsed, checked: from } };
}

/** Our view of the transparent side: coins, transactions and addresses. */
export type TransparentView = Awaited<ReturnType<typeof transparentState>>;

/**
 * Brings `stored` up to `tip`; `shown` is the external index of the address
 * the account shows, and `spending` whether a transparent spend of ours is
 * pending. The new cache carries no reserved addresses:
 * an unshield may reserve one meanwhile, so `keepReserved` merges them in
 * from whatever is stored once this lands.
 */
export async function syncTransparent(
  stored: TransparentCache | undefined,
  account: string,
  tip: number,
  shown: number,
  spending = false,
) {
  await (ready ??= initZcore());
  const cache = stored ?? emptyCache();

  const moved = tip !== cache.tip;
  let { chains, final, txs, utxos } = cache;
  let mine = await ownAddresses(account, chains);
  if (moved) {
    // Only a full discovery moves `final`, to its tip less REORG_DEPTH.
    const lastFull = cache.final + REORG_DEPTH;
    const full =
      !stored ||
      spending ||
      !!cache.reserved?.length ||
      shown >= chains.external.checked ||
      tip < cache.tip ||
      tip - lastFull > FULL_EVERY_SECONDS / blockSeconds();
    // Every checked address, which covers each chain's next gap window.
    const probed = full ? undefined : await fetchUtxos([...mine.keys()]);
    // The server's UTXOs can be newer than the tip discovery asked up to:
    // a coin without its transaction in history is still to be discovered.
    const known = new Set(cache.txs.map((tx) => tx.txid));
    if (
      probed &&
      sameUtxos(probed, cache.utxos) &&
      probed.every((utxo) => known.has(utxo.txid))
    ) {
      // Nothing received or spent. `final` stays: transactions above it
      // weren't asked again, so only a discovery may call them past a reorg.
      utxos = probed;
    } else {
      // Above `final` a reorg may have replaced them: they're fetched again.
      const kept = cache.txs.filter((tx) => tx.height <= cache.final);
      // A transaction touching two of our addresses arrives once for each.
      const parsed = new Map(kept.map((tx) => [tx.txid, tx]));
      // The address wallets show can sit past the first gap limit.
      const found = await Promise.all(
        SCOPES.map((scope) =>
          discover(
            account,
            scope,
            tip,
            cache.final,
            cache.chains[scope],
            scope === "external" ? shown : 0,
          ),
        ),
      );
      for (const raw of found.flatMap(({ txs }) => txs)) {
        const tx: ParsedTx = parse_transaction(NETWORK, raw.height, raw.data);
        parsed.set(tx.txid, { ...tx, height: raw.height });
      }
      chains = { external: found[0].chain, internal: found[1].chain };
      txs = [...parsed.values()];
      final = tip - REORG_DEPTH;
      const asked = new Set(probed ? mine.keys() : []);
      mine = await ownAddresses(account, chains);
      utxos = [
        ...(probed ?? []),
        ...(await fetchUtxos([...mine.keys()].filter((a) => !asked.has(a)))),
      ];
    }
  }
  const state = transparentState(mine, txs, utxos);

  const synced: TransparentCache = { tip, final, chains, txs, utxos };
  return { cache: synced, view: state };
}

/** Whether two UTXO lists hold the same coins, at the same heights. */
const sameUtxos = (a: Utxo[], b: Utxo[]) => {
  const key = (u: Utxo) => `${u.txid}:${u.index}:${u.value}:${u.height}`;
  const seen = new Set(b.map(key));
  return a.length === b.length && a.every((u) => seen.has(key(u)));
};

/** `reserved` less the addresses `cache` shows used and the transactions expired by its tip. */
export const keepReserved = (
  reserved: TransparentCache["reserved"],
  cache: TransparentCache,
) =>
  // Expiry 0 means the transaction never expires.
  reserved?.filter(
    (r) =>
      r.index > cache.chains.internal.lastUsed &&
      (r.expiryHeight === 0 || r.expiryHeight > cache.tip),
  );

/** The transparent side as `cache` left it, without asking the chain: what shows before a sync answers. */
export async function cachedTransparent(
  cache: TransparentCache,
  account: string,
) {
  await (ready ??= initZcore());
  return transparentState(
    await ownAddresses(account, cache.chains),
    cache.txs,
    cache.utxos,
  );
}

/** Every address of ours checked, used or not. */
const ownAddresses = async (
  account: string,
  chains: TransparentCache["chains"],
) =>
  new Map(
    (
      await Promise.all(
        SCOPES.map(async (scope) =>
          (await derive(account, scope, 0, chains[scope].checked)).map(
            (address, address_index) =>
              [address, { scope, address_index }] as const,
          ),
        ),
      )
    ).flat(),
  );

/** Our coins, each transaction's effect on our transparent funds, and our addresses. */
function transparentState(
  mine: Awaited<ReturnType<typeof ownAddresses>>,
  parsed: TransparentCache["txs"],
  utxos: Utxo[],
): {
  utxos: OwnUtxo[];
  txs: TransparentTx[];
  addresses: Set<string>;
} {
  // Each of our outputs, so the input that later spends it can be priced
  // and placed: an input names only the output it consumes.
  const ours = new Map<string, { value: bigint; address: string }>();
  for (const tx of parsed) {
    for (const out of tx.outputs) {
      if (out.address && mine.has(out.address)) {
        ours.set(`${tx.txid}:${out.index}`, {
          value: BigInt(out.value),
          address: out.address,
        });
      }
    }
  }

  const txs = parsed.map(({ txid, height, inputs, outputs }) => {
    const received = outputs.flatMap((out) => {
      const own = ours.get(`${txid}:${out.index}`);
      return own ? [own] : [];
    });
    const spent = inputs.flatMap((input) => {
      const own = ours.get(`${input.txid}:${input.index}`);
      return own ? [own] : [];
    });
    const paid = outputs.find((out) => out.address && !mine.has(out.address));
    return {
      txid,
      height,
      received: received.reduce((sum, own) => sum + own.value, 0n),
      receiving: received
        .filter((own) => mine.get(own.address)?.scope === "external")
        .reduce((sum, own) => sum + own.value, 0n),
      spent: spent.reduce((sum, own) => sum + own.value, 0n),
      // Only a payer names an outside recipient; paid to us, it's our address.
      to: spent.length
        ? (paid?.address ?? received[0]?.address)
        : received[0]?.address,
      ...(inputs.length ? {} : { shielded: true as const }),
    };
  });
  return {
    utxos: utxos.map((utxo) => ({ ...utxo, ...mine.get(utxo.address)! })),
    txs,
    addresses: new Set(mine.keys()),
  };
}

/**
 * The next internal address, for an unshield or transparent change: the first
 * neither used nor held by a pending transaction. Null before the first sync,
 * or while pending ones fill the gap limit: going past it would hide funds
 * from other wallets restoring the phrase.
 */
export async function nextInternalAddress(
  cache: TransparentCache | undefined,
  account: string,
) {
  if (!cache) return null;
  const { lastUsed } = cache.chains.internal;
  const held = new Set(cache.reserved?.map((r) => r.index));
  await (ready ??= initZcore());
  for (
    let index = lastUsed + 1;
    index <= lastUsed + gapLimits().internal;
    index++
  ) {
    if (held.has(index)) continue;
    const [address] = await derive(account, "internal", index, 1);
    return { index, address };
  }
  return null;
}

/** Holds internal address `index` for a transaction paying it, until it's mined or expires. */
export const reserveInternalAddress = (
  cache: TransparentCache = emptyCache(),
  index: number,
  expiryHeight: number,
): TransparentCache => ({
  ...cache,
  reserved: [...(cache.reserved ?? []), { index, expiryHeight }],
});

/** A transaction as anyone sees it, looked up by its txid: the server learns this viewer asked. */
export async function lookupTransaction(txid: string) {
  const [raw, tip] = await Promise.all([
    fetchTransaction(txid),
    fetchLatestHeight(),
  ]);
  await (ready ??= initZcore());
  // One in the mempool is read under the rules of the block it would join.
  const tx: ParsedTx = parse_transaction(
    NETWORK,
    raw.height || tip + 1,
    raw.data,
  );
  const time = raw.height ? (await fetchBlock(raw.height)).time : undefined;
  return publicActivity(tx, raw.height, time);
}
