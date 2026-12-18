/**
 * The compute host's workers: one decrypt worker per core, each taking one
 * chunk at a time, and one prover. Runs where workers can be started: the
 * offscreen document on Chrome, the background page on Firefox. The GPU, when
 * there is one, is opened here and shared by every decrypt worker.
 */
import {
  base64ToBytes,
  bytesToBase64,
  PROOF_TOO_LARGE,
  type ProveStage,
} from "@zillions/types";

import { gpuSecrets } from "./gpu";
import {
  PROVER_THREAD_DIED,
  type ComputeJob,
  type DecryptTask,
  type DecryptWorkerMessage,
  type ProveTask,
  type ProveWorkerMessage,
} from "./types";

const DECRYPT_WORKER = "/decrypt-worker.js";
const PROVE_WORKER = "/prove-worker.js";

const fromHex = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

type Slot = { worker: Worker; job?: Queued };
type Queued = { task: DecryptTask; resolve: (v: unknown) => void; reject: (e: Error) => void };

let slots: Slot[] = [];
const queue: Queued[] = [];

/**
 * Chunks waiting beyond the running ones. A site syncs on at most one
 * channel per core, so this only refuses one that floods the Keychain.
 */
const MAX_QUEUED = 2 * Math.max(1, navigator.hardwareConcurrency || 4);

/** Aborted on every stop: GPU work queued before it never runs with the keys. */
let running = new AbortController();

const transferOf = (task: DecryptTask): Transferable[] =>
  task.op === "compact"
    ? [task.body.buffer, task.tried.buffer]
    : [
        task.body.buffer,
        task.memos.buffer,
        task.outgoing.buffer,
        task.hits.buffer,
        task.sends.buffer,
      ];

/** Runs `job` on `slot`'s worker, then the next queued one. */
function runOn(slot: Slot, job: Queued) {
  slot.job = job;
  const { worker } = slot;
  const done = () => {
    slot.job = undefined;
    const next = queue.shift();
    if (next) runOn(slot, next);
  };
  worker.onmessage = ({ data }: MessageEvent<DecryptWorkerMessage>) => {
    if ("gpuInputs" in data) {
      gpuSecrets(data.pool, data.gpuInputs, running.signal).then(
        (secrets) =>
          worker.postMessage({ secrets: secrets ?? null }, secrets ? [secrets.buffer] : []),
        (err) => worker.postMessage({ gpuError: String(err) })
      );
      return;
    }
    if ("error" in data) job.reject(new Error(data.error));
    else job.resolve(data.ok);
    done();
  };
  worker.onerror = (e) => {
    job.reject(new Error(e.message || "decrypt worker error"));
    // A crashed worker may hold a broken wasm instance: replace it.
    worker.terminate();
    slot.worker = new Worker(DECRYPT_WORKER);
    done();
  };
  worker.postMessage(job.task, transferOf(job.task));
}

function decrypt(task: DecryptTask): Promise<unknown> {
  if (!slots.length) {
    const cores = Math.max(1, navigator.hardwareConcurrency || 4);
    slots = Array.from({ length: cores }, () => ({
      worker: new Worker(DECRYPT_WORKER),
    }));
  }
  return new Promise((resolve, reject) => {
    const job = { task, resolve, reject };
    const idle = slots.find((s) => !s.job);
    if (idle) runOn(idle, job);
    else if (queue.length >= MAX_QUEUED) reject(new Error("The Keychain is busy"));
    else queue.push(job);
  });
}

let prover: Worker | undefined;
let proving: ((e: Error) => void) | undefined;
/** The prover's jobs run in order; each waits for the one before. */
let proverQueue: Promise<unknown> = Promise.resolve();
/** Whether a warm-up is queued or running: a proof behind it waits for the keys. */
let warming = false;

/**
 * A threaded proof that outlasts this is dropped with its worker: a pool
 * thread that dies says so, so this only catches a hang nothing reports. 100
 * payment links take 86 s on one M1 thread; this leaves room for slower ones.
 */
const THREADED_PROOF_TIMEOUT_MS = 600_000;

/** Fails the running proof: one of its pool threads died. */
let threadDied: (() => void) | undefined;
new BroadcastChannel(PROVER_THREAD_DIED).onmessage = () => threadDied?.();

/** A trap in the prover's own thread: out of memory, or a panic. */
const TRAPPED = /unreachable|out of memory/i;

/** Wasm memory a proof of a few notes leaves the prover with, and some. */
const KEEP_PROVER_BELOW = 512 * 2 ** 20;

/** Bumped on every stop of the prover: a proof queued before it never starts after. */
let proveGeneration = 0;

function prove(task: ProveTask, onStage: (stage: ProveStage) => void) {
  const queuedIn = proveGeneration;
  if (task.op === "warm") {
    if (warming || prover) return Promise.resolve(null);
    warming = true;
  } else if (warming) {
    onStage("proving-key");
  }
  const run = proverQueue.then(
    () =>
      new Promise<unknown>((resolve, reject) => {
        if (queuedIn !== proveGeneration) {
          reject(new Error("Keychain is locked"));
          return;
        }
        proving = reject;
        const worker = (prover ??= new Worker(PROVE_WORKER));
        const release = () => {
          worker.terminate();
          // A stop may have replaced it meanwhile.
          if (prover === worker) prover = undefined;
        };
        const drop = (error: Error) => {
          release();
          reject(error);
        };
        const timeout = globalThis.crossOriginIsolated
          ? setTimeout(() => drop(new Error(PROOF_TOO_LARGE)), THREADED_PROOF_TIMEOUT_MS)
          : undefined;
        threadDied = () => {
          clearTimeout(timeout);
          drop(new Error(PROOF_TOO_LARGE));
        };
        worker.onmessage = ({ data }: MessageEvent<ProveWorkerMessage>) => {
          if ("stage" in data) return onStage(data.stage);
          clearTimeout(timeout);
          if ("error" in data) {
            return TRAPPED.test(data.error)
              ? drop(new Error(PROOF_TOO_LARGE))
              : reject(new Error(data.error));
          }
          resolve(data.ok);
          // Wasm memory never shrinks: past this, the next proof rebuilds the keys instead.
          if ((data.memory ?? 0) > KEEP_PROVER_BELOW) release();
        };
        worker.onerror = (e) => {
          clearTimeout(timeout);
          drop(new Error(e.message || "prover error"));
        };
        worker.postMessage(task, task.op === "prove" ? [task.pczt.buffer] : []);
      })
  );
  proverQueue = run.catch(() => undefined);
  return run.finally(() => {
    proving = undefined;
    threadDied = undefined;
    if (task.op === "warm" && queuedIn === proveGeneration) warming = false;
  });
}

/** Runs one background request; the reply is JSON-safe. */
export async function runJob(
  job: ComputeJob,
  onStage: (stage: ProveStage) => void
): Promise<unknown> {
  switch (job.op) {
    case "compact":
      return decrypt({
        op: "compact",
        ufvk: job.ufvk,
        pool: job.pool,
        chunk: job.chunk,
        body: base64ToBytes(job.body),
        from: job.from,
        tried: fromHex(job.tried),
        gpu: true,
      });
    case "full":
      return decrypt({
        op: "full",
        ufvk: job.ufvk,
        pool: job.pool,
        chunk: job.chunk,
        body: base64ToBytes(job.body),
        memos: base64ToBytes(job.memos),
        outgoing: base64ToBytes(job.outgoing),
        hits: Uint32Array.from(job.hits),
        sends: Uint32Array.from(job.sends),
      });
    case "warm":
      return prove({ op: "warm" }, onStage);
    case "prove": {
      const proved = (await prove(
        { op: "prove", pczt: base64ToBytes(job.pczt) },
        onStage
      )) as { txid: string; raw: Uint8Array; expiry_height: number };
      return { ...proved, raw: bytesToBase64(proved.raw) };
    }
  }
}

/** Stops the prover and every proof queued for it; chunk reads go on. */
export function stopProving(): void {
  proveGeneration++;
  proving?.(new Error("Keychain is locked"));
  prover?.terminate();
  prover = undefined;
  proverQueue = Promise.resolve();
  warming = false;
}

/** Stops every worker: on lock, nothing keeps running with the account's key. */
export function stopAll(): void {
  running.abort();
  running = new AbortController();
  const locked = new Error("Keychain is locked");
  for (const slot of slots) {
    slot.worker.terminate();
    slot.job?.reject(locked);
  }
  slots = [];
  for (const job of queue.splice(0)) job.reject(locked);
  stopProving();
}
