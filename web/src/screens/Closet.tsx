import { useMemo, useState } from "react";
import { AFTER_WEAR, INVENTORY_EDITABLE, SLOTS, normalizeCategory, type AfterWear, type ClientItem, type InventoryEditableField, type Slot } from "@wardrobe/shared";
import { ART_KINDS, ART_KIND_LABELS } from "../art/index.ts";
import { Banner, CareToggle, Empty, Icon, ItemArt, Segmented, Sheet } from "../components.tsx";
import { AFTER_WEAR_LABEL, availabilityWord, formatInstant, formatLocalDate, isAvailable, plural, shortName } from "../format.ts";
import { navigate } from "../router.ts";
import { makeOp, markEverythingAvailable, runOp, setItemAvailable, useApp, withAvailability } from "../store.ts";

type Filter = "all" | "available" | "not";

export function Closet() {
  const { data } = useApp();
  const items = data!.items;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [filter, setFilter] = useState<Filter>("all");
  const categories = useMemo(() => [...new Set(items.filter((i) => i.state.active).map((i) => normalizeCategory(i.category)))].sort(), [items]);
  const query = q.trim().toLowerCase();
  const unconfirmed = items.filter((i) => i.state.active && i.state.availability === "unknown").length;
  const filtered = items.filter((i) => {
    if (cat === "retired") {
      if (i.state.active) return false;
    } else {
      if (!i.state.active) return false;
      if (cat !== "all" && normalizeCategory(i.category) !== cat) return false;
    }
    if (filter === "available" && !isAvailable(i)) return false;
    if (filter === "not" && isAvailable(i)) return false;
    if (query && !`${i.id} ${i.description} ${i.category} ${i.notes}`.toLowerCase().includes(query)) return false;
    return true;
  });

  return (
    <div className="stack-s">
      <div className="search-row">
        <div className="search">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the closet" />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="all">Everything</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="retired">Retired</option>
        </select>
      </div>
      {unconfirmed > 0 && cat !== "retired" && (
        <div className="notice">
          <span className="notice-text">{plural(unconfirmed, "item")} not confirmed yet.</span>
          <button className="btn small" onClick={() => void markEverythingAvailable(items, true)}>
            Mark them available
          </button>
        </div>
      )}
      <Segmented
        label="Availability"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "available", label: "Available" },
          { value: "not", label: "Not available" },
        ]}
      />
      {filtered.length === 0 ? (
        <Empty title="Nothing here" />
      ) : (
        <ul className="plain list" aria-label={plural(filtered.length, "item")}>
          {filtered.map((i) => (
            <li key={i.id}>
              <div className={`list-row${isAvailable(i) ? "" : " dim"}`}>
                <button className="row-link" onClick={() => navigate(`/closet/${encodeURIComponent(i.id)}`)}>
                  <ItemArt item={i} size={48} />
                  <span className="row-text">
                    <span className="row-title">{shortName(i)}</span>
                  </span>
                </button>
                {i.state.active && <CareToggle item={i} name={shortName(i)} onToggle={(next) => void setItemAvailable(i, next)} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const FIELD_LABEL: Record<InventoryEditableField, string> = {
  category: "Category",
  description: "Description",
  fit: "Fit",
  stylePreference: "Style preference",
  condition: "Condition",
  notes: "Notes",
  status: "Status",
};

const KNOWN_STATUSES = ["Owned", "Testing", "Keep", "Sell", "Donate", "Repair", "Legacy"];

export function ItemDetail({ id }: { id: string }) {
  const { data } = useApp();
  const d = data!;
  const item = d.items.find((i) => i.id === id);
  const [sheet, setSheet] = useState<null | "edit" | "extras">(null);
  if (!item) {
    return (
      <Empty title="Not in your inventory" action={<button className="btn" onClick={() => navigate("/closet")}>Back to closet</button>}>
        {id}
      </Empty>
    );
  }
  const s = item.state;
  const group = s.stockMode === "group";
  const history = d.recentEvents.filter((e) => e.itemId === id);
  const logged = d.outfitLog.filter((o) => o.itemIds.includes(id));
  const units = (availability: "available" | "dirty") =>
    runOp(makeOp({ type: "set_availability", reason: "closet", items: [{ itemId: id, availability, quantity: 1 }] }), {
      label: availability === "dirty" ? "One more dirty" : "One more clean",
      undoable: true,
      optimistic: (data) => withAvailability(data, [{ itemId: id, availability, quantity: 1 }]),
    });

  return (
    <div className="stack">
      <div className="detail-head">
        <ItemArt item={item} size={148} labelled />
        <h1>{item.description || item.id}</h1>
        <p className="label-id">
          {item.id} · {normalizeCategory(item.category)}
          {!s.active ? ` · ${item.status || "no status"}` : ""}
        </p>
      </div>

      {s.active ? (
        <div className="group">
          <div className="avail-row">
            <CareToggle item={item} name={shortName(item)} onToggle={(next) => void setItemAvailable(item, next)} />
            <div className="grow">
              <div style={{ fontWeight: 500 }}>{availabilityWord(item)}</div>
              <div className="row-meta">
                {s.dirtySinceLocalDate && !isAvailable(item) ? `Since ${formatLocalDate(s.dirtySinceLocalDate)}` : s.lastChangedAtUtc ? `Changed ${formatInstant(s.lastChangedAtUtc)}` : "Never changed in the app"}
              </div>
            </div>
          </div>
          {group && (
            <div className="stepper-row" style={{ borderTop: "1px solid var(--rule)" }}>
              <span className="grow">
                {s.quantity === null ? "Identical copies" : `${s.quantity} identical copies`}, <strong>{s.dirtyUnits}</strong> dirty
              </span>
              <button className="icon-btn" aria-label="One fewer dirty" disabled={s.dirtyUnits === 0} onClick={() => void units("available")}>
                <Icon name="minus" />
              </button>
              <button className="icon-btn" aria-label="One more dirty" onClick={() => void units("dirty")}>
                <Icon name="plus" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <Banner>Retired items never appear in fits.</Banner>
      )}
      {s.conditionHint && s.availability === "unknown" && <Banner>The sheet notes “{s.conditionHint}”. Set it above if that's still true.</Banner>}

      <section>
        <div className="row-between">
          <h2>Details</h2>
          <button className="btn small quiet" onClick={() => setSheet("edit")}>
            Edit
          </button>
        </div>
        <dl className="facts">
          <dt>Fit</dt>
          <dd>{item.fit || "—"}</dd>
          <dt>Style</dt>
          <dd>{item.stylePreference || "—"}</dd>
          <dt>Condition</dt>
          <dd>{item.condition || "—"}</dd>
          {item.notes && (
            <>
              <dt>Notes</dt>
              <dd>{item.notes}</dd>
            </>
          )}
          <dt>Worn</dt>
          <dd>
            {d.settings.trackingStartedAtUtc
              ? `${plural(s.wearsSinceTracking, "time")} since ${formatInstant(d.settings.trackingStartedAtUtc, { weekday: "short", month: "short", day: "numeric" })}${s.lastWornLocalDate ? `, last ${formatLocalDate(s.lastWornLocalDate)}` : ""}`
              : "Not tracked yet"}
          </dd>
        </dl>
      </section>

      <details>
        <summary>How the app treats it</summary>
        <dl className="facts">
          <dt>Copies</dt>
          <dd>{group ? `Identical copies (${s.quantity ?? "count unknown"})` : "One"}</dd>
          <dt>Body spot</dt>
          <dd>{s.slot ?? "Not set"}</dd>
          <dt>After wearing</dt>
          <dd>{AFTER_WEAR_LABEL[s.afterWear]}</dd>
        </dl>
        <button className="btn small" onClick={() => setSheet("extras")}>
          Change
        </button>
      </details>

      {(history.length > 0 || logged.length > 0) && (
        <details>
          <summary>History</summary>
          <ul className="plain history">
            {history.slice(0, 30).map((e) => (
              <li key={e.eventId} className={e.cancelled ? "cancelled" : ""}>
                <span>{describeEvent(e.type, e.availabilityAfter)}</span>
                <span className="row-meta">
                  {formatLocalDate(e.localDate)}
                  {e.cancelled ? " · undone" : ""}
                </span>
              </li>
            ))}
            {logged.map((o) => (
              <li key={o.outfitId}>
                <span>
                  Logged in ChatGPT {o.rating} {o.context}
                </span>
                <span className="row-meta">{o.date}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Sheet open={sheet === "edit"} onClose={() => setSheet(null)} title="Edit details">
        {sheet === "edit" && <EditDetails item={item} onDone={() => setSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === "extras"} onClose={() => setSheet(null)} title="How the app treats it">
        {sheet === "extras" && <EditExtras item={item} onDone={() => setSheet(null)} />}
      </Sheet>
    </div>
  );
}

function describeEvent(type: string, after: string | null): string {
  switch (type) {
    case "worn":
      return after === "dirty" ? "Worn, then dirty" : "Worn";
    case "washed":
      return "Washed";
    case "availability_set":
      return after === "available" || after === "reusable" ? "Marked available" : after === "unknown" ? "Marked not confirmed" : "Marked dirty";
    case "item_edited":
      return "Details edited";
    default:
      return type;
  }
}

function EditDetails({ item, onDone }: { item: ClientItem; onDone: () => void }) {
  const [initial] = useState(() => Object.fromEntries(INVENTORY_EDITABLE.map((f) => [f, item[f]])) as Record<InventoryEditableField, string>);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const changed = INVENTORY_EDITABLE.filter((f) => values[f] !== initial[f]);
  const statuses = [...new Set([...KNOWN_STATUSES, initial.status].filter(Boolean))];
  const submit = async () => {
    setBusy(true);
    const changes = Object.fromEntries(changed.map((f) => [f, { from: initial[f], to: values[f] }]));
    const res = await runOp(makeOp({ type: "edit_item", itemId: item.id, changes }), { label: "Saved to your sheet", undoable: true });
    setBusy(false);
    if (res.ok) onDone();
  };
  return (
    <div className="stack-s">
      {INVENTORY_EDITABLE.map((f) =>
        f === "status" ? (
          <label key={f} className="field">
            <span>{FIELD_LABEL[f]}</span>
            <select value={values[f]} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        ) : (
          <label key={f} className="field">
            <span>{FIELD_LABEL[f]}</span>
            {f === "notes" || f === "description" || f === "stylePreference" ? (
              <textarea rows={f === "notes" ? 4 : 2} maxLength={2000} value={values[f]} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} />
            ) : (
              <input maxLength={2000} value={values[f]} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} />
            )}
          </label>
        ),
      )}
      <button className="btn primary block" disabled={changed.length === 0 || busy} onClick={submit}>
        {busy ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

function EditExtras({ item, onDone }: { item: ClientItem; onDone: () => void }) {
  const ex = item.extras;
  const [stock, setStock] = useState<"single" | "group">(ex?.stockMode ?? "single");
  const [qty, setQty] = useState(ex?.quantity ? String(ex.quantity) : "");
  const [afterWear, setAfterWear] = useState<AfterWear | "">(ex?.afterWear ?? "");
  const [slot, setSlot] = useState<Slot | "">(ex?.slot ?? "");
  const [artType, setArtType] = useState(ex?.artType ?? "");
  const [artColor, setArtColor] = useState(ex?.artColor ?? "");
  const [busy, setBusy] = useState(false);
  const qtyNum = qty.trim() ? Number(qty) : null;
  const qtyValid = qtyNum === null || (Number.isInteger(qtyNum) && qtyNum >= 1 && qtyNum <= 999);
  const submit = async () => {
    setBusy(true);
    const res = await runOp(
      makeOp({
        type: "update_extras",
        itemId: item.id,
        expectedUpdatedAt: ex?.updatedAtUtc ?? null,
        values: {
          stock_mode: stock,
          quantity: stock === "group" ? qtyNum : null,
          after_wear: afterWear || null,
          slot: slot || null,
          art_type: artType || null,
          art_color: artColor.trim() || null,
        },
      }),
      { label: "Saved", undoable: true },
    );
    setBusy(false);
    if (res.ok) onDone();
  };
  return (
    <div className="stack-s">
      <Segmented label="Copies" value={stock} onChange={setStock} options={[{ value: "single", label: "One" }, { value: "group", label: "Identical copies" }]} />
      {stock === "group" && (
        <label className="field">
          <span>How many (blank if unsure)</span>
          <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Not sure" aria-invalid={!qtyValid} />
        </label>
      )}
      <label className="field">
        <span>After wearing</span>
        <select value={afterWear} onChange={(e) => setAfterWear(e.target.value as AfterWear | "")}>
          <option value="">Same as its category</option>
          {AFTER_WEAR.map((a) => (
            <option key={a} value={a}>
              {AFTER_WEAR_LABEL[a]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Body spot</span>
        <select value={slot} onChange={(e) => setSlot(e.target.value as Slot | "")}>
          <option value="">Same as its category</option>
          {SLOTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Drawing</span>
        <select value={artType} onChange={(e) => setArtType(e.target.value)}>
          <option value="">From the description</option>
          {ART_KINDS.map((k) => (
            <option key={k} value={k}>
              {ART_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Drawing colour</span>
        <input value={artColor} maxLength={40} onChange={(e) => setArtColor(e.target.value)} placeholder="From the description, or e.g. navy" />
      </label>
      <button className="btn primary block" disabled={busy || !qtyValid} onClick={submit}>
        {busy ? "Saving…" : "Save"}
      </button>
    </div>
  );
}
