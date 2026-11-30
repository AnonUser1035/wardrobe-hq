import { STYLE_BUCKETS, type Availability, type Slot, type StyleBucket } from "./constants.ts";
import type { ClientEvent } from "./api.ts";
import type { ActivityEvent, Candidate } from "./model.ts";
import { addDays, comboKey } from "./util.ts";

/** Minimal per-item facts needed to judge a candidate. Built on server and client. */
export interface EligibilityItem {
  id: string;
  active: boolean;
  availability: Availability;
  slot: Slot | null;
}

export interface CombosState {
  /** Combination keys explicitly disliked. */
  disliked: Set<string>;
  /** Combination key -> most recent local date it was worn or marked "recently wore". */
  recent: Map<string, string>;
}

export interface TodayContext {
  items: Map<string, EligibilityItem>;
  combos: CombosState;
  recentComboDays: number;
  localDate: string;
}

export type BlockReason = "missing" | "inactive" | "dirty" | "unknown" | "disliked" | "incomplete";
export const BLOCK_REASON_ORDER: readonly BlockReason[] = ["missing", "inactive", "dirty", "unknown", "disliked", "incomplete"];

export interface CandidateEvaluation {
  candidate: Candidate;
  blocking: BlockReason[];
  deprioritized: boolean;
  dirtyItems: string[];
  unknownItems: string[];
  inactiveItems: string[];
  missingItems: string[];
}

export function combosFromEvents(effective: readonly ActivityEvent[]): CombosState {
  const disliked = new Set<string>();
  const recent = new Map<string, string>();
  const bump = (key: string, date: string) => {
    const prev = recent.get(key);
    if (!prev || date > prev) recent.set(key, date);
  };
  for (const e of effective) {
    if (e.outfitItems.length === 0) continue;
    const key = comboKey(e.outfitItems);
    if (e.type === "combination_disliked") disliked.add(key);
    else if (e.type === "combination_recent" || e.type === "worn") bump(key, e.localDate);
  }
  return { disliked, recent };
}

export interface WornFit {
  /** The wear operation, so it can be undone ("Change fit"). */
  operationId: string;
  itemIds: string[];
  outfitRef: string | null;
  batchId: string | null;
  swapped: boolean;
}

/**
 * The fit recorded with "Wore this" on localDate (newest wins), unless it was undone.
 * Today keeps showing it all day, even after its pieces go in the wash.
 */
export function wornFitOn(events: readonly ClientEvent[], localDate: string): WornFit | null {
  const e = events.find((x) => x.type === "worn" && !x.cancelled && x.localDate === localDate && x.outfitItems.length > 0);
  if (!e) return null;
  const rows = events.filter((x) => x.operationId === e.operationId && x.type === "worn");
  const swapped = rows.some((x) => {
    const swaps = (x.payload as { swaps?: unknown } | null)?.swaps;
    return Array.isArray(swaps) && swaps.length > 0;
  });
  return { operationId: e.operationId, itemIds: e.outfitItems, outfitRef: e.outfitRef, batchId: e.batchId, swapped };
}

export function isComplete(itemIds: readonly string[], items: Map<string, EligibilityItem>): boolean {
  const slots = new Set(itemIds.map((id) => items.get(id)?.slot).filter(Boolean));
  return slots.has("footwear") && slots.has("bottom") && (slots.has("top") || slots.has("layer"));
}

export function evaluateCandidate(candidate: Candidate, ctx: TodayContext, itemIds: readonly string[] = candidate.itemIds): CandidateEvaluation {
  const missingItems: string[] = [];
  const inactiveItems: string[] = [];
  const dirtyItems: string[] = [];
  const unknownItems: string[] = [];
  for (const id of itemIds) {
    const it = ctx.items.get(id);
    if (!it) missingItems.push(id);
    else if (!it.active) inactiveItems.push(id);
    else if (it.availability === "dirty") dirtyItems.push(id);
    else if (it.availability === "unknown") unknownItems.push(id);
  }
  const key = comboKey(itemIds);
  const blocking: BlockReason[] = [];
  if (missingItems.length) blocking.push("missing");
  if (inactiveItems.length) blocking.push("inactive");
  if (dirtyItems.length) blocking.push("dirty");
  if (unknownItems.length) blocking.push("unknown");
  if (ctx.combos.disliked.has(key)) blocking.push("disliked");
  if (!isComplete(itemIds, ctx.items)) blocking.push("incomplete");
  const lastRecent = ctx.combos.recent.get(key);
  const deprioritized =
    !!lastRecent && ctx.recentComboDays > 0 && lastRecent > addDays(ctx.localDate, -ctx.recentComboDays);
  return { candidate, blocking, deprioritized, dirtyItems, unknownItems, inactiveItems, missingItems };
}

export interface BucketView {
  bucket: StyleBucket;
  /** Eligible candidates in display order (recent combinations moved to the end). */
  eligible: CandidateEvaluation[];
  /** Hidden candidates counted once each, by their first blocking reason. */
  hidden: Partial<Record<BlockReason, number>>;
  /** Hidden only because some piece's availability is unconfirmed. */
  waitingOnUnknown: number;
  total: number;
}

export function buildBuckets(candidates: readonly Candidate[], ctx: TodayContext): Record<StyleBucket, BucketView> {
  const out = {} as Record<StyleBucket, BucketView>;
  for (const bucket of STYLE_BUCKETS) {
    const evals = candidates
      .filter((c) => c.styleBucket === bucket)
      .sort((a, b) => a.rank - b.rank)
      .map((c) => evaluateCandidate(c, ctx));
    const eligible = evals.filter((e) => e.blocking.length === 0);
    const ordered = [...eligible.filter((e) => !e.deprioritized), ...eligible.filter((e) => e.deprioritized)];
    const hidden: Partial<Record<BlockReason, number>> = {};
    let waitingOnUnknown = 0;
    for (const e of evals) {
      if (e.blocking.length === 0) continue;
      const first = BLOCK_REASON_ORDER.find((r) => e.blocking.includes(r))!;
      hidden[first] = (hidden[first] ?? 0) + 1;
      if (e.blocking.length === 1 && e.blocking[0] === "unknown") waitingOnUnknown++;
    }
    out[bucket] = { bucket, eligible: ordered, hidden, waitingOnUnknown, total: evals.length };
  }
  return out;
}

/* --------------------------------------------------------- replacements */

export type ReplacementSource = "substitution" | "candidate" | "manual";

export interface ReplacementOption {
  itemId: string;
  source: ReplacementSource;
  note?: string;
  /** For source "candidate": the candidate whose remaining pieces match. */
  fromOutfitId?: string;
}

/**
 * Options for replacing one piece of the outfit currently shown.
 * Order: approved substitutions, then other saved candidates that match the remaining
 * pieces, then a manual pick of any wearable item in the same slot (labelled as such).
 */
export function replacementOptions(
  currentItemIds: readonly string[],
  target: string,
  candidate: Candidate,
  batchCandidates: readonly Candidate[],
  ctx: TodayContext,
): ReplacementOption[] {
  const current = new Set(currentItemIds);
  const rest = currentItemIds.filter((id) => id !== target);
  const targetSlot = ctx.items.get(target)?.slot ?? null;
  const wearable = (id: string) => {
    const it = ctx.items.get(id);
    return !!it && it.active && (it.availability === "available" || it.availability === "reusable");
  };
  const seen = new Set<string>();
  const out: ReplacementOption[] = [];

  for (const sub of candidate.substitutions) {
    if (sub.replace !== target) continue;
    for (const id of sub.with) {
      if (current.has(id) || seen.has(id) || !wearable(id)) continue;
      seen.add(id);
      out.push({ itemId: id, source: "substitution", ...(sub.note ? { note: sub.note } : {}) });
    }
  }

  for (const other of batchCandidates) {
    if (other.outfitId === candidate.outfitId || other.itemIds.length !== currentItemIds.length) continue;
    if (!rest.every((id) => other.itemIds.includes(id))) continue;
    const extra = other.itemIds.filter((id) => !rest.includes(id));
    if (extra.length !== 1) continue;
    const id = extra[0]!;
    if (id === target || seen.has(id) || !wearable(id)) continue;
    if (targetSlot && ctx.items.get(id)?.slot !== targetSlot) continue;
    seen.add(id);
    out.push({ itemId: id, source: "candidate", fromOutfitId: other.outfitId });
  }

  if (targetSlot) {
    for (const it of ctx.items.values()) {
      if (it.slot !== targetSlot || current.has(it.id) || seen.has(it.id) || !wearable(it.id)) continue;
      seen.add(it.id);
      out.push({ itemId: it.id, source: "manual" });
    }
  }
  return out;
}
