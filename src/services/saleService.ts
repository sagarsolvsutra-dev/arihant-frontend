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

export const saleService = {
  getSales: (companyId: string, page = 1, limit = 10, search = "", dateFrom = "", dateTo = "") => {
    const dateParams = `${dateFrom ? `&dateFrom=${dateFrom}` : ""}${dateTo ? `&dateTo=${dateTo}` : ""}`;
    return request(`${API_ENDPOINTS.SALES}?companyId=${companyId}&page=${page}&limit=${limit}&search=${encodeURIComponent(search)}${dateParams}`);
  },
  getSaleById: (id: string) => {
    return request(`${API_ENDPOINTS.SALES}/${id}`);
  },
  createSale: (payload: any) => {
    return request(API_ENDPOINTS.SALES, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateSale: (id: string, payload: any) => {
    return request(`${API_ENDPOINTS.SALES}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteSale: (id: string) => {
    return request(`${API_ENDPOINTS.SALES}/${id}`, {
      method: "DELETE",
    });
  },
  // Streams the server-rendered GST tax-invoice PDF for ONE sale.
  // Goes through downloadFile() (fetch + blob + throwaway <a download>) rather
  // than window.open() on the URL — a blocked/hijacked popup makes
  // window.open() fall back to navigating the CURRENT tab, which is what caused
  // the "clicking Excel refreshes the page" bug. See lib/download.ts. The real
  // filename comes off the response's Content-Disposition; `filename` is only a
  // fallback. Throws on failure so the calling page can toast the real message.
  downloadInvoice: (id: string, filename?: string) => {
    return downloadFile(
      `${API_ENDPOINTS.SALES}/${id}/invoice`,
      filename || `Invoice_${id}.pdf`
    );
  },
};
