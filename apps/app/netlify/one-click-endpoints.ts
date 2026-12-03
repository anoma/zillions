/**
 * What `/api/1click` passes on to 1Click, shared by the Netlify function
 * (`functions/one-click.ts`) and the dev server's proxy (`vite.config.ts`).
 * Outside `functions/`, so Netlify doesn't deploy it as a function of its own.
 */

/** 1Click itself; every request goes here, whatever its path. */
export const ONE_CLICK_URL = "https://1click.chaindefuser.com";

/** Where the app sends its 1Click requests (the SDK's `OpenAPI.BASE`). */
export const ONE_CLICK_PATH = "/api/1click";

/**
 * The endpoints the app uses, each with the one method it takes. Anyone can
 * reach the proxy, so nothing else is sent on with the API key.
 */
const ENDPOINTS = new Map([
  ["/v0/tokens", "GET"],
  ["/v0/quote", "POST"],
  ["/v0/status", "GET"],
]);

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
