import { API_ENDPOINTS } from "@/lib/api";
import { downloadFile } from "@/lib/download";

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

export interface AccountPayload {
  companyId: string;
  name: string;
  cityVillage?: string;
  panNo?: string;
  accountGroupId: string;
  openingBalance?: number;
  openingBalanceType?: "Dr" | "Cr";
  isActive?: boolean;
}

export const accountService = {
  // Tally-format PDF of this ledger account's statement (see tallyPdf.js).
  exportStatement: async (id: string, dateFrom?: string, dateTo?: string, filename = "Account_Statement.pdf") => {
    const p = new URLSearchParams();
    if (dateFrom) p.set("dateFrom", dateFrom);
    if (dateTo) p.set("dateTo", dateTo);
    const q = p.toString();
    return downloadFile(`${API_ENDPOINTS.ACCOUNTS}/${id}/statement/export${q ? `?${q}` : ""}`, filename);
  },

  getAccounts: (companyId: string, page = 1, limit = 10, search = "") => {
    return request(`${API_ENDPOINTS.ACCOUNTS}?companyId=${companyId}&page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`);
  },
  getAccountById: (id: string) => {
    return request(`${API_ENDPOINTS.ACCOUNTS}/${id}`);
  },
  getAccountStatement: async (id: string, dateFrom?: string, dateTo?: string) => {
    let url = `${API_ENDPOINTS.ACCOUNTS}/${id}/statement`;
    const params = new URLSearchParams();
    if (dateFrom) params.append("dateFrom", dateFrom);
    if (dateTo) params.append("dateTo", dateTo);
    if (params.toString()) {
      url += `?${params.toString()}`;
    }
    return request(url);
  },
  createAccount: (payload: AccountPayload) => {
    return request(API_ENDPOINTS.ACCOUNTS, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateAccount: (id: string, payload: Partial<AccountPayload>) => {
    return request(`${API_ENDPOINTS.ACCOUNTS}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteAccount: (id: string) => {
    return request(`${API_ENDPOINTS.ACCOUNTS}/${id}`, {
      method: "DELETE",
    });
  },
};
