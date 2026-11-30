import { SignJWT, decodeProtectedHeader, errors, jwtVerify } from "jose";
import { AuthError, type VerifiedIdentity } from "./google-auth.ts";

/**
 * The Worker's own sign-in pass, so the phone doesn't need Google every hour.
 * It is issued only to the owner, after a Google ID token proves who they are,
 * signed with SESSION_SECRET (HS256), and renewed while the app is in use.
 * "Sign out everywhere" sets auth.sessions_valid_after in the sheet's Settings tab;
 * passes issued before that moment stop working.
 */
export const SESSION_DAYS = 90;
const ISSUER = "wardrobe-hq";
const AUDIENCE = "wardrobe-hq/session";
/** Shorter secrets are treated as not configured. */
export const MIN_SECRET_LENGTH = 32;

export interface SessionIdentity extends VerifiedIdentity {
  /** Seconds since the epoch. */
  issuedAt: number;
}

const keyOf = (secret: string) => new TextEncoder().encode(secret);

/** Google ID tokens are RS256; the Worker's passes are HS256. Garbage is neither. */
export function isSessionToken(token: string): boolean {
  try {
    return decodeProtectedHeader(token).alg === "HS256";
  } catch {
    return false;
  }
}

export async function issueSession(identity: VerifiedIdentity, secret: string, now: Date): Promise<{ token: string; expiresAtUtc: string }> {
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + SESSION_DAYS * 86_400;
  const token = await new SignJWT(identity.email ? { email: identity.email } : {})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(identity.sub)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .setJti(crypto.randomUUID())
    .sign(keyOf(secret));
  return { token, expiresAtUtc: new Date(exp * 1000).toISOString() };
}

export async function verifySession(token: string, secret: string, now: Date): Promise<SessionIdentity> {
  if (!token) throw new AuthError("missing");
  try {
    const { payload } = await jwtVerify(token, keyOf(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      currentDate: now,
      clockTolerance: 30,
      requiredClaims: ["sub", "exp", "iat"],
    });
    if (typeof payload.sub !== "string" || !payload.sub || typeof payload.iat !== "number") throw new AuthError("invalid");
    return { sub: payload.sub, email: typeof payload.email === "string" ? payload.email : null, issuedAt: payload.iat };
  } catch (e) {
    if (e instanceof AuthError) throw e;
    if (e instanceof errors.JWTExpired) throw new AuthError("expired");
    throw new AuthError("invalid");
  }
}
