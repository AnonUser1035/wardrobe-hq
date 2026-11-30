import {
  ACTIVITY_COLUMNS,
  APP_TABS,
  APP_TAB_COLUMNS,
  BATCH_COLUMNS,
  CANDIDATE_COLUMNS,
  INSIGHT_COLUMNS,
  ITEM_EXTRAS_COLUMNS,
  SCHEMA_VERSION,
  SETTINGS_COLUMNS,
  SETTING_KEYS,
  TABS,
  a1Tab,
  cellString,
  isIsoUtc,
  parseJson,
  buildCurrentRows,
  columnLetter,
  deriveStates,
  parseSnapshot,
  type ActivityRowValues,
  type DeriveResult,
  type Model,
  type SheetSnapshot,
  type SideEffect,
  type TabKey,
} from "@wardrobe/shared";
import type { SheetInfo, SheetsClient } from "./sheets.ts";

/** Bounded column ranges for every tab the app reads. */
const READ_RANGES: Record<TabKey, string> = {
  inventory: "A1:Z",
  outfitLog: "A1:Z",
  activity: `A1:${columnLetter(ACTIVITY_COLUMNS.length - 1)}`,
  itemExtras: `A1:${columnLetter(ITEM_EXTRAS_COLUMNS.length - 1)}`,
  settings: `A1:${columnLetter(SETTINGS_COLUMNS.length - 1)}`,
  batches: `A1:${columnLetter(BATCH_COLUMNS.length - 1)}`,
  candidates: `A1:${columnLetter(CANDIDATE_COLUMNS.length - 1)}`,
  insights: `A1:${columnLetter(INSIGHT_COLUMNS.length - 1)}`,
  current: "A1:A",
};

let sheetCache: { at: number; sheets: SheetInfo[] } | null = null;
/** "Sign out everywhere" cutoff, read at most once a minute per Worker instance. */
let revokedCache: { at: number; value: string | null } | null = null;

/** Called after this instance writes a new cutoff, so it applies at once here. */
export function noteSessionsRevoked(valueUtc: string, at: number) {
  revokedCache = { at, value: valueUtc };
}

export class Store {
  constructor(
    private readonly sheets: SheetsClient,
    private readonly now: () => Date,
  ) {}

  async listSheets(fresh = false): Promise<SheetInfo[]> {
    const t = this.now().getTime();
    if (!fresh && sheetCache && t - sheetCache.at < 60_000) return sheetCache.sheets;
    const sheets = await this.sheets.listSheets();
    sheetCache = { at: t, sheets };
    return sheets;
  }

  /** auth.sessions_valid_after from the Settings tab (first row wins), or null. */
  async sessionsValidAfter(): Promise<string | null> {
    const t = this.now().getTime();
    if (revokedCache && t - revokedCache.at < 60_000) return revokedCache.value;
    let value: string | null = null;
    if ((await this.listSheets()).some((s) => s.title === TABS.settings)) {
      const [rows = []] = await this.sheets.batchGet([`${a1Tab(TABS.settings)}!A2:B`]);
      const row = rows.find((r) => cellString(r?.[0]) === SETTING_KEYS.sessionsValidAfter);
      const parsed = row ? parseJson(cellString(row[1])) : null;
      if (parsed?.ok && typeof parsed.value === "string" && isIsoUtc(parsed.value)) value = parsed.value;
    }
    revokedCache = { at: t, value };
    return value;
  }

  /** Read every tab the app uses in one batched request. */
  async readSnapshot(): Promise<SheetSnapshot> {
    const titles = new Set((await this.listSheets()).map((s) => s.title));
    const keys = (Object.keys(TABS) as TabKey[]).filter((k) => titles.has(TABS[k]));
    const values = await this.sheets.batchGet(keys.map((k) => `${a1Tab(TABS[k])}!${READ_RANGES[k]}`));
    const snap: SheetSnapshot = {};
    keys.forEach((k, i) => {
      snap[k] = values[i] ?? [];
    });
    return snap;
  }

  async load(): Promise<{ snapshot: SheetSnapshot; model: Model; derived: DeriveResult }> {
    const snapshot = await this.readSnapshot();
    const model = parseSnapshot(snapshot);
    return { snapshot, model, derived: deriveStates(model) };
  }

  async appendActivity(rows: ActivityRowValues[]): Promise<void> {
    await this.sheets.append(`${a1Tab(TABS.activity)}!A1`, rows.map((r) => ACTIVITY_COLUMNS.map((c) => r[c])));
  }

  async applyEffects(model: Model, effects: readonly SideEffect[]): Promise<void> {
    const updates: { range: string; values: string[][] }[] = [];
    const appends: { tab: string; row: string[] }[] = [];
    for (const eff of effects) {
      if (eff.kind === "inventory_update") {
        const header = model.inventoryTable.headerRow.map((h) => h.toLowerCase());
        for (const c of eff.cells) {
          const col = header.indexOf(c.header.toLowerCase());
          if (col < 0) throw new Error(`Inventory header "${c.header}" not found`);
          updates.push({ range: `${a1Tab(TABS.inventory)}!${columnLetter(col)}${eff.rowNumber}`, values: [[c.value]] });
        }
      } else {
        const [tab, cols, values] =
          eff.kind === "extras_upsert"
            ? [TABS.itemExtras, ITEM_EXTRAS_COLUMNS, ITEM_EXTRAS_COLUMNS.map((c) => eff.row[c])]
            : [TABS.settings, SETTINGS_COLUMNS, SETTINGS_COLUMNS.map((c) => eff.row[c])];
        if (eff.rowNumber === null) appends.push({ tab, row: values });
        else updates.push({ range: `${a1Tab(tab)}!A${eff.rowNumber}:${columnLetter(cols.length - 1)}${eff.rowNumber}`, values: [values] });
      }
    }
    if (updates.length) await this.sheets.update(updates);
    for (const a of appends) await this.sheets.append(`${a1Tab(a.tab)}!A1`, [a.row]);
  }

  /** Rewrite the derived Current tab. Returns false (never throws) on failure. */
  async rewriteCurrent(snapshot: SheetSnapshot, model: Model, derived: DeriveResult): Promise<boolean> {
    if (!model.tabs.current.present) return false;
    try {
      const rows = buildCurrentRows(model, derived, this.now().toISOString());
      const width = rows[0]!.length;
      const previousRows = snapshot.current?.length ?? 0;
      while (rows.length < previousRows) rows.push(Array<string>(width).fill(""));
      await this.sheets.update([{ range: `${a1Tab(TABS.current)}!A1:${columnLetter(width - 1)}${rows.length}`, values: rows }]);
      return true;
    } catch {
      return false;
    }
  }

  async appendRows(tab: string, rows: string[][]): Promise<void> {
    await this.sheets.append(`${a1Tab(tab)}!A1`, rows);
  }

  /* ----------------------------------------------------------- setup */

  async setupPreview(model: Model) {
    const missingTabs = APP_TABS.filter((k) => !model.tabs[k].present).map((k) => TABS[k]);
    const headerProblems = APP_TABS.filter((k) => model.tabs[k].present && model.tabs[k].missingHeaders.length).map(
      (k) => `${TABS[k]} is missing headers: ${model.tabs[k].missingHeaders.join(", ")}`,
    );
    const status = await this.statusDropdown(model);
    return {
      missingTabs,
      headerProblems,
      inventoryMissingHeaders: model.tabs.inventory.missingHeaders,
      statusDropdown: status ? { hasClean: status.groups.some((g) => g.hasClean), rows: status.groups.map((g) => ({ from: g.startRow + 1, to: g.endRow, values: g.values })) } : null,
    };
  }

  private async statusDropdown(model: Model) {
    const col = model.inventoryTable.columns.status;
    if (!model.tabs.inventory.present || col < 0) return null;
    const letter = columnLetter(col);
    const body = (await this.sheets.gridData(
      `${a1Tab(TABS.inventory)}!${letter}2:${letter}`,
      "sheets(properties(sheetId,title),data(startRow,rowData(values(dataValidation))))",
    )) as {
      sheets?: { properties: { sheetId: number }; data?: { startRow?: number; rowData?: { values?: { dataValidation?: DataValidation }[] }[] }[] }[];
    };
    const sheet = body.sheets?.[0];
    const data = sheet?.data?.[0];
    if (!sheet || !data) return null;
    const start = data.startRow ?? 1;
    const groups: { startRow: number; endRow: number; rule: DataValidation; values: string[]; hasClean: boolean }[] = [];
    (data.rowData ?? []).forEach((rd, i) => {
      const rule = rd.values?.[0]?.dataValidation;
      if (!rule || rule.condition?.type !== "ONE_OF_LIST") return;
      const values = (rule.condition.values ?? []).map((v) => v.userEnteredValue ?? "");
      const row = start + i;
      const last = groups.at(-1);
      if (last && last.endRow === row && JSON.stringify(last.rule) === JSON.stringify(rule)) last.endRow = row + 1;
      else groups.push({ startRow: row, endRow: row + 1, rule, values, hasClean: values.some((v) => v.trim().toLowerCase() === "clean") });
    });
    return { sheetId: sheet.properties.sheetId, col, groups };
  }

  async runSetup(model: Model, opts: { createTabs: boolean; removeCleanStatus: boolean }): Promise<string[]> {
    const done: string[] = [];
    if (opts.createTabs) {
      const missing = APP_TABS.filter((k) => !model.tabs[k].present);
      if (missing.length) {
        await this.sheets.structural(
          missing.map((k) => ({
            addSheet: { properties: { title: TABS[k], gridProperties: { rowCount: 1000, columnCount: APP_TAB_COLUMNS[k as keyof typeof APP_TAB_COLUMNS].length, frozenRowCount: 1 } } },
          })),
        );
        sheetCache = null;
        await this.sheets.update(
          missing.map((k) => {
            const cols = APP_TAB_COLUMNS[k as keyof typeof APP_TAB_COLUMNS];
            return { range: `${a1Tab(TABS[k])}!A1:${columnLetter(cols.length - 1)}1`, values: [[...cols]] };
          }),
        );
        if (missing.includes("settings")) {
          await this.sheets.append(`${a1Tab(TABS.settings)}!A1`, [
            ["contract.schema_version", JSON.stringify(SCHEMA_VERSION), this.now().toISOString(), "app", "sheet setup", SCHEMA_VERSION],
          ]);
        }
        done.push(`Created tabs: ${missing.map((k) => TABS[k]).join(", ")}`);
      }
    }
    if (opts.removeCleanStatus) {
      const status = await this.statusDropdown(model);
      const requests = (status?.groups ?? [])
        .filter((g) => g.hasClean)
        .map((g) => ({
          setDataValidation: {
            range: { sheetId: status!.sheetId, startRowIndex: g.startRow, endRowIndex: g.endRow, startColumnIndex: status!.col, endColumnIndex: status!.col + 1 },
            rule: {
              ...g.rule,
              condition: { ...g.rule.condition, values: (g.rule.condition?.values ?? []).filter((v) => (v.userEnteredValue ?? "").trim().toLowerCase() !== "clean") },
            },
          },
        }));
      if (requests.length) {
        await this.sheets.structural(requests);
        done.push(`Removed "Clean" from the Status dropdown (${requests.length} range${requests.length > 1 ? "s" : ""}).`);
      }
    }
    return done;
  }

  /** Every tab's values with formulas preserved, for backup/recovery. */
  async exportAll(): Promise<Record<string, unknown[][]>> {
    const titles = (await this.listSheets(true)).map((s) => s.title);
    const values = await this.sheets.batchGet(titles.map((t) => `${a1Tab(t)}!A1:AZ`), "FORMULA");
    const out: Record<string, unknown[][]> = {};
    titles.forEach((t, i) => (out[t] = values[i] ?? []));
    return out;
  }
}

interface DataValidation {
  condition?: { type?: string; values?: { userEnteredValue?: string }[] };
  strict?: boolean;
  showCustomUi?: boolean;
  inputMessage?: string;
}

export function resetSheetCache() {
  sheetCache = null;
  revokedCache = null;
}
