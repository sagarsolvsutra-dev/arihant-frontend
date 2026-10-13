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
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { accountGroupService } from "@/services/accountGroupService";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

const SUPER_GROUP_OPTIONS = [
  { value: "Assets", label: "Assets" },
  { value: "Liability", label: "Liability" },
  { value: "Income", label: "Income" },
  { value: "Expense", label: "Expense" },
];

interface AccountGroupRecord {
  id: string;
  _id?: string;
  name: string;
  superGroup: string;
}

export default function AccountGroupsPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [groups, setGroups] = useState<AccountGroupRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AccountGroupRecord | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [superGroupInput, setSuperGroupInput] = useState("Assets");

  const [nameError, setNameError] = useState("");
  const [formAlert, setFormAlert] = useState("");
  const [saving, setSaving] = useState(false);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<AccountGroupRecord | null>(null);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) {
      if (isContextLoading) setIsLoading(true);
      return;
    }
    const timer = setTimeout(() => {
      loadAccountGroups();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedCompanyId, isContextLoading, page, searchQuery]);

  async function loadAccountGroups() {
    setIsLoading(true);
    const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(selectedCompanyId || "");
    if (!isValidObjectId) {
      setGroups([]);
      setIsLoading(false);
      return;
    }

    try {
      const data = await accountGroupService.getAccountGroups(selectedCompanyId, page, 10, searchQuery);
      setGroups((data.data || []).map((item: any) => ({ ...item, id: item._id })));
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "An error occurred");
      setGroups([]);
    } finally {
      setIsLoading(false);
    }
  }

  const validateForm = () => {
    let valid = true;
    setNameError("");
    setFormAlert("");

    if (!nameInput.trim()) {
      setNameError("Group Name is required");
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
      superGroup: superGroupInput,
    };

    setSaving(true);
    try {
      if (editingRecord) {
        await accountGroupService.updateAccountGroup(editingRecord.id, payload);
        toast.success("Account Group updated successfully");
      } else {
        await accountGroupService.createAccountGroup(payload);
        toast.success("Account Group created successfully");
      }
      setIsFormOpen(false);
      resetForm();
      if (!editingRecord) setPage(1);
      loadAccountGroups();
    } catch (e: any) {
      setFormAlert(e.message || "Failed to save Account Group");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (record: AccountGroupRecord) => {
    setEditingRecord(record);
    setNameInput(record.name);
    setSuperGroupInput(record.superGroup);
    setNameError("");
    setFormAlert("");
    setIsFormOpen(true);
  };

  const handleDeleteClick = (record: AccountGroupRecord) => {
    setDeletingRecord(record);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingRecord) return;
    try {
      await accountGroupService.deleteAccountGroup(deletingRecord.id);
      setIsDeleteOpen(false);
      setDeletingRecord(null);
      loadAccountGroups();
      toast.success("Account Group deleted successfully");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete Account Group");
    }
  };

  const resetForm = () => {
    setEditingRecord(null);
    setNameInput("");
    setSuperGroupInput("Assets");
    setNameError("");
    setFormAlert("");
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  const columns = [
    {
      key: "srno",
      header: "SR. NO.",
      accessor: (row: AccountGroupRecord, index: number) => index + 1,
      className: "w-[8%] text-center font-semibold text-gray-500",
    },
    {
      key: "name",
      header: "GROUP NAME",
      accessor: (row: AccountGroupRecord) => row.name,
      className: "w-[52%] font-semibold text-gray-900",
    },
    {
      key: "superGroup",
      header: "SUPER GROUP",
      accessor: (row: AccountGroupRecord) => row.superGroup,
      className: "w-[20%] text-gray-600",
    },
    {
      key: "actions",
      header: "ACTIONS",
      accessor: (row: AccountGroupRecord) => (
        <div className="flex items-center justify-center gap-2">
          {canAction("accountGroups", "edit") && <EditButton onClick={() => handleEditClick(row)} />}
          {canAction("accountGroups", "delete") && <DeleteButton onClick={() => handleDeleteClick(row)} />}
        </div>
      ),
      className: "w-[20%] text-center",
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
          <h1 className="text-lg font-bold text-gray-900">Account Groups</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Chart-of-accounts groups (Assets / Liability / Income / Expense) used by the Account master.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={loadAccountGroups} className="px-2.5 hover:bg-gray-50" title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          {canAction("accountGroups", "create") && (
            <Button
              onClick={() => {
                resetForm();
                setIsFormOpen(true);
              }}
              size="sm"
              leftIcon={<Plus size={14} />}
              className="btn-primary !px-3 !py-1.5"
            >
              Add Account Group
            </Button>
          )}
        </div>
      </div>

      <SearchInput placeholder="Search by group name..." value={searchQuery} onChange={handleSearchChange} />

      <div className="card">
        <Table
          columns={columns}
          data={groups}
          isLoading={isLoading}
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>

      <Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingRecord ? "Edit Account Group" : "Add Account Group"}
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
            label="Group Name"
            placeholder="e.g. SUNDRY CREDITORS"
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (e.target.value) setNameError("");
            }}
            isRequired
            error={nameError}
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Super Group <span className="text-red-500">*</span>
            </label>
            <Select
              options={SUPER_GROUP_OPTIONS}
              value={superGroupInput}
              onChange={setSuperGroupInput}
              searchable={false}
            />
          </div>
        </form>
      </Dialog>

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Account Group"
        message={`Are you sure you want to delete the account group "${deletingRecord?.name}"? This action cannot be undone.`}
      />
    </div>
  );
}
