/**
 * In-memory stand-in for the Sheets API, for tests and the local mock server only.
 * Never imported by the deployed Worker entry point.
 */
import { SheetsError, type SheetInfo, type SheetsClient } from "./sheets.ts";

interface Parsed {
  title: string;
  c1: number;
  r1: number;
  c2: number | null;
  r2: number | null;
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function parseA1(range: string): Parsed {
  const m = /^'((?:[^']|'')+)'!([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/.exec(range);
  if (!m) throw new Error(`Unsupported range ${range}`);
  return {
    title: m[1]!.replace(/''/g, "'"),
    c1: colIndex(m[2]!),
    r1: m[3] ? Number(m[3]) - 1 : 0,
    c2: m[4] ? colIndex(m[4]) : null,
    r2: m[5] ? Number(m[5]) - 1 : null,
  };
}

export type FailMode = "listSheets" | "batchGet" | "append" | "update" | "structural";

export class MemorySheets implements SheetsClient {
  tabs = new Map<string, unknown[][]>();
  validations = new Map<string, { row: number; values: string[] }[]>();
  calls: { method: string; detail: string }[] = [];
  private failures = new Map<FailMode, { status: number; times: number }>();

  constructor(initial: Record<string, unknown[][]> = {}) {
    for (const [t, v] of Object.entries(initial)) this.tabs.set(t, structuredClone(v));
  }

  failNext(method: FailMode, status = 503, times = 1) {
    this.failures.set(method, { status, times });
  }

  private maybeFail(method: FailMode) {
    const f = this.failures.get(method);
    if (f && f.times > 0) {
      f.times -= 1;
      throw new SheetsError(f.status, `simulated ${method} failure`, f.status === 429 || f.status >= 500);
    }
  }

  async listSheets(): Promise<SheetInfo[]> {
    this.calls.push({ method: "listSheets", detail: "" });
    this.maybeFail("listSheets");
    return [...this.tabs.keys()].map((title, i) => ({ title, sheetId: i + 1, rowCount: 1000, columnCount: 26 }));
  }

  async batchGet(ranges: string[]): Promise<unknown[][][]> {
    this.calls.push({ method: "batchGet", detail: ranges.join(" | ") });
    this.maybeFail("batchGet");
    return ranges.map((r) => {
      const p = parseA1(r);
      const tab = this.tabs.get(p.title);
      if (!tab) throw new SheetsError(400, `Unable to parse range: ${r}`, false);
      const out = tab.slice(p.r1, p.r2 === null ? undefined : p.r2 + 1).map((row) => row.slice(p.c1, p.c2 === null ? undefined : p.c2 + 1));
      // Like the real API: trim trailing empty rows.
      while (out.length && (out.at(-1) ?? []).every((v) => v === "" || v === null || v === undefined)) out.pop();
      return structuredClone(out);
    });
  }

  async append(range: string, rows: string[][]): Promise<void> {
    this.calls.push({ method: "append", detail: range });
    this.maybeFail("append");
    const p = parseA1(range);
    const tab = this.tabs.get(p.title);
    if (!tab) throw new SheetsError(400, `Unable to parse range: ${range}`, false);
    // INSERT_ROWS after the last non-empty row.
    let last = tab.length;
    while (last > 0 && (tab[last - 1] ?? []).every((v) => v === "" || v === null || v === undefined)) last--;
    tab.splice(last, 0, ...structuredClone(rows));
  }

  async update(data: { range: string; values: string[][] }[]): Promise<void> {
    this.calls.push({ method: "update", detail: data.map((d) => d.range).join(" | ") });
    this.maybeFail("update");
    for (const d of data) {
      const p = parseA1(d.range);
      const tab = this.tabs.get(p.title);
      if (!tab) throw new SheetsError(400, `Unable to parse range: ${d.range}`, false);
      d.values.forEach((row, i) => {
        const r = p.r1 + i;
        while (tab.length <= r) tab.push([]);
        const target = tab[r]!;
        row.forEach((v, j) => {
          const c = p.c1 + j;
          while (target.length <= c) target.push("");
          target[c] = v;
        });
      });
    }
  }

  async structural(requests: unknown[]): Promise<unknown> {
    this.calls.push({ method: "structural", detail: JSON.stringify(requests).slice(0, 200) });
    this.maybeFail("structural");
    for (const req of requests as Record<string, any>[]) {
      if (req.addSheet) {
        const title = req.addSheet.properties.title as string;
        if (this.tabs.has(title)) throw new SheetsError(400, `A sheet with the name "${title}" already exists`, false);
        this.tabs.set(title, []);
      } else if (req.setDataValidation) {
        const { range, rule } = req.setDataValidation;
        const title = [...this.tabs.keys()][range.sheetId - 1]!;
        const list = this.validations.get(title) ?? [];
        for (let r = range.startRowIndex; r < range.endRowIndex; r++) {
          const existing = list.find((v) => v.row === r);
          const values = (rule.condition.values as { userEnteredValue: string }[]).map((v) => v.userEnteredValue);
          if (existing) existing.values = values;
          else list.push({ row: r, values });
        }
        this.validations.set(title, list);
      }
    }
    return {};
  }

  async gridData(range: string): Promise<unknown> {
    this.calls.push({ method: "gridData", detail: range });
    const p = parseA1(range);
    const list = this.validations.get(p.title) ?? [];
    const sheetId = [...this.tabs.keys()].indexOf(p.title) + 1;
    const maxRow = Math.max(p.r1, ...list.map((v) => v.row + 1));
    const rowData = [];
    for (let r = p.r1; r < maxRow; r++) {
      const v = list.find((x) => x.row === r);
      rowData.push({ values: [v ? { dataValidation: { condition: { type: "ONE_OF_LIST", values: v.values.map((u) => ({ userEnteredValue: u })) }, strict: true, showCustomUi: true } } : {}] });
    }
    return { sheets: [{ properties: { sheetId, title: p.title }, data: [{ startRow: p.r1, rowData }] }] };
  }

  /** Test helper: add a Status-column dropdown like the real sheet's. */
  seedStatusDropdown(title: string, fromRow: number, toRow: number, values: string[]) {
    const list = this.validations.get(title) ?? [];
    for (let r = fromRow; r < toRow; r++) list.push({ row: r, values });
    this.validations.set(title, list);
  }
}
