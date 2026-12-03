import {
  OneClickService,
  OpenAPI,
} from "@defuse-protocol/one-click-sdk-typescript";

/**
 * 1Click by way of this site: the Netlify function there (the dev server's
 * proxy in development) adds the API key, which the browser never sees.
 * Import `OneClickService` from here, never from the SDK, so no request goes
 * out before this is set.
 */
OpenAPI.BASE = "/api/1click";

export { OneClickService };
