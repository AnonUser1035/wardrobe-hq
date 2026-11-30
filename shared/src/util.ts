const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z$/;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoUtc(value: string): boolean {
  return ISO_UTC.test(value) && !Number.isNaN(Date.parse(value));
}

export function isLocalDate(value: string): boolean {
  if (!LOCAL_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isTimezone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** YYYY-MM-DD for an instant in a timezone. */
export function localDateIn(timezone: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(localDate: string, days: number): string {
  const d = new Date(`${localDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromLocalDate: string, toLocalDate: string): number {
  const a = Date.parse(`${fromLocalDate}T00:00:00Z`);
  const b = Date.parse(`${toLocalDate}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function toMillis(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

/** Cell value -> trimmed string. Empty/null -> "". */
export function cellString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return String(value).trim();
}

export function splitIds(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Canonical combination key: unique IDs, sorted, comma-joined. */
export function comboKey(ids: readonly string[]): string {
  return [...new Set(ids.map((s) => s.trim()).filter(Boolean))].sort().join(",");
}

export function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  if (!text) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/** 0 -> A, 25 -> Z, 26 -> AA */
export function columnLetter(index0: number): string {
  let n = index0 + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Quote a tab title for A1 notation. */
export function a1Tab(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function normalizeCategory(category: string): string {
  return category.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

export function isPositiveInt(value: string): boolean {
  return /^[1-9]\d{0,5}$/.test(value);
}

export function isNonNegativeInt(value: string): boolean {
  return /^(0|[1-9]\d{0,5})$/.test(value);
}

export function uniq<T>(values: Iterable<T>): T[] {
  return [...new Set(values)];
}

/**
 * Sheets often turns a typed "2026-11-30" into a date cell, which then reads back as
 * "11/30/2026" (or a serial number). Accept those for dates written by other writers.
 */
export function normalizeLocalDate(value: unknown): string {
  if (typeof value === "number" && value > 20000 && value < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000).toISOString().slice(0, 10);
  }
  const s = cellString(value);
  if (LOCAL_DATE.test(s)) return s;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (us) return `${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}`;
  const ymd = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
  if (ymd) return `${ymd[1]}-${ymd[2]!.padStart(2, "0")}-${ymd[3]!.padStart(2, "0")}`;
  return s;
}

/** Same for UTC timestamps: "2026-11-30 11:55:00" or "11/30/2026 11:55:00" (read as UTC) become ISO. */
export function normalizeUtc(value: unknown): string {
  if (typeof value === "number" && value > 20000 && value < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + value * 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  }
  const s = cellString(value);
  if (isIsoUtc(s)) return s;
  const m = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (m) {
    const date = normalizeLocalDate(m[1]);
    const iso = `${date}T${m[2]!.padStart(2, "0")}:${m[3]}:${m[4] ?? "00"}Z`;
    if (isIsoUtc(iso)) return iso;
  }
  return s;
}
