import {
  CONFIDENCE,
  INSIGHT_KINDS,
  LIMITS,
  STYLE_BUCKETS,
  SUPPORTED_BATCH_SCHEMA_VERSIONS,
  type StyleBucket,
} from "./constants.ts";
import {
  batchMeta,
  isOneOf,
  type BatchMeta,
  type BatchRow,
  type Candidate,
  type CandidateRow,
  type Insight,
  type InsightRow,
  type Model,
  type SubstitutionEntry,
} from "./model.ts";
import { daysBetween, isIsoUtc, isLocalDate, isPositiveInt, isTimezone, localDateIn, parseJson, toMillis } from "./util.ts";

export interface BatchValidation {
  meta: BatchMeta;
  /** Status of the newest row for this batch_id. */
  status: string;
  valid: boolean;
  errors: string[];
  candidates: Candidate[];
  insights: Insight[];
  /** Sheet row of the newest Batches row (for ordering). */
  rowNumber: number;
}

export interface ValidateOptions {
  now: Date;
  /** Accept batches whose source starts with "test" (tests / mock server only). */
  allowTestSources: boolean;
}

/** Newest row per batch_id wins. */
export function latestBatchRows(rows: readonly BatchRow[]): BatchRow[] {
  const latest = new Map<string, BatchRow>();
  for (const r of rows) {
    const prev = latest.get(r.batchId);
    if (!prev || r.rowNumber > prev.rowNumber) latest.set(r.batchId, r);
  }
  return [...latest.values()];
}

export function validateBatches(model: Model, opts: ValidateOptions): BatchValidation[] {
  const outfitIdCounts = countBy(model.candidateRows.map((c) => c.outfitId));
  const insightIdCounts = countBy(model.insightRows.map((i) => i.insightId));
  const candidatesByBatch = groupBy(model.candidateRows, (c) => c.batchId);
  const insightsByBatch = groupBy(model.insightRows, (i) => i.batchId);
  return latestBatchRows(model.batchRows).map((row) =>
    validateOne(row, candidatesByBatch.get(row.batchId) ?? [], insightsByBatch.get(row.batchId) ?? [], model, outfitIdCounts, insightIdCounts, opts),
  );
}

function validateOne(
  row: BatchRow,
  candRows: CandidateRow[],
  insRows: InsightRow[],
  model: Model,
  outfitIdCounts: Map<string, number>,
  insightIdCounts: Map<string, number>,
  opts: ValidateOptions,
): BatchValidation {
  const meta = batchMeta(row);
  const errors: string[] = [];
  const base = { meta, status: row.status, rowNumber: row.rowNumber };

  if (row.status !== "ready") {
    return { ...base, valid: false, errors: [`status is "${row.status || "(blank)"}", not ready`], candidates: [], insights: [] };
  }
  if (!SUPPORTED_BATCH_SCHEMA_VERSIONS.includes(row.schemaVersion)) errors.push(`unsupported schema_version "${row.schemaVersion}"`);
  if (!opts.allowTestSources && /^test/i.test(row.source)) errors.push(`test source "${row.source}" is not shown in production`);
  if (!isLocalDate(row.intendedLocalDate)) errors.push(`bad intended_local_date "${row.intendedLocalDate}"`);
  if (!isTimezone(row.timezone)) errors.push(`bad timezone "${row.timezone}"`);
  if (!isIsoUtc(row.generatedAtUtc)) errors.push(`bad generated_at_utc "${row.generatedAtUtc}"`);
  else {
    if (toMillis(row.generatedAtUtc) > opts.now.getTime() + LIMITS.futureSkewMinutes * 60_000) errors.push("generated_at_utc is in the future");
    if (isLocalDate(row.intendedLocalDate) && isTimezone(row.timezone)) {
      const genLocal = localDateIn(row.timezone, new Date(row.generatedAtUtc));
      const diff = daysBetween(genLocal, row.intendedLocalDate);
      if (diff > LIMITS.intendedMaxDaysAfter || diff < -LIMITS.intendedMaxDaysBefore) {
        errors.push(`intended_local_date ${row.intendedLocalDate} is ${diff} days from generation date ${genLocal}`);
      }
    }
  }
  if (meta.expectedOutfitCount === null) errors.push(`bad expected_outfit_count "${row.expectedOutfitCount}"`);
  else if (candRows.length !== meta.expectedOutfitCount) {
    errors.push(`expected ${meta.expectedOutfitCount} candidates, found ${candRows.length}`);
  }
  if (meta.expectedInsightCount === null) errors.push(`bad expected_insight_count "${row.expectedInsightCount}"`);
  else if (insRows.length !== meta.expectedInsightCount) {
    errors.push(`expected ${meta.expectedInsightCount} insights, found ${insRows.length}`);
  }

  const candidates: Candidate[] = [];
  const ranksByBucket = new Map<string, Set<number>>();
  for (const c of candRows) {
    const where = `candidate ${c.outfitId || `(row ${c.rowNumber})`}`;
    if (!c.outfitId) errors.push(`${where}: missing outfit_id`);
    else if ((outfitIdCounts.get(c.outfitId) ?? 0) > 1) errors.push(`${where}: outfit_id is not unique in the sheet`);
    if (!isOneOf(STYLE_BUCKETS, c.styleBucket)) errors.push(`${where}: unknown style_bucket "${c.styleBucket}"`);
    if (!isPositiveInt(c.rank)) errors.push(`${where}: bad rank "${c.rank}"`);
    else {
      const set = ranksByBucket.get(c.styleBucket) ?? new Set<number>();
      if (set.has(Number(c.rank))) errors.push(`${where}: duplicate rank ${c.rank} in ${c.styleBucket}`);
      set.add(Number(c.rank));
      ranksByBucket.set(c.styleBucket, set);
    }
    if (c.itemIds.length === 0) errors.push(`${where}: no item_ids`);
    if (new Set(c.itemIds).size !== c.itemIds.length) errors.push(`${where}: lists the same item twice`);
    for (const id of c.itemIds) if (!model.items.has(id)) errors.push(`${where}: unknown item ID ${id}`);
    if (!c.rationale) errors.push(`${where}: empty rationale`);
    let subs: SubstitutionEntry[] = [];
    if (c.substitutionsJson) {
      const parsed = parseSubstitutions(c.substitutionsJson, c.itemIds, model);
      if (typeof parsed === "string") errors.push(`${where}: ${parsed}`);
      else subs = parsed;
    }
    candidates.push({
      outfitId: c.outfitId,
      batchId: c.batchId,
      styleBucket: c.styleBucket as StyleBucket,
      rank: Number(c.rank),
      itemIds: c.itemIds,
      rationale: c.rationale,
      substitutions: subs,
      gaps: c.gaps,
    });
  }
  for (const b of STYLE_BUCKETS) {
    if (!candRows.some((c) => c.styleBucket === b)) errors.push(`no ${b} candidates`);
  }

  const insights: Insight[] = [];
  for (const i of insRows) {
    const where = `insight ${i.insightId || `(row ${i.rowNumber})`}`;
    if (!i.insightId) errors.push(`${where}: missing insight_id`);
    else if ((insightIdCounts.get(i.insightId) ?? 0) > 1) errors.push(`${where}: insight_id is not unique in the sheet`);
    if (!isOneOf(INSIGHT_KINDS, i.kind)) errors.push(`${where}: unknown kind "${i.kind}"`);
    if (!isOneOf(CONFIDENCE, i.confidence)) errors.push(`${where}: unknown confidence "${i.confidence}"`);
    if (!i.text) errors.push(`${where}: empty text`);
    insights.push({
      insightId: i.insightId,
      batchId: i.batchId,
      kind: i.kind as Insight["kind"],
      text: i.text,
      evidence: i.evidence,
      confidence: i.confidence as Insight["confidence"],
      generatedAtUtc: i.generatedAtUtc,
    });
  }

  const valid = errors.length === 0;
  return { ...base, valid, errors, candidates: valid ? candidates : [], insights: valid ? insights : [] };
}

function parseSubstitutions(text: string, itemIds: string[], model: Model): SubstitutionEntry[] | string {
  const p = parseJson(text);
  if (!p.ok || !Array.isArray(p.value)) return "substitutions_json is not a JSON array";
  const out: SubstitutionEntry[] = [];
  for (const entry of p.value) {
    if (!entry || typeof entry !== "object") return "substitution entry is not an object";
    const e = entry as Record<string, unknown>;
    if (typeof e.replace === "string" && model.leftOut.has(e.replace)) continue;
    if (typeof e.replace !== "string" || !itemIds.includes(e.replace)) return `substitution replaces an item not in the outfit`;
    if (!Array.isArray(e.with) || e.with.length === 0 || !e.with.every((w) => typeof w === "string")) return "substitution 'with' must be a list of IDs";
    const withIds = (e.with as string[]).filter((w) => !model.leftOut.has(w));
    for (const w of withIds) if (!model.items.has(w)) return `substitution references unknown item ID ${w}`;
    if (withIds.length === 0) continue;
    out.push({ replace: e.replace, with: withIds, ...(typeof e.note === "string" ? { note: e.note } : {}) });
  }
  return out;
}

/* ------------------------------------------------------------- selection */

export type SelectionKind = "today" | "older" | "none";

export interface BatchSelection {
  kind: SelectionKind;
  localDate: string;
  selected: BatchValidation | null;
  /** Today's newest batch, when it failed or was rejected (shown as a notice). */
  todayProblem: BatchValidation | null;
  /** Recent batches for the diagnostics list, newest first. */
  recent: BatchValidation[];
}

function newestFirst(a: BatchValidation, b: BatchValidation): number {
  return (
    b.meta.intendedLocalDate.localeCompare(a.meta.intendedLocalDate) ||
    toMillis(b.meta.generatedAtUtc) - toMillis(a.meta.generatedAtUtc) ||
    b.rowNumber - a.rowNumber
  );
}

/**
 * Choose the batch Today shows. A newer invalid batch never hides an older valid one,
 * and an older batch is never presented as today's.
 */
export function selectBatch(validations: readonly BatchValidation[], localDate: string): BatchSelection {
  const sorted = [...validations].sort(newestFirst);
  const usable = sorted.filter((v) => v.valid);
  const today = usable.find((v) => v.meta.intendedLocalDate === localDate) ?? null;
  const older = today ? null : (usable.find((v) => v.meta.intendedLocalDate < localDate) ?? null);
  const todayAll = sorted.filter((v) => v.meta.intendedLocalDate === localDate);
  const newestToday = todayAll[0] ?? null;
  const todayProblem =
    !today && newestToday && (newestToday.status === "failed" || (newestToday.status === "ready" && !newestToday.valid)) ? newestToday : null;
  return {
    kind: today ? "today" : older ? "older" : "none",
    localDate,
    selected: today ?? older,
    todayProblem,
    recent: sorted.slice(0, 14),
  };
}

function countBy(values: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
}

function groupBy<T>(values: readonly T[], key: (v: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const v of values) {
    const k = key(v);
    const list = m.get(k) ?? [];
    list.push(v);
    m.set(k, list);
  }
  return m;
}
