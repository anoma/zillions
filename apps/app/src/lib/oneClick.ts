import {
  OneClickService,
  OpenAPI,
  type GetExecutionStatusResponse,
  type QuoteRequest,
  type QuoteResponse,
} from "@defuse-protocol/one-click-sdk-typescript";

/**
 * 1Click by way of our proxy at `VITE_ONE_CLICK_URL`, a service of its own: it
 * adds the API key, which the browser never sees. Without a trailing slash, as
 * each path brings its own. Import from here, never from the SDK, so no
 * request goes out before this is set.
 */
const BASE = `${import.meta.env.VITE_ONE_CLICK_URL ?? ""}`.replace(/\/$/, "");
OpenAPI.BASE = BASE;

export { OneClickService };

/**
 * A quote as the proxy returns it: with the token that alone lets this wallet
 * ask about the swap at its deposit address.
 */
export type AccessibleQuoteResponse = QuoteResponse & { accessToken: string };

/**
 * 1Click's proxied endpoints that differ from the SDK's: a quote comes with
 * its swap's access token, and a status is asked for with it.
 */
export const OneClickProxy = {
  /** A quote for `request`, refused if it has no access token to track it by. */
  async getQuote(request: QuoteRequest): Promise<AccessibleQuoteResponse> {
    const response: QuoteResponse & { accessToken?: unknown } =
      await OneClickService.getQuote(request);
    // Without it the swap could be made but never followed: refused before
    // anything is deposited.
    if (typeof response.accessToken !== "string") {
      throw new Error("The swap proxy sent a quote with no access token");
    }
    return { ...response, accessToken: response.accessToken };
  },

  /**
   * 1Click's status for the swap at `depositAddress` (and `depositMemo`, where
   * the address is shared), asked for with its `accessToken`. Not the SDK's
   * call: that one can't carry the token.
   */
  async getExecutionStatus(
    depositAddress: string,
    accessToken: string,
    depositMemo?: string,
    signal?: AbortSignal,
  ): Promise<GetExecutionStatusResponse> {
    const query = new URLSearchParams({ depositAddress });
    if (depositMemo !== undefined) query.set("depositMemo", depositMemo);
    const response = await fetch(`${BASE}/v0/status?${query}`, {
      headers: {
        accept: "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      signal,
    });
    if (!response.ok) {
      const { message } = await response.json().catch(() => ({}));
      throw new Error(
        `Swap status: ${response.status} ${message ?? response.statusText}`,
      );
    }
    return response.json();
  },
};
