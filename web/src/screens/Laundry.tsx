import { useMemo, useState } from "react";
import { needsWash, type ClientItem, type Conflict } from "@wardrobe/shared";
import { Banner, Icon, ItemArt } from "../components.tsx";
import { formatLocalDate, plural, shortName } from "../format.ts";
import { navigate } from "../router.ts";
import { makeOp, refresh, runOp, setItemAvailable, useApp, washEverything, withAvailability } from "../store.ts";

function inWash(i: ClientItem) {
  return i.state.active && needsWash({ ...i.state, itemId: i.id });
}

function washLine(i: ClientItem): string {
  const s = i.state;
  const since = s.dirtySinceLocalDate ? `since ${formatLocalDate(s.dirtySinceLocalDate)}` : "";
  if (s.stockMode === "group") return [s.dirtyUnits > 0 ? `${s.dirtyUnits} in the wash` : "none clean", since].filter(Boolean).join(", ");
  return since ? `In the wash ${since}` : "In the wash";
}

export function Laundry() {
  const { data } = useApp();
  const dirty = data!.items.filter(inWash);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const matches = query ? data!.items.filter((i) => i.state.active && !inWash(i) && `${i.id} ${i.description}`.toLowerCase().includes(query)).slice(0, 10) : [];

  return (
    <div className="stack">
      {dirty.length === 0 ? (
        <div className="stage-empty" style={{ height: 260 }}>
          <Icon name="tub" size={40} className="glyph" />
          <h2>Nothing in the wash</h2>
        </div>
      ) : (
        <section className="stack-s">
          <ul className="plain list">
            {dirty.map((i) => (
              <li key={i.id}>
                <button className="list-row" onClick={() => navigate(`/closet/${encodeURIComponent(i.id)}`)}>
                  <ItemArt item={i} size={44} />
                  <span className="row-text grow">
                    <span className="row-title">{shortName(i)}</span>
                    <span className="row-meta">{washLine(i)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="fit-actions">
            <button className="btn primary" onClick={() => void washEverything(dirty)}>
              Washed everything
            </button>
            <button className="btn" onClick={() => navigate("/laundry/wash")}>
              Only some…
            </button>
          </div>
        </section>
      )}

      <section className="stack-s">
        <h2>Put something in the wash</h2>
        <div className="search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Find something to put in the wash" />
        </div>
        {matches.length > 0 && (
          <ul className="plain list">
            {matches.map((i) => (
              <li key={i.id}>
                <div className="list-row">
                  <ItemArt item={i} size={40} />
                  <span className="row-text grow">
                    <span className="row-title">{shortName(i)}</span>
                  </span>
                  <button
                    className="btn small"
                    onClick={() => {
                      setQ("");
                      if (i.state.stockMode === "group") {
                        void runOp(makeOp({ type: "set_availability", reason: "laundry_add", items: [{ itemId: i.id, availability: "dirty", quantity: 1 }] }), {
                          label: `One ${shortName(i)} in the wash`,
                          undoable: true,
                          optimistic: (d) => withAvailability(d, [{ itemId: i.id, availability: "dirty", quantity: 1 }]),
                        });
                      } else void setItemAvailable(i, false);
                    }}
                  >
                    Wash
                  </button>
                </div>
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
  const capture = (): WashLine[] => data!.items.filter(inWash).map((i) => ({ id: i.id, token: i.state.lastAvailabilityEventId, group: i.state.stockMode === "group", dirtyUnits: i.state.dirtyUnits }));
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
    const qty = (l: WashLine) => (typeof selected[l.id] === "number" ? (selected[l.id] as number) : undefined);
    const res = await runOp(makeOp({ type: "wash", items: chosen.map((l) => ({ itemId: l.id, expectedEventId: l.token!, quantity: qty(l) })) }), {
      label: `${plural(chosen.length, "item")} back on the rack`,
      undoable: true,
      optimistic: (d) => withAvailability(d, chosen.map((l) => ({ itemId: l.id, availability: "available" as const, quantity: qty(l) }))),
    });
    setBusy(false);
    if (res.ok) navigate("/laundry");
    else if (res.conflicts) setConflicts(res.conflicts);
  };

  if (lines.length === 0) {
    return (
      <div className="stage-empty" style={{ height: 260 }}>
        <Icon name="tub" size={40} className="glyph" />
        <h2>Nothing in the wash</h2>
        <button className="btn" onClick={() => navigate("/laundry")}>
          Back
        </button>
      </div>
    );
  }

  return (
    <div className="stack-s">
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
              Reload
            </button>
          }
        >
          Nothing saved. {conflicts.map((c) => (c.itemId ? shortName(items.get(c.itemId), c.itemId) : c.message)).join(", ")} changed since you opened this.
        </Banner>
      )}
      <div className="row-between">
        <span className="muted small">{count ? `${count} selected` : "Select what came out clean"}</span>
        {count === lines.length ? (
          <button className="btn small quiet" onClick={() => setSelected({})}>
            Clear
          </button>
        ) : (
          <button className="btn small quiet" onClick={() => lines.forEach((l) => toggle(l, true))}>
            Select all
          </button>
        )}
      </div>
      <ul className="plain list">
        {lines.map((l) => {
          const it = items.get(l.id);
          const sel = selected[l.id];
          return (
            <li key={l.id}>
              <div className="list-row">
                <label className="row-link" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={sel !== undefined} onChange={(e) => toggle(l, e.target.checked)} />
                  <ItemArt item={it} id={l.id} size={44} />
                  <span className="row-text">
                    <span className="row-title">{shortName(it, l.id)}</span>
                  </span>
                </label>
                {l.group && l.dirtyUnits > 1 && typeof sel === "number" && (
                  <span className="row" style={{ gap: 0 }} aria-label={`How many ${shortName(it, l.id)} came out`}>
                    <button className="icon-btn" aria-label="Fewer" disabled={sel <= 1} onClick={() => setSelected((s) => ({ ...s, [l.id]: sel - 1 }))}>
                      <Icon name="minus" size={18} />
                    </button>
                    <span className="row-meta">
                      {sel}/{l.dirtyUnits}
                    </span>
                    <button className="icon-btn" aria-label="More" disabled={sel >= l.dirtyUnits} onClick={() => setSelected((s) => ({ ...s, [l.id]: sel + 1 }))}>
                      <Icon name="plus" size={18} />
                    </button>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="sticky-foot">
        <button className="btn" onClick={() => navigate("/laundry")}>
          Cancel
        </button>
        <button className="btn primary grow" disabled={count === 0 || busy} onClick={submit}>
          {busy ? "Saving…" : count ? `Mark ${plural(count, "item")} available` : "Mark available"}
        </button>
      </div>
    </div>
  );
}
