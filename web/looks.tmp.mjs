import { webkit, devices } from "@playwright/test";
const out = process.argv[2];
const browser = await webkit.launch();
for (const look of ["editorial", "native", "hybrid"]) {
  const ctx = await browser.newContext({ ...devices["iPhone 13"], colorScheme: "light" });
  const page = await ctx.newPage();
  const base = "http://localhost:5173/wardrobe-hq/";
  const go = async (h, name, fn) => { await page.goto(base + h); await page.waitForTimeout(600); await page.evaluate((l) => { document.documentElement.dataset.look = l; }, look); await page.waitForTimeout(400); if (fn) await fn(); await page.screenshot({ path: `${out}/${look}-${name}.png` }); };
  await go("#/today", "1-today", async () => { await page.getByRole("tab", { name: "Styled" }).click(); await page.waitForTimeout(700); });
  await go("#/closet", "2-closet");
  await go("#/closet/FX-L01", "3-item");
  await go("#/today", "4-wore", async () => { await page.getByRole("button", { name: "Wore this" }).first().click(); await page.waitForTimeout(500); });
  await ctx.close();
}
await browser.close();
