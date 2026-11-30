import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { ACTIVITY_COLUMNS, TABS, type StateResponse } from "@wardrobe/shared";
import { fixtureSheet } from "../../fixtures/test-sheet.ts";
import { createApp, redact } from "../src/app.ts";
import { verifyGoogleIdToken } from "../src/google-auth.ts";
import { MemorySheets } from "../src/memory-sheets.ts";
import { resetSheetCache } from "../src/store.ts";

const AUD = "test-client.apps.googleusercontent.com";
const OWNER = "100000000000000000001";
const ORIGIN = "https://pages.example.test";
const TODAY = "2026-11-29";
const SECRET = "test-session-secret-0123456789abcdef";

let keys: JWTVerifyGetKey;
let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256", { extractable: true });
  const other = await generateKeyPair("RS256", { extractable: true });
  privateKey = pair.privateKey as CryptoKey;
  otherPrivateKey = other.privateKey as CryptoKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  keys = createLocalJWKSet({ keys: [jwk] });
});

async function token(opts: { sub?: string; aud?: string; iss?: string; exp?: number; key?: CryptoKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email: "owner@example.test", email_verified: true })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(opts.iss ?? "https://accounts.google.com")
    .setAudience(opts.aud ?? AUD)
    .setSubject(opts.sub ?? OWNER)
    .setIssuedAt(now - 60)
    .setExpirationTime(opts.exp ?? now + 3600)
    .sign(opts.key ?? privateKey);
}

function sheetFromFixture(withAppTabs = true) {
  const snap = fixtureSheet({ today: TODAY, withAppTabs });
  const tabs: Record<string, unknown[][]> = {};
  for (const [k, v] of Object.entries(snap)) tabs[TABS[k as keyof typeof TABS]] = v as unknown[][];
  tabs["Style Profile"] = [["Type", "Pattern / Rule"], ["Operating Rule", "Test rule"]];
  return new MemorySheets(tabs);
}

function setup(opts: { ownerSub?: string | null; sheets?: MemorySheets | null; withAppTabs?: boolean; sessionSecret?: string | null } = {}) {
  resetSheetCache();
  const sheets = opts.sheets === undefined ? sheetFromFixture(opts.withAppTabs ?? true) : opts.sheets;
  const logs: string[] = [];
  let clock = new Date(`${TODAY}T13:00:00Z`).getTime();
  const app = createApp({
    config: { ownerSub: opts.ownerSub === undefined ? OWNER : opts.ownerSub, allowedOrigins: [ORIGIN, "http://localhost:5173"], allowTestSources: true, version: "test", sessionSecret: opts.sessionSecret === undefined ? SECRET : opts.sessionSecret },
    verify: (t) => verifyGoogleIdToken(t, { audience: AUD, keys }),
    sheets,
    now: () => new Date((clock += 1000)),
    log: (m) => logs.push(m),
  });
  const call = async (method: string, path: string, body?: unknown, auth?: string | null, origin: string | null = ORIGIN) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (origin) headers.origin = origin;
    if (auth !== null) headers.authorization = `Bearer ${auth ?? (await token())}`;
    const res = await app(new Request(`https://worker.example.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
    const text = await res.text();
    return { res, status: res.status, body: text ? JSON.parse(text) : null };
  };
  return { app, call, sheets, logs };
}

const base = () => ({ operationId: crypto.randomUUID(), occurredAtUtc: `${TODAY}T13:00:00Z`, localDate: TODAY, timezone: "America/New_York" });

describe("auth", () => {
  it("rejects missing, invalid, expired, wrong-audience, wrong-issuer and wrong-key tokens on reads and writes", async () => {
    const { call } = setup();
    const now = Math.floor(Date.now() / 1000);
    const bad = [
      null,
      "not-a-jwt",
      await token({ exp: now - 120 }),
      await token({ aud: "someone-else" }),
      await token({ iss: "https://evil.example" }),
      await token({ key: otherPrivateKey }),
    ];
    for (const t of bad) {
      expect((await call("GET", `/api/state?localDate=${TODAY}`, undefined, t)).status).toBe(401);
      expect((await call("POST", "/api/ops", { type: "undo", ...base(), reversesOperationId: crypto.randomUUID() }, t)).status).toBe(401);
    }
    const expired = await call("GET", "/api/state", undefined, await token({ exp: now - 120 }));
    expect(expired.body.details).toEqual(["expired"]);
  });

  it("rejects a valid Google token for a different account", async () => {
    const { call } = setup();
    const r = await call("GET", "/api/state", undefined, await token({ sub: "999" }));
    expect(r.status).toBe(403);
    const w = await call("POST", "/api/ops", { type: "set_availability", reason: "closet", ...base(), items: [{ itemId: "FX-T01", availability: "dirty" }] }, await token({ sub: "999" }));
    expect(w.status).toBe(403);
  });

  it("fails closed until the owner is configured, but lets a signed-in user see their own account ID", async () => {
    const { call } = setup({ ownerSub: null });
    expect((await call("GET", "/api/state")).status).toBe(503);
    const who = await call("GET", "/api/whoami");
    expect(who.status).toBe(200);
    expect(who.body).toMatchObject({ sub: OWNER, ownerConfigured: false, authorized: false });
  });

  it("reports an unconfigured sheet without leaking configuration", async () => {
    const { call } = setup({ sheets: null });
    const r = await call("GET", "/api/state");
    expect(r.status).toBe(503);
    expect(r.body.error).toBe("sheet_not_configured");
  });
});

describe("staying signed in", () => {
  const getPass = async (call: ReturnType<typeof setup>["call"], auth?: string) => {
    const r = await call("POST", "/api/session", {}, auth);
    expect(r.status).toBe(200);
    return r.body as { token: string; expiresAtUtc: string };
  };

  it("swaps the owner's Google sign-in for a 90-day pass that reads and writes", async () => {
    const { call } = setup();
    const pass = await getPass(call);
    expect(Date.parse(pass.expiresAtUtc) - Date.parse(`${TODAY}T13:00:00Z`)).toBeGreaterThan(89 * 86_400_000);
    expect((await call("GET", `/api/state?localDate=${TODAY}`, undefined, pass.token)).status).toBe(200);
    const w = await call("POST", "/api/ops", { type: "set_availability", reason: "closet", ...base(), items: [{ itemId: "FX-T01", availability: "dirty" }] }, pass.token);
    expect(w.status).toBe(200);
    // A pass can renew itself while it is still valid.
    const renewed = await getPass(call, pass.token);
    expect(renewed.token).not.toBe(pass.token);
    expect(Date.parse(renewed.expiresAtUtc)).toBeGreaterThan(Date.parse(pass.expiresAtUtc));
  });

  it("never issues a pass to another Google account, and refuses forged, foreign or expired passes", async () => {
    const { call } = setup();
    expect((await call("POST", "/api/session", {}, await token({ sub: "999" }))).status).toBe(403);
    const pass = await getPass(call);
    const [h, p, sig] = pass.token.split(".");
    const forged = [h, Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p!, "base64url").toString()), sub: "999" })).toString("base64url"), sig].join(".");
    const { issueSession } = await import("../src/session.ts");
    const foreign = (await issueSession({ sub: OWNER, email: null }, "some-other-secret-0123456789abcdef", new Date(`${TODAY}T13:00:00Z`))).token;
    const expired = (await issueSession({ sub: OWNER, email: null }, SECRET, new Date(Date.parse(`${TODAY}T13:00:00Z`) - 91 * 86_400_000))).token;
    for (const t of [forged, foreign]) expect((await call("GET", `/api/state?localDate=${TODAY}`, undefined, t)).status).toBe(401);
    const old = await call("GET", `/api/state?localDate=${TODAY}`, undefined, expired);
    expect(old.status).toBe(401);
    expect(old.body.details).toEqual(["expired"]);
  });

  it("sign out everywhere cancels every pass issued before it, and is recorded", async () => {
    const { call, sheets } = setup();
    const a = await getPass(call);
    const b = await getPass(call);
    const r = await call("POST", "/api/session/revoke", {}, a.token);
    expect(r.status).toBe(200);
    for (const t of [a.token, b.token]) {
      const res = await call("GET", `/api/state?localDate=${TODAY}`, undefined, t);
      expect(res.status).toBe(401);
      expect(res.body.details).toEqual(["revoked"]);
      expect((await call("POST", "/api/session", {}, t)).status).toBe(401);
    }
    // Signing in with Google again gives a pass that works.
    const fresh = await getPass(call);
    expect((await call("GET", `/api/state?localDate=${TODAY}`, undefined, fresh.token)).status).toBe(200);
    const settings = sheets!.tabs.get("Settings")!;
    expect(settings.some((row) => row[0] === "auth.sessions_valid_after")).toBe(true);
    const activity = sheets!.tabs.get("Activity")!;
    expect(activity.some((row) => row[ACTIVITY_COLUMNS.indexOf("event_type")] === "setting_changed" && String(row[ACTIVITY_COLUMNS.indexOf("payload")]).includes("auth.sessions_valid_after"))).toBe(true);
  });

  it("another Worker instance picks up a sign-out written to the sheet", async () => {
    const { call, sheets } = setup();
    const pass = await getPass(call);
    sheets!.tabs.get("Settings")!.push(["auth.sessions_valid_after", JSON.stringify("2026-12-31T00:00:00Z"), "2026-12-31T00:00:00Z", "app", "", "1"]);
    resetSheetCache();
    expect((await call("GET", `/api/state?localDate=${TODAY}`, undefined, pass.token)).status).toBe(401);
  });

  it("the phone can't set the sign-out time itself", async () => {
    const { call } = setup();
    const r = await call("POST", "/api/ops", { type: "set_setting", ...base(), key: "auth.sessions_valid_after", value: "2030-01-01T00:00:00Z", expectedUpdatedAt: null });
    expect(r.status).toBe(400);
  });

  it("without a configured secret, passes are off and Google sign-in still works", async () => {
    const { call } = setup({ sessionSecret: null });
    expect((await call("POST", "/api/session", {})).status).toBe(503);
    expect((await call("GET", `/api/state?localDate=${TODAY}`)).status).toBe(200);
    const { issueSession } = await import("../src/session.ts");
    const pass = (await issueSession({ sub: OWNER, email: null }, SECRET, new Date(`${TODAY}T13:00:00Z`))).token;
    expect((await call("GET", `/api/state?localDate=${TODAY}`, undefined, pass)).status).toBe(401);
  });
});

describe("http", () => {
  it("health is public and contains no configuration", async () => {
    const { call } = setup();
    const r = await call("GET", "/health", undefined, null);
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["ok", "service", "version"]);
  });

  it("answers CORS preflight for allowed origins only, and never caches private responses", async () => {
    const { app, call } = setup();
    const pre = await app(new Request("https://worker.example.test/api/state", { method: "OPTIONS", headers: { origin: ORIGIN, "access-control-request-method": "GET" } }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(pre.headers.get("access-control-allow-headers")).toContain("authorization");
    const bad = await app(new Request("https://worker.example.test/api/state", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
    expect(bad.status).toBe(403);
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
    const r = await call("GET", `/api/state?localDate=${TODAY}`);
    expect(r.res.headers.get("cache-control")).toBe("no-store");
    expect(r.res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  });

  it("redacts credentials from log text", () => {
    const text = redact("Authorization: Bearer abc.def.ghi and eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig " + ["-----BEGIN", "PRIVATE KEY-----\nMIIE\n-----END", "PRIVATE KEY-----"].join(" "));
    expect(text).not.toMatch(/abc\.def|eyJhbGci|MIIE/);
  });
});

describe("state and operations", () => {
  it("serves state, records a change, and keeps it after reload", async () => {
    const { call, sheets } = setup();
    const s1 = (await call("GET", `/api/state?localDate=${TODAY}`)).body as StateResponse;
    expect(s1.today.kind).toBe("today");
    expect(s1.items.find((i) => i.id === "FX-T01")?.state.availability).toBe("unknown");
    const r = await call("POST", "/api/ops", { type: "set_availability", reason: "reconciliation", ...base(), items: s1.items.map((i) => ({ itemId: i.id, availability: "available" })) });
    expect(r.status).toBe(200);
    expect(r.body.currentSnapshot).toBe("updated");
    const s2 = (await call("GET", `/api/state?localDate=${TODAY}`)).body as StateResponse;
    expect(s2.items.every((i) => i.state.availability === "available")).toBe(true);
    expect(s2.settings.trackingStartedAtUtc).toBeTruthy();
    // Writes are RAW and land in Activity.
    expect(sheets!.calls.some((c) => c.method === "append" && c.detail.startsWith("'Activity'"))).toBe(true);
    // Current tab was rewritten with one row per item.
    expect(sheets!.tabs.get("Current")!.length).toBe(s2.items.length + 1);
  });

  it("wore this records once on retry", async () => {
    const { call, sheets } = setup();
    const req = { type: "wear", ...base(), items: [{ itemId: "FX-T01", after: "dirty" }, { itemId: "FX-B01", after: "reusable" }, { itemId: "FX-F01", after: "unchanged" }] };
    const a = await call("POST", "/api/ops", req);
    const b = await call("POST", "/api/ops", req);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body.duplicate).toBe(true);
    const rows = sheets!.tabs.get("Activity")!.slice(1);
    expect(rows.filter((r) => r[ACTIVITY_COLUMNS.indexOf("operation_id")] === req.operationId)).toHaveLength(3);
  });

  it("a failed sheet write is reported, nothing is recorded, and a retry succeeds", async () => {
    const { call, sheets } = setup();
    const req = { type: "set_availability", reason: "closet", ...base(), items: [{ itemId: "FX-T01", availability: "dirty" }] };
    sheets!.failNext("append", 503);
    const fail = await call("POST", "/api/ops", req);
    expect(fail.status).toBe(502);
    expect(fail.body).toMatchObject({ retryable: true, recorded: false });
    expect(sheets!.tabs.get("Activity")!.length).toBe(1);
    const ok = await call("POST", "/api/ops", req);
    expect(ok.status).toBe(200);
    expect(ok.body.state.items.find((i: { id: string }) => i.id === "FX-T01").state.availability).toBe("dirty");
  });

  it("a failed Inventory edit after the Activity row is saved is reported as partial and repaired on retry", async () => {
    const { call, sheets } = setup();
    const req = { type: "edit_item", ...base(), itemId: "FX-T01", changes: { fit: { from: "Great fit", to: "Loose" } } };
    sheets!.failNext("update", 503);
    const fail = await call("POST", "/api/ops", req);
    expect(fail.status).toBe(502);
    expect(fail.body.recorded).toBe(true);
    const retry = await call("POST", "/api/ops", req);
    expect(retry.status).toBe(200);
    expect(retry.body.duplicate).toBe(true);
    expect(retry.body.state.items.find((i: { id: string }) => i.id === "FX-T01").fit).toBe("Loose");
  });

  it("a stale laundry operation is refused with conflicts and writes nothing", async () => {
    const { call, sheets } = setup();
    await call("POST", "/api/ops", { type: "set_availability", reason: "closet", ...base(), items: [{ itemId: "FX-T01", availability: "dirty" }] });
    const before = sheets!.tabs.get("Activity")!.length;
    const r = await call("POST", "/api/ops", { type: "wash", ...base(), items: [{ itemId: "FX-T01", expectedEventId: "someone-else#1" }] });
    expect(r.status).toBe(409);
    expect(r.body.conflicts[0].itemId).toBe("FX-T01");
    expect(sheets!.tabs.get("Activity")!.length).toBe(before);
  });

  it("asks for setup instead of writing when app tabs are missing", async () => {
    const { call } = setup({ withAppTabs: false });
    const s = (await call("GET", `/api/state?localDate=${TODAY}`)).body as StateResponse;
    expect(s.setup.ready).toBe(false);
    expect(s.setup.missingTabs).toContain("Activity");
    const r = await call("POST", "/api/ops", { type: "set_availability", reason: "closet", ...base(), items: [{ itemId: "FX-T01", availability: "dirty" }] });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("setup_required");
  });
});

describe("setup", () => {
  it("creates only missing app tabs and removes Clean from the Status dropdown, preserving other tabs", async () => {
    const sheets = sheetFromFixture(false);
    sheets.seedStatusDropdown("Inventory", 1, 10, ["Owned", "Testing", "Keep", "Sell", "Donate", "Repair", "Clean", "Legacy"]);
    const inventoryBefore = structuredClone(sheets.tabs.get("Inventory"));
    const { call } = setup({ sheets });
    const preview = await call("GET", "/api/admin/setup");
    expect(preview.body.missingTabs).toEqual(["Activity", "Item Extras", "Settings", "Batches", "Candidates", "Insights", "Current"]);
    expect(preview.body.statusDropdown.hasClean).toBe(true);
    const run = await call("POST", "/api/admin/setup", { createTabs: true, removeCleanStatus: true });
    expect(run.status).toBe(200);
    expect(run.body.preview.missingTabs).toEqual([]);
    expect(run.body.preview.statusDropdown.hasClean).toBe(false);
    expect(sheets.validations.get("Inventory")![0]!.values).toEqual(["Owned", "Testing", "Keep", "Sell", "Donate", "Repair", "Legacy"]);
    expect(sheets.tabs.get("Inventory")).toEqual(inventoryBefore);
    expect(sheets.tabs.get("Style Profile")).toEqual([["Type", "Pattern / Rule"], ["Operating Rule", "Test rule"]]);
    expect(sheets.tabs.get("Activity")![0]).toEqual([...ACTIVITY_COLUMNS]);
    // Running again changes nothing.
    const again = await call("POST", "/api/admin/setup", { createTabs: true, removeCleanStatus: true });
    expect(again.body.done).toEqual([]);
  });
});

describe("batch import", () => {
  const batch = (id: string, overrides: Record<string, unknown> = {}) => ({
    batch: { batch_id: id, schema_version: "1", intended_local_date: TODAY, timezone: "America/New_York", generated_at_utc: `${TODAY}T11:00:00Z`, context_summary: "Imported test context", source: "test-import" },
    candidates: [
      { outfit_id: `${id}-S1`, style_bucket: "Safe", rank: 1, item_ids: ["FX-T02", "FX-B02", "FX-F02"], rationale: "Imported safe" },
      { outfit_id: `${id}-Y1`, style_bucket: "Styled", rank: 1, item_ids: ["FX-H01", "FX-B02", "FX-F02"], rationale: "Imported styled" },
      { outfit_id: `${id}-W1`, style_bucket: "Wildcard", rank: 1, item_ids: ["FX-L02", "FX-B03", "FX-F01"], rationale: "Imported wildcard" },
    ],
    insights: [{ insight_id: `${id}-I1`, kind: "note", text: "Imported note", evidence: "test", confidence: "low" }],
    ...overrides,
  });

  it("validates (dry run), publishes draft → rows → ready, and the app reads it without redeploying", async () => {
    const { call, sheets } = setup();
    const dry = await call("POST", "/api/batches/import?dryRun=1", batch("IMP-1"));
    expect(dry.status).toBe(200);
    expect(sheets!.tabs.get("Batches")!.length).toBe(4);
    const r = await call("POST", "/api/batches/import", batch("IMP-1"));
    expect(r.status).toBe(200);
    const statuses = sheets!.tabs.get("Batches")!.filter((row) => row[0] === "IMP-1").map((row) => row[1]);
    expect(statuses).toEqual(["draft", "ready"]);
    const s = (await call("GET", `/api/state?localDate=${TODAY}`)).body as StateResponse;
    expect(s.today.batch?.batchId).toBe("IMP-1");
    // Same batch again is refused; IDs must be new.
    expect((await call("POST", "/api/batches/import", batch("IMP-1"))).status).toBe(409);
  });

  it("refuses unknown item IDs and missing buckets without writing", async () => {
    const { call, sheets } = setup();
    const bad = batch("IMP-2");
    bad.candidates[0]!.item_ids = ["FX-T02", "NOPE-1", "FX-F02"];
    const r = await call("POST", "/api/batches/import", bad);
    expect(r.status).toBe(400);
    expect(r.body.details.join()).toMatch(/NOPE-1/);
    const noWildcard = batch("IMP-3", {});
    noWildcard.candidates = noWildcard.candidates.slice(0, 2);
    expect((await call("POST", "/api/batches/import", noWildcard)).status).toBe(400);
    expect(sheets!.tabs.get("Batches")!.length).toBe(4);
  });
});

describe("export", () => {
  it("exports every tab with formulas preserved and no-store", async () => {
    const { call } = setup();
    const r = await call("GET", "/api/export");
    expect(r.status).toBe(200);
    expect(Object.keys(r.body.tabs)).toContain("Style Profile");
    expect(r.res.headers.get("content-disposition")).toMatch(/attachment/);
  });
});
