/** Minimal Google Sheets REST client. All value writes use RAW input. */

export interface SheetInfo {
  title: string;
  sheetId: number;
  rowCount: number;
  columnCount: number;
}

export interface SheetsClient {
  listSheets(): Promise<SheetInfo[]>;
  /** Values for each range, in order. Absent/empty ranges return []. */
  batchGet(ranges: string[], render?: "UNFORMATTED_VALUE" | "FORMULA"): Promise<unknown[][][]>;
  append(range: string, rows: string[][]): Promise<void>;
  update(data: { range: string; values: string[][] }[]): Promise<void>;
  structural(requests: unknown[]): Promise<unknown>;
  /** spreadsheets.get with grid data for one range (used to read data validation). */
  gridData(range: string, fields: string): Promise<unknown>;
}

export class SheetsError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

const BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export class GoogleSheetsClient implements SheetsClient {
  constructor(
    private readonly spreadsheetId: string,
    private readonly getAccessToken: () => Promise<string>,
    // Wrapped so fetch is never invoked with this client as `this`: the Workers
    // runtime throws "Illegal invocation" for a detached fetch called as a method.
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  private async call(path: string, init: RequestInit = {}): Promise<unknown> {
    const token = await this.getAccessToken();
    const res = await this.fetchImpl(`${BASE}/${encodeURIComponent(this.spreadsheetId)}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
    });
    if (!res.ok) {
      let message = `Sheets API ${res.status}`;
      try {
        const body = (await res.json()) as { error?: { message?: string; status?: string } };
        if (body.error?.message) message = `Sheets API ${res.status}: ${body.error.status ?? ""} ${body.error.message}`.trim();
      } catch {
        /* ignore */
      }
      throw new SheetsError(res.status, message, res.status === 429 || res.status >= 500);
    }
    return res.status === 204 ? null : res.json();
  }

  async listSheets(): Promise<SheetInfo[]> {
    const body = (await this.call(`?fields=${encodeURIComponent("sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))")}`)) as {
      sheets?: { properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number; columnCount?: number } } }[];
    };
    return (body.sheets ?? []).map((s) => ({
      title: s.properties.title,
      sheetId: s.properties.sheetId,
      rowCount: s.properties.gridProperties?.rowCount ?? 0,
      columnCount: s.properties.gridProperties?.columnCount ?? 0,
    }));
  }

  async batchGet(ranges: string[], render: "UNFORMATTED_VALUE" | "FORMULA" = "UNFORMATTED_VALUE"): Promise<unknown[][][]> {
    if (ranges.length === 0) return [];
    const q = new URLSearchParams({ valueRenderOption: render, dateTimeRenderOption: "FORMATTED_STRING", majorDimension: "ROWS" });
    for (const r of ranges) q.append("ranges", r);
    const body = (await this.call(`/values:batchGet?${q}`)) as { valueRanges?: { values?: unknown[][] }[] };
    return ranges.map((_, i) => body.valueRanges?.[i]?.values ?? []);
  }

  async append(range: string, rows: string[][]): Promise<void> {
    const q = new URLSearchParams({ valueInputOption: "RAW", insertDataOption: "INSERT_ROWS" });
    await this.call(`/values/${encodeURIComponent(range)}:append?${q}`, { method: "POST", body: JSON.stringify({ values: rows }) });
  }

  async update(data: { range: string; values: string[][] }[]): Promise<void> {
    if (data.length === 0) return;
    await this.call(`/values:batchUpdate`, { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data }) });
  }

  async structural(requests: unknown[]): Promise<unknown> {
    return this.call(`:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
  }

  async gridData(range: string, fields: string): Promise<unknown> {
    const q = new URLSearchParams({ ranges: range, includeGridData: "true", fields });
    return this.call(`?${q}`);
  }
}
