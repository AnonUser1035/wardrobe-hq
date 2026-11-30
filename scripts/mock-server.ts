/**
 * Local mock API: the real Worker code (createApp) over an in-memory spreadsheet seeded
 * with TEST fixture data. For local development and end-to-end tests only.
 *
 *   npm run dev:mock            # API on http://localhost:8787
 *   npm run dev -w web -- --mode mock
 *
 * Auth here accepts a single fixed test token; the deployed Worker verifies real
 * Google ID tokens and has no such bypass.
 */
import { createServer } from "node:http";
import { TABS, localDateIn } from "../shared/src/index.ts";
import { fixtureSheet } from "../fixtures/test-sheet.ts";
import { createApp } from "../worker/src/app.ts";
import { AuthError } from "../worker/src/google-auth.ts";
import { MemorySheets } from "../worker/src/memory-sheets.ts";

const PORT = Number(process.env.MOCK_PORT ?? 8787);
const TOKEN = "mock-owner-token";
const OWNER = "mock-owner";

function freshSheets() {
  const today = localDateIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const snap = fixtureSheet({ today, withAppTabs: process.env.MOCK_NO_APP_TABS !== "1" });
  const tabs: Record<string, unknown[][]> = {};
  for (const [k, v] of Object.entries(snap)) tabs[TABS[k as keyof typeof TABS]] = v as unknown[][];
  const sheets = new MemorySheets(tabs);
  sheets.seedStatusDropdown("Inventory", 1, 17, ["Owned", "Testing", "Keep", "Sell", "Donate", "Repair", "Clean", "Legacy"]);
  return sheets;
}

let sheets = freshSheets();
const app = () =>
  createApp({
    config: {
      ownerSub: OWNER,
      allowedOrigins: ["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173", "http://localhost:4173"],
      allowTestSources: true,
      version: "mock",
      sessionSecret: "mock-session-secret-for-local-tests-only",
    },
    verify: async (t) => {
      if (t !== TOKEN) throw new AuthError(t ? "invalid" : "missing");
      return { sub: OWNER, email: "owner@example.test" };
    },
    sheets,
    now: () => new Date(),
    log: (m) => console.error(m),
  });

createServer(async (req, res) => {
  const url = `http://localhost:${PORT}${req.url}`;
  // Test-only controls.
  if (req.url === "/__reset" && req.method === "POST") {
    sheets = freshSheets();
    res.writeHead(204, { "access-control-allow-origin": "*" }).end();
    return;
  }
  if (req.url?.startsWith("/__fail") && req.method === "POST") {
    const method = new URL(url).searchParams.get("method") as "append";
    sheets.failNext(method ?? "append", 503);
    res.writeHead(204, { "access-control-allow-origin": "*" }).end();
    return;
  }
  // MOCK_JITTER=1 delays saves randomly so out-of-order responses can be tested.
  if (process.env.MOCK_JITTER && req.method === "POST" && req.url?.startsWith("/api/ops")) {
    await new Promise((r) => setTimeout(r, Math.random() * 700));
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const response = await app()(new Request(url, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body }));
  res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => console.log(`Mock Wardrobe API (TEST DATA) on http://localhost:${PORT}`));
