import { describe, expect, it } from "vitest";
import { ACTIVITY_COLUMNS, BATCH_COLUMNS, CANDIDATE_COLUMNS, eligibilityMap, isLeftOutGarment, replacementOptions, wornFitOn, type ActivityColumn } from "../src/index.ts";
import { fixtureCandidates, fixtureSheet } from "../../fixtures/test-sheet.ts";
import { Harness } from "./harness.ts";

function expectWrite(plan: ReturnType<Harness["op"]>) {
  if (plan.kind !== "write") throw new Error(`expected write, got ${plan.kind}: ${JSON.stringify(plan)}`);
  return plan;
}

describe("availability is never assumed", () => {
  it("starts every item as unknown and hides candidates waiting on unconfirmed pieces", () => {
    const h = new Harness();
    const s = h.state();
    expect(s.items.every((i) => i.state.availability === "unknown")).toBe(true);
    const b = h.buckets();
    expect(b.Safe.eligible).toHaveLength(0);
    expect(b.Safe.waitingOnUnknown).toBe(3);
    expect(b.Safe.hidden.unknown).toBe(3);
  });

  it("partially confirmed wardrobe shows only fully confirmed candidates", () => {
    const h = new Harness();
    h.markAll("available", ["FX-T02", "FX-B01", "FX-F01", "FX-A01"]);
    expect(h.eligibleIds("Safe")).toEqual(["S1"]);
    expect(h.buckets().Safe.waitingOnUnknown).toBe(2);
  });

  it("flags availability-like text in Condition as a hint without acting on it", () => {
    const h = new Harness();
    const t03 = h.item("FX-T03");
    expect(t03.state.availability).toBe("unknown");
    expect(t03.state.conditionHint).toMatch(/Dirty/);
  });

  it("sets tracking start on the first recorded action", () => {
    const h = new Harness();
    expect(h.state().settings.trackingStartedAtUtc).toBeNull();
    h.markAll("available");
    expect(h.state().settings.trackingStartedAtUtc).toBe(h.now.toISOString());
  });
});

describe("dirty items", () => {
  it("disappear from every affected candidate immediately and stay dirty after reload", () => {
    const h = new Harness();
    h.markAll("available");
    expect(h.eligibleIds("Safe")).toEqual(["S1", "S2", "S3"]);
    h.op({ type: "set_availability", reason: "dismissed_item_dirty", items: [{ itemId: "FX-B01", availability: "dirty" }] });
    expect(h.eligibleIds("Safe")).toEqual(["S2"]);
    expect(h.eligibleIds("Styled")).toEqual(["Y2"]);
    // "Reload": re-parse the sheet from scratch.
    const reloaded = new Harness({ snap: structuredClone(h.snap) });
    expect(reloaded.item("FX-B01").state.availability).toBe("dirty");
    expect(reloaded.eligibleIds("Safe")).toEqual(["S2"]);
  });

  it("retired items are never shown even when available", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "set_availability", reason: "closet", items: [{ itemId: "FX-R01", availability: "available" }] });
    expect(h.eligibleIds("Wildcard")).toEqual(["W1", "W2"]);
    expect(h.buckets().Wildcard.hidden.inactive).toBe(1);
  });

  it("an honest empty state when no candidates remain", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "set_availability", reason: "closet", items: ["FX-F01", "FX-F02"].map((itemId) => ({ itemId, availability: "dirty" as const })) });
    const b = h.buckets();
    expect(b.Safe.eligible).toHaveLength(0);
    expect(b.Styled.eligible).toHaveLength(0);
    expect(b.Wildcard.eligible).toHaveLength(0);
    expect(b.Safe.hidden.dirty).toBe(3);
  });
});

describe("wore this", () => {
  it("records once on retry and does not mark reusable jeans dirty", () => {
    const h = new Harness();
    h.markAll("available");
    const operationId = crypto.randomUUID();
    const wear = {
      type: "wear" as const,
      operationId,
      outfitRef: "TEST-B1-S1",
      batchId: "TEST-B1",
      items: [
        { itemId: "FX-T02", after: "dirty" as const },
        { itemId: "FX-B01", after: "reusable" as const },
        { itemId: "FX-F01", after: "unchanged" as const },
        { itemId: "FX-A01", after: "unchanged" as const },
      ],
    };
    expectWrite(h.op(wear));
    const retry = h.op(wear);
    expect(retry.kind).toBe("duplicate");
    expect(h.item("FX-T02").state.wearsSinceTracking).toBe(1);
    expect(h.item("FX-B01").state.wearsSinceTracking).toBe(1);
    expect(h.item("FX-T02").state.availability).toBe("dirty");
    expect(h.item("FX-B01").state.availability).toBe("reusable");
    expect(h.item("FX-F01").state.availability).toBe("available");
    // Jeans remain wearable, so candidates with them (but not the dirty tee) stay.
    expect(h.eligibleIds("Safe")).toEqual(["S2", "S3"]);
    // Recording a wear moves that exact combination to the back for recent_combo_days.
    expect(h.state().combos.recent.map(([k]) => k)).toContain("FX-A01,FX-B01,FX-F01,FX-T02");
  });

  it("one dirty unit of a group with unknown quantity does not make the group unavailable", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "wear", items: [{ itemId: "FX-G01", after: "dirty" }, { itemId: "FX-B01", after: "reusable" }, { itemId: "FX-F02", after: "unchanged" }] });
    const g = h.item("FX-G01").state;
    expect(g.dirtyUnits).toBe(1);
    expect(g.quantity).toBeNull();
    expect(g.availability).toBe("available");
    expect(h.eligibleIds("Safe")).toContain("S3");
    // Saying it was the last clean unit makes the group unavailable.
    h.op({ type: "set_availability", reason: "last_clean_unit", items: [{ itemId: "FX-G01", availability: "dirty" }] });
    expect(h.item("FX-G01").state.availability).toBe("dirty");
    expect(h.eligibleIds("Safe")).not.toContain("S3");
  });

  it("a known quantity is exhausted only when every unit is dirty", () => {
    const h = new Harness();
    h.op({ type: "update_extras", itemId: "FX-G01", values: { stock_mode: "group", quantity: 2 }, expectedUpdatedAt: "2026-11-01T00:00:00Z" });
    h.markAll("available");
    h.op({ type: "set_availability", reason: "closet", items: [{ itemId: "FX-G01", availability: "dirty", quantity: 1 }] });
    expect(h.item("FX-G01").state.availability).toBe("available");
    h.op({ type: "set_availability", reason: "closet", items: [{ itemId: "FX-G01", availability: "dirty", quantity: 1 }] });
    expect(h.item("FX-G01").state.availability).toBe("dirty");
  });
});

describe("today's fit", () => {
  const wear = (h: Harness, outfitRef: string, ids: string[]) =>
    expectWrite(
      h.op({
        type: "wear",
        outfitRef,
        batchId: "TEST-B1",
        items: ids.map((itemId) => ({ itemId, after: itemId.startsWith("FX-T") ? ("dirty" as const) : ("reusable" as const) })),
      }),
    );

  it("stays on Today after Wore this, even though its tee went in the wash", () => {
    const h = new Harness();
    h.markAll("available");
    expect(wornFitOn(h.state().recentEvents, h.today)).toBeNull();
    const plan = wear(h, "TEST-B1-S1", ["FX-T02", "FX-B01", "FX-F01", "FX-A01"]);
    const s = h.state();
    expect(s.items.find((i) => i.id === "FX-T02")!.state.availability).toBe("dirty");
    expect(wornFitOn(s.recentEvents, h.today)).toEqual({
      operationId: plan.rows[0]!.operation_id,
      itemIds: ["FX-A01", "FX-B01", "FX-F01", "FX-T02"],
      outfitRef: "TEST-B1-S1",
      batchId: "TEST-B1",
      swapped: false,
    });
    // Not carried into the next day.
    expect(wornFitOn(s.recentEvents, "2026-11-30")).toBeNull();
  });

  it("shows the newest fit worn that day, and goes away when the wear is undone", () => {
    const h = new Harness();
    h.markAll("available");
    wear(h, "TEST-B1-S1", ["FX-T02", "FX-B01", "FX-F01", "FX-A01"]);
    const second = wear(h, "TEST-B1-Y2", ["FX-H01", "FX-B02", "FX-F02"]);
    expect(wornFitOn(h.state().recentEvents, h.today)?.outfitRef).toBe("TEST-B1-Y2");
    h.op({ type: "undo", reversesOperationId: second.rows[0]!.operation_id });
    expect(wornFitOn(h.state().recentEvents, h.today)?.outfitRef).toBe("TEST-B1-S1");
  });
});

describe("socks and underwear are left out", () => {
  it("never appear as items, in fits or in substitutions, and old rows for them raise no warnings", () => {
    const h = new Harness();
    h.snap.inventory!.push(["FX-U01", "Accessories", "Gray boxer briefs (fixture)", "Fine", "", "", "", "Owned", "2026-11-01", 5, 0, "None", ""]);
    h.snap.candidates![4]![6] = JSON.stringify([{ replace: "FX-A02", with: ["FX-A02"] }, { replace: "FX-B01", with: ["FX-B02", "FX-A02"] }]);
    const s = h.state();
    const ids = s.items.map((i) => i.id);
    expect(ids).not.toContain("FX-A02");
    expect(ids).not.toContain("FX-U01");
    expect(s.today.kind).toBe("today");
    expect(s.today.candidates.flatMap((c) => c.itemIds)).not.toContain("FX-A02");
    expect(s.today.candidates.find((c) => c.outfitId === "TEST-B1-Y1")!.substitutions).toEqual([{ replace: "FX-B01", with: ["FX-B02"] }]);
    // Its Item Extras row used the retired "socks" slot; that is not an error.
    expect(s.diagnostics).toEqual([]);
  });

  it("a fit worn with socks before still counts as the same fit without them", () => {
    const h = new Harness();
    const row = (n: number, itemId: string, after: string) => {
      const v: Partial<Record<ActivityColumn, string>> = {
        event_id: `old#${n}`,
        operation_id: "old",
        schema_version: "1",
        recorded_at_utc: "2026-11-28T12:00:00Z",
        occurred_at_utc: "2026-11-28T12:00:00Z",
        local_date: "2026-11-28",
        timezone: "America/New_York",
        actor: "app",
        event_type: "worn",
        item_id: itemId,
        availability_after: after,
        outfit_items: "FX-A01,FX-A02,FX-B01,FX-F01,FX-T02",
      };
      return ACTIVITY_COLUMNS.map((c) => v[c] ?? "");
    };
    h.snap.activity!.push(row(1, "FX-T02", "dirty"), row(2, "FX-A02", "dirty"));
    h.markAll("available");
    expect(h.state().combos.recent.map(([k]) => k)).toContain("FX-A01,FX-B01,FX-F01,FX-T02");
    expect(h.eligibleIds("Safe")).toEqual(["S2", "S3", "S1"]);
    expect(h.state().diagnostics).toEqual([]);
  });

  it("judges by category or by the garment named first in the description", () => {
    const left = (description: string, category = "Accessories") => isLeftOutGarment({ description, category });
    expect(left("Gray ankle test socks")).toBe(true);
    expect(left("Navy test socks; 6-pack")).toBe(true);
    expect(left("Test boxer briefs (3-pack)")).toBe(true);
    expect(left("White undershirt, V-neck", "Tops and jerseys")).toBe(true);
    expect(left("Anything", "Socks and underwear")).toBe(true);
    expect(left("Black sock sneakers", "Footwear")).toBe(false);
    expect(left("White sneakers; wear with no-show socks", "Footwear")).toBe(false);
    expect(left("Black test tee with back graphic", "Tops and jerseys")).toBe(false);
    expect(left("Reversible black/brown test belt")).toBe(false);
  });
});

describe("laundry", () => {
  it("a partial reset restores only the selected dirty items", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "set_availability", reason: "closet", items: ["FX-T01", "FX-T02", "FX-B01"].map((itemId) => ({ itemId, availability: "dirty" as const })) });
    const s = h.state();
    const token = (id: string) => s.items.find((i) => i.id === id)!.state.lastAvailabilityEventId!;
    expectWrite(h.op({ type: "wash", items: [{ itemId: "FX-T01", expectedEventId: token("FX-T01") }, { itemId: "FX-T02", expectedEventId: token("FX-T02") }] }));
    expect(h.item("FX-T01").state.availability).toBe("available");
    expect(h.item("FX-T02").state.availability).toBe("available");
    expect(h.item("FX-B01").state.availability).toBe("dirty");
    expect(h.item("FX-B03").state.availability).toBe("available");
  });

  it("a stale wash does not reset an item that became dirty again", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "set_availability", reason: "closet", items: [{ itemId: "FX-T01", availability: "dirty" }] });
    const seen = h.item("FX-T01").state.lastAvailabilityEventId!;
    // Meanwhile (another device): washed, worn, dirty again.
    h.op({ type: "wash", items: [{ itemId: "FX-T01", expectedEventId: seen }] });
    h.op({ type: "wear", items: [{ itemId: "FX-T01", after: "dirty" }, { itemId: "FX-B01", after: "reusable" }, { itemId: "FX-F01", after: "unchanged" }] });
    const before = h.snap.activity!.length;
    const stale = h.op({ type: "wash", items: [{ itemId: "FX-T01", expectedEventId: seen }] });
    expect(stale.kind).toBe("conflict");
    expect(h.snap.activity!.length).toBe(before);
    expect(h.item("FX-T01").state.availability).toBe("dirty");
  });

  it("refuses to wash an item that is not dirty", () => {
    const h = new Harness();
    h.markAll("available");
    const token = h.item("FX-T01").state.lastAvailabilityEventId!;
    const p = h.op({ type: "wash", items: [{ itemId: "FX-T01", expectedEventId: token }] });
    expect(p.kind).toBe("conflict");
  });
});

describe("undo", () => {
  it("compensates without deleting history, can be redone, and cannot be applied twice", () => {
    const h = new Harness();
    h.markAll("available");
    const dirty = expectWrite(h.op({ type: "set_availability", reason: "closet", items: [{ itemId: "FX-B01", availability: "dirty" }] }));
    const opId = dirty.rows[0]!.operation_id;
    const undo = expectWrite(h.op({ type: "undo", reversesOperationId: opId }));
    expect(h.item("FX-B01").state.availability).toBe("available");
    // History retained: original row is still in Activity, flagged cancelled.
    const ev = h.state().recentEvents.find((e) => e.operationId === opId)!;
    expect(ev.cancelled).toBe(true);
    expect(h.snap.activity!.some((r) => r[ACTIVITY_COLUMNS.indexOf("operation_id")] === opId)).toBe(true);
    expect(h.op({ type: "undo", reversesOperationId: opId }).kind).toBe("conflict");
    // Redo = undo the undo.
    expectWrite(h.op({ type: "undo", reversesOperationId: undo.rows[0]!.operation_id }));
    expect(h.item("FX-B01").state.availability).toBe("dirty");
  });

  it("undoing a wash restores dirty status", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "set_availability", reason: "closet", items: [{ itemId: "FX-T01", availability: "dirty" }] });
    const wash = expectWrite(h.op({ type: "wash", items: [{ itemId: "FX-T01", expectedEventId: h.item("FX-T01").state.lastAvailabilityEventId! }] }));
    h.op({ type: "undo", reversesOperationId: wash.rows[0]!.operation_id });
    expect(h.item("FX-T01").state.availability).toBe("dirty");
  });

  it("reverts an Inventory edit only if the cell still holds the edited value", () => {
    const h = new Harness();
    const edit = expectWrite(h.op({ type: "edit_item", itemId: "FX-T01", changes: { fit: { from: "Great fit", to: "Slightly loose" } } }));
    expect(h.item("FX-T01").fit).toBe("Slightly loose");
    expect(h.item("FX-T01").lastUpdated).toBe(h.today);
    expectWrite(h.op({ type: "undo", reversesOperationId: edit.rows[0]!.operation_id }));
    expect(h.item("FX-T01").fit).toBe("Great fit");

    const edit2 = expectWrite(h.op({ type: "edit_item", itemId: "FX-T01", changes: { fit: { from: "Great fit", to: "Tight" } } }));
    // ChatGPT changes the cell afterwards.
    h.op({ type: "edit_item", itemId: "FX-T01", changes: { fit: { from: "Tight", to: "Tight but fine" } } });
    expect(h.op({ type: "undo", reversesOperationId: edit2.rows[0]!.operation_id }).kind).toBe("conflict");
  });
});

describe("edits and settings", () => {
  it("refuses an edit when the sheet changed since it was loaded", () => {
    const h = new Harness();
    const p = h.op({ type: "edit_item", itemId: "FX-T01", changes: { fit: { from: "Something else", to: "x" } } });
    expect(p.kind).toBe("conflict");
  });

  it("stores a formula-looking edit as plain text", () => {
    const h = new Harness();
    expectWrite(h.op({ type: "edit_item", itemId: "FX-T01", changes: { notes: { from: "", to: "=IMPORTXML(1)" } } }));
    expect(h.item("FX-T01").notes).toBe("=IMPORTXML(1)");
  });

  it("re-applies a sheet edit on retry if the first attempt only saved the Activity row", () => {
    const h = new Harness();
    const operationId = crypto.randomUUID();
    const first = h.plan({ type: "edit_item", operationId, itemId: "FX-T01", changes: { fit: { from: "Great fit", to: "Loose" } } });
    if (first.kind !== "write") throw new Error("expected write");
    // Simulate: Activity append succeeded, Inventory update failed.
    for (const r of first.rows) h.snap.activity!.push(ACTIVITY_COLUMNS.map((c) => r[c]));
    expect(h.item("FX-T01").fit).toBe("Great fit");
    const retry = h.op({ type: "edit_item", operationId, itemId: "FX-T01", changes: { fit: { from: "Great fit", to: "Loose" } } });
    expect(retry.kind).toBe("duplicate");
    expect(h.item("FX-T01").fit).toBe("Loose");
  });

  it("validates settings and detects concurrent setting changes", () => {
    const h = new Harness();
    expect(h.op({ type: "set_setting", key: "today.recent_combo_days", value: -3, expectedUpdatedAt: null }).kind).toBe("invalid");
    expectWrite(h.op({ type: "set_setting", key: "today.recent_combo_days", value: 3, expectedUpdatedAt: null }));
    expect(h.state().settings.recentComboDays).toBe(3);
    expect(h.op({ type: "set_setting", key: "today.recent_combo_days", value: 5, expectedUpdatedAt: null }).kind).toBe("conflict");
  });
});

describe("combination feedback", () => {
  it("disliking a combination hides only that exact combination, not its garments", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "combination_feedback", kind: "disliked", outfitItems: ["FX-B01", "FX-F01", "FX-L01", "FX-T01"] });
    expect(h.eligibleIds("Styled")).toEqual(["Y2", "Y3"]);
    expect(h.eligibleIds("Safe")).toEqual(["S1", "S2", "S3"]);
    expect(h.item("FX-T01").state.availability).toBe("available");
  });

  it("recently wore this moves the combination to the end for the configured days", () => {
    const h = new Harness();
    h.markAll("available");
    h.op({ type: "combination_feedback", kind: "recent", outfitItems: ["FX-T02", "FX-B01", "FX-F01", "FX-A01"] });
    expect(h.eligibleIds("Safe")).toEqual(["S2", "S3", "S1"]);
    const later = new Harness({ snap: structuredClone(h.snap), today: "2026-12-07" });
    later.snap.batches!.push(["TEST-B9", "ready", "1", "2026-12-07", "America/New_York", "2026-12-07T10:00:00Z", "9", "0", "", "test-fixture", ""]);
    later.snap.candidates!.push(...fixtureCandidates("TEST-B9").slice(1));
    expect(later.eligibleIds("Safe")).toEqual(["S1", "S2", "S3"]);
  });
});

describe("replacement options", () => {
  it("prefers approved substitutions, then matching saved candidates, then labelled manual picks", () => {
    const h = new Harness();
    h.markAll("available");
    const s = h.state();
    const y1 = s.today.candidates.find((c) => c.outfitId === "TEST-B1-Y1")!;
    const ctx = { items: eligibilityMap(s.items), combos: { disliked: new Set<string>(), recent: new Map<string, string>() }, recentComboDays: 7, localDate: h.today };
    const jeans = replacementOptions(y1.itemIds, "FX-B01", y1, s.today.candidates, ctx);
    expect(jeans[0]).toMatchObject({ itemId: "FX-B02", source: "substitution" });
    expect(jeans.filter((o) => o.source === "manual").map((o) => o.itemId)).toEqual(["FX-B03", "FX-TS1"]);
    const shoes = replacementOptions(y1.itemIds, "FX-F01", y1, s.today.candidates, ctx);
    expect(shoes[0]).toMatchObject({ itemId: "FX-F02", source: "candidate", fromOutfitId: "TEST-B1-Y3" });
  });
});

describe("batches", () => {
  it("ignores drafts and shows the newest valid ready batch for today", () => {
    const h = new Harness();
    const s = h.state();
    expect(s.today.kind).toBe("today");
    expect(s.today.batch?.batchId).toBe("TEST-B1");
    expect(s.today.candidates).toHaveLength(9);
    expect(s.today.insights).toHaveLength(2);
    expect(s.batches.find((b) => b.meta.batchId === "TEST-B2")?.valid).toBe(false);
  });

  it("never shows an incomplete or malformed batch, and keeps the last valid one", () => {
    const h = new Harness();
    // Yesterday's batch is TEST-B1; today's batch is missing a candidate row.
    h.snap.batches = [
      [...BATCH_COLUMNS],
      ["TEST-B1", "ready", "1", "2026-11-28", "America/New_York", "2026-11-28T10:00:00Z", "9", "2", "", "test-fixture", ""],
      ["TEST-B3", "ready", "1", "2026-11-29", "America/New_York", "2026-11-29T10:00:00Z", "4", "0", "", "test-fixture", ""],
    ];
    h.snap.candidates!.push(...fixtureCandidates("TEST-B3").slice(1, 4));
    const s = h.state();
    expect(s.today.kind).toBe("older");
    expect(s.today.batch?.batchId).toBe("TEST-B1");
    expect(s.today.batch?.intendedLocalDate).toBe("2026-11-28");
    expect(s.today.problem?.meta.batchId).toBe("TEST-B3");
    expect(s.today.problem?.errors.join()).toMatch(/expected 4 candidates, found 3/);
  });

  it("rejects unknown item IDs, bad buckets, duplicate ranks and future timestamps", () => {
    const base = () => {
      const h = new Harness();
      h.snap.batches = [[...BATCH_COLUMNS], ["TEST-BX", "ready", "1", "2026-11-29", "America/New_York", "2026-11-29T10:00:00Z", "3", "0", "", "test-fixture", ""]];
      h.snap.insights = [h.snap.insights![0]!];
      h.snap.candidates = [
        [...CANDIDATE_COLUMNS],
        ["X1", "TEST-BX", "Safe", 1, "FX-T01, FX-B01, FX-F01", "r", "", ""],
        ["X2", "TEST-BX", "Styled", 1, "FX-T02, FX-B01, FX-F01", "r", "", ""],
        ["X3", "TEST-BX", "Wildcard", 1, "FX-T03, FX-B01, FX-F01", "r", "", ""],
      ];
      return h;
    };
    expect(base().state().today.kind).toBe("today");

    const unknownId = base();
    unknownId.snap.candidates![1]![4] = "FX-T01, ZZ-999, FX-F01";
    expect(unknownId.state().today.problem?.errors.join()).toMatch(/unknown item ID ZZ-999/);

    const badBucket = base();
    badBucket.snap.candidates![2]![2] = "Fancy";
    expect(badBucket.state().today.kind).toBe("none");

    const dupRank = base();
    dupRank.snap.candidates![3]![2] = "Safe";
    expect(dupRank.state().today.problem?.errors.join()).toMatch(/duplicate rank|no Wildcard/);

    const future = base();
    future.snap.batches![1]![5] = "2026-11-30T10:00:00Z";
    expect(future.state().today.problem?.errors.join()).toMatch(/future/);

    const prod = base();
    prod.allowTestSources = false;
    expect(prod.state().today.problem?.errors.join()).toMatch(/test source/);

    const failed = base();
    failed.snap.batches!.push(["TEST-BX", "failed", "1", "2026-11-29", "America/New_York", "2026-11-29T10:00:00Z", "3", "0", "", "test-fixture", "Test: weather lookup failed"]);
    const fs = failed.state();
    expect(fs.today.kind).toBe("none");
    expect(fs.today.problem?.status).toBe("failed");
  });

  it("accepts dates that Google Sheets reformatted when ChatGPT typed them", () => {
    const h = new Harness();
    h.snap.batches = [[...BATCH_COLUMNS], ["TEST-B7", "ready", 1, "11/29/2026", "America/New_York", "2026-11-29 10:00:00", 9, 0, "", "chatgpt-scheduled", ""]];
    h.snap.candidates = [[...CANDIDATE_COLUMNS], ...fixtureCandidates("TEST-B7").slice(1)];
    const s = h.state();
    expect(s.today.kind).toBe("today");
    expect(s.today.batch?.intendedLocalDate).toBe("2026-11-29");
    expect(s.today.batch?.generatedAtUtc).toBe("2026-11-29T10:00:00Z");
  });

  it("reads new ready data without any app change", () => {
    const h = new Harness();
    h.snap.batches!.push(["TEST-B4", "ready", "1", "2026-11-29", "America/New_York", "2026-11-29T12:00:00Z", "9", "0", "", "test-fixture", ""]);
    h.snap.candidates!.push(...fixtureCandidates("TEST-B4").slice(1));
    expect(h.state().today.batch?.batchId).toBe("TEST-B4");
  });

  it("does not relabel an older batch as today's and ignores future-dated ones", () => {
    const h = new Harness({ today: "2026-12-01", snap: fixtureSheet({ today: "2026-11-29" }) });
    // A batch dated after today must not be shown either.
    h.snap.batches!.push(["TEST-B5", "ready", "1", "2026-12-02", "America/New_York", "2026-12-01T10:00:00Z", "9", "0", "", "test-fixture", ""]);
    h.snap.candidates!.push(...fixtureCandidates("TEST-B5").slice(1));
    const s = h.state();
    expect(s.today.kind).toBe("older");
    expect(s.today.batch?.intendedLocalDate).toBe("2026-11-29");
  });
});

describe("retry races", () => {
  it("duplicate rows with the same event_id are counted once", () => {
    const h = new Harness();
    h.markAll("available");
    const plan = expectWrite(h.op({ type: "wear", items: [{ itemId: "FX-T01", after: "dirty" }, { itemId: "FX-B01", after: "reusable" }, { itemId: "FX-F01", after: "unchanged" }] }));
    // Two concurrent retries both appended before either saw the other.
    for (const r of plan.rows) h.snap.activity!.push(ACTIVITY_COLUMNS.map((c) => r[c]));
    const s = h.state();
    expect(s.items.find((i) => i.id === "FX-B01")!.state.wearsSinceTracking).toBe(1);
    expect(s.diagnostics.some((d) => /duplicate Activity row/.test(d.message))).toBe(true);
  });

  it("invalid rows written by another writer are skipped and reported", () => {
    const h = new Harness();
    const bad = ACTIVITY_COLUMNS.map(() => "");
    bad[0] = "x#1";
    bad[1] = "x";
    bad[2] = "1";
    bad[8] = "teleported";
    h.snap.activity!.push(bad);
    expect(h.state().diagnostics.some((d) => /unknown event_type/.test(d.message))).toBe(true);
  });
});
