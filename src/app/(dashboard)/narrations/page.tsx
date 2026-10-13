"use client";

import React, { useState, useEffect } from "react";
import { Plus, AlertCircle, RefreshCw } from "lucide-react";
import { EditButton, DeleteButton } from "@/components/ui/ActionButtons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Table } from "@/components/ui/Table";
import { SearchInput } from "@/components/ui/SearchInput";
import { Dialog } from "@/components/ui/Dialog";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { narrationService } from "@/services/narrationService";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

interface NarrationRecord {
  id: string;
  _id?: string;
  type: string;
  code: string;
  isActive?: boolean;
}

export default function NarrationsPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [narrations, setNarrations] = useState<NarrationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<NarrationRecord | null>(null);
  const [typeInput, setTypeInput] = useState("");
  const [codeInput, setCodeInput] = useState("");

  const [typeError, setTypeError] = useState("");
  const [codeError, setCodeError] = useState("");
  const [formAlert, setFormAlert] = useState("");
  const [saving, setSaving] = useState(false);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<NarrationRecord | null>(null);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) {
      if (isContextLoading) setIsLoading(true);
      return;
    }
    const timer = setTimeout(() => {
      loadNarrations();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedCompanyId, isContextLoading, page, searchQuery]);

  async function loadNarrations() {
    setIsLoading(true);
    const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(selectedCompanyId || "");
    if (!isValidObjectId) {
      setNarrations([]);
      setIsLoading(false);
      return;
    }

    try {
      const data = await narrationService.getNarrations(selectedCompanyId, page, 10, searchQuery);
      setNarrations((data.data || []).map((item: any) => ({ ...item, id: item._id })));
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "An error occurred");
      setNarrations([]);
    } finally {
      setIsLoading(false);
    }
  }

  const validateForm = () => {
    let valid = true;
    setTypeError("");
    setCodeError("");
    setFormAlert("");

    if (!typeInput.trim()) {
      setTypeError("Type is required");
      valid = false;
    }
    if (!codeInput.trim()) {
      setCodeError("Code is required");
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
      type: typeInput.trim(),
      code: codeInput.trim(),
    };

    setSaving(true);
    try {
      if (editingRecord) {
        await narrationService.updateNarration(editingRecord.id, payload);
        toast.success("Narration updated successfully");
      } else {
        await narrationService.createNarration(payload);
        toast.success("Narration created successfully");
      }
      setIsFormOpen(false);
      resetForm();
      if (!editingRecord) setPage(1);
      loadNarrations();
    } catch (e: any) {
      setFormAlert(e.message || "Failed to save Narration");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (record: NarrationRecord) => {
    setEditingRecord(record);
    setTypeInput(record.type);
    setCodeInput(record.code);
    setTypeError("");
    setCodeError("");
    setFormAlert("");
    setIsFormOpen(true);
  };

  const handleDeleteClick = (record: NarrationRecord) => {
    setDeletingRecord(record);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingRecord) return;
    try {
      await narrationService.deleteNarration(deletingRecord.id);
      setIsDeleteOpen(false);
      setDeletingRecord(null);
      loadNarrations();
      toast.success("Narration deleted successfully");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete Narration");
    }
  };

  const resetForm = () => {
    setEditingRecord(null);
    setTypeInput("");
    setCodeInput("");
    setTypeError("");
    setCodeError("");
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
      accessor: (row: NarrationRecord, index: number) => index + 1,
      className: "w-[8%] text-center font-semibold text-gray-500",
    },
    {
      key: "type",
      header: "TYPE",
      accessor: (row: NarrationRecord) => row.type,
      className: "w-[36%] font-semibold text-gray-900",
    },
    {
      key: "code",
      header: "CODE",
      accessor: (row: NarrationRecord) => row.code,
      className: "w-[36%] text-gray-600",
    },
    {
      key: "actions",
      header: "ACTIONS",
      accessor: (row: NarrationRecord) => (
        <div className="flex items-center justify-center gap-2">
          {canAction("narrations", "edit") && <EditButton onClick={() => handleEditClick(row)} />}
          {canAction("narrations", "delete") && <DeleteButton onClick={() => handleDeleteClick(row)} />}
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
          <h1 className="text-lg font-bold text-gray-900">Narrations</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Reusable reference tags (UTR, Cheque No., Account, ...) — attach one or more to an Expense, Payment, or Bank Transfer.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={loadNarrations} className="px-2.5 hover:bg-gray-50" title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          {canAction("narrations", "create") && (
            <Button
              onClick={() => {
                resetForm();
                setIsFormOpen(true);
              }}
              size="sm"
              leftIcon={<Plus size={14} />}
              className="btn-primary !px-3 !py-1.5"
            >
              Add Narration
            </Button>
          )}
        </div>
      </div>

      <SearchInput placeholder="Search by type or code..." value={searchQuery} onChange={handleSearchChange} />

      <div className="card">
        <Table
          columns={columns}
          data={narrations}
          isLoading={isLoading}
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>

      <Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingRecord ? "Edit Narration" : "Add Narration"}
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
            label="Type"
            placeholder="e.g. UTR, Cheque No., Account"
            value={typeInput}
            onChange={(e) => {
              setTypeInput(e.target.value);
              if (e.target.value) setTypeError("");
            }}
            isRequired
            error={typeError}
          />

          <Input
            label="Code"
            placeholder="e.g. ABC123XYZ"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (e.target.value) setCodeError("");
            }}
            isRequired
            error={codeError}
          />
        </form>
      </Dialog>

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Narration"
        message={`Are you sure you want to delete the narration "${deletingRecord?.type}: ${deletingRecord?.code}"? This action cannot be undone.`}
      />
    </div>
  );
}
