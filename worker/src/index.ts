import { createApp } from "./app.ts";
import { googleKeySet, parseServiceAccount, serviceAccountToken, verifyGoogleIdToken } from "./google-auth.ts";
import { GoogleSheetsClient } from "./sheets.ts";

export interface Env {
  /** Public OAuth client ID (configuration, not a secret). */
  GOOGLE_CLIENT_ID: string;
  /** Comma-separated exact origins, e.g. "https://www.example.com,http://localhost:5173". */
  ALLOWED_ORIGINS: string;
  /** "true" only for test deployments. */
  ALLOW_TEST_BATCHES?: string;
  /** Secret: the owner's stable Google account ID (the ID token's `sub`). */
  OWNER_GOOGLE_SUB?: string;
  /** Secret: the spreadsheet ID. */
  SPREADSHEET_ID?: string;
  /** Secret: the service account JSON key. */
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  /** Secret: random string (32+ characters) that signs the 90-day sign-in passes. Unset: Google tokens only. */
  SESSION_SECRET?: string;
}

const VERSION = "0.1.0";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const sa = parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const sheets = sa && env.SPREADSHEET_ID ? new GoogleSheetsClient(env.SPREADSHEET_ID, () => serviceAccountToken(sa)) : null;
    const app = createApp({
      config: {
        ownerSub: env.OWNER_GOOGLE_SUB?.trim() || null,
        allowedOrigins: (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
        allowTestSources: env.ALLOW_TEST_BATCHES === "true",
        version: VERSION,
        sessionSecret: env.SESSION_SECRET?.trim() || null,
      },
      verify: (token) => verifyGoogleIdToken(token, { audience: env.GOOGLE_CLIENT_ID, keys: googleKeySet() }),
      sheets,
      now: () => new Date(),
      log: (message) => console.error(message),
    });
    return app(request);
  },
} satisfies ExportedHandler<Env>;
