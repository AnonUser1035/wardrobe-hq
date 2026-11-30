import { useMemo, useState } from "react";
import { normalizeCategory, type ClientItem, type Conflict } from "@wardrobe/shared";
import { Banner, ItemArt, Segmented } from "../components.tsx";
import { isAvailable, plural, shortName } from "../format.ts";
import { navigate } from "../router.ts";
import { makeOp, markEverythingAvailable, refresh, runOp, useApp, withAvailability } from "../store.ts";

type Choice = "yes" | "no";

/** Bulk availability. Anything left untouched stays unconfirmed — never assumed available. */
export function Reconcile() {
  const { data } = useApp();
  const active = data!.items.filter((i) => i.state.active);
  const [show, setShow] = useState<"unconfirmed" | "all">(active.some((i) => i.state.availability === "unknown") ? "unconfirmed" : "all");
  const [changes, setChanges] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [tokens] = useState(() => Object.fromEntries(active.map((i) => [i.id, i.state.lastAvailabilityEventId])));

  const current = (i: ClientItem): Choice | null => (i.state.availability === "unknown" ? null : isAvailable(i) ? "yes" : "no");
  const value = (i: ClientItem): Choice | null => changes[i.id] ?? current(i);
  const visible = active.filter((i) => show === "all" || i.state.availability === "unknown" || changes[i.id]);
  const groups = useMemo(() => {
    const m = new Map<string, ClientItem[]>();
    for (const i of visible) {
      const c = normalizeCategory(i.category) || "Other";
      m.set(c, [...(m.get(c) ?? []), i]);
    }
    return [...m.entries()];
  }, [visible]);
  const set = (i: ClientItem, v: Choice) =>
    setChanges((c) => {
      const n = { ...c };
      if (v === current(i)) delete n[i.id];
      else n[i.id] = v;
      return n;
    });
  const count = Object.keys(changes).length;

  const save = async () => {
    setBusy(true);
    setConflicts(null);
    const list = Object.entries(changes).map(([itemId, v]) => ({ itemId, availability: v === "yes" ? ("available" as const) : ("dirty" as const), expectedEventId: tokens[itemId] ?? null }));
    const res = await runOp(makeOp({ type: "set_availability", reason: "reconciliation", items: list }), {
      label: `Saved ${plural(list.length, "item")}`,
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
    <div className="stack">
      <button
        className="btn block"
        onClick={() => {
          setChanges({});
          void markEverythingAvailable(data!.items).then((r) => r.ok && navigate("/today"));
        }}
      >
        Everything's available
      </button>
      <Segmented
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "unconfirmed", label: "Not confirmed" },
          { value: "all", label: "Everything" },
        ]}
      />
      {conflicts && (
        <Banner kind="error" action={<button className="btn small" onClick={() => void refresh().then(() => setConflicts(null))}>Reload</button>}>
          Nothing saved. {plural(conflicts.length, "item")} changed somewhere else.
        </Banner>
      )}
      {groups.map(([cat, list]) => (
        <section key={cat}>
          <div className="group-head">
            <h2 className="group-title">{cat}</h2>
            <button className="btn small quiet" onClick={() => list.forEach((i) => set(i, "yes"))}>
              All available
            </button>
          </div>
          <ul className="plain group">
            {list.map((i) => (
              <li key={i.id} className="list-row" style={{ alignItems: "center" }}>
                <ItemArt item={i} size={44} />
                <div className="grow stack-s" style={{ gap: 6 }}>
                  <span className="row-title">{shortName(i)}</span>
                  <Segmented
                    small
                    label={`${shortName(i)}`}
                    value={value(i)}
                    onChange={(v) => set(i, v)}
                    options={[
                      { value: "yes", label: "Available" },
                      { value: "no", label: "Not available" },
                    ]}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="muted">Everything is confirmed.</p>}
      <div className="sticky-foot">
        <button className="btn primary grow" disabled={count === 0 || busy} onClick={save}>
          {busy ? "Saving…" : count ? `Save ${plural(count, "change")}` : "Save"}
        </button>
      </div>
    </div>
  );
}
