import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { fetchWithRetry } from "./http";

const respond = (status: number) => new Response(null, { status });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("asks again after a rate limit or a dropped connection", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(respond(403))
    .mockRejectedValueOnce(new TypeError("network"))
    .mockResolvedValueOnce(respond(200));
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  await vi.runAllTimersAsync();
  expect((await res).status).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(warn).toHaveBeenCalledWith(
    "[http] https://indexer/x: retrying in 1000 ms",
    "HTTP 403",
  );
  expect(warn).toHaveBeenCalledTimes(2);
});

test("hands back a meaningful status at once", async () => {
  const fetch = vi.fn().mockResolvedValue(respond(404));
  vi.stubGlobal("fetch", fetch);

  expect((await fetchWithRetry("https://indexer/x")).status).toBe(404);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("gives up after about a minute", async () => {
  const fetch = vi.fn().mockResolvedValue(respond(503));
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  await vi.runAllTimersAsync();
  expect((await res).status).toBe(503);
  expect(fetch).toHaveBeenCalledTimes(7);
});

/** Like `fetch`, a request that ends only when its signal aborts. */
const stalled = (_url: string, init: RequestInit) =>
  new Promise<Response>((_, reject) =>
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason)),
  );

test("asks again when a connection hangs before its headers", async () => {
  // Where `/tip` redirected to: callers read the tree size from it.
  const tip = Object.defineProperty(respond(200), "url", {
    value: "https://indexer/orchard/tip/5",
  });
  const fetch = vi
    .fn()
    .mockImplementationOnce(stalled)
    .mockResolvedValueOnce(tip);
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  await vi.advanceTimersByTimeAsync(119_000);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(3_000);
  expect((await res).url).toBe("https://indexer/orchard/tip/5");
  expect(fetch).toHaveBeenCalledTimes(2);
});

/**
 * Headers at once, then `parts` of the body `every` ms apart, then a stall
 * until the signal kills the body, as `fetch`'s does.
 */
const trickle =
  (parts: string[], every: number, end = true) =>
  async (_url: string, init: RequestInit) =>
    new Response(
      new ReadableStream({
        start: (body) => {
          init.signal!.addEventListener("abort", () =>
            body.error(init.signal!.reason),
          );
          parts.forEach((part, i) =>
            setTimeout(
              () => body.enqueue(new TextEncoder().encode(part)),
              every * (i + 1),
            ),
          );
          if (end) setTimeout(() => body.close(), every * (parts.length + 1));
        },
      }),
    );

test("asks again when a body stalls, and hands back the whole body", async () => {
  const fetch = vi
    .fn()
    .mockImplementationOnce(trickle(["half"], 60_000, false))
    .mockResolvedValueOnce(new Response("chunk"));
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  await vi.advanceTimersByTimeAsync(179_000);
  expect(fetch).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(warn).toHaveBeenCalledWith(
    "[http] https://indexer/x: retrying in 1000 ms",
    expect.objectContaining({
      message: "No answer in 120000 ms from https://indexer/x",
    }),
  );
  await vi.advanceTimersByTimeAsync(1_000);
  expect(await (await res).text()).toBe("chunk");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("a slow body that keeps coming isn't cut off", async () => {
  const fetch = vi.fn(trickle(["a", "b", "c", "d", "e"], 100_000));
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  await vi.advanceTimersByTimeAsync(600_000);
  expect(await (await res).text()).toBe("abcde");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("an indexer that always stalls ends in a timeout naming the URL", async () => {
  const fetch = vi.fn(stalled);
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  const failed = expect(res).rejects.toThrow(
    "No answer in 120000 ms from https://indexer/x",
  );
  await vi.advanceTimersByTimeAsync(7 * 120_000 + 63_000);
  await failed;
  expect(fetch).toHaveBeenCalledTimes(7);
});

test("the rebuilt response keeps the status, headers and a missing body", async () => {
  // lightwalletd's status rides in headers.
  const headers = { "grpc-status": "5", "grpc-message": "not found" };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("x", { statusText: "Fine", headers }))
      .mockResolvedValueOnce(respond(204)),
  );

  const res = await fetchWithRetry("https://lwd/x");
  expect(res.statusText).toBe("Fine");
  expect(Object.fromEntries(res.headers)).toMatchObject(headers);
  expect((await fetchWithRetry("https://lwd/x")).status).toBe(204);
});

test("a caller's abort isn't asked again", async () => {
  vi.stubGlobal("fetch", vi.fn(stalled));
  const abort = new AbortController();

  const res = fetchWithRetry("https://indexer/x", { signal: abort.signal });
  abort.abort(new Error("stopped"));
  await expect(res).rejects.toThrow("stopped");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a caller's abort mid-body isn't asked again", async () => {
  vi.stubGlobal("fetch", vi.fn(trickle(["half"], 1_000, false)));
  const abort = new AbortController();

  const res = fetchWithRetry("https://indexer/x", { signal: abort.signal });
  const failed = expect(res).rejects.toThrow("stopped");
  await vi.advanceTimersByTimeAsync(10_000);
  abort.abort(new Error("stopped"));
  await failed;
  await vi.advanceTimersByTimeAsync(600_000);
  expect(fetch).toHaveBeenCalledTimes(1);
});
