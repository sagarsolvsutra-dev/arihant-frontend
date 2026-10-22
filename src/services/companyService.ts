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

export const companyService = {
  getCompanies: () => {
    return request(API_ENDPOINTS.COMPANIES);
  },
  createCompany: (payload: any) => {
    return request(API_ENDPOINTS.CREATE_COMPANY, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateCompany: (id: string, payload: any) => {
    return request(`${API_ENDPOINTS.COMPANIES}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteCompany: (id: string) => {
    return request(`${API_ENDPOINTS.COMPANIES}/${id}`, {
      method: "DELETE",
    });
  },
  // Self-service edit of the caller's OWN company only — the backend resolves the
  // company from req.user.companyId and ignores any id sent, and accepts only the
  // letterhead / tax-invoice fields below (never name/code/isActive, which stay a
  // super-admin action via updateCompany above). Sending "" genuinely clears a
  // field, so the caller must send every field it manages, not just the filled ones.
  // defaultBankAccountId is the one exception: it is an ObjectId ref, so it must be
  // cleared with null — "" fails Mongoose's cast and 500s.
  updateMyCompany: (payload: {
    address?: string;
    phone?: string;
    email?: string;
    gstNo?: string;
    panNo?: string;
    // Printed tax-invoice letterhead / footer.
    state?: string;
    mobile2?: string;
    jurisdiction?: string;
    chequeReturnCharges?: number;
    defaultBankAccountId?: string | null;
  }) => {
    return request(`${API_ENDPOINTS.COMPANIES}/my-company`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
};
