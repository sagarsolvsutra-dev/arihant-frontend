"use client";

import React, { useState, useEffect, useRef } from "react";
import { EditButton, DeleteButton } from "@/components/ui/ActionButtons";
import { Plus, Search, RefreshCw, FileSpreadsheet, Package, Pencil, Trash2, CheckCircle2, IndianRupee, AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatTiles } from "@/components/ui/StatTiles";
import { ViewToggle, useViewMode } from "@/components/ui/ViewToggle";
import { Toggle, AvatarLetter } from "@/components/ui/Toggle";
import { Button } from "@/components/ui/Button";
import { exportListService } from "@/services/exportListService";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table } from "@/components/ui/Table";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useCompany } from "@/context/CompanyContext";
import { itemService } from "@/services/itemService";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { canAction } from "@/lib/permissions";

interface ItemRecord {
  id?: string;
  _id: string;
  itemName: string;
  codeBarCode?: string;
  hsnCode?: string;
  uqcUnit?: string;
  mrp?: number;
  purchaseRate?: number;
  sellingRate?: number;
  lastCostRate?: number;
  packing?: number;
  openingStockFreshPcs?: number;
  purchaseType?: string;
  purchaseQty?: number;
  itemSubGroupId?: { _id: string; name: string } | string;
  isActive: boolean;
}

// Fresh stock as "N Case M Pcs" off this item's own packing. The list page
// previously showed no stock at all — a distributor opens an item list mainly
// to see what is on hand, and in cartons, not a raw piece count.
function stockCaseLoose(r: ItemRecord): { caseQty: number; loose: number; total: number } {
  const pack = r.packing || 1;
  const total = r.openingStockFreshPcs || 0;
  const caseQty = Math.trunc(total / pack);
  return { caseQty, loose: total - caseQty * pack, total };
}

// Pieces one purchase unit resolves to — a Carton holds `packing` pieces per
// unit, anything else is already counted in pieces. Shared by the per-piece
// Purchase Rate column and the card view's net-cost/margin maths so the two
// can never drift apart.
function totalPiecesFor(r: ItemRecord) {
  const pack = r.packing || 1;
  const pQty = r.purchaseQty || 1;
  return r.purchaseType === "Carton" ? pQty * pack : pQty;
}

// Net cost expressed per single piece — `lastCostRate` is a whole-unit figure.
function netCostPerPiece(r: ItemRecord): number | null {
  if (r.lastCostRate == null || r.lastCostRate === 0) return null;
  const pcs = totalPiecesFor(r);
  return pcs > 0 ? r.lastCostRate / pcs : null;
}

// Margin of MRP over net cost. Null when there's no cost on record yet —
// rendered as "—" rather than a misleading 100%.
function marginPercent(r: ItemRecord): number | null {
  const net = netCostPerPiece(r);
  if (net == null || !r.mrp) return null;
  return ((r.mrp - net) / r.mrp) * 100;
}

// Thresholds are shared by the numeric pill and the bar fill, so the colour of
// the bar and the colour of the number can never disagree.
function marginBand(m: number | null): "good" | "warn" | "poor" | "none" {
  if (m == null) return "none";
  if (m >= 15) return "good";
  if (m >= 5) return "warn";
  return "poor";
}

const MARGIN_PILL: Record<string, string> = {
  good: "bg-success-100 text-success-700",
  warn: "bg-warning-100 text-warning-700",
  poor: "bg-danger-100 text-danger-600",
  none: "bg-brand-50 text-ink-faint",
};

export default function ItemsPage() {
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  const router = useRouter();

  const [records, setRecords] = useState<ItemRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<ItemRecord | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [viewMode, changeViewMode] = useViewMode("itemsViewMode");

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
      const data = await itemService.getItems(companyId, page, 10, searchQuery);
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

  const toggleActive = async (r: ItemRecord) => {
    if (togglingIds.has(r._id)) return; // a request for this row is already in flight
    setTogglingIds((prev) => new Set(prev).add(r._id));
    const nextActive = !r.isActive;
    try {
      await itemService.updateItem(r._id, { isActive: nextActive });
      setRecords((prev) => prev.map((it) => (it._id === r._id ? { ...it, isActive: nextActive } : it)));
      toast.success(`Item marked ${nextActive ? "Active" : "Inactive"}`);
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
      await itemService.deleteItem(deletingRecord._id);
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

  // Sub-group name for a record, used by the table cell and card view.
  const subGroupName = (r: ItemRecord) =>
    (typeof r.itemSubGroupId === "object" ? r.itemSubGroupId?.name : "") || "";

  const statTiles = (() => {
    const active = records.filter((r) => r.isActive).length;
    const withMrp = records.filter((r) => r.mrp);
    const avgMrp = withMrp.length
      ? withMrp.reduce((s, r) => s + (r.mrp || 0), 0) / withMrp.length
      : 0;
    const missingCost = records.filter((r) => netCostPerPiece(r) == null).length;
    return [
      { label: "Items on page", value: records.length, icon: <Package className="h-[18px] w-[18px]" />, role: "brand" as const },
      { label: "Active", value: active, icon: <CheckCircle2 className="h-[18px] w-[18px]" />, role: "success" as const },
      { label: "Avg. MRP", value: `₹${avgMrp.toFixed(2)}`, icon: <IndianRupee className="h-[18px] w-[18px]" />, role: "accent" as const },
      {
        label: "Missing cost",
        value: missingCost,
        icon: <AlertTriangle className="h-[18px] w-[18px]" />,
        // Only reads as a problem when there actually is one.
        role: (missingCost > 0 ? "warning" : "info") as "warning" | "info",
        hint: missingCost > 0 ? "No margin can be shown" : undefined,
      },
    ];
  })();

  const columns = [
    {
      key: "name",
      header: "Item",
      primary: true,
      className: "w-[14%]",
      sortable: true,
      sortValue: (r: ItemRecord) => r.itemName,
      render: (r: ItemRecord) => (
        <div className="flex items-center gap-2.5">
          <AvatarLetter name={r.itemName} />
          <div className="min-w-0">
            <div className="font-semibold text-ink truncate">{r.itemName}</div>
            <div className="text-[11px] text-ink-muted">{r.codeBarCode ? `Code ${r.codeBarCode}` : "No code"}</div>
          </div>
        </div>
      ),
    },
    {
      key: "subGroup",
      header: "Sub Group",
      className: "w-[10%]",
      sortable: true,
      sortValue: (r: ItemRecord) => subGroupName(r),
      accessor: (r: ItemRecord) => subGroupName(r) || "-",
    },
    { key: "hsn", header: "HSN", className: "w-[7%]", sortable: true, sortValue: (r: ItemRecord) => r.hsnCode, accessor: (r: ItemRecord) => r.hsnCode || "-" },
    { key: "uqc", header: "UQC", className: "w-[5%]", accessor: (r: ItemRecord) => r.uqcUnit || "-" },
    { key: "packing", header: "Packing", className: "w-[6%]", accessor: (r: ItemRecord) => r.packing || "1" },
    { key: "purchaseType", header: "Pur. Type", className: "w-[7%]", accessor: (r: ItemRecord) => r.purchaseType || "-" },
    { key: "purchaseRatePc", header: "Pur. Rate (1 Pc)", className: "w-[8%]", accessor: (r: ItemRecord) => {
        const pRate = r.purchaseRate || 0;
        const pack = r.packing || 1;
        const pQty = r.purchaseQty || 1;
        const totalPcs = r.purchaseType === "Carton" ? pQty * pack : pQty;
        return totalPcs > 0 ? `₹${(pRate / totalPcs).toFixed(4)}` : "₹0.0000";
    } },
    {
      key: "stock",
      header: "Stock",
      className: "w-[9%]",
      align: "right" as const,
      sortable: true,
      sortValue: (r: ItemRecord) => r.openingStockFreshPcs ?? 0,
      render: (r: ItemRecord) => {
        const { caseQty, loose, total } = stockCaseLoose(r);
        return (
          <div className="tabular-nums leading-tight">
            <div className="font-semibold text-ink">
              {caseQty} <span className="text-ink-faint font-normal">Case</span> {loose}{" "}
              <span className="text-ink-faint font-normal">Pcs</span>
            </div>
            <div className="text-[11px] text-ink-muted">= {total} pcs</div>
          </div>
        );
      },
    },
    {
      key: "mrp",
      header: "MRP",
      className: "w-[7%]",
      align: "right" as const,
      sortable: true,
      sortValue: (r: ItemRecord) => r.mrp,
      render: (r: ItemRecord) => (
        <span className="font-bold text-brand-600 tabular-nums">{r.mrp != null ? `₹${r.mrp}` : "-"}</span>
      ),
    },
    {
      key: "netCostSelf",
      header: "Net Cost",
      className: "w-[8%]",
      align: "right" as const,
      sortable: true,
      sortValue: (r: ItemRecord) => r.lastCostRate,
      render: (r: ItemRecord) => (
        <span className="tabular-nums">{r.lastCostRate ? `₹${r.lastCostRate.toFixed(2)}` : "-"}</span>
      ),
    },
    {
      key: "margin",
      header: "Margin",
      className: "w-[7%]",
      align: "center" as const,
      sortable: true,
      sortValue: (r: ItemRecord) => marginPercent(r),
      render: (r: ItemRecord) => {
        const m = marginPercent(r);
        if (m == null) return <span className="text-ink-faint">—</span>;
        return (
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${MARGIN_PILL[marginBand(m)]}`}>
            {m.toFixed(1)}%
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      className: "w-[6%]",
      align: "center" as const,
      render: (r: ItemRecord) => (
        <Toggle checked={r.isActive} onChange={() => toggleActive(r)} disabled={togglingIds.has(r._id)} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-[6%]",
      accessor: (r: ItemRecord) => (
        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          {canAction("items", "edit") && <EditButton onClick={() => router.push(`/items/edit/${r._id}`)} />}
          {canAction("items", "delete") && <DeleteButton onClick={() => { setDeletingRecord(r); setIsDeleteOpen(true); }} />}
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
        title="Items / M.R.Ps."
        subtitle="Manage items and pricing"
        actions={
          <>
          <ViewToggle mode={viewMode} onChange={changeViewMode} />
          <Button variant="outline" size="sm" onClick={loadRecords} className="px-2.5" title="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportListService.exportList("items", companyId!, { search: searchQuery })} leftIcon={<FileSpreadsheet size={14} />} title="Export to Excel">
            Excel
          </Button>
          {canAction("items", "create") && (
            <Button onClick={() => router.push("/items/add")} size="sm" leftIcon={<Plus size={14} />}>
              Add Item
            </Button>
          )}
          </>
        }
      />

      <StatTiles tiles={statTiles} isLoading={loading} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
        <div className="sm:w-80 shrink-0">
          <SearchInput value={searchQuery} onChange={handleSearchChange} placeholder="Search items..." />
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="card">
          <Table
            columns={columns}
            data={records}
            isLoading={loading}
            emptyMessage="No items found"
            onRowClick={(r) => router.push(`/items/stock/${r._id}`)}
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
                    <div className="h-6 w-1/3 rounded bg-line" />
                    <div className="h-1.5 w-full rounded bg-line" />
                  </div>
                </div>
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="card px-4 py-16 text-center text-ink-faint text-sm">No items found</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {records.map((r) => {
                const subGroup = typeof r.itemSubGroupId === "object" ? r.itemSubGroupId?.name : "";
                const net = netCostPerPiece(r);
                const margin = marginPercent(r);
                const band = marginBand(margin);
                const unitLabel = `${r.uqcUnit || "—"} · ${r.packing || 1} per ${r.purchaseType || "Unit"}`;
                return (
                  <div
                    key={r._id}
                    className="product-card cursor-pointer"
                    onClick={() => router.push(`/items/stock/${r._id}`)}
                  >
                    {/* Sub-group + status */}
                    <div className="flex items-center justify-between px-4 pt-4 pb-3">
                      <span className="badge-soft badge-soft-brand">{subGroup || "—"}</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleActive(r); }}
                        disabled={togglingIds.has(r._id)}
                        title="Click to toggle status"
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                          r.isActive ? "text-success-700" : "text-ink-faint"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${r.isActive ? "bg-success-600" : "bg-neutral-300"}`} />
                        {r.isActive ? "Active" : "Inactive"}
                      </button>
                    </div>

                    <div className="product-card-media mx-4 h-[90px] rounded-lg">
                      <Package className="h-7 w-7" strokeWidth={1.5} />
                    </div>

                    <div className="p-4 flex flex-col flex-1">
                      <h3 className="text-sm font-bold text-ink leading-snug">{r.itemName}</h3>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        {r.codeBarCode ? `Code ${r.codeBarCode}` : "No code"}
                        {r.hsnCode ? ` · HSN ${r.hsnCode}` : ""}
                      </p>

                      <div className="flex items-end justify-between mt-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-ink-muted font-semibold">MRP</p>
                          <p className="text-xl font-extrabold text-brand-600 tabular-nums leading-tight">
                            {r.mrp != null ? `₹${r.mrp}` : "—"}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-ink-muted font-medium">Net cost / pc</p>
                          <p className="text-sm font-semibold text-ink tabular-nums">
                            {net != null ? `₹${net.toFixed(2)}` : "—"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] text-ink-muted font-medium">Margin</span>
                          {margin != null ? (
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${MARGIN_PILL[band]}`}>
                              {margin.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-ink-faint text-xs">—</span>
                          )}
                        </div>
                        <div className="margin-bar-track">
                          <div
                            className={`margin-bar-fill margin-bar-${band === "none" ? "good" : band}`}
                            style={{ width: margin != null ? `${Math.max(0, Math.min(100, margin))}%` : "0%" }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-line">
                        <span className="text-[11px] text-ink-muted">{unitLabel}</span>
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {canAction("items", "edit") && (
                            <button
                              type="button"
                              onClick={() => router.push(`/items/edit/${r._id}`)}
                              title="Edit"
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-brand-50 text-brand-700 hover:bg-brand-100 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canAction("items", "delete") && (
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
        title="Delete Item"
        message={`Delete "${deletingRecord?.itemName}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
}
