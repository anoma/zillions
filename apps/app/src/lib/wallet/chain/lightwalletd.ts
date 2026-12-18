/**
 * lightwalletd over grpc-web, for what the indexers don't serve: transparent
 * UTXOs and transactions. Protobuf is written by hand for the few messages
 * used; field numbers follow lightwalletd's `service.proto`.
 */

import { LIGHTWALLETD_URL } from "../config";
import type { Pool } from "../types";
import { sawTip } from "./blockTime";
import { fetchWithRetry } from "./http";

const SERVICE = "cash.z.wallet.sdk.rpc.CompactTxStreamer";

type FieldValue = number | string | Uint8Array;

function varint(n: number): number[] {
  const out: number[] = [];
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80);
    n = Math.floor(n / 0x80);
  }
  out.push(n);
  return out;
}

/** Encodes a message; a nested message goes in as its own encoded bytes. */
function message(fields: [number, FieldValue][]): Uint8Array {
  const out: number[] = [];
  for (const [field, value] of fields) {
    if (typeof value === "number") {
      out.push(...varint(field * 8), ...varint(value));
      continue;
    }
    const bytes =
      typeof value === "string" ? new TextEncoder().encode(value) : value;
    out.push(...varint(field * 8 + 2), ...varint(bytes.length));
    // Not spread: a transaction past ~120 KB overflows the call stack.
    for (const byte of bytes) out.push(byte);
  }
  return Uint8Array.from(out);
}

/** Decodes a message's fields by number; a repeated field keeps every value. */
function fields(buf: Uint8Array): Map<number, (number | Uint8Array)[]> {
  const out = new Map<number, (number | Uint8Array)[]>();
  let i = 0;
  const readVarint = () => {
    let n = 0;
    let scale = 1;
    let byte;
    do {
      byte = buf[i++];
      n += (byte & 0x7f) * scale;
      scale *= 0x80;
    } while (byte & 0x80);
    return n;
  };
  while (i < buf.length) {
    const tag = readVarint();
    const field = Math.floor(tag / 8);
    const wire = tag % 8;
    let value: number | Uint8Array;
    if (wire === 0) {
      value = readVarint();
    } else if (wire === 2) {
      const length = readVarint();
      value = buf.subarray(i, i + length);
      i += length;
    } else if (wire === 1 || wire === 5) {
      i += wire === 1 ? 8 : 4;
      continue;
    } else {
      throw new Error(`protobuf wire type ${wire} is not supported`);
    }
    out.set(field, [...(out.get(field) ?? []), value]);
  }
  return out;
}

const num = (m: Map<number, unknown[]>, field: number) =>
  (m.get(field)?.[0] as number | undefined) ?? 0;
const bytes = (m: Map<number, unknown[]>, field: number) =>
  (m.get(field)?.[0] as Uint8Array | undefined) ?? new Uint8Array();
const text = (m: Map<number, unknown[]>, field: number) =>
  new TextDecoder().decode(bytes(m, field));

const hex = (b: Uint8Array) =>
  Array.from(b, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Txids travel in internal byte order; explorers show them reversed. */
const displayTxid = (internal: Uint8Array) => hex(internal.slice().reverse());

/**
 * One grpc-web call. The whole response is read before returning, so a
 * server stream arrives as the list of its messages.
 */
async function call(method: string, request: Uint8Array) {
  const frame = new Uint8Array(5 + request.length);
  new DataView(frame.buffer).setUint32(1, request.length);
  frame.set(request, 5);
  // A broadcast is never sent twice: a retry after a lost reply would be
  // rejected as already known, reading like a failure.
  const send = method === "SendTransaction" ? fetch : fetchWithRetry;
  const res = await send(`${LIGHTWALLETD_URL}/${SERVICE}/${method}`, {
    method: "POST",
    headers: {
      "content-type": "application/grpc-web+proto",
      "x-grpc-web": "1",
    },
    body: frame,
  });
  if (!res.ok) throw new Error(`lightwalletd ${method}: HTTP ${res.status}`);

  const body = new Uint8Array(await res.arrayBuffer());
  const messages: Uint8Array[] = [];
  let status = res.headers.get("grpc-status");
  let reason = res.headers.get("grpc-message");
  for (let i = 0; i < body.length;) {
    const flag = body[i];
    const length = new DataView(
      body.buffer,
      body.byteOffset + i + 1,
      4,
    ).getUint32(0);
    const payload = body.subarray(i + 5, i + 5 + length);
    i += 5 + length;
    // The trailer frame carries the call's status as HTTP-style header lines.
    if (flag & 0x80) {
      const trailers = new TextDecoder().decode(payload);
      status = /grpc-status:\s*(\d+)/i.exec(trailers)?.[1] ?? status;
      reason = /grpc-message:\s*(.*)/i.exec(trailers)?.[1]?.trim() ?? reason;
    } else {
      messages.push(payload);
    }
  }
  if (status && status !== "0") {
    throw new LightwalletdError(
      `lightwalletd ${method}: ${decodeURIComponent(reason ?? `status ${status}`)}`,
      Number(status),
    );
  }
  return messages;
}

/** A call the server answered with a gRPC error status. */
export class LightwalletdError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** gRPC's NOT_FOUND: e.g. a txid neither mined nor in the mempool. */
export const NOT_FOUND = 5;

/**
 * The Orchard and Ironwood note commitment trees at the end of block
 * `height`, each a zcashd `CommitmentTree` in hex.
 */
export async function fetchTreeState(height: number) {
  const [state] = await call("GetTreeState", message([[1, height]]));
  const m = fields(state);
  return { orchard: text(m, 6), ironwood: text(m, 7) };
}

/**
 * How many notes a hex `CommitmentTree` holds: its left and right leaves,
 * and `2^(i+1)` for each parent present at level `i`.
 */
export function treeSize(tree: string) {
  const b = Uint8Array.from(tree.match(/../g) ?? [], (h) => parseInt(h, 16));
  let i = 0;
  const present = () => {
    const p = b[i];
    i += 1 + 32 * p;
    return p;
  };
  let size = present() + present();
  const levels = b[i++];
  for (let level = 0; level < levels; level++) {
    if (present()) size += 2 ** (level + 1);
  }
  return size;
}

export async function fetchLatestHeight() {
  const [block] = await call("GetLatestBlock", new Uint8Array());
  const height = num(fields(block), 1);
  sawTip(height);
  return height;
}

/** An unspent transparent output. `txid` is in explorer byte order. */
export interface Utxo {
  address: string;
  txid: string;
  index: number;
  value: number;
  height: number;
}

export async function fetchUtxos(addresses: string[]): Promise<Utxo[]> {
  if (!addresses.length) return [];
  const [list] = await call(
    "GetAddressUtxos",
    message(addresses.map((address) => [1, address])),
  );
  return (fields(list).get(1) ?? []).map((reply) => {
    const utxo = fields(reply as Uint8Array);
    return {
      address: text(utxo, 6),
      txid: displayTxid(bytes(utxo, 1)),
      index: num(utxo, 2),
      value: num(utxo, 4),
      height: num(utxo, 5),
    };
  });
}

/** A mined transaction, raw, with the height of its block. */
export interface RawTransaction {
  data: Uint8Array;
  height: number;
}

/** Every transaction touching `address` mined within `[from, to]`. */
export async function fetchAddressTransactions(
  address: string,
  from: number,
  to: number,
): Promise<RawTransaction[]> {
  const blockId = (height: number) => message([[1, height]]);
  const range = message([
    [1, blockId(from)],
    [2, blockId(to)],
  ]);
  const txs = await call(
    "GetTaddressTransactions",
    message([
      [1, address],
      [2, range],
    ]),
  );
  return txs.map((tx) => {
    const raw = fields(tx);
    return { data: bytes(raw, 1), height: num(raw, 2) };
  });
}

/**
 * What history needs from a block: when it was mined, its txids by index,
 * and where each transaction's new notes sit.
 */
export interface Block {
  /** Unix seconds. */
  time: number;
  /** Transactions with a shielded part only: a compact block omits the rest. */
  txids: Map<number, string>;
  /** Each pool's note commitment tree size with this block applied. */
  treeSizes: Record<Pool, number>;
  /** How many notes each transaction, by index, adds to each pool. */
  outputs: Map<number, Record<Pool, number>>;
  /** Its transactions that spend transparent coins, by index. */
  transparentInputs: number[];
}

/** CompactTx fields listing each pool's new notes, and ChainMetadata's tree sizes. */
const POOL_FIELDS: [Pool, { tx: number; size: number }][] = [
  ["sapling", { tx: 5, size: 1 }],
  ["orchard", { tx: 6, size: 2 }],
  ["ironwood", { tx: 9, size: 3 }],
];

/** Where transaction `txIndex`'s new notes start in each pool's tree, and how many there are. */
export function outputPositions(block: Block, txIndex: number) {
  return POOL_FIELDS.map(([pool]) => {
    let fromHere = 0;
    for (const [index, counts] of block.outputs) {
      if (index >= txIndex) fromHere += counts[pool];
    }
    const count = block.outputs.get(txIndex)?.[pool] ?? 0;
    return { pool, first: block.treeSizes[pool] - fromHere, count };
  });
}

export async function fetchBlock(height: number): Promise<Block> {
  const [compact] = await call("GetBlock", message([[1, height]]));
  const block = fields(compact);
  const txids = new Map<number, string>();
  const outputs = new Map<number, Record<Pool, number>>();
  const transparentInputs: number[] = [];
  for (const raw of block.get(7) ?? []) {
    const tx = fields(raw as Uint8Array);
    const index = num(tx, 1);
    txids.set(index, displayTxid(bytes(tx, 2)));
    // CompactTx field 7 lists the transparent coins it spends.
    if (tx.get(7)?.length) transparentInputs.push(index);
    outputs.set(
      index,
      Object.fromEntries(
        POOL_FIELDS.map(([pool, f]) => [pool, tx.get(f.tx)?.length ?? 0]),
      ) as Record<Pool, number>,
    );
  }
  const meta = fields(bytes(block, 8));
  const treeSizes = Object.fromEntries(
    POOL_FIELDS.map(([pool, f]) => [pool, num(meta, f.size)]),
  ) as Record<Pool, number>;
  return {
    time: num(block, 5),
    txids,
    treeSizes,
    outputs,
    transparentInputs,
  };
}

/** A transaction by txid, given in explorer byte order; height 0 while it's in the mempool. */
export async function fetchTransaction(txid: string): Promise<RawTransaction> {
  const internal = Uint8Array.from(
    txid.match(/../g)!.map((byte) => parseInt(byte, 16)),
  ).reverse();
  const [tx] = await call("GetTransaction", message([[3, internal]]));
  const raw = fields(tx);
  return { data: bytes(raw, 1), height: num(raw, 2) };
}

/** Broadcasts a raw transaction; lightwalletd relays the node's verdict. */
export async function sendTransaction(raw: Uint8Array) {
  const [reply] = await call("SendTransaction", message([[1, raw]]));
  const response = fields(reply);
  if (num(response, 1) !== 0) {
    throw new Error(`Broadcast rejected: ${text(response, 2)}`);
  }
}

/**
 * The chain name lightwalletd reports, "main" or "test". Servers disagree on
 * where `chain_name` sits in `LightdInfo` (Zebra's is field 4, the canonical
 * proto's is 6), so every string field is read and one that names a network
 * is the answer.
 */
export async function lightdNetwork(): Promise<string> {
  const [info] = await call("GetLightdInfo", new Uint8Array());
  if (!info) {
    throw new Error("lightwalletd answered GetLightdInfo with nothing");
  }
  const strings = [...fields(info).values()]
    .flat()
    .filter((value): value is Uint8Array => value instanceof Uint8Array)
    .map((value) => new TextDecoder().decode(value).trim().toLowerCase());
  const named = strings.find((value) => value === "main" || value === "test");
  if (!named) {
    throw new Error(
      `lightwalletd reports no chain name (its fields say: ${strings
        .map((value) => JSON.stringify(value))
        .join(", ")})`,
    );
  }
  return named;
}
