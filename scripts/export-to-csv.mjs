// Turn a Wardrobe HQ export JSON into one CSV per tab, for manual restore via Sheets' File → Import.
// Usage: node scripts/export-to-csv.mjs <export.json> <output-dir>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , input, outDir] = process.argv;
if (!input || !outDir) {
  console.error("Usage: node scripts/export-to-csv.mjs <export.json> <output-dir>");
  process.exit(1);
}
const data = JSON.parse(readFileSync(input, "utf8"));
mkdirSync(outDir, { recursive: true });
const cell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
for (const [tab, rows] of Object.entries(data.tabs ?? {})) {
  const file = join(outDir, `${tab.replace(/[^\w.-]+/g, "_")}.csv`);
  writeFileSync(file, rows.map((r) => r.map(cell).join(",")).join("\n") + "\n");
  console.log(`${tab}: ${rows.length} rows -> ${file}`);
}
