import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Runtime a11y smoke for the local dashboard.
 * Requires dash on 127.0.0.1:8787 (bun run dash).
 * WCAG 2.2 AA tags via axe — engineering evidence, not certification.
 */
test.describe("dashboard axe + keyboard", () => {
  test("home has no serious/critical axe violations (wcag2a/aa + 2.2)", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "ai-burn" })).toBeVisible();
    await expect(page.locator("#status")).toBeVisible();

    // Wait for initial summary load (status leaves "Loading…")
    await expect(page.locator("#status")).not.toHaveText("Loading…", {
      timeout: 15_000,
    });

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();

    const blockers = results.violations.filter((v) =>
      ["critical", "serious"].includes(v.impact ?? ""),
    );

    expect(
      blockers,
      blockers
        .map(
          (v) =>
            `${v.id} [${v.impact}] ${v.help} — ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(">"))
              .join("; ")}`,
        )
        .join("\n") || "none",
    ).toEqual([]);
  });

  test("skip link and primary forms are keyboard-reachable", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("#status")).not.toHaveText("Loading…", {
      timeout: 15_000,
    });

    await page.keyboard.press("Tab");
    const skip = page.locator(".skip-link");
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();

    await page.locator("#days").focus();
    await expect(page.locator("#days")).toBeFocused();

    await page.locator("#csv").focus();
    await expect(page.locator("#csv")).toBeFocused();

    await page.locator("#session-project").focus();
    await expect(page.locator("#session-project")).toBeFocused();

    // Client validation focuses field + exposes alert
    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.locator("#form-error")).toBeVisible();
    await expect(page.locator("#session-project")).toBeFocused();
    await expect(page.locator("#session-project")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});
