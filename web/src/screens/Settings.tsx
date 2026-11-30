import { useEffect, useState } from "react";
import { AFTER_WEAR, SETTING_KEYS, type AfterWear } from "@wardrobe/shared";
import { api, ApiError, type SetupPreview } from "../api.ts";
import { getToken, signOut, signOutEverywhere, tokenProfile } from "../auth.ts";
import { Banner, Icon } from "../components.tsx";
import { APP_VERSION } from "../config.ts";
import { AFTER_WEAR_LABEL, formatInstant, formatLocalDate, relativeAgo } from "../format.ts";
import { makeOp, refresh, runOp, toast, useApp } from "../store.ts";

/** Cancels the stay-signed-in pass on every device, this one included. */
function SignOutEverywhere() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn quiet"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await signOutEverywhere();
        } catch (e) {
          toast({ kind: "error", text: `Not signed out: ${e instanceof Error ? e.message : "try again."}` });
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Signing out…" : "Sign out everywhere"}
    </button>
  );
}

export function Settings() {
  const { data, loadedAt, token } = useApp();
  const d = data!;
  const profile = tokenProfile(token);
  return (
    <div className="stack">
      <section className="settings-block">
        <h2 className="group-title">Account</h2>
        <div className="stack-s settings-section">
        <p>
          Signed in{profile.email ? ` as ${profile.email}` : ""}. Data loaded {loadedAt ? relativeAgo(loadedAt) : "—"}.
        </p>
        <div className="row-actions">
          <button className="btn" onClick={() => void refresh()}>
            <Icon name="refresh" size={18} /> Refresh from sheet
          </button>
          <button className="btn" onClick={() => signOut()}>
            Sign out
          </button>
        </div>
        <SignOutEverywhere />
        </div>
      </section>

      <SheetSetup ready={d.setup.ready} />

      <section className="settings-block">
        <h2 className="group-title">Outfit preferences</h2>
        <div className="stack-s settings-section">
        <RecentDays value={d.settings.recentComboDays} updatedAt={d.settings.updatedAt[SETTING_KEYS.recentComboDays] ?? null} />
        <AfterWearDefaults value={d.settings.afterWearByCategory} updatedAt={d.settings.updatedAt[SETTING_KEYS.afterWearByCategory] ?? null} />
        {d.settings.bucketDefinitions && (
          <dl className="facts">
            {(["Safe", "Styled", "Wildcard"] as const).map((b) => (
              <div key={b}>
                <dt>{b}</dt>
                <dd>{d.settings.bucketDefinitions![b]}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="muted small">
          Tracking started: {d.settings.trackingStartedAtUtc ? formatInstant(d.settings.trackingStartedAtUtc, { weekday: "short", month: "short", day: "numeric" }) : "not yet (starts with your first change)"}.
        </p>
        </div>
      </section>

      <BatchTools />

      <section className="settings-block">
        <h2 className="group-title">History</h2>
        <div className="settings-section">
      <details className="settings-row">
        <summary>Recent batches</summary>
        {d.batches.length === 0 ? (
          <p className="muted small">No batches in the sheet yet.</p>
        ) : (
          <ul className="plain history">
            {d.batches.map((b) => (
              <li key={`${b.meta.batchId}-${b.meta.generatedAtUtc}`}>
                <span>
                  <strong>{b.meta.batchId}</strong> for {formatLocalDate(b.meta.intendedLocalDate)} — {b.valid ? "ready" : b.status}
                  {!b.valid && b.status === "ready" && <span className="bad-text"> (rejected: {b.errors[0]})</span>}
                  {b.status === "failed" && b.meta.failureDetails && <span className="muted"> ({b.meta.failureDetails})</span>}
                </span>
                <span className="muted small">{formatInstant(b.meta.generatedAtUtc)}</span>
              </li>
            ))}
          </ul>
        )}
      </details>

      {d.diagnostics.length > 0 && (
        <details className="settings-row">
          <summary>Sheet diagnostics</summary>
          <ul className="plain history">
            {d.diagnostics.slice(0, 40).map((x, i) => (
              <li key={i}>
                <span className={x.level === "error" ? "bad-text" : ""}>{x.message}</span>
                <span className="muted small">
                  {x.tab}
                  {x.row ? ` row ${x.row}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
        </div>
      </section>

      <section className="settings-block">
        <h2 className="group-title">About</h2>
        <div className="stack-s settings-section">
        <p className="muted small">
          Wardrobe HQ {APP_VERSION}. Your data stays in your Google Sheet. Clothing pictures are drawn from each description, not photos.
        </p>
        </div>
      </section>
    </div>
  );
}

function RecentDays({ value, updatedAt }: { value: number; updatedAt: string | null }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <div className="stepper-row">
      <span className="grow">Hide recent fits for</span>
      <button className="icon-btn" aria-label="Fewer days" disabled={v <= 0} onClick={() => setV(v - 1)}>
        <Icon name="minus" />
      </button>
      <span>{v} days</span>
      <button className="icon-btn" aria-label="More days" disabled={v >= 90} onClick={() => setV(v + 1)}>
        <Icon name="plus" />
      </button>
      {v !== value && (
        <button className="btn small primary" onClick={() => void runOp(makeOp({ type: "set_setting", key: SETTING_KEYS.recentComboDays, value: v, expectedUpdatedAt: updatedAt }), { label: "Saved" })}>
          Save
        </button>
      )}
    </div>
  );
}

function AfterWearDefaults({ value, updatedAt }: { value: Record<string, string>; updatedAt: string | null }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const changed = JSON.stringify(draft) !== JSON.stringify(value);
  return (
    <details>
      <summary className="row-summary">After wearing, by category</summary>
      <div className="stack-s">
        {Object.keys(draft).map((cat) => (
          <label key={cat} className="field inline">
            <span>{cat}</span>
            <select value={draft[cat]} onChange={(e) => setDraft((x) => ({ ...x, [cat]: e.target.value as AfterWear }))}>
              {AFTER_WEAR.map((a) => (
                <option key={a} value={a}>
                  {AFTER_WEAR_LABEL[a]}
                </option>
              ))}
            </select>
          </label>
        ))}
        {changed && (
          <button
            className="btn primary"
            onClick={() => void runOp(makeOp({ type: "set_setting", key: SETTING_KEYS.afterWearByCategory, value: draft, expectedUpdatedAt: updatedAt }), { label: "Saved after-wear defaults", undoable: true })}
          >
            Save defaults
          </button>
        )}
      </div>
    </details>
  );
}

function SheetSetup({ ready }: { ready: boolean }) {
  const [preview, setPreview] = useState<SetupPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const t = getToken();
    if (!t) return;
    setError(null);
    try {
      setPreview(await api.setupPreview(t));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not check the sheet.");
    }
  };
  useEffect(() => {
    if (!ready) void load();
  }, [ready]);
  const needsWork = preview && (preview.missingTabs.length > 0 || preview.statusDropdown?.hasClean);
  const run = async () => {
    const t = getToken();
    if (!t || !preview) return;
    setBusy(true);
    try {
      const r = await api.runSetup(t, { createTabs: preview.missingTabs.length > 0, removeCleanStatus: !!preview.statusDropdown?.hasClean });
      setPreview(r.preview);
      toast({ kind: "success", text: r.done.length ? r.done.join(" ") : "Nothing needed changing." });
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Setup failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="settings-block">
      <h2 className="group-title">Sheet setup</h2>
      <div className="stack-s settings-section">
      {!preview && !error && (
        <>
          <p className="muted small">{ready ? "Your sheet is set up." : "Checking what the sheet needs…"}</p>
        </>
      )}
      {error && <Banner kind="error">{error}</Banner>}
      {preview && (
        <>
          {preview.inventoryMissingHeaders.length > 0 && <Banner kind="error">Inventory is missing headers: {preview.inventoryMissingHeaders.join(", ")}.</Banner>}
          {preview.headerProblems.map((p) => (
            <Banner key={p} kind="warn">
              {p}
            </Banner>
          ))}
          {needsWork ? (
            <>
              <p>This will:</p>
              <ul>
                {preview.missingTabs.length > 0 && <li>Add new tabs: {preview.missingTabs.join(", ")} (header row only).</li>}
                {preview.statusDropdown?.hasClean && <li>Remove “Clean” from the Inventory Status dropdown (it duplicates availability). Cell values are not changed.</li>}
              </ul>
              <p className="muted small">Existing tabs, rows, formulas and comments are left alone.</p>
              <button className="btn primary" disabled={busy} onClick={run}>
                {busy ? "Working…" : "Run setup"}
              </button>
            </>
          ) : (
            <p className="muted small">Nothing to do. All app tabs exist{preview.statusDropdown ? " and the Status dropdown has no “Clean”" : ""}.</p>
          )}
        </>
      )}
      </div>
    </section>
  );
}

function BatchTools() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ kind: "ok" | "error"; text: string; details?: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (dryRun: boolean) => {
    const t = getToken();
    if (!t) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setResult({ kind: "error", text: "That isn't valid JSON." });
      return;
    }
    setBusy(true);
    try {
      const r = await api.importBatch(t, parsed, dryRun);
      setResult({ kind: "ok", text: dryRun ? `Valid: ${r.candidates} outfits, ${r.insights} insights. Nothing written yet.` : `Imported batch ${r.batchId}.` });
      if (!dryRun) {
        setText("");
        await refresh();
      }
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      setResult({ kind: "error", text: err?.message ?? "Import failed.", details: err?.body?.details });
    } finally {
      setBusy(false);
    }
  };
  const exportAll = async () => {
    const t = getToken();
    if (!t) return;
    try {
      const body = await api.exportAll(t);
      const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `wardrobe-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      toast({ kind: "error", text: e instanceof ApiError ? e.message : "Export failed." });
    }
  };
  return (
    <section className="settings-block">
      <h2 className="group-title">Import and export</h2>
      <div className="stack-s settings-section">
      <details>
        <summary className="row-summary">Import a batch (manual fallback)</summary>
        <div className="stack-s">
          <p className="muted small">Paste batch JSON from ChatGPT (format in docs/data-contract.md). It's validated before anything is written, then published as draft → rows → ready.</p>
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"batch": {...}, "candidates": [...], "insights": [...]}' aria-label="Batch JSON" />
          {result && (
            <Banner kind={result.kind === "ok" ? "info" : "error"}>
              {result.text}
              {result.details && result.details.length > 0 && (
                <ul className="small">
                  {result.details.slice(0, 8).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
            </Banner>
          )}
          <div className="row-actions">
            <button className="btn" disabled={!text.trim() || busy} onClick={() => void go(true)}>
              Validate
            </button>
            <button className="btn primary" disabled={!text.trim() || busy} onClick={() => void go(false)}>
              Import
            </button>
          </div>
        </div>
      </details>
      <button className="btn" onClick={() => void exportAll()}>
        Download full export (JSON)
      </button>
      </div>
    </section>
  );
}
