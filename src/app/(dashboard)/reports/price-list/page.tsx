"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileSpreadsheet, FileText, Tags, RotateCcw } from "lucide-react";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { Table, Column } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { useCompany } from "@/context/CompanyContext";
import { reportService } from "@/services/reportService";
import { supplierService } from "@/services/supplierService";
import { toast } from "@/lib/toast";

interface PriceRow {
  itemId: string;
  itemName: string;
  codeBarCode: string;
  hsnCode: string;
  subGroupName: string;
  supplierName: string;
  mrp: number;
  mrpActive: boolean;
  netCostSelfPerPiece: number;
  retailerMarginCost: number;
  wholesalerMarginCost: number;
  distributorMarginCost: number;
  retailerMarginMrp: number;
  wholesalerMarginMrp: number;
  distributorMarginMrp: number;
  retailerRate: number;
  wholesalerRate: number;
  distributorRate: number;
}

function money(n: number) {
  return `₹${(n || 0).toFixed(4)}`;
}

export default function PriceListReportPage() {
  const router = useRouter();
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [partyType, setPartyType] = useState("all");
  const [showRetailerMrpMargin, setShowRetailerMrpMargin] = useState(false);
  const [showWholesalerMrpMargin, setShowWholesalerMrpMargin] = useState(false);
  const [showDistributorMrpMargin, setShowDistributorMrpMargin] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!selectedCompanyId) return;
    supplierService.getSuppliers(selectedCompanyId, 1, 1000).then((res: any) =>
      setSuppliers(res.data || res || [])
    );
  }, [selectedCompanyId]);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) return;
    const timer = setTimeout(() => load(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, isContextLoading, page, search, supplierId, partyType, showRetailerMrpMargin, showWholesalerMrpMargin, showDistributorMrpMargin]);

  async function load() {
    setIsLoading(true);
    try {
      const res: any = await reportService.getPriceListReport({
        companyId: selectedCompanyId,
        page,
        limit: 20,
        search,
        supplierId,
        partyType,
        showRetailerMrpMargin,
        showWholesalerMrpMargin,
        showDistributorMrpMargin,
      });
      setRows(res.data || []);
      setTotalPages(res.pagination?.totalPages || 1);
    } catch (e: any) {
      toast.error(e.message || "Failed to load price list");
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  }

  const baseColumns: Column<PriceRow>[] = [
    { key: "itemName", header: "Product", primary: true, render: (r) => (
      <button className="text-left font-semibold text-blue-600 hover:underline" onClick={() => router.push(`/items/edit/${r.itemId}`)}>
        {r.itemName}
      </button>
    ) },
    { key: "code", header: "Code", render: (r) => r.codeBarCode || "-" },
    { key: "subGroup", header: "Sub Group", render: (r) => r.subGroupName || "-" },
    { key: "supplier", header: "Supplier", render: (r) => r.supplierName || "-" },
    { key: "mrp", header: "MRP", render: (r) => money(r.mrp), className: "text-right font-semibold" },
    { key: "netCostSelfPerPiece", header: "Net Cost - Self (After GST, Per Piece)", render: (r) => money(r.netCostSelfPerPiece), className: "text-right font-semibold" },
  ];

  const partyColumns: Column<PriceRow>[] = [];
  if (partyType === "all" || partyType === "retailer") {
    partyColumns.push(
      { key: "retailerMarginCost", header: "Retailer Margin Cost %", render: (r) => `${r.retailerMarginCost.toFixed(4)}%`, className: "text-right" },
      ...(showRetailerMrpMargin ? [{ key: "retailerMarginMrp", header: "Retailer Margin MRP %", render: (r: PriceRow) => `${r.retailerMarginMrp.toFixed(4)}%`, className: "text-right" }] as Column<PriceRow>[] : []),
      { key: "retailerRate", header: "Retail Selling", render: (r) => money(r.retailerRate), className: "text-right" },
    );
  }
  if (partyType === "all" || partyType === "wholesaler") {
    partyColumns.push(
      { key: "wholesalerMarginCost", header: "Wholesale Margin Cost %", render: (r) => `${r.wholesalerMarginCost.toFixed(4)}%`, className: "text-right" },
      ...(showWholesalerMrpMargin ? [{ key: "wholesalerMarginMrp", header: "Wholesale Margin MRP %", render: (r: PriceRow) => `${r.wholesalerMarginMrp.toFixed(4)}%`, className: "text-right" }] as Column<PriceRow>[] : []),
      { key: "wholesalerRate", header: "Wholesale Selling", render: (r) => money(r.wholesalerRate), className: "text-right" },
    );
  }
  if (partyType === "all" || partyType === "distributor") {
    partyColumns.push(
      { key: "distributorMarginCost", header: "Distributor Margin Cost %", render: (r) => `${r.distributorMarginCost.toFixed(4)}%`, className: "text-right" },
      ...(showDistributorMrpMargin ? [{ key: "distributorMarginMrp", header: "Distributor Margin MRP %", render: (r: PriceRow) => `${r.distributorMarginMrp.toFixed(4)}%`, className: "text-right" }] as Column<PriceRow>[] : []),
      { key: "distributorRate", header: "Distributor Selling", render: (r) => money(r.distributorRate), className: "text-right font-semibold" },
    );
  }
  const columns = [...baseColumns, ...partyColumns];

  const filters = { companyId: selectedCompanyId, search, supplierId, partyType, showRetailerMrpMargin, showWholesalerMrpMargin, showDistributorMrpMargin };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => router.push("/reports")} className="p-2 rounded-lg hover:bg-gray-100" title="Back to Reports">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-lg font-bold text-gray-900">Price List Report</h1>
          <p className="text-xs text-gray-500 mt-0.5">MRP-wise cost and selling margins for retailer, wholesaler and distributor.</p>
        </div>
      </div>

      <div className="card p-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(260px,1fr)_200px_180px] lg:items-end">
          <div className="min-w-0">
            <SearchInput placeholder="Search product..." value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
          </div>
          <Select
            label="Supplier"
            placeholder="All Suppliers"
            options={[{ value: "", label: "All Suppliers" }, ...suppliers.map((s) => ({ value: s._id, label: s.name }))]}
            value={supplierId}
            onChange={(v) => { setSupplierId(v); setPage(1); }}
          />
          <Select
            label="Price Details"
            placeholder="All Types"
            searchable={false}
            options={[
              { value: "all", label: "All Types" },
              { value: "retailer", label: "Retailer Only" },
              { value: "wholesaler", label: "Wholesaler Only" },
              { value: "distributor", label: "Distributor Only" },
            ]}
            value={partyType}
            onChange={(v) => { setPartyType(v); setPage(1); }}
          />
        </div>

        <div className="flex flex-col gap-4 border-t border-line pt-4 xl:flex-row xl:items-center xl:justify-between">
          <fieldset className="min-w-0 rounded-xl border border-line bg-surface-sunken px-3 pb-3 pt-1.5">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Optional MRP margin columns
            </legend>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Retailer MRP", checked: showRetailerMrpMargin, onChange: setShowRetailerMrpMargin },
                { label: "Wholesaler MRP", checked: showWholesalerMrpMargin, onChange: setShowWholesalerMrpMargin },
                { label: "Distributor MRP", checked: showDistributorMrpMargin, onChange: setShowDistributorMrpMargin },
              ].map((option) => (
                <label
                  key={option.label}
                  className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    option.checked
                      ? "border-brand-300 bg-brand-50 text-brand-700"
                      : "border-line bg-surface text-ink-muted hover:border-brand-200 hover:bg-brand-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-600"
                    checked={option.checked}
                    onChange={(event) => option.onChange(event.target.checked)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setSupplierId("");
                setPartyType("all");
                setShowRetailerMrpMargin(false);
                setShowWholesalerMrpMargin(false);
                setShowDistributorMrpMargin(false);
                setPage(1);
              }}
              leftIcon={<RotateCcw size={14} />}
            >
              Clear
            </Button>
            <Button variant="outline" onClick={() => reportService.exportReport("price-list", filters)} leftIcon={<FileSpreadsheet size={14} />}>Excel</Button>
            <Button variant="outline" onClick={() => reportService.exportReport("price-list", filters, "pdf")} leftIcon={<FileText size={14} />}>PDF</Button>
          </div>
        </div>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={rows}
          isLoading={isLoading}
          tableLayout="fixed"
          wrapContent
          comfortable
          emptyMessage="No price list entries found"
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>
    </div>
  );
}
