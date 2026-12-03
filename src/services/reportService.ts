import { API_ENDPOINTS } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { toast } from "@/lib/toast";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request<T = any>(url: string, options: RequestInit = {}): Promise<T> {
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

function qs(params: Record<string, string | number | undefined>) {
  const parts: string[] = [];
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === "") return;
    parts.push(`${key}=${encodeURIComponent(String(value))}`);
  });
  return parts.join("&");
}

export interface ReportFilters {
  companyId: string;
  page?: number;
  limit?: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  itemId?: string;
  godownId?: string;
  customerId?: string;
  supplierId?: string;
  condition?: string;
  paymentStatus?: string;
  entryType?: string;
  partyType?: string;
  showRetailerMrpMargin?: boolean;
  showWholesalerMrpMargin?: boolean;
  showDistributorMrpMargin?: boolean;
}

export const reportService = {
  getItemReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/items?${qs(f as any)}`),
  getCustomerReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/customers?${qs(f as any)}`),
  getSupplierReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/suppliers?${qs(f as any)}`),
  getPurchaseReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/purchases?${qs(f as any)}`),
  getSaleReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/sales?${qs(f as any)}`),
  getPurchaseReturnReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/purchase-returns?${qs(f as any)}`),
  getSaleReturnReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/sale-returns?${qs(f as any)}`),
  getFullStockReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/full-stock?${qs(f as any)}`),
  getPriceListReport: (f: ReportFilters) =>
    request(`${API_ENDPOINTS.REPORTS}/price-list?${qs(f as any)}`),
  getCustomerLedger: (customerId: string, companyId: string, dateFrom = "", dateTo = "", entryType = "all") =>
    request(`${API_ENDPOINTS.REPORTS}/customer-ledger/${customerId}?${qs({ companyId, dateFrom, dateTo, entryType })}`),
  getSupplierLedger: (supplierId: string, companyId: string, dateFrom = "", dateTo = "", entryType = "all") =>
    request(`${API_ENDPOINTS.REPORTS}/supplier-ledger/${supplierId}?${qs({ companyId, dateFrom, dateTo, entryType })}`),

  // Fetched as a blob and saved via a throwaway <a download> instead of a
  // plain window.open() navigation — window.open() is what used to make the
  // whole page appear to refresh (a blocked/hijacked popup can fall back to
  // navigating the current tab). See lib/download.ts.
  //
  // `format` is optional and defaults to "excel" so every pre-existing
  // two-argument caller keeps working unchanged. `format=pdf` is only ever
  // appended when PDF is explicitly asked for — omitting the param is what
  // the backend reads as "give me the .xlsx", exactly as before.
  exportReport: async (resource: string, f: ReportFilters, format: "excel" | "pdf" = "excel") => {
    try {
      const query = qs({ ...(f as any), ...(format === "pdf" ? { format: "pdf" } : {}) });
      await downloadFile(
        `${API_ENDPOINTS.REPORTS}/${resource}/export?${query}`,
        `${resource}.${format === "pdf" ? "pdf" : "xlsx"}`
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to export");
    }
  },
  exportCustomerLedger: async (customerId: string, companyId: string, dateFrom = "", dateTo = "", format: "excel" | "pdf" = "excel", entryType = "all") => {
    try {
      await downloadFile(`${API_ENDPOINTS.REPORTS}/customer-ledger/${customerId}/export?${qs({ companyId, dateFrom, dateTo, format, entryType })}`, `customer-ledger.${format === "excel" ? "xlsx" : "pdf"}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to export");
    }
  },
  exportSupplierLedger: async (supplierId: string, companyId: string, dateFrom = "", dateTo = "", format: "excel" | "pdf" = "excel", entryType = "all") => {
    try {
      await downloadFile(`${API_ENDPOINTS.REPORTS}/supplier-ledger/${supplierId}/export?${qs({ companyId, dateFrom, dateTo, format, entryType })}`, `supplier-ledger.${format === "excel" ? "xlsx" : "pdf"}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to export");
    }
  },
};
