import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const html = readFileSync(
  join(import.meta.dir, "../src/dash/public/index.html"),
  "utf8",
);

describe("dashboard a11y contract", () => {
  test("has lang, h1, skip link, main landmark", () => {
    expect(html).toContain('lang="en"');
    expect(html).toContain("<h1");
    expect(html).toContain('href="#main"');
    expect(html).toContain('id="main"');
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"');
  });

  test("forms use fieldsets and labeled controls", () => {
    expect(html).toContain("<fieldset");
    expect(html).toContain("<legend");
    expect(html).toContain('for="csv"');
    expect(html).toContain('id="csv"');
    expect(html).toContain('for="session-project"');
    expect(html).toContain('id="session-project"');
    expect(html).toContain('for="days"');
    expect(html).toContain('id="days"');
    expect(html).toContain("novalidate");
    expect(html).toContain('tabindex="-1"');
    expect(html).not.toContain("placeholder=");
  });

  test("chart has screen-reader table path", () => {
    expect(html).toContain('id="chart-table"');
    expect(html).toContain('aria-hidden="true"');
  });
});
