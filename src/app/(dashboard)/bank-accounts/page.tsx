"use client";

import React, { useState, useEffect } from "react";
import {
  Plus,
  RefreshCw,
  Landmark,
  Wallet,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Trash2,
} from "lucide-react";
import { EditButton, DeleteButton } from "@/components/ui/ActionButtons";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatTiles } from "@/components/ui/StatTiles";
import { ViewToggle, useViewMode } from "@/components/ui/ViewToggle";
import { AvatarLetter } from "@/components/ui/Toggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table } from "@/components/ui/Table";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Select";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { bankAccountService } from "@/services/bankAccountService";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

interface BankAccountRecord {
  _id: string;
  bankName: string;
  accountNumber: string;
  branch: string;
  ifscCode: string;
  openingBalance: number;
  currentBalance: number;
  status: string;
}

// Money display is shared by the table, the cards and the stat strip so a
// balance never reads differently depending on which view you're in.
const money = (n: number) =>
  `₹${(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

import { useRouter } from "next/navigation";

export default function BankAccountsPage() {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;

  const [records, setRecords] = useState<BankAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<BankAccountRecord | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<BankAccountRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewMode, changeViewMode] = useViewMode("bankAccountsViewMode");

  // Form State
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [branch, setBranch] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [openingBalance, setOpeningBalance] = useState<number | "">("");
  const [status, setStatus] = useState("Active");

  useEffect(() => {
    if (!companyId) return;
    loadRecords();
  }, [companyId]);

  const loadRecords = async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const data = await bankAccountService.getBankAccounts();
      setRecords(data || []);
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to load bank accounts");
    } finally {
      setLoading(false);
    }
  };

  const filteredRecords = records.filter((r) =>
    r.bankName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // This endpoint returns every account in one response (no pagination), so
  // the tiles describe the whole book rather than "what's on this page".
  const statTiles = (() => {
    const totalBalance = records.reduce((s, r) => s + (r.currentBalance || 0), 0);
    const active = records.filter((r) => r.status === "Active").length;
    const needsAttention = records.filter((r) => (r.currentBalance || 0) <= 0).length;
    return [
      {
        label: "Bank accounts",
        value: records.length,
        icon: <Landmark className="h-[18px] w-[18px]" />,
        role: "brand" as const,
      },
      {
        label: "Total balance",
        value: `₹${Math.round(totalBalance).toLocaleString("en-IN")}`,
        icon: <Wallet className="h-[18px] w-[18px]" />,
        role: "success" as const,
      },
      {
        label: "Active",
        value: active,
        icon: <CheckCircle2 className="h-[18px] w-[18px]" />,
        role: "info" as const,
      },
      {
        label: "Zero / negative",
        value: needsAttention,
        icon: <AlertTriangle className="h-[18px] w-[18px]" />,
        // Only reads as a problem when there actually is one.
        role: (needsAttention > 0 ? "warning" : "info") as "warning" | "info",
        hint: needsAttention > 0 ? "No funds available" : undefined,
      },
    ];
  })();

  const resetForm = () => {
    setBankName("");
    setAccountNumber("");
    setBranch("");
    setIfscCode("");
    setOpeningBalance("");
    setStatus("Active");
    setEditingRecord(null);
  };

  const openAdd = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (record: BankAccountRecord) => {
    setEditingRecord(record);
    setBankName(record.bankName);
    setAccountNumber(record.accountNumber || "");
    setBranch(record.branch || "");
    setIfscCode(record.ifscCode || "");
    setOpeningBalance(record.openingBalance || 0);
    setStatus(record.status || "Active");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !bankName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        companyId,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        branch: branch.trim(),
        ifscCode: ifscCode.trim(),
        openingBalance: Number(openingBalance) || 0,
        status,
      };

      if (editingRecord?._id) {
        await bankAccountService.updateBankAccount(editingRecord._id, payload);
      } else {
        await bankAccountService.createBankAccount(payload);
      }
      setFormOpen(false);
      resetForm();
      loadRecords();
      toast.success("Saved successfully");
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingRecord?._id) return;
    try {
      await bankAccountService.deleteBankAccount(deletingRecord._id);
      loadRecords();
      toast.success("Deleted successfully");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to delete");
    } finally {
      setIsDeleteOpen(false);
      setDeletingRecord(null);
    }
  };

  const columns = [
    {
      key: "bankName",
      header: "Bank Name",
      primary: true,
      accessor: (r: BankAccountRecord) => (
        <div
          className="flex items-center gap-2.5 cursor-pointer"
          onClick={() => router.push(`/bank-accounts/${r._id}`)}
        >
          <AvatarLetter name={r.bankName} />
          <div className="min-w-0">
            <div className="font-semibold text-brand-700 truncate hover:underline">{r.bankName}</div>
            <div className="text-[11px] text-ink-muted truncate">{r.branch || "No branch"}</div>
          </div>
        </div>
      ),
    },
    { key: "accountNumber", header: "Account No.", accessor: (r: BankAccountRecord) => r.accountNumber || "-" },
    { key: "ifscCode", header: "IFSC", accessor: (r: BankAccountRecord) => r.ifscCode || "-" },
    {
      key: "openingBalance",
      header: "Opening Bal.",
      align: "right" as const,
      render: (r: BankAccountRecord) => (
        <span className="tabular-nums text-ink-muted">{money(r.openingBalance)}</span>
      ),
    },
    {
      key: "currentBalance",
      header: "Current Bal.",
      align: "right" as const,
      render: (r: BankAccountRecord) => (
        <span
          className={`font-bold tabular-nums ${
            (r.currentBalance || 0) < 0 ? "text-danger-600" : "text-brand-600"
          }`}
        >
          {money(r.currentBalance)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "center" as const,
      accessor: (r: BankAccountRecord) => (
        <span
          className={`badge-soft ${r.status === "Active" ? "badge-soft-success" : "badge-soft-neutral"}`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center" as const,
      accessor: (r: BankAccountRecord) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          {canAction("bankAccounts", "edit") && <EditButton onClick={() => openEdit(r)} />}
          {canAction("bankAccounts", "delete") && <DeleteButton onClick={() => { setDeletingRecord(r); setIsDeleteOpen(true); }} />}
        </div>
      ),
    },
  ];

  if (!companyId) return <div className="p-4 text-ink-muted">Please select a company</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: "Masters" }, { label: "Accounts" }]}
        title="Bank Accounts"
        subtitle="Manage your bank accounts and opening balances"
        actions={
          <>
            <ViewToggle mode={viewMode} onChange={changeViewMode} />
            <Button variant="outline" size="sm" onClick={loadRecords} className="px-2.5" title="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
            {canAction("bankAccounts", "create") && (
              <Button onClick={openAdd} size="sm" leftIcon={<Plus size={14} />}>
                Add Bank Account
              </Button>
            )}
          </>
        }
      />

      <StatTiles tiles={statTiles} isLoading={loading} />

      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="lg:w-80 shrink-0">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search banks..."
          />
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="card">
          <Table
            columns={columns}
            data={filteredRecords}
            isLoading={loading}
            emptyMessage="No bank accounts found"
          />
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={`sk-${i}`} className="product-card animate-pulse">
              <div className="p-4 space-y-3">
                <div className="h-4 w-2/3 rounded bg-line" />
                <div className="h-3 w-1/2 rounded bg-line" />
                <div className="h-8 w-1/2 rounded bg-line" />
                <div className="h-3 w-full rounded bg-line" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="card px-4 py-16 text-center text-ink-faint text-sm">No bank accounts found</div>
      ) : (
        /* No pagination control here on purpose — this page's endpoint returns
           every account in one response and the table has no pager either. */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredRecords.map((r) => {
            const negative = (r.currentBalance || 0) < 0;
            return (
              <div
                key={r._id}
                className="product-card cursor-pointer"
                onClick={() => router.push(`/bank-accounts/${r._id}`)}
              >
                <div className="flex items-start justify-between gap-3 px-4 pt-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarLetter name={r.bankName} />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-ink leading-snug truncate">{r.bankName}</h3>
                      <p className="text-[11px] text-ink-muted truncate">{r.branch || "No branch"}</p>
                    </div>
                  </div>
                  <span
                    className={`badge-soft shrink-0 ${
                      r.status === "Active" ? "badge-soft-success" : "badge-soft-neutral"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>

                <div className="p-4 flex flex-col flex-1">
                  {/* The number a user actually opens this page for. */}
                  <p className="text-[10px] uppercase tracking-wide text-ink-muted font-semibold">
                    Current Balance
                  </p>
                  <p
                    className={`text-2xl font-extrabold tabular-nums leading-tight ${
                      negative ? "text-danger-600" : "text-brand-600"
                    }`}
                  >
                    {money(r.currentBalance)}
                  </p>

                  <dl className="mt-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-ink-muted">Account No.</dt>
                      <dd className="font-semibold text-ink tabular-nums truncate">
                        {r.accountNumber || "—"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-ink-muted">IFSC</dt>
                      <dd className="font-semibold text-ink truncate">{r.ifscCode || "—"}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-ink-muted">Opening Balance</dt>
                      <dd className="font-semibold text-ink tabular-nums">{money(r.openingBalance)}</dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-line">
                    <span className="text-[11px] text-ink-muted">View statement</span>
                    <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {canAction("bankAccounts", "edit") && (
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          title="Edit"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-brand-50 text-brand-700 hover:bg-brand-100 transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canAction("bankAccounts", "delete") && (
                        <button
                          type="button"
                          onClick={() => { setDeletingRecord(r); setIsDeleteOpen(true); }}
                          title="Delete"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-danger-600/10 text-danger-600 hover:bg-danger-600/20 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        isOpen={formOpen}
        onClose={() => { setFormOpen(false); resetForm(); }}
        title={editingRecord ? "Edit Bank Account" : "Add Bank Account"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Bank Name *"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            required
          />
          <Input
            label="Account Number"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
            <Input
              label="IFSC Code"
              value={ifscCode}
              onChange={(e) => setIfscCode(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Opening Balance"
              type="number"
              step="any"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value === "" ? "" : Number(e.target.value))}
            />
            <div>
              <Select
                label="Status"
                options={[
                  { value: "Active", label: "Active" },
                  { value: "Inactive", label: "Inactive" }
                ]}
                value={status}
                onChange={setStatus}
                searchable={false}
              />
            </div>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => { setFormOpen(false); resetForm(); }}>Cancel</Button>
            <Button type="submit" isLoading={saving}>{editingRecord ? "Update" : "Create"}</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => { setIsDeleteOpen(false); setDeletingRecord(null); }}
        onConfirm={confirmDelete}
        title="Delete Bank Account"
        message={`Are you sure you want to delete "${deletingRecord?.bankName}"?`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
}
