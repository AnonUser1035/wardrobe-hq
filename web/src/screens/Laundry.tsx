import { useState } from "react";
import { needsWash, type ClientItem } from "@wardrobe/shared";
import { Icon, ItemArt, Sheet } from "../components.tsx";
import { formatLocalDate, isAvailable, plural, shortName } from "../format.ts";
import { makeOp, runOp, setItemAvailable, useApp, washEverything, withAvailability } from "../store.ts";

/** Dirty = in the hamper. Clean one item, clean everything, or add something dirty. */
function isDirty(i: ClientItem) {
  return i.state.active && needsWash({ ...i.state, itemId: i.id });
}

function dirtyLine(i: ClientItem): string {
  const s = i.state;
  const since = s.dirtySinceLocalDate ? `since ${formatLocalDate(s.dirtySinceLocalDate, { weekday: "short" })}` : "";
  if (s.stockMode === "group") return [s.dirtyUnits > 0 ? plural(s.dirtyUnits, "dirty") : "none clean left", since].filter(Boolean).join(", ");
  return since ? `Dirty ${since}` : "Dirty";
}

function cleanOne(i: ClientItem) {
  const token = i.state.lastAvailabilityEventId;
  if (!token) return;
  return runOp(makeOp({ type: "wash", items: [{ itemId: i.id, expectedEventId: token }] }), {
    label: `${shortName(i)} is clean`,
    undoable: true,
    optimistic: (d) => withAvailability(d, [{ itemId: i.id, availability: "available" }]),
  });
}

function markDirty(i: ClientItem) {
  if (i.state.stockMode === "group") {
    return runOp(makeOp({ type: "set_availability", reason: "laundry_add", items: [{ itemId: i.id, availability: "dirty", quantity: 1 }] }), {
      label: `One ${shortName(i)} marked dirty`,
      undoable: true,
      optimistic: (d) => withAvailability(d, [{ itemId: i.id, availability: "dirty", quantity: 1 }]),
    });
  }
  return setItemAvailable(i, false);
}

export function Laundry() {
  const { data } = useApp();
  const dirty = data!.items.filter(isDirty);
  const [adding, setAdding] = useState(false);

  return (
    <div className="stack">
      {dirty.length === 0 ? (
        <div className="stage-empty" style={{ height: 240 }}>
          <Icon name="tub" size={40} className="glyph" />
          <h2>Nothing dirty</h2>
        </div>
      ) : (
        <section className="stack-s">
          <h2 className="group-title" style={{ margin: "0 4px" }}>
            {plural(dirty.length, "dirty item")}
          </h2>
          <ul className="plain list">
            {dirty.map((i) => (
              <li key={i.id}>
                <div className="list-row">
                  <ItemArt item={i} size={44} />
                  <span className="row-text grow">
                    <span className="row-title">{shortName(i)}</span>
                    <span className="row-meta">{dirtyLine(i)}</span>
                  </span>
                  <button className="btn small" aria-label={`${shortName(i)} is clean`} onClick={() => void cleanOne(i)}>
                    Clean
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button className="btn primary block" onClick={() => void washEverything(dirty)}>
            Everything's clean
          </button>
        </section>
      )}

      <button className="btn block" onClick={() => setAdding(true)}>
        Add dirty clothes
      </button>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add dirty clothes">
        {adding && <AddDirty items={data!.items} />}
      </Sheet>
    </div>
  );
}

function AddDirty({ items }: { items: ClientItem[] }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const candidates = items.filter((i) => i.state.active && isAvailable(i));
  const shown = (query ? candidates.filter((i) => `${i.id} ${i.description} ${i.category}`.toLowerCase().includes(query)) : candidates).slice(0, 40);
  return (
    <div className="stack-s">
      <div className="search">
        <Icon name="search" size={18} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Find clothes to mark dirty" autoFocus />
      </div>
      {shown.length === 0 ? (
        <p className="muted small">Nothing clean matches.</p>
      ) : (
        <ul className="plain">
          {shown.map((i) => (
            <li key={i.id} className="wear-row">
              <ItemArt item={i} size={40} />
              <span className="grow row-title">{shortName(i)}</span>
              <button className="btn small" aria-label={`${shortName(i)} is dirty`} onClick={() => void markDirty(i)}>
                Dirty
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
