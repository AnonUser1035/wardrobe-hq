/** Public build-time configuration. Nothing here is secret. */
export const API_BASE: string = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
/** Only defined by the local mock/e2e build mode; empty in production builds. */
export const DEV_TOKEN: string = import.meta.env.VITE_DEV_TOKEN ?? "";
export const APP_VERSION = "0.1.0";
