/**
 * The deployed `/api/1click`: the proxy in `../one-click-proxy.ts`, with this
 * deployment's secrets. The dev server serves the same proxy
 * (`vite.config.ts`).
 */

import { handleOneClick } from "../one-click-proxy";

// Netlify's runtime global; its types come with `@netlify/functions`, which
// this one call doesn't justify adding.
declare const Netlify: { env: { get(name: string): string | undefined } };

export default (req: Request) =>
  handleOneClick(req, {
    jwt: Netlify.env.get("ONE_CLICK_JWT"),
    depositAddressSecret: Netlify.env.get("ONE_CLICK_DEPOSIT_ADDRESS_SECRET"),
  });

// Read by Netlify at deploy time, so it stays a literal: `ONE_CLICK_PATH`.
// The function serves every request under it, ahead of static files and
// `_redirects`' SPA fallback.
export const config = { path: "/api/1click/*" };
