"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCompany } from "@/context/CompanyContext";
import { supplierService } from "@/services/supplierService";
import { supplierGroupService } from "@/services/supplierGroupService";
import { Save, X, Plus, Edit, List } from "lucide-react";
import { FormToolbar } from "@/components/ui/FormToolbar";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { toast } from "@/lib/toast";
import { INDIAN_STATE_OPTIONS, deriveFromGstin, GSTIN_SHAPE } from "@/lib/gst";
import { gstService } from "@/services/gstService";

const FieldRow = ({ label, children, required }: any) => (
  <div className="flex flex-col sm:flex-row sm:items-center text-sm border-b border-gray-100 last:border-0 hover:bg-blue-50/30 min-h-[44px]">
    <div className="w-full sm:w-40 px-4 py-2 font-medium text-gray-700 bg-gray-50 flex items-center sm:h-full border-b sm:border-b-0 sm:border-r border-gray-100">
      {label}
    </div>
    <div className="flex-1 px-4 py-1.5 flex items-center gap-2 w-full">
      {children}
      {required && <span className="text-red-500 font-bold text-lg">*</span>}
    </div>
  </div>
);

export default function AddSupplierPage() {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gstLookupLoading, setGstLookupLoading] = useState(false);
  const lastSuccessfulGstLookup = useRef("");
  const gstLookupSeqRef = useRef(0);

  // Data sources for dropdowns
  const [supplierGroups, setSupplierGroups] = useState<{ _id: string; name: string }[]>([]);

  // Form State
  const [supplierGroupId, setSupplierGroupId] = useState("");
  const [supplierActive, setSupplierActive] = useState(true);
  
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [alias, setAlias] = useState("");
  const [city, setCity] = useState("");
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
  const [phone2, setPhone2] = useState("");
  const [email, setEmail] = useState("");
  
  const [gstNo, setGstNo] = useState("");
  const [panNo, setPanNo] = useState("");
  const [fssaiLicenseNumber, setFssaiLicenseNumber] = useState("");
  const [fssaiIssueDate, setFssaiIssueDate] = useState("");
  const [fssaiExpiryDate, setFssaiExpiryDate] = useState("");
  
  const [balanceMethod, setBalanceMethod] = useState("Bill by bill");
  const [creditDays, setCreditDays] = useState("0");

  useEffect(() => {
    if (companyId) {
      loadDropdownData();
    }
  }, [companyId]);

  async function loadDropdownData() {
    try {
      const groupsRes = await supplierGroupService.getSupplierGroups(companyId!, 1, 1000);
      setSupplierGroups(Array.isArray(groupsRes) ? groupsRes : groupsRes.data || []);
    } catch (err: any) {
      console.error("Failed to load dropdown data", err);
    }
  };

  // GSTIN business-detail lookup — same pattern as customers/add/page.tsx's
  // identical handler (paid per-call API, fired on blur not every keystroke).
  // No pincode field exists on this form, unlike Customer's, so only
  // Name/Address/City are filled here.
  const handleGstBlur = async () => {
    const value = gstNo.trim().toUpperCase();
    if (!GSTIN_SHAPE.test(value)) return;
    if (lastSuccessfulGstLookup.current === value) return;
    const mySeq = ++gstLookupSeqRef.current;
    setGstLookupLoading(true);
    try {
      const result = await gstService.lookupGstin(value);
      if (gstLookupSeqRef.current !== mySeq) return;
      lastSuccessfulGstLookup.current = value;
      if (!name.trim()) setName(result.legalName || result.tradeName || "");
      if (!address.trim()) setAddress(result.address || "");
      if (!city.trim()) setCity(result.city || "");
    } catch (err: any) {
      if (gstLookupSeqRef.current !== mySeq) return;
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
      toast.error("Phone [1] number must be exactly 10 digits");
      return;
    }
    if (phone2.trim() && phone2.trim().length !== 10) {
      toast.error("Phone [2] number must be exactly 10 digits");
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
    if (creditDays.trim() && parseInt(creditDays) < 0) {
      toast.error("Credit Days cannot be negative");
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        companyId,
        name: name.trim(),
        isActive: supplierActive,
        balanceMethod,
      };
      if (supplierGroupId) payload.supplierGroupId = supplierGroupId;
      if (alias.trim()) payload.alias = alias.trim();
      if (phone.trim()) payload.phone = phone.trim();
      if (phone2.trim()) payload.phone2 = phone2.trim();
      if (mobile.trim()) payload.mobile = mobile.trim();
      if (contactPerson.trim()) payload.contactPerson = contactPerson.trim();
      if (email.trim()) payload.email = email.trim();
      if (address.trim()) payload.address = address.trim();
      if (city.trim()) payload.city = city.trim();
      if (stateName.trim()) payload.state = stateName.trim();
      // Unlike the conditional keys above, all four shipping keys go on EVERY
      // save. "Same as above" sends them as "" — blank is what tells the
      // invoice to print a single address block, and an empty string is what
      // actually clears a previously-set value (omitting the key would mean
      // "leave unchanged" instead).
      payload.shippingAddress = shipSameAsBilling ? "" : shippingAddress.trim();
      payload.shippingCity = shipSameAsBilling ? "" : shippingCity.trim();
      payload.shippingPincode = shipSameAsBilling ? "" : shippingPincode.trim();
      payload.shippingState = shipSameAsBilling ? "" : shippingState.trim();
      if (gstNo.trim()) payload.gstNo = gstNo.trim();
      if (panNo.trim()) payload.panNo = panNo.trim();
      if (fssaiLicenseNumber.trim()) payload.fssaiLicenseNumber = fssaiLicenseNumber.trim();
      if (fssaiIssueDate) payload.fssaiIssueDate = fssaiIssueDate;
      if (fssaiExpiryDate) payload.fssaiExpiryDate = fssaiExpiryDate;
      if (creditDays) payload.creditDays = Number(creditDays);

      await supplierService.createSupplier(payload);
      toast.success("Saved successfully");
      router.push("/suppliers");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to save supplier");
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

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] bg-gray-50/50">
      <FormToolbar 
        title="Suppliers - Add"
        onSave={handleSave}
        onCancel={() => router.push("/suppliers")}
        saving={saving}
      />

      <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
        <div className="w-full max-w-4xl bg-white border border-gray-300 shadow-md">
          <div className="flex flex-col w-full">
            
            <div className="flex flex-col sm:flex-row sm:items-start border-b border-gray-200">
              <div className="flex-1 border-b sm:border-b-0 sm:border-r border-gray-200">
                <FieldRow label="Group Name">
                  <div className="max-w-xl w-full flex gap-2 items-center">
                    <Select
                      options={supplierGroups.map(g => ({ value: g._id, label: g.name }))}
                      value={supplierGroupId}
                      onChange={setSupplierGroupId}
                      placeholder="Select Group..."
                      className="!h-9"
                    />
                    <span className="font-bold text-gray-400">Z</span>
                    <button className="text-red-500 font-bold hover:bg-red-50 px-1 rounded transition-colors">
                      +
                    </button>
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

              <div className="w-full sm:w-48 p-4 flex flex-row sm:flex-col items-center justify-center sm:h-[100px] gap-2">
                <span className="text-sm text-gray-700 sm:mb-2 font-medium">Supplier Active</span>
                <input
                  type="checkbox"
                  className="w-5 h-5 border-gray-400 rounded cursor-pointer accent-blue-600"
                  checked={supplierActive}
                  onChange={e => setSupplierActive(e.target.checked)}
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
                  <Input value={alias} onChange={e => setAlias(e.target.value)} className="!h-9 text-blue-800 font-medium" />
                </div>
              </FieldRow>

              <FieldRow label="City / Town">
                <div className="max-w-xl w-full">
                  <Input value={city} onChange={e => setCity(e.target.value)} className="!h-9 text-blue-800 font-medium" />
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
                    <div className="max-w-xl w-full">
                      <Input
                        name="shippingCity"
                        autoComplete="off"
                        value={shippingCity}
                        onChange={e => setShippingCity(e.target.value)}
                        className="!h-9"
                      />
                    </div>
                  </FieldRow>
                  <FieldRow label="Ship To Pin">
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

              <FieldRow label={<span className="text-base font-bold">Mobile No.</span>}>
                <div className="max-w-xl w-full">
                  <Input value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} className="!h-11 !text-lg !font-bold !text-blue-900" />
                </div>
              </FieldRow>

              <FieldRow label="Phone [1]">
                <div className="max-w-xl w-full">
                  <Input value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} className="!h-9" />
                </div>
              </FieldRow>
              
              <FieldRow label="Phone [2]">
                <div className="max-w-xl w-full">
                  <Input value={phone2} onChange={e => setPhone2(e.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} className="!h-9" />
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
                      // State code + PAN are both encoded in the GSTIN itself
                      // (chars 1-2 and 3-12) — see lib/gst.ts's deriveFromGstin.
                      // Only fills a field that's still blank.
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
              </FieldRow>
              
              <FieldRow label="Default Due Days">
                <div className="w-24">
                  <Input type="number" value={creditDays} onChange={e => setCreditDays(e.target.value)} className="!h-9 text-right" />
                </div>
              </FieldRow>

            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
