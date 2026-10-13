"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { FormToolbar } from "@/components/ui/FormToolbar";
import { useCompany } from "@/context/CompanyContext";
import { bankAccountService } from "@/services/bankAccountService";
import { bankTransferService } from "@/services/bankTransferService";
import { narrationService } from "@/services/narrationService";
import { toast } from "@/lib/toast";
import { getTodayDate } from "@/lib/date";
import { X } from "lucide-react";

export default function EditBankTransferPage() {
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const [banks, setBanks] = useState<any[]>([]);
  const [allNarrations, setAllNarrations] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [initialLoad, setInitialLoad] = useState(true);

  // Form State
  const [date, setDate] = useState(getTodayDate());
  const [fromBankId, setFromBankId] = useState("");
  const [toBankId, setToBankId] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [referenceNo, setReferenceNo] = useState("");
  const [attachedNarrations, setAttachedNarrations] = useState<{ _id: string; type: string; code: string }[]>([]);
  // Captured once at load, used only to size the client-side insufficient-
  // balance hint below — see handleSave's comment for why this doesn't need
  // to be exact.
  const originalFromBankIdRef = useRef("");
  const originalAmountRef = useRef(0);

  useEffect(() => {
    if (!companyId) return;
    loadBanks();
    narrationService.getNarrations(companyId, 1, 1000, "").then((d) => setAllNarrations(d.data || [])).catch(() => setAllNarrations([]));
  }, [companyId]);

  useEffect(() => {
    if (initialLoad && id && companyId) {
      loadTransfer();
    }
  }, [initialLoad, id, companyId]);

  const loadTransfer = async () => {
    try {
      const t = await bankTransferService.getBankTransferById(id);
      if (t) {
        setDate(t.transferDate ? t.transferDate.split("T")[0] : "");
        const loadedFromBankId = t.fromBankId?._id || t.fromBankId || "";
        setFromBankId(loadedFromBankId);
        setToBankId(t.toBankId?._id || t.toBankId || "");
        setAmount(t.amount);
        setReferenceNo(t.referenceNo || "");
        originalFromBankIdRef.current = loadedFromBankId;
        originalAmountRef.current = t.amount || 0;

        if (t.narrations) {
          setAttachedNarrations(t.narrations.map((n: any) => ({ _id: n.narrationId, type: n.type, code: n.code })));
        }
      }
      setInitialLoad(false);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load transfer");
    }
  };

  const loadBanks = async () => {
    try {
      const b = await bankAccountService.getBankAccounts();
      setBanks(b || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSave = async () => {
    if (!companyId) return;
    if (!fromBankId || !toBankId || !amount || !date) {
      toast.error("Please fill all required fields");
      return;
    }
    if (fromBankId === toBankId) {
      toast.error("Source and destination banks cannot be the same");
      return;
    }
    const transferAmount = Number(amount);
    if (!Number.isFinite(transferAmount) || transferAmount <= 0) {
      toast.error("Transfer amount must be greater than 0");
      return;
    }
    const sourceBank = banks.find((b) => b._id === fromBankId);
    if (sourceBank) {
      // The fetched bank balance already has the OLD transfer's effect baked
      // in (it hasn't been reversed yet client-side) — if the From Bank is
      // unchanged from the original, add the old amount back first so this
      // check reflects what the bank will actually have available once the
      // backend reverses-then-reapplies, not a falsely-low pre-reversal
      // figure. The backend's own check remains the authoritative guard
      // either way; this is just a same-shape client-side early warning,
      // matching the Add page's own check.
      const availableAfterReversal = (sourceBank.currentBalance || 0) + (fromBankId === originalFromBankIdRef.current ? originalAmountRef.current : 0);
      if (availableAfterReversal < transferAmount) {
        toast.error(`Insufficient balance in ${sourceBank.bankName}`);
        return;
      }
    }

    setSaving(true);
    try {
      await bankTransferService.updateBankTransfer(id, {
        companyId,
        date,
        amount: Number(amount),
        fromBankId,
        toBankId,
        referenceNo,
        narrationIds: attachedNarrations.map((n) => ({ narrationId: n._id, code: n.code }))
      });
      toast.success("Transfer updated successfully");
      router.push("/bank-transfer");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to update transfer");
    } finally {
      setSaving(false);
    }
  };

  if (!companyId) return <div className="p-4 text-gray-500">Please select a company</div>;

  const bankOptions = banks.map(b => ({
    value: b._id,
    label: `${b.bankName} - ${b.accountNumber} (Bal: ₹${(b.currentBalance || 0).toFixed(2)})`,
  }));

  const availableNarrationOptions = allNarrations
    .filter((n) => !attachedNarrations.some((a) => a._id === n._id))
    .map((n) => ({ value: n._id, label: `${n.type}: ${n.code}` }));

  return (
    <div className="bg-[#f0f0f0] min-h-screen font-sans pb-10">
      <FormToolbar
        title="Edit Bank Transfer"
        onSave={handleSave}
        isSaving={saving}
        onCancel={() => router.push("/bank-transfer")}
        onClose={() => router.push("/bank-transfer")}
      />
      <div className="w-full px-6 mx-auto space-y-6 pt-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
            <div>
              <DatePicker
                label="Transfer Date *"
                value={date}
                onChange={setDate}
                placeholder="Select date"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Amount (₹) *</label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder="0.00"
                className="font-bold text-blue-600"
              />
            </div>
            <div>
              <Select
                label="From Bank Account *"
                options={bankOptions}
                value={fromBankId}
                onChange={setFromBankId}
                placeholder="Select Source Bank"
              />
            </div>
            <div>
              <Select
                label="To Bank Account *"
                options={bankOptions}
                value={toBankId}
                onChange={setToBankId}
                placeholder="Select Destination Bank"
              />
            </div>
          </div>

          <div className="mb-6">
            <Input
              label="Reference No."
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="UTR / Ref No."
            />
          </div>

          <div className="mb-6">
            <label className="text-xs font-semibold text-gray-700 block mb-1">Narrations</label>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Select
                  options={availableNarrationOptions}
                  value={""}
                  onChange={(val) => {
                    const narration = allNarrations.find((n) => n._id === val);
                    if (narration && !attachedNarrations.some((n) => n._id === narration._id)) {
                      setAttachedNarrations((prev) => [...prev, { _id: narration._id, type: narration.type, code: narration.code }]);
                    }
                  }}
                  placeholder="Select a Narration to attach"
                />
              </div>
            </div>
            {attachedNarrations.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                {attachedNarrations.map((n, idx) => (
                  <div key={n._id} className="flex items-center gap-3">
                    <div className="flex-1">
                      <Input
                        label={n.type}
                        value={n.code}
                        onChange={(e) => {
                          const newNarrations = [...attachedNarrations];
                          newNarrations[idx].code = e.target.value;
                          setAttachedNarrations(newNarrations);
                        }}
                        placeholder={`Enter ${n.type}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedNarrations((prev) => prev.filter((x) => x._id !== n._id))}
                      className="mt-6 p-2 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
