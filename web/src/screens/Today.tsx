import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  SLOTS,
  STYLE_BUCKETS,
  buildBuckets,
  comboKey,
  eligibilityMap,
  replacementOptions,
  type AfterWear,
  type BucketView,
  type Candidate,
  type ClientEvent,
  type ClientItem,
  type Insight,
  type ReplacementOption,
  type Slot,
  type StateResponse,
  type StyleBucket,
  type TodayContext,
  type WornFit,
  wornFitOn,
} from "@wardrobe/shared";
import { inferArt } from "../art/index.ts";
import { CareToggle, Icon, ItemArt, Segmented, Sheet } from "../components.tsx";
import { formatInstant, formatLocalDate, pieceLabel, plural, shortName } from "../format.ts";
import { navigate } from "../router.ts";
import { makeOp, markEverythingAvailable, refresh, runOp, setItemAvailable, skipOutfit, undo, unskipBucket, useApp, withAvailability } from "../store.ts";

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
  const anyEligible = STYLE_BUCKETS.some((b) => buckets[b].eligible.length > 0);
  const batchSkipped = new Set(t.batch ? (skipped[t.batch.batchId] ?? []) : []);
  const worn = useMemo(() => wornFitOn(d.recentEvents, t.localDate), [d.recentEvents, t.localDate]);
  const [active, setActive] = useState(0);
  const pager = useRef<HTMLDivElement>(null);

  const goTo = (i: number) => {
    const el = pager.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setActive(i);
  };

  if (!d.setup.ready) {
    return (
      <div className="stage-empty">
        <h2>Finish setting up</h2>
        <button className="btn primary" onClick={() => navigate("/settings")}>
          Open sheet setup
        </button>
      </div>
    );
  }

  if (worn) return <WornFitView worn={worn} data={d} items={items} />;

  if (t.kind === "none") {
    return (
      <div className="stack">
        {t.problem && <p className="batch-line stale">{problemText(t.problem.status, t.problem.meta.failureDetails, t.problem.errors[0])}</p>}
        <div className="stage-empty">
          <Icon name="hanger" size={40} className="glyph" />
          <h2>No fits yet</h2>
          <p className="muted small">They appear after the daily ChatGPT run.</p>
          <button className="btn" onClick={() => void refresh()} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>
    );
  }

  if (!anyEligible && unconfirmed > 0) {
    return (
      <div className="stage-empty">
        <Icon name="hanger" size={40} className="glyph" />
        <h2>Mark what's available</h2>
        <div className="row-actions" style={{ justifyContent: "center" }}>
          <button className="btn primary" onClick={() => void markEverythingAvailable(d.items)}>
            Everything's available
          </button>
          <button className="btn" onClick={() => navigate("/reconcile")}>
            Go through the closet
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="style-tabs" role="tablist" aria-label="Style">
        {STYLE_BUCKETS.map((b, i) => (
          <button key={b} role="tab" id={`tab-${b}`} aria-controls={`fit-${b}`} aria-selected={active === i} className="style-tab" onClick={() => goTo(i)}>
            {b}
          </button>
        ))}
      </div>
      <BatchLine data={d} />
      <div
        className="pager"
        ref={pager}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (i !== active) setActive(i);
        }}
      >
        {STYLE_BUCKETS.map((b) => (
          <section key={b} id={`fit-${b}`} role="tabpanel" aria-labelledby={`tab-${b}`} className="page" aria-label={`${b} fit`}>
            <FitPage bucket={b} view={buckets[b]} data={d} items={items} ctx={ctx} skipped={batchSkipped} />
          </section>
        ))}
      </div>
      {unconfirmed > 0 && (
        <p className="batch-line" style={{ marginTop: 16 }}>
          {plural(unconfirmed, "piece")} not confirmed yet.{" "}
          <button className="link" onClick={() => navigate("/reconcile")}>
            Review
          </button>
        </p>
      )}
      {t.batch && <Notes insights={t.insights} context={t.batch.contextSummary} prepared={t.kind === "today" ? t.batch.generatedAtUtc : null} />}
    </div>
  );
}

function problemText(status: string, details: string, firstError?: string) {
  if (status === "failed") return `Today's run failed${details ? `: ${details}` : "."}`;
  return `Today's fits were rejected${firstError ? `: ${firstError}` : "."}`;
}

function BatchLine({ data }: { data: StateResponse }) {
  const t = data.today;
  if (!t.batch) return null;
  if (t.kind === "older") {
    return (
      <p className="batch-line stale">
        These are from {formatLocalDate(t.batch.intendedLocalDate, { weekday: "long", month: "short", day: "numeric" })}. Today's haven't arrived yet.
      </p>
    );
  }
  return (
    <>
      {t.problem && <p className="batch-line stale">{problemText(t.problem.status, t.problem.meta.failureDetails, t.problem.errors[0])}</p>}
    </>
  );
}

const HIDDEN_TEXT: Record<string, string> = {
  dirty: "a piece is dirty",
  unknown: "a piece isn't confirmed",
  inactive: "a piece is retired",
  missing: "a piece isn't in your inventory",
  disliked: "you passed on it",
  incomplete: "it's missing shoes, a top or a bottom",
};

function FitPage({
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
  const tone = bucket.toLowerCase();

  if (!current) {
    const reasons = Object.entries(view.hidden)
      .filter(([, n]) => n)
      .map(([r, n]) => `${n} hidden: ${HIDDEN_TEXT[r] ?? r}`);
    return (
      <div className={`stage-empty ${tone}`}>
        <Icon name="hanger" size={40} className="glyph" />
        <h2>{view.total === 0 ? `No ${bucket} fits today` : `No ${bucket} fit available`}</h2>
        {reasons.length > 0 && <p className="muted small">{reasons.join(" · ")}</p>}
        <div className="row-actions" style={{ justifyContent: "center" }}>
          {skippedHere.length > 0 && (
            <button className="btn" onClick={() => unskipBucket(batchId, skippedHere)}>
              Start over
            </button>
          )}
          <button className="btn" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
      </div>
    );
  }

  return (
    <Fit
      key={current.candidate.outfitId}
      bucket={bucket}
      candidate={current.candidate}
      deprioritized={current.deprioritized}
      remaining={list.length - 1}
      data={data}
      items={items}
      ctx={ctx}
    />
  );
}

/* ------------------------------------------------------------ the figure */

type Place = { top: number; left: number; width: number; z: number; flip?: boolean };

/** Figure box is 100 wide by 260 tall; positions in those units. */
const FIG_H = 260;
const PLACE: Record<string, Place> = {
  layer: { top: 18, left: 0, width: 100, z: 4 },
  top: { top: 22, left: 0, width: 100, z: 3 },
  topUnderLayer: { top: 41, left: 9, width: 82, z: 2 },
  belt: { top: 117.5, left: 26.5, width: 47, z: 3 },
  bottom: { top: 110, left: -3, width: 106, z: 1 },
  shoeL: { top: 196, left: -6, width: 58, z: 5, flip: true },
  shoeR: { top: 196, left: 48, width: 58, z: 5 },
  accessory: { top: 0, left: 72, width: 30, z: 6 },
};
/** Vertical centre of each slot's rail control, in figure units. */
const ANCHOR: Record<string, number> = { layer: 64, top: 64, belt: 118, bottom: 158, footwear: 214, accessory: 14 };

/** A rail control (toggle + two-line label) needs about this much height. */
const RAIL_ITEM_PX = 86;
/** Keep enough figure units between same-side controls for RAIL_ITEM_PX at the measured stage height. */
function spaceRails<T extends { side: string; anchor: number }>(rails: T[], stageHeight: number): T[] {
  const pxPerUnit = Math.max(0.5, (stageHeight - 48) / FIG_H);
  const minGap = Math.min(110, RAIL_ITEM_PX / pxPerUnit);
  for (const side of ["left", "right"]) {
    const list = rails.filter((r) => r.side === side).sort((a, b) => a.anchor - b.anchor);
    for (let i = 1; i < list.length; i++) list[i]!.anchor = Math.max(list[i]!.anchor, list[i - 1]!.anchor + minGap);
    const overflow = (list.at(-1)?.anchor ?? 0) - 214;
    if (overflow > 0) for (const r of list) r.anchor -= overflow;
  }
  return rails;
}

interface Piece {
  original: string;
  id: string;
  slot: Slot | "other";
}

/** Where a piece sits on the figure; a slot this app doesn't draw (e.g. from an older server) sits with accessories. */
function slotOf(item: ClientItem | undefined): Slot | "other" {
  const slot = item?.state.slot;
  return slot && (SLOTS as readonly string[]).includes(slot) ? slot : "other";
}

function FigureOutline() {
  return (
    <svg className="figure-outline" viewBox="0 0 100 260" preserveAspectRatio="none" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="50" cy="12" r="10" vectorEffect="non-scaling-stroke" />
        <path
          d="M44 23v5c-9 1-17 3-21 8-4 6-6 20-8 38-1 10 0 22 2 30M56 23v5c9 1 17 3 21 8 4 6 6 20 8 38 1 10 0 22-2 30M30 60c1 18 1 36 0 52M70 60c-1 18-1 36 0 52M30 112c0 30 2 60 4 88M70 112c0 30-2 60-4 88"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </svg>
  );
}

/** A belt as worn: strap across the waistband, buckle centred at the fly. */
function WornBelt({ item }: { item: ClientItem | undefined }) {
  const spec = inferArt({ description: item?.description ?? "", category: item?.category ?? "", slot: "belt", artType: item?.extras?.artType ?? null, artColor: item?.extras?.artColor ?? null });
  return (
    <svg className="art worn-belt" viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden>
      <rect x="0.5" y="2" width="99" height="10" rx="1.5" fill={spec.primary} stroke="currentColor" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <rect x="43" y="0.5" width="14" height="13" rx="2" fill="none" style={{ stroke: "var(--figure-line)" }} strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
      <line x1="50" y1="3" x2="50" y2="11" style={{ stroke: "var(--figure-line)" }} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The dressed figure: garments placed on a mannequin, with a care toggle per piece in the side rails. */
function Figure({
  pieces,
  items,
  tone,
  pieceAction,
  onPiece,
  careContext,
}: {
  pieces: Piece[];
  items: Map<string, ClientItem>;
  tone: string;
  /** Read after each piece's name by screen readers, e.g. "swap or details". */
  pieceAction: string;
  onPiece: (piece: Piece) => void;
  careContext: { outfitRef?: string; batchId?: string; outfitItems?: string[] };
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(480);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStageHeight(el.getBoundingClientRect().height || 480);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Garments placed on the body; shoes drawn as a pair.
  const hasLayer = pieces.some((p) => p.slot === "layer");
  const placed: { key: string; piece: Piece; place: Place }[] = [];
  for (const p of pieces) {
    if (p.slot === "footwear") {
      placed.push({ key: `${p.id}-L`, piece: p, place: PLACE.shoeL! }, { key: `${p.id}-R`, piece: p, place: PLACE.shoeR! });
    } else if (p.slot === "top") placed.push({ key: p.id, piece: p, place: hasLayer ? PLACE.topUnderLayer! : PLACE.top! });
    else if (p.slot === "other" || p.slot === "accessory") placed.push({ key: p.id, piece: p, place: PLACE.accessory! });
    else placed.push({ key: p.id, piece: p, place: PLACE[p.slot]! });
  }

  // Rail controls alternate sides down the body; same-side neighbours are spaced apart.
  const order: (Slot | "other")[] = ["accessory", "other", "layer", "top", "belt", "bottom", "footwear"];
  const railPieces = [...pieces].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
  const rails = spaceRails(
    railPieces.map((p, i) => ({ piece: p, side: i % 2 === 0 ? "left" : "right", anchor: ANCHOR[p.slot === "other" ? "accessory" : p.slot] ?? 120 })),
    stageHeight,
  );
  const yAt = (units: number) => `calc(36px + (100% - 48px) * ${(units / FIG_H).toFixed(4)})`;

  return (
    <div className={`stage ${tone}`} ref={stageRef}>
      <div className="figure">
        <FigureOutline />
        {placed.map(({ key, piece, place }) => {
          const it = items.get(piece.id);
          const worn = piece.slot === "belt";
          // The worn belt is a thin strap; its button keeps a 40px tap area centred on the waistband.
          const style: CSSProperties = worn
            ? { top: `calc(${((place.top + 3.25) / FIG_H) * 100}% - 20px)`, left: `${place.left}%`, width: `${place.width}%`, height: 40, zIndex: place.z, display: "flex", alignItems: "center" }
            : {
                top: `${(place.top / FIG_H) * 100}%`,
                left: `${place.left}%`,
                width: `${place.width}%`,
                aspectRatio: "1",
                zIndex: place.z,
                transform: place.flip ? "scaleX(-1)" : undefined,
              };
          return (
            <button
              key={key}
              className={`wear${piece.id !== piece.original ? " swapped" : ""}`}
              style={style}
              aria-label={`${shortName(it, piece.id)}: ${pieceAction}`}
              tabIndex={key.endsWith("-R") ? -1 : 0}
              aria-hidden={key.endsWith("-R") ? true : undefined}
              onClick={() => onPiece(piece)}
            >
              {worn ? <WornBelt item={it} /> : <ItemArt item={it} id={piece.id} size={96} />}
            </button>
          );
        })}
      </div>
      {(["left", "right"] as const).map((side) => (
        <div key={side} className={`rail ${side}`}>
          {rails
            .filter((r) => r.side === side)
            .map(({ piece, anchor }) => {
              const it = items.get(piece.id);
              if (!it) return null;
              return (
                <div key={piece.id} className="rail-item" style={{ top: yAt(anchor) }}>
                  <CareToggle item={it} name={shortName(it)} onToggle={(next) => void setItemAvailable(it, next, careContext)} />
                  <span className="rail-name" aria-hidden>
                    {pieceLabel(it)}
                  </span>
                </div>
              );
            })}
        </div>
      ))}
    </div>
  );
}

function Fit({
  bucket,
  candidate,
  deprioritized,
  remaining,
  data,
  items,
  ctx,
}: {
  bucket: StyleBucket;
  candidate: Candidate;
  deprioritized: boolean;
  remaining: number;
  data: StateResponse;
  items: Map<string, ClientItem>;
  ctx: TodayContext;
}) {
  const [swaps, setSwaps] = useState<Record<string, { to: string; source: ReplacementOption["source"] }>>({});
  const [sheet, setSheet] = useState<null | "wear" | "more" | { piece: string }>(null);
  const shown = candidate.itemIds.map((id) => swaps[id]?.to ?? id);
  const edited = Object.keys(swaps).length > 0;
  const batchId = data.today.batch?.batchId;
  const pieces: Piece[] = candidate.itemIds.map((original) => {
    const id = swaps[original]?.to ?? original;
    return { original, id, slot: slotOf(items.get(id)) };
  });
  const close = () => setSheet(null);

  return (
    <>
      <Figure
        pieces={pieces}
        items={items}
        tone={bucket.toLowerCase()}
        pieceAction="swap or details"
        onPiece={(p) => setSheet({ piece: p.original })}
        careContext={{ outfitRef: candidate.outfitId, batchId, outfitItems: shown }}
      />

      <div className="fit-actions">
        <button className="btn primary" onClick={() => setSheet("wear")}>
          Wore this
        </button>
        <button
          className="btn"
          aria-label={remaining > 0 ? `Another fit, ${remaining} more` : "Another fit"}
          onClick={() => batchId && skipOutfit(batchId, candidate.outfitId)}
        >
          Another
        </button>
        <button className="icon-btn" aria-label="More" onClick={() => setSheet("more")}>
          <Icon name="more" />
        </button>
      </div>

      <p className="fit-note">
        {edited ? <>Your swap of: {candidate.rationale}</> : candidate.rationale}
        {(candidate.gaps || deprioritized) && <span className="muted">{[candidate.gaps, deprioritized ? "You wore this recently." : ""].filter(Boolean).join(" ")}</span>}
      </p>

      <Sheet open={sheet === "wear"} onClose={close} title="Wore this">
        {sheet === "wear" && <WearForm shown={shown} items={items} candidate={candidate} swaps={Object.entries(swaps).map(([from, s]) => ({ from, to: s.to, source: s.source }))} onDone={close} />}
      </Sheet>

      <Sheet open={sheet === "more"} onClose={close} title={`${bucket} fit`}>
        <div className="menu">
          <button
            className="menu-item"
            onClick={() => {
              close();
              void runOp(makeOp({ type: "combination_feedback", kind: "recent", outfitItems: shown, outfitRef: candidate.outfitId, batchId }), {
                label: "Got it, you'll see it less for a while",
                undoable: true,
                optimistic: (d) => ({ ...d, combos: { ...d.combos, recent: [...d.combos.recent, [comboKey(shown), d.today.localDate]] } }),
              });
              if (batchId) skipOutfit(batchId, candidate.outfitId);
            }}
          >
            Wore this recently
          </button>
          <button
            className="menu-item"
            onClick={() => {
              close();
              void runOp(makeOp({ type: "combination_feedback", kind: "disliked", outfitItems: shown, outfitRef: candidate.outfitId, batchId }), {
                label: "Noted, this combination won't come back",
                undoable: true,
                optimistic: (d) => ({ ...d, combos: { ...d.combos, disliked: [...d.combos.disliked, comboKey(shown)] } }),
              });
            }}
          >
            Not my style
          </button>
          {edited && (
            <button
              className="menu-item"
              onClick={() => {
                setSwaps({});
                close();
              }}
            >
              Undo my swaps
            </button>
          )}
        </div>
      </Sheet>

      <Sheet open={typeof sheet === "object" && sheet !== null} onClose={close} title="Swap">
        {typeof sheet === "object" && sheet !== null && (
          <SwapOptions
            original={sheet.piece}
            currentId={swaps[sheet.piece]?.to ?? sheet.piece}
            shown={shown}
            candidate={candidate}
            data={data}
            items={items}
            ctx={ctx}
            onSwap={(to, source) => {
              setSwaps((s) => {
                const next = { ...s };
                if (to === sheet.piece) delete next[sheet.piece];
                else next[sheet.piece] = { to, source };
                return next;
              });
              close();
            }}
            onClose={close}
          />
        )}
      </Sheet>
    </>
  );
}

/* ------------------------------------------------------------ today's fit */

/** After "Wore this": the fit stays on Today for the rest of the day, whatever went in the wash. */
function WornFitView({ worn, data, items }: { worn: WornFit; data: StateResponse; items: Map<string, ClientItem> }) {
  const [busy, setBusy] = useState(false);
  const t = data.today;
  const candidate = t.candidates.find((c) => c.outfitId === worn.outfitRef) ?? null;
  const pieces: Piece[] = worn.itemIds.map((id) => ({ original: id, id, slot: slotOf(items.get(id)) }));
  // "Wore this" sits below the stage; start the worn view at the top so its heading isn't under the bar.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [worn.operationId]);

  const change = async () => {
    setBusy(true);
    await undo(worn.operationId, "Wore this", { label: "Today's fit cleared", undoable: true });
    setBusy(false);
  };

  return (
    <div className="worn">
      <div className="worn-head">
        <h2>Wearing today</h2>
        <button className="btn quiet" onClick={() => void change()} disabled={busy}>
          {busy ? "Changing…" : "Change fit"}
        </button>
      </div>
      <Figure
        pieces={pieces}
        items={items}
        tone={candidate?.styleBucket.toLowerCase() ?? ""}
        pieceAction="details"
        onPiece={(p) => navigate(`/closet/${encodeURIComponent(p.id)}`)}
        careContext={{}}
      />
      {candidate && <p className="fit-note">{worn.swapped ? <>Your swap of: {candidate.rationale}</> : candidate.rationale}</p>}
      {t.batch && <Notes insights={t.insights} context={t.batch.contextSummary} prepared={t.kind === "today" ? t.batch.generatedAtUtc : null} />}
    </div>
  );
}

/* ------------------------------------------------------------- wore this */

type AfterChoice = "rack" | "wash";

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
  const [choice, setChoice] = useState<Record<string, AfterChoice>>(() => Object.fromEntries(shown.map((id) => [id, items.get(id)?.state.afterWear === "dirty" ? "wash" : "rack"])));
  const [lastClean, setLastClean] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const afterOf = (id: string): AfterWear => (choice[id] === "wash" ? "dirty" : items.get(id)?.state.afterWear === "unchanged" ? "unchanged" : "reusable");

  const submit = async () => {
    setBusy(true);
    const op = makeOp({
      type: "wear",
      items: shown.map((id) => ({ itemId: id, after: afterOf(id) })),
      outfitRef: candidate.outfitId,
      batchId: candidate.batchId,
      swaps: swaps.length ? swaps : undefined,
    });
    // Shown at once as today's fit, before the sheet confirms it.
    const recorded: ClientEvent[] = shown.map((id, i) => ({
      eventId: `${op.operationId}#${i + 1}`,
      operationId: op.operationId,
      type: "worn",
      itemId: id,
      quantity: null,
      availabilityAfter: choice[id] === "wash" ? "dirty" : null,
      outfitItems: comboKey(shown).split(","),
      outfitRef: candidate.outfitId,
      batchId: candidate.batchId,
      reason: null,
      reversesOperationId: null,
      occurredAtUtc: op.occurredAtUtc,
      localDate: op.localDate,
      actor: "app",
      cancelled: false,
      payload: i === 0 && swaps.length ? { swaps } : null,
    }));
    const res = await runOp(op, {
      label: "Saved what you wore",
      undoable: true,
      optimistic: (d) => ({
        ...withAvailability(
          d,
          shown.flatMap((id) => {
            if (choice[id] !== "wash") return [];
            return items.get(id)?.state.stockMode === "group" ? [{ itemId: id, availability: "dirty" as const, quantity: 1 }] : [{ itemId: id, availability: "dirty" as const }];
          }),
        ),
        recentEvents: [...recorded, ...d.recentEvents],
      }),
    });
    const exhausted = Object.entries(lastClean)
      .filter(([, v]) => v)
      .map(([id]) => id);
    if (res.ok && exhausted.length) {
      await runOp(makeOp({ type: "set_availability", reason: "last_clean_unit", items: exhausted.map((itemId) => ({ itemId, availability: "dirty" as const })) }), {
        label: "Marked as none left clean",
      });
    }
    setBusy(false);
    if (res.ok) onDone();
  };

  return (
    <div className="stack-s">
      <ul className="plain">
        {shown.map((id) => {
          const it = items.get(id);
          const group = it?.state.stockMode === "group";
          return (
            <li key={id} className="wear-row">
              <ItemArt item={it} id={id} size={44} />
              <div className="grow stack-s" style={{ gap: 6 }}>
                <span className="row-title">{shortName(it, id)}</span>
                <Segmented
                  small
                  label={`After wearing ${shortName(it, id)}`}
                  value={choice[id] ?? null}
                  onChange={(v) => setChoice((c) => ({ ...c, [id]: v }))}
                  options={[
                    { value: "rack", label: "Still available" },
                    { value: "wash", label: "Dirty" },
                  ]}
                />
                {group && choice[id] === "wash" && it?.state.quantity === null && (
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
      <div className="sheet-foot">
        <button className="btn primary block" onClick={submit} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- swap */

const SOURCE_LABEL: Record<ReplacementOption["source"], string> = {
  substitution: "Suggested swaps",
  candidate: "From other fits",
  manual: "Anything else that fits here",
};

function SwapOptions({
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
  const [showManual, setShowManual] = useState(groups.length === 1);
  useEffect(() => setShowManual(groups.length === 1), [groups.length]);
  return (
    <div className="stack-s">
      <div className="piece-summary">
        <ItemArt item={it} id={currentId} size={56} />
        <div className="grow">
          <div className="row-title">{shortName(it, currentId)}</div>
          <div className="label-id">{currentId}</div>
        </div>
        <button
          className="btn small"
          onClick={() => {
            onClose();
            navigate(`/closet/${encodeURIComponent(currentId)}`);
          }}
        >
          Details
        </button>
      </div>
      {currentId !== original && (
        <button className="btn" onClick={() => onSwap(original, "manual")}>
          Put the original back
        </button>
      )}
      {groups.length === 0 && <p className="muted small">Nothing else available fits this spot.</p>}
      {groups.map((g) =>
        g.source === "manual" && !showManual ? (
          <button key="m" className="btn" onClick={() => setShowManual(true)}>
            Show everything else ({g.options.length})
          </button>
        ) : (
          <div key={g.source}>
            <h3 className="sub-head">{SOURCE_LABEL[g.source]}</h3>
            <ul className="plain swap-list">
              {g.options.map((o) => {
                const r = items.get(o.itemId);
                return (
                  <li key={o.itemId}>
                    <button className="swap-opt" onClick={() => onSwap(o.itemId, o.source)}>
                      <ItemArt item={r} id={o.itemId} size={44} />
                      <span className="grow row-title">
                        {shortName(r, o.itemId)}
                        {o.note && <span className="muted small"> · {o.note}</span>}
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

/* ---------------------------------------------------------------- notes */

const NOTE_KIND: Record<Insight["kind"], string> = {
  explicit_preference: "You said",
  tentative_pattern: "Possible pattern",
  statistic: "By the numbers",
  wardrobe_gap: "Gap",
  note: "Note",
};

function Notes({ insights, context, prepared }: { insights: Insight[]; context: string; prepared: string | null }) {
  return (
    <details className="notes">
      <summary>{insights.length ? "Notes from ChatGPT" : "About these fits"}</summary>
      <ul className="plain">
        {insights.map((i) => (
          <li key={i.insightId} className="note">
            <div className="note-kind">
              {NOTE_KIND[i.kind]} · {i.confidence} confidence
            </div>
            <div>{i.text}</div>
            {i.evidence && <div className="muted tiny">{i.evidence}</div>}
          </li>
        ))}
        {(context || prepared) && (
          <li className="note">
            <div className="note-kind">{prepared ? `Prepared ${formatInstant(prepared, { weekday: "short", hour: "numeric", minute: "2-digit" })}` : "Context used"}</div>
            {context && <div className="small">{context}</div>}
          </li>
        )}
      </ul>
    </details>
  );
}
