import type { TransactionDetails } from "@defuse-protocol/one-click-sdk-typescript";
import { GetExecutionStatusResponse } from "@defuse-protocol/one-click-sdk-typescript";
import type { AccountInfo, ProvedTx } from "@zillions/keychain-types";
import initZcore, { parse_transaction } from "@zillions/zcore";
import { invariant } from "../invariant";
import { keychain } from "../keychain/keychain";
import { OneClickProxy } from "../oneClick";
import { isSwapAt } from "../swap";
import { dedupe, singleton } from "../utils";
import { snapshotNotes } from "../voting";
import {
  activityHeights,
  authoredTxs,
  buildActivity,
  txidsToRead,
} from "./activity";
import { balances, spendable, walletData } from "./balance";
import { fetchTreeSizes, indexedHeight, type TreeSizes } from "./chain/indexer";
import {
  fetchBlock,
  fetchLatestHeight,
  fetchTransaction,
} from "./chain/lightwalletd";
import { broadcastTransaction, type ProveStage } from "./chain/submit";
import { NETWORK } from "./config";
import {
  nextStep,
  spareNotes,
  startMigration,
  stepSent,
  stepsExpired,
  type Migration,
} from "./migration";
import {
  confirmedAt,
  pendingActivity,
  prunePending,
  REQUIRED_CONFIRMATIONS,
  tipCheckMs,
  withExpired,
} from "./pending";
import {
  maxSend,
  planMigration,
  planPreparation,
  planSend,
  preparationTx,
  sendTx,
  shieldTx,
  spendableNow,
  type MigrationPlan,
  type SendRequest,
  type Source,
} from "./send";
import { chunkChannel, CORES } from "./shielded/crawl";
import {
  backgroundPhase,
  progressOf,
  type SyncPhase,
  type SyncProgress,
} from "./shielded/phases";
import {
  crawlHistory,
  crawlRecent,
  recoverSends,
  type ShieldedRun,
} from "./shielded/sync";
import { emptyState, loadState, saveState, storageKey } from "./store";
import {
  cachedTransparent,
  keepReserved,
  nextInternalAddress,
  REORG_DEPTH,
  reserveInternalAddress,
  syncTransparent,
  type ParsedTx,
  type TransparentView,
} from "./transparent";
import type {
  Activity,
  Note,
  PendingActivity,
  SentOutput,
  StoredSwap,
  WalletState,
} from "./types";

export type SyncEventListener = (e: SyncProgress) => void;

/** Every phase on every core, hidden tab or not. */
const FRY = import.meta.env.VITE_ALLOW_CPU_TO_FRY === "true";

/** How long after a sync ends, however it ends, the next one starts by itself. */
const RESYNC_MS = 60_000;

/** Whether the browser asks to save data (Chromium only). */
const saveData = () =>
  (navigator as { connection?: { saveData?: boolean } }).connection
    ?.saveData === true;

/** Statuses a swap never leaves: once seen, 1Click needn't be asked again. */
const FINAL_SWAP_STATUSES = new Set<GetExecutionStatusResponse.status>([
  GetExecutionStatusResponse.status.SUCCESS,
  GetExecutionStatusResponse.status.REFUNDED,
  GetExecutionStatusResponse.status.FAILED,
]);

/**
 * A swap's status as history shows it, the deposit address (and memo, where
 * the address is shared) it was recorded under, the way it goes, and the
 * number of times it's been queried.
 */
export type SwapStatus = GetExecutionStatusResponse & {
  depositAddress: string;
  depositMemo?: string;
  outbound: boolean;
  queries: number;
};

/** How long 1Click gets to answer for one swap before it's asked again later. */
const SWAP_STATUS_TIMEOUT_MS = 10_000;

/** Maximum number of status queries that can be done for a quote. */
const MAX_STATUS_QUERIES = 360;

/**
 * 1Click's status for the swap at `depositAddress` (and `depositMemo`, where
 * the address is shared), asked for with its `accessToken`, and cancelled if
 * it's slow.
 */
async function askSwapStatus(
  depositAddress: string,
  accessToken: string,
  depositMemo?: string,
) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), SWAP_STATUS_TIMEOUT_MS);
  try {
    return await OneClickProxy.getExecutionStatus(
      depositAddress,
      accessToken,
      depositMemo,
      abort.signal,
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Check whether to continue tracking swap or not. */
function isUnfinishedSwap(swap: StoredSwap): boolean {
  // Only do something if we have not exhausted our queries
  return (
    (swap.queries ?? 0) < MAX_STATUS_QUERIES &&
    // And we still don't have a status
    (!swap.status ||
      // Or we have a status but it's not in a terminal state
      !FINAL_SWAP_STATUSES.has(swap.status.status))
  );
}

/** Check whether a given status is tracked. */
export function isStatusTracked(swap: SwapStatus): boolean {
  // Status is valid if it's still being updated
  return (
    swap.queries < MAX_STATUS_QUERIES ||
    // Or if it has entered a terminal state
    FINAL_SWAP_STATUSES.has(swap.status)
  );
}

/**
 * `status` as history shows it: with the origin-chain hashes this wallet
 * recorded (its own send, before 1Click sees it) added once each. A new
 * object, so a stored status is never changed by reading it.
 */
function withLocalHashes(
  status: GetExecutionStatusResponse,
  {
    depositAddress,
    depositMemo,
    originChainTxHashes: local,
    outbound,
    queries = 0,
  }: StoredSwap,
): SwapStatus {
  const reported = status.swapDetails?.originChainTxHashes ?? [];
  const known = new Set(reported.map(({ hash }) => hash));
  return {
    ...status,
    swapDetails: {
      ...status.swapDetails,
      originChainTxHashes: [
        ...reported,
        ...local.filter(({ hash }) => !known.has(hash)),
      ],
    },
    depositAddress,
    ...(depositMemo !== undefined && { depositMemo }),
    outbound,
    queries,
  };
}

/** One account's wallet: its state, kept in storage and brought up to date by `sync`, and what the app reads and sends with. */
export class Wallet {
  /** The shielded account's keychain id: the keychain holds its viewing key. */
  readonly id: string;
  /** Block height below which nothing is crawled. Absent means full history. */
  readonly #birthday?: number;
  /** What the keychain tells of the account; read when storage is. */
  #info?: AccountInfo;

  #state: WalletState;
  #key?: CryptoKey;
  /** The chain tip, once this session's sync asks for it. */
  #tip?: number;
  /**
   * The height the last sync saw everything pending to: both sides read that
   * far and no spend check failed. Only past it is a transaction expired.
   */
  #checked?: number;
  /** The transparent side as stored, then as this session's sync finds it. */
  #transparent?: TransparentView;
  /** Whether this session's transparent sync landed: coins are planned only then. */
  #transparentSynced = false;
  /** Note and sent-output ids held, so a re-read chunk can't double them. */
  #applied = new Set<string>();
  #syncProgressListeners = new Set<SyncEventListener>();
  #abort = new AbortController();
  /** Saves are chained so two overlapping writes can't reorder the sync tip. */
  #saving: Promise<unknown> = Promise.resolve();
  /** Whether the state changed since the last save began. */
  #dirty = false;
  /** Block lookups for what chunks found, chained so none overlap. */
  #placing: Promise<unknown> = Promise.resolve();
  /** Heights whose block was fetched this sync. */
  #freshBlocks = new Set<number>();
  #progress: SyncProgress = { phase: "catch-up" };
  /** History, running in the background after a sync. */
  #history?: {
    phase: "history" | "spam";
    abort: AbortController;
    done: Promise<boolean>;
  };
  /** Whether history may download: not when the browser saves data, unless asked. */
  #historyAllowed = !saveData();
  #speedUp = false;
  /** The tree sizes the last sync read to; history reads to them too. */
  #sizes?: TreeSizes;
  #recentRunning = false;
  #resync?: ReturnType<typeof setTimeout>;
  /** Tip checks since the last sync ended. */
  #checks = 0;

  constructor(options: { id: string; birthday?: number }) {
    this.id = options.id;
    this.#birthday = options.birthday;
    this.#state = emptyState(this.id);
    this.#seed();
  }

  free = () => {
    clearTimeout(this.#resync);
    this.#abort.abort();
    this.#syncProgressListeners.clear();
  };

  #seed = singleton(async () => {
    this.#info = await keychain().accountInfo(this.id);
    this.#key = await storageKey(this.#info.storageKey);
    const stored = await loadState(this.id, this.#key);
    if (stored) this.#state = stored;
    const { notes, sent, transparent } = this.#state;
    if (transparent) {
      this.#transparent = await cachedTransparent(transparent, this.id);
    }
    for (const { id } of [...notes, ...sent]) this.#applied.add(id);
  });

  subscribeSyncProgress = (listener: SyncEventListener) => {
    this.#syncProgressListeners.add(listener);
    return () => {
      this.#syncProgressListeners.delete(listener);
    };
  };

  #emitProgress = () => {
    const progress = {
      ...this.#progress,
      spedUp: this.#speedUp,
      fry: FRY,
      syncing: this.#recentRunning,
    };
    this.#syncProgressListeners.forEach((listener) => listener(progress));
  };

  #announce = (progress: SyncProgress) => {
    this.#progress = progress;
    this.#emitProgress();
  };

  #workersLogged = "";

  #workers = (phase: SyncPhase) => {
    const [count, why]: [number, string] = FRY
      ? [CORES, "VITE_ALLOW_CPU_TO_FRY"]
      : globalThis.document?.hidden
        ? [1, "tab hidden"]
        : phase !== "history" && phase !== "spam"
          ? [CORES, "full power"]
          : this.#speedUp
            ? [CORES, "sped up"]
            : [2, "background"];
    const line = `${phase}: ${count} workers (${why})`;
    if (line !== this.#workersLogged) {
      console.log(`[sync] ${line}`);
      this.#workersLogged = line;
    }
    return count;
  };

  #newRun = (tip: number, signal: AbortSignal): ShieldedRun => ({
    key: { account: this.id },
    pools: this.#info?.pools ?? [],
    // An import's 0 means none: the whole history.
    birthday: this.#birthday || undefined,
    state: this.#state,
    tip,
    workers: this.#workers,
    applied: this.#applied,
    lookups: chunkChannel(signal),
    signal,
    onFound: () => {
      this.#placing = this.#placing.then(() =>
        this.#fetchBlocks().catch((err) =>
          console.error("[sync] block lookup failed", err),
        ),
      );
    },
    onAdvance: (progress) => {
      this.#save();
      this.#announce(progress);
    },
  });

  /**
   * Brings the wallet up to the chain tip: new chunks, and setup until it's
   * done. History then goes on in the background. A call while one runs
   * shares it, and pauses history meanwhile. It runs again by itself once a
   * new block is mined, or a minute after it ends, once nothing runs in the
   * background.
   */
  sync = dedupe(async () => {
    clearTimeout(this.#resync);
    this.#resync = undefined;
    try {
      await this.#syncRecent();
    } catch (err) {
      // `syncing` is false by now: says the run stopped short.
      this.#emitProgress();
      throw err;
    } finally {
      // Counted from the end, so a slow sync never queues another.
      this.#checks = 0;
      if (!this.#abort.signal.aborted) {
        this.#resync = setTimeout(this.#resyncTick, tipCheckMs());
      }
    }
  });

  /** The timed sync, held back while history or the spam era runs: a sync would pause it. */
  #resyncTick = async () => {
    const timer = this.#resync;
    this.#checks++;
    // A new block for something pending syncs even while history runs: it pauses for it.
    const waiting = this.#waiting();
    const due =
      (!this.#history || waiting) &&
      ((!this.#history && this.#checks * tipCheckMs() >= RESYNC_MS) ||
        (await fetchLatestHeight().catch(() => 0)) > (this.#tip ?? Infinity));
    // A sync started meanwhile schedules the next tick itself.
    if (this.#resync !== timer || this.#abort.signal.aborted) return;
    if (due && !this.#history) return this.resync();
    if (due && waiting)
      return void this.sync().catch((e) => console.error("[sync] failed", e));
    this.#resync = setTimeout(this.#resyncTick, tipCheckMs());
  };

  /** Whether something is pending: unmined, or mined with too few confirmations. */
  #waiting = () => {
    const tip = this.#tip;
    return (
      this.#state.pending.length > 0 ||
      (tip !== undefined &&
        [...this.#state.blocks.keys()].some(
          (height) => tip - height + 1 < REQUIRED_CONFIRMATIONS,
        ))
    );
  };

  /** A sync that, like the timed one, skips while history or the spam era runs. */
  resync = () => {
    if (this.#history) return;
    this.sync().catch((e) => console.error("[sync] failed", e));
  };

  #syncRecent = async () => {
    const startTime = Date.now();
    await this.#seed();
    // Raised first: a background run ending meanwhile must not start the next.
    this.#recentRunning = true;
    await this.#stopHistory();
    this.#emitProgress();

    this.#placing = Promise.resolve();
    this.#freshBlocks.clear();
    this.#checked = undefined;
    let transparent: Promise<boolean> = Promise.resolve(false);
    let run: ShieldedRun | undefined;
    let sizes: TreeSizes | undefined;
    // History's blocks are looked up whatever becomes of the crawl: what it
    // did find, and the transparent side, still deserve their txids and times.
    try {
      await initZcore();
      const tip = (this.#tip = await fetchLatestHeight());
      transparent = this.#syncTransparent(tip);
      sizes = await fetchTreeSizes();
      // Read before the spend checks: the indexer trails the tip, and they
      // see only as far as it has read.
      const indexed = this.#state.pending.length
        ? await indexedHeight(sizes).catch((err) => {
            console.warn("[sync] indexed height unknown", err);
            return undefined;
          })
        : undefined;
      run = this.#newRun(tip, this.#abort.signal);
      const spendsChecked = await crawlRecent(run, sizes, this.#sizes);
      if (indexed !== undefined && spendsChecked && (await transparent)) {
        this.#checked = Math.min(tip, indexed);
      }
    } finally {
      await transparent;
      await this.#finish(run, sizes);
      this.#recentRunning = false;
      console.log(
        `[sync] sync took ${((Date.now() - startTime) / 1000).toFixed(1)} s`,
      );
    }
    this.#sizes = sizes;
    this.#startHistory();
  };

  /** What a run leaves to do once its crawl ends, however it ends. */
  #finish = async (run?: ShieldedRun, sizes?: TreeSizes) => {
    const state = this.#state;
    await this.#placing;
    await this.#fetchBlocks();
    if (run && sizes) {
      await recoverSends(run, sizes, this.#authoredTxs()).catch((err) =>
        console.error("[sync] sends lookup failed", err),
      );
    }
    run?.lookups.terminate();
    const mined = new Set(this.#transparent?.txs.map((tx) => tx.txid));
    const { pending, expired } = prunePending(state.pending, {
      spent: new Set(
        state.notes
          .filter((n) => n.spend.status === "spent")
          .map((n) => n.nf_mine),
      ),
      mined,
      tip: this.#checked,
    });
    state.pending = pending;
    if (state.migration) stepsExpired(state.migration, expired);
    // One seen mined after all, late, is history's like any other.
    for (const block of state.blocks.values()) {
      for (const txid of block.txids.values()) mined.add(txid);
    }
    state.expired = [
      ...(state.expired ?? []),
      ...expired.flatMap(({ txid, receipt }) =>
        receipt ? [{ txid, receipt }] : [],
      ),
    ].filter((e) => !mined.has(e.txid));
    this.#save();
    this.#emitProgress();
    await this.#saving;
  };

  /** Starts history or the spam era in the background, or says why neither runs. */
  #startHistory = () => {
    const { scan } = this.#state;
    const tip = this.#tip;
    const sizes = this.#sizes;
    if (!scan.setupDone || this.#history || !sizes || tip === undefined) return;
    if (this.#abort.signal.aborted || this.#recentRunning) return;
    const phase = backgroundPhase(scan, tip, this.#historyAllowed);
    if (phase !== "history" && phase !== "spam") {
      console.log(`[sync] background: ${phase}`);
      return this.#announce({ ...progressOf(scan, "spam", tip), phase });
    }

    const abort = new AbortController();
    const signal = AbortSignal.any([this.#abort.signal, abort.signal]);
    const run = this.#newRun(tip, signal);
    const startTime = Date.now();
    const done = crawlHistory(run, sizes, phase)
      .catch((err) => {
        console.error(`[sync] ${phase} failed`, err);
        return false;
      })
      .then(async (complete) => {
        await this.#finish(run, sizes);
        console.log(
          `[sync] ${phase} ${complete ? "done" : "stopped"} after ${((Date.now() - startTime) / 1000).toFixed(1)} s`,
        );
        return complete;
      })
      .finally(() => {
        if (this.#history?.done === done) this.#history = undefined;
      });
    this.#history = { phase, abort, done };
    // History done: on to the spam era, or why it waits.
    done.then((complete) => complete && this.#startHistory());
  };

  #stopHistory = async () => {
    this.#history?.abort.abort();
    await this.#history?.done;
    this.#history = undefined;
  };

  /**
   * Records a swap for history to follow, with the access token its quote
   * came with; once per deposit address and memo. `depositMemo` is the
   * quote's, for chains that share a deposit address.
   */
  pushSwap = async (
    depositAddress: string,
    accessToken: string,
    outbound: boolean,
    originChainTxHashes: TransactionDetails[],
    depositMemo?: string,
  ) => {
    // Stored swaps load with the rest of the state; one pushed before then
    // would be dropped when the stored state replaces it.
    await this.#seed();
    const swaps = (this.#state.swaps ??= []);
    // A deposit address and memo are one swap: confirming its quote again
    // (after Back, or a double click) keeps the one entry, adding any hashes
    // it lacked. Swaps sharing an address differ by memo.
    const known = swaps.find((swap) =>
      isSwapAt(swap, depositAddress, depositMemo),
    );
    if (!known) {
      swaps.push({
        depositAddress,
        ...(depositMemo !== undefined && { depositMemo }),
        accessToken,
        outbound,
        queries: 0,
        originChainTxHashes: [...originChainTxHashes],
      });
    } else {
      const held = new Set(known.originChainTxHashes.map(({ hash }) => hash));
      const fresh = originChainTxHashes.filter(({ hash }) => !held.has(hash));
      if (!fresh.length) return;
      known.originChainTxHashes.push(...fresh);
    }
    this.#save();
  };

  /** Get all the swaps in the state. */
  getSwaps = () => {
    return this.#state.swaps;
  };

  /** Runs history on every core, or back on 2, for the rest of this session. */
  setSpeedUp = (on: boolean) => {
    this.#speedUp = on;
    this.#emitProgress();
  };

  /** Starts the spam era's sync, or pauses it; the account remembers which. */
  setSpamSync = async (on: boolean) => {
    this.#state.scan.spamSync = on;
    this.#save();
    if (!on && this.#history?.phase === "spam") await this.#stopHistory();
    this.#startHistory();
  };

  /** Lets history download although the browser saves data. */
  downloadHistory = () => {
    this.#historyAllowed = true;
    if (!this.#recentRunning) this.#startHistory();
  };

  /**
   * Transparent takes seconds, so it lands long before the shielded crawl;
   * announcing it on arrival shows that balance straight away. Blocks are
   * fetched now too: a new transparent transaction's, and recent ones a reorg
   * may have replaced.
   */
  #syncTransparent = (tip: number) =>
    syncTransparent(
      this.#state.transparent,
      this.id,
      tip,
      this.#info?.transparentIndex ?? 0,
      this.#state.pending.some((p) => p.outpoints.length > 0),
    )
      .then(({ cache, view }) => {
        // Read on landing: an unshield may have reserved an address meanwhile.
        const reserved = keepReserved(this.#state.transparent?.reserved, cache);
        this.#state.transparent = { ...cache, reserved };
        this.#transparent = view;
        this.#transparentSynced = true;
        this.#save();
        this.#emitProgress();
        return this.#fetchBlocks();
      })
      .then(() => true)
      .catch((err) => {
        console.error("[sync] transparent failed", err);
        return false;
      });

  #authoredTxs = () =>
    authoredTxs(
      this.#state.notes,
      this.#transparent?.txs ?? [],
      this.#state.blocks,
    );

  /**
   * Fetches the blocks behind every transaction in history, once each: they
   * give shielded transactions their txids, which is what lets a transaction
   * seen from both sides show once, and every entry its time.
   */
  #fetchBlocks = async () => {
    const tip = this.#tip;
    const { notes, sent, blocks } = this.#state;
    const history = [
      ...activityHeights(notes, sent, this.#transparent?.txs ?? []),
    ];
    const missing = history.filter((height) => !blocks.has(height));
    // A block a reorg can still replace is stored, so history shows it on
    // load, but fetched again once per sync.
    const unsettled =
      tip === undefined
        ? []
        : history.filter(
            (height) =>
              height > tip - REORG_DEPTH && !this.#freshBlocks.has(height),
          );
    const heights = [...new Set([...missing, ...unsettled])];
    // A block that fails is simply asked for again next sync.
    const fetched = await Promise.allSettled(heights.map(fetchBlock));
    fetched.forEach((block, i) => {
      if (block.status === "fulfilled") {
        blocks.set(heights[i], block.value);
        this.#freshBlocks.add(heights[i]);
      } else
        console.error("[sync] block lookup failed", heights[i], block.reason);
    });
    if (heights.length) this.#save();
    await this.#fetchTxs();
    this.#emitProgress();
  };

  /** History's transactions in full: those fetched, and those the transparent sync read. */
  #fullTxs = () =>
    new Map<string, ParsedTx>([
      ...(this.#state.transparent?.txs ?? []).map(
        (tx) => [tx.txid, tx] as const,
      ),
      ...this.#state.txs,
    ]);

  /**
   * Fetches in full each transaction history reads that way, once: a txid
   * fixes its contents, so it's kept for good. One that fails is asked for
   * next sync.
   */
  #fetchTxs = async () => {
    const { notes, blocks } = this.#state;
    const known = this.#fullTxs();
    const txids = txidsToRead(notes, this.#transparent?.txs ?? [], blocks);
    const missing = [...txids].filter((txid) => !known.has(txid));
    if (!missing.length) return;
    await initZcore();
    const { txs } = this.#state;
    const fetched = await Promise.allSettled(missing.map(fetchTransaction));
    fetched.forEach((raw, i) => {
      if (raw.status === "fulfilled") {
        const { data, height } = raw.value;
        txs.set(missing[i], parse_transaction(NETWORK, height, data));
      } else console.error("[sync] tx lookup failed", missing[i], raw.reason);
    });
    this.#save();
  };

  /**
   * Stores the state as it is when the write starts. Calls made while one
   * write runs share the next, so a sync's many changes cost few writes.
   */
  #save = () => {
    this.#dirty = true;
    this.#saving = this.#saving
      .then(async () => {
        if (!this.#dirty || !this.#key) return;
        this.#dirty = false;
        await saveState(this.#state, this.#key);
      })
      .catch((err) => console.error("[sync] save failed", err));
  };

  // Both wait for what storage holds, so a query on mount never reads an
  // empty wallet first.
  async getBalance() {
    await this.#seed();
    const { notes, pending, blocks } = this.#state;
    const utxos = this.#transparent?.utxos ?? [];
    const tip = this.#tip;
    const now =
      tip === undefined
        ? undefined
        : await spendableNow(
            walletData(tip, spendable(notes, utxos, pending), blocks),
          );
    return balances(notes, utxos, pending, now);
  }

  /**
   * Newest first, pending transactions on top until sync finds them mined.
   * Local only: swaps are followed by `getSwapStatuses`, so nothing here waits
   * on the network. Every activity stays, swap legs included: the receipt, the
   * confirming countdown and /tx/$id look them up by txid. Only the history
   * list hides the legs a swap row stands for.
   */
  async getTransactionHistory(): Promise<Activity[]> {
    await this.#seed();
    const { notes, sent, blocks, pending, expired = [] } = this.#state;
    // Until the transparent side names our addresses, an unshield to one of
    // them would read as a payment.
    const addresses = this.#transparent?.addresses;
    const history = buildActivity(
      notes,
      sent,
      this.#transparent?.txs ?? [],
      blocks,
      addresses && this.#fullTxs(),
      addresses,
    );
    const mined = new Set(history.map((tx) => tx.txid));
    return [
      ...pendingActivity(pending, mined),
      ...withExpired(confirmedAt(history, this.#tip), expired),
    ];
  }

  /**
   * Each recorded swap's status, asking 1Click only about those still under
   * way: a final status is stored and read back. A swap 1Click doesn't answer
   * for, in time or at all, is left out until a later call. The swaps are
   * returned starting with the newest first.
   */
  async getSwapStatuses(): Promise<SwapStatus[]> {
    await this.#seed();
    let settled = false;
    const statuses = await Promise.all(
      (this.#state.swaps ?? []).map(async (swap) => {
        if (isUnfinishedSwap(swap) && swap.accessToken === undefined) {
          // Recorded before the proxy gave out access tokens, so it can't be
          // asked about: given up on, as one asked about too often is.
          swap.queries = MAX_STATUS_QUERIES;
          settled = true;
        } else if (isUnfinishedSwap(swap) && swap.accessToken !== undefined) {
          const before = swap.status?.status;
          try {
            // Query the swap status
            swap.status = await askSwapStatus(
              swap.depositAddress,
              swap.accessToken,
              swap.depositMemo,
            );
          } catch (error) {
            console.warn(`[swap] no status for ${swap.depositAddress}`, error);
          }
          // Then the query must be recorded and saved periodically
          swap.queries = (swap.queries ?? 0) + 1;
          if (swap.status?.status !== before || swap.queries % 10 === 0)
            settled = true;
        }
        return swap.status ? withLocalHashes(swap.status, swap) : null;
      }),
    );
    if (settled) this.#save();
    return statuses
      .filter((status) => status !== null)
      .sort(
        (a, b) =>
          (Date.parse(b.quoteResponse.timestamp) || -Infinity) -
          (Date.parse(a.quoteResponse.timestamp) || -Infinity),
      );
  }

  /** Whether any recorded swap still needs a status update. */
  hasUnfinishedSwaps = () => (this.#state.swaps ?? []).some(isUnfinishedSwap);

  /**
   * What a send may spend at the chain tip. Throws before the tip is known, or
   * with `coins` before this session's transparent sync: they may have moved.
   */
  /** What zcore plans from; `keep` limits the notes it may spend. */
  #walletData = (coins: boolean, keep?: (note: Note) => boolean) => {
    const tip = this.#tip;
    invariant(tip !== undefined, "The wallet is still syncing");
    invariant(!coins || this.#transparentSynced, "The wallet is still syncing");
    const { notes, pending, blocks } = this.#state;
    const free = spendable(notes, this.#transparent?.utxos ?? [], pending);
    return walletData(
      tip,
      {
        notes: keep ? free.notes.filter(keep) : free.notes,
        utxos: coins ? free.utxos : [],
      },
      blocks,
    );
  };

  /** The payment links transaction `txid` funded, by position; none if it funded none. */
  linksOf = async (txid: string): Promise<SentOutput[]> => {
    const { sent, blocks } = this.#state;
    return sent
      .filter(
        (s) =>
          s.link &&
          s.pool === "ironwood" &&
          blocks.get(s.height)?.txids.get(s.tx_index) === txid,
      )
      .sort((a, b) => a.position - b.position);
  };

  /** The account's notes that vote in a poll with snapshot `height`. */
  votingNotes = async (height: number) => {
    await this.#seed();
    return snapshotNotes(this.#state.notes, height);
  };

  planSend = (send: SendRequest, keep?: (note: Note) => boolean) =>
    planSend(this.#walletData(send.from === "transparent", keep), send);

  maxSend = (send: SendRequest) =>
    maxSend(this.#walletData(send.from === "transparent"), send);

  planMigration = () => planMigration(this.#walletData(false));

  /** The migration in progress, if any, its next step, and what's pending. */
  migration = () => {
    const migration = this.#state.migration;
    if (!migration) return null;
    const { notes } = spendable(this.#state.notes, [], this.#state.pending);
    const orchard = notes
      .filter((n) => n.pool === "orchard")
      .map(({ value, height }) => ({ value, height }));
    const pending = new Set(this.#state.pending.map((p) => p.txid));
    return {
      migration,
      next: nextStep(migration, orchard, pending),
      pending,
      tip: this.#tip,
    };
  };

  startMigration = (plan: MigrationPlan) => {
    this.#state.migration = startMigration(plan);
    this.#save();
  };

  stopMigration = () => {
    delete this.#state.migration;
    this.#save();
  };

  /** Records that a migration step went out as `txid` (see `stepSent`). */
  migrationStepSent = (
    kind: "preparation" | "transfer",
    index: number,
    txid: string,
  ) => {
    const migration: Migration | undefined = this.#state.migration;
    invariant(migration, "No migration in progress");
    invariant(this.#tip !== undefined, "The wallet is still syncing");
    stepSent(migration, kind, index, txid, this.#tip);
    this.#save();
  };

  /**
   * What a preparation plans from: zcore spends every Orchard note it's
   * given, so the notes made for transfers still to send are left out.
   */
  #preparationData = () => {
    const { migration, notes, pending } = this.#state;
    invariant(migration, "No migration in progress");
    const orchard = spendable(notes, [], pending).notes.filter(
      (n) => n.pool === "orchard",
    );
    const spare = new Set(spareNotes(migration, orchard));
    return this.#walletData(false, (n) => n.pool !== "orchard" || spare.has(n));
  };

  planPreparation = (parts: number[]) =>
    planPreparation(this.#preparationData(), parts);

  /** The next preparation, for the keychain to build. */
  preparationTx = async (parts: number[]) => {
    const { tx, plan } = await preparationTx(this.#preparationData(), parts);
    return { tx: { ...tx, account: this.id }, plan, changeTo: undefined };
  };

  /**
   * `send` for the keychain to build, and `changeTo`: the internal address
   * index its transparent change goes to, to record once it's sent.
   */
  sendTx = async (send: SendRequest, keep?: (note: Note) => boolean) => {
    const coins = send.from === "transparent";
    // Shielded sends need it too: zcore names it as ours when an unshield pays it.
    const internal = await this.internalAddress();
    const built = await sendTx(
      this.#walletData(coins, keep),
      send,
      internal?.index,
    );
    const transparentChange = built.plan.steps.some((step) =>
      step.change.some((c) => c.pool === "transparent"),
    );
    return {
      tx: { ...built.tx, account: this.id },
      plan: built.plan,
      changeTo: transparentChange ? internal?.index : undefined,
    };
  };

  /**
   * Shielding every transparent coin into Ironwood, for the keychain to
   * build, what it shields, and its fee.
   */
  proposeShield = async () => {
    const { tx, plan } = await shieldTx(this.#walletData(true));
    const shielded = plan.steps
      .flatMap((s) => s.change)
      .reduce((sum, c) => sum + BigInt(c.value), 0n);
    return {
      tx: { ...tx, account: this.id },
      value: shielded,
      fee: BigInt(plan.fee),
    };
  };

  /**
   * Broadcasts a transaction the keychain proved, then holds the notes and
   * coins it spends out of the balance and of new plans until it's mined or
   * expires. `change` is what it returns to us, by pool, shown as pending
   * meanwhile, and `receipt` what history lists for it, timed at the
   * broadcast.
   */
  submit = async (
    proved: ProvedTx,
    change: Record<Source, bigint>,
    receipt: Omit<PendingActivity, "timestamp">,
    onStage?: (stage: ProveStage) => void,
  ) => {
    const { txid, raw, expiryHeight } = await broadcastTransaction(
      proved,
      onStage,
    );
    const timestamp = Math.floor(Date.now() / 1000);
    const tip = this.#tip;
    invariant(tip !== undefined, "The wallet is still syncing");
    await initZcore();
    const tx = parse_transaction(NETWORK, tip, raw) as {
      inputs: { txid: string; index: number }[];
      nullifiers: string[];
    };
    this.#state.pending.push({
      txid,
      expiryHeight,
      nullifiers: tx.nullifiers,
      outpoints: tx.inputs.map((i) => `${i.txid}:${i.index}`),
      change: Number(change.shielded + change.transparent),
      transparentChange: Number(change.transparent),
      receipt: { ...receipt, timestamp },
    });
    this.#save();
    this.#emitProgress();
    return { txid, expiryHeight, timestamp };
  };

  /** The shielded pools the account's viewing key names: none for a transparent-only one. */
  pools = async () => {
    await this.#seed();
    invariant(this.#info, "The wallet has no account info");
    return this.#info.pools;
  };

  /** The next internal address, shown nowhere; see `nextInternalAddress` for when it's null. */
  internalAddress = async () => {
    await this.#seed();
    return nextInternalAddress(this.#state.transparent, this.id);
  };

  /** Records a transaction paying `internalAddress()`'s `index`, so the next one goes elsewhere. */
  internalAddressUsed = async (index: number, expiryHeight: number) => {
    await this.#seed();
    this.#state.transparent = reserveInternalAddress(
      this.#state.transparent,
      index,
      expiryHeight,
    );
    this.#save();
    await this.#saving;
  };
}
