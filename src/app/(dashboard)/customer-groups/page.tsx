"use client";

import React, { useState, useEffect } from "react";
import { Plus, Search, AlertCircle, RefreshCw, FileSpreadsheet } from "lucide-react";
import { EditButton, DeleteButton } from "@/components/ui/ActionButtons";
import { Button } from "@/components/ui/Button";
import { exportListService } from "@/services/exportListService";
import { Input } from "@/components/ui/Input";
import { Table } from "@/components/ui/Table";
import { SearchInput } from "@/components/ui/SearchInput";
import { Dialog } from "@/components/ui/Dialog";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { customerGroupService } from "@/services/customerGroupService";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

interface CustomerGroupRecord {
  id: string;
  _id?: string;
  name: string;
  zoneNo?: string;
}

export default function CustomerGroupsPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [groups, setGroups] = useState<CustomerGroupRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CustomerGroupRecord | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [zoneInput, setZoneInput] = useState("");

  // Errors
  const [nameError, setNameError] = useState("");
  const [formAlert, setFormAlert] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete State
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<CustomerGroupRecord | null>(null);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) {
      if (isContextLoading) setIsLoading(true);
      return;
    }
    const timer = setTimeout(() => {
      loadCustomerGroups();
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedCompanyId, isContextLoading, page, searchQuery]);

  async function loadCustomerGroups() {
    setIsLoading(true);
    const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(selectedCompanyId || "");

    if (!isValidObjectId) {
      setGroups([]);
      setIsLoading(false);
      return;
    }

    try {
      const data = await customerGroupService.getCustomerGroups(selectedCompanyId, page, 10, searchQuery);
      if (data.pagination) {
        setGroups(data.data.map((item: any) => ({ ...item, id: item._id })));
        setTotalPages(data.pagination.totalPages || 1);
      } else {
        const list = Array.isArray(data) ? data : data.data || [];
        setGroups(list.map((item: any) => ({ ...item, id: item._id })));
        setTotalPages(1);
      }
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
      companyId: selectedCompanyId,
      name: nameInput.trim(),
      // "" not undefined — the backend's updateCustomerGroup reads this as
      // `if (zoneNo !== undefined) ...`, so `undefined` silently dropped the key
      // from the JSON body, making an already-set Zone No. impossible to clear.
      zoneNo: zoneInput.trim(),
    };

    setSaving(true);
    try {
      if (editingRecord) {
        await customerGroupService.updateCustomerGroup(editingRecord.id, payload);
        toast.success("Customer Group updated successfully");
      } else {
        await customerGroupService.createCustomerGroup(payload);
        toast.success("Customer Group created successfully");
      }
      setIsFormOpen(false);
      resetForm();
      if (!editingRecord) setPage(1);
      loadCustomerGroups();
    } catch (e: any) {
      setFormAlert(e.message || "Failed to save Customer Group");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (record: CustomerGroupRecord) => {
    setEditingRecord(record);
    setNameInput(record.name);
    setZoneInput(record.zoneNo || "");
    setNameError("");
    setFormAlert("");
    setIsFormOpen(true);
  };

  const handleDeleteClick = (record: CustomerGroupRecord) => {
    setDeletingRecord(record);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingRecord) return;

    try {
      await customerGroupService.deleteCustomerGroup(deletingRecord.id);
      setIsDeleteOpen(false);
      setDeletingRecord(null);
      loadCustomerGroups();
      toast.success("Customer Group deleted successfully");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete customer group");
    }
  };

  const resetForm = () => {
    setEditingRecord(null);
    setNameInput("");
    setZoneInput("");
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
      accessor: (row: CustomerGroupRecord, index: number) => index + 1,
      className: "w-[8%] text-center font-semibold text-gray-500",
    },
    {
      key: "name",
      header: "GROUP NAME",
      accessor: (row: CustomerGroupRecord) => row.name,
      className: "w-[55%] font-semibold text-gray-900",
    },
    {
      key: "zoneNo",
      header: "ZONE NO.",
      accessor: (row: CustomerGroupRecord) => row.zoneNo || "-",
      className: "w-[17%] text-gray-600",
    },
    {
      key: "actions",
      header: "ACTIONS",
      accessor: (row: CustomerGroupRecord) => (
        <div className="flex items-center justify-center gap-2">
          {canAction("customerGroups", "edit") && <EditButton onClick={() => handleEditClick(row)} />}
          {canAction("customerGroups", "delete") && <DeleteButton onClick={() => handleDeleteClick(row)} />}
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
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-gray-900">
            Customer Groups (કસ્ટમર ગ્રુપ્સ લિસ્ટ)
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Group customers geographically or commercially for reporting and operations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={loadCustomerGroups}
            className="px-2.5 hover:bg-gray-50"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportListService.exportList("customer-groups", selectedCompanyId!, { search: searchQuery })} leftIcon={<FileSpreadsheet size={14} />} title="Export to Excel">
            Excel
          </Button>
          {canAction("customerGroups", "create") && (
            <Button
              onClick={() => {
                resetForm();
                setIsFormOpen(true);
              }}
              size="sm"
              leftIcon={<Plus size={14} />}
              className="btn-primary !px-3 !py-1.5"
            >
              Add Customer Group
            </Button>
          )}
        </div>
      </div>

      {/* Search Input */}
      <SearchInput
        placeholder="Search by group name or zone..."
        value={searchQuery}
        onChange={handleSearchChange}
      />

      {/* Main Table area */}
      <div className="card">
        <Table
          columns={columns} 
          data={groups} 
          isLoading={isLoading} 
          pagination={{
            currentPage: page,
            totalPages,
            onPageChange: setPage
          }}
        />
      </div>

      {/* Add / Edit Form Dialog */}
      <Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingRecord ? "Edit Customer Group" : "Add Customer Group"}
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
            placeholder="e.g. VALSAD"
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (e.target.value) setNameError("");
            }}
            isRequired
            error={nameError}
          />

          <Input
            label="Zone No."
            placeholder="e.g. Zone-A"
            value={zoneInput}
            onChange={(e) => setZoneInput(e.target.value)}
          />
        </form>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Customer Group"
        message={`Are you sure you want to delete the customer group "${deletingRecord?.name}"? This action cannot be undone.`}
      />
    </div>
  );
}
