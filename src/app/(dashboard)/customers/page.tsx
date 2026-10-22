"use client";

import React, { useState, useEffect, useRef } from "react";
import { EditButton, DeleteButton, LedgerButton } from "@/components/ui/ActionButtons";
import {
  Plus,
  RefreshCw,
  FileSpreadsheet,
  Users,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Pencil,
  Trash2,
  BookOpen,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatTiles } from "@/components/ui/StatTiles";
import { ViewToggle, useViewMode } from "@/components/ui/ViewToggle";
import { Toggle, AvatarLetter } from "@/components/ui/Toggle";
import { Button } from "@/components/ui/Button";
import { exportListService } from "@/services/exportListService";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { Table } from "@/components/ui/Table";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { customerService } from "@/services/customerService";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

interface CustomerRecord {
  id?: string;
  _id: string;
  name: string;
  customerGroupId?: { _id: string; name: string } | null;
  customerType?: string;
  gstNo?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  pincode?: string;
  zoneNo?: string;
  isActive: boolean;
  creditLimit?: number;
  creditDays?: number;
  isOverdue?: boolean;
  openingBalance?: number;
}

export default function CustomersPage() {
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  const router = useRouter();

  const [records, setRecords] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [customerTypeFilter, setCustomerTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<CustomerRecord | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [viewMode, changeViewMode] = useViewMode("customersViewMode");

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => {
      loadRecords();
    }, 300);
    return () => clearTimeout(timer);
  }, [companyId, page, searchQuery, customerTypeFilter]);

  // Guards against a slower earlier request's response overwriting a faster
  // later one (e.g. typing "ab" then quickly backspacing to "ax" — if "ab"'s
  // response arrives after "ax"'s, it would otherwise silently clobber the
  // already-rendered, already-correct "ax" results).
  const requestSeqRef = useRef(0);

  const loadRecords = async () => {
    if (!companyId) return;
    const mySeq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const data = await customerService.getCustomers(companyId, page, 10, searchQuery, customerTypeFilter);
      if (requestSeqRef.current !== mySeq) return;
      if (data.pagination) {
        setRecords((data.data || []).map((i: any) => ({ ...i, id: i._id })));
        setTotalPages(data.pagination.totalPages || 1);
      } else {
        const list = Array.isArray(data) ? data : data.data || [];
        setRecords(list.map((i: any) => ({ ...i, id: i._id })));
        setTotalPages(1);
      }
    } catch (err: any) {
      if (requestSeqRef.current !== mySeq) return;
      console.error(err);
      toast.error(err.message || "An error occurred");
} finally {
      if (requestSeqRef.current === mySeq) setLoading(false);
    }
  };

  const toggleActive = async (r: CustomerRecord) => {
    if (togglingIds.has(r._id)) return;
    setTogglingIds((prev) => new Set(prev).add(r._id));
    const nextActive = !r.isActive;
    try {
      await customerService.updateCustomer(r._id, { isActive: nextActive });
      setRecords((prev) => prev.map((it) => (it._id === r._id ? { ...it, isActive: nextActive } : it)));
      toast.success(`Customer marked ${nextActive ? "Active" : "Inactive"}`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to update status");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(r._id);
        return next;
      });
    }
  };

  const confirmDelete = async () => {
    if (!deletingRecord?._id) return;
    try {
      await customerService.deleteCustomer(deletingRecord._id);
      loadRecords();
      toast.success("Deleted successfully");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "An error occurred");
} finally {
      setIsDeleteOpen(false);
      setDeletingRecord(null);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  const handleTypeFilterChange = (val: string) => {
    setCustomerTypeFilter(val);
    setPage(1);
  };

  // Group name for a record — used by the table cell and card view.
  const groupName = (r: CustomerRecord) => r.customerGroupId?.name || "";

  const statTiles = (() => {
    const active = records.filter((r) => r.isActive).length;
    const overdue = records.filter((r) => r.isOverdue).length;
    const withCreditLimit = records.filter((r) => (r.creditLimit || 0) > 0).length;
    return [
      {
        label: "Customers on page",
        value: records.length,
        icon: <Users className="h-[18px] w-[18px]" />,
        role: "brand" as const,
      },
      {
        label: "Active",
        value: active,
        icon: <CheckCircle2 className="h-[18px] w-[18px]" />,
        role: "success" as const,
      },
      {
        label: "Overdue",
        value: overdue,
        icon: <AlertTriangle className="h-[18px] w-[18px]" />,
        // Only reads as a problem when there actually is one.
        role: (overdue > 0 ? "danger" : "info") as "danger" | "info",
        hint: overdue > 0 ? "Past credit-days due" : undefined,
      },
      {
        label: "Credit limit set",
        value: withCreditLimit,
        icon: <CreditCard className="h-[18px] w-[18px]" />,
        role: "accent" as const,
        hint: `${records.length - withCreditLimit} unlimited`,
      },
    ];
  })();

  const columns = [
    {
      key: "name",
      sortable: true,
      sortValue: (r: CustomerRecord) => r.name,
      header: "Name",
      primary: true,
      className: "w-[24%]",
      render: (r: CustomerRecord) => (
        <div className="flex items-center gap-2.5">
          <AvatarLetter name={r.name} />
          <div className="min-w-0">
            <div className="font-semibold text-ink truncate">{r.name}</div>
            <div className="text-[11px] text-ink-muted">{r.customerType || "No type"}</div>
          </div>
        </div>
      ),
    },
    { key: "group", header: "Group", sortable: true, sortValue: (r: CustomerRecord) => groupName(r), accessor: (r: CustomerRecord) => groupName(r) || "-" },
    { key: "gst", header: "GST", accessor: (r: CustomerRecord) => r.gstNo || "-" },
    { key: "phone", header: "Phone", accessor: (r: CustomerRecord) => r.phone || "-" },
    { key: "city", header: "City", sortable: true, sortValue: (r: CustomerRecord) => r.city, accessor: (r: CustomerRecord) => r.city || "-" },
    {
      key: "status",
      header: "Status",
      align: "center" as const,
      render: (r: CustomerRecord) => (
        <Toggle checked={r.isActive} onChange={() => toggleActive(r)} disabled={togglingIds.has(r._id)} />
      ),
    },
    {
      key: "payment",
      header: "Payment",
      align: "center" as const,
      render: (r: CustomerRecord) =>
        r.isOverdue ? (
          <span
            className="px-2 py-1 rounded-full text-[10px] font-bold bg-danger-100 text-danger-600"
            title={`Unpaid past ${r.creditDays} day${r.creditDays === 1 ? "" : "s"} due — see Ledger for details`}
          >
            Overdue
          </span>
        ) : (
          <span className="text-ink-faint">—</span>
        ),
    },
    {
      key: "actions",
      header: "Actions",
      accessor: (r: CustomerRecord) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          <LedgerButton onClick={() => router.push(`/customers/ledger/${r._id}`)} />
          {canAction("customers", "edit") && <EditButton onClick={() => router.push(`/customers/edit/${r._id}`)} />}
          {canAction("customers", "delete") && <DeleteButton onClick={() => { setDeletingRecord(r); setIsDeleteOpen(true); }} />}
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
        breadcrumbs={[{ label: "Masters" }, { label: "Customers" }]}
        title="Customers"
        subtitle="Manage customer accounts, credit terms and ledgers"
        actions={
          <>
          <ViewToggle mode={viewMode} onChange={changeViewMode} />
          <Button variant="outline" size="sm" onClick={loadRecords} className="px-2.5" title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportListService.exportList("customers", companyId!, { search: searchQuery, customerType: customerTypeFilter })} leftIcon={<FileSpreadsheet size={14} />} title="Export to Excel">
            Excel
          </Button>
          {canAction("customers", "create") && (
            <Button onClick={() => router.push("/customers/add")} size="sm" leftIcon={<Plus size={14} />}>
              Add Customer
            </Button>
          )}
          </>
        }
      />

      <StatTiles tiles={statTiles} isLoading={loading} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
        <div className="sm:w-56 shrink-0">
          <Select
            options={[
              { value: "", label: "All Customer Types" },
              { value: "Retailer", label: "Retailer" },
              { value: "Wholesaler", label: "Wholesaler" },
              { value: "Distributor", label: "Distributor" },
            ]}
            value={customerTypeFilter}
            onChange={handleTypeFilterChange}
            placeholder="All Customer Types"
            searchable={false}
          />
        </div>
        <div className="sm:w-72 shrink-0">
          <SearchInput value={searchQuery} onChange={handleSearchChange} placeholder="Search customers..." />
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="card">
          <Table
            columns={columns}
            data={records}
            isLoading={loading}
            emptyMessage="No customers found"
            onRowClick={(r: CustomerRecord) => router.push(`/customers/sales/${r._id}`)}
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
                    <div className="h-3 w-5/6 rounded bg-line" />
                    <div className="h-6 w-1/3 rounded bg-line" />
                  </div>
                </div>
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="card px-4 py-16 text-center text-ink-faint text-sm">No customers found</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {records.map((r) => (
                <div
                  key={r._id}
                  className="product-card cursor-pointer"
                  onClick={() => router.push(`/customers/sales/${r._id}`)}
                >
                  {/* Type chip + in-place status switch */}
                  <div className="flex items-center justify-between px-4 pt-4 pb-3">
                    <span className="badge-soft badge-soft-brand">{r.customerType || "—"}</span>
                    <Toggle
                      checked={r.isActive}
                      onChange={() => toggleActive(r)}
                      disabled={togglingIds.has(r._id)}
                      size="sm"
                    />
                  </div>

                  <div className="px-4 flex items-center gap-2.5">
                    <AvatarLetter name={r.name} />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-ink leading-snug truncate">{r.name}</h3>
                      <p className="text-[11px] text-ink-muted truncate">{groupName(r) || "Ungrouped"}</p>
                    </div>
                  </div>

                  <div className="p-4 flex flex-col flex-1">
                    <dl className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-ink-muted">City</dt>
                        <dd className="text-ink font-medium truncate">{r.city || "—"}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-ink-muted">Phone</dt>
                        <dd className="text-ink font-medium tabular-nums truncate">{r.phone || "—"}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-ink-muted">GST</dt>
                        <dd className="text-ink font-medium truncate">{r.gstNo || "—"}</dd>
                      </div>
                    </dl>

                    <div className="flex items-center gap-2 mt-3 min-h-[22px]">
                      {r.isOverdue && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-100 text-danger-600"
                          title={`Unpaid past ${r.creditDays} day${r.creditDays === 1 ? "" : "s"} due — see Ledger for details`}
                        >
                          Overdue
                        </span>
                      )}
                      {(r.creditLimit || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning-100 text-warning-700 tabular-nums">
                          Limit ₹{r.creditLimit}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 mt-3 border-t border-line">
                      <span className="text-[11px] text-ink-muted">
                        {(r.creditDays || 0) > 0 ? `${r.creditDays} day credit` : "No credit terms"}
                      </span>
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => router.push(`/customers/ledger/${r._id}`)}
                          title="Ledger"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-success-100 text-success-700 hover:bg-success-200 transition-colors"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                        </button>
                        {canAction("customers", "edit") && (
                          <button
                            type="button"
                            onClick={() => router.push(`/customers/edit/${r._id}`)}
                            title="Edit"
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-brand-50 text-brand-700 hover:bg-brand-100 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canAction("customers", "delete") && (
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

      <ConfirmationDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingRecord(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Customer"
        message={`Delete "${deletingRecord?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
}
