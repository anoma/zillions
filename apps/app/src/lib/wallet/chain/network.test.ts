import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NETWORK } from "../config";

const load = async () => (await import("./network")).validateNetwork();
const other = NETWORK === "main" ? "test" : "main";

/** A grpc-web reply frame: a flag byte, a 4-byte length, the message. */
const reply = (...fields: [number, string | number][]) => {
  const message: number[] = [];
  for (const [field, value] of fields) {
    if (typeof value === "string") {
      const bytes = new TextEncoder().encode(value);
      message.push(field * 8 + 2, bytes.length, ...bytes);
    } else {
      message.push(field * 8, value);
    }
  }
  const frame = new Uint8Array(5 + message.length);
  new DataView(frame.buffer).setUint32(1, message.length);
  frame.set(message, 5);
  return frame;
};

const grpc = (frame: Uint8Array) =>
  new Response(frame.buffer as ArrayBuffer, {
    headers: { "grpc-status": "0" },
  });

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

test("passes when the indexer and lightwalletd say the build's network", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/network")
        ? new Response(`${NETWORK}\n`)
        : grpc(reply([2, "ECC LightWalletD"], [4, NETWORK])),
    ),
  );
  await load();
});

test("stops when the indexer is on the other network", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/network")
        ? new Response(`${other}\n`)
        : grpc(reply([4, NETWORK])),
    ),
  );
  await expect(load()).rejects.toThrow(`the indexer says ${other}`);
});

test("names the status when the indexer has no /network", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/network")
        ? new Response("", { status: 404 })
        : grpc(reply([4, NETWORK])),
    ),
  );
  await expect(load()).rejects.toThrow("/network answered 404");
});

test("stops when lightwalletd is on the other network", async () => {
  // Zebra's LightdInfo carries the chain name at field 4, not the canonical
  // proto's 6 — lightdNetwork reads the fields, not a number.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/network")
        ? new Response(`${NETWORK}\n`)
        : grpc(reply([2, "ECC LightWalletD"], [4, other])),
    ),
  );
  await expect(load()).rejects.toThrow(`lightwalletd says ${other}`);
});

test("stops when lightwalletd names no chain", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.endsWith("/network")
        ? new Response(`${NETWORK}\n`)
        : grpc(reply([2, "ECC LightWalletD"])),
    ),
  );
  await expect(load()).rejects.toThrow("reports no chain name");
});

test("rechecks after a failed check, instead of caching the failure", async () => {
  const fetchMock = vi.fn(async (url: string) =>
    url.endsWith("/network")
      ? new Response(`${NETWORK}\n`)
      : grpc(reply([4, NETWORK])),
  );
  vi.stubGlobal("fetch", fetchMock);
  // The first answer is a refusal (not retried), then the indexer recovers.
  fetchMock.mockImplementationOnce(async (url: string) =>
    url.endsWith("/network")
      ? new Response("", { status: 404 })
      : grpc(reply([4, NETWORK])),
  );
  await expect(load()).rejects.toThrow("/network answered 404");
  await load();
  expect(
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/network")),
  ).toHaveLength(2);
});

test("stops when the indexer is unreachable, after its retries", async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.endsWith("/network")) throw new TypeError("network");
      return grpc(reply([4, NETWORK]));
    }),
  );
  // Attached before the timers run: the rejection lands mid-runAllTimersAsync.
  const check = expect(load()).rejects.toThrow("is not reachable");
  await vi.runAllTimersAsync();
  await check;
  vi.useRealTimers();
});
