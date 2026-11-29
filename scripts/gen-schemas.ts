// Writes machine-readable JSON Schemas for the data contract to docs/schemas/.
// `--check` fails if the committed files are out of date.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { z } from "zod";
import {
  ActivitySheetRow,
  BatchImport,
  BatchSheetRow,
  CandidateSheetRow,
  InsightSheetRow,
  ItemExtrasSheetRow,
  OperationRequest,
  SettingsSheetRow,
} from "../shared/src/index.ts";

const schemas: Record<string, z.ZodType> = {
  "batch-import": BatchImport,
  "operation-request": OperationRequest,
  "activity-row": ActivitySheetRow,
  "item-extras-row": ItemExtrasSheetRow,
  "settings-row": SettingsSheetRow,
  "batches-row": BatchSheetRow,
  "candidates-row": CandidateSheetRow,
  "insights-row": InsightSheetRow,
};

const check = process.argv.includes("--check");
let stale = 0;
for (const [name, schema] of Object.entries(schemas)) {
  const json = { $id: `wardrobe-hq/${name}.schema.json`, ...z.toJSONSchema(schema, { unrepresentable: "any", io: "input" }) };
  const path = `docs/schemas/${name}.schema.json`;
  const text = `${JSON.stringify(json, null, 2)}\n`;
  if (check) {
    if (!existsSync(path) || readFileSync(path, "utf8") !== text) {
      console.error(`stale: ${path}`);
      stale++;
    }
  } else writeFileSync(path, text);
}
if (check && stale) process.exit(1);
console.log(check ? "schemas up to date" : `wrote ${Object.keys(schemas).length} schemas`);
