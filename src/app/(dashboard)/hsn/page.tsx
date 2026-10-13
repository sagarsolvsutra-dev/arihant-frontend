"use client";

import React, { useState, useEffect } from "react";
import { EditButton, DeleteButton } from "@/components/ui/ActionButtons";
import { Plus, Search, AlertCircle, RefreshCw, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { exportListService } from "@/services/exportListService";
import { Input } from "@/components/ui/Input";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { Table } from "@/components/ui/Table";
import { Dialog } from "@/components/ui/Dialog";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { hsnService } from "@/services/hsnService";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

interface HsnCodeRecord {
  id: string;
  _id?: string;
  hsnCode: string;
  description: string;
  uqcUnit: string;
}

const uqcOptions = [
  { value: "BAG-BAGS", label: "BAG-BAGS" },
  { value: "BAL-BALE", label: "BAL-BALE" },
  { value: "BDL-BUNDLES", label: "BDL-BUNDLES" },
  { value: "BKL-BUCKLES", label: "BKL-BUCKLES" },
  { value: "BOU-BILLION OF UNITS", label: "BOU-BILLION OF UNITS" },
  { value: "BOX-BOX", label: "BOX-BOX" },
  { value: "BTL-BOTTLES", label: "BTL-BOTTLES" },
  { value: "BUN-BUNCHES", label: "BUN-BUNCHES" },
  { value: "CAN-CANS", label: "CAN-CANS" },
  { value: "CBM-CUBIC METERS", label: "CBM-CUBIC METERS" },
  { value: "CCM-CUBIC CENTIMETERS", label: "CCM-CUBIC CENTIMETERS" },
  { value: "CMS-CENTIMETERS", label: "CMS-CENTIMETERS" },
  { value: "CTN-CARTONS", label: "CTN-CARTONS" },
  { value: "DOZ-DOZENS", label: "DOZ-DOZENS" },
  { value: "DRM-DRUMS", label: "DRM-DRUMS" },
  { value: "FTS-FEET", label: "FTS-FEET" },
  { value: "GGR-GREAT GROSS", label: "GGR-GREAT GROSS" },
  { value: "GMS-GRAMMES", label: "GMS-GRAMMES" },
  { value: "GRS-GROSS", label: "GRS-GROSS" },
  { value: "GYD-GROSS YARDS", label: "GYD-GROSS YARDS" },
  { value: "KGS-KILOGRAMS", label: "KGS-KILOGRAMS" },
  { value: "KLR-KILOLITRE", label: "KLR-KILOLITRE" },
  { value: "KME-KILOMETRE", label: "KME-KILOMETRE" },
  { value: "LBS-POUNDS", label: "LBS-POUNDS" },
  { value: "LTR-LITRES", label: "LTR-LITRES" },
  { value: "MLT-MILILITRE", label: "MLT-MILILITRE" },
  { value: "MTR-METERS", label: "MTR-METERS" },
  { value: "MTS-METRIC TONNES", label: "MTS-METRIC TONNES" },
  { value: "NOS-NUMBERS", label: "NOS-NUMBERS" },
  { value: "OTH-OTHERS", label: "OTH-OTHERS" },
  { value: "PAC-PACKS", label: "PAC-PACKS" },
  { value: "PCS-PIECES", label: "PCS-PIECES" },
  { value: "QTL-QUINTAL", label: "QTL-QUINTAL" },
  { value: "ROL-ROLLS", label: "ROL-ROLLS" },
  { value: "SET-SETS", label: "SET-SETS" },
  { value: "SQF-SQUARE FEET", label: "SQF-SQUARE FEET" },
  { value: "SQM-SQUARE METERS", label: "SQM-SQUARE METERS" },
  { value: "SQY-SQUARE YARDS", label: "SQY-SQUARE YARDS" },
  { value: "TBS-TABLETS", label: "TBS-TABLETS" },
  { value: "TGM-TEN GROSS", label: "TGM-TEN GROSS" },
  { value: "THD-THOUSANDS", label: "THD-THOUSANDS" },
  { value: "TON-TONNES", label: "TON-TONNES" },
  { value: "TUB-TUBES", label: "TUB-TUBES" },
  { value: "UGS-US GALLONS", label: "UGS-US GALLONS" },
  { value: "UNT-UNITS", label: "UNT-UNITS" },
  { value: "YDS-YARDS", label: "YDS-YARDS" },
];



export default function HsnPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [hsnCodes, setHsnCodes] = useState<HsnCodeRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<HsnCodeRecord | null>(null);
  const [hsnInput, setHsnInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const [uqcInput, setUqcInput] = useState("UNT-UNITS");
  
  // Errors
  const [hsnError, setHsnError] = useState("");
  const [descError, setDescError] = useState("");
  const [formAlert, setFormAlert] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete State
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<HsnCodeRecord | null>(null);

  // Load HSN records with debounce for search
  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) {
      if (isContextLoading) setIsLoading(true);
      return;
    }
    const timer = setTimeout(() => {
      loadHsnCodes();
    }, 300);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, isContextLoading, page, searchQuery]);

  async function loadHsnCodes() {
    setIsLoading(true);
    const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(selectedCompanyId || "");

    if (!isValidObjectId) {
      setHsnCodes([]);
      setIsLoading(false);
      return;
    }

    try {
      const data = await hsnService.getHsnCodes(selectedCompanyId, page, 10, searchQuery);
      if (data.pagination) {
        setHsnCodes(data.data.map((item: any) => ({ ...item, id: item._id })));
        setTotalPages(data.pagination.totalPages || 1);
      } else {
        const list = Array.isArray(data) ? data : data.data || [];
        setHsnCodes(list.map((item: any) => ({ ...item, id: item._id })));
        setTotalPages(1);
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "An error occurred");
setHsnCodes([]);
    } finally {
      setIsLoading(false);
    }
  }

  // Handle form validations
  const validateForm = () => {
    let valid = true;
    setHsnError("");
    setDescError("");
    setFormAlert("");

    if (!hsnInput.trim()) {
      setHsnError("HSN Code is required");
      valid = false;
    } else if (!/^\d{4,8}$/.test(hsnInput)) {
      setHsnError("HSN Code must be a 4 to 8 digit number");
      valid = false;
    }

    if (!descInput.trim()) {
      setDescError("Description is required");
      valid = false;
    } else if (/[()\[\]{}|\\^%`]/.test(descInput)) {
      setDescError("Special characters like ( ), [ ], { } are not allowed");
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
      hsnCode: hsnInput.trim(),
      description: descInput.trim(),
      uqcUnit: uqcInput,
    };

    setSaving(true);
    try {
      if (editingRecord) {
        await hsnService.updateHsnCode(editingRecord.id, {
          description: payload.description,
          uqcUnit: payload.uqcUnit,
        });
        toast.success("HSN Code updated successfully");
      } else {
        await hsnService.createHsnCode(payload);
        toast.success("HSN Code created successfully");
      }
      setIsFormOpen(false);
      resetForm();
      // A new record is sorted newest-first by the backend but this list
      // doesn't navigate/remount on Add — without resetting to page 1, a
      // save made while viewing page 2+ lands invisibly at the top of a
      // page the user isn't looking at.
      if (!editingRecord) setPage(1);
      loadHsnCodes();
    } catch (e: any) {
      setFormAlert(e.message || "Failed to save HSN Code");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (record: HsnCodeRecord) => {
    setEditingRecord(record);
    setHsnInput(record.hsnCode);
    setDescInput(record.description);
    setUqcInput(record.uqcUnit);
    // Clears any validation error / backend-failure banner left over from a
    // previous failed Add/Edit attempt that was abandoned via Cancel rather
    // than fixed — otherwise it stays visible under this record's otherwise-
    // valid fields.
    setHsnError("");
    setDescError("");
    setFormAlert("");
    setIsFormOpen(true);
  };

  const handleDeleteClick = (record: HsnCodeRecord) => {
    setDeletingRecord(record);
    setIsDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingRecord) return;

    try {
      await hsnService.deleteHsnCode(deletingRecord.id);
      setIsDeleteOpen(false);
      setDeletingRecord(null);
      loadHsnCodes();
      toast.success("HSN Code deleted successfully");
    } catch (e: any) {
      toast.error(e.message || "Failed to delete HSN code");
    }
  };

  const resetForm = () => {
    setEditingRecord(null);
    setHsnInput("");
    setDescInput("");
    setUqcInput("UNT-UNITS");
    setHsnError("");
    setDescError("");
    setFormAlert("");
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  const columns = [
    {
      key: "srNo",
      header: "Sr. No.",
      align: "center" as const,
      render: (_: HsnCodeRecord, index: number) => <span>{index + 1}</span>,
    },
    { key: "hsnCode", header: "HSN Code", align: "center" as const },
    {
      key: "description",
      header: "Description",
      align: "left" as const,
      render: (row: HsnCodeRecord) => (
        <div className="max-w-md truncate font-medium text-gray-700" title={row.description}>
          {row.description}
        </div>
      ),
    },
    { key: "uqcUnit", header: "UQC - Unit", align: "center" as const },
    {
      key: "actions",
      header: "Actions",
      align: "center" as const,
      render: (row: HsnCodeRecord) => (
        <div className="flex items-center justify-center gap-1">
          {canAction("hsn", "edit") && <EditButton onClick={() => handleEditClick(row)} />}
          {canAction("hsn", "delete") && <DeleteButton onClick={() => handleDeleteClick(row)} />}
        </div>
      ),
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
          <h1 className="text-lg font-bold text-gray-900">HSN કોડ્સ લિસ્ટ (HSN Codes)</h1>
          <p className="text-xs text-gray-500 mt-0.5">Government tax rates matching HSN libraries for items.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="px-2.5 hover:bg-gray-50"
            title="Refresh"
            onClick={loadHsnCodes}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportListService.exportList("hsn", selectedCompanyId!, { search: searchQuery })} leftIcon={<FileSpreadsheet size={14} />} title="Export to Excel">
            Excel
          </Button>
          {canAction("hsn", "create") && (
            <Button
              onClick={() => {
                resetForm();
                setIsFormOpen(true);
              }}
              size="sm"
              leftIcon={<Plus size={14} />}
              className="btn-primary !px-3 !py-1.5"
            >
              Add HSN Code
            </Button>
          )}
        </div>
      </div>

      <div className="relative w-64">
        <SearchInput
          placeholder="Search HSN code or description..."
          value={searchQuery}
          onChange={handleSearchChange}
        />
      </div>

      {/* Main Table area */}
      <div className="card">
        <Table
          columns={columns}
          data={hsnCodes} 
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
        title={editingRecord ? "Edit HSN Code" : "Add HSN Code"}
        overflowVisible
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
            label="HSN Code"
            placeholder="e.g. 85071000"
            value={hsnInput}
            onChange={(e) => {
              setHsnInput(e.target.value);
              if (e.target.value) setHsnError("");
            }}
            isRequired
            error={hsnError}
            disabled={!!editingRecord}
          />

          <div className="flex flex-col gap-1">
            <Input
              label="Description"
              placeholder="kind used for starting piston engine"
              value={descInput}
              onChange={(e) => {
                setDescInput(e.target.value);
                if (e.target.value) setDescError("");
              }}
              isRequired
              error={descError}
            />
            <span className="text-[10px] text-red-500 font-semibold uppercase tracking-wider mt-1 block">
              * PLEASE DON'T USE SPECIAL CHARACTERS IN DESCRIPTION FIELD : ( ), ETC.
            </span>
          </div>

          <Select
            label="UQC - Unit"
            options={uqcOptions}
            selectedValue={uqcInput}
            onChange={(val) => setUqcInput(val)}
            isRequired
          />
        </form>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={confirmDelete}
        title="Delete HSN Code"
        message={`Are you sure you want to delete HSN Code "${deletingRecord?.hsnCode}"? This action cannot be undone.`}
        confirmText="Delete"
        variant="danger"
      />
    </div>
  );
}
