/**
 * TEST DATA ONLY. Invented garments with FX- IDs for automated tests, the local mock
 * server and end-to-end tests. Never written to the production spreadsheet.
 */
import {
  ACTIVITY_COLUMNS,
  BATCH_COLUMNS,
  CANDIDATE_COLUMNS,
  CURRENT_COLUMNS,
  INSIGHT_COLUMNS,
  ITEM_EXTRAS_COLUMNS,
  SETTINGS_COLUMNS,
  addDays,
  type SheetSnapshot,
} from "../shared/src/index.ts";

export interface FixtureOptions {
  /** Local date the ready test batch is for. */
  today: string;
  timezone?: string;
  /** Include the app-owned tabs (false simulates a sheet before setup). */
  withAppTabs?: boolean;
}

const INVENTORY_HEADER = [
  "Garment ID",
  "Category",
  "Description",
  "Fit",
  "Style Preference",
  "Condition",
  "Notes",
  "Status",
  "Last Updated",
  "Preference Score",
  "Evidence Count",
  "Confidence",
  "Review Band",
];

type Inv = [id: string, category: string, description: string, fit: string, status?: string, condition?: string];
const ITEMS: Inv[] = [
  ["FX-T01", "Tops and jerseys", "Black test tee with back graphic (fixture)", "Great fit"],
  ["FX-T02", "Tops and jerseys", "White test tee (fixture)", "Good fit"],
  ["FX-T03", "Tops and jerseys", "Olive test tee (fixture)", "Good fit", "Owned", "Dirty, in the hamper (test)"],
  ["FX-G01", "Tops and jerseys", "Navy identical test tees (fixture group)", "Fine fit"],
  ["FX-H01", "Shirts and button-downs", "Light-blue test oxford shirt (fixture)", "Good fit"],
  ["FX-L01", "Sweaters, hoodies, jackets, and layers", "Dark-green test quarter-zip (fixture)", "Fits well"],
  ["FX-L02", "Sweaters, hoodies, jackets, and layers", "Gray test hoodie (fixture)", "Meh fit"],
  ["FX-B01", "Jeans", "Dark-wash test jeans (fixture)", "Good fit"],
  ["FX-B02", "Pants and trousers", "Khaki test chinos (fixture)", "Good fit"],
  ["FX-B03", "Shorts", "Black test athletic shorts (fixture)", "Fine fit"],
  ["FX-TS1", "Shorts (legacy TS ID)", "Teal test shorts with a legacy prefix (fixture)", "Meh fit"],
  ["FX-F01", "Footwear", "White test sneakers with gum sole (fixture)", "Fine"],
  ["FX-F02", "Footwear", "Brown test boots with lug sole (fixture)", "Fine"],
  ["FX-A01", "Accessories", "Reversible black/brown test belt (fixture)", "Fine"],
  // Socks are left out of the app; this row (still listed in fits, with the retired
  // "socks" slot in Item Extras) checks that they are dropped everywhere.
  ["FX-A02", "Accessories", "White test socks (fixture group)", "Fine"],
  ["FX-R01", "Tops and jerseys", "Retired test tee (fixture)", "Tight fit", "Legacy"],
];

export function fixtureInventory(): unknown[][] {
  return [
    INVENTORY_HEADER,
    ...ITEMS.map(([id, cat, desc, fit, status = "Owned", condition = "No issue recorded"]) => [
      id,
      cat,
      desc,
      fit,
      "No strong preference recorded",
      condition,
      "",
      status,
      "2026-11-01",
      5,
      0,
      "None",
      "More evidence",
    ]),
  ];
}

export const FIXTURE_BATCH_ID = "TEST-B1";

export function fixtureCandidates(batchId = FIXTURE_BATCH_ID): unknown[][] {
  const c = (n: string, bucket: string, rank: number, ids: string[], rationale: string, subs = "") => [
    `${batchId}-${n}`,
    batchId,
    bucket,
    rank,
    ids.join(", "),
    rationale,
    subs,
    "",
  ];
  return [
    [...CANDIDATE_COLUMNS],
    c("S1", "Safe", 1, ["FX-T02", "FX-B01", "FX-F01", "FX-A01", "FX-A02"], "Test rationale: clean basics."),
    c("S2", "Safe", 2, ["FX-T01", "FX-B02", "FX-F01", "FX-A02"], "Test rationale: graphic tee, chinos."),
    c("S3", "Safe", 3, ["FX-G01", "FX-B01", "FX-F02", "FX-A02"], "Test rationale: grouped tee."),
    c("Y1", "Styled", 1, ["FX-T01", "FX-L01", "FX-B01", "FX-F01", "FX-A02"], "Test rationale: layered.", JSON.stringify([{ replace: "FX-B01", with: ["FX-B02"], note: "Test: chinos also work" }])),
    c("Y2", "Styled", 2, ["FX-H01", "FX-B02", "FX-F02", "FX-A01", "FX-A02"], "Test rationale: oxford and boots."),
    c("Y3", "Styled", 3, ["FX-T01", "FX-L01", "FX-B01", "FX-F02", "FX-A02"], "Test rationale: same layer, boots."),
    c("W1", "Wildcard", 1, ["FX-L02", "FX-B03", "FX-F01", "FX-A02"], "Test rationale: hoodie and shorts."),
    c("W2", "Wildcard", 2, ["FX-T03", "FX-B02", "FX-F02", "FX-A02"], "Test rationale: olive and khaki."),
    c("W3", "Wildcard", 3, ["FX-R01", "FX-B01", "FX-F01"], "Test rationale: retired tee (should hide)."),
  ];
}

export function fixtureSheet(opts: FixtureOptions): SheetSnapshot {
  const tz = opts.timezone ?? "America/New_York";
  const generated = `${addDays(opts.today, -1)}T23:30:00Z`;
  const snapshot: SheetSnapshot = {
    inventory: fixtureInventory(),
    outfitLog: [
      ["Outfit ID", "Date", "Context", "Top", "Bottom", "Footwear", "Socks", "Belt", "Layer", "Rating", "User Reason", "Styling / Learning Note"],
      ["FX-LOG-1", "2026-10-01", "Test context", "FX-T01", "FX-B01", "FX-F01", "FX-A02", "FX-A01 — black", "None", "👍", "Test reason", "Test note"],
    ],
  };
  if (opts.withAppTabs === false) return snapshot;
  snapshot.activity = [[...ACTIVITY_COLUMNS]];
  snapshot.itemExtras = [
    [...ITEM_EXTRAS_COLUMNS],
    ["FX-G01", "group", "", "", "", "", "", "", "Test: quantity unknown", "2026-11-01T00:00:00Z", "operator"],
    ["FX-A02", "group", "", "dirty", "socks", "", "", "", "Test socks", "2026-11-01T00:00:00Z", "operator"],
    ["FX-A01", "single", "", "", "belt", "", "", "", "", "2026-11-01T00:00:00Z", "operator"],
  ];
  snapshot.settings = [[...SETTINGS_COLUMNS]];
  snapshot.batches = [
    [...BATCH_COLUMNS],
    [FIXTURE_BATCH_ID, "draft", "1", opts.today, tz, generated, "9", "2", "Test context: fallback, no weather access", "test-fixture", ""],
    [FIXTURE_BATCH_ID, "ready", "1", opts.today, tz, generated, "9", "2", "Test context: fallback, no weather access", "test-fixture", ""],
    // A newer draft for the same day must be ignored.
    ["TEST-B2", "draft", "1", opts.today, tz, `${opts.today}T11:00:00Z`, "3", "0", "Test: unfinished", "test-fixture", ""],
  ];
  snapshot.candidates = fixtureCandidates();
  snapshot.insights = [
    [...INSIGHT_COLUMNS],
    ["TEST-I1", FIXTURE_BATCH_ID, "explicit_preference", "Test insight: you said you like the quarter-zip.", "FX-LOG-1", "high", generated],
    ["TEST-I2", FIXTURE_BATCH_ID, "tentative_pattern", "Test insight: boots appear on walking days.", "2 test wears", "low", generated],
  ];
  snapshot.current = [[...CURRENT_COLUMNS]];
  return snapshot;
}
