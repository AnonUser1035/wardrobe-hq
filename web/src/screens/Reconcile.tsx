import { useMemo, useState } from "react";
import { normalizeCategory, type Availability, type ClientItem, type Conflict } from "@wardrobe/shared";
import { Banner, Icon, ItemArt, Segmented } from "../components.tsx";
import { itemName, plural } from "../format.ts";
import { back, navigate } from "../router.ts";
import { makeOp, refresh, runOp, useApp, withAvailability } from "../store.ts";

const OPTIONS: { value: Availability; label: string }[] = [
  { value: "available", label: "Clean" },
  { value: "reusable", label: "Worn, OK" },
  { value: "dirty", label: "Dirty" },
  { value: "unknown", label: "?" },
];

/** Bulk availability confirmation. Unknown stays unknown unless you change it. */
export function Reconcile() {
  const { data } = useApp();
  const active = data!.items.filter((i) => i.state.active);
  const [onlyUnknown, setOnlyUnknown] = useState(true);
  const [changes, setChanges] = useState<Record<string, Availability>>({});
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [tokens] = useState(() => Object.fromEntries(active.map((i) => [i.id, i.state.lastAvailabilityEventId])));

  const value = (i: ClientItem): Availability => changes[i.id] ?? (i.state.stockMode === "group" ? (i.state.groupState ?? i.state.availability) : i.state.availability);
  const visible = active.filter((i) => !onlyUnknown || i.state.availability === "unknown" || changes[i.id]);
  const groups = useMemo(() => {
    const m = new Map<string, ClientItem[]>();
    for (const i of visible) {
      const c = normalizeCategory(i.category) || "Uncategorised";
      m.set(c, [...(m.get(c) ?? []), i]);
    }
    return [...m.entries()];
  }, [visible]);
  const set = (id: string, v: Availability) =>
    setChanges((c) => {
      const item = active.find((i) => i.id === id)!;
      const original = item.state.stockMode === "group" ? (item.state.groupState ?? item.state.availability) : item.state.availability;
      const n = { ...c };
      if (v === original) delete n[id];
      else n[id] = v;
      return n;
    });
  const count = Object.keys(changes).length;
  const unknownTotal = active.filter((i) => i.state.availability === "unknown").length;

  const save = async () => {
    setBusy(true);
    setConflicts(null);
    const list = Object.entries(changes).map(([itemId, availability]) => ({ itemId, availability, expectedEventId: tokens[itemId] ?? null }));
    const res = await runOp(makeOp({ type: "set_availability", reason: "reconciliation", items: list }), {
      label: `Saved availability for ${plural(list.length, "item")}`,
      undoable: true,
      optimistic: (d) => withAvailability(d, list),
    });
    setBusy(false);
    if (res.ok) {
      setChanges({});
      navigate("/today");
    } else if (res.conflicts) setConflicts(res.conflicts);
  };

  return (
    <div className="stack reconcile">
      <button className="link back" onClick={() => back("/today")}>
        <Icon name="back" size={18} /> Back
      </button>
      <section className="card stack-s">
        <h2>Confirm availability</h2>
        <p className="muted small">
          Set what's clean, worn-but-fine, or dirty right now. Anything you leave as "?" stays unconfirmed and keeps its outfits hidden — nothing is assumed
          clean. {plural(unknownTotal, "item")} unconfirmed.
        </p>
        <label className="check small">
          <input type="checkbox" checked={onlyUnknown} onChange={(e) => setOnlyUnknown(e.target.checked)} /> Only show unconfirmed
        </label>
      </section>
      {conflicts && (
        <Banner kind="error" action={<button className="btn small" onClick={() => void refresh().then(() => setConflicts(null))}>Reload</button>}>
          Nothing was saved: {conflicts.length} item(s) changed elsewhere since you opened this screen. Reload, then review.
        </Banner>
      )}
      {groups.map(([cat, list]) => (
        <section key={cat} className="card stack-s">
          <div className="row-between">
            <h3>{cat}</h3>
            <button className="btn small" onClick={() => list.forEach((i) => set(i.id, "available"))}>
              All clean
            </button>
          </div>
          <ul className="plain stack-s">
            {list.map((i) => (
              <li key={i.id} className="recon-row">
                <ItemArt item={i} size={44} />
                <div className="grow">
                  <div className="item-desc">{itemName(i)}</div>
                  <div className="muted small">
                    {i.id}
                    {i.state.stockMode === "group" && " · identical copies: “Clean” means some are clean"}
                  </div>
                  {i.state.conditionHint && <div className="hint small">Sheet note: “{i.state.conditionHint}”</div>}
                  <Segmented small label={`Availability of ${itemName(i)}`} value={value(i)} options={OPTIONS} onChange={(v) => set(i.id, v)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="muted">Everything is confirmed. Untick “Only show unconfirmed” to review all items.</p>}
      <div className="sticky-foot">
        <button className="btn primary grow" disabled={count === 0 || busy} onClick={save}>
          {busy ? "Saving…" : count ? `Save ${plural(count, "change")}` : "No changes yet"}
        </button>
      </div>
    </div>
  );
}
