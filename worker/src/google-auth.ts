import { SignJWT, createRemoteJWKSet, errors, importPKCS8, jwtVerify, type JWTVerifyGetKey } from "jose";

/* ------------------------------------------------ user sign-in (ID tokens) */

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
let googleJwks: JWTVerifyGetKey | null = null;

export function googleKeySet(): JWTVerifyGetKey {
  googleJwks ??= createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), { cooldownDuration: 30_000 });
  return googleJwks;
}

export interface VerifiedIdentity {
  sub: string;
  email: string | null;
}

export class AuthError extends Error {
  constructor(readonly reason: "missing" | "expired" | "invalid") {
    super(reason);
  }
}

/**
 * Verify a Google Identity Services ID token: signature against Google's keys, issuer,
 * audience (this app's OAuth client ID), expiry, and presence of a subject.
 */
export async function verifyGoogleIdToken(token: string, opts: { audience: string; keys: JWTVerifyGetKey }): Promise<VerifiedIdentity> {
  if (!token) throw new AuthError("missing");
  if (!opts.audience) throw new AuthError("invalid");
  try {
    const { payload } = await jwtVerify(token, opts.keys, {
      issuer: GOOGLE_ISSUERS,
      audience: opts.audience,
      algorithms: ["RS256"],
      clockTolerance: 30,
      requiredClaims: ["sub", "exp", "iat"],
    });
    if (typeof payload.sub !== "string" || payload.sub.length === 0) throw new AuthError("invalid");
    const email = typeof payload.email === "string" && payload.email_verified === true ? payload.email : null;
    return { sub: payload.sub, email };
  } catch (e) {
    if (e instanceof AuthError) throw e;
    if (e instanceof errors.JWTExpired) throw new AuthError("expired");
    throw new AuthError("invalid");
  }
}

/* ------------------------------------- Worker -> Sheets (service account) */

export interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
}

export function parseServiceAccount(json: string | undefined): ServiceAccountKey | null {
  if (!json) return null;
  try {
    const v = JSON.parse(json) as Partial<ServiceAccountKey>;
    if (typeof v.client_email !== "string" || typeof v.private_key !== "string") return null;
    return { client_email: v.client_email, private_key: v.private_key, private_key_id: v.private_key_id, token_uri: v.token_uri };
  } catch {
    return null;
  }
}

const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const TOKEN_URI = "https://oauth2.googleapis.com/token";
let cachedToken: { email: string; token: string; expiresAt: number } | null = null;

/** OAuth access token for the service account, cached in isolate memory only. */
export async function serviceAccountToken(sa: ServiceAccountKey, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<string> {
  if (cachedToken && cachedToken.email === sa.client_email && cachedToken.expiresAt - 300_000 > now) return cachedToken.token;
  const key = await importPKCS8(sa.private_key, "RS256");
  const assertion = await new SignJWT({ scope: SHEETS_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT", ...(sa.private_key_id ? { kid: sa.private_key_id } : {}) })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(TOKEN_URI)
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(Math.floor(now / 1000) + 3600)
    .sign(key);
  const res = await fetchImpl(TOKEN_URI, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`Service account token request failed (${res.status})`);
  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error("Service account token response had no access_token");
  cachedToken = { email: sa.client_email, token: body.access_token, expiresAt: now + (body.expires_in ?? 3600) * 1000 };
  return body.access_token;
}
