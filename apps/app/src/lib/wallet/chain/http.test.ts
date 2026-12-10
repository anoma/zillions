import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { fetchWithRetry } from "./http";

const respond = (status: number) => new Response(null, { status });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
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

test("asks again when a body stalls, and hands back the whole body", async () => {
  const fetch = vi
    .fn()
    // Headers arrive, then the body stops until the signal kills it, as `fetch`'s does.
    .mockImplementationOnce(
      async (_url: string, init: RequestInit) =>
        new Response(
          new ReadableStream({
            start: (body) =>
              init.signal!.addEventListener("abort", () =>
                body.error(init.signal!.reason),
              ),
          }),
        ),
    )
    .mockResolvedValueOnce(new Response("chunk"));
  vi.stubGlobal("fetch", fetch);

  const res = fetchWithRetry("https://indexer/x");
  await vi.advanceTimersByTimeAsync(122_000);
  expect(await (await res).text()).toBe("chunk");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("a caller's abort isn't asked again", async () => {
  vi.stubGlobal("fetch", vi.fn(stalled));
  const abort = new AbortController();

  const res = fetchWithRetry("https://indexer/x", { signal: abort.signal });
  abort.abort(new Error("stopped"));
  await expect(res).rejects.toThrow("stopped");
  expect(fetch).toHaveBeenCalledTimes(1);
});
