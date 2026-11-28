/**
 * The small slice of HTTP the subscription files need from THIS app's own backend.
 *
 * Arihant's `api` object (lib/apiClient.ts) is a named-method client — `api.login()`,
 * `api.me()` — with no generic get/put/delete, so the ported subscription files have nothing to
 * call. Rather than widen that object with four more one-off methods, or rewrite the ported
 * files away from the shape their siblings in the other projects use, this provides exactly the
 * two names they expect.
 *
 * Keeping the ported files near-identical across projects is deliberate: they are maintained as
 * one piece of work, and a file that has drifted locally is one nobody remembers to update.
 *
 * NOTE: this talks to Arihant's own API. SolvSutra is a different host with a different auth
 * scheme and is reached directly from subscriptionApi.ts — do not route those calls through here.
 */
import { API_BASE_URL } from "./api";

export const endPointApi = {
  subscriptionStatus: `${API_BASE_URL}/subscription-status`,
  subscriptionStatusRefresh: `${API_BASE_URL}/subscription-status/refresh`,
  subscriptionConfig: `${API_BASE_URL}/subscription-config`,

  // Outbound mail (SMTP) for this install. Super-admin only on the server.
  mailConfig: `${API_BASE_URL}/mail-config`,
  mailConfigPassword: `${API_BASE_URL}/mail-config/password`,
  mailConfigTest: `${API_BASE_URL}/mail-config/test`,
};

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function send<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error((data as any)?.message || `HTTP ${res.status}`);
  return data as T;
}

/**
 * Deliberately does NOT redirect to /login on a 401, unlike lib/apiClient.
 *
 * These calls run from a background poller on every page. A transient 401 there would bounce
 * someone out of a half-filled voucher, which is a far worse outcome than a subscription banner
 * being briefly wrong — and the status endpoint is open anyway, so a 401 here means something
 * unrelated has gone wrong.
 */
const apiService = {
  get<T>(url: string, params?: Record<string, any>): Promise<T> {
    const qs = params
      ? "?" + new URLSearchParams(params as Record<string, string>).toString()
      : "";
    return send<T>(url + qs);
  },
  post<T>(url: string, body?: unknown): Promise<T> {
    return send<T>(url, { method: "POST", body: body ? JSON.stringify(body) : undefined });
  },
  put<T>(url: string, body?: unknown): Promise<T> {
    return send<T>(url, { method: "PUT", body: body ? JSON.stringify(body) : undefined });
  },
  delete<T>(url: string): Promise<T> {
    return send<T>(url, { method: "DELETE" });
  },
};

export default apiService;

/** SolvSutra connection + write-lock status, served by this app's own backend. */
export const subscriptionStatusService = {
  get: (force = false) =>
    apiService.get<{ success: boolean; data: any }>(
      endPointApi.subscriptionStatus,
      force ? { refresh: "true" } : undefined
    ),

  refresh: () =>
    apiService.post<{ success: boolean; data: any }>(endPointApi.subscriptionStatusRefresh),

  getConfig: () => apiService.get<{ success: boolean; data: any }>(endPointApi.subscriptionConfig),

  saveConfig: (payload: { apiKey: string; apiSecret?: string; projectId: string; apiUrl?: string }) =>
    apiService.put<{ success: boolean; message: string; data: any; access: any }>(
      endPointApi.subscriptionConfig,
      payload
    ),

  removeConfig: () =>
    apiService.delete<{ success: boolean; message: string }>(endPointApi.subscriptionConfig),
};
