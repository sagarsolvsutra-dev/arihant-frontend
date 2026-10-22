"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCompany } from "@/context/CompanyContext";
import { customerService } from "@/services/customerService";
import { customerGroupService } from "@/services/customerGroupService";
import { salesmanService } from "@/services/salesmanService";
import { Save, X, Plus, Edit } from "lucide-react";
import { FormToolbar } from "@/components/ui/FormToolbar";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { toast } from "@/lib/toast";
import { INDIAN_STATE_OPTIONS, deriveFromGstin, GSTIN_SHAPE } from "@/lib/gst";
import { gstService } from "@/services/gstService";

const FieldRow = ({ label, children, required }: any) => (
  <div className="flex items-center text-sm border-b border-gray-100 last:border-0 hover:bg-gray-50/50 min-h-[44px]">
    <div className="w-40 flex-shrink-0 px-4 py-2 font-medium text-gray-700 bg-gray-50 flex items-center h-full border-r border-gray-100">
      {label}
    </div>
    <div className="flex-1 px-4 py-1.5 flex items-center gap-2">
      {children}
      {required && <span className="text-red-500 font-bold text-lg leading-none">*</span>}
    </div>
  </div>
);

export default function AddCustomerPage() {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gstLookupLoading, setGstLookupLoading] = useState(false);
  // See handleGstBlur below for how these two prevent a stale lookup response
  // from overwriting fields, and avoid re-spending a credit on an unchanged value.
  const lastSuccessfulGstLookup = useRef("");
  const gstLookupSeqRef = useRef(0);

  // Data sources for dropdowns
  const [customerGroups, setCustomerGroups] = useState<{ _id: string; name: string }[]>([]);
  const [salesmen, setSalesmen] = useState<{ _id: string; name: string }[]>([]);

  // Form State
  const [customerGroupId, setCustomerGroupId] = useState("");
  const [custActive, setCustActive] = useState(true);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [alias, setAlias] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [stateName, setStateName] = useState("");
  // Ship To (delivery) address. Blank means "ships to the same place it bills
  // to" — the printed invoice then shows ONE address block instead of separate
  // Bill To / Ship To blocks (the backend normalises the comparison, so the
  // text doesn't have to match character-for-character). `shipSameAsBilling`
  // is UI-only state and is never sent: ticked, the save sends all four
  // shipping fields as "", which genuinely CLEARS them server-side since the
  // controller applies each field on `!== undefined` (CLAUDE.md quirk #53).
  const [shipSameAsBilling, setShipSameAsBilling] = useState(true);
  const [shippingAddress, setShippingAddress] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingPincode, setShippingPincode] = useState("");
  const [shippingState, setShippingState] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [mobile, setMobile] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [panNo, setPanNo] = useState("");
  const [fssaiLicenseNumber, setFssaiLicenseNumber] = useState("");
  const [fssaiIssueDate, setFssaiIssueDate] = useState("");
  const [fssaiExpiryDate, setFssaiExpiryDate] = useState("");
  const [uniqueIdNo, setUniqueIdNo] = useState("");
  const [drugLicNo, setDrugLicNo] = useState("");
  const [customerType, setCustomerType] = useState("Retailer");
  const [balanceMethod, setBalanceMethod] = useState("Bill by bill");
  const [creditLimit, setCreditLimit] = useState("");
  const [creditDays, setCreditDays] = useState("0");
  const [salesmanId, setSalesmanId] = useState("");
  const [routeNo, setRouteNo] = useState("");

  useEffect(() => {
    if (companyId) {
      loadDropdownData();
    }
  }, [companyId]);

  async function loadDropdownData() {
    try {
      const [groupsRes, salesmenRes] = await Promise.all([
        customerGroupService.getCustomerGroups(companyId!, 1, 1000),
        salesmanService.getSalesmen(companyId!, 1, 1000)
      ]);

      setCustomerGroups(Array.isArray(groupsRes) ? groupsRes : groupsRes.data || []);
      setSalesmen(Array.isArray(salesmenRes) ? salesmenRes : salesmenRes.data || []);
    } catch (err: any) {
      console.error("Failed to load dropdown data", err);
    }
  };

  // Business-detail lookup (Name/Address/City/Pin) — the part of GSTIN
  // auto-fill that needs a real, paid, per-call API (see lib/gst.ts's
  // deriveFromGstin for the free PAN+State half, which runs on every
  // keystroke instead). Fired on blur, not on every keystroke, specifically
  // because each call costs a credit — only worth spending once the user has
  // finished typing a complete, well-formed GSTIN.
  const handleGstBlur = async () => {
    const value = gstNo.trim().toUpperCase();
    if (!GSTIN_SHAPE.test(value)) return;
    // Dedupe: don't re-spend a paid credit re-looking-up a GSTIN we already
    // have data for (e.g. tabbing out and back into an unchanged field).
    if (lastSuccessfulGstLookup.current === value) return;
    // Stale-response guard: if the user edits the field again before this
    // request resolves, a LATER call bumps the sequence number — when an
    // OLDER request's response arrives afterward, it's dropped instead of
    // overwriting fields with data for a GSTIN no longer even in the input.
    const mySeq = ++gstLookupSeqRef.current;
    setGstLookupLoading(true);
    try {
      const result = await gstService.lookupGstin(value);
      if (gstLookupSeqRef.current !== mySeq) return;
      lastSuccessfulGstLookup.current = value;
      if (!name.trim()) setName(result.legalName || result.tradeName || "");
      if (!address.trim()) setAddress(result.address || "");
      if (!city.trim()) setCity(result.city || "");
      if (!pincode.trim()) setPincode(result.pincode || "");
    } catch (err: any) {
      if (gstLookupSeqRef.current !== mySeq) return;
      // A missing GSTINAPI_KEY is an expected, documented setup state (see
      // CLAUDE.md quirk #58) rather than a real failure — don't toast it.
      if (!/isn't configured yet/i.test(err.message || "")) {
        toast.error(err.message || "GST lookup failed");
      }
    } finally {
      if (gstLookupSeqRef.current === mySeq) setGstLookupLoading(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrors({});
    if (!companyId || !name.trim()) {
      setErrors({ name: "Name is required" });
      return;
    }
    if (mobile.trim() && mobile.trim().length !== 10) {
      toast.error("Mobile number must be exactly 10 digits");
      return;
    }
    if (phone.trim() && phone.trim().length !== 10) {
      toast.error("Phone number must be exactly 10 digits");
      return;
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error("Invalid email format");
      return;
    }
    if (gstNo.trim() && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(gstNo.trim())) {
      toast.error("Invalid GSTIN format");
      return;
    }
    if (panNo.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(panNo.trim())) {
      toast.error("Invalid PAN Number format");
      return;
    }
    if (pincode.trim() && pincode.trim().length !== 6) {
      toast.error("Pincode must be exactly 6 digits");
      return;
    }
    if (fssaiLicenseNumber.trim()) {
      if (!/^\d{14}$/.test(fssaiLicenseNumber.trim())) {
        toast.error("FSSAI License Number must be exactly 14 digits");
        return;
      }
      if (!fssaiIssueDate || !fssaiExpiryDate) {
        toast.error("FSSAI Issue Date and Expiry Date are required when License Number is provided");
        return;
      }
    }
    if (fssaiIssueDate && fssaiExpiryDate && fssaiExpiryDate < fssaiIssueDate) {
      toast.error("FSSAI Expiry Date cannot be before the Issue Date");
      return;
    }
    if (creditLimit.trim() && parseFloat(creditLimit) < 0) {
      toast.error("Credit Limit cannot be negative");
      return;
    }
    if (creditDays.trim() && parseInt(creditDays) < 0) {
      toast.error("Credit Days cannot be negative");
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        companyId,
        name: name.trim(),
        isActive: custActive,
        customerGroupId: customerGroupId || undefined,
        alias: alias.trim(),
        address: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        state: stateName.trim(),
        // All four shipping keys go on EVERY save. "Same as above" sends them
        // as "" — blank is what tells the invoice to print a single address
        // block, and an empty string is what actually clears a previously-set
        // value (omitting the key would mean "leave unchanged" instead).
        shippingAddress: shipSameAsBilling ? "" : shippingAddress.trim(),
        shippingCity: shipSameAsBilling ? "" : shippingCity.trim(),
        shippingPincode: shipSameAsBilling ? "" : shippingPincode.trim(),
        shippingState: shipSameAsBilling ? "" : shippingState.trim(),
        contactPerson: contactPerson.trim(),
        mobile: mobile.trim(),
        phone: phone.trim(),
        email: email.trim(),
        gstNo: gstNo.trim(),
        panNo: panNo.trim(),
        fssaiLicenseNumber: fssaiLicenseNumber.trim(),
        fssaiIssueDate: fssaiIssueDate || null,
        fssaiExpiryDate: fssaiExpiryDate || null,
        uniqueIdNo: uniqueIdNo.trim(),
        drugLicNo: drugLicNo.trim(),
        customerType: customerType,
        balanceMethod: balanceMethod,
        salesmanId: salesmanId || null,
        routeNo: routeNo.trim(),
        creditLimit: parseFloat(creditLimit) || 0,
        creditDays: parseInt(creditDays) || 0,
      };

      await customerService.createCustomer(payload);
      toast.success("Saved successfully");
      router.push("/customers");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to save customer");
    } finally {
      setSaving(false);
    }
  };

  if (!companyId) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">Please select a company first.</p>
      </div>
    );
  }

  // Helper component for the form rows removed from here

  return (
    <div className="flex flex-col h-full bg-gray-50">
      <FormToolbar 
        title="Customers - Add"
        onSave={handleSave}
        onCancel={() => router.push("/customers")}
        saving={saving}
      />

      <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
        <div className="w-full max-w-4xl bg-white border border-gray-300 shadow-md">
          <div className="flex flex-col w-full">

            <div className="flex items-start border-b border-gray-200">
              <div className="flex-1 border-r border-gray-200">
                <FieldRow label="Group Name">
                  <div className="flex-1 flex gap-2 items-center">
                    <Select
                      options={customerGroups.map(g => ({ value: g._id, label: g.name }))}
                      value={customerGroupId}
                      onChange={setCustomerGroupId}
                      placeholder="Select Group..."
                      className="!h-9"
                    />

                  </div>
                </FieldRow>

                <FieldRow label="Name" required>
                  <Input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="!h-9"
                    error={errors.name}
                  />
                </FieldRow>
              </div>

              <div className="w-48 p-4 flex flex-col items-center justify-center h-[100px]">
                <span className="text-sm text-gray-700 mb-2 font-medium">Customer Active</span>
                <input
                  type="checkbox"
                  className="w-5 h-5 border-gray-400 rounded cursor-pointer accent-blue-600"
                  checked={custActive}
                  onChange={e => setCustActive(e.target.checked)}
                />
              </div>
            </div>

            <div className="flex flex-col">
              <FieldRow label="Address">
                <div className="max-w-xl w-full">
                  <Input value={address} onChange={e => setAddress(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>
              <FieldRow label="Area Address">
                <div className="max-w-xl w-full">
                  <Input value={alias} onChange={e => setAlias(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>
              <FieldRow label="City / Town">
                <div className="w-64">
                  <Input value={city} onChange={e => setCity(e.target.value)} className="!h-9" />
                </div>
                <span className="text-sm font-medium text-gray-700 px-3 border-l border-gray-300 ml-2">Pin</span>
                <div className="w-32">
                  <Input value={pincode} onChange={e => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} className="!h-9" />
                </div>
              </FieldRow>
              <FieldRow label="State Name/Cod">
                <div className="max-w-xl w-full">
                  <Select
                    options={INDIAN_STATE_OPTIONS}
                    value={stateName}
                    onChange={setStateName}
                    placeholder="Select State..."
                    className="!h-9"
                  />
                </div>
              </FieldRow>

              {/* ── Ship To (delivery) address ──────────────────────────────
                  Ticked = ships to the billing address above, which is the
                  normal case and keeps the printed invoice to one address
                  block. Only the untick path collects a separate address. */}
              <FieldRow label="Ship To">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    name="shipSameAsBilling"
                    autoComplete="off"
                    className="w-4 h-4 border-line rounded cursor-pointer accent-brand-600"
                    checked={shipSameAsBilling}
                    onChange={e => setShipSameAsBilling(e.target.checked)}
                  />
                  <span className="text-sm font-medium text-ink">Same as above</span>
                </label>
              </FieldRow>

              {!shipSameAsBilling && (
                <>
                  <FieldRow label="Ship To Address">
                    <div className="max-w-xl w-full">
                      <Input
                        name="shippingAddress"
                        autoComplete="off"
                        value={shippingAddress}
                        onChange={e => setShippingAddress(e.target.value)}
                        className="!h-9"
                      />
                    </div>
                  </FieldRow>
                  <FieldRow label="Ship To City / Town">
                    <div className="w-64">
                      <Input
                        name="shippingCity"
                        autoComplete="off"
                        value={shippingCity}
                        onChange={e => setShippingCity(e.target.value)}
                        className="!h-9"
                      />
                    </div>
                    <span className="text-sm font-medium text-gray-700 px-3 border-l border-gray-300 ml-2">Pin</span>
                    <div className="w-32">
                      <Input
                        name="shippingPincode"
                        autoComplete="off"
                        value={shippingPincode}
                        onChange={e => setShippingPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        maxLength={6}
                        className="!h-9"
                      />
                    </div>
                  </FieldRow>
                  <FieldRow label="Ship To State">
                    <div className="max-w-xl w-full">
                      <Select
                        options={INDIAN_STATE_OPTIONS}
                        value={shippingState}
                        onChange={setShippingState}
                        placeholder="Select State..."
                        className="!h-9"
                      />
                    </div>
                  </FieldRow>
                </>
              )}

              <div className="px-4 py-2 text-xs text-ink-muted border-b border-gray-100">
                Leave ticked if goods ship to the billing address. Untick only when the delivery address is different — the invoice then prints Bill To and Ship To separately.
              </div>

              <FieldRow label="Contact Person">
                <div className="max-w-xl w-full">
                  <Input value={contactPerson} onChange={e => setContactPerson(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>

              {/* Bold Large Mobile */}
              <FieldRow label={<span className="text-lg font-bold">Mobile No.</span>}>
                <div className="max-w-xl w-full">
                  <Input value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} className="!h-11 !text-lg !font-bold !text-blue-900" />
                </div>
              </FieldRow>

              <FieldRow label="Phone">
                <div className="max-w-xl w-full">
                  <Input value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} className="!h-9" />
                </div>
              </FieldRow>

              <FieldRow label="email">
                <div className="max-w-xl w-full">
                  <Input type="email" value={email} onChange={e => setEmail(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>

              {/* Bold Large GSTIN */}
              <FieldRow label={<span className="text-lg font-bold">GSTIN No.</span>}>
                <div className="max-w-xl w-full">
                  <Input
                    value={gstNo}
                    onChange={e => {
                      const value = e.target.value;
                      setGstNo(value);
                      // A GSTIN's first 2 digits are the GST state code and
                      // characters 3-12 are the registered PAN — both are
                      // encoded in the number itself, so these two fields can
                      // auto-fill the instant enough of it is typed/pasted,
                      // with no external lookup needed. Only fills a field
                      // that's still blank — never overwrites something the
                      // user already typed, same convention as every other
                      // auto-fill in this app (Sale's Due Date, Expense's
                      // Reference No.). Name/Address/City can't be derived
                      // this way — that needs a real GST-database lookup via
                      // a third-party verification API, not built here (see
                      // quirk #58).
                      const { pan, stateValue } = deriveFromGstin(value);
                      if (pan && !panNo) setPanNo(pan);
                      if (stateValue && !stateName) setStateName(stateValue);
                    }}
                    onBlur={handleGstBlur}
                    maxLength={15}
                    className="!h-11 !text-lg !font-bold !text-blue-900 uppercase"
                  />
                  {gstLookupLoading && <span className="text-xs text-gray-500 ml-2">Looking up business details…</span>}
                </div>
              </FieldRow>

              <FieldRow label="PAN No.">
                <div className="w-64">
                  <Input value={panNo} onChange={e => setPanNo(e.target.value)} maxLength={10} className="!h-9 uppercase" />
                </div>
              </FieldRow>

              <FieldRow label="FSSAI License No.">
                <div className="max-w-xl w-full">
                  <Input value={fssaiLicenseNumber} onChange={e => setFssaiLicenseNumber(e.target.value.replace(/\D/g, "").slice(0, 14))} maxLength={14} className="!h-9" />
                </div>
              </FieldRow>

              <FieldRow label="FSSAI Issue Date">
                <div className="w-64">
                  <DatePicker value={fssaiIssueDate} onChange={setFssaiIssueDate} className="!h-9" />
                </div>
              </FieldRow>

              <FieldRow label="FSSAI Expiry Date">
                <div className="w-64">
                  <DatePicker value={fssaiExpiryDate} onChange={setFssaiExpiryDate} className="!h-9" />
                </div>
              </FieldRow>

              <FieldRow label="Customer ID">
                <div className="w-64">
                  <Input value={uniqueIdNo} onChange={e => setUniqueIdNo(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>
              <FieldRow label="ISI No.">
                <div className="max-w-xl w-full">
                  <Input value={drugLicNo} onChange={e => setDrugLicNo(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>

              <FieldRow label="Customer Type" required>
                <div className="w-64">
                  <Select
                    options={[
                      { value: "Retailer", label: "Retailer" },
                      { value: "Wholesaler", label: "Wholesaler" },
                      { value: "Distributor", label: "Distributor" }
                    ]}
                    value={customerType}
                    onChange={setCustomerType}
                    className="!h-9"
                  />
                </div>
              </FieldRow>

              <FieldRow label="Balance Method">
                <div className="w-64">
                  <Select
                    options={[
                      { value: "Bill by bill", label: "Bill by bill" },
                      { value: "On Account", label: "On Account" }
                    ]}
                    value={balanceMethod}
                    onChange={setBalanceMethod}
                    className="!h-9"
                  />
                </div>
                <span className="text-sm font-medium text-gray-700 mx-2">Credit Limit</span>
                <div className="w-36">
                  <Input type="number" value={creditLimit} onChange={e => setCreditLimit(e.target.value)} placeholder="0.00" className="!h-9 text-right font-medium text-blue-700" />
                </div>
                <span className="text-sm font-medium text-gray-700 mx-2">Default Due Days</span>
                <div className="w-24">
                  <Input type="number" value={creditDays} onChange={e => setCreditDays(e.target.value)} className="!h-9 text-right" />
                </div>
              </FieldRow>

              <FieldRow label="Default Salesman">
                <div className="w-64">
                  <Select
                    options={salesmen.map(s => ({ value: s._id, label: s.name }))}
                    value={salesmanId}
                    onChange={setSalesmanId}
                    placeholder="Select Salesman..."
                    className="!h-9"
                  />
                </div>
                <span className="text-sm font-medium text-gray-700 mx-2">Route No.</span>
                <div className="w-40">
                  <Input value={routeNo} onChange={e => setRouteNo(e.target.value)} className="!h-9" />
                </div>
              </FieldRow>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
