import { expect } from "@playwright/test";
import { account, test } from "./fixtures";

// The fake chain (chain.ts) holds 0.01 ZEC in one transparent coin and nothing shielded.

test.describe("not connected", () => {
  test.use({ connected: false });

  test("connecting on arrival shows the balances", async ({ page }) => {
    await page.goto("/");
    const balance = page.getByRole("region", { name: "Total balance" });
    await expect(balance).toContainText("0.01 ZEC");
    await expect(
      balance.getByRole("heading", { name: "Shielded" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Shield" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Unshield" })).toHaveCount(0);
    await expect(page.getByText("No transactions yet")).toBeVisible();

    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByRole("dialog", { name: "Account" })).toContainText(
      "0.01 ZEC",
    );
  });
});

test("switching account is left to the keychain", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page
    .getByRole("dialog", { name: "Account" })
    .getByRole("button", { name: "Switch" })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (globalThis as { switchRequests?: unknown[] }).switchRequests,
      ),
    )
    .toHaveLength(1);
});

test("receive shows a shielded address, then the transparent one", async ({
  page,
}) => {
  await page.goto("/receive");
  const address = page.getByRole("button", { name: /^u1/ });
  await expect(address).toBeVisible();
  await page.getByRole("radio", { name: "Transparent" }).click();
  const copy = page.getByRole("button", {
    name: account.transparent.slice(0, 8),
  });
  await expect(copy).toBeVisible();
  await expect(
    page.getByRole("img", { name: "QR code of your transparent address" }),
  ).toBeVisible();
});

test("send checks the amount and the recipient", async ({ page }) => {
  await page.goto("/send");
  const amount = page.getByRole("textbox", { name: "Amount in ZEC" });
  const submit = page.getByRole("button", { name: /^Send/ });

  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Set an amount");

  await amount.fill("1");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Insufficient balance");

  await page.getByRole("radio", { name: "Transparent" }).click();
  // The fake chain's 0.01 ZEC less the 0.00015 fee: what Max fills in.
  await expect(page.getByText("Available: 0.00985 ZEC")).toBeVisible();
  await amount.fill("0.001");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Set a recipient");

  await page.getByRole("textbox", { name: "To" }).fill("not-an-address");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Not a valid Zcash address");

  await page.getByRole("button", { name: /^Use all of it/ }).click();
  await expect(amount).toHaveValue("0.00985");
});

test("shield hands the keychain its plan and stops at a refused approval", async ({
  page,
}) => {
  await page.goto("/shield");
  await expect(page.getByText("All your transparent funds")).toBeVisible();
  const submit = page.getByRole("button", { name: "Shield 0.01 ZEC" });
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Rejected in the keychain");
  expect(
    await page.evaluate(
      () => (globalThis as { sendRequests?: unknown[] }).sendRequests,
    ),
  ).toMatchObject([
    // The plan the page showed, for the keychain to build as it is.
    {
      signer: account.transparent,
      proposal: expect.stringMatching(/^[A-Za-z0-9+/]+=*$/),
    },
  ]);
});

test("a round of payment links is one transaction for the keychain", async ({
  page,
}) => {
  await page.goto("/send");
  await page.getByRole("radio", { name: "Transparent" }).click();
  await page.getByLabel("Payment link", { exact: true }).click();
  await page.getByRole("button", { name: "Need more than one link?" }).click();
  await page.getByRole("spinbutton", { name: /Number of links/ }).fill("3");
  await page.getByRole("textbox", { name: "Amount in ZEC" }).fill("0.001");
  await expect(page.getByText("Links (3 × 0.001 ZEC)")).toBeVisible();
  await expect(page.getByText("Claim fees")).toBeVisible();
  await page.getByRole("button", { name: "Create 3 payment links" }).click();
  await expect(page.getByRole("alert")).toHaveText("Rejected in the keychain");
  expect(
    await page.evaluate(
      () => (globalThis as { sendRequests?: unknown[] }).sendRequests,
    ),
  ).toHaveLength(1);
});

test("unshield has nothing shielded to move", async ({ page }) => {
  await page.goto("/unshield");
  await page.getByRole("textbox", { name: "Amount in ZEC" }).fill("0.001");
  await expect(page.getByText("Insufficient balance")).toBeVisible();
});

test("the nav reaches every page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation").first();
  await nav.getByRole("link", { name: "Transactions" }).click();
  await expect(
    page.getByRole("heading", { name: "Transactions" }),
  ).toBeVisible();
  await expect(page.getByText("No transactions yet")).toBeVisible();
  await nav.getByRole("link", { name: "Receive" }).click();
  await expect(page.getByRole("heading", { name: "Receive" })).toBeVisible();
  await nav.getByRole("link", { name: "Send" }).click();
  await expect(page.getByRole("heading", { name: "Send" })).toBeVisible();
});

test("dark mode toggles from the sidebar and sticks", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await expect(page.getByRole("switch", { name: "Dark mode" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("dark mode follows the system until chosen", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("dark mode is in the more menu", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    // The unlabelled kebab, the header's last button; it opens on hover.
    await page.getByRole("banner").getByRole("button").last().hover();
    await page.getByRole("switch", { name: "Dark mode" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});
