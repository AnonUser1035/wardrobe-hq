import {
  ACTIVITY_COLUMNS,
  DEFAULT_SETTINGS,
  INVENTORY_HEADERS,
  ITEM_EXTRAS_COLUMNS,
  LIMITS,
  SCHEMA_VERSION,
  SETTING_KEYS,
  SETTINGS_COLUMNS,
  type ActivityColumn,
  type Actor,
  type Availability,
  type InventoryEditableField,
  type ItemExtrasColumn,
  type SettingsColumn,
} from "./constants.ts";
import { needsWash, type DeriveResult } from "./derive.ts";
import type { ActivityEvent, ItemExtra, Model } from "./model.ts";
import {
  ExtrasValues,
  WritableSettingValues,
  type CombinationOp,
  type EditItemOp,
  type OperationRequest,
  type SetAvailabilityOp,
  type SetSettingOp,
  type UndoOp,
  type UpdateExtrasOp,
  type WashOp,
  type WearOp,
} from "./schemas.ts";
import { comboKey } from "./util.ts";

export type ActivityRowValues = Record<ActivityColumn, string>;
export type ExtrasRowValues = Record<ItemExtrasColumn, string>;
export type SettingsRowValues = Record<SettingsColumn, string>;

export type SideEffect =
  | { kind: "inventory_update"; itemId: string; rowNumber: number; cells: { header: string; value: string }[] }
  | { kind: "extras_upsert"; itemId: string; rowNumber: number | null; row: ExtrasRowValues }
  | { kind: "setting_upsert"; key: string; rowNumber: number | null; row: SettingsRowValues };

export interface Conflict {
  code: "changed_since_loaded" | "not_dirty" | "already_undone" | "value_changed";
  message: string;
  itemId?: string;
  key?: string;
  expected?: string | null;
  actual?: string | null;
}

export type Plan =
  | { kind: "duplicate"; repairs: SideEffect[] }
  | { kind: "invalid"; errors: string[] }
  | { kind: "conflict"; conflicts: Conflict[] }
  | { kind: "write"; rows: ActivityRowValues[]; effects: SideEffect[]; warnings: string[] };

export interface PlanContext {
  model: Model;
  derived: DeriveResult;
  nowUtc: string;
  actor: Actor;
}

/* ------------------------------------------------------------- helpers */

function emptyRow(): ActivityRowValues {
  const r = {} as ActivityRowValues;
  for (const c of ACTIVITY_COLUMNS) r[c] = "";
  return r;
}

function rowFactory(req: OperationRequest, ctx: PlanContext) {
  let n = 0;
  return (fields: Partial<ActivityRowValues>): ActivityRowValues => {
    n += 1;
    return {
      ...emptyRow(),
      event_id: `${req.operationId}#${n}`,
      operation_id: req.operationId,
      schema_version: SCHEMA_VERSION,
      recorded_at_utc: ctx.nowUtc,
      occurred_at_utc: req.occurredAtUtc,
      local_date: req.localDate,
      timezone: req.timezone,
      actor: ctx.actor,
      ...fields,
    };
  };
}

function payload(value: unknown): string {
  const text = JSON.stringify(value);
  if (text.length > LIMITS.payloadMax) throw new PlanError(`change is too large to record (${text.length} characters)`);
  return text;
}

class PlanError extends Error {}

function missingItems(ids: string[], model: Model): string[] {
  return ids.filter((id) => !model.items.has(id));
}

function duplicatesIn(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

function trackingEffect(ctx: PlanContext): SideEffect[] {
  if (ctx.model.settings.trackingStartedAtUtc) return [];
  return [settingEffect(ctx, SETTING_KEYS.trackingStartedAt, ctx.nowUtc, "first recorded app activity")];
}

function settingEffect(ctx: PlanContext, key: string, value: unknown, reason: string): Extract<SideEffect, { kind: "setting_upsert" }> {
  return {
    kind: "setting_upsert",
    key,
    rowNumber: ctx.model.settings.rows[key]?.rowNumber ?? null,
    row: {
      key,
      value_json: JSON.stringify(value),
      updated_at_utc: ctx.nowUtc,
      updated_by: ctx.actor,
      reason,
      schema_version: SCHEMA_VERSION,
    },
  };
}

function extrasSnapshot(extra: ItemExtra | undefined): ExtrasValues {
  return {
    stock_mode: extra?.stockMode ?? "single",
    quantity: extra?.quantity ?? null,
    after_wear: extra?.afterWear ?? null,
    slot: extra?.slot ?? null,
    art_type: extra?.artType ?? null,
    art_color: extra?.artColor ?? null,
    notes: extra?.notes ?? null,
  };
}

function extrasRow(itemId: string, v: ExtrasValues, prev: ItemExtra | undefined, updatedAt: string, actor: string): ExtrasRowValues {
  const group = v.stock_mode === "group";
  return {
    item_id: itemId,
    stock_mode: v.stock_mode ?? "single",
    quantity: group && v.quantity ? String(v.quantity) : "",
    after_wear: v.after_wear ?? "",
    slot: v.slot ?? "",
    art_type: v.art_type ?? "",
    art_color: v.art_color ?? "",
    photo_ref: prev?.photoRef ?? "",
    notes: v.notes ?? "",
    updated_at_utc: updatedAt,
    updated_by: actor,
  };
}

/* ------------------------------------------------------------ planner */

export function planOperation(req: OperationRequest, ctx: PlanContext): Plan {
  const existing = ctx.model.events.filter((e) => e.operationId === req.operationId);
  if (existing.length > 0) return { kind: "duplicate", repairs: repairsFor(existing, ctx) };
  try {
    switch (req.type) {
      case "set_availability":
        return planSetAvailability(req, ctx);
      case "wear":
        return planWear(req, ctx);
      case "wash":
        return planWash(req, ctx);
      case "combination_feedback":
        return planCombination(req, ctx);
      case "edit_item":
        return planEditItem(req, ctx);
      case "update_extras":
        return planUpdateExtras(req, ctx);
      case "set_setting":
        return planSetSetting(req, ctx);
      case "undo":
        return planUndo(req, ctx);
    }
  } catch (e) {
    if (e instanceof PlanError) return { kind: "invalid", errors: [e.message] };
    throw e;
  }
}

function planSetAvailability(req: SetAvailabilityOp, ctx: PlanContext): Plan {
  const ids = req.items.map((i) => i.itemId);
  const errors = [...missingItems(ids, ctx.model).map((id) => `unknown item ${id}`), ...duplicatesIn(ids).map((id) => `${id} listed twice`)];
  if (errors.length) return { kind: "invalid", errors };
  const conflicts: Conflict[] = [];
  for (const i of req.items) {
    if (i.expectedEventId === undefined) continue;
    const actual = ctx.derived.states.get(i.itemId)?.lastAvailabilityEventId ?? null;
    if (actual !== (i.expectedEventId ?? null)) {
      conflicts.push({ code: "changed_since_loaded", itemId: i.itemId, expected: i.expectedEventId ?? null, actual, message: `${i.itemId} changed since this screen loaded.` });
    }
  }
  if (conflicts.length) return { kind: "conflict", conflicts };
  const make = rowFactory(req, ctx);
  const outfit = req.outfitItems?.length ? comboKey(req.outfitItems) : "";
  const rows = req.items.map((i) => {
    const group = ctx.derived.states.get(i.itemId)?.stockMode === "group";
    return make({
      event_type: "availability_set",
      item_id: i.itemId,
      quantity: group && i.quantity ? String(i.quantity) : "",
      availability_after: i.availability,
      expected_event_id: i.expectedEventId ?? "",
      outfit_items: outfit,
      outfit_ref: req.outfitRef ?? "",
      batch_id: req.batchId ?? "",
      reason: req.reason,
    });
  });
  return { kind: "write", rows, effects: trackingEffect(ctx), warnings: [] };
}

function planWear(req: WearOp, ctx: PlanContext): Plan {
  const ids = req.items.map((i) => i.itemId);
  const errors = [...missingItems(ids, ctx.model).map((id) => `unknown item ${id}`), ...duplicatesIn(ids).map((id) => `${id} listed twice`)];
  if (errors.length) return { kind: "invalid", errors };
  const make = rowFactory(req, ctx);
  const outfit = comboKey(ids);
  const warnings: string[] = [];
  const rows = req.items.map((i, idx) => {
    const s = ctx.derived.states.get(i.itemId)!;
    if (s.availability === "dirty") warnings.push(`${i.itemId} was recorded as dirty.`);
    let after: Availability;
    if (i.after === "dirty") after = "dirty";
    else if (i.after === "reusable") after = "reusable";
    else after = s.stockMode === "single" && (s.availability === "available" || s.availability === "reusable") ? s.availability : "available";
    const group = s.stockMode === "group";
    return make({
      event_type: "worn",
      item_id: i.itemId,
      quantity: group ? String(i.quantity ?? 1) : "",
      availability_after: after,
      outfit_items: outfit,
      outfit_ref: req.outfitRef ?? "",
      batch_id: req.batchId ?? "",
      payload: idx === 0 && req.swaps?.length ? payload({ swaps: req.swaps }) : "",
    });
  });
  return { kind: "write", rows, effects: trackingEffect(ctx), warnings };
}

function planWash(req: WashOp, ctx: PlanContext): Plan {
  const ids = req.items.map((i) => i.itemId);
  const errors = [...missingItems(ids, ctx.model).map((id) => `unknown item ${id}`), ...duplicatesIn(ids).map((id) => `${id} listed twice`)];
  if (errors.length) return { kind: "invalid", errors };
  const conflicts: Conflict[] = [];
  for (const i of req.items) {
    const s = ctx.derived.states.get(i.itemId)!;
    if (s.lastAvailabilityEventId !== i.expectedEventId) {
      conflicts.push({
        code: "changed_since_loaded",
        itemId: i.itemId,
        expected: i.expectedEventId,
        actual: s.lastAvailabilityEventId,
        message: `${i.itemId} changed after the laundry screen was opened.`,
      });
    } else if (!needsWash(s)) {
      conflicts.push({ code: "not_dirty", itemId: i.itemId, message: `${i.itemId} is not recorded as dirty.` });
    }
  }
  if (conflicts.length) return { kind: "conflict", conflicts };
  const make = rowFactory(req, ctx);
  const rows = req.items.map((i) => {
    const group = ctx.derived.states.get(i.itemId)!.stockMode === "group";
    return make({
      event_type: "washed",
      item_id: i.itemId,
      quantity: group && i.quantity ? String(i.quantity) : "",
      availability_after: "available",
      expected_event_id: i.expectedEventId,
      reason: "laundry_done",
    });
  });
  return { kind: "write", rows, effects: trackingEffect(ctx), warnings: [] };
}

function planCombination(req: CombinationOp, ctx: PlanContext): Plan {
  const missing = missingItems(req.outfitItems, ctx.model);
  if (missing.length) return { kind: "invalid", errors: missing.map((id) => `unknown item ${id}`) };
  const make = rowFactory(req, ctx);
  const row = make({
    event_type: req.kind === "disliked" ? "combination_disliked" : "combination_recent",
    outfit_items: comboKey(req.outfitItems),
    outfit_ref: req.outfitRef ?? "",
    batch_id: req.batchId ?? "",
    reason: req.note ?? "",
  });
  return { kind: "write", rows: [row], effects: trackingEffect(ctx), warnings: [] };
}

function planEditItem(req: EditItemOp, ctx: PlanContext): Plan {
  const { model } = ctx;
  if (model.inventoryTable.missing.length) return { kind: "invalid", errors: ["Inventory headers are missing; editing is disabled."] };
  const item = model.items.get(req.itemId);
  if (!item) return { kind: "invalid", errors: [`unknown item ${req.itemId}`] };
  const conflicts: Conflict[] = [];
  const cells: { header: string; value: string }[] = [];
  const changes: Record<string, { from: string; to: string }> = {};
  for (const [field, change] of Object.entries(req.changes) as [InventoryEditableField, { from: string; to: string }][]) {
    const current = item[field];
    if (current !== change.from.trim()) {
      conflicts.push({ code: "value_changed", itemId: req.itemId, key: field, expected: change.from, actual: current, message: `${INVENTORY_HEADERS[field]} changed in the sheet since you opened it.` });
      continue;
    }
    if (change.to === change.from) continue;
    cells.push({ header: INVENTORY_HEADERS[field], value: change.to });
    changes[field] = { from: current, to: change.to };
  }
  if (conflicts.length) return { kind: "conflict", conflicts };
  if (cells.length === 0) return { kind: "invalid", errors: ["nothing changed"] };
  cells.push({ header: INVENTORY_HEADERS.lastUpdated, value: req.localDate });
  const make = rowFactory(req, ctx);
  const row = make({ event_type: "item_edited", item_id: req.itemId, payload: payload({ changes }) });
  return {
    kind: "write",
    rows: [row],
    effects: [{ kind: "inventory_update", itemId: req.itemId, rowNumber: item.rowNumber, cells }, ...trackingEffect(ctx)],
    warnings: [],
  };
}

function planUpdateExtras(req: UpdateExtrasOp, ctx: PlanContext): Plan {
  if (!ctx.model.items.has(req.itemId)) return { kind: "invalid", errors: [`unknown item ${req.itemId}`] };
  const prev = ctx.model.extras.get(req.itemId);
  const actual = prev?.updatedAtUtc ?? null;
  if (actual !== req.expectedUpdatedAt) {
    return { kind: "conflict", conflicts: [{ code: "value_changed", itemId: req.itemId, expected: req.expectedUpdatedAt, actual, message: `Item settings for ${req.itemId} changed since you opened them.` }] };
  }
  const from = extrasSnapshot(prev);
  const to: ExtrasValues = { ...from };
  for (const [k, v] of Object.entries(req.values) as [keyof ExtrasValues, never][]) {
    if (v !== undefined) (to as Record<string, unknown>)[k] = v;
  }
  if (to.stock_mode !== "group") to.quantity = null;
  const check = ExtrasValues.safeParse(to);
  if (!check.success) return { kind: "invalid", errors: check.error.issues.map((i) => i.message) };
  const make = rowFactory(req, ctx);
  const row = make({ event_type: "item_edited", item_id: req.itemId, payload: payload({ extras: { from, to } }) });
  return {
    kind: "write",
    rows: [row],
    effects: [
      { kind: "extras_upsert", itemId: req.itemId, rowNumber: prev?.rowNumber ?? null, row: extrasRow(req.itemId, to, prev, ctx.nowUtc, ctx.actor) },
      ...trackingEffect(ctx),
    ],
    warnings: [],
  };
}

function planSetSetting(req: SetSettingOp, ctx: PlanContext): Plan {
  const schema = WritableSettingValues[req.key as keyof typeof WritableSettingValues];
  const parsed = schema.safeParse(req.value);
  if (!parsed.success) return { kind: "invalid", errors: parsed.error.issues.map((i) => `${req.key}: ${i.message}`) };
  const row = ctx.model.settings.rows[req.key];
  const actual = row?.updatedAtUtc ?? null;
  if (actual !== req.expectedUpdatedAt) {
    return { kind: "conflict", conflicts: [{ code: "value_changed", key: req.key, expected: req.expectedUpdatedAt, actual, message: `${req.key} changed since you opened settings.` }] };
  }
  const make = rowFactory(req, ctx);
  const event = make({ event_type: "setting_changed", payload: payload({ key: req.key, from: row?.value ?? null, to: parsed.data }) });
  return { kind: "write", rows: [event], effects: [settingEffect(ctx, req.key, parsed.data, "changed in app"), ...trackingEffect(ctx)], warnings: [] };
}

function planUndo(req: UndoOp, ctx: PlanContext): Plan {
  const { resolved, states } = ctx.derived;
  const target = resolved.ordered.filter((e) => e.operationId === req.reversesOperationId);
  if (target.length === 0) return { kind: "invalid", errors: ["That action was not found in Activity."] };
  if (resolved.cancelledOps.has(req.reversesOperationId)) {
    return { kind: "conflict", conflicts: [{ code: "already_undone", message: "That action has already been undone." }] };
  }
  const first = target[0]!;
  if (first.type === "undo") {
    const inner = resolved.ordered.filter((e) => e.operationId === first.reversesOperationId);
    if (inner.some((e) => e.type === "item_edited" || e.type === "setting_changed")) {
      return { kind: "invalid", errors: ["Undoing an undo is not supported for edits; make the edit again instead."] };
    }
  }
  const conflicts: Conflict[] = [];
  const effects: SideEffect[] = [];
  for (const e of target) {
    const r = compensate(e, "undo", ctx);
    if (r.conflict) conflicts.push(r.conflict);
    if (r.effect) effects.push(r.effect);
  }
  if (conflicts.length) return { kind: "conflict", conflicts };
  const warnings: string[] = [];
  for (const e of target) {
    if (!e.itemId) continue;
    const s = states.get(e.itemId);
    if (s?.lastAvailabilityEventId && !s.lastAvailabilityEventId.startsWith(`${req.reversesOperationId}#`) && ["availability_set", "worn", "washed"].includes(e.type)) {
      warnings.push(`${e.itemId} changed after that action, so undoing it won't change its current state.`);
    }
  }
  const make = rowFactory(req, ctx);
  const row = make({ event_type: "undo", reverses_operation_id: req.reversesOperationId, payload: payload({ undid: first.type }) });
  return { kind: "write", rows: [row], effects, warnings };
}

/**
 * For edit events, the sheet cell change that reverses ("undo") or re-applies ("redo")
 * the recorded change, with a stale check against the current sheet value.
 */
function compensate(e: ActivityEvent, mode: "undo" | "redo", ctx: PlanContext): { effect?: SideEffect; conflict?: Conflict } {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  const { model } = ctx;
  if (e.type === "item_edited" && e.itemId && p.changes && typeof p.changes === "object") {
    const item = model.items.get(e.itemId);
    if (!item) return {};
    const cells: { header: string; value: string }[] = [];
    for (const [field, ch] of Object.entries(p.changes as Record<string, { from: string; to: string }>)) {
      const f = field as InventoryEditableField;
      if (!(f in INVENTORY_HEADERS)) continue;
      const want = mode === "undo" ? ch.to : ch.from;
      const next = mode === "undo" ? ch.from : ch.to;
      if (item[f] === next) continue;
      if (item[f] !== want) {
        return { conflict: { code: "value_changed", itemId: e.itemId, key: f, expected: want, actual: item[f], message: `${INVENTORY_HEADERS[f]} of ${e.itemId} changed again since; not reverting.` } };
      }
      cells.push({ header: INVENTORY_HEADERS[f], value: next });
    }
    if (cells.length === 0) return {};
    return { effect: { kind: "inventory_update", itemId: e.itemId, rowNumber: item.rowNumber, cells } };
  }
  if (e.type === "item_edited" && e.itemId && p.extras && typeof p.extras === "object") {
    const ex = p.extras as { from: ExtrasValues; to: ExtrasValues };
    const prev = model.extras.get(e.itemId);
    if (mode === "undo" && prev?.updatedAtUtc !== e.recordedAtUtc) {
      return { conflict: { code: "value_changed", itemId: e.itemId, message: `Item settings for ${e.itemId} changed again since; not reverting.` } };
    }
    const values = mode === "undo" ? ex.from : ex.to;
    const stamp = mode === "undo" ? ctx.nowUtc : e.recordedAtUtc;
    return { effect: { kind: "extras_upsert", itemId: e.itemId, rowNumber: prev?.rowNumber ?? null, row: extrasRow(e.itemId, values, prev, stamp, ctx.actor) } };
  }
  if (e.type === "setting_changed" && typeof p.key === "string") {
    const row = model.settings.rows[p.key];
    if (mode === "undo" && row?.updatedAtUtc !== e.recordedAtUtc) {
      return { conflict: { code: "value_changed", key: p.key, message: `${p.key} changed again since; not reverting.` } };
    }
    let value = mode === "undo" ? p.from : p.to;
    if (value === null || value === undefined) value = (DEFAULT_SETTINGS as Record<string, unknown>)[p.key] ?? null;
    const eff = settingEffect(ctx, p.key, value, mode === "undo" ? "undo in app" : "changed in app");
    if (mode === "redo") eff.row.updated_at_utc = e.recordedAtUtc;
    return { effect: eff };
  }
  return {};
}

/**
 * When an operation is retried after its Activity rows were written but a sheet edit
 * failed, re-apply the missing edit (idempotently) instead of writing the rows again.
 */
function repairsFor(existing: ActivityEvent[], ctx: PlanContext): SideEffect[] {
  const repairs: SideEffect[] = [];
  for (const e of existing) {
    if (e.type === "item_edited" || e.type === "setting_changed") {
      const p = (e.payload ?? {}) as Record<string, unknown>;
      if (e.type === "item_edited" && p.changes && e.itemId) {
        const item = ctx.model.items.get(e.itemId);
        if (!item) continue;
        const cells: { header: string; value: string }[] = [];
        for (const [field, ch] of Object.entries(p.changes as Record<string, { from: string; to: string }>)) {
          const f = field as InventoryEditableField;
          if (item[f] === ch.from && ch.from !== ch.to) cells.push({ header: INVENTORY_HEADERS[f], value: ch.to });
        }
        if (cells.length) {
          cells.push({ header: INVENTORY_HEADERS.lastUpdated, value: e.localDate });
          repairs.push({ kind: "inventory_update", itemId: e.itemId, rowNumber: item.rowNumber, cells });
        }
      } else if (e.type === "item_edited" && p.extras && e.itemId) {
        const prev = ctx.model.extras.get(e.itemId);
        if (prev?.updatedAtUtc !== e.recordedAtUtc) {
          const ex = p.extras as { to: ExtrasValues };
          repairs.push({ kind: "extras_upsert", itemId: e.itemId, rowNumber: prev?.rowNumber ?? null, row: extrasRow(e.itemId, ex.to, prev, e.recordedAtUtc, e.actor) });
        }
      } else if (e.type === "setting_changed" && typeof p.key === "string") {
        const row = ctx.model.settings.rows[p.key];
        if (row?.updatedAtUtc !== e.recordedAtUtc) {
          const eff = settingEffect(ctx, p.key, p.to, "changed in app");
          eff.row.updated_at_utc = e.recordedAtUtc;
          repairs.push(eff);
        }
      }
    }
    if (e.type === "undo" && e.reversesOperationId) {
      const target = ctx.derived.resolved.ordered.filter((t) => t.operationId === e.reversesOperationId);
      for (const t of target) {
        const r = compensate(t, "undo", { ...ctx, nowUtc: e.recordedAtUtc });
        if (r.effect && !r.conflict) repairs.push(r.effect);
      }
    }
  }
  if (!ctx.model.settings.trackingStartedAtUtc) {
    const first = existing[0];
    if (first) repairs.push(settingEffect(ctx, SETTING_KEYS.trackingStartedAt, first.recordedAtUtc, "first recorded app activity"));
  }
  return repairs;
}

