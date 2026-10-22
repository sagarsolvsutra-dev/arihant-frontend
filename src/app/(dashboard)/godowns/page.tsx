"use client";

import React, { useState, useEffect } from "react";
import {
  Plus,
  FileText,
  FileSpreadsheet,
  RefreshCw,
  Warehouse,
  CheckCircle2,
  Layers,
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
import { Select } from "@/components/ui/Select";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table } from "@/components/ui/Table";
import { Dialog } from "@/components/ui/Dialog";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { godownService } from "@/services/godownService";
import { godownGroupService } from "@/services/godownGroupService";
import { API_ENDPOINTS } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { toast } from "@/lib/toast";
import { useRouter } from "next/navigation";
import { canAction } from "@/lib/permissions";

const EXPORT_TYPES = [
  { value: "", label: "All Types" },
  { value: "purchase", label: "Purchase" },
  { value: "sale", label: "Sale" },
  { value: "purchaseReturn", label: "Purchase Return" },
  { value: "saleReturn", label: "Sale Return" },
];

interface GodownRecord {
  id?: string;
  _id: string;
  name: string;
  godownGroupId?: { _id: string; name: string } | string | null;
  isActive: boolean;
}

export default function GodownsPage() {
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  const router = useRouter();

  const [records, setRecords] = useState<GodownRecord[]>([]);
  const [allGodowns, setAllGodowns] = useState<GodownRecord[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GodownRecord | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<GodownRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewMode, changeViewMode] = useViewMode("godownsViewMode");

  // Export report controls — separate from `records` (which is paginated to 10
  // per page) so every godown is selectable regardless of which page it's on.
  const [exportGodownId, setExportGodownId] = useState("");
  const [exportType, setExportType] = useState("");

  const [name, setName] = useState("");
  const [godownGroupId, setGodownGroupId] = useState("");
  const [godownActive, setGodownActive] = useState(true);

  useEffect(() => {
    if (!companyId) return;
    godownGroupService.getGodownGroups(companyId, 1, 1000).then((res: any) => {
      const list = res.data || res || [];
      setGroups(list);
    });
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => {
      loadRecords();
    }, 300);
    return () => clearTimeout(timer);
  }, [companyId, page, searchQuery]);

  const loadRecords = async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const data = await godownService.getGodowns(companyId, page, 10, searchQuery);
      if (data.pagination) {
        setRecords((data.data || []).map((i: any) => ({ ...i, id: i._id })));
        setTotalPages(data.pagination.totalPages || 1);
      } else {
        const list = Array.isArray(data) ? data : data.data || [];
        setRecords(list.map((i: any) => ({ ...i, id: i._id })));
        setTotalPages(1);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
    // Keep the Export panel's Godown list (unpaginated) in sync with any
    // add/edit/delete made through this page.
    godownService.getGodowns(companyId, 1, 1000).then((res: any) => {
      setAllGodowns(res.data || res || []);
    });
  };

  const resetForm = () => {
    setName("");
    setGodownGroupId("");
    setGodownActive(true);
    setEditingRecord(null);
  };

  const openAdd = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (record: GodownRecord) => {
    setEditingRecord(record);
    setName(record.name || "");
    setGodownGroupId(typeof record.godownGroupId === "string" ? record.godownGroupId : record.godownGroupId?._id || "");
    setGodownActive(record.isActive ?? true);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !name.trim()) return;
    setSaving(true);
    try {
      const payload: any = {
        companyId,
        name: name.trim(),
        godownGroupId: godownGroupId || null,
        isActive: godownActive,
      };

      if (editingRecord?._id) {
        await godownService.updateGodown(editingRecord._id, payload);
      } else {
        await godownService.createGodown(payload);
      }
      setFormOpen(false);
      resetForm();
      loadRecords();
      toast.success("Saved successfully");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingRecord?._id) return;
    try {
      await godownService.deleteGodown(deletingRecord._id);
      loadRecords();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to delete");
    } finally {
      setIsDeleteOpen(false);
      setDeletingRecord(null);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  // Fetched as a blob and saved via a throwaway <a download> rather than
  // window.open()'d — window.open() is what caused a real bug where a
  // blocked/hijacked popup could fall back to navigating the current tab,
  // which looked like the whole page refreshing. See lib/download.ts.
  const handleExport = async (format: "pdf" | "excel") => {
    if (!companyId) return;
    // No Godown picked → "all" tells the backend to export across every godown
    // in the company (adding its own Godown column to the report) instead of
    // requiring a specific one. Same "all" fallback for Type — no selection
    // exports every transaction type as a combined multi-section report.
    const url = `${API_ENDPOINTS.GODOWNS}/${exportGodownId || "all"}/export?companyId=${companyId}&type=${exportType || "all"}&format=${format}`;
    try {
      await downloadFile(url, `godown_export.${format === "pdf" ? "pdf" : "xlsx"}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to export");
    }
  };

  // Group name for a record — shared by the table cell, the cards' chip and
  // the stat strip so the three can never disagree.
  const groupName = (r: GodownRecord) =>
    (typeof r.godownGroupId === "object" ? r.godownGroupId?.name : "") || "";

  // Computed from `allGodowns` (the unpaginated list the Export panel already
  // keeps in sync) rather than the current page, so these are genuine
  // company-wide figures instead of "what's on this page".
  const statTiles = (() => {
    const total = allGodowns.length;
    const active = allGodowns.filter((g) => g.isActive).length;
    const groupCount = new Set(allGodowns.map((g) => groupName(g)).filter(Boolean)).size;
    const ungrouped = allGodowns.filter((g) => !groupName(g)).length;
    return [
      {
        label: "Total godowns",
        value: total,
        icon: <Warehouse className="h-[18px] w-[18px]" />,
        role: "brand" as const,
      },
      {
        label: "Active",
        value: active,
        icon: <CheckCircle2 className="h-[18px] w-[18px]" />,
        role: "success" as const,
      },
      {
        label: "Groups used",
        value: groupCount,
        icon: <Layers className="h-[18px] w-[18px]" />,
        role: "info" as const,
      },
      {
        label: "Ungrouped",
        value: ungrouped,
        icon: <AlertTriangle className="h-[18px] w-[18px]" />,
        // Only reads as a problem when there actually is one.
        role: (ungrouped > 0 ? "warning" : "info") as "warning" | "info",
        hint: ungrouped > 0 ? "No godown group set" : undefined,
      },
    ];
  })();

  const columns = [
    {
      key: "name",
      sortable: true,
      sortValue: (r: GodownRecord) => r.name,
      header: "Godown Name",
      primary: true,
      render: (r: GodownRecord) => (
        <div className="flex items-center gap-2.5">
          <AvatarLetter name={r.name} />
          <div className="min-w-0">
            <div className="font-semibold text-ink truncate">{r.name}</div>
            <div className="text-[11px] text-ink-muted truncate">{groupName(r) || "Ungrouped"}</div>
          </div>
        </div>
      ),
    },
    { key: "group", header: "Group", sortable: true, sortValue: (r: GodownRecord) => groupName(r), accessor: (r: GodownRecord) => groupName(r) || "-" },
    {
      key: "status",
      header: "Status",
      align: "center" as const,
      accessor: (r: GodownRecord) => (
        <span className={`badge-soft ${r.isActive ? "badge-soft-success" : "badge-soft-neutral"}`}>
          {r.isActive ? "Active" : "Inactive"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center" as const,
      accessor: (r: GodownRecord) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          {canAction("godowns", "edit") && <EditButton onClick={() => openEdit(r)} />}
          {canAction("godowns", "delete") && <DeleteButton onClick={() => { setDeletingRecord(r); setIsDeleteOpen(true); }} />}
        </div>
      ),
    },
  ];

  if (!companyId) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-ink-muted">Please select a company first.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: "Masters" }, { label: "Inventory" }]}
        title="Godowns"
        subtitle="Manage godowns/warehouses"
        actions={
          <>
            <ViewToggle mode={viewMode} onChange={changeViewMode} />
            <Button variant="outline" size="sm" onClick={loadRecords} className="px-2.5" title="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
            {canAction("godowns", "create") && (
              <Button onClick={openAdd} size="sm" leftIcon={<Plus size={14} />}>
                Add Godown
              </Button>
            )}
          </>
        }
      />

      <StatTiles tiles={statTiles} isLoading={loading} />

      {/* Search + Export Report panel — kept exactly as it was: Search on the
          left, then the Godown/Type selects and the PDF/Excel buttons pushed
          to the right edge of the same row. */}
      <div className="flex flex-col lg:flex-row lg:items-end gap-4 lg:gap-6">
          <div className="lg:w-72">
            <label className="block text-xs font-medium text-gray-500 mb-1 lg:hidden">Search</label>
            <SearchInput
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Search godowns..."
              className="!py-1.5 !text-xs"
            />
          </div>

          <div className="flex-1 flex flex-col sm:flex-row sm:items-end sm:justify-end gap-3">
            <div className="w-40">
              <label className="block text-xs font-medium text-gray-500 mb-1">Godown</label>
              <Select
                options={[
                  { value: "", label: "All Godowns" },
                  ...allGodowns.map((g) => ({ value: g._id, label: g.name })),
                ]}
                value={exportGodownId}
                onChange={setExportGodownId}
                placeholder="All Godowns"
                className="!py-1.5 !text-xs"
              />
            </div>
            <div className="w-40">
              <label className="block text-xs font-medium text-gray-500 mb-1">Type</label>
              <Select
                options={EXPORT_TYPES}
                value={exportType}
                onChange={setExportType}
                searchable={false}
                className="!py-1.5 !text-xs"
              />
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExport("pdf")}
                leftIcon={<FileText size={14} />}
              >
                PDF
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExport("excel")}
                leftIcon={<FileSpreadsheet size={14} />}
              >
                Excel
              </Button>
            </div>
          </div>
      </div>

      {viewMode === "list" ? (
        <div className="card">
          <Table
            columns={columns}
            data={records}
            isLoading={loading}
            emptyMessage="No godowns found"
            onRowClick={(r) => router.push(`/godowns/stock/${r._id}`)}
            pagination={{
              currentPage: page,
              totalPages,
              onPageChange: setPage,
            }}
          />
        </div>
      ) : (
        <>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={`sk-${i}`} className="product-card animate-pulse">
                  <div className="h-[90px] bg-brand-50" />
                  <div className="p-4 space-y-3">
                    <div className="h-4 w-2/3 rounded bg-line" />
                    <div className="h-3 w-1/2 rounded bg-line" />
                    <div className="h-3 w-full rounded bg-line" />
                  </div>
                </div>
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="card px-4 py-16 text-center text-ink-faint text-sm">No godowns found</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {records.map((r) => (
                <div
                  key={r._id}
                  className="product-card cursor-pointer"
                  onClick={() => router.push(`/godowns/stock/${r._id}`)}
                >
                  <div className="flex items-center justify-between px-4 pt-4 pb-3">
                    <span className="badge-soft badge-soft-brand">{groupName(r) || "Ungrouped"}</span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                        r.isActive ? "text-success-700" : "text-ink-faint"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${r.isActive ? "bg-success-600" : "bg-neutral-300"}`}
                      />
                      {r.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="product-card-media mx-4 h-[90px] rounded-lg">
                    <Warehouse className="h-7 w-7" strokeWidth={1.5} />
                  </div>

                  <div className="p-4 flex flex-col flex-1">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarLetter name={r.name} />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-ink leading-snug truncate">{r.name}</h3>
                        <p className="text-[11px] text-ink-muted truncate">
                          {groupName(r) ? `Group · ${groupName(r)}` : "No group assigned"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 mt-3 border-t border-line">
                      <span className="text-[11px] text-ink-muted">View stock</span>
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {canAction("godowns", "edit") && (
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            title="Edit"
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-brand-50 text-brand-700 hover:bg-brand-100 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canAction("godowns", "delete") && (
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
              ))}
            </div>
          )}

          {/* Deliberately NOT a <Table> rendered with empty data just to borrow
              its pagination bar — Table auto-steps the page back when it gets
              an empty dataset, which would fight this grid's paging. Small
              standalone control instead (same as items/page.tsx). */}
          {totalPages > 1 && (
            <div className="card flex items-center justify-center gap-1.5 p-4 text-sm font-medium">
              <button
                type="button"
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="px-3 py-1.5 border border-line rounded text-ink-muted disabled:opacity-40 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 transition-colors"
              >
                ‹ Back
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => Math.abs(p - page) <= 2 || p === 1 || p === totalPages)
                .map((p, idx, arr) => (
                  <React.Fragment key={p}>
                    {idx > 0 && p - arr[idx - 1] > 1 && <span className="px-1 text-ink-faint">…</span>}
                    <button
                      type="button"
                      onClick={() => setPage(p)}
                      className={`px-3 py-1.5 border rounded transition-colors ${
                        p === page
                          ? "bg-gradient-to-br from-brand-600 to-brand-700 text-ink-invert border-brand-700 shadow-sm"
                          : "border-line hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 text-ink-muted"
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                ))}
              <button
                type="button"
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
                className="px-3 py-1.5 border border-line rounded text-ink-muted disabled:opacity-40 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 transition-colors"
              >
                Next ›
              </button>
            </div>
          )}
        </>
      )}

      <Dialog
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          resetForm();
        }}
        title={editingRecord ? "Edit Godown" : "Add Godown"}
        overflowVisible
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Godown Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Group</label>
            <Select
              options={groups.map((g) => ({ value: g._id, label: g.name }))}
              value={godownGroupId}
              onChange={setGodownGroupId}
              placeholder="Select Godown Group"
            />
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={godownActive}
              onChange={(e) => setGodownActive(e.target.checked)}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">Active</span>
          </label>
          <div className="flex gap-3 justify-end pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {editingRecord ? "Update" : "Create"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingRecord(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Godown"
        message={`Delete "${deletingRecord?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
}
