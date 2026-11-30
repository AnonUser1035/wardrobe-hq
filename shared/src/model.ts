import {
  ACTIVITY_COLUMNS,
  ACTORS,
  AFTER_WEAR,
  AVAILABILITY,
  BATCH_COLUMNS,
  BATCH_STATUSES,
  CANDIDATE_COLUMNS,
  CONFIDENCE,
  DEFAULT_SETTINGS,
  EVENT_TYPES,
  INSIGHT_COLUMNS,
  INSIGHT_KINDS,
  INVENTORY_HEADERS,
  INVENTORY_REQUIRED,
  ITEM_EXTRAS_COLUMNS,
  LEFT_OUT_CATEGORY,
  LEFT_OUT_GARMENT,
  LIMITS,
  OUTFIT_LOG_HEADERS,
  OUTFIT_LOG_ITEM_HEADERS,
  SCHEMA_VERSION,
  SETTING_KEYS,
  RETIRED_SLOTS,
  SETTINGS_COLUMNS,
  SLOTS,
  STOCK_MODES,
  STYLE_BUCKETS,
  TABS,
  type Actor,
  type AfterWear,
  type Availability,
  type BatchStatus,
  type Confidence,
  type EventType,
  type InsightKind,
  type Slot,
  type StockMode,
  type StyleBucket,
  type TabKey,
} from "./constants.ts";
import { identityHeaders, parseTable, type ParsedTable } from "./table.ts";
import {
  cellString,
  comboKey,
  isIsoUtc,
  isLocalDate,
  isNonNegativeInt,
  isPositiveInt,
  isTimezone,
  normalizeLocalDate,
  normalizeUtc,
  parseJson,
  splitIds,
} from "./util.ts";

/** Raw values per tab, as returned by the Sheets API (row 1 = headers). undefined = tab absent. */
export type SheetSnapshot = Partial<Record<TabKey, unknown[][]>>;

export interface Diagnostic {
  tab: string;
  row?: number;
  level: "error" | "warning";
  message: string;
}

export interface InventoryItem {
  id: string;
  category: string;
  description: string;
  fit: string;
  stylePreference: string;
  condition: string;
  notes: string;
  status: string;
  lastUpdated: string;
  preferenceScore: string;
  evidenceCount: string;
  confidence: string;
  reviewBand: string;
  rowNumber: number;
}

export interface ItemExtra {
  itemId: string;
  stockMode: StockMode;
  quantity: number | null;
  afterWear: AfterWear | null;
  slot: Slot | null;
  artType: string | null;
  artColor: string | null;
  photoRef: string | null;
  notes: string | null;
  updatedAtUtc: string | null;
  updatedBy: string | null;
  rowNumber: number;
}

export interface ActivityEvent {
  eventId: string;
  operationId: string;
  schemaVersion: string;
  recordedAtUtc: string;
  occurredAtUtc: string;
  localDate: string;
  timezone: string;
  actor: Actor;
  type: EventType;
  itemId: string | null;
  quantity: number | null;
  availabilityAfter: Availability | null;
  expectedEventId: string | null;
  outfitItems: string[];
  outfitRef: string | null;
  batchId: string | null;
  reason: string | null;
  reversesOperationId: string | null;
  payload: unknown;
  rowNumber: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
  updatedAtUtc: string | null;
  updatedBy: string | null;
  reason: string | null;
  rowNumber: number;
}

export interface SettingsModel {
  activeStatuses: string[];
  categorySlots: Record<string, Slot>;
  afterWearByCategory: Record<string, AfterWear>;
  recentComboDays: number;
  bucketDefinitions: Record<StyleBucket, string> | null;
  trackingStartedAtUtc: string | null;
  rows: Record<string, SettingRow>;
}

export interface BatchRow {
  batchId: string;
  status: string;
  schemaVersion: string;
  intendedLocalDate: string;
  timezone: string;
  generatedAtUtc: string;
  expectedOutfitCount: string;
  expectedInsightCount: string;
  contextSummary: string;
  source: string;
  failureDetails: string;
  rowNumber: number;
}

export interface SubstitutionEntry {
  replace: string;
  with: string[];
  note?: string;
}

export interface CandidateRow {
  outfitId: string;
  batchId: string;
  styleBucket: string;
  rank: string;
  itemIds: string[];
  rationale: string;
  substitutionsJson: string;
  gaps: string;
  rowNumber: number;
}

export interface InsightRow {
  insightId: string;
  batchId: string;
  kind: string;
  text: string;
  evidence: string;
  confidence: string;
  generatedAtUtc: string;
  rowNumber: number;
}

export interface OutfitLogEntry {
  outfitId: string;
  date: string;
  context: string;
  rating: string;
  userReason: string;
  note: string;
  itemIds: string[];
}

export interface TabStatus {
  present: boolean;
  missingHeaders: string[];
}

export interface Model {
  items: Map<string, InventoryItem>;
  itemOrder: string[];
  /** Socks and underwear: dropped from items, fits and history (see LEFT_OUT_GARMENT). */
  leftOut: Set<string>;
  extras: Map<string, ItemExtra>;
  events: ActivityEvent[];
  settings: SettingsModel;
  batchRows: BatchRow[];
  candidateRows: CandidateRow[];
  insightRows: InsightRow[];
  outfitLog: OutfitLogEntry[];
  tabs: Record<TabKey, TabStatus>;
  inventoryTable: ParsedTable<keyof typeof INVENTORY_HEADERS>;
  diagnostics: Diagnostic[];
}

function isOneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

export function parseSnapshot(snapshot: SheetSnapshot): Model {
  const diagnostics: Diagnostic[] = [];
  const tabs = {} as Record<TabKey, TabStatus>;

  /* Inventory */
  const inv = parseTable(snapshot.inventory, INVENTORY_HEADERS, INVENTORY_REQUIRED);
  tabs.inventory = { present: snapshot.inventory !== undefined, missingHeaders: inv.missing.map((k) => INVENTORY_HEADERS[k]) };
  const items = new Map<string, InventoryItem>();
  let itemOrder: string[] = [];
  if (inv.missing.length === 0) {
    for (const r of inv.rows) {
      const id = r.get("id");
      if (!id) {
        diagnostics.push({ tab: TABS.inventory, row: r.rowNumber, level: "warning", message: "Row has no Garment ID; ignored." });
        continue;
      }
      if (items.has(id)) {
        diagnostics.push({ tab: TABS.inventory, row: r.rowNumber, level: "error", message: `Duplicate Garment ID ${id}; only the first row is used.` });
        continue;
      }
      items.set(id, {
        id,
        category: r.get("category"),
        description: r.get("description"),
        fit: r.get("fit"),
        stylePreference: r.get("stylePreference"),
        condition: r.get("condition"),
        notes: r.get("notes"),
        status: r.get("status"),
        lastUpdated: r.get("lastUpdated"),
        preferenceScore: r.get("preferenceScore"),
        evidenceCount: r.get("evidenceCount"),
        confidence: r.get("confidence"),
        reviewBand: r.get("reviewBand"),
        rowNumber: r.rowNumber,
      });
      itemOrder.push(id);
    }
  } else if (snapshot.inventory !== undefined) {
    diagnostics.push({
      tab: TABS.inventory,
      level: "error",
      message: `Missing required headers: ${tabs.inventory.missingHeaders.join(", ")}. The app will not read or edit Inventory.`,
    });
  }

  /* Item Extras */
  const ex = parseTable(snapshot.itemExtras, identityHeaders(ITEM_EXTRAS_COLUMNS), ["item_id"]);
  tabs.itemExtras = tabStatus(snapshot.itemExtras, ex.missing);
  const extras = new Map<string, ItemExtra>();
  const retiredSlotItems = new Set<string>();
  for (const r of ex.rows) {
    const itemId = r.get("item_id");
    const problems: string[] = [];
    const stock = r.get("stock_mode") || "single";
    if (!isOneOf(STOCK_MODES, stock)) problems.push(`stock_mode "${stock}"`);
    const qty = r.get("quantity");
    if (qty && !isPositiveInt(qty)) problems.push(`quantity "${qty}"`);
    const aw = r.get("after_wear");
    if (aw && !isOneOf(AFTER_WEAR, aw)) problems.push(`after_wear "${aw}"`);
    const rawSlot = r.get("slot");
    const retiredSlot = RETIRED_SLOTS.includes(rawSlot);
    const slot = retiredSlot ? "" : rawSlot;
    if (slot && !isOneOf(SLOTS, slot)) problems.push(`slot "${slot}"`);
    if (!itemId) problems.push("missing item_id");
    if (problems.length) {
      diagnostics.push({ tab: TABS.itemExtras, row: r.rowNumber, level: "error", message: `Ignored: invalid ${problems.join(", ")}.` });
      continue;
    }
    if (extras.has(itemId)) {
      diagnostics.push({ tab: TABS.itemExtras, row: r.rowNumber, level: "warning", message: `Duplicate row for ${itemId}; the first row is used.` });
      continue;
    }
    if (retiredSlot) retiredSlotItems.add(itemId);
    extras.set(itemId, {
      itemId,
      stockMode: stock as StockMode,
      quantity: qty ? Number(qty) : null,
      afterWear: (aw || null) as AfterWear | null,
      slot: (slot || null) as Slot | null,
      artType: r.get("art_type") || null,
      artColor: r.get("art_color") || null,
      photoRef: r.get("photo_ref") || null,
      notes: r.get("notes") || null,
      updatedAtUtc: r.get("updated_at_utc") || null,
      updatedBy: r.get("updated_by") || null,
      rowNumber: r.rowNumber,
    });
  }

  /* Socks and underwear are not part of the app. */
  const leftOut = new Set(itemOrder.filter((id) => retiredSlotItems.has(id) || isLeftOutGarment(items.get(id)!)));
  if (leftOut.size) {
    for (const id of leftOut) items.delete(id);
    itemOrder = itemOrder.filter((id) => !leftOut.has(id));
  }
  const keep = (ids: string[]) => (leftOut.size ? ids.filter((id) => !leftOut.has(id)) : ids);

  /* Activity */
  const act = parseTable(snapshot.activity, identityHeaders(ACTIVITY_COLUMNS), ACTIVITY_COLUMNS);
  tabs.activity = tabStatus(snapshot.activity, act.missing);
  const events: ActivityEvent[] = [];
  if (act.missing.length === 0) {
    for (const r of act.rows) {
      const parsed = parseActivityRow(r);
      if (typeof parsed === "string") {
        diagnostics.push({ tab: TABS.activity, row: r.rowNumber, level: "error", message: `Ignored: ${parsed}` });
      } else {
        parsed.outfitItems = keep(parsed.outfitItems);
        events.push(parsed);
      }
    }
  } else if (snapshot.activity !== undefined) {
    diagnostics.push({ tab: TABS.activity, level: "error", message: `Missing headers: ${act.missing.join(", ")}.` });
  }

  /* Settings */
  const st = parseTable(snapshot.settings, identityHeaders(SETTINGS_COLUMNS), ["key", "value_json"]);
  tabs.settings = tabStatus(snapshot.settings, st.missing);
  const settingRows: Record<string, SettingRow> = {};
  for (const r of st.rows) {
    const key = r.get("key");
    if (!key) continue;
    const parsed = parseJson(r.get("value_json"));
    if (!parsed.ok) {
      diagnostics.push({ tab: TABS.settings, row: r.rowNumber, level: "error", message: `Setting ${key} is not valid JSON; default used.` });
      continue;
    }
    if (settingRows[key]) {
      diagnostics.push({ tab: TABS.settings, row: r.rowNumber, level: "warning", message: `Duplicate setting ${key}; the first row is used.` });
      continue;
    }
    settingRows[key] = {
      key,
      value: parsed.value,
      updatedAtUtc: r.get("updated_at_utc") || null,
      updatedBy: r.get("updated_by") || null,
      reason: r.get("reason") || null,
      rowNumber: r.rowNumber,
    };
  }
  const settings = buildSettings(settingRows, diagnostics);

  /* Batches / Candidates / Insights */
  const bt = parseTable(snapshot.batches, identityHeaders(BATCH_COLUMNS), BATCH_COLUMNS.slice(0, 8));
  tabs.batches = tabStatus(snapshot.batches, bt.missing);
  const batchRows: BatchRow[] =
    bt.missing.length > 0
      ? []
      : bt.rows
          .filter((r) => r.get("batch_id"))
          .map((r) => ({
            batchId: r.get("batch_id"),
            status: r.get("status"),
            schemaVersion: r.get("schema_version"),
            intendedLocalDate: normalizeLocalDate(r.raw("intended_local_date")),
            timezone: r.get("timezone"),
            generatedAtUtc: normalizeUtc(r.raw("generated_at_utc")),
            expectedOutfitCount: r.get("expected_outfit_count"),
            expectedInsightCount: r.get("expected_insight_count"),
            contextSummary: r.get("context_summary"),
            source: r.get("source"),
            failureDetails: r.get("failure_details"),
            rowNumber: r.rowNumber,
          }));

  const ct = parseTable(snapshot.candidates, identityHeaders(CANDIDATE_COLUMNS), CANDIDATE_COLUMNS.slice(0, 6));
  tabs.candidates = tabStatus(snapshot.candidates, ct.missing);
  const candidateRows: CandidateRow[] =
    ct.missing.length > 0
      ? []
      : ct.rows.map((r) => ({
          outfitId: r.get("outfit_id"),
          batchId: r.get("batch_id"),
          styleBucket: r.get("style_bucket"),
          rank: r.get("rank"),
          itemIds: keep(splitIds(r.get("item_ids"))),
          rationale: r.get("rationale"),
          substitutionsJson: r.get("substitutions_json"),
          gaps: r.get("gaps"),
          rowNumber: r.rowNumber,
        }));

  const it = parseTable(snapshot.insights, identityHeaders(INSIGHT_COLUMNS), ["insight_id", "batch_id", "kind", "text", "confidence"]);
  tabs.insights = tabStatus(snapshot.insights, it.missing);
  const insightRows: InsightRow[] =
    it.missing.length > 0
      ? []
      : it.rows.map((r) => ({
          insightId: r.get("insight_id"),
          batchId: r.get("batch_id"),
          kind: r.get("kind"),
          text: r.get("text"),
          evidence: r.get("evidence"),
          confidence: r.get("confidence"),
          generatedAtUtc: normalizeUtc(r.raw("generated_at_utc")),
          rowNumber: r.rowNumber,
        }));

  /* Current (derived; only presence matters) */
  tabs.current = { present: snapshot.current !== undefined, missingHeaders: [] };

  /* Outfit Log (best effort) */
  tabs.outfitLog = { present: snapshot.outfitLog !== undefined, missingHeaders: [] };
  const outfitLog = parseOutfitLog(snapshot.outfitLog, items);

  return {
    items,
    itemOrder,
    leftOut,
    extras,
    events,
    settings,
    batchRows,
    candidateRows,
    insightRows,
    outfitLog,
    tabs,
    inventoryTable: inv,
    diagnostics,
  };
}

/** Socks and underwear, judged from the category or the garment named first in the description. */
export function isLeftOutGarment(item: Pick<InventoryItem, "category" | "description">): boolean {
  if (LEFT_OUT_CATEGORY.test(item.category)) return true;
  const head = item.description.split(/[;,(]|\s[-–—]\s|\b(?:with|without|matches|featuring)\b/i)[0] ?? "";
  return LEFT_OUT_GARMENT.test(head);
}

function tabStatus(values: unknown[][] | undefined, missing: string[]): TabStatus {
  return { present: values !== undefined, missingHeaders: values === undefined ? [] : missing };
}

function parseActivityRow(r: { get(k: (typeof ACTIVITY_COLUMNS)[number]): string; rowNumber: number }): ActivityEvent | string {
  const type = r.get("event_type");
  if (!isOneOf(EVENT_TYPES, type)) return `unknown event_type "${type}"`;
  const actor = r.get("actor");
  if (!isOneOf(ACTORS, actor)) return `unknown actor "${actor}"`;
  const schemaVersion = r.get("schema_version");
  if (schemaVersion !== SCHEMA_VERSION) return `unsupported schema_version "${schemaVersion}"`;
  const eventId = r.get("event_id");
  const operationId = r.get("operation_id");
  if (!eventId || !operationId) return "missing event_id or operation_id";
  const recordedAtUtc = r.get("recorded_at_utc");
  const occurredAtUtc = r.get("occurred_at_utc");
  if (!isIsoUtc(recordedAtUtc) || !isIsoUtc(occurredAtUtc)) return "timestamps must be ISO-8601 UTC";
  const localDate = r.get("local_date");
  if (!isLocalDate(localDate)) return `bad local_date "${localDate}"`;
  const timezone = r.get("timezone");
  if (!isTimezone(timezone)) return `bad timezone "${timezone}"`;
  const itemId = r.get("item_id") || null;
  const qtyText = r.get("quantity");
  if (qtyText && !isPositiveInt(qtyText)) return `bad quantity "${qtyText}"`;
  const avail = r.get("availability_after");
  if (avail && !isOneOf(AVAILABILITY, avail)) return `bad availability_after "${avail}"`;
  const outfitItems = splitIds(r.get("outfit_items"));
  const reverses = r.get("reverses_operation_id") || null;
  const payloadText = r.get("payload");
  let payload: unknown = null;
  if (payloadText) {
    if (payloadText.length > LIMITS.payloadMax) return "payload too long";
    const p = parseJson(payloadText);
    if (!p.ok) return "payload is not valid JSON";
    payload = p.value;
  }
  switch (type) {
    case "availability_set":
    case "worn":
    case "washed":
      if (!itemId) return `${type} requires item_id`;
      if (!avail) return `${type} requires availability_after`;
      break;
    case "combination_disliked":
    case "combination_recent":
      if (outfitItems.length === 0) return `${type} requires outfit_items`;
      break;
    case "item_edited":
      if (!itemId) return "item_edited requires item_id";
      break;
    case "undo":
      if (!reverses) return "undo requires reverses_operation_id";
      break;
    case "setting_changed":
      break;
  }
  return {
    eventId,
    operationId,
    schemaVersion,
    recordedAtUtc,
    occurredAtUtc,
    localDate,
    timezone,
    actor,
    type,
    itemId,
    quantity: qtyText ? Number(qtyText) : null,
    availabilityAfter: (avail || null) as Availability | null,
    expectedEventId: r.get("expected_event_id") || null,
    outfitItems: outfitItems.length ? comboKey(outfitItems).split(",") : [],
    outfitRef: r.get("outfit_ref") || null,
    batchId: r.get("batch_id") || null,
    reason: r.get("reason") || null,
    reversesOperationId: reverses,
    payload,
    rowNumber: r.rowNumber,
  };
}

function buildSettings(rows: Record<string, SettingRow>, diagnostics: Diagnostic[]): SettingsModel {
  const value = (key: string) => {
    const v = rows[key]?.value;
    return v === null ? undefined : v;
  };
  const warn = (key: string) =>
    diagnostics.push({ tab: TABS.settings, row: rows[key]?.rowNumber, level: "warning", message: `Setting ${key} has an invalid value; default used.` });

  let activeStatuses = DEFAULT_SETTINGS[SETTING_KEYS.activeStatuses];
  const as = value(SETTING_KEYS.activeStatuses);
  if (as !== undefined) {
    if (Array.isArray(as) && as.every((s) => typeof s === "string")) activeStatuses = as as string[];
    else warn(SETTING_KEYS.activeStatuses);
  }

  let categorySlots: Record<string, Slot> = { ...DEFAULT_SETTINGS[SETTING_KEYS.categorySlots] };
  const cs = withoutRetiredSlots(value(SETTING_KEYS.categorySlots));
  if (cs !== undefined) {
    if (isRecordOf(cs, SLOTS)) categorySlots = { ...categorySlots, ...(cs as Record<string, Slot>) };
    else warn(SETTING_KEYS.categorySlots);
  }

  let afterWearByCategory: Record<string, AfterWear> = { ...DEFAULT_SETTINGS[SETTING_KEYS.afterWearByCategory] };
  const aw = value(SETTING_KEYS.afterWearByCategory);
  if (aw !== undefined) {
    if (isRecordOf(aw, AFTER_WEAR)) afterWearByCategory = { ...afterWearByCategory, ...(aw as Record<string, AfterWear>) };
    else warn(SETTING_KEYS.afterWearByCategory);
  }

  let recentComboDays: number = DEFAULT_SETTINGS[SETTING_KEYS.recentComboDays];
  const rc = value(SETTING_KEYS.recentComboDays);
  if (rc !== undefined) {
    if (typeof rc === "number" && Number.isInteger(rc) && rc >= 0 && rc <= 90) recentComboDays = rc;
    else warn(SETTING_KEYS.recentComboDays);
  }

  let bucketDefinitions: Record<StyleBucket, string> | null = null;
  const bd = value(SETTING_KEYS.bucketDefinitions);
  if (bd !== undefined) {
    if (bd && typeof bd === "object" && STYLE_BUCKETS.every((b) => typeof (bd as Record<string, unknown>)[b] === "string")) {
      bucketDefinitions = bd as Record<StyleBucket, string>;
    } else warn(SETTING_KEYS.bucketDefinitions);
  }

  let trackingStartedAtUtc: string | null = null;
  const ts = value(SETTING_KEYS.trackingStartedAt);
  if (ts !== undefined) {
    if (typeof ts === "string" && isIsoUtc(ts)) trackingStartedAtUtc = ts;
    else warn(SETTING_KEYS.trackingStartedAt);
  }

  return { activeStatuses, categorySlots, afterWearByCategory, recentComboDays, bucketDefinitions, trackingStartedAtUtc, rows };
}

/** A category mapped to a retired slot (socks) is simply unmapped; its items are left out anyway. */
function withoutRetiredSlots(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => !(typeof v === "string" && RETIRED_SLOTS.includes(v))));
}

function isRecordOf(value: unknown, allowed: readonly string[]): boolean {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value as Record<string, unknown>).every((v) => typeof v === "string" && allowed.includes(v))
  );
}

function parseOutfitLog(values: unknown[][] | undefined, items: Map<string, InventoryItem>): OutfitLogEntry[] {
  if (!values || values.length < 2) return [];
  const t = parseTable(values, OUTFIT_LOG_HEADERS, ["outfitId"]);
  if (t.missing.length) return [];
  const header = t.headerRow.map((h) => h.toLowerCase());
  const itemCols = OUTFIT_LOG_ITEM_HEADERS.map((h) => header.indexOf(h.toLowerCase())).filter((i) => i >= 0);
  const out: OutfitLogEntry[] = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i] ?? [];
    const outfitId = cellString(row[t.columns.outfitId]);
    if (!outfitId) continue;
    const ids = new Set<string>();
    for (const c of itemCols) {
      // Cells may hold "AB-001 — black" or "None"; take ID-looking tokens that exist in Inventory.
      for (const token of cellString(row[c]).split(/[\s,;/]+/)) {
        if (items.has(token)) ids.add(token);
      }
    }
    const col = (k: keyof typeof OUTFIT_LOG_HEADERS) => (t.columns[k] >= 0 ? cellString(row[t.columns[k]]) : "");
    out.push({
      outfitId,
      date: col("date"),
      context: col("context"),
      rating: col("rating"),
      userReason: col("userReason"),
      note: col("note"),
      itemIds: [...ids],
    });
  }
  return out;
}

/* ------------------------------------------------------- validated batches */

export interface Candidate {
  outfitId: string;
  batchId: string;
  styleBucket: StyleBucket;
  rank: number;
  itemIds: string[];
  rationale: string;
  substitutions: SubstitutionEntry[];
  gaps: string;
}

export interface Insight {
  insightId: string;
  batchId: string;
  kind: InsightKind;
  text: string;
  evidence: string;
  confidence: Confidence;
  generatedAtUtc: string;
}

export interface BatchMeta {
  batchId: string;
  status: BatchStatus | string;
  schemaVersion: string;
  intendedLocalDate: string;
  timezone: string;
  generatedAtUtc: string;
  expectedOutfitCount: number | null;
  expectedInsightCount: number | null;
  contextSummary: string;
  source: string;
  failureDetails: string;
}

export function batchMeta(row: BatchRow): BatchMeta {
  return {
    batchId: row.batchId,
    status: isOneOf(BATCH_STATUSES, row.status) ? row.status : row.status,
    schemaVersion: row.schemaVersion,
    intendedLocalDate: row.intendedLocalDate,
    timezone: row.timezone,
    generatedAtUtc: row.generatedAtUtc,
    expectedOutfitCount: isNonNegativeInt(row.expectedOutfitCount) ? Number(row.expectedOutfitCount) : null,
    expectedInsightCount: isNonNegativeInt(row.expectedInsightCount) ? Number(row.expectedInsightCount) : null,
    contextSummary: row.contextSummary,
    source: row.source,
    failureDetails: row.failureDetails,
  };
}

export { isOneOf };
