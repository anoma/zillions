/**
 * Statuses worth asking again: CloudFront's rate limit answers 403, and the
 * rest are the server or a proxy struggling rather than refusing.
 */
const TRANSIENT = new Set([403, 408, 429, 500, 502, 503, 504]);

/** Waits before each retry, in ms: about a minute in all. */
const BACKOFF = [1_000, 2_000, 4_000, 8_000, 16_000, 32_000];

/**
 * One attempt's limit, body included. A chunk's memos run ~9 MB: two minutes
 * still lets them through at ~600 kbit/s.
 */
const ATTEMPT_MS = 120_000;

/**
 * A signal that aborts after `ms`, or with `signal`. Timed with `setTimeout`
 * rather than `AbortSignal.timeout` so it can be cleared, and faked in tests.
 */
export function deadline(ms: number, signal?: AbortSignal | null) {
  const timer = new AbortController();
  const id = setTimeout(
    () =>
      timer.abort(new DOMException(`No answer in ${ms} ms`, "TimeoutError")),
    ms,
  );
  return {
    signal: signal ? AbortSignal.any([signal, timer.signal]) : timer.signal,
    clear: () => clearTimeout(id),
  };
}

/**
 * `fetch`, asked again with backoff on a network error, a stalled
 * connection, or a transient status. Any other response, a 404 included,
 * comes back as it is; the last transient one too, once the retries run out.
 * The body is read before returning, so a stall in it is retried too.
 */
export async function fetchWithRetry(url: string, init?: RequestInit) {
  for (let attempt = 0; ; attempt++) {
    const wait = BACKOFF[attempt];
    const limit = deadline(ATTEMPT_MS, init?.signal);
    try {
      const res = await fetch(url, { ...init, signal: limit.signal });
      if (!TRANSIENT.has(res.status) || wait === undefined) {
        const body = await res.arrayBuffer();
        const copy = new Response(body.byteLength ? body : null, res);
        // A new Response has no URL; callers read a tree's size from `/tip`'s.
        return Object.defineProperty(copy, "url", { value: res.url });
      }
    } catch (err) {
      if (init?.signal?.aborted || wait === undefined) throw err;
    } finally {
      limit.clear();
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}
