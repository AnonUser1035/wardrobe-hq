import { useMemo, useState } from "react";
import {
  STYLE_BUCKETS,
  buildBuckets,
  comboKey,
  eligibilityMap,
  evaluateCandidate,
  replacementOptions,
  type AfterWear,
  type BucketView,
  type Candidate,
  type ClientItem,
  type Insight,
  type ReplacementOption,
  type StateResponse,
  type StyleBucket,
  type TodayContext,
} from "@wardrobe/shared";
import { Banner, Empty, Icon, ItemArt, Segmented, Sheet } from "../components.tsx";
import { AFTER_WEAR_LABEL, formatInstant, formatLocalDate, itemName, plural } from "../format.ts";
import { navigate } from "../router.ts";
import { makeOp, refresh, runOp, skipOutfit, unskipBucket, useApp, withAvailability } from "../store.ts";

export function Today() {
  const { data, skipped, loading } = useApp();
  const d = data!;
  const t = d.today;
  const items = useMemo(() => new Map(d.items.map((i) => [i.id, i])), [d.items]);
  const ctx: TodayContext = useMemo(
    () => ({
      items: eligibilityMap(d.items),
      combos: { disliked: new Set(d.combos.disliked), recent: new Map(d.combos.recent) },
      recentComboDays: d.settings.recentComboDays,
      localDate: t.localDate,
    }),
    [d.items, d.combos, d.settings.recentComboDays, t.localDate],
  );
  const buckets = useMemo(() => buildBuckets(t.candidates, ctx), [t.candidates, ctx]);
  const unconfirmed = d.items.filter((i) => i.state.active && i.state.availability === "unknown").length;
  const batchSkipped = new Set(t.batch ? (skipped[t.batch.batchId] ?? []) : []);

  return (
    <div className="stack">
      {!d.setup.ready && (
        <Banner kind="warn" action={<button className="btn small" onClick={() => navigate("/settings")}>Set up</button>}>
          The spreadsheet needs a one-time setup before changes can be saved.
        </Banner>
      )}
      {unconfirmed > 0 && (
        <section className="card intro">
          <h2>Confirm what's clean</h2>
          <p className="muted">
            Outfits only use clothes recorded as clean or still wearable. {plural(unconfirmed, "item is", "items are")} unconfirmed, so any
            outfit that includes them stays hidden.
          </p>
          <button className="btn primary" onClick={() => navigate("/reconcile")}>
            Confirm availability
          </button>
        </section>
      )}

      <BatchHeader data={d} />

      {t.kind === "none" ? (
        <Empty
          title="No outfits yet"
          action={
            <button className="btn" onClick={() => void refresh()} disabled={loading}>
              <Icon name="refresh" size={18} /> Refresh from sheet
            </button>
          }
        >
          Outfits appear here after the daily ChatGPT run writes a ready batch to your sheet. Refreshing re-reads the sheet; it never generates outfits.
        </Empty>
      ) : (
        STYLE_BUCKETS.map((b) => (
          <BucketCard key={b} bucket={b} view={buckets[b]} data={d} items={items} ctx={ctx} skipped={batchSkipped} />
        ))
      )}

      {t.insights.length > 0 && <Insights insights={t.insights} />}
    </div>
  );
}

function BatchHeader({ data }: { data: StateResponse }) {
  const t = data.today;
  const p = t.problem;
  return (
    <>
      {t.batch && (
        <div className={`batch-head ${t.kind === "older" ? "stale" : ""}`}>
          {t.kind === "today" ? (
            <p>
              <strong>For {formatLocalDate(t.batch.intendedLocalDate, { weekday: "long", month: "short", day: "numeric" })}</strong>
              <span className="muted"> · generated {formatInstant(t.batch.generatedAtUtc)}</span>
            </p>
          ) : (
            <p>
              <strong>From {formatLocalDate(t.batch.intendedLocalDate, { weekday: "long", month: "short", day: "numeric" })}</strong> — no outfits for today
              ({formatLocalDate(t.localDate)}) yet. Availability is still checked live.
            </p>
          )}
          {t.batch.contextSummary && <p className="muted small">{t.batch.contextSummary}</p>}
        </div>
      )}
      {p && (
        <Banner kind="warn">
          {p.status === "failed" ? "Today's outfit run failed" : "Today's batch was rejected and is not shown"}
          {p.status === "failed" && p.meta.failureDetails ? `: ${p.meta.failureDetails}` : p.errors[0] ? `: ${p.errors[0]}` : "."}
        </Banner>
      )}
    </>
  );
}

const HIDDEN_TEXT: Record<string, string> = {
  dirty: "a dirty piece",
  unknown: "an unconfirmed piece",
  inactive: "a retired item",
  missing: "an item that isn't in Inventory",
  disliked: "a combination you disliked",
  incomplete: "no shoes, bottom or top",
};

function BucketCard({
  bucket,
  view,
  data,
  items,
  ctx,
  skipped,
}: {
  bucket: StyleBucket;
  view: BucketView;
  data: StateResponse;
  items: Map<string, ClientItem>;
  ctx: TodayContext;
  skipped: Set<string>;
}) {
  const batchId = data.today.batch?.batchId ?? "";
  const list = view.eligible.filter((e) => !skipped.has(e.candidate.outfitId));
  const skippedHere = view.eligible.filter((e) => skipped.has(e.candidate.outfitId)).map((e) => e.candidate.outfitId);
  const current = list[0];
  const definition = data.settings.bucketDefinitions?.[bucket];

  if (!current) {
    const hiddenEntries = Object.entries(view.hidden).filter(([, n]) => n);
    return (
      <section className={`card outfit bucket-${bucket.toLowerCase()}`} aria-label={`${bucket} outfit`}>
        <header className="outfit-head">
          <span className="bucket-chip">{bucket}</span>
        </header>
        <p>
          <strong>{view.total === 0 ? `No ${bucket} options in this batch.` : `No ${bucket} option available right now.`}</strong>
        </p>
        {hiddenEntries.length > 0 && (
          <ul className="muted small plain">
            {hiddenEntries.map(([reason, n]) => (
              <li key={reason}>
                {n} hidden: {HIDDEN_TEXT[reason] ?? reason}.
              </li>
            ))}
          </ul>
        )}
        <div className="row-actions">
          {skippedHere.length > 0 && (
            <button className="btn" onClick={() => unskipBucket(batchId, skippedHere)}>
              Show skipped again
            </button>
          )}
          {view.waitingOnUnknown > 0 && (
            <button className="btn" onClick={() => navigate("/reconcile")}>
              Confirm availability
            </button>
          )}
          <button className="btn" onClick={() => void refresh()}>
            <Icon name="refresh" size={18} /> Refresh from sheet
          </button>
        </div>
      </section>
    );
  }

  return (
    <OutfitCard
      key={current.candidate.outfitId}
      bucket={bucket}
      candidate={current.candidate}
      deprioritized={current.deprioritized}
      position={view.eligible.indexOf(current) + 1}
      total={view.eligible.length}
      remaining={list.length}
      data={data}
      items={items}
      ctx={ctx}
      definition={definition}
    />
  );
}

function OutfitCard({
  bucket,
  candidate,
  deprioritized,
  position,
  total,
  remaining,
  data,
  items,
  ctx,
  definition,
}: {
  bucket: StyleBucket;
  candidate: Candidate;
  deprioritized: boolean;
  position: number;
  total: number;
  remaining: number;
  data: StateResponse;
  items: Map<string, ClientItem>;
  ctx: TodayContext;
  definition?: string;
}) {
  const [swaps, setSwaps] = useState<Record<string, { to: string; source: ReplacementOption["source"] }>>({});
  const [sheet, setSheet] = useState<null | { kind: "wear" } | { kind: "dirty" } | { kind: "more" } | { kind: "dislike" } | { kind: "piece"; itemId: string }>(null);
  const shown = candidate.itemIds.map((id) => swaps[id]?.to ?? id);
  const edited = Object.keys(swaps).length > 0;
  const shownEval = evaluateCandidate(candidate, ctx, shown);
  const problems = [...shownEval.dirtyItems, ...shownEval.unknownItems, ...shownEval.inactiveItems];
  const batchId = data.today.batch?.batchId;
  const swapList = Object.entries(swaps).map(([from, s]) => ({ from, to: s.to, source: s.source }));

  const close = () => setSheet(null);
  const showAnother = () => {
    if (batchId) skipOutfit(batchId, candidate.outfitId);
  };

  return (
    <section className={`card outfit bucket-${bucket.toLowerCase()}`} aria-label={`${bucket} outfit`}>
      <header className="outfit-head">
        <span className="bucket-chip" title={definition}>
          {bucket}
        </span>
        <span className="muted small">
          Option {position} of {total}
        </span>
      </header>

      <ul className="pieces">
        {shown.map((id, idx) => {
          const it = items.get(id);
          const swapped = id !== candidate.itemIds[idx];
          return (
            <li key={`${idx}-${id}`}>
              <button className="piece" onClick={() => setSheet({ kind: "piece", itemId: candidate.itemIds[idx]! })} aria-label={`${itemName(it, id)}: options`}>
                <ItemArt item={it} id={id} size={64} />
                <span className="piece-name">{itemName(it, id)}</span>
                <span className="piece-id">
                  {id}
                  {swapped && <em> · your swap</em>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {edited ? (
        <p className="rationale">
          <strong>Your edit — not styled.</strong> Original idea: {candidate.rationale}{" "}
          <button className="link" onClick={() => setSwaps({})}>
            Reset
          </button>
        </p>
      ) : (
        <p className="rationale">{candidate.rationale}</p>
      )}
      {candidate.gaps && <p className="muted small">Note: {candidate.gaps}</p>}
      {deprioritized && <p className="muted small">You wore or skipped this combination recently, so it's shown after the others.</p>}
      {problems.length > 0 && (
        <Banner kind="warn">
          {problems.map((id) => itemName(items.get(id), id)).join(", ")} {problems.length === 1 ? "isn't" : "aren't"} currently available.
        </Banner>
      )}

      <div className="outfit-actions">
        <button className="btn primary" onClick={() => setSheet({ kind: "wear" })} disabled={problems.length > 0}>
          Wore this
        </button>
        <button className="btn" onClick={showAnother}>
          Show another
        </button>
        <button className="icon-btn" aria-label="More options" onClick={() => setSheet({ kind: "more" })}>
          <Icon name="more" />
        </button>
      </div>

      <Sheet open={sheet?.kind === "wear"} onClose={close} title="Wore this">
        {sheet?.kind === "wear" && <WearForm shown={shown} items={items} candidate={candidate} swaps={swapList} onDone={close} />}
      </Sheet>

      <Sheet open={sheet?.kind === "more"} onClose={close} title={`${bucket} option`}>
        <div className="menu">
          <button
            className="menu-item"
            onClick={() => {
              close();
              void runOp(makeOp({ type: "combination_feedback", kind: "recent", outfitItems: shown, outfitRef: candidate.outfitId, batchId }), {
                label: "Noted: recently worn. It'll come up less for a while",
                undoable: true,
                optimistic: (d) => ({ ...d, combos: { ...d.combos, recent: [...d.combos.recent, [comboKey(shown), d.today.localDate]] } }),
              });
              showAnother();
            }}
          >
            <strong>Recently wore this</strong>
            <span className="muted small">Show it less for {data.settings.recentComboDays} days. Doesn't change any garment.</span>
          </button>
          <button className="menu-item" onClick={() => setSheet({ kind: "dirty" })}>
            <strong>A piece is dirty…</strong>
            <span className="muted small">Pick which. Every outfit with it disappears.</span>
          </button>
          <button className="menu-item" onClick={() => setSheet({ kind: "dislike" })}>
            <strong>Don't like this combination</strong>
            <span className="muted small">Hides this exact combination. The individual garments aren't penalised.</span>
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet?.kind === "dirty"} onClose={close} title="Which pieces are dirty?">
        {sheet?.kind === "dirty" && <DirtyForm shown={shown} items={items} candidate={candidate} onDone={close} />}
      </Sheet>

      <Sheet open={sheet?.kind === "dislike"} onClose={close} title="Don't like this combination">
        {sheet?.kind === "dislike" && (
          <DislikeForm
            onSubmit={(note) => {
              close();
              void runOp(makeOp({ type: "combination_feedback", kind: "disliked", outfitItems: shown, outfitRef: candidate.outfitId, batchId, note: note || undefined }), {
                label: "Saved: you don't like that combination",
                undoable: true,
                optimistic: (d) => ({ ...d, combos: { ...d.combos, disliked: [...d.combos.disliked, comboKey(shown)] } }),
              });
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === "piece"} onClose={close} title="This piece">
        {sheet?.kind === "piece" && (
          <PieceOptions
            original={sheet.itemId}
            currentId={swaps[sheet.itemId]?.to ?? sheet.itemId}
            shown={shown}
            candidate={candidate}
            data={data}
            items={items}
            ctx={ctx}
            onSwap={(to, source) => {
              setSwaps((s) => {
                const next = { ...s };
                if (to === sheet.itemId) delete next[sheet.itemId];
                else next[sheet.itemId] = { to, source };
                return next;
              });
              close();
            }}
            onClose={close}
          />
        )}
      </Sheet>
    </section>
  );
}

function WearForm({
  shown,
  items,
  candidate,
  swaps,
  onDone,
}: {
  shown: string[];
  items: Map<string, ClientItem>;
  candidate: Candidate;
  swaps: { from: string; to: string; source: ReplacementOption["source"] }[];
  onDone: () => void;
}) {
  const [after, setAfter] = useState<Record<string, AfterWear>>(() => Object.fromEntries(shown.map((id) => [id, items.get(id)?.state.afterWear ?? "reusable"])));
  const [lastClean, setLastClean] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const op = makeOp({
      type: "wear",
      items: shown.map((id) => ({ itemId: id, after: after[id] ?? "reusable" })),
      outfitRef: candidate.outfitId,
      batchId: candidate.batchId,
      swaps: swaps.length ? swaps : undefined,
    });
    const res = await runOp(op, {
      label: "Recorded what you wore",
      undoable: true,
      optimistic: (d) =>
        withAvailability(
          d,
          shown.flatMap((id) => {
            const a = after[id];
            if (items.get(id)?.state.stockMode === "group") return a === "dirty" ? [{ itemId: id, availability: "dirty" as const, quantity: 1 }] : [];
            return a === "dirty" || a === "reusable" ? [{ itemId: id, availability: a }] : [];
          }),
        ),
    });
    const exhausted = Object.entries(lastClean).filter(([, v]) => v).map(([id]) => id);
    if (res.ok && exhausted.length) {
      await runOp(makeOp({ type: "set_availability", reason: "last_clean_unit", items: exhausted.map((itemId) => ({ itemId, availability: "dirty" as const })) }), {
        label: "Marked as none clean left",
        quiet: false,
      });
    }
    setBusy(false);
    if (res.ok) onDone();
  };
  return (
    <div className="stack">
      <p className="muted small">What happens to each piece now? Clothes that can be worn again stay available.</p>
      <ul className="plain stack-s">
        {shown.map((id) => {
          const it = items.get(id);
          const grp = it?.state.stockMode === "group";
          return (
            <li key={id} className="wear-row">
              <ItemArt item={it} id={id} size={44} />
              <div className="grow">
                <div className="piece-name">{itemName(it, id)}</div>
                <Segmented
                  small
                  label={`After wearing ${itemName(it, id)}`}
                  value={after[id] ?? null}
                  onChange={(v) => setAfter((a) => ({ ...a, [id]: v }))}
                  options={(["dirty", "reusable", "unchanged"] as AfterWear[]).map((v) => ({ value: v, label: AFTER_WEAR_LABEL[v] }))}
                />
                {grp && after[id] === "dirty" && it?.state.quantity === null && (
                  <label className="check small">
                    <input type="checkbox" checked={!!lastClean[id]} onChange={(e) => setLastClean((l) => ({ ...l, [id]: e.target.checked }))} />
                    That was the last clean one
                  </label>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <button className="btn primary block" onClick={submit} disabled={busy}>
        {busy ? "Saving…" : "Record outfit"}
      </button>
    </div>
  );
}

function DirtyForm({ shown, items, candidate, onDone }: { shown: string[]; items: Map<string, ClientItem>; candidate: Candidate; onDone: () => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const ids = [...sel];
    const res = await runOp(
      makeOp({
        type: "set_availability",
        reason: "dismissed_item_dirty",
        outfitRef: candidate.outfitId,
        batchId: candidate.batchId,
        outfitItems: shown,
        items: ids.map((itemId) => ({ itemId, availability: "dirty" as const })),
      }),
      { label: `Marked ${plural(ids.length, "piece")} dirty`, undoable: true, optimistic: (d) => withAvailability(d, ids.map((itemId) => ({ itemId, availability: "dirty" as const }))) },
    );
    setBusy(false);
    if (res.ok) onDone();
  };
  return (
    <div className="stack">
      <ul className="plain stack-s">
        {shown.map((id) => {
          const it = items.get(id);
          return (
            <li key={id}>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={sel.has(id)}
                  onChange={(e) =>
                    setSel((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(id);
                      else n.delete(id);
                      return n;
                    })
                  }
                />
                <ItemArt item={it} id={id} size={40} />
                <span>
                  {itemName(it, id)}
                  {it?.state.stockMode === "group" && <span className="muted small"> — marks the group as having none clean</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <button className="btn primary block" disabled={sel.size === 0 || busy} onClick={submit}>
        {busy ? "Saving…" : sel.size ? `Mark ${plural(sel.size, "piece")} dirty` : "Select pieces"}
      </button>
    </div>
  );
}

function DislikeForm({ onSubmit }: { onSubmit: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <div className="stack">
      <p className="muted small">This hides this exact set of pieces. Each garment stays eligible in other outfits.</p>
      <label className="field">
        <span>Why? (optional)</span>
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. colours clash" />
      </label>
      <button className="btn primary block" onClick={() => onSubmit(note.trim())}>
        Save feedback
      </button>
    </div>
  );
}

const SOURCE_LABEL: Record<ReplacementOption["source"], string> = {
  substitution: "Approved swaps",
  candidate: "From other saved outfits",
  manual: "Your own pick — not styled",
};

function PieceOptions({
  original,
  currentId,
  shown,
  candidate,
  data,
  items,
  ctx,
  onSwap,
  onClose,
}: {
  original: string;
  currentId: string;
  shown: string[];
  candidate: Candidate;
  data: StateResponse;
  items: Map<string, ClientItem>;
  ctx: TodayContext;
  onSwap: (to: string, source: ReplacementOption["source"]) => void;
  onClose: () => void;
}) {
  const it = items.get(currentId);
  const options = replacementOptions(shown, currentId, { ...candidate, itemIds: shown }, data.today.candidates, ctx);
  const groups = (["substitution", "candidate", "manual"] as const).map((s) => ({ source: s, options: options.filter((o) => o.source === s) })).filter((g) => g.options.length);
  const [showManual, setShowManual] = useState(false);
  return (
    <div className="stack">
      <div className="piece-summary">
        <ItemArt item={it} id={currentId} size={56} />
        <div>
          <div className="piece-name">{itemName(it, currentId)}</div>
          <div className="muted small">{currentId}</div>
        </div>
      </div>
      <div className="row-actions">
        <button
          className="btn"
          onClick={() => {
            onClose();
            void runOp(makeOp({ type: "set_availability", reason: "dismissed_item_dirty", outfitRef: candidate.outfitId, batchId: candidate.batchId, outfitItems: shown, items: [{ itemId: currentId, availability: "dirty" }] }), {
              label: `Marked ${itemName(it, currentId)} dirty`,
              undoable: true,
              optimistic: (d) => withAvailability(d, [{ itemId: currentId, availability: "dirty" }]),
            });
          }}
        >
          Mark dirty
        </button>
        <button className="btn" onClick={() => { onClose(); navigate(`/closet/${encodeURIComponent(currentId)}`); }}>
          Open in closet
        </button>
        {currentId !== original && (
          <button className="btn" onClick={() => onSwap(original, "manual")}>
            Undo swap
          </button>
        )}
      </div>
      <h3 className="section-title">
        <Icon name="swap" size={18} /> Swap this piece
      </h3>
      {groups.length === 0 && <p className="muted small">No wearable replacements in the same slot.</p>}
      {groups.map((g) =>
        g.source === "manual" && !showManual && groups.length > 1 ? (
          <button key="m" className="btn" onClick={() => setShowManual(true)}>
            Pick something else myself ({g.options.length})
          </button>
        ) : (
          <div key={g.source}>
            <h4 className="muted small">{SOURCE_LABEL[g.source]}</h4>
            <ul className="plain swap-list">
              {g.options.map((o) => {
                const r = items.get(o.itemId);
                return (
                  <li key={o.itemId}>
                    <button className="swap-opt" onClick={() => onSwap(o.itemId, o.source)}>
                      <ItemArt item={r} id={o.itemId} size={40} />
                      <span className="grow">
                        {itemName(r, o.itemId)}
                        {o.note && <span className="muted small"> — {o.note}</span>}
                      </span>
                      <Icon name="chevron" size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ),
      )}
    </div>
  );
}

const INSIGHT_KIND: Record<Insight["kind"], string> = {
  explicit_preference: "You said",
  tentative_pattern: "Tentative pattern",
  statistic: "Stat",
  wardrobe_gap: "Gap",
  note: "Note",
};

function Insights({ insights }: { insights: Insight[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="card insights" aria-label="Insights">
      <h2>Insights</h2>
      <ul className="plain stack-s">
        {insights.map((i) => (
          <li key={i.insightId}>
            <button className="insight" onClick={() => setOpen(open === i.insightId ? null : i.insightId)} aria-expanded={open === i.insightId}>
              <span className={`kind kind-${i.kind}`}>{INSIGHT_KIND[i.kind]}</span>
              <span className="grow">{i.text}</span>
              <span className="muted small">{i.confidence}</span>
            </button>
            {open === i.insightId && i.evidence && <p className="muted small evidence">Evidence: {i.evidence}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
