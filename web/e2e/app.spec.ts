import { expect, test, type Page } from "@playwright/test";

const API = "http://localhost:8787";

async function reset() {
  await fetch(`${API}/__reset`, { method: "POST" });
}

async function confirmAllClean(page: Page) {
  await page.goto("#/reconcile");
  for (const b of await page.getByRole("button", { name: "All clean" }).all()) await b.click();
  await page.getByRole("button", { name: /Save \d+ changes/ }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByText(/Saved availability for/)).toBeVisible();
}

function card(page: Page, bucket: string) {
  return page.getByRole("region", { name: `${bucket} outfit` });
}

test.beforeEach(async () => {
  await reset();
});

test("first run hides outfits with unconfirmed pieces, then shows exactly three", async ({ page }) => {
  await page.goto("#/today");
  await expect(page.getByText("Confirm what's clean")).toBeVisible();
  await expect(card(page, "Safe")).toContainText("hidden: an unconfirmed piece");
  await expect(page.getByRole("button", { name: "Wore this" })).toHaveCount(0);
  await confirmAllClean(page);
  await expect(page.getByRole("button", { name: "Wore this" })).toHaveCount(3);
  for (const b of ["Safe", "Styled", "Wildcard"]) await expect(card(page, b)).toContainText("Option 1 of");
  // Retired item's outfit is hidden even though everything is clean.
  await expect(card(page, "Wildcard")).toContainText("Option 1 of 2");
});

test("marking a piece dirty removes every outfit with it, and it stays dirty after reload", async ({ page }) => {
  await confirmAllClean(page);
  const safe = card(page, "Safe");
  await expect(safe).toContainText("FX-B01");
  await safe.getByRole("button", { name: /Dark-wash test jeans/ }).click();
  await page.getByRole("button", { name: "Mark dirty" }).click();
  await expect(page.getByText(/Marked .* dirty/)).toBeVisible();
  for (const b of ["Safe", "Styled", "Wildcard"]) await expect(card(page, b)).not.toContainText("FX-B01");
  await page.reload();
  await expect(card(page, "Safe")).toContainText("FX-T01");
  for (const b of ["Safe", "Styled", "Wildcard"]) await expect(card(page, b)).not.toContainText("FX-B01");
  await page.getByRole("link", { name: /Laundry/ }).click();
  await expect(page.locator(".item-desc", { hasText: "Dark-wash test jeans (fixture)" })).toBeVisible();
});

test("wore this keeps reusable jeans available and sends the tee to laundry; partial wash restores only selected", async ({ page }) => {
  await confirmAllClean(page);
  await card(page, "Safe").getByRole("button", { name: "Wore this" }).click();
  const sheet = page.getByRole("dialog", { name: "Wore this" });
  await expect(sheet.getByRole("radiogroup", { name: /After wearing Dark-wash test jeans/ }).getByRole("radio", { name: "Can rewear" })).toHaveAttribute("aria-checked", "true");
  await expect(sheet.getByRole("radiogroup", { name: /After wearing White test tee/ }).getByRole("radio", { name: "To laundry" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Record outfit" }).click();
  await expect(page.getByText("Recorded what you wore")).toBeVisible();

  await page.goto("#/closet/FX-B01");
  await expect(page.getByRole("radio", { name: "Worn, still OK" })).toHaveAttribute("aria-checked", "true");

  // Make a second item dirty, then wash only the tee.
  await page.goto("#/closet/FX-T01");
  await page.getByRole("radio", { name: "Dirty" }).click();
  await expect(page.getByText(/Dirty$/).first()).toBeVisible();
  await page.goto("#/laundry/wash");
  await page.getByRole("checkbox", { name: /White test tee/ }).check();
  await page.getByRole("button", { name: "Mark 1 item clean" }).click();
  await expect(page.getByText("Marked 1 item clean")).toBeVisible();
  await expect(page.locator(".item-desc", { hasText: "Black test tee with back graphic (fixture)" })).toBeVisible();
  await expect(page.locator(".item-desc", { hasText: "White test tee (fixture)" })).toHaveCount(0);
});

test("a failed save is shown, rolled back, and can be retried without double-recording", async ({ page }) => {
  await confirmAllClean(page);
  await fetch(`${API}/__fail?method=append`, { method: "POST" });
  await page.goto("#/closet/FX-T02");
  await page.getByRole("radio", { name: "Dirty" }).click();
  await expect(page.getByText(/Not saved/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Clean" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("radio", { name: "Dirty" })).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(page.getByRole("radio", { name: "Dirty" })).toHaveAttribute("aria-checked", "true");
});

test("undo restores the previous state and keeps history", async ({ page }) => {
  await confirmAllClean(page);
  await page.goto("#/closet/FX-L01");
  await page.getByRole("radio", { name: "Dirty" }).click();
  await page.locator(".toast", { hasText: "Dark-green test quarter-zip (fixture): Dirty" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(/Undid:/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Clean" })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".history li.cancelled")).toHaveCount(1);
});

test("show another walks the saved pool and ends in an honest empty state", async ({ page }) => {
  await confirmAllClean(page);
  const safe = card(page, "Safe");
  await expect(safe).toContainText("Option 1 of 3");
  await safe.getByRole("button", { name: "Show another" }).click();
  await expect(safe).toContainText("Option 2 of 3");
  await safe.getByRole("button", { name: "Show another" }).click();
  await safe.getByRole("button", { name: "Show another" }).click();
  await expect(safe).toContainText("No Safe option available right now");
  await safe.getByRole("button", { name: "Show skipped again" }).click();
  await expect(safe).toContainText("Option 1 of 3");
});

test("swapping a piece prefers approved substitutions and labels the outfit as edited", async ({ page }) => {
  await confirmAllClean(page);
  const styled = card(page, "Styled");
  await styled.getByRole("button", { name: /Dark-wash test jeans/ }).click();
  const dialog = page.getByRole("dialog", { name: "This piece" });
  await expect(dialog.getByText("Approved swaps")).toBeVisible();
  await dialog.getByRole("button", { name: /Khaki test chinos/ }).click();
  await expect(styled).toContainText("Your edit — not styled");
  await expect(styled).toContainText("FX-B02");
});

test("touch targets are at least 36px and the layout does not scroll sideways", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone-webkit");
  await confirmAllClean(page);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button, a.tab, [role=radio]")]
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => ({ text: (el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 30), h: el.getBoundingClientRect().height, w: el.getBoundingClientRect().width }))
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
