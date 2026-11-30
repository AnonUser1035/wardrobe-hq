import {
  BATCH_COLUMNS,
  BatchImport,
  CANDIDATE_COLUMNS,
  INSIGHT_COLUMNS,
  OperationRequest,
  SCHEMA_VERSION,
  SETTING_KEYS,
  TABS,
  buildStateResponse,
  isLocalDate,
  parseSnapshot,
  planOperation,
  toMillis,
  validateBatches,
  type ApiErrorBody,
  type OperationResponse,
  type SheetSnapshot,
} from "@wardrobe/shared";
import { AuthError, type VerifiedIdentity } from "./google-auth.ts";
import { MIN_SECRET_LENGTH, isSessionToken, issueSession, verifySession } from "./session.ts";
import { SheetsError, type SheetsClient } from "./sheets.ts";
import { Store, noteSessionsRevoked } from "./store.ts";

export interface AppConfig {
  ownerSub: string | null;
  allowedOrigins: string[];
  allowTestSources: boolean;
  version: string;
  /** Signs the Worker's own 90-day sign-in passes. null: passes are off; Google tokens only. */
  sessionSecret: string | null;
}

/** Who is calling, and whether they used a Google token or the Worker's pass. */
type Caller = VerifiedIdentity & { via: "google" | "session"; issuedAt: number | null };

export interface AppDeps {
  config: AppConfig;
  verify(token: string): Promise<VerifiedIdentity>;
  /** null when the spreadsheet or service account is not configured. */
  sheets: SheetsClient | null;
  now(): Date;
  log(message: string): void;
}

const MAX_BODY = 1_000_000;

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
}

/** Remove anything credential-shaped before logging. */
export function redact(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/g, "Bearer [redacted]")
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g, "[jwt redacted]")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[key redacted]");
}

export function createApp(deps: AppDeps) {
  const { config } = deps;
  const sessionSecret = config.sessionSecret && config.sessionSecret.length >= MIN_SECRET_LENGTH ? config.sessionSecret : null;

  function corsHeaders(origin: string | null): Record<string, string> | null {
    if (!origin) return {};
    if (!config.allowedOrigins.includes(origin)) return null;
    return { "access-control-allow-origin": origin, vary: "Origin" };
  }

  function json(status: number, body: unknown, cors: Record<string, string>, extra: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        ...cors,
        ...extra,
      },
    });
  }

  async function readBody(req: Request): Promise<unknown> {
    const len = Number(req.headers.get("content-length") ?? "0");
    if (len > MAX_BODY) throw new HttpError(413, { error: "too_large", message: "Request body is too large." });
    const text = await req.text();
    if (text.length > MAX_BODY) throw new HttpError(413, { error: "too_large", message: "Request body is too large." });
    try {
      return JSON.parse(text);
    } catch {
      throw new HttpError(400, { error: "bad_json", message: "Request body is not valid JSON." });
    }
  }

  async function authenticate(req: Request): Promise<Caller> {
    const header = req.headers.get("authorization") ?? "";
    const m = /^Bearer\s+(\S+)$/i.exec(header);
    const raw = m?.[1] ?? "";
    try {
      if (isSessionToken(raw)) {
        if (!sessionSecret) throw new AuthError("invalid");
        const s = await verifySession(raw, sessionSecret, deps.now());
        return { sub: s.sub, email: s.email, via: "session", issuedAt: s.issuedAt };
      }
      return { ...(await deps.verify(raw)), via: "google", issuedAt: null };
    } catch (e) {
      const reason = e instanceof AuthError ? e.reason : "invalid";
      throw new HttpError(401, {
        error: "unauthenticated",
        message: reason === "expired" ? "Your sign-in expired. Sign in again." : "Sign in with Google to continue.",
        details: [reason],
      });
    }
  }

  function localDateParam(url: URL): string {
    const d = url.searchParams.get("localDate") ?? "";
    if (d && !isLocalDate(d)) throw new HttpError(400, { error: "bad_request", message: "localDate must be YYYY-MM-DD." });
    return d || deps.now().toISOString().slice(0, 10);
  }

  function sheetsFailure(e: unknown, recorded = false): HttpError {
    if (e instanceof SheetsError) {
      deps.log(redact(`sheets error: ${e.message}`));
      if (e.status === 403 || e.status === 404) {
        return new HttpError(502, {
          error: "sheet_access",
          message: "The Worker cannot open the spreadsheet. Check that it is shared with the service account.",
          retryable: false,
          recorded,
        });
      }
      return new HttpError(e.status === 429 ? 503 : 502, {
        error: e.status === 429 ? "rate_limited" : "sheets_unavailable",
        message: recorded
          ? "Your change was recorded, but part of it could not be saved to the sheet. Retry to finish it."
          : "Could not reach the spreadsheet. Nothing was saved. Try again.",
        retryable: true,
        recorded,
      });
    }
    deps.log(redact(`unexpected error: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`));
    return new HttpError(500, { error: "internal", message: "Something went wrong. Nothing was saved.", retryable: true, recorded });
  }

  async function guarded<T>(fn: () => Promise<T>, recorded = false): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw sheetsFailure(e, recorded);
    }
  }

  async function handleState(url: URL, store: Store) {
    const localDate = localDateParam(url);
    const { model, derived } = await guarded(() => store.load());
    return buildStateResponse(model, derived, { now: deps.now(), localDate, allowTestSources: config.allowTestSources });
  }

  async function handleOperation(req: Request, url: URL, store: Store): Promise<OperationResponse> {
    const parsed = OperationRequest.safeParse(await readBody(req));
    if (!parsed.success) {
      throw new HttpError(400, { error: "invalid_request", message: "The request was not understood.", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    }
    const op = parsed.data;
    if (op.type === "set_setting" && op.key === SETTING_KEYS.sessionsValidAfter) {
      throw new HttpError(400, { error: "invalid_operation", message: "Use Sign out everywhere for that." });
    }
    const localDate = isLocalDate(url.searchParams.get("localDate") ?? "") ? url.searchParams.get("localDate")! : op.localDate;
    return applyOperation(op, localDate, store);
  }

  async function applyOperation(op: OperationRequest, localDate: string, store: Store): Promise<OperationResponse> {
    const { model, derived } = await guarded(() => store.load());
    if (!model.tabs.activity.present || model.tabs.activity.missingHeaders.length) {
      throw new HttpError(409, { error: "setup_required", message: "The spreadsheet needs setup before changes can be saved (Settings → Sheet setup)." });
    }
    const nowUtc = deps.now().toISOString();
    const plan = planOperation(op, { model, derived, nowUtc, actor: "app" });
    let warnings: string[] = [];
    let duplicate = false;
    switch (plan.kind) {
      case "invalid":
        throw new HttpError(400, { error: "invalid_operation", message: plan.errors[0] ?? "Invalid change.", details: plan.errors });
      case "conflict":
        throw new HttpError(409, { error: "conflict", message: plan.conflicts[0]?.message ?? "The sheet changed. Review and try again.", conflicts: plan.conflicts });
      case "duplicate":
        duplicate = true;
        if (plan.repairs.length) await guarded(() => store.applyEffects(model, plan.repairs), true);
        break;
      case "write":
        warnings = plan.warnings;
        await guarded(() => store.appendActivity(plan.rows), false);
        await guarded(() => store.applyEffects(model, plan.effects), true);
        break;
    }
    const after = await guarded(() => store.load(), true);
    if (!after.model.events.some((e) => e.operationId === op.operationId)) {
      throw new HttpError(502, { error: "not_persisted", message: "The change could not be confirmed in the sheet. Retry to make sure it is saved.", retryable: true });
    }
    const current = await store.rewriteCurrent(after.snapshot, after.model, after.derived);
    return {
      ok: true,
      duplicate,
      operationId: op.operationId,
      warnings,
      currentSnapshot: current ? "updated" : "stale",
      state: buildStateResponse(after.model, after.derived, { now: deps.now(), localDate, allowTestSources: config.allowTestSources }),
    };
  }

  /** Sign out everywhere: passes issued before now stop working (recorded in Settings and Activity). */
  async function handleRevokeSessions(store: Store) {
    const { model } = await guarded(() => store.load());
    const nowUtc = deps.now().toISOString();
    const key = SETTING_KEYS.sessionsValidAfter;
    const op = OperationRequest.parse({
      type: "set_setting",
      operationId: crypto.randomUUID(),
      occurredAtUtc: nowUtc,
      localDate: nowUtc.slice(0, 10),
      timezone: "UTC",
      key,
      value: nowUtc,
      expectedUpdatedAt: model.settings.rows[key]?.updatedAtUtc ?? null,
    });
    await applyOperation(op, nowUtc.slice(0, 10), store);
    noteSessionsRevoked(nowUtc, deps.now().getTime());
    return { ok: true, validAfterUtc: nowUtc };
  }

  async function handleImport(req: Request, url: URL, store: Store) {
    const dryRun = url.searchParams.get("dryRun") === "1";
    const parsed = BatchImport.safeParse(await readBody(req));
    if (!parsed.success) {
      throw new HttpError(400, { error: "invalid_batch", message: "The batch JSON does not match the import format.", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    }
    const input = parsed.data;
    const { snapshot, model } = await guarded(() => store.load());
    for (const t of ["batches", "candidates", "insights"] as const) {
      if (!model.tabs[t].present || model.tabs[t].missingHeaders.length) {
        throw new HttpError(409, { error: "setup_required", message: `The ${TABS[t]} tab is missing. Run sheet setup first.` });
      }
    }
    const b = input.batch;
    const collisions: string[] = [];
    if (model.batchRows.some((r) => r.batchId === b.batch_id)) collisions.push(`batch_id ${b.batch_id} already exists; use a new ID`);
    const existingOutfits = new Set(model.candidateRows.map((c) => c.outfitId));
    const existingInsights = new Set(model.insightRows.map((i) => i.insightId));
    for (const c of input.candidates) if (existingOutfits.has(c.outfit_id)) collisions.push(`outfit_id ${c.outfit_id} already exists`);
    for (const i of input.insights) if (existingInsights.has(i.insight_id)) collisions.push(`insight_id ${i.insight_id} already exists`);
    if (collisions.length) throw new HttpError(409, { error: "conflict", message: collisions[0]!, details: collisions });

    const source = b.source ?? "json-import";
    const batchRow = (status: string, failure = "") =>
      [b.batch_id, status, SCHEMA_VERSION, b.intended_local_date, b.timezone, b.generated_at_utc, String(input.candidates.length), String(input.insights.length), b.context_summary, source, failure];
    const candidateRows = input.candidates.map((c) => [
      c.outfit_id,
      b.batch_id,
      c.style_bucket,
      String(c.rank),
      c.item_ids.join(", "),
      c.rationale,
      c.substitutions?.length ? JSON.stringify(c.substitutions) : "",
      c.gaps ?? "",
    ]);
    const insightRows = input.insights.map((i) => [i.insight_id, b.batch_id, i.kind, i.text, i.evidence, i.confidence, b.generated_at_utc]);

    const check = (snap: SheetSnapshot) => {
      const trial = structuredClone(snap);
      (trial.batches ??= [[...BATCH_COLUMNS]]).push(batchRow("ready"));
      const m = parseSnapshot(trial);
      return validateBatches(m, { now: deps.now(), allowTestSources: config.allowTestSources }).find((v) => v.meta.batchId === b.batch_id);
    };
    const hypothetical = structuredClone(snapshot);
    (hypothetical.candidates ??= [[...CANDIDATE_COLUMNS]]).push(...candidateRows);
    (hypothetical.insights ??= [[...INSIGHT_COLUMNS]]).push(...insightRows);
    const pre = check(hypothetical);
    if (!pre?.valid) throw new HttpError(400, { error: "batch_invalid", message: pre?.errors[0] ?? "Batch is invalid.", details: pre?.errors ?? [] });
    if (dryRun) return { ok: true, dryRun: true, batchId: b.batch_id, candidates: candidateRows.length, insights: insightRows.length };

    // Publish: draft first, then rows, read back and validate, ready last.
    await guarded(() => store.appendRows(TABS.batches, [batchRow("draft")]));
    await guarded(() => store.appendRows(TABS.candidates, candidateRows), true);
    if (insightRows.length) await guarded(() => store.appendRows(TABS.insights, insightRows), true);
    const readBack = await guarded(() => store.load(), true);
    const post = check(readBack.snapshot);
    if (!post?.valid) {
      await store.appendRows(TABS.batches, [batchRow("failed", `Read-back validation failed: ${(post?.errors ?? []).join("; ").slice(0, 1000)}`)]).catch(() => undefined);
      throw new HttpError(502, { error: "batch_invalid_after_write", message: "The batch did not validate after writing; it was marked failed.", details: post?.errors ?? [] });
    }
    await guarded(() => store.appendRows(TABS.batches, [batchRow("ready")]), true);
    return { ok: true, dryRun: false, batchId: b.batch_id, candidates: candidateRows.length, insights: insightRows.length };
  }

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const origin = req.headers.get("origin");
    const cors = corsHeaders(origin);
    if (cors === null) {
      return json(403, { error: "origin_not_allowed", message: "This origin may not call the API." }, {});
    }
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "authorization, content-type",
          "access-control-max-age": "600",
          "cache-control": "no-store",
        },
      });
    }
    try {
      if (url.pathname === "/health" && req.method === "GET") {
        return json(200, { ok: true, service: "wardrobe-hq-worker", version: config.version }, cors);
      }
      if (!url.pathname.startsWith("/api/")) throw new HttpError(404, { error: "not_found", message: "Not found." });

      const identity = await authenticate(req);
      if (url.pathname === "/api/whoami" && req.method === "GET") {
        return json(200, { sub: identity.sub, email: identity.email, ownerConfigured: !!config.ownerSub, authorized: !!config.ownerSub && identity.sub === config.ownerSub }, cors);
      }
      if (!config.ownerSub) {
        throw new HttpError(503, { error: "owner_not_configured", message: "The app owner is not configured yet, so all data access is closed." });
      }
      if (identity.sub !== config.ownerSub) {
        throw new HttpError(403, { error: "forbidden", message: "This Google account is not allowed to use this app." });
      }
      if (!deps.sheets) {
        throw new HttpError(503, { error: "sheet_not_configured", message: "The spreadsheet connection is not configured yet." });
      }
      const store = new Store(deps.sheets, deps.now);
      if (identity.via === "session") {
        const validAfter = await guarded(() => store.sessionsValidAfter());
        if (validAfter && identity.issuedAt !== null && identity.issuedAt < Math.floor(toMillis(validAfter) / 1000)) {
          throw new HttpError(401, { error: "unauthenticated", message: "You were signed out everywhere. Sign in again.", details: ["revoked"] });
        }
      }
      const route = `${req.method} ${url.pathname}`;
      switch (route) {
        case "POST /api/session": {
          // Exchange a Google ID token for a pass, or renew a pass that is still valid.
          if (!sessionSecret) throw new HttpError(503, { error: "sessions_not_configured", message: "Staying signed in is not set up on the server." });
          return json(200, await issueSession({ sub: identity.sub, email: identity.email }, sessionSecret, deps.now()), cors);
        }
        case "POST /api/session/revoke":
          return json(200, await handleRevokeSessions(store), cors);
        case "GET /api/state":
          return json(200, await handleState(url, store), cors);
        case "POST /api/ops":
          return json(200, await handleOperation(req, url, store), cors);
        case "POST /api/batches/import":
          return json(200, await handleImport(req, url, store), cors);
        case "GET /api/export": {
          const tabs = await guarded(() => store.exportAll());
          return json(
            200,
            { exportedAtUtc: deps.now().toISOString(), schemaVersion: SCHEMA_VERSION, note: "All tabs, values with formulas preserved. See docs/operations.md for recovery.", tabs },
            cors,
            { "content-disposition": `attachment; filename="wardrobe-export-${deps.now().toISOString().slice(0, 10)}.json"` },
          );
        }
        case "GET /api/admin/setup": {
          const { model } = await guarded(() => store.load());
          return json(200, await guarded(() => store.setupPreview(model)), cors);
        }
        case "POST /api/admin/setup": {
          const body = (await readBody(req)) as { createTabs?: unknown; removeCleanStatus?: unknown };
          const { model } = await guarded(() => store.load());
          const done = await guarded(() => store.runSetup(model, { createTabs: body.createTabs === true, removeCleanStatus: body.removeCleanStatus === true }));
          const after = await guarded(() => store.load());
          return json(200, { done, preview: await guarded(() => store.setupPreview(after.model)) }, cors);
        }
        case "POST /api/admin/rebuild-current": {
          const loaded = await guarded(() => store.load());
          const ok = await store.rewriteCurrent(loaded.snapshot, loaded.model, loaded.derived);
          return json(ok ? 200 : 502, ok ? { ok: true } : { error: "current_failed", message: "Could not rewrite the Current tab." }, cors);
        }
        default:
          throw new HttpError(404, { error: "not_found", message: "Not found." });
      }
    } catch (e) {
      const err = e instanceof HttpError ? e : sheetsFailure(e);
      return json(err.status, err.body, cors);
    }
  };
}

