import { API_ENDPOINTS } from "@/lib/api";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export interface GstLookupResult {
  legalName: string;
  tradeName: string;
  status: string;
  address: string;
  city: string;
  pincode: string;
  stateCode: string;
}

// The real, paid-per-call business-detail lookup (Name/Address/City/Pincode)
// — a thin proxy to the backend's gstController, which is itself a thin
// proxy to gstinapi.in with the API key kept server-side. See lib/gst.ts for
// the separate, free, zero-network PAN+State derivation that always runs
// regardless of whether this is configured.
export async function lookupGstin(gstin: string): Promise<GstLookupResult> {
  const token = getToken();
  const res = await fetch(`${API_ENDPOINTS.GST_LOOKUP}/${encodeURIComponent(gstin)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data;
}

export const gstService = { lookupGstin };
