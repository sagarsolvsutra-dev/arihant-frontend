"use client";

import React, { useState, useEffect, useRef } from "react";
import { EditButton, DeleteButton, LedgerButton } from "@/components/ui/ActionButtons";
import {
  Plus,
  RefreshCw,
  FileSpreadsheet,
  Building2,
  CheckCircle2,
  FileText,
  CalendarClock,
  Pencil,
  Trash2,
  BookOpen,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatTiles } from "@/components/ui/StatTiles";
import { ViewToggle, useViewMode } from "@/components/ui/ViewToggle";
import { AvatarLetter } from "@/components/ui/Toggle";
import { Button } from "@/components/ui/Button";
import { exportListService } from "@/services/exportListService";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table } from "@/components/ui/Table";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { supplierService } from "@/services/supplierService";
import { useRouter } from "next/navigation";
import { canAction } from "@/lib/permissions";

interface SupplierRecord {
  id?: string;
  _id: string;
  name: string;
  gstNo?: string;
  phone?: string;
  phone2?: string;
  mobile?: string;
  contactPerson?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  isActive: boolean;
  balanceMethod?: string;
  creditDays?: number;
  // The list endpoint already `.populate("supplierGroupId", "name")`s this, so
  // the group chip needs no extra request.
  supplierGroupId?: { _id: string; name: string } | string;
}

// Group name for a record — used by both the table's name cell and the card chip.
const groupName = (r: SupplierRecord) =>
  (typeof r.supplierGroupId === "object" ? r.supplierGroupId?.name : "") || "";

export default function SuppliersPage() {
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  const router = useRouter();

  const [records, setRecords] = useState<SupplierRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<SupplierRecord | null>(null);
  const [viewMode, changeViewMode] = useViewMode("suppliersViewMode");

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => {
      loadRecords();
    }, 300);
    return () => clearTimeout(timer);
  }, [companyId, page, searchQuery]);

  // See customers/page.tsx's identical guard for the full rationale — stops a
  // slower, earlier search response from overwriting a faster, later one.
  const requestSeqRef = useRef(0);

  const loadRecords = async () => {
    if (!companyId) return;
    const mySeq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const data = await supplierService.getSuppliers(companyId, page, 10, searchQuery);
      if (requestSeqRef.current !== mySeq) return;
      if (data.pagination) {
        setRecords((data.data || []).map((i: any) => ({ ...i, id: i._id })));
        setTotalPages(data.pagination.totalPages || 1);
      } else {
        const list = Array.isArray(data) ? data : data.data || [];
        setRecords(list.map((i: any) => ({ ...i, id: i._id })));
        setTotalPages(1);
      }
    } catch (err) {
      if (requestSeqRef.current !== mySeq) return;
      console.error(err);
    } finally {
      if (requestSeqRef.current === mySeq) setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingRecord?._id) return;
    try {
      await supplierService.deleteSupplier(deletingRecord._id);
      loadRecords();
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeleteOpen(false);
      setDeletingRecord(null);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  // Stat tiles are computed from the CURRENT PAGE's records only — the list
  // endpoint is paginated, so these describe what's on screen rather than
  // claiming to be company-wide totals.
  const statTiles = (() => {
    const active = records.filter((r) => r.isActive).length;
    const withGst = records.filter((r) => !!(r.gstNo || "").trim()).length;
    const withCreditDays = records.filter((r) => (r.creditDays || 0) > 0).length;
    return [
      {
        label: "Suppliers on page",
        value: records.length,
        icon: <Building2 className="h-[18px] w-[18px]" />,
        role: "brand" as const,
      },
      {
        label: "Active",
        value: active,
        icon: <CheckCircle2 className="h-[18px] w-[18px]" />,
        role: "success" as const,
      },
      {
        label: "GST on file",
        value: withGst,
        icon: <FileText className="h-[18px] w-[18px]" />,
        role: "accent" as const,
        hint: withGst < records.length ? `${records.length - withGst} without GST No.` : undefined,
      },
      {
        label: "Credit terms set",
        value: withCreditDays,
        icon: <CalendarClock className="h-[18px] w-[18px]" />,
        role: "info" as const,
      },
    ];
  })();

  const columns = [
    {
      key: "name",
      sortable: true,
      sortValue: (r: SupplierRecord) => r.name,
      header: "Name",
      primary: true,
      render: (r: SupplierRecord) => (
        <div className="flex items-center gap-2.5">
          <AvatarLetter name={r.name} />
          <div className="min-w-0">
            <div className="font-semibold text-ink truncate">{r.name}</div>
            <div className="text-[11px] text-ink-muted">{groupName(r) || "No group"}</div>
          </div>
        </div>
      ),
    },
    { key: "gst", header: "GST", accessor: (r: SupplierRecord) => r.gstNo || "-" },
    { key: "phone", header: "Phone", accessor: (r: SupplierRecord) => r.phone || "-" },
    { key: "city", header: "City", sortable: true, sortValue: (r: SupplierRecord) => r.city, accessor: (r: SupplierRecord) => r.city || "-" },
    {
      key: "status",
      header: "Status",
      // Deliberately a STATIC badge, not a Toggle — unlike Customers/Items the
      // Suppliers list has no in-place status toggle by design.
      accessor: (r: SupplierRecord) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${r.isActive ? "bg-success-100 text-success-700" : "bg-danger-100 text-danger-600"
            }`}
        >
          {r.isActive ? "Active" : "Inactive"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      accessor: (r: SupplierRecord) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          <LedgerButton onClick={() => router.push(`/suppliers/ledger/${r._id}`)} />
          {canAction("suppliers", "edit") && <EditButton onClick={() => router.push(`/suppliers/edit/${r._id}`)} />}
          {canAction("suppliers", "delete") && <DeleteButton onClick={() => { setDeletingRecord(r); setIsDeleteOpen(true); }} />}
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
        breadcrumbs={[{ label: "Masters" }, { label: "Suppliers" }]}
        title="Suppliers"
        subtitle="Manage supplier accounts"
        actions={
          <>
            <ViewToggle mode={viewMode} onChange={changeViewMode} />
            <Button variant="outline" size="sm" onClick={loadRecords} className="px-2.5" title="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportListService.exportList("suppliers", companyId!, { search: searchQuery })} leftIcon={<FileSpreadsheet size={14} />} title="Export to Excel">
              Excel
            </Button>
            {canAction("suppliers", "create") && (
              <Button onClick={() => router.push("/suppliers/add")} size="sm" leftIcon={<Plus size={14} />}>
                Add Supplier
              </Button>
            )}
          </>
        }
      />

      <StatTiles tiles={statTiles} isLoading={loading} />

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-end gap-3">
        <div className="lg:w-80 shrink-0">
          <SearchInput value={searchQuery} onChange={handleSearchChange} placeholder="Search suppliers..." />
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="card">
          <Table
            columns={columns}
            data={records}
            isLoading={loading}
            emptyMessage="No suppliers found"
            onRowClick={(r) => router.push(`/suppliers/purchases/${r._id}`)}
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
                  <div className="p-4 space-y-3">
                    <div className="h-8 w-8 rounded-lg bg-line" />
                    <div className="h-4 w-2/3 rounded bg-line" />
                    <div className="h-3 w-1/2 rounded bg-line" />
                    <div className="h-3 w-1/3 rounded bg-line" />
                  </div>
                </div>
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="card px-4 py-16 text-center text-ink-faint text-sm">No suppliers found</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {records.map((r) => {
                const group = groupName(r);
                return (
                  <div
                    key={r._id}
                    className="product-card cursor-pointer"
                    onClick={() => router.push(`/suppliers/purchases/${r._id}`)}
                  >
                    <div className="p-4 flex flex-col flex-1">
                      {/* Name + status */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarLetter name={r.name} />
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-ink leading-snug truncate">{r.name}</h3>
                            <p className="text-[11px] text-ink-muted mt-0.5 truncate">
                              {r.contactPerson || "No contact person"}
                            </p>
                          </div>
                        </div>
                        {/* Static indicator — Suppliers has no status toggle by design. */}
                        <span
                          className={`inline-flex items-center gap-1.5 shrink-0 text-[11px] font-semibold ${r.isActive ? "text-success-700" : "text-ink-faint"
                            }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${r.isActive ? "bg-success-600" : "bg-neutral-300"}`} />
                          {r.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      {group && (
                        <div className="mt-3">
                          <span className="badge-soft badge-soft-brand">{group}</span>
                        </div>
                      )}

                      <div className="mt-3 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-ink-muted">City</span>
                          <span className="text-ink font-medium truncate">{r.city || "—"}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-ink-muted">Phone</span>
                          <span className="text-ink font-medium tabular-nums truncate">{r.phone || "—"}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-ink-muted">GST No.</span>
                          <span className="text-ink font-medium truncate">{r.gstNo || "—"}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 mt-auto border-t border-line">
                        <span className="text-[11px] text-ink-muted">
                          {(r.creditDays || 0) > 0 ? `${r.creditDays} credit days` : "No credit terms"}
                        </span>
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => router.push(`/suppliers/ledger/${r._id}`)}
                            title="View Ledger"
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-success-100 text-success-700 hover:bg-success-200 transition-colors"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                          </button>
                          {canAction("suppliers", "edit") && (
                            <button
                              type="button"
                              onClick={() => router.push(`/suppliers/edit/${r._id}`)}
                              title="Edit"
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-brand-50 text-brand-700 hover:bg-brand-100 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canAction("suppliers", "delete") && (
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

          {/* Deliberately NOT a <Table> rendered with empty data just to borrow
              its pagination bar — Table auto-steps the page back when it gets
              an empty dataset (see its own effect), which would fight this
              grid's paging. Small standalone control instead. */}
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
                      className={`px-3 py-1.5 border rounded transition-colors ${p === page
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

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingRecord(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Supplier"
        message={`Delete "${deletingRecord?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
}
