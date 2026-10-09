// The Indian State list (GST state-code format) — previously hand-duplicated
// verbatim across customers/add, customers/edit/[id], suppliers/add, and
// suppliers/edit/[id] (confirmed byte-identical across all 4 before this was
// extracted). Centralized here so the GSTIN auto-fill below has one real
// source of truth to look codes up against, instead of 4 copies that could
// silently drift apart.
export const INDIAN_STATE_OPTIONS = [
  { value: "Jammu and Kashmir 01", label: "Jammu and Kashmir 01" },
  { value: "Himachal Pradesh 02", label: "Himachal Pradesh 02" },
  { value: "Punjab 03", label: "Punjab 03" },
  { value: "Chandigarh 04", label: "Chandigarh 04" },
  { value: "Uttarakhand 05", label: "Uttarakhand 05" },
  { value: "Haryana 06", label: "Haryana 06" },
  { value: "Delhi 07", label: "Delhi 07" },
  { value: "Rajasthan 08", label: "Rajasthan 08" },
  { value: "Uttar Pradesh 09", label: "Uttar Pradesh 09" },
  { value: "Bihar 10", label: "Bihar 10" },
  { value: "Sikkim 11", label: "Sikkim 11" },
  { value: "Arunachal Pradesh 12", label: "Arunachal Pradesh 12" },
  { value: "Nagaland 13", label: "Nagaland 13" },
  { value: "Manipur 14", label: "Manipur 14" },
  { value: "Mizoram 15", label: "Mizoram 15" },
  { value: "Tripura 16", label: "Tripura 16" },
  { value: "Meghalaya 17", label: "Meghalaya 17" },
  { value: "Assam 18", label: "Assam 18" },
  { value: "West Bengal 19", label: "West Bengal 19" },
  { value: "Jharkhand 20", label: "Jharkhand 20" },
  { value: "Odisha 21", label: "Odisha 21" },
  { value: "Chhattisgarh 22", label: "Chhattisgarh 22" },
  { value: "Madhya Pradesh 23", label: "Madhya Pradesh 23" },
  { value: "Gujarat 24", label: "Gujarat 24" },
  { value: "Daman and Diu 25", label: "Daman and Diu 25" },
  { value: "Dadra and Nagar Haveli 26", label: "Dadra and Nagar Haveli 26" },
  { value: "Maharashtra 27", label: "Maharashtra 27" },
  { value: "Andhra Pradesh (Old) 28", label: "Andhra Pradesh (Old) 28" },
  { value: "Karnataka 29", label: "Karnataka 29" },
  { value: "Goa 30", label: "Goa 30" },
  { value: "Lakshadweep 31", label: "Lakshadweep 31" },
  { value: "Kerala 32", label: "Kerala 32" },
  { value: "Tamil Nadu 33", label: "Tamil Nadu 33" },
  { value: "Puducherry 34", label: "Puducherry 34" },
  { value: "Andaman and Nicobar Islands 35", label: "Andaman and Nicobar Islands 35" },
  { value: "Telangana 36", label: "Telangana 36" },
  { value: "Andhra Pradesh (New) 37", label: "Andhra Pradesh (New) 37" },
  { value: "Ladakh 38", label: "Ladakh 38" },
  { value: "Other Territory 97", label: "Other Territory 97" },
];

// GST state code (the GSTIN's own first 2 digits) → this app's State dropdown
// value, e.g. "24" → "Gujarat 24". Derived from INDIAN_STATE_OPTIONS itself
// (reading the trailing 2-digit code off each option's own value) rather than
// hand-typed a second time, so the two can never drift apart.
export const GST_STATE_CODE_TO_VALUE: Record<string, string> = Object.fromEntries(
  INDIAN_STATE_OPTIONS.map((opt) => [opt.value.slice(-2), opt.value])
);

const PAN_SHAPE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

// The full 15-character GSTIN shape — same pattern the Add/Edit pages'
// handleSave already validates against, shared here so the "is this a
// complete, well-formed GSTIN worth spending a paid lookup credit on" check
// (used on blur, before calling gstService.lookupGstin) can't drift from it.
export const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;

export interface GstAutoFill {
  pan: string | null;
  stateValue: string | null;
}

// A GSTIN's first 2 digits are always the GST state code, and characters 3-12
// are always the registered PAN — both are literally encoded in the number
// itself (see https://www.gst.gov.in, GSTIN structure), not something that
// needs an external lookup. Only Name/Address/City actually require a real
// GST-database query (a paid third-party verification API), which this app
// doesn't have — see quirk #58. This derives only the two fields that are
// genuinely free to compute from the GSTIN string alone.
//
// Returns `null` for a field whenever the input is too short or doesn't look
// like a real PAN — never a guess, so callers can safely skip auto-filling
// on a clearly-incomplete or malformed value rather than writing garbage into
// the form.
export function deriveFromGstin(gstinRaw: string): GstAutoFill {
  const gstin = (gstinRaw || "").trim().toUpperCase();
  if (gstin.length < 12) return { pan: null, stateValue: null };

  const stateCode = gstin.slice(0, 2);
  const pan = gstin.slice(2, 12);

  return {
    pan: PAN_SHAPE.test(pan) ? pan : null,
    stateValue: GST_STATE_CODE_TO_VALUE[stateCode] || null,
  };
}
