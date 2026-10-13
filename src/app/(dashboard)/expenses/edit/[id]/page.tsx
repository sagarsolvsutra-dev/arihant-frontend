"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { FormToolbar } from "@/components/ui/FormToolbar";
import { useCompany } from "@/context/CompanyContext";
import { bankAccountService } from "@/services/bankAccountService";
import { expenseService } from "@/services/expenseService";
import { accountService } from "@/services/accountService";
import { narrationService } from "@/services/narrationService";
import { toast } from "@/lib/toast";
import { usesBankAccount } from "@/lib/paymentModes";
import { getTodayDate } from "@/lib/date";
import { X } from "lucide-react";

const EXPENSE_CATEGORIES = [
  "Salary",
  "Rent",
  "Electricity",
  "Office Supplies",
  "Marketing",
  "Travel",
  "Meals",
  "Maintenance",
  "Other"
];

export default function EditExpensePage() {
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const [banks, setBanks] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [allNarrations, setAllNarrations] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [initialLoad, setInitialLoad] = useState(true);

  // Form State
  const [expenseDate, setExpenseDate] = useState(getTodayDate());
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Other");
  const [amount, setAmount] = useState<number | "">("");
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [bankAccountId, setBankAccountId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [attachedNarrations, setAttachedNarrations] = useState<{ _id: string; type: string; code: string }[]>([]);
  // Captured once at load — see handleSave's insufficient-balance check for why.
  const originalBankAccountIdRef = useRef("");
  const originalAmountRef = useRef(0);
  const originalUsedBankRef = useRef(false);

  useEffect(() => {
    if (!companyId) return;
    loadBanks();
    accountService.getAccounts(companyId, 1, 1000, "").then((d) => setAccounts(d.data || [])).catch(() => setAccounts([]));
    narrationService.getNarrations(companyId, 1, 1000, "").then((d) => setAllNarrations(d.data || [])).catch(() => setAllNarrations([]));
  }, [companyId]);

  useEffect(() => {
    if (initialLoad && id && companyId) {
      loadExpense();
    }
  }, [initialLoad, id, companyId]);

  const loadExpense = async () => {
    try {
      const e = await expenseService.getExpenseById(id);
      if (e) {
        setExpenseDate(e.expenseDate ? e.expenseDate.split("T")[0] : "");
        setTitle(e.title || "");
        setCategory(e.category || "Other");
        setAmount(e.amount);
        setPaymentMode(e.paymentMode);
        const loadedBankAccountId = e.bankAccountId?._id || e.bankAccountId || "";
        setBankAccountId(loadedBankAccountId);
        setAccountId(e.accountId?._id || e.accountId || "");
        originalBankAccountIdRef.current = loadedBankAccountId;
        originalAmountRef.current = e.amount || 0;
        originalUsedBankRef.current = usesBankAccount(e.paymentMode);

        if (e.narrations) {
          setAttachedNarrations(e.narrations.map((n: any) => ({ _id: n.narrationId, type: n.type, code: n.code })));
        }
      }
      setInitialLoad(false);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load expense");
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

  const handleRemoveNarration = (id: string) => {
    setAttachedNarrations((prev) => prev.filter((n) => n._id !== id));
  };

  const handleSave = async () => {
    if (!companyId) return;
    if (!expenseDate || !title || !category || !amount || !paymentMode) {
      toast.error("Please fill all required fields");
      return;
    }

    const expAmount = Number(amount);
    if (!(expAmount > 0)) {
      toast.error("Amount must be greater than 0");
      return;
    }

    if (usesBankAccount(paymentMode)) {
      if (!bankAccountId) {
        toast.error("Please select a bank account");
        return;
      }
      const selectedBank = banks.find((b) => b._id === bankAccountId);
      if (selectedBank) {
        // The fetched balance already has the OLD expense's deduction baked
        // in — add it back first if the bank is unchanged, mirroring
        // bank-transfer/edit's identical fix, so this doesn't falsely block
        // a small amount increase against an otherwise-sufficient balance.
        const availableAfterReversal =
          (selectedBank.currentBalance || 0) +
          (originalUsedBankRef.current && bankAccountId === originalBankAccountIdRef.current ? originalAmountRef.current : 0);
        if (availableAfterReversal < expAmount) {
          toast.error(`Insufficient balance in ${selectedBank.bankName}`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      await expenseService.updateExpense(id, {
        companyId,
        title,
        category,
        amount: Number(amount),
        paymentMode,
        bankAccountId: usesBankAccount(paymentMode) ? bankAccountId : null,
        accountId: accountId || null,
        expenseDate,
        narrationIds: attachedNarrations.map((n) => ({ narrationId: n._id, code: n.code }))
      });
      toast.success("Expense updated successfully");
      router.push("/expenses");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to update expense");
    } finally {
      setSaving(false);
    }
  };

  if (!companyId) return <div className="p-4 text-gray-500">Please select a company</div>;

  const categoryOptions = EXPENSE_CATEGORIES.map(c => ({ value: c, label: c }));
  const paymentModeOptions = [
    { value: "Cash", label: "Cash" },
    { value: "Bank", label: "Bank Transfer" },
    { value: "UPI", label: "UPI" },
    { value: "Cheque", label: "Cheque" },
  ];
  const bankOptions = banks.map(b => ({
    value: b._id,
    label: `${b.bankName} - ${b.accountNumber} (Bal: ₹${(b.currentBalance || 0).toFixed(2)})`,
  }));
  const accountOptions = accounts.map((a) => ({ value: a._id, label: a.name }));
  const availableNarrationOptions = allNarrations
    .filter((n) => !attachedNarrations.some((a) => a._id === n._id))
    .map((n) => ({ value: n._id, label: `${n.type}: ${n.code}` }));

  return (
    <div className="bg-[#f0f0f0] min-h-screen font-sans pb-10">
      <FormToolbar
        title="Edit Expense"
        onSave={handleSave}
        isSaving={saving}
        onCancel={() => router.push("/expenses")}
        onClose={() => router.push("/expenses")}
      />
      <div className="w-full px-6 mx-auto space-y-6 pt-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <div>
              <DatePicker
                label="Expense Date *"
                value={expenseDate}
                onChange={setExpenseDate}
                placeholder="Select date"
              />
            </div>
            <div>
              <Select
                label="Category *"
                options={categoryOptions}
                value={category}
                onChange={setCategory}
              />
            </div>
            <div>
              <Select
                label="Account"
                options={accountOptions}
                value={accountId}
                onChange={setAccountId}
                placeholder="Select Account (optional)"
              />
              {accountId && (() => {
                const acc = accounts.find(a => a._id === accountId);
                if (!acc) return null;
                return (
                  <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-xs text-gray-700 opacity-70">
                    <div className="font-semibold">{acc.name}</div>
                    <div className="flex gap-2 text-[10px] mt-1 text-gray-500">
                      <span>Group: {acc.accountGroupId?.name || "-"}</span>
                      <span>| City: {acc.cityVillage || "-"}</span>
                    </div>
                    <div className="mt-1 font-medium text-blue-600">
                      Balance: ₹{(acc.currentBalance || 0).toFixed(2)} {acc.currentBalanceType || "Dr"}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="mb-6">
            <Input
              label="Title / Description *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Office rent for September"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Amount (₹) *</label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder="0.00"
                className="font-bold text-red-600"
              />
            </div>
            <div>
              <Select
                label="Payment Mode *"
                options={paymentModeOptions}
                value={paymentMode}
                onChange={setPaymentMode}
              />
            </div>
            {usesBankAccount(paymentMode) && (
              <div>
                <Select
                  label="Bank Account *"
                  options={bankOptions}
                  value={bankAccountId}
                  onChange={setBankAccountId}
                  placeholder="Select Bank"
                />
              </div>
            )}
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
                  placeholder="Select a Narration to attach (UTR, Cheque No., Account, ...)"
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
                      onClick={() => handleRemoveNarration(n._id)}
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
