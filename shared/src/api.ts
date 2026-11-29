import { APP_TABS, CURRENT_COLUMNS, LIMITS, SCHEMA_VERSION, SETTING_KEYS, TABS, type Availability, type EventType, type StyleBucket } from "./constants.ts";
import { selectBatch, validateBatches, type BatchSelection } from "./batches.ts";
import type { DeriveResult, ItemState } from "./derive.ts";
import type { BatchMeta, Candidate, Diagnostic, Insight, InventoryItem, ItemExtra, Model, OutfitLogEntry } from "./model.ts";
import type { Conflict } from "./ops.ts";
import { combosFromEvents, type EligibilityItem } from "./today.ts";

export interface ClientExtras {
  stockMode: ItemExtra["stockMode"];
  quantity: number | null;
  afterWear: ItemExtra["afterWear"];
  slot: ItemExtra["slot"];
  artType: string | null;
  artColor: string | null;
  photoRef: string | null;
  notes: string | null;
  updatedAtUtc: string | null;
}

export type ClientItem = Omit<InventoryItem, "rowNumber"> & {
  extras: ClientExtras | null;
  state: Omit<ItemState, "itemId">;
};

export interface ClientEvent {
  eventId: string;
  operationId: string;
  type: EventType;
  itemId: string | null;
  quantity: number | null;
  availabilityAfter: Availability | null;
  outfitItems: string[];
  outfitRef: string | null;
  batchId: string | null;
  reason: string | null;
  reversesOperationId: string | null;
  occurredAtUtc: string;
  localDate: string;
  actor: string;
  cancelled: boolean;
  payload: unknown;
}

export interface BatchSummary {
  meta: BatchMeta;
  status: string;
  valid: boolean;
  errors: string[];
}

export interface StateResponse {
  serverTimeUtc: string;
  schemaVersion: string;
  setup: { missingTabs: string[]; inventoryMissingHeaders: string[]; ready: boolean };
  settings: {
    activeStatuses: string[];
    categorySlots: Record<string, string>;
    afterWearByCategory: Record<string, string>;
    recentComboDays: number;
    bucketDefinitions: Record<StyleBucket, string> | null;
    trackingStartedAtUtc: string | null;
    updatedAt: Record<string, string | null>;
  };
  items: ClientItem[];
  /** Newest first. Includes cancelled (undone) events, flagged. */
  recentEvents: ClientEvent[];
  combos: { disliked: string[]; recent: [string, string][] };
  today: {
    localDate: string;
    kind: BatchSelection["kind"];
    batch: BatchMeta | null;
    candidates: Candidate[];
    insights: Insight[];
    problem: BatchSummary | null;
  };
  batches: BatchSummary[];
  outfitLog: OutfitLogEntry[];
  diagnostics: Diagnostic[];
}

export interface OperationResponse {
  ok: true;
  duplicate: boolean;
  operationId: string;
  warnings: string[];
  /** Whether the derived Current tab was refreshed. A failure here never undoes the change. */
  currentSnapshot: "updated" | "stale";
  state: StateResponse;
}

export interface ApiErrorBody {
  error: string;
  message: string;
  retryable?: boolean;
  conflicts?: Conflict[];
  details?: string[];
  /** Present on partial failures: the Activity rows were saved but a sheet edit was not. */
  recorded?: boolean;
}

export interface BuildStateOptions {
  now: Date;
  localDate: string;
  allowTestSources: boolean;
}

export function buildStateResponse(model: Model, derived: DeriveResult, opts: BuildStateOptions): StateResponse {
  const validations = validateBatches(model, { now: opts.now, allowTestSources: opts.allowTestSources });
  const selection = selectBatch(validations, opts.localDate);
  const combos = combosFromEvents(derived.resolved.effective);
  const items: ClientItem[] = model.itemOrder.map((id) => {
    const { rowNumber: _r, ...item } = model.items.get(id)!;
    const ex = model.extras.get(id);
    const { itemId: _i, ...state } = derived.states.get(id)!;
    return {
      ...item,
      extras: ex
        ? {
            stockMode: ex.stockMode,
            quantity: ex.quantity,
            afterWear: ex.afterWear,
            slot: ex.slot,
            artType: ex.artType,
            artColor: ex.artColor,
            photoRef: ex.photoRef,
            notes: ex.notes,
            updatedAtUtc: ex.updatedAtUtc,
          }
        : null,
      state,
    };
  });
  const recentEvents: ClientEvent[] = derived.resolved.ordered
    .slice(-LIMITS.recentEventsToClient)
    .reverse()
    .map((e) => ({
      eventId: e.eventId,
      operationId: e.operationId,
      type: e.type,
      itemId: e.itemId,
      quantity: e.quantity,
      availabilityAfter: e.availabilityAfter,
      outfitItems: e.outfitItems,
      outfitRef: e.outfitRef,
      batchId: e.batchId,
      reason: e.reason,
      reversesOperationId: e.reversesOperationId,
      occurredAtUtc: e.occurredAtUtc,
      localDate: e.localDate,
      actor: e.actor,
      cancelled: derived.resolved.cancelledOps.has(e.operationId),
      payload: e.payload,
    }));
  const missingTabs = APP_TABS.filter((k) => !model.tabs[k]?.present).map((k) => TABS[k]);
  if (!model.tabs.inventory.present) missingTabs.unshift(TABS.inventory);
  const summary = (v: (typeof validations)[number]): BatchSummary => ({ meta: v.meta, status: v.status, valid: v.valid, errors: v.errors });
  const updatedAt: Record<string, string | null> = {};
  for (const [k, r] of Object.entries(model.settings.rows)) updatedAt[k] = r.updatedAtUtc;
  const diagnostics = [...model.diagnostics, ...derived.diagnostics];
  if (derived.resolved.duplicates.length) {
    diagnostics.push({
      tab: TABS.activity,
      level: "warning",
      message: `${derived.resolved.duplicates.length} duplicate Activity row(s) from retried requests were ignored (rows ${derived.resolved.duplicates.map((d) => d.rowNumber).join(", ")}).`,
    });
  }
  return {
    serverTimeUtc: opts.now.toISOString(),
    schemaVersion: SCHEMA_VERSION,
    setup: {
      missingTabs,
      inventoryMissingHeaders: model.tabs.inventory.missingHeaders,
      ready: missingTabs.length === 0 && model.tabs.inventory.missingHeaders.length === 0,
    },
    settings: {
      activeStatuses: model.settings.activeStatuses,
      categorySlots: model.settings.categorySlots,
      afterWearByCategory: model.settings.afterWearByCategory,
      recentComboDays: model.settings.recentComboDays,
      bucketDefinitions: model.settings.bucketDefinitions,
      trackingStartedAtUtc: model.settings.trackingStartedAtUtc,
      updatedAt,
    },
    items,
    recentEvents,
    combos: { disliked: [...combos.disliked], recent: [...combos.recent.entries()] },
    today: {
      localDate: opts.localDate,
      kind: selection.kind,
      batch: selection.selected?.meta ?? null,
      candidates: selection.selected?.candidates ?? [],
      insights: selection.selected?.insights ?? [],
      problem: selection.todayProblem ? summary(selection.todayProblem) : null,
    },
    batches: selection.recent.map(summary),
    outfitLog: model.outfitLog,
    diagnostics,
  };
}

/** Eligibility facts from client items (used by the phone after optimistic updates). */
export function eligibilityMap(items: readonly ClientItem[]): Map<string, EligibilityItem> {
  const m = new Map<string, EligibilityItem>();
  for (const it of items) m.set(it.id, { id: it.id, active: it.state.active, availability: it.state.availability, slot: it.state.slot });
  return m;
}

/** Rows for the derived, non-authoritative Current tab (header first). */
export function buildCurrentRows(model: Model, derived: DeriveResult, nowUtc: string): string[][] {
  const through = derived.resolved.ordered.at(-1)?.eventId ?? "";
  const rows: string[][] = [[...CURRENT_COLUMNS]];
  for (const id of model.itemOrder) {
    const it = model.items.get(id)!;
    const s = derived.states.get(id)!;
    rows.push([
      id,
      it.description,
      it.category,
      it.status,
      s.active ? s.availability : `inactive (${s.availability})`,
      s.stockMode === "group" ? String(s.dirtyUnits) : "",
      s.stockMode === "group" ? (s.quantity === null ? "unknown" : String(s.quantity)) : "",
      s.lastChangedAtUtc ?? "",
      s.lastWornLocalDate ?? "",
      String(s.wearsSinceTracking),
      through,
      nowUtc,
    ]);
  }
  return rows;
}

export const TRACKING_KEY = SETTING_KEYS.trackingStartedAt;
