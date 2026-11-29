import { applyPlan } from "../../fixtures/apply-plan.ts";
import { fixtureSheet } from "../../fixtures/test-sheet.ts";
import {
  buildBuckets,
  buildStateResponse,
  deriveStates,
  eligibilityMap,
  OperationRequest,
  parseSnapshot,
  planOperation,
  type Plan,
  type SheetSnapshot,
  type StateResponse,
} from "../src/index.ts";

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
export type OpInput = DistributiveOmit<OperationRequest, "operationId" | "occurredAtUtc" | "localDate" | "timezone"> & {
  operationId?: string;
};

export class Harness {
  snap: SheetSnapshot;
  now: Date;
  today: string;
  tz = "America/New_York";
  allowTestSources = true;

  constructor(opts: { today?: string; now?: string; snap?: SheetSnapshot } = {}) {
    this.today = opts.today ?? "2026-11-29";
    this.now = new Date(opts.now ?? `${this.today}T13:00:00Z`);
    this.snap = opts.snap ?? fixtureSheet({ today: this.today });
  }

  model() {
    return parseSnapshot(this.snap);
  }

  derive() {
    const model = this.model();
    return { model, derived: deriveStates(model) };
  }

  tick() {
    this.now = new Date(this.now.getTime() + 1000);
  }

  plan(input: OpInput): Plan {
    this.tick();
    const req = OperationRequest.parse({
      operationId: input.operationId ?? crypto.randomUUID(),
      occurredAtUtc: this.now.toISOString(),
      localDate: this.today,
      timezone: this.tz,
      ...input,
    });
    const { model, derived } = this.derive();
    return planOperation(req, { model, derived, nowUtc: this.now.toISOString(), actor: "app" });
  }

  /** Plan and apply; returns the plan. */
  op(input: OpInput): Plan {
    const plan = this.plan(input);
    applyPlan(this.snap, plan);
    return plan;
  }

  state(): StateResponse {
    const { model, derived } = this.derive();
    return buildStateResponse(model, derived, { now: this.now, localDate: this.today, allowTestSources: this.allowTestSources });
  }

  item(id: string) {
    const it = this.state().items.find((i) => i.id === id);
    if (!it) throw new Error(`no item ${id}`);
    return it;
  }

  buckets() {
    const s = this.state();
    return buildBuckets(s.today.candidates, {
      items: eligibilityMap(s.items),
      combos: { disliked: new Set(s.combos.disliked), recent: new Map(s.combos.recent) },
      recentComboDays: s.settings.recentComboDays,
      localDate: this.today,
    });
  }

  eligibleIds(bucket: "Safe" | "Styled" | "Wildcard") {
    return this.buckets()[bucket].eligible.map((e) => e.candidate.outfitId.split("-").at(-1));
  }

  markAll(availability: "available" | "dirty" | "unknown", ids?: string[]) {
    const all = ids ?? this.state().items.filter((i) => i.state.active).map((i) => i.id);
    return this.op({ type: "set_availability", reason: "reconciliation", items: all.map((itemId) => ({ itemId, availability })) });
  }
}
