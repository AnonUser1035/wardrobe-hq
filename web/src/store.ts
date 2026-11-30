import { useSyncExternalStore } from "react";
import type { Availability, ClientItem, Conflict, OperationRequest, StateResponse } from "@wardrobe/shared";
import { ApiError, api } from "./api.ts";
import { getToken, onTokenChange, renewPassIfStale, setToken } from "./auth.ts";
import { deviceLocalDate, deviceTimezone } from "./format.ts";

export interface Toast {
  id: string;
  kind: "info" | "success" | "error";
  text: string;
  action?: { label: string; run: () => void };
  sticky?: boolean;
}

export interface AppState {
  token: string | null;
  data: StateResponse | null;
  loadedAt: number | null;
  loading: boolean;
  loadError: ApiError | null;
  online: boolean;
  pending: number;
  toasts: Toast[];
  /** Outfit IDs skipped with "Show another", per batch, this session only. */
  skipped: Record<string, string[]>;
  /** Shown on the sign-in screen (e.g. "Your sign-in expired"). */
  authMessage: string | null;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let state: AppState = {
  token: getToken(),
  data: null,
  loadedAt: null,
  loading: false,
  loadError: null,
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  pending: 0,
  toasts: [],
  skipped: {},
  authMessage: null,
};

function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  for (const l of listeners) l();
}

export function useApp(): AppState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function getState(): AppState {
  return state;
}

/* ----------------------------------------------------------------- toasts */

let toastSeq = 0;
export function toast(t: Omit<Toast, "id">, ttlMs = 6000): string {
  const id = `t${++toastSeq}`;
  set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
  if (!t.sticky) setTimeout(() => dismissToast(id), ttlMs);
  return id;
}

export function dismissToast(id: string) {
  set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

/* --------------------------------------------------------- connectivity */

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    set({ online: true });
    void refresh();
  });
  window.addEventListener("offline", () => set({ online: false }));
}

/* ------------------------------------------------------------------ auth */

let retryAfterSignIn: (() => void) | null = null;

onTokenChange((t) => {
  set({ token: t, authMessage: t ? null : state.authMessage });
  if (t) {
    void refresh().then(() => {
      const r = retryAfterSignIn;
      retryAfterSignIn = null;
      r?.();
    });
  }
});

function handleAuthError(e: ApiError, retry?: () => void): boolean {
  if (e.status !== 401) return false;
  retryAfterSignIn = retry ?? null;
  setToken(null);
  const details = e.body?.details ?? [];
  set({
    authMessage: details.includes("revoked")
      ? "You were signed out everywhere. Sign in again to continue."
      : details.includes("expired")
        ? "Your sign-in expired. Sign in again to continue."
        : "Please sign in again.",
  });
  return true;
}

/* ------------------------------------------------------------------ data */

let loadSeq = 0;

/**
 * The newest state the server has sent, plus the optimistic changes still waiting for
 * their own save. What's on screen is always base + pending patches, so a response that
 * finishes out of order can never undo a tap that is still saving.
 */
let serverBase: StateResponse | null = null;
let baseTime = "";
const pendingPatches = new Map<string, (d: StateResponse) => StateResponse>();

function acceptServerState(next: StateResponse) {
  if (!serverBase || next.serverTimeUtc >= baseTime) {
    serverBase = next;
    baseTime = next.serverTimeUtc;
  }
}

function recompute(): StateResponse | null {
  if (!serverBase) return state.data;
  let d = serverBase;
  for (const patch of pendingPatches.values()) d = patch(d);
  return d;
}

/** Re-read everything from the sheet. A failure keeps what is on screen. */
export async function refresh(): Promise<void> {
  const token = getToken();
  if (!token) {
    set({ token: null });
    return;
  }
  const seq = ++loadSeq;
  set({ loading: true });
  try {
    const data = await api.state(token, deviceLocalDate());
    if (seq !== loadSeq) return;
    acceptServerState(data);
    set({ data: recompute(), loadedAt: Date.now(), loading: false, loadError: null });
    void renewPassIfStale();
  } catch (e) {
    if (seq !== loadSeq) return;
    const err = e instanceof ApiError ? e : new ApiError(0, null, true);
    set({ loading: false, loadError: err });
    if (handleAuthError(err)) return;
    if (state.data) {
      toast({ kind: "error", text: `Couldn't refresh: ${err.message} Showing the last loaded data.` });
    }
  }
}

/* ------------------------------------------------------------ operations */

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
export type OpInput = DistributiveOmit<OperationRequest, "operationId" | "occurredAtUtc" | "localDate" | "timezone">;

export function makeOp(input: OpInput): OperationRequest {
  return {
    ...input,
    operationId: crypto.randomUUID(),
    occurredAtUtc: new Date().toISOString(),
    localDate: deviceLocalDate(),
    timezone: deviceTimezone(),
  } as OperationRequest;
}

export interface RunResult {
  ok: boolean;
  conflicts?: Conflict[];
  error?: ApiError;
}

export interface RunOptions {
  /** What the change was, for toasts: "Marked 2 items dirty". */
  label: string;
  /** Offer Undo after success. */
  undoable?: boolean;
  /** Show the change immediately; rolled back if saving fails. */
  optimistic?: (data: StateResponse) => StateResponse;
  quiet?: boolean;
}

/**
 * Save one change. The same operation (same operationId) is reused for retries,
 * so a retry can never record it twice.
 */
export async function runOp(op: OperationRequest, opts: RunOptions): Promise<RunResult> {
  const token = getToken();
  if (!state.online) {
    toast({ kind: "error", text: "You're offline. Nothing was saved." });
    return { ok: false };
  }
  if (!token) {
    retryAfterSignIn = () => void runOp(op, opts);
    set({ authMessage: "Sign in to save that change." });
    return { ok: false };
  }
  if (!serverBase && state.data) acceptServerState(state.data);
  if (opts.optimistic) {
    pendingPatches.set(op.operationId, opts.optimistic);
    set({ data: recompute() });
  }
  set((s) => ({ pending: s.pending + 1 }));
  try {
    const res = await api.op(token, op, deviceLocalDate());
    pendingPatches.delete(op.operationId);
    acceptServerState(res.state);
    set((s) => ({ pending: s.pending - 1, data: recompute(), loadedAt: Date.now(), loadError: null }));
    if (!opts.quiet) {
      toast({
        kind: "success",
        text: res.duplicate ? `${opts.label} (already saved)` : opts.label,
        action: opts.undoable && !res.duplicate ? { label: "Undo", run: () => void undo(op.operationId, opts.label) } : undefined,
      }, opts.undoable ? 8000 : 4000);
    }
    for (const w of res.warnings) toast({ kind: "info", text: w });
    if (res.currentSnapshot === "stale") toast({ kind: "info", text: "Saved. The sheet's Current summary tab couldn't be refreshed; it will catch up on the next change." });
    return { ok: true };
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError(0, null, true);
    pendingPatches.delete(op.operationId);
    set((s) => ({ pending: s.pending - 1, data: recompute() }));
    if (handleAuthError(err, () => void runOp(op, opts))) return { ok: false, error: err };
    if (err.status === 409 && err.body?.conflicts) {
      toast({ kind: "error", text: err.message, action: { label: "Reload", run: () => void refresh() } }, 10000);
      return { ok: false, conflicts: err.body.conflicts, error: err };
    }
    const recorded = err.body?.recorded ? " Part of it was recorded; retrying will finish it safely." : "";
    toast(
      {
        kind: "error",
        text: `Not saved: ${err.message}${recorded}`,
        sticky: true,
        action: err.body?.retryable !== false ? { label: "Retry", run: () => void runOp(op, opts) } : undefined,
      },
      0,
    );
    return { ok: false, error: err };
  }
}

export async function undo(operationId: string, label: string, opts: Partial<RunOptions> = {}): Promise<RunResult> {
  return runOp(makeOp({ type: "undo", reversesOperationId: operationId }), { label: `Undid: ${label}`, ...opts });
}

/* -------------------------------------------------------- session state */

export function skipOutfit(batchId: string, outfitId: string) {
  set((s) => ({ skipped: { ...s.skipped, [batchId]: [...(s.skipped[batchId] ?? []), outfitId] } }));
}

export function unskipBucket(batchId: string, outfitIds: string[]) {
  set((s) => ({ skipped: { ...s.skipped, [batchId]: (s.skipped[batchId] ?? []).filter((id) => !outfitIds.includes(id)) } }));
}

/* ------------------------------------------------ optimistic helpers */

export function withAvailability(data: StateResponse, changes: { itemId: string; availability: Availability; quantity?: number }[]): StateResponse {
  const byId = new Map(changes.map((c) => [c.itemId, c]));
  return {
    ...data,
    items: data.items.map((it): ClientItem => {
      const c = byId.get(it.id);
      if (!c) return it;
      const s = { ...it.state };
      if (s.stockMode === "group" && c.quantity) {
        s.dirtyUnits = c.availability === "dirty" ? s.dirtyUnits + c.quantity : Math.max(0, s.dirtyUnits - c.quantity);
      } else {
        s.availability = c.availability;
        if (s.stockMode === "group") s.groupState = c.availability;
        if (c.availability !== "dirty" && s.stockMode === "group") s.dirtyUnits = 0;
      }
      return { ...it, state: s };
    }),
  };
}

/** Flip an item between available and not available (dirty), with Undo. */
export function setItemAvailable(item: ClientItem, available: boolean, ctx: { label?: string; outfitRef?: string; batchId?: string; outfitItems?: string[] } = {}) {
  const availability = available ? ("available" as const) : ("dirty" as const);
  const name = item.description ? item.description.replace(/\([^)]*\)/g, "").split(/[;,]/)[0]!.trim() : item.id;
  return runOp(
    makeOp({
      type: "set_availability",
      reason: ctx.outfitRef ? "dismissed_item_dirty" : "closet",
      outfitRef: ctx.outfitRef,
      batchId: ctx.batchId,
      outfitItems: ctx.outfitItems,
      items: [{ itemId: item.id, availability }],
    }),
    {
      label: ctx.label ?? (available ? `${name} is available` : `${name} marked dirty`),
      undoable: true,
      optimistic: (d) => withAvailability(d, [{ itemId: item.id, availability }]),
    },
  );
}

/** One tap: every active item that isn't available becomes available (explicit, with Undo). */
export function markEverythingAvailable(items: ClientItem[], onlyUnconfirmed = false) {
  const targets = items.filter(
    (i) => i.state.active && (onlyUnconfirmed ? i.state.availability === "unknown" : i.state.availability !== "available" && i.state.availability !== "reusable"),
  );
  if (targets.length === 0) {
    toast({ kind: "info", text: "Everything is already available." });
    return Promise.resolve({ ok: true } as RunResult);
  }
  const list = targets.map((i) => ({ itemId: i.id, availability: "available" as const }));
  return runOp(makeOp({ type: "set_availability", reason: "reconciliation", items: list }), {
    label: `Marked ${targets.length} ${targets.length === 1 ? "item" : "items"} available`,
    undoable: true,
    optimistic: (d) => withAvailability(d, list),
  });
}

/** One tap: everything currently in the wash comes back clean (stale-checked per item, with Undo). */
export function washEverything(items: ClientItem[]) {
  const dirty = items.filter((i) => i.state.active && (i.state.availability === "dirty" || i.state.dirtyUnits > 0) && i.state.lastAvailabilityEventId);
  if (dirty.length === 0) return Promise.resolve({ ok: true } as RunResult);
  return runOp(makeOp({ type: "wash", items: dirty.map((i) => ({ itemId: i.id, expectedEventId: i.state.lastAvailabilityEventId! })) }), {
    label: `Everything's clean (${dirty.length} ${dirty.length === 1 ? "item" : "items"})`,
    undoable: true,
    optimistic: (d) => withAvailability(d, dirty.map((i) => ({ itemId: i.id, availability: "available" as const }))),
  });
}
