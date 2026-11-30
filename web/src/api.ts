import type { ApiErrorBody, BatchImport, OperationRequest, OperationResponse, StateResponse } from "@wardrobe/shared";
import { API_BASE } from "./config.ts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody | null,
    readonly network = false,
  ) {
    super(body?.message ?? (network ? "Can't reach the server. Check your connection." : `Request failed (${status}).`));
  }
  get code(): string {
    return this.network ? "network" : (this.body?.error ?? `http_${this.status}`);
  }
}

async function request<T>(path: string, token: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? "GET",
      headers: { authorization: `Bearer ${token}`, ...(init.body !== undefined ? { "content-type": "application/json" } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      credentials: "omit",
      mode: "cors",
    });
  } catch {
    throw new ApiError(0, null, true);
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) throw new ApiError(res.status, (json as ApiErrorBody) ?? null);
  return json as T;
}

export const api = {
  state: (token: string, localDate: string) => request<StateResponse>(`/api/state?localDate=${encodeURIComponent(localDate)}`, token),
  op: (token: string, op: OperationRequest, localDate: string) =>
    request<OperationResponse>(`/api/ops?localDate=${encodeURIComponent(localDate)}`, token, { method: "POST", body: op }),
  /** Swap a Google ID token for the Worker's 90-day pass, or renew a pass. */
  session: (token: string) => request<{ token: string; expiresAtUtc: string }>("/api/session", token, { method: "POST", body: {} }),
  /** Sign out everywhere: every pass issued until now stops working. */
  revokeSessions: (token: string) => request<{ ok: boolean }>("/api/session/revoke", token, { method: "POST", body: {} }),
  whoami: (token: string) => request<{ sub: string; email: string | null; ownerConfigured: boolean; authorized: boolean }>("/api/whoami", token),
  importBatch: (token: string, batch: BatchImport | unknown, dryRun: boolean) =>
    request<{ ok: boolean; batchId: string; candidates: number; insights: number; dryRun: boolean }>(`/api/batches/import${dryRun ? "?dryRun=1" : ""}`, token, { method: "POST", body: batch }),
  exportAll: (token: string) => request<unknown>("/api/export", token),
  setupPreview: (token: string) => request<SetupPreview>("/api/admin/setup", token),
  runSetup: (token: string, body: { createTabs: boolean; removeCleanStatus: boolean }) =>
    request<{ done: string[]; preview: SetupPreview }>("/api/admin/setup", token, { method: "POST", body }),
  rebuildCurrent: (token: string) => request<{ ok: boolean }>("/api/admin/rebuild-current", token, { method: "POST", body: {} }),
};

export interface SetupPreview {
  missingTabs: string[];
  headerProblems: string[];
  inventoryMissingHeaders: string[];
  statusDropdown: { hasClean: boolean; rows: { from: number; to: number; values: string[] }[] } | null;
}
