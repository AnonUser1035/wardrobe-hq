import { SLOT_AFTER_WEAR, type AfterWear, type Availability, type Slot, type StockMode } from "./constants.ts";
import type { ActivityEvent, Diagnostic, InventoryItem, ItemExtra, Model, SettingsModel } from "./model.ts";
import { normalizeCategory, toMillis } from "./util.ts";

/* ----------------------------------------------------- effective events */

export interface EffectiveEvents {
  /** Valid, de-duplicated, not-cancelled events in application order. */
  effective: ActivityEvent[];
  /** All de-duplicated events in application order (including cancelled ones). */
  ordered: ActivityEvent[];
  /** Operation IDs cancelled by an effective undo. */
  cancelledOps: Set<string>;
  /** Rows dropped because their event_id was already seen (retry races). */
  duplicates: ActivityEvent[];
}

export function orderEvents(events: readonly ActivityEvent[]): ActivityEvent[] {
  return [...events].sort((a, b) => toMillis(a.recordedAtUtc) - toMillis(b.recordedAtUtc) || a.rowNumber - b.rowNumber);
}

export function resolveEvents(events: readonly ActivityEvent[]): EffectiveEvents {
  const ordered: ActivityEvent[] = [];
  const duplicates: ActivityEvent[] = [];
  const seen = new Set<string>();
  for (const e of orderEvents(events)) {
    if (seen.has(e.eventId)) {
      duplicates.push(e);
      continue;
    }
    seen.add(e.eventId);
    ordered.push(e);
  }

  // undo operation -> operation it reverses
  const undoTarget = new Map<string, string>();
  for (const e of ordered) {
    if (e.type === "undo" && e.reversesOperationId && !undoTarget.has(e.operationId)) {
      undoTarget.set(e.operationId, e.reversesOperationId);
    }
  }
  // target operation -> undo operations reversing it
  const undoneBy = new Map<string, string[]>();
  for (const [undoOp, target] of undoTarget) {
    const list = undoneBy.get(target) ?? [];
    list.push(undoOp);
    undoneBy.set(target, list);
  }

  const memo = new Map<string, boolean>();
  const cancelled = (op: string, stack: Set<string>): boolean => {
    const cached = memo.get(op);
    if (cached !== undefined) return cached;
    if (stack.has(op)) return false; // cycle: treat as not cancelled
    stack.add(op);
    const undos = undoneBy.get(op) ?? [];
    // Cancelled if any undo targeting it is itself effective (not cancelled).
    const result = undos.some((u) => !cancelled(u, stack));
    stack.delete(op);
    memo.set(op, result);
    return result;
  };

  const cancelledOps = new Set<string>();
  const effective: ActivityEvent[] = [];
  for (const e of ordered) {
    if (cancelled(e.operationId, new Set())) {
      cancelledOps.add(e.operationId);
      continue;
    }
    effective.push(e);
  }
  return { effective, ordered, cancelledOps, duplicates };
}

/* ---------------------------------------------------------- item state */

export interface ItemState {
  itemId: string;
  active: boolean;
  stockMode: StockMode;
  quantity: number | null;
  availability: Availability;
  /** Groups only: explicit group-level state (some clean / none clean / unknown). */
  groupState: Availability | null;
  dirtyUnits: number;
  /** Newest effective availability-affecting event (stale-state token). */
  lastAvailabilityEventId: string | null;
  lastChangedAtUtc: string | null;
  /** When the item (or first unit of a group) became dirty, if currently dirty. */
  dirtySinceUtc: string | null;
  dirtySinceLocalDate: string | null;
  lastWornLocalDate: string | null;
  wearsSinceTracking: number;
  slot: Slot | null;
  afterWear: AfterWear;
  /** Condition/Notes text that looks like availability; shown as a hint only. */
  conditionHint: string | null;
}

const AVAILABILITY_HINT = /\b(dirty|needs? wash(?:ing)?|in the wash|laundry|hamper)\b/i;

export function resolveSlot(item: InventoryItem, extra: ItemExtra | undefined, settings: SettingsModel): Slot | null {
  if (extra?.slot) return extra.slot;
  return settings.categorySlots[normalizeCategory(item.category)] ?? settings.categorySlots[item.category] ?? null;
}

export function resolveAfterWear(item: InventoryItem, extra: ItemExtra | undefined, settings: SettingsModel): AfterWear {
  if (extra?.afterWear) return extra.afterWear;
  if (extra?.slot) return SLOT_AFTER_WEAR[extra.slot];
  const byCategory = settings.afterWearByCategory[normalizeCategory(item.category)] ?? settings.afterWearByCategory[item.category];
  if (byCategory) return byCategory;
  const slot = resolveSlot(item, extra, settings);
  return slot ? SLOT_AFTER_WEAR[slot] : "reusable";
}

export function isActiveStatus(status: string, settings: SettingsModel): boolean {
  return settings.activeStatuses.some((s) => s.toLowerCase() === status.trim().toLowerCase());
}

const AVAILABILITY_EVENTS = new Set(["availability_set", "worn", "washed"]);

export interface DeriveResult {
  states: Map<string, ItemState>;
  resolved: EffectiveEvents;
  diagnostics: Diagnostic[];
}

export function deriveStates(model: Model): DeriveResult {
  const resolved = resolveEvents(model.events);
  const diagnostics: Diagnostic[] = [];
  const states = new Map<string, ItemState>();
  const trackingStart = model.settings.trackingStartedAtUtc ? toMillis(model.settings.trackingStartedAtUtc) : null;

  for (const id of model.itemOrder) {
    const item = model.items.get(id)!;
    const extra = model.extras.get(id);
    const hintSource = [item.condition, item.notes].find((t) => AVAILABILITY_HINT.test(t)) ?? null;
    states.set(id, {
      itemId: id,
      active: isActiveStatus(item.status, model.settings),
      stockMode: extra?.stockMode ?? "single",
      quantity: extra?.stockMode === "group" ? extra.quantity : null,
      availability: "unknown",
      groupState: extra?.stockMode === "group" ? "unknown" : null,
      dirtyUnits: 0,
      lastAvailabilityEventId: null,
      lastChangedAtUtc: null,
      dirtySinceUtc: null,
      dirtySinceLocalDate: null,
      lastWornLocalDate: null,
      wearsSinceTracking: 0,
      slot: resolveSlot(item, extra, model.settings),
      afterWear: resolveAfterWear(item, extra, model.settings),
      conditionHint: hintSource,
    });
  }

  for (const e of resolved.effective) {
    if (!AVAILABILITY_EVENTS.has(e.type) || !e.itemId) continue;
    const s = states.get(e.itemId);
    if (!s) {
      if (!model.leftOut.has(e.itemId)) diagnostics.push({ tab: "Activity", row: e.rowNumber, level: "warning", message: `Event for unknown item ${e.itemId} ignored.` });
      continue;
    }
    if (e.type === "worn") {
      if (trackingStart === null || toMillis(e.occurredAtUtc) >= trackingStart) s.wearsSinceTracking += e.quantity ?? 1;
      if (!s.lastWornLocalDate || e.localDate > s.lastWornLocalDate) s.lastWornLocalDate = e.localDate;
    }
    s.lastAvailabilityEventId = e.eventId;
    s.lastChangedAtUtc = e.occurredAtUtc;
    if (s.stockMode === "group") applyGroupEvent(s, e);
    else applySingleEvent(s, e);
  }

  for (const s of states.values()) finalizeGroup(s);
  return { states, resolved, diagnostics };
}

function applySingleEvent(s: ItemState, e: ActivityEvent) {
  const next = e.availabilityAfter ?? s.availability;
  if (next === "dirty" && s.availability !== "dirty") {
    s.dirtySinceUtc = e.occurredAtUtc;
    s.dirtySinceLocalDate = e.localDate;
  } else if (next !== "dirty") {
    s.dirtySinceUtc = null;
    s.dirtySinceLocalDate = null;
  }
  s.availability = next;
}

function markDirtyUnits(s: ItemState, e: ActivityEvent, units: number) {
  if (s.dirtyUnits === 0 && units > 0) {
    s.dirtySinceUtc = e.occurredAtUtc;
    s.dirtySinceLocalDate = e.localDate;
  }
  s.dirtyUnits += units;
}

function applyGroupEvent(s: ItemState, e: ActivityEvent) {
  const after = e.availabilityAfter;
  const q = e.quantity;
  switch (e.type) {
    case "worn":
      if (after === "dirty") markDirtyUnits(s, e, q ?? 1);
      break;
    case "washed":
      s.dirtyUnits = q === null ? 0 : Math.max(0, s.dirtyUnits - q);
      s.groupState = "available";
      break;
    case "availability_set":
      if (q !== null) {
        if (after === "dirty") markDirtyUnits(s, e, q);
        else if (after === "available" || after === "reusable") s.dirtyUnits = Math.max(0, s.dirtyUnits - q);
      } else if (after) {
        s.groupState = after;
        if (after === "dirty" && s.quantity !== null) markDirtyUnits(s, e, Math.max(0, s.quantity - s.dirtyUnits));
        if (after === "dirty" && s.dirtyUnits === 0 && !s.dirtySinceUtc) {
          s.dirtySinceUtc = e.occurredAtUtc;
          s.dirtySinceLocalDate = e.localDate;
        }
      }
      break;
  }
  if (s.dirtyUnits === 0 && s.groupState !== "dirty") {
    s.dirtySinceUtc = null;
    s.dirtySinceLocalDate = null;
  }
}

function finalizeGroup(s: ItemState) {
  if (s.stockMode !== "group") return;
  const g = s.groupState ?? "unknown";
  if (g === "dirty") s.availability = "dirty";
  else if (s.quantity !== null && s.dirtyUnits >= s.quantity) s.availability = "dirty";
  else s.availability = g === "reusable" ? "available" : g;
}

/** True when this state can appear in an outfit right now. */
export function isWearable(state: ItemState | undefined): boolean {
  return !!state && state.active && (state.availability === "available" || state.availability === "reusable");
}

/** Items that belong on the laundry screen. */
export function needsWash(state: ItemState): boolean {
  if (state.stockMode === "group") return state.dirtyUnits > 0 || state.availability === "dirty";
  return state.availability === "dirty";
}
