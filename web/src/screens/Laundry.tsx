import { useMemo, useState } from "react";
import { needsWash, type ClientItem, type Conflict } from "@wardrobe/shared";
import { Banner, Empty, Icon, ItemArt } from "../components.tsx";
import { formatLocalDate, itemName, plural } from "../format.ts";
import { navigate } from "../router.ts";
import { makeOp, refresh, runOp, useApp, withAvailability } from "../store.ts";

function isDirty(i: ClientItem) {
  return needsWash({ ...i.state, itemId: i.id });
}

function dirtyLine(i: ClientItem): string {
  const s = i.state;
  const since = s.dirtySinceLocalDate ? `since ${formatLocalDate(s.dirtySinceLocalDate)}` : "";
  if (s.stockMode === "group") {
    const n = s.dirtyUnits > 0 ? `${s.dirtyUnits} in laundry` : "none clean";
    return [n, since].filter(Boolean).join(" · ");
  }
  return since ? `Dirty ${since}` : "Dirty";
}

export function Laundry() {
  const { data } = useApp();
  const dirty = data!.items.filter(isDirty);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const candidates = query
    ? data!.items.filter((i) => i.state.active && !isDirty(i) && `${i.id} ${i.description}`.toLowerCase().includes(query)).slice(0, 12)
    : [];

  return (
    <div className="stack">
      {dirty.length === 0 ? (
        <Empty title="Laundry is empty">Nothing is recorded as dirty.</Empty>
      ) : (
        <section className="card stack-s">
          <div className="row-between">
            <h2>{plural(dirty.length, "item")} to wash</h2>
          </div>
          <ul className="plain item-list">
            {dirty.map((i) => (
              <li key={i.id}>
                <button className="item-row" onClick={() => navigate(`/closet/${encodeURIComponent(i.id)}`)}>
                  <ItemArt item={i} size={44} />
                  <span className="grow">
                    <span className="item-desc">{itemName(i)}</span>
                    <span className="muted small">
                      {i.id} · {dirtyLine(i)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button className="btn primary block" onClick={() => navigate("/laundry/wash")}>
            Laundry done…
          </button>
          <p className="muted small">Only the items you select are marked clean. Nothing is ever reset automatically.</p>
        </section>
      )}

      <section className="card stack-s">
        <h3>Add to laundry</h3>
        <div className="search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an item to mark dirty" aria-label="Find an item to mark dirty" />
        </div>
        {candidates.length > 0 && (
          <ul className="plain item-list">
            {candidates.map((i) => (
              <li key={i.id} className="item-row static">
                <ItemArt item={i} size={40} />
                <span className="grow">
                  <span className="item-desc">{itemName(i)}</span>
                  <span className="muted small">{i.id}</span>
                </span>
                <button
                  className="btn small"
                  onClick={() => {
                    const grp = i.state.stockMode === "group";
                    void runOp(
                      makeOp({ type: "set_availability", reason: "laundry_add", items: [{ itemId: i.id, availability: "dirty", quantity: grp ? 1 : undefined }] }),
                      {
                        label: grp ? `One ${itemName(i)} added to laundry` : `${itemName(i)} added to laundry`,
                        undoable: true,
                        optimistic: (d) => withAvailability(d, [{ itemId: i.id, availability: "dirty", quantity: grp ? 1 : undefined }]),
                      },
                    );
                    setQ("");
                  }}
                >
                  Mark dirty
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

interface WashLine {
  id: string;
  token: string | null;
  group: boolean;
  dirtyUnits: number;
}

/** Selection screen. The list and each item's dirty-event token are captured when it opens. */
export function Wash() {
  const { data } = useApp();
  const items = useMemo(() => new Map(data!.items.map((i) => [i.id, i])), [data]);
  const capture = (): WashLine[] =>
    data!.items.filter(isDirty).map((i) => ({ id: i.id, token: i.state.lastAvailabilityEventId, group: i.state.stockMode === "group", dirtyUnits: i.state.dirtyUnits }));
  const [lines, setLines] = useState<WashLine[]>(capture);
  const [selected, setSelected] = useState<Record<string, number | true>>({});
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const count = Object.keys(selected).length;

  const toggle = (l: WashLine, on: boolean) =>
    setSelected((s) => {
      const n = { ...s };
      if (on) n[l.id] = l.group && l.dirtyUnits > 0 ? l.dirtyUnits : true;
      else delete n[l.id];
      return n;
    });

  const submit = async () => {
    setBusy(true);
    setConflicts(null);
    const chosen = lines.filter((l) => selected[l.id] !== undefined && l.token);
    const res = await runOp(
      makeOp({
        type: "wash",
        items: chosen.map((l) => ({ itemId: l.id, expectedEventId: l.token!, quantity: typeof selected[l.id] === "number" ? (selected[l.id] as number) : undefined })),
      }),
      {
        label: `Marked ${plural(chosen.length, "item")} clean`,
        undoable: true,
        optimistic: (d) => withAvailability(d, chosen.map((l) => ({ itemId: l.id, availability: "available" as const, quantity: typeof selected[l.id] === "number" ? (selected[l.id] as number) : undefined }))),
      },
    );
    setBusy(false);
    if (res.ok) navigate("/laundry");
    else if (res.conflicts) setConflicts(res.conflicts);
  };

  if (lines.length === 0) {
    return <Empty title="Nothing to wash" action={<button className="btn" onClick={() => navigate("/laundry")}>Back</button>} />;
  }

  return (
    <div className="stack wash">
      <p className="muted">Select what came out of the wash. Anything not selected stays dirty.</p>
      {conflicts && (
        <Banner
          kind="error"
          action={
            <button
              className="btn small"
              onClick={async () => {
                await refresh();
                setConflicts(null);
                setSelected({});
                setLines(capture());
              }}
            >
              Reload list
            </button>
          }
        >
          Nothing was saved. These changed after this screen opened, so they need a fresh look:{" "}
          {conflicts.map((c) => (c.itemId ? itemName(items.get(c.itemId), c.itemId) : c.message)).join(", ")}.
        </Banner>
      )}
      <div className="row-actions">
        <button className="btn small" onClick={() => lines.forEach((l) => toggle(l, true))}>
          Select all
        </button>
        <button className="btn small" onClick={() => setSelected({})} disabled={count === 0}>
          Clear
        </button>
      </div>
      <ul className="plain item-list">
        {lines.map((l) => {
          const it = items.get(l.id);
          const sel = selected[l.id];
          return (
            <li key={l.id} className={`item-row static ${sel !== undefined ? "selected" : ""}`}>
              <label className="check-row grow">
                <input type="checkbox" checked={sel !== undefined} onChange={(e) => toggle(l, e.target.checked)} />
                <ItemArt item={it} id={l.id} size={44} />
                <span className="grow">
                  <span className="item-desc">{itemName(it, l.id)}</span>
                  <span className="muted small">{l.id}</span>
                </span>
              </label>
              {l.group && l.dirtyUnits > 1 && typeof sel === "number" && (
                <span className="stepper" aria-label={`How many of ${itemName(it, l.id)} were washed`}>
                  <button className="icon-btn" aria-label="Fewer" disabled={sel <= 1} onClick={() => setSelected((s) => ({ ...s, [l.id]: sel - 1 }))}>
                    <Icon name="minus" size={18} />
                  </button>
                  <span>
                    {sel}/{l.dirtyUnits}
                  </span>
                  <button className="icon-btn" aria-label="More" disabled={sel >= l.dirtyUnits} onClick={() => setSelected((s) => ({ ...s, [l.id]: sel + 1 }))}>
                    <Icon name="plus" size={18} />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky-foot">
        <button className="btn" onClick={() => navigate("/laundry")}>
          Cancel
        </button>
        <button className="btn primary grow" disabled={count === 0 || busy} onClick={submit}>
          {busy ? "Saving…" : count ? `Mark ${plural(count, "item")} clean` : "Select items"}
        </button>
      </div>
    </div>
  );
}
