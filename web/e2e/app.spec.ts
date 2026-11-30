import { expect, test, type Page } from "@playwright/test";

const API = "http://localhost:8787";

async function reset() {
  await fetch(`${API}/__reset`, { method: "POST" });
}

async function confirmAllAvailable(page: Page) {
  await page.goto("#/reconcile");
  await expect(page.getByRole("button", { name: "All available" }).first()).toBeVisible();
  for (const b of await page.getByRole("button", { name: "All available" }).all()) await b.click();
  await page.getByRole("button", { name: /Save \d+ changes/ }).click();
  await expect(page.getByText(/Saved \d+ items/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Safe" })).toBeVisible();
}

const fit = (page: Page, bucket: string) => page.locator(`#fit-${bucket}`);
const piece = (page: Page, bucket: string, name: string) => fit(page, bucket).getByRole("button", { name: `${name}: swap or details` });

test.beforeEach(async () => {
  await reset();
});

test("first run asks what's available; then each style shows one whole fit", async ({ page }) => {
  await page.goto("#/today");
  await expect(page.getByRole("heading", { name: "Mark what's available" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wore this" })).toHaveCount(0);
  await page.getByRole("button", { name: "Go through the closet" }).click();
  await expect(page.getByRole("button", { name: "All available" }).first()).toBeVisible();
  for (const b of await page.getByRole("button", { name: "All available" }).all()) await b.click();
  await page.getByRole("button", { name: /Save \d+ changes/ }).click();
  await expect(page.getByRole("tab", { name: "Safe" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Wore this" })).toHaveCount(3);
  await expect(fit(page, "Safe").getByRole("button", { name: "Another fit, 2 more" })).toBeVisible();
  // The retired item's fit is never offered even though everything is available.
  await expect(fit(page, "Wildcard").getByRole("button", { name: "Another fit, 1 more" })).toBeAttached();
});

test("flipping a piece to the wash removes every fit with it, and it stays that way after reload", async ({ page }) => {
  await confirmAllAvailable(page);
  await expect(piece(page, "Safe", "Dark-wash test jeans")).toBeVisible();
  await fit(page, "Safe").getByRole("switch", { name: "Dark-wash test jeans available" }).click();
  await expect(page.getByText("Dark-wash test jeans marked dirty")).toBeVisible();
  for (const b of ["Safe", "Styled", "Wildcard"]) await expect(piece(page, b, "Dark-wash test jeans")).toHaveCount(0);
  await page.reload();
  await expect(piece(page, "Safe", "Black test tee with back graphic")).toBeVisible();
  for (const b of ["Safe", "Styled", "Wildcard"]) await expect(piece(page, b, "Dark-wash test jeans")).toHaveCount(0);
  await page.getByRole("link", { name: /Laundry/ }).click();
  await expect(page.locator(".row-title", { hasText: "Dark-wash test jeans" })).toBeVisible();
});

test("wore this keeps jeans available and washes the tee; a partial load restores only what's selected", async ({ page }) => {
  await confirmAllAvailable(page);
  await fit(page, "Safe").getByRole("button", { name: "Wore this" }).click();
  const sheet = page.getByRole("dialog", { name: "Wore this" });
  await expect(sheet.getByRole("radiogroup", { name: "After wearing Dark-wash test jeans" }).getByRole("radio", { name: "Still available" })).toHaveAttribute("aria-checked", "true");
  await expect(sheet.getByRole("radiogroup", { name: "After wearing White test tee" }).getByRole("radio", { name: "Dirty" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved what you wore")).toBeVisible();

  await page.goto("#/closet/FX-B01");
  await expect(page.getByRole("switch", { name: "Dark-wash test jeans available" })).toHaveAttribute("aria-checked", "true");

  await page.goto("#/closet/FX-T01");
  await page.getByRole("switch", { name: "Black test tee with back graphic available" }).click();
  await expect(page.getByRole("switch", { name: "Black test tee with back graphic available" })).toHaveAttribute("aria-checked", "false");
  await page.goto("#/laundry");
  await page.getByRole("button", { name: "White test tee is clean" }).click();
  await expect(page.getByText("White test tee is clean", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".row-title", { hasText: "Black test tee with back graphic" })).toBeVisible();
  await expect(page.locator(".row-title", { hasText: "White test tee" })).toHaveCount(0);
});

test("the fit you wore stays on Today, even after reload, until you change it", async ({ page }) => {
  await confirmAllAvailable(page);
  await fit(page, "Safe").getByRole("button", { name: "Wore this" }).click();
  await page.getByRole("dialog", { name: "Wore this" }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Wearing today" })).toBeVisible();
  await expect(page.getByRole("button", { name: "White test tee: details" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "White test tee available" })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("tab", { name: "Safe" })).toHaveCount(0);
  await expect(page.getByText("Saved what you wore")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Wearing today" })).toBeVisible();
  await page.getByRole("button", { name: "Change fit" }).click();
  await expect(page.getByText("Today's fit cleared")).toBeVisible();
  await expect(page.getByRole("button", { name: "Wore this" })).toHaveCount(3);
  await expect(piece(page, "Safe", "White test tee")).toBeVisible();
});

test("socks are never part of a fit", async ({ page }) => {
  await confirmAllAvailable(page);
  await expect(piece(page, "Safe", "White test tee")).toBeVisible();
  await expect(page.getByText(/socks/i)).toHaveCount(0);
  await page.goto("#/closet");
  await expect(page.getByRole("switch").first()).toBeVisible();
  await expect(page.getByText(/socks/i)).toHaveCount(0);
});

test("a failed save is shown, rolled back, and can be retried without double-recording", async ({ page }) => {
  await confirmAllAvailable(page);
  await fetch(`${API}/__fail?method=append`, { method: "POST" });
  await page.goto("#/closet/FX-T02");
  const sw = page.getByRole("switch", { name: "White test tee available" });
  await sw.click();
  await expect(page.getByText(/Not saved/)).toBeVisible();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(page.getByRole("switch", { name: "White test tee available" })).toHaveAttribute("aria-checked", "false");
});

test("undo restores the previous state and keeps history", async ({ page }) => {
  await confirmAllAvailable(page);
  await page.goto("#/closet/FX-L01");
  const sw = page.getByRole("switch", { name: "Dark-green test quarter-zip available" });
  await sw.click();
  await page.locator(".toast", { hasText: "marked dirty" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(/Undid:/)).toBeVisible();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.getByText("History").click();
  await expect(page.locator(".history li.cancelled")).toHaveCount(1);
});

test("another walks the saved pool and ends in an honest empty state", async ({ page }) => {
  await confirmAllAvailable(page);
  const safe = fit(page, "Safe");
  await safe.getByRole("button", { name: "Another fit, 2 more" }).click();
  await safe.getByRole("button", { name: "Another fit, 1 more" }).click();
  await safe.getByRole("button", { name: "Another fit", exact: true }).click();
  await expect(safe.getByRole("heading", { name: "No Safe fit available" })).toBeVisible();
  await safe.getByRole("button", { name: "Start over" }).click();
  await expect(safe.getByRole("button", { name: "Another fit, 2 more" })).toBeVisible();
});

test("tapping a piece offers suggested swaps first and marks the swap", async ({ page }) => {
  await confirmAllAvailable(page);
  await page.getByRole("tab", { name: "Styled" }).click();
  await piece(page, "Styled", "Dark-wash test jeans").click();
  const dialog = page.getByRole("dialog", { name: "Swap" });
  await expect(dialog.getByRole("heading", { name: "Suggested swaps" })).toBeVisible();
  await dialog.getByRole("button", { name: /Khaki test chinos/ }).click();
  await expect(piece(page, "Styled", "Khaki test chinos")).toBeVisible();
  await expect(fit(page, "Styled")).toContainText("Your swap of");
});

test("touch targets are at least 36px and nothing scrolls sideways", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone-webkit");
  await confirmAllAvailable(page);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button, a.tab, [role=radio], [role=switch]")]
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => ({ text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30), h: el.getBoundingClientRect().height, w: el.getBoundingClientRect().width }))
      .filter((b) => b.h < 36 || b.w < 36),
  );
  expect(small).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("manifest, icons and assets resolve under the /wardrobe-hq/ base path", async ({ page, request }) => {
  await page.goto("#/today");
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifestUrl = new URL(manifestHref!, page.url()).toString();
  expect(manifestUrl).toContain("/wardrobe-hq/manifest.webmanifest");
  const manifest = await (await request.get(manifestUrl)).json();
  expect(manifest.start_url).toBe("./#/today");
  expect(manifest.scope).toBe("./");
  for (const icon of manifest.icons) expect((await request.get(new URL(icon.src, manifestUrl).toString())).status()).toBe(200);
});

test("one tap marks everything available from first run, with undo", async ({ page }) => {
  await page.goto("#/today");
  await page.getByRole("button", { name: "Everything's available" }).click();
  await expect(page.getByText(/Marked \d+ items available/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Wore this" })).toHaveCount(3);
  await page.locator(".toast", { hasText: "available" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Mark what's available" })).toBeVisible();
});

test("everything's clean brings every dirty item back in one tap", async ({ page }) => {
  await confirmAllAvailable(page);
  for (const id of ["FX-T01", "FX-T02"]) {
    await page.goto(`#/closet/${id}`);
    await page.getByRole("switch").first().click();
    await expect(page.getByRole("switch").first()).toHaveAttribute("aria-checked", "false");
  }
  await page.goto("#/laundry");
  await expect(page.locator(".row-title", { hasText: "White test tee" })).toBeVisible();
  await page.getByRole("button", { name: "Everything's clean" }).click();
  await expect(page.getByText(/Everything's clean \(/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing dirty" })).toBeVisible();
});

test("add dirty clothes from the laundry tab", async ({ page }) => {
  await confirmAllAvailable(page);
  await page.goto("#/laundry");
  await expect(page.getByRole("heading", { name: "Nothing dirty" })).toBeVisible();
  await page.getByRole("button", { name: "Add dirty clothes" }).click();
  const sheet = page.getByRole("dialog", { name: "Add dirty clothes" });
  await sheet.getByRole("searchbox").fill("khaki");
  await sheet.getByRole("button", { name: "Khaki test chinos is dirty" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".row-title", { hasText: "Khaki test chinos" })).toBeVisible();
});

test("rapid toggling in the closet settles on what was tapped and survives reload", async ({ page }) => {
  await page.goto("#/closet");
  await expect(page.getByText(/not confirmed yet/)).toBeVisible();
  const switches = page.getByRole("switch");
  await expect(switches.first()).toBeVisible();
  const n = Math.min(8, await switches.count());
  for (let i = 0; i < n; i++) await switches.nth(i).click();
  for (let i = 0; i < n; i++) await expect(switches.nth(i)).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".saving")).toHaveCount(0);
  for (let i = 0; i < n; i++) await expect(switches.nth(i)).toHaveAttribute("aria-checked", "true");
  await page.reload();
  for (let i = 0; i < n; i++) await expect(page.getByRole("switch").nth(i)).toHaveAttribute("aria-checked", "true");
});

test("closet offers one tap to mark everything unconfirmed as available", async ({ page }) => {
  await page.goto("#/closet");
  await page.getByRole("button", { name: "Mark them available" }).click();
  await expect(page.getByText(/Marked \d+ items available/)).toBeVisible();
  await expect(page.getByText(/not confirmed yet/)).toHaveCount(0);
});
