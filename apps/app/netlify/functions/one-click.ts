/**
 * The app's way to the 1Click API: forwards the requests under `/api/1click`
 * for 1Click's tokens, quote and status endpoints to 1Click, with this
 * deployment's API key (`ONE_CLICK_JWT`) as a bearer token, so the key never
 * reaches the browser. Any other path is a 404, the wrong method a 405. Only
 * the request's method, path, query, body and content headers go on: not the
 * user's IP, cookies or any `Authorization` of their own. The dev server does
 * the same through Vite's proxy (`vite.config.ts`).
 */

import { ONE_CLICK_URL, oneClickEndpoint } from "../one-click-endpoints";

// Netlify's runtime global; its types come with `@netlify/functions`, which
// this one call doesn't justify adding.
declare const Netlify: { env: { get(name: string): string | undefined } };

/** Request headers worth passing on; the rest are the browser's or Netlify's. */
const REQUEST_HEADERS = ["accept", "content-type"];
/**
 * Response headers worth passing back. Not `content-encoding` or
 * `content-length`: `fetch` has already decoded the body.
 */
const RESPONSE_HEADERS = ["content-type"];

const failure = (status: number, message: string) =>
  Response.json(
    { message },
    { status, headers: { "cache-control": "no-store" } },
  );

export default async (req: Request) => {
  const url = new URL(req.url);
  const endpoint = oneClickEndpoint(url.pathname, req.method);
  if (!endpoint.ok) {
    const response = failure(
      endpoint.status,
      endpoint.status === 404 ? "Not found" : "Method not allowed",
    );
    if (endpoint.allow) response.headers.set("allow", endpoint.allow);
    return response;
  }

  const token = Netlify.env.get("ONE_CLICK_JWT");
  if (!token) {
    console.error("[one-click] ONE_CLICK_JWT is not set");
    return failure(500, "Swaps are not configured on this deployment");
  }

  const target = new URL(ONE_CLICK_URL);
  target.pathname = endpoint.path;
  target.search = url.search;

  const headers = new Headers({ authorization: `Bearer ${token}` });
  for (const name of REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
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

  const responseHeaders = new Headers({ "cache-control": "no-store" });
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};

// Read by Netlify at deploy time, so it stays a literal: `ONE_CLICK_PATH`.
// The function serves every request under it, ahead of static files and
// `_redirects`' SPA fallback.
export const config = { path: "/api/1click/*" };
