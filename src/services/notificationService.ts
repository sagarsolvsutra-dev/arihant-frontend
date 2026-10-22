import { API_ENDPOINTS } from "@/lib/api";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers, cache: "no-store" });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data;
}

export type NotificationSeverity = "danger" | "warning" | "info";

export interface NotificationItem {
  id: string;
  title: string;
  subtitle: string;
  /** Frontend route that opens the underlying record. */
  href: string;
}

export interface NotificationGroup {
  type: "lowStock" | "overdueCustomers" | "bankBalances";
  label: string;
  severity: NotificationSeverity;
  /** Real number of matching records — `items` is capped at 5 per group. */
  total: number;
  items: NotificationItem[];
}

export interface NotificationsResponse {
  /** Total items across all groups. 0 (with `groups: []`) when nothing to report. */
  count: number;
  groups: NotificationGroup[];
}

// No params needed — the backend scopes to the caller's own company from the
// JWT via scopeCompany, same as dashboardService (see notificationController).
export const notificationService = {
  getNotifications: (): Promise<NotificationsResponse> =>
    request(API_ENDPOINTS.NOTIFICATIONS),
};
