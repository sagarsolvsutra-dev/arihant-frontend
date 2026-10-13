"use client";

import React, { useState, useEffect } from "react";
import { Plus, AlertCircle, RefreshCw } from "lucide-react";
import { EditButton, DeleteButton } from "@/components/ui/ActionButtons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Table } from "@/components/ui/Table";
import { SearchInput } from "@/components/ui/SearchInput";
import { Dialog } from "@/components/ui/Dialog";
import { useRouter } from "next/navigation";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { accountService } from "@/services/accountService";
import { accountGroupService } from "@/services/accountGroupService";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

const DRCR_OPTIONS = [
  { value: "Dr", label: "Dr" },
  { value: "Cr", label: "Cr" },
];

interface AccountGroupOption {
  _id: string;
  name: string;
}

interface AccountRecord {
  id: string;
  _id?: string;
  name: string;
  cityVillage?: string;
  panNo?: string;
  accountGroupId?: AccountGroupOption | string;
  openingBalance: number;
  openingBalanceType: "Dr" | "Cr";
  currentBalance: number;
  currentBalanceType: "Dr" | "Cr";
  isActive: boolean;
}

export default function AccountsPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [accountGroups, setAccountGroups] = useState<AccountGroupOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const router = useRouter();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AccountRecord | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [cityInput, setCityInput] = useState("");
  const [panInput, setPanInput] = useState("");
  const [groupIdInput, setGroupIdInput] = useState("");
  const [openingBalanceInput, setOpeningBalanceInput] = useState("0");
  const [openingTypeInput, setOpeningTypeInput] = useState<"Dr" | "Cr">("Dr");
  const [activeInput, setActiveInput] = useState(true);

  const [nameError, setNameError] = useState("");
  const [groupError, setGroupError] = useState("");
  const [panError, setPanError] = useState("");
  const [openingBalanceError, setOpeningBalanceError] = useState("");
  const [formAlert, setFormAlert] = useState("");
  const [saving, setSaving] = useState(false);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<AccountRecord | null>(null);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) {
      if (isContextLoading) setIsLoading(true);
      return;
    }
    const timer = setTimeout(() => {
      loadAccounts();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedCompanyId, isContextLoading, page, searchQuery]);

  useEffect(() => {
    if (!selectedCompanyId) return;
    // Unfiltered, up to 1000 — this feeds the Group Name dropdown, so it must
    // never be paginated down to just the visible 10-per-page list the way
    // `accounts` itself is. Same convention every other cascading-dropdown
    // master in this app already uses.
    accountGroupService
      .getAccountGroups(selectedCompanyId, 1, 1000, "")
      .then((data) => setAccountGroups(data.data || []))
      .catch(() => setAccountGroups([]));
  }, [selectedCompanyId]);

  async function loadAccounts() {
    setIsLoading(true);
    const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(selectedCompanyId || "");
    if (!isValidObjectId) {
      setAccounts([]);
      setIsLoading(false);
      return;
    }

    try {
      const data = await accountService.getAccounts(selectedCompanyId, page, 10, searchQuery);
      setAccounts((data.data || []).map((item: any) => ({ ...item, id: item._id })));
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "An error occurred");
      setAccounts([]);
    } finally {
      setIsLoading(false);
    }
  }

  const validateForm = () => {
    let valid = true;
    setNameError("");
    setGroupError("");
    setPanError("");
    setOpeningBalanceError("");
    setFormAlert("");

    if (!nameInput.trim()) {
      setNameError("Account Name is required");
      valid = false;
    }
    if (!groupIdInput) {
      setGroupError("Group Name is required");
      valid = false;
    }
    // Optional field, but if something's typed it should look like a real
    // PAN — Customer/Supplier already enforce this exact shape; Account's
    // own PAN field never had any check at all.
    if (panInput.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(panInput.trim())) {
      setPanError("Enter a valid PAN (e.g. ABCDE1234F)");
      valid = false;
    }
    // The Dr/Cr nature is already captured by the separate Type select, so a
    // negative magnitude here would double-encode sign and silently flip the
    // real balance downstream.
    if (parseFloat(openingBalanceInput) < 0) {
      setOpeningBalanceError("Opening Balance cannot be negative — use the Dr/Cr select for sign");
      valid = false;
    }
    return valid;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!validateForm()) return;

    const payload = {
      companyId: selectedCompanyId!,
      name: nameInput.trim(),
      cityVillage: cityInput.trim(),
      panNo: panInput.trim(),
      accountGroupId: groupIdInput,
      openingBalance: parseFloat(openingBalanceInput) || 0,
      openingBalanceType: openingTypeInput,
      isActive: activeInput,
    };

    setSaving(true);
    try {
      if (editingRecord) {
        await accountService.updateAccount(editingRecord.id, payload);
        toast.success("Account updated successfully");
      } else {
        await accountService.createAccount(payload);
        toast.success("Account created successfully");
      }
      setIsFormOpen(false);
      resetForm();
      if (!editingRecord) setPage(1);
      loadAccounts();
    } catch (e: any) {
      setFormAlert(e.message || "Failed to save Account");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (record: AccountRecord) => {
    setEditingRecord(record);
    setNameInput(record.name);
    setCityInput(record.cityVillage || "");
    setPanInput(record.panNo || "");
    const groupId = typeof record.accountGroupId === "object" ? record.accountGroupId?._id : record.accountGroupId;
    setGroupIdInput(groupId || "");
    setOpeningBalanceInput(String(record.openingBalance ?? 0));
    setOpeningTypeInput(record.openingBalanceType || "Dr");
    setActiveInput(record.isActive !== false);
    setNameError("");
    setGroupError("");
    setPanError("");
    setOpeningBalanceError("");
    setFormAlert("");
    setIsFormOpen(true);
  };

  const handleDeleteClick = (record: AccountRecord) => {
    setDeletingRecord(record);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingRecord) return;
    try {
      await accountService.deleteAccount(deletingRecord.id);
      setIsDeleteOpen(false);
      setDeletingRecord(null);
      loadAccounts();
      toast.success("Account deleted successfully");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete Account");
    }
  };

  const resetForm = () => {
    setEditingRecord(null);
    setNameInput("");
    setCityInput("");
    setPanInput("");
    setGroupIdInput("");
    setOpeningBalanceInput("0");
    setOpeningTypeInput("Dr");
    setActiveInput(true);
    setNameError("");
    setGroupError("");
    setPanError("");
    setOpeningBalanceError("");
    setFormAlert("");
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  const groupOptions = accountGroups
    .filter((g) => g._id === groupIdInput || true)
    .map((g) => ({ value: g._id, label: g.name }));

  const groupLabel = (row: AccountRecord) => {
    if (typeof row.accountGroupId === "object" && row.accountGroupId) return row.accountGroupId.name;
    const match = accountGroups.find((g) => g._id === row.accountGroupId);
    return match?.name || "-";
  };

  const columns = [
    {
      key: "srno",
      header: "SR. NO.",
      accessor: (row: AccountRecord, index: number) => index + 1,
      className: "w-[6%] text-center font-semibold text-gray-500",
    },
    {
      key: "name",
      header: "ACCOUNT NAME",
      accessor: (row: AccountRecord) => (
        <a 
          href={`/accounts/${row.id}`} 
          onClick={(e) => { e.preventDefault(); router.push(`/accounts/${row.id}`); }}
          className="text-blue-600 hover:underline font-semibold cursor-pointer"
        >
          {row.name}
        </a>
      ),
      className: "w-[22%] font-semibold text-gray-900",
      primary: true as any,
    },
    {
      key: "city",
      header: "CITY / VILLAGE",
      accessor: (row: AccountRecord) => row.cityVillage || "-",
      className: "w-[16%] text-gray-600",
    },
    {
      key: "group",
      header: "GROUP NAME",
      accessor: (row: AccountRecord) => groupLabel(row),
      className: "w-[18%] text-gray-600",
    },
    {
      key: "opening",
      header: "OP. BALANCE",
      accessor: (row: AccountRecord) => `₹${(row.openingBalance || 0).toFixed(2)} ${row.openingBalanceType}`,
      className: "w-[16%] text-right text-gray-700",
    },
    {
      key: "closing",
      header: "CL. BALANCE",
      accessor: (row: AccountRecord) => `₹${(row.currentBalance || 0).toFixed(2)} ${row.currentBalanceType}`,
      className: "w-[16%] text-right font-semibold text-gray-900",
    },
    {
      key: "actions",
      header: "ACTIONS",
      accessor: (row: AccountRecord) => (
        <div className="flex items-center justify-center gap-2">
          {canAction("accounts", "edit") && <EditButton onClick={() => handleEditClick(row)} />}
          {canAction("accounts", "delete") && <DeleteButton onClick={() => handleDeleteClick(row)} />}
        </div>
      ),
      className: "w-[14%] text-center",
    },
  ];

  if (!selectedCompanyId) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">Please select a company first.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Accounts</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            General ledger accounts — independent of Customers/Suppliers — used for Expense classification.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={loadAccounts} className="px-2.5 hover:bg-gray-50" title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          {canAction("accounts", "create") && (
            <Button
              onClick={() => {
                resetForm();
                setIsFormOpen(true);
              }}
              size="sm"
              leftIcon={<Plus size={14} />}
              className="btn-primary !px-3 !py-1.5"
            >
              Add Account
            </Button>
          )}
        </div>
      </div>

      <SearchInput placeholder="Search by account name..." value={searchQuery} onChange={handleSearchChange} />

      <div className="card">
        <Table
          columns={columns}
          data={accounts}
          isLoading={isLoading}
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>

      <Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingRecord ? "Edit Account" : "Add Account"}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} isLoading={saving} disabled={saving}>
              Save
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          {formAlert && (
            <div className="bg-red-50 border border-red-100 text-red-600 text-xs font-semibold p-3 rounded-lg flex items-center gap-2">
              <AlertCircle className="h-4 w-4" /> {formAlert}
            </div>
          )}

          <Input
            label="Account Name"
            placeholder="e.g. sagar"
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (e.target.value) setNameError("");
            }}
            isRequired
            error={nameError}
          />

          <Input
            label="City / Village"
            placeholder="e.g. GANDHIDHAM"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
          />

          <Input
            label="PAN No."
            value={panInput}
            maxLength={10}
            onChange={(e) => {
              setPanInput(e.target.value.toUpperCase());
              if (panError) setPanError("");
            }}
            error={panError}
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Group Name <span className="text-red-500">*</span>
            </label>
            <Select
              options={groupOptions}
              value={groupIdInput}
              onChange={(val) => {
                setGroupIdInput(val);
                if (val) setGroupError("");
              }}
              placeholder="Select Group"
              error={groupError}
            />
          </div>

          <div className="grid grid-cols-[1fr_100px] gap-2 items-end">
            <Input
              label="Opening Balance"
              type="number"
              step="0.01"
              min="0"
              value={openingBalanceInput}
              onChange={(e) => {
                setOpeningBalanceInput(e.target.value);
                if (openingBalanceError) setOpeningBalanceError("");
              }}
              error={openingBalanceError}
            />
            <Select options={DRCR_OPTIONS} value={openingTypeInput} onChange={(v) => setOpeningTypeInput(v as "Dr" | "Cr")} searchable={false} />
          </div>

          {editingRecord && (
            <div className="grid grid-cols-[1fr_100px] gap-2 items-end opacity-70">
              <Input label="Closing Balance (computed)" value={(editingRecord.currentBalance ?? 0).toFixed(2)} readOnly disabled />
              <Input value={editingRecord.currentBalanceType} readOnly disabled />
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={activeInput} onChange={(e) => setActiveInput(e.target.checked)} className="h-4 w-4 rounded border-gray-300" />
            Account Active
          </label>
        </form>
      </Dialog>

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Account"
        message={`Are you sure you want to delete the account "${deletingRecord?.name}"? This action cannot be undone.`}
      />
    </div>
  );
}
