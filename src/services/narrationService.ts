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

export const narrationService = {
  getNarrations: (companyId: string, page = 1, limit = 10, search = "") => {
    return request(`${API_ENDPOINTS.NARRATIONS}?companyId=${companyId}&page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`);
  },
  createNarration: (payload: { companyId: string; type: string; code: string }) => {
    return request(API_ENDPOINTS.NARRATIONS, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateNarration: (id: string, payload: { type?: string; code?: string; isActive?: boolean }) => {
    return request(`${API_ENDPOINTS.NARRATIONS}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteNarration: (id: string) => {
    return request(`${API_ENDPOINTS.NARRATIONS}/${id}`, {
      method: "DELETE",
    });
  },
};
