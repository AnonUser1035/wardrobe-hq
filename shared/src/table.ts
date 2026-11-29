import { cellString } from "./util.ts";

export interface TableRow<K extends string> {
  /** 1-based sheet row number. */
  rowNumber: number;
  get(key: K): string;
  /** Raw (unformatted) cell value, for numbers/booleans. */
  raw(key: K): unknown;
}

export interface ParsedTable<K extends string> {
  present: boolean;
  /** Logical keys whose header is missing. */
  missing: K[];
  /** 0-based column index per logical key; -1 if missing. */
  columns: Record<K, number>;
  headerRow: string[];
  rows: TableRow<K>[];
}

/**
 * Map a sheet's values (row 1 = headers) to logical keys by header text.
 * Header matching is trimmed and case-insensitive. Fully empty rows are skipped.
 */
export function parseTable<K extends string>(
  values: unknown[][] | undefined,
  headers: Record<K, string>,
  required: readonly NoInfer<K>[],
): ParsedTable<K> {
  const keys = Object.keys(headers) as K[];
  const columns = {} as Record<K, number>;
  if (!values || values.length === 0) {
    for (const k of keys) columns[k] = -1;
    return { present: values !== undefined, missing: [...required], columns, headerRow: [], rows: [] };
  }
  const headerRow = (values[0] ?? []).map((v) => cellString(v));
  const lower = headerRow.map((h) => h.toLowerCase());
  for (const k of keys) columns[k] = lower.indexOf(headers[k].toLowerCase());
  const missing = required.filter((k) => columns[k] < 0);
  const rows: TableRow<K>[] = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i] ?? [];
    if (!r.some((v) => cellString(v) !== "")) continue;
    rows.push({
      rowNumber: i + 1,
      get: (key: K) => {
        const c = columns[key];
        return c >= 0 ? cellString(r[c]) : "";
      },
      raw: (key: K) => {
        const c = columns[key];
        return c >= 0 ? r[c] : undefined;
      },
    });
  }
  return { present: true, missing, columns, headerRow, rows };
}

/** Header map for app-owned tabs whose header text equals the column key. */
export function identityHeaders<K extends string>(cols: readonly K[]): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const c of cols) out[c] = c;
  return out;
}
