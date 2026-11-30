/**
 * Sign-in. Google Identity Services proves who you are once; the Worker then issues its
 * own pass (about 90 days, renewed while the app is used), kept in localStorage so the
 * home-screen app stays signed in. If the Worker can't issue one, the Google ID token
 * (about an hour) is used as before, in memory and sessionStorage only. Either is sent
 * in the Authorization header; the Worker, not this code, decides whether it is valid.
 */
import { ApiError, api } from "./api.ts";
import { DEV_TOKEN, GOOGLE_CLIENT_ID } from "./config.ts";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: Record<string, unknown>): void;
          renderButton(el: HTMLElement, options: Record<string, unknown>): void;
          prompt(): void;
          disableAutoSelect(): void;
          cancel(): void;
        };
      };
    };
  }
}

/** Google ID token: about an hour, this app session only. */
const ID_KEY = "wardrobe.idToken";
/** The Worker's pass: about 90 days, survives closing the app. */
const PASS_KEY = "wardrobe.pass";
/** Renew the pass when it is older than this, so it only lapses after ~90 days unused. */
const RENEW_AFTER_MS = 24 * 3600_000;

let idToken: string | null = null;
let pass: string | null = null;
const listeners = new Set<(t: string | null) => void>();

function claims(t: string): { exp?: number; iat?: number; email?: string; name?: string; picture?: string } {
  try {
    const part = t.split(".")[1];
    if (!part) return {};
    return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return {};
  }
}

/** Expiry read from the token for UX timing only (never trusted for access decisions). */
export function tokenExpiry(t: string): number | null {
  const exp = claims(t).exp;
  return typeof exp === "number" ? exp * 1000 : null;
}

export function tokenProfile(t: string | null): { email?: string; name?: string; picture?: string } {
  return t ? claims(t) : {};
}

function usable(t: string | null): t is string {
  if (!t) return false;
  if (DEV_TOKEN && t === DEV_TOKEN) return true;
  const exp = tokenExpiry(t);
  return exp !== null && exp - 30_000 > Date.now();
}

function read(storage: () => Storage, key: string): string | null {
  try {
    const v = storage().getItem(key);
    return usable(v) ? v : null;
  } catch {
    return null;
  }
}

function write(storage: () => Storage, key: string, value: string | null) {
  try {
    if (value) storage().setItem(key, value);
    else storage().removeItem(key);
  } catch {
    /* private mode etc. — memory only */
  }
}

export function getToken(): string | null {
  if (DEV_TOKEN) return DEV_TOKEN;
  if (!usable(pass)) pass = read(() => localStorage, PASS_KEY);
  if (pass) return pass;
  if (!usable(idToken)) idToken = read(() => sessionStorage, ID_KEY);
  return idToken;
}

function notify() {
  const t = getToken();
  for (const l of listeners) l(t);
}

function storePass(t: string | null) {
  pass = t;
  write(() => localStorage, PASS_KEY, t);
}

function storeIdToken(t: string | null) {
  idToken = t;
  write(() => sessionStorage, ID_KEY, t);
}

/** Forget every credential on this device (pass null). */
export function setToken(t: null) {
  storePass(t);
  storeIdToken(t);
  notify();
}

/** After Google sign-in: swap the ID token for the Worker's pass, or keep the ID token if that's not possible. */
async function acceptGoogleCredential(credential: string) {
  try {
    const res = await api.session(credential);
    storeIdToken(null);
    storePass(res.token);
  } catch {
    // Server not set up for passes yet, offline, or not the owner: the ID token still works
    // (and the next screen explains a refusal).
    storeIdToken(credential);
  }
  notify();
}

let renewing = false;

/** Renew the pass quietly once it is a day old. A refused renewal means it was revoked or expired. */
export async function renewPassIfStale(): Promise<void> {
  const current = getToken();
  if (renewing || !current || current !== pass) return;
  const iat = claims(current).iat;
  if (typeof iat !== "number" || Date.now() - iat * 1000 < RENEW_AFTER_MS) return;
  renewing = true;
  try {
    const res = await api.session(current);
    if (pass === current) storePass(res.token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && pass === current) setToken(null);
  } finally {
    renewing = false;
  }
}

export function onTokenChange(fn: (t: string | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function signOut() {
  setToken(null);
  try {
    window.google?.accounts.id.disableAutoSelect();
  } catch {
    /* ignore */
  }
}

/** Cancel every pass on every device (including this one), then sign out here. */
export async function signOutEverywhere(): Promise<void> {
  const t = getToken();
  if (t) await api.revokeSessions(t);
  signOut();
}

let gisLoading: Promise<void> | null = null;

export function loadGis(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  gisLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisLoading = null;
      reject(new Error("Could not load Google sign-in. Check your connection."));
    };
    document.head.appendChild(s);
  });
  return gisLoading;
}

let initialized = false;

export async function renderSignInButton(el: HTMLElement): Promise<void> {
  await loadGis();
  const id = window.google!.accounts.id;
  if (!initialized) {
    id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (resp: { credential?: string }) => {
        if (resp.credential) void acceptGoogleCredential(resp.credential);
      },
      auto_select: true,
      itp_support: true,
      use_fedcm_for_prompt: true,
      cancel_on_tap_outside: false,
      context: "signin",
      ux_mode: "popup",
    });
    initialized = true;
  }
  el.innerHTML = "";
  id.renderButton(el, { type: "standard", theme: "outline", size: "large", text: "signin_with", shape: "pill", logo_alignment: "left", width: 280 });
  id.prompt();
}
