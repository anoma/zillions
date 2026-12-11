// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { OrchardNotice } from "./OrchardNotice";
import { PrivacyNotice } from "./PrivacyNotice";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, ...props }: { to: string }) => <a href={to} {...props} />,
}));

afterEach(cleanup);

test("the Orchard notice says what it takes from Orchard shows, and links to the migration", () => {
  const { container, rerender } = render(<OrchardNotice canMigrate={true} />);
  expect(screen.getByText("This payment draws on Orchard")).toBeTruthy();
  expect(container.textContent).toContain(
    "The amount it takes from Orchard will show on-chain. Move your funds to Ironwood first to keep it private.",
  );
  expect(
    screen.getByRole("link", { name: "Move to Ironwood" }).getAttribute("href"),
  ).toBe("/migrate");
  expect(container.textContent).toContain("closed Orchard to new funds");

  // Too little left in Orchard to migrate: nothing to send the user to.
  rerender(<OrchardNotice canMigrate={false} />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(container.textContent).not.toContain("Move your funds");
});

test("the privacy notice says when Orchard makes the amount public", () => {
  const notice = (props: Partial<Parameters<typeof PrivacyNotice>[0]>) => {
    const { container, unmount } = render(
      <PrivacyNotice
        transparentFrom={false}
        transparentTo={false}
        {...props}
      />,
    );
    const text = container.textContent;
    unmount();
    return text;
  };
  expect(notice({})).toBe("This transfer is shielded");
  expect(notice({ fromOrchard: true })).toBe(
    "This transfer is shielded, but what it takes from Orchard is public",
  );
  expect(notice({ transparentTo: true })).toBe(
    "This transfer is partly shielded",
  );
  expect(notice({ transparentFrom: true, transparentTo: true })).toBe(
    "This transfer is transparent",
  );
});
