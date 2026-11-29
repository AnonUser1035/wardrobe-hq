import { useMemo, useState } from "react";
import {
  AFTER_WEAR,
  INVENTORY_EDITABLE,
  SLOTS,
  normalizeCategory,
  type AfterWear,
  type Availability,
  type ClientItem,
  type InventoryEditableField,
  type Slot,
} from "@wardrobe/shared";
import { ART_KINDS, ART_KIND_LABELS } from "../art/index.ts";
import { AvailBadge, Banner, Empty, Icon, ItemArt, Segmented, Sheet } from "../components.tsx";
import { AFTER_WEAR_LABEL, AVAILABILITY_LABEL, formatInstant, formatLocalDate, itemName, plural } from "../format.ts";
import { back, navigate } from "../router.ts";
import { makeOp, runOp, useApp, withAvailability } from "../store.ts";

type AvailFilter = "all" | Availability;

export function Closet() {
  const { data } = useApp();
  const items = data!.items;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [avail, setAvail] = useState<AvailFilter>("all");
  const [showRetired, setShowRetired] = useState(false);
  const categories = useMemo(() => [...new Set(items.map((i) => normalizeCategory(i.category)))].sort(), [items]);
  const query = q.trim().toLowerCase();
  const filtered = items.filter((i) => {
    if (!showRetired && !i.state.active) return false;
    if (cat !== "all" && normalizeCategory(i.category) !== cat) return false;
    if (avail !== "all" && i.state.availability !== avail) return false;
    if (query && !`${i.id} ${i.description} ${i.category} ${i.notes} ${i.fit}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const counts = useMemo(() => {
    const c: Record<string, number> = { available: 0, reusable: 0, dirty: 0, unknown: 0 };
    for (const i of items) if (i.state.active) c[i.state.availability] = (c[i.state.availability] ?? 0) + 1;
    return c;
  }, [items]);

  return (
    <div className="stack">
      <div className="search">
        <Icon name="search" size={18} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, ID or note" aria-label="Search closet" />
      </div>
      <div className="filters">
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <label className="check small">
          <input type="checkbox" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} />
          Show retired
        </label>
      </div>
      <div className="chips" role="radiogroup" aria-label="Availability filter">
        {(["all", "available", "reusable", "dirty", "unknown"] as AvailFilter[]).map((a) => (
          <button key={a} role="radio" aria-checked={avail === a} className={`chip ${avail === a ? "on" : ""}`} onClick={() => setAvail(a)}>
            {a === "all" ? "All" : AVAILABILITY_LABEL[a]}
            {a !== "all" && <span className="chip-count">{counts[a] ?? 0}</span>}
          </button>
        ))}
      </div>
      <p className="muted small">{plural(filtered.length, "item")}</p>
      {filtered.length === 0 ? (
        <Empty title="Nothing matches">Try a different search or filter.</Empty>
      ) : (
        <ul className="plain item-list">
          {filtered.map((i) => (
            <li key={i.id}>
              <button className="item-row" onClick={() => navigate(`/closet/${encodeURIComponent(i.id)}`)}>
                <ItemArt item={i} size={52} />
                <span className="grow">
                  <span className="item-desc">{i.description || i.id}</span>
                  <span className="muted small">
                    {i.id} · {normalizeCategory(i.category)}
                  </span>
                </span>
                <AvailBadge item={i} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const AVAIL_OPTIONS: { value: Availability; label: string }[] = (["available", "reusable", "dirty", "unknown"] as Availability[]).map((v) => ({ value: v, label: AVAILABILITY_LABEL[v] }));
const GROUP_OPTIONS: { value: Availability; label: string }[] = [
  { value: "available", label: "Some clean" },
  { value: "dirty", label: "None clean" },
  { value: "unknown", label: "Unconfirmed" },
];

const FIELD_LABEL: Record<InventoryEditableField, string> = {
  category: "Category",
  description: "Description",
  fit: "Fit",
  stylePreference: "Style preference",
  condition: "Condition",
  notes: "Notes",
  status: "Status (lifecycle)",
};

const KNOWN_STATUSES = ["Owned", "Testing", "Keep", "Sell", "Donate", "Repair", "Legacy"];

export function ItemDetail({ id }: { id: string }) {
  const { data } = useApp();
  const d = data!;
  const item = d.items.find((i) => i.id === id);
  const [sheet, setSheet] = useState<null | "edit" | "extras">(null);
  if (!item) {
    return (
      <Empty title="Item not found" action={<button className="btn" onClick={() => navigate("/closet")}>Back to closet</button>}>
        {id} isn't in the Inventory tab.
      </Empty>
    );
  }
  const s = item.state;
  const history = d.recentEvents.filter((e) => e.itemId === id || (e.type.startsWith("combination") && e.outfitItems.includes(id)));
  const logged = d.outfitLog.filter((o) => o.itemIds.includes(id));
  const setAvailability = (availability: Availability, quantity?: number) =>
    runOp(
      makeOp({ type: "set_availability", reason: "closet", items: [{ itemId: id, availability, quantity, expectedEventId: s.lastAvailabilityEventId }] }),
      {
        label: quantity ? `${quantity} ${availability === "dirty" ? "moved to laundry" : "marked clean"}` : `${itemName(item)}: ${AVAILABILITY_LABEL[availability]}`,
        undoable: true,
        optimistic: (data) => withAvailability(data, [{ itemId: id, availability, quantity }]),
      },
    );

  return (
    <div className="stack">
      <button className="link back" onClick={() => back("/closet")}>
        <Icon name="back" size={18} /> Closet
      </button>
      <section className="card detail-head">
        <ItemArt item={item} size={132} labelled />
        <div>
          <h2>{item.description || item.id}</h2>
          <p className="muted small">
            {item.id} · {normalizeCategory(item.category)} · {item.status || "no status"}
          </p>
          <p className="muted tiny">Illustration based on the description, not a photo.</p>
        </div>
      </section>

      <section className="card stack-s">
        <h3>Availability</h3>
        {!s.active && <Banner kind="info">This item's status ({item.status || "blank"}) keeps it out of outfits.</Banner>}
        {s.conditionHint && s.availability === "unknown" && (
          <Banner kind="warn">The sheet says "{s.conditionHint}". Availability isn't changed automatically — confirm it here.</Banner>
        )}
        {s.stockMode === "group" ? (
          <>
            <p className="muted small">
              Identical copies tracked together{s.quantity === null ? " (how many is unknown)" : ` (${s.quantity} total)`}. One dirty copy doesn't hide the rest.
            </p>
            <Segmented label="Group availability" value={s.groupState ?? s.availability} options={GROUP_OPTIONS} onChange={(v) => void setAvailability(v)} />
            <div className="stepper-row">
              <span>
                In laundry: <strong>{s.dirtyUnits}</strong>
              </span>
              <button className="icon-btn" aria-label="One fewer in laundry" disabled={s.dirtyUnits === 0} onClick={() => void setAvailability("available", 1)}>
                <Icon name="minus" />
              </button>
              <button className="icon-btn" aria-label="One more in laundry" onClick={() => void setAvailability("dirty", 1)}>
                <Icon name="plus" />
              </button>
            </div>
          </>
        ) : (
          <Segmented label="Availability" value={s.availability} options={AVAIL_OPTIONS} onChange={(v) => void setAvailability(v)} />
        )}
        <p className="muted small">
          {s.lastChangedAtUtc ? `Last changed ${formatInstant(s.lastChangedAtUtc)}.` : "Never recorded in the app."}
          {s.dirtySinceLocalDate ? ` Dirty since ${formatLocalDate(s.dirtySinceLocalDate)}.` : ""}
        </p>
      </section>

      <section className="card stack-s">
        <div className="row-between">
          <h3>Details</h3>
          <button className="btn small" onClick={() => setSheet("edit")}>
            Edit
          </button>
        </div>
        <dl className="facts">
          <dt>Fit</dt>
          <dd>{item.fit || "—"}</dd>
          <dt>Style preference</dt>
          <dd>{item.stylePreference || "—"}</dd>
          <dt>Condition</dt>
          <dd>{item.condition || "—"}</dd>
          <dt>Notes</dt>
          <dd>{item.notes || "—"}</dd>
          <dt>Last updated</dt>
          <dd>{item.lastUpdated || "—"}</dd>
        </dl>
        {(item.preferenceScore || item.reviewBand) && (
          <p className="muted small">
            From the sheet's formulas: score {item.preferenceScore || "—"} · {item.evidenceCount || 0} evidence · confidence {item.confidence || "—"} · {item.reviewBand || "—"}
          </p>
        )}
      </section>

      <section className="card stack-s">
        <div className="row-between">
          <h3>App settings for this item</h3>
          <button className="btn small" onClick={() => setSheet("extras")}>
            Edit
          </button>
        </div>
        <dl className="facts">
          <dt>Stock</dt>
          <dd>{s.stockMode === "group" ? `Identical copies (${s.quantity ?? "count unknown"})` : "Single item"}</dd>
          <dt>Outfit slot</dt>
          <dd>{s.slot ?? "Not mapped"}</dd>
          <dt>After wearing</dt>
          <dd>{AFTER_WEAR_LABEL[s.afterWear]}</dd>
        </dl>
      </section>

      <section className="card stack-s">
        <h3>History</h3>
        <p className="muted small">
          {d.settings.trackingStartedAtUtc
            ? `Since tracking began ${formatLocalDate(d.settings.trackingStartedAtUtc.slice(0, 10))}: worn ${plural(s.wearsSinceTracking, "time")}${s.lastWornLocalDate ? `, last on ${formatLocalDate(s.lastWornLocalDate)}` : ""}.`
            : "Tracking starts with your first recorded change."}
        </p>
        {history.length > 0 && (
          <ul className="plain history">
            {history.slice(0, 30).map((e) => (
              <li key={e.eventId} className={e.cancelled ? "cancelled" : ""}>
                <span>{describeEvent(e.type, e.availabilityAfter, e.reason)}</span>
                <span className="muted small">{formatLocalDate(e.localDate)}{e.cancelled ? " · undone" : ""}</span>
              </li>
            ))}
          </ul>
        )}
        {logged.length > 0 && (
          <>
            <h4 className="muted small">Logged in ChatGPT (before or outside the app)</h4>
            <ul className="plain history">
              {logged.map((o) => (
                <li key={o.outfitId}>
                  <span>
                    {o.outfitId} {o.rating} {o.context}
                  </span>
                  <span className="muted small">{o.date}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Sheet open={sheet === "edit"} onClose={() => setSheet(null)} title="Edit details">
        {sheet === "edit" && <EditDetails item={item} onDone={() => setSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === "extras"} onClose={() => setSheet(null)} title="App settings for this item">
        {sheet === "extras" && <EditExtras item={item} onDone={() => setSheet(null)} />}
      </Sheet>
    </div>
  );
}

function describeEvent(type: string, after: Availability | null, reason: string | null): string {
  switch (type) {
    case "worn":
      return after === "dirty" ? "Worn → laundry" : "Worn";
    case "washed":
      return "Washed";
    case "availability_set":
      return `Marked ${after ? AVAILABILITY_LABEL[after].toLowerCase() : "?"}${reason === "reconciliation" ? " (confirmation)" : ""}`;
    case "item_edited":
      return "Details edited";
    case "combination_disliked":
      return "Combination disliked";
    case "combination_recent":
      return "Combination marked recently worn";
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
    const res = await runOp(makeOp({ type: "edit_item", itemId: item.id, changes }), { label: `Updated ${item.id}`, undoable: true });
    setBusy(false);
    if (res.ok) onDone();
  };
  return (
    <div className="stack">
      <p className="muted small">Changes are written to this item's row in the Inventory tab. If the sheet changed since you opened this, you'll be asked to review.</p>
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
        {busy ? "Saving…" : changed.length ? `Save ${plural(changed.length, "change")}` : "No changes"}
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
      { label: `Saved settings for ${item.id}`, undoable: true },
    );
    setBusy(false);
    if (res.ok) onDone();
  };
  return (
    <div className="stack">
      <label className="field">
        <span>Stock</span>
        <Segmented label="Stock" value={stock} onChange={setStock} options={[{ value: "single", label: "Single item" }, { value: "group", label: "Identical copies" }]} />
      </label>
      {stock === "group" && (
        <label className="field">
          <span>How many? (leave blank if unknown — it's never guessed)</span>
          <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Unknown" aria-invalid={!qtyValid} />
        </label>
      )}
      <label className="field">
        <span>After wearing</span>
        <select value={afterWear} onChange={(e) => setAfterWear(e.target.value as AfterWear | "")}>
          <option value="">Category default</option>
          {AFTER_WEAR.map((a) => (
            <option key={a} value={a}>
              {AFTER_WEAR_LABEL[a]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Outfit slot</span>
        <select value={slot} onChange={(e) => setSlot(e.target.value as Slot | "")}>
          <option value="">Category default</option>
          {SLOTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Illustration shape</span>
        <select value={artType} onChange={(e) => setArtType(e.target.value)}>
          <option value="">From description</option>
          {ART_KINDS.map((k) => (
            <option key={k} value={k}>
              {ART_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Illustration colour (word like "navy" or #rrggbb)</span>
        <input value={artColor} maxLength={40} onChange={(e) => setArtColor(e.target.value)} placeholder="From description" />
      </label>
      <button className="btn primary block" disabled={busy || !qtyValid} onClick={submit}>
        {busy ? "Saving…" : "Save"}
      </button>
    </div>
  );
}
