/** Test helper: apply a write plan to an in-memory snapshot, like the Worker does to the sheet. */
import {
  ACTIVITY_COLUMNS,
  ITEM_EXTRAS_COLUMNS,
  SETTINGS_COLUMNS,
  type Plan,
  type SheetSnapshot,
  type SideEffect,
} from "../shared/src/index.ts";

export function applyEffects(snapshot: SheetSnapshot, effects: readonly SideEffect[]): void {
  for (const eff of effects) {
    if (eff.kind === "inventory_update") {
      const inv = snapshot.inventory!;
      const header = (inv[0] ?? []).map(String);
      const row = inv[eff.rowNumber - 1]!;
      for (const c of eff.cells) row[header.indexOf(c.header)] = c.value;
    } else if (eff.kind === "extras_upsert") {
      const values = ITEM_EXTRAS_COLUMNS.map((c) => eff.row[c]);
      upsert((snapshot.itemExtras ??= [[...ITEM_EXTRAS_COLUMNS]]), eff.rowNumber, values);
    } else {
      const values = SETTINGS_COLUMNS.map((c) => eff.row[c]);
      upsert((snapshot.settings ??= [[...SETTINGS_COLUMNS]]), eff.rowNumber, values);
    }
  }
}

function upsert(table: unknown[][], rowNumber: number | null, values: string[]) {
  if (rowNumber === null) table.push(values);
  else table[rowNumber - 1] = values;
}

export function applyPlan(snapshot: SheetSnapshot, plan: Plan): void {
  if (plan.kind === "write") {
    const act = (snapshot.activity ??= [[...ACTIVITY_COLUMNS]]);
    for (const r of plan.rows) act.push(ACTIVITY_COLUMNS.map((c) => r[c]));
    applyEffects(snapshot, plan.effects);
  } else if (plan.kind === "duplicate") {
    applyEffects(snapshot, plan.repairs);
  }
}
