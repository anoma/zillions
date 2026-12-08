/**
 * `/api/1click`, the app's way to the 1Click API: served by the Netlify
 * function (`functions/one-click.ts`) once deployed, and by the dev and
 * preview servers (`vite.config.ts`), so both do exactly this. Outside
 * `functions/`, so Netlify doesn't deploy it as a function of its own.
 *
 * Only 1Click's tokens, quote and status endpoints go on, with this
 * deployment's API key (`ONE_CLICK_JWT`) as a bearer token, so the key never
 * reaches the browser. Only the request's method, path, query, body and
 * content headers go with it: not the user's IP, cookies or `Authorization`.
 *
 * Swaps are confidential, and 1Click tells anyone holding the API key all
 * about one. So the proxy gives a swap's status only to whoever got its quote:
 * each quote comes back with an `accessToken`, an HMAC of its deposit address
 * under `ONE_CLICK_DEPOSIT_ADDRESS_SECRET`, and the status endpoint answers
 * only a request that carries it as a bearer token.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** 1Click itself; every request goes here, whatever its path. */
export const ONE_CLICK_URL = "https://1click.chaindefuser.com";

/** Where the app sends its 1Click requests (the SDK's `OpenAPI.BASE`). */
export const ONE_CLICK_PATH = "/api/1click";

const TOKENS = "/v0/tokens";
const QUOTE = "/v0/quote";
const STATUS = "/v0/status";

/**
 * The endpoints the app uses, each with the one method it takes. Anyone can
 * reach the proxy, so nothing else is sent on with the API key.
 */
const ENDPOINTS = new Map([
  [TOKENS, "GET"],
  [QUOTE, "POST"],
  [STATUS, "GET"],
]);

/**
 * Shorter than this, a deposit address secret is refused as if unset: it
 * could be guessed, and with it every swap's token.
 */
const MIN_SECRET_LENGTH = 32;

/** The deployment's secrets, from its environment. */
export interface OneClickSecrets {
  /** 1Click's API key, sent on with every request. */
  jwt?: string;
  /** The key of the HMAC that makes a swap's access token. */
  depositAddressSecret?: string;
}

/**
 * Whether a request for `pathname` (under `ONE_CLICK_PATH`) may go on: the
 * 1Click path it maps to, or why not.
 */
export function oneClickEndpoint(
  pathname: string,
  method: string,
):
  | { ok: true; path: string }
  | { ok: false; status: 404 | 405; allow?: string } {
  const path = pathname.startsWith(ONE_CLICK_PATH)
    ? pathname.slice(ONE_CLICK_PATH.length)
    : undefined;
  const allow = path === undefined ? undefined : ENDPOINTS.get(path);
  if (path === undefined || allow === undefined) {
    return { ok: false, status: 404 };
  }
  if (method !== allow) return { ok: false, status: 405, allow };
  return { ok: true, path };
}

const hmac = (secret: string, depositAddress: string) =>
  createHmac("sha256", secret).update(depositAddress, "utf8").digest();

/**
 * The token that lets its holder ask about the swap at `depositAddress`:
 * HMAC-SHA256 of the address keyed by `secret`, in base64url.
 */
export function swapAccessToken(secret: string, depositAddress: string) {
  return hmac(secret, depositAddress).toString("base64url");
}

/** Whether `authorization` carries the access token of `depositAddress`. */
function isAuthorized(
  authorization: string | null,
  secret: string,
  depositAddress: string,
) {
  const token = authorization?.match(/^Bearer ([\w-]+)$/i)?.[1];
  if (!token) return false;
  const given = Buffer.from(token, "base64url");
  const expected = hmac(secret, depositAddress);
  // In constant time, so timing reveals nothing of the expected token.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Request headers worth passing on; the rest are the browser's or the host's. */
const REQUEST_HEADERS = ["accept", "content-type"];
/**
 * Response headers worth passing back. Not `content-encoding` or
 * `content-length`: `fetch` has already decoded the body.
 */
const RESPONSE_HEADERS = ["content-type"];

const failure = (
  status: number,
  message: string,
  headers: Record<string, string> = {},
) =>
  Response.json(
    { message },
    { status, headers: { "cache-control": "no-store", ...headers } },
  );

/**
 * The query to send on for the status of a swap, if `req` may have it: one
 * `depositAddress` (and at most one `depositMemo`), and that address's access
 * token. Rebuilt from what was checked, never passed on as it came: with a
 * second `depositAddress`, 1Click might answer for that one instead.
 */
function authorizedStatusQuery(
  req: Request,
  query: URLSearchParams,
  secret: string,
): URLSearchParams | Response {
  const addresses = query.getAll("depositAddress");
  const memos = query.getAll("depositMemo");
  if (addresses.length !== 1 || memos.length > 1) {
    return failure(400, "Expected one depositAddress");
  }
  const [depositAddress] = addresses;
  if (!isAuthorized(req.headers.get("authorization"), secret, depositAddress)) {
    return failure(401, "Not authorized for this swap", {
      "www-authenticate": 'Bearer realm="1click-status"',
    });
  }
  const checked = new URLSearchParams({ depositAddress });
  if (memos.length) checked.set("depositMemo", memos[0]);
  return checked;
}

/**
 * 1Click's quote with the access token of its deposit address added, or the
 * upstream response as it was if it isn't a quote (an error, or a dry quote,
 * which has no deposit address).
 */
async function withAccessToken(
  upstream: Response,
  secret: string,
): Promise<Response> {
  if (!upstream.ok) return passBack(upstream);
  let quote: { quote?: { depositAddress?: unknown } } | null;
  try {
    quote = (await upstream.json()) as typeof quote;
  } catch (err) {
    console.error("[one-click] 1Click sent a quote that isn't JSON", err);
    return failure(502, "1Click sent an unreadable quote");
  }
  const depositAddress = quote?.quote?.depositAddress;
  return Response.json(
    typeof depositAddress === "string"
      ? { ...quote, accessToken: swapAccessToken(secret, depositAddress) }
      : quote,
    { status: upstream.status, headers: { "cache-control": "no-store" } },
  );
}

/** `upstream` as the browser gets it: its status, body and content type. */
function passBack(upstream: Response) {
  const headers = new Headers({ "cache-control": "no-store" });
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

/**
 * Answers one request under `ONE_CLICK_PATH`. `upstreamFetch` is how 1Click
 * is reached; tests pass their own.
 */
export async function handleOneClick(
  req: Request,
  { jwt, depositAddressSecret: secret }: OneClickSecrets,
  upstreamFetch: typeof fetch = fetch,
): Promise<Response> {
  const url = new URL(req.url);
  const endpoint = oneClickEndpoint(url.pathname, req.method);
  if (!endpoint.ok) {
    return failure(
      endpoint.status,
      endpoint.status === 404 ? "Not found" : "Method not allowed",
      endpoint.allow ? { allow: endpoint.allow } : {},
    );
  }

  if (!jwt || !secret || secret.length < MIN_SECRET_LENGTH) {
    console.error(
      `[one-click] ONE_CLICK_JWT is not set, or ONE_CLICK_DEPOSIT_ADDRESS_SECRET is shorter than ${MIN_SECRET_LENGTH} characters`,
    );
    return failure(500, "Swaps are not configured on this deployment");
  }

  let query = url.searchParams;
  if (endpoint.path === STATUS) {
    const checked = authorizedStatusQuery(req, query, secret);
    if (checked instanceof Response) return checked;
    query = checked;
  }

  const target = new URL(ONE_CLICK_URL);
  target.pathname = endpoint.path;
  target.search = query.toString();

  const headers = new Headers({ authorization: `Bearer ${jwt}` });
  for (const name of REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  let upstream: Response;
  try {
    upstream = await upstreamFetch(target, {
      method: req.method,
      headers,
      body:
        req.method === "GET" || req.method === "HEAD"
          ? undefined
          : await req.arrayBuffer(),
      // A redirect would leave 1Click with our key; pass it back instead.
      redirect: "manual",
    });
  } catch (err) {
    console.error("[one-click] 1Click unreachable", err);
    return failure(502, "1Click is unreachable");
  }

  return endpoint.path === QUOTE
    ? withAccessToken(upstream, secret)
    : passBack(upstream);
}
