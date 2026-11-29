// Renders the app icon SVG to the PNG sizes the manifest and iOS need.
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const glyph = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
    <path d="M256 150c-22 0-38 16-38 36 0 16 10 26 26 33l12 6" stroke-width="22"/>
    <path d="M256 225L96 318c-14 8-9 30 8 30h304c17 0 22-22 8-30L256 225z" stroke-width="22"/>
    <rect x="186" y="300" width="140" height="22" rx="11" fill="#d9a441" stroke="none"/>
  </g>`;
const svg = (scale, rounded) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="#2c5a4c"/>
  ${glyph(scale)}
</svg>`;

const out = "web/public/icons";
writeFileSync(`${out}/icon.svg`, svg(1, true));
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function render(name, size, scale, rounded) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(scale, rounded).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
  await page.screenshot({ path: `${out}/${name}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await render("icon-192.png", 192, 1, true);
await render("icon-512.png", 512, 1, true);
await render("icon-maskable-512.png", 512, 0.72, false);
await render("apple-touch-icon.png", 180, 0.9, false);
await browser.close();
console.log("icons written");
