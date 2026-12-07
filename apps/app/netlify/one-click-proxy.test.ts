import { expect, test, vi } from "vitest";
import { handleOneClick, swapAccessToken } from "./one-click-proxy";

const secrets = { jwt: "jwt", depositAddressSecret: "s".repeat(32) };
const token = (address: string) =>
  swapAccessToken(secrets.depositAddressSecret, address);

/** A 1Click that answers every request with `body`, and records them. */
function oneClick(body: unknown = {}, status = 200) {
  return vi.fn(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
}

const status = (query: string, authorization?: string) =>
  new Request(`https://app.test/api/1click/v0/status?${query}`, {
    headers: authorization ? { authorization } : {},
  });

test("adds the access token of its deposit address to a quote", async () => {
  const upstream = oneClick({ quote: { depositAddress: "t1abc" } });
  const response = await handleOneClick(
    new Request("https://app.test/api/1click/v0/quote", {
      method: "POST",
      body: "{}",
      headers: { "content-type": "application/json" },
    }),
    secrets,
    upstream,
  );
  expect(await response.json()).toEqual({
    quote: { depositAddress: "t1abc" },
    accessToken: token("t1abc"),
  });
  const [url, init] = upstream.mock.calls[0];
  expect(String(url)).toBe("https://1click.chaindefuser.com/v0/quote");
  expect(new Headers(init?.headers).get("authorization")).toBe("Bearer jwt");
});

test("passes a quote error back as 1Click sent it", async () => {
  const response = await handleOneClick(
    new Request("https://app.test/api/1click/v0/quote", {
      method: "POST",
      body: "{}",
    }),
    secrets,
    oneClick({ message: "Amount is too low" }, 400),
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ message: "Amount is too low" });
});

test("tells a swap's status to the holder of its access token", async () => {
  const upstream = oneClick({ status: "SUCCESS" });
  const response = await handleOneClick(
    status("depositAddress=t1abc", `Bearer ${token("t1abc")}`),
    secrets,
    upstream,
  );
  expect(response.status).toBe(200);
  const [url, init] = upstream.mock.calls[0];
  expect(String(url)).toBe(
    "https://1click.chaindefuser.com/v0/status?depositAddress=t1abc",
  );
  // The API key goes on in place of the access token.
  expect(new Headers(init?.headers).get("authorization")).toBe("Bearer jwt");
});

test.each([
  ["no token", "depositAddress=t1abc", undefined],
  ["another swap's token", "depositAddress=t1abc", `Bearer ${token("t1xyz")}`],
  [
    "a token of another secret",
    "depositAddress=t1abc",
    `Bearer ${swapAccessToken("x".repeat(32), "t1abc")}`,
  ],
  ["a malformed token", "depositAddress=t1abc", "Bearer a.b c"],
  ["the API key", "depositAddress=t1abc", "Bearer jwt"],
])("refuses a status asked for with %s", async (_, query, authorization) => {
  const upstream = oneClick();
  const response = await handleOneClick(
    status(query, authorization),
    secrets,
    upstream,
  );
  expect(response.status).toBe(401);
  expect(upstream).not.toHaveBeenCalled();
});

test("refuses a status for two deposit addresses with one's token", async () => {
  const upstream = oneClick();
  const response = await handleOneClick(
    status(
      "depositAddress=t1abc&depositAddress=t1xyz",
      `Bearer ${token("t1abc")}`,
    ),
    secrets,
    upstream,
  );
  expect(response.status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
});

test("sends on only the status query it checked", async () => {
  const upstream = oneClick();
  await handleOneClick(
    status("depositAddress=t1abc&other=1", `Bearer ${token("t1abc")}`),
    secrets,
    upstream,
  );
  expect(String(upstream.mock.calls[0][0])).toBe(
    "https://1click.chaindefuser.com/v0/status?depositAddress=t1abc",
  );
});

test("serves nothing without both secrets, or with a short one", async () => {
  for (const missing of [
    { ...secrets, jwt: undefined },
    { ...secrets, depositAddressSecret: undefined },
    { ...secrets, depositAddressSecret: "short" },
  ]) {
    const upstream = oneClick();
    const response = await handleOneClick(
      new Request("https://app.test/api/1click/v0/tokens"),
      missing,
      upstream,
    );
    expect(response.status).toBe(500);
    expect(upstream).not.toHaveBeenCalled();
  }
});

test("refuses other paths and methods", async () => {
  const upstream = oneClick();
  const other = await handleOneClick(
    new Request("https://app.test/api/1click/v0/deposit/submit", {
      method: "POST",
    }),
    secrets,
    upstream,
  );
  expect(other.status).toBe(404);
  const wrong = await handleOneClick(
    new Request("https://app.test/api/1click/v0/quote"),
    secrets,
    upstream,
  );
  expect(wrong.status).toBe(405);
  expect(wrong.headers.get("allow")).toBe("POST");
  expect(upstream).not.toHaveBeenCalled();
});
