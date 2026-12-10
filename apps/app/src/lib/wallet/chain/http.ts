/**
 * Statuses worth asking again: CloudFront's rate limit answers 403, and the
 * rest are the server or a proxy struggling rather than refusing.
 */
const TRANSIENT = new Set([403, 408, 429, 500, 502, 503, 504]);

/** Waits before each retry, in ms: about a minute in all, besides the attempts. */
const BACKOFF = [1_000, 2_000, 4_000, 8_000, 16_000, 32_000];

/**
 * How long an attempt may go without its headers, or without a byte of its
 * body. A wait between bytes rather than a limit on the whole body: a slow
 * link shared by every crawl channel still brings a chunk in, just slowly.
 */
const STALL_MS = 120_000;

/**
 * A signal that aborts once `ms` pass without a `reset`, or with `signal`.
 * Timed with `setTimeout` rather than `AbortSignal.timeout` so it can be
 * reset and cleared, and faked in tests. `label` names what went quiet.
 */
export function deadline(
  ms: number,
  label: string,
  signal?: AbortSignal | null,
) {
  const timer = new AbortController();
  let id: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    clearTimeout(id);
    id = setTimeout(() => {
      const reason = `No answer in ${ms} ms from ${label}`;
      timer.abort(new DOMException(reason, "TimeoutError"));
    }, ms);
  };
  reset();
  return {
    signal: signal ? AbortSignal.any([signal, timer.signal]) : timer.signal,
    reset,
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
    const limit = deadline(STALL_MS, url, init?.signal);
    let failure: unknown;
    try {
      const res = await fetch(url, { ...init, signal: limit.signal });
      if (!TRANSIENT.has(res.status) || wait === undefined) {
        const parts: Uint8Array<ArrayBuffer>[] = [];
        const reader = res.body?.getReader();
        for (;;) {
          const part = await reader?.read();
          if (!part || part.done) break;
          parts.push(part.value);
          limit.reset();
        }
        const body = new Blob(parts);
        const copy = new Response(body.size ? body : null, res);
        // A new Response has no URL; callers read a tree's size from `/tip`'s.
        return Object.defineProperty(copy, "url", { value: res.url });
      }
      failure = `HTTP ${res.status}`;
    } catch (err) {
      if (init?.signal?.aborted || wait === undefined) throw err;
      failure = err;
    } finally {
      limit.clear();
    }
    console.warn(`[http] ${url}: retrying in ${wait} ms`, failure);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}
