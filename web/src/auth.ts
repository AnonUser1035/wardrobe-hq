/**
 * Google Identity Services sign-in. The ID token lives in memory and sessionStorage only
 * (it expires within about an hour) and is sent to the Worker in the Authorization header.
 * The Worker, not this code, decides whether it is valid.
 */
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

const KEY = "wardrobe.idToken";
let token: string | null = null;
const listeners = new Set<(t: string | null) => void>();

/** Expiry read from the token for UX timing only (never trusted for access decisions). */
export function tokenExpiry(t: string): number | null {
  try {
    const part = t.split(".")[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return typeof json.exp === "number" ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function tokenProfile(t: string | null): { email?: string; name?: string; picture?: string } {
  if (!t) return {};
  try {
    const part = t.split(".")[1]!;
    return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return {};
  }
}

function usable(t: string | null): t is string {
  if (!t) return false;
  if (DEV_TOKEN && t === DEV_TOKEN) return true;
  const exp = tokenExpiry(t);
  return exp !== null && exp - 30_000 > Date.now();
}

export function getToken(): string | null {
  if (DEV_TOKEN) return DEV_TOKEN;
  if (!usable(token)) {
    try {
      const stored = sessionStorage.getItem(KEY);
      token = usable(stored) ? stored : null;
    } catch {
      token = null;
    }
  }
  return usable(token) ? token : null;
}

export function setToken(t: string | null) {
  token = t;
  try {
    if (t) sessionStorage.setItem(KEY, t);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode etc. — memory only */
  }
  for (const l of listeners) l(t);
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
        if (resp.credential) setToken(resp.credential);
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
