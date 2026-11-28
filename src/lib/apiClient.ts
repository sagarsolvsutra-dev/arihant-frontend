// API Client - Provides typed methods using fetch + API_ENDPOINTS
import { toast } from "@/lib/toast";
import { API_ENDPOINTS } from "./api";
import { isReadOnly } from "./accessMode";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request<T = any>(
  url: string,
  options: RequestInit = {},
  showErrorToast: boolean = true
): Promise<T> {
  // Refused here rather than per page: this is the single funnel every write goes through.
  // Renewing the subscription and fixing your own login must keep working while the app is
  // otherwise read-only - the same allowlist the backend guard enforces.
  const method = (options.method || "GET").toUpperCase();
  const WRITE = ["POST", "PUT", "PATCH", "DELETE"];
  const ALLOWED = ["/subscription", "/auth"];
  if (WRITE.includes(method) && isReadOnly() && !ALLOWED.some((p) => url.includes(p))) {
    const msg = "Your subscription has expired. The app is read-only until you renew.";
    if (showErrorToast) toast.error(msg);
    throw new Error(msg);
  }

  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401) {
    // Token expired or invalid - clear and redirect
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("selectedCompanyId");
      window.dispatchEvent(new Event("auth-state-change"));
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    throw new Error("Session expired. Please login again.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message = data.message || `HTTP ${res.status}`;
    if (showErrorToast) {
      toast.error(message);
    }
    throw new Error(message);
  }
  return data;
}

export const api = {
  // Auth
  login: (payload: { email: string; password: string }) =>
    request(API_ENDPOINTS.LOGIN, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  register: (payload: any) =>
    request(API_ENDPOINTS.REGISTER, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: () => request(API_ENDPOINTS.ME, {}, false),
  logout: () => request(API_ENDPOINTS.LOGOUT, { method: "POST" }, false),

  // Self-service account maintenance. Separate from the super-admin user
  // endpoints: these are scoped to the caller's own row server-side and cannot
  // set role, company or isActive.
  forgotPassword: (email: string) =>
    request(API_ENDPOINTS.FORGOT_PASSWORD, {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { email: string; otp: string; newPassword: string }) =>
    request(API_ENDPOINTS.RESET_PASSWORD, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProfile: (payload: { name?: string; email?: string; phone?: string }) =>
    request(API_ENDPOINTS.PROFILE, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updatePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request(API_ENDPOINTS.UPDATE_PASSWORD, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Companies
  getCompanies: () => request(API_ENDPOINTS.COMPANIES, {}, false),
  createCompany: (payload: any) =>
    request(API_ENDPOINTS.CREATE_COMPANY, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCompany: (id: string, payload: any) =>
    request(`${API_ENDPOINTS.COMPANIES}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCompany: (id: string) =>
    request(`${API_ENDPOINTS.COMPANIES}/${id}`, {
      method: "DELETE",
    }),
  restoreCompany: (id: string) =>
    request(`${API_ENDPOINTS.COMPANIES}/${id}/restore`, {
      method: "PATCH",
    }),
  getInactiveCompanies: () =>
    request(`${API_ENDPOINTS.COMPANIES}?includeInactive=true`, {}, false),

  // Users
  getUsers: () => request(API_ENDPOINTS.USERS, {}, false),
  createUser: (payload: any) =>
    request(API_ENDPOINTS.USERS, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export default api;