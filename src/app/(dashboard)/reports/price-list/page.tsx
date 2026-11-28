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
  wholesalerMarginCost: number;
  distributorMarginCost: number;
  wholesalerMarginMrp: number;
  distributorMarginMrp: number;
  retailerRate: number;
  wholesalerRate: number;
  distributorRate: number;
}

function money(n: number) {
  return `₹${(n || 0).toFixed(2)}`;
}

export default function PriceListReportPage() {
  const router = useRouter();
  const { selectedCompanyId, isContextLoading } = useCompany();
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("");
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
  }, [selectedCompanyId, isContextLoading, page, search, supplierId]);

  async function load() {
    setIsLoading(true);
    try {
      const res: any = await reportService.getPriceListReport({
        companyId: selectedCompanyId,
        page,
        limit: 20,
        search,
        supplierId,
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

  const columns: Column<PriceRow>[] = [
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
    { key: "wholesalerMarginCost", header: "Wholesale Margin Cost %", render: (r) => `${r.wholesalerMarginCost.toFixed(2)}%`, className: "text-right" },
    { key: "distributorMarginCost", header: "Distributor Margin Cost %", render: (r) => `${r.distributorMarginCost.toFixed(2)}%`, className: "text-right" },
    { key: "wholesalerMarginMrp", header: "Wholesale Margin MRP %", render: (r) => `${r.wholesalerMarginMrp.toFixed(2)}%`, className: "text-right" },
    { key: "distributorMarginMrp", header: "Distributor Margin MRP %", render: (r) => `${r.distributorMarginMrp.toFixed(2)}%`, className: "text-right" },
    { key: "retailerRate", header: "Retail Selling", render: (r) => money(r.retailerRate), className: "text-right" },
    { key: "wholesalerRate", header: "Wholesale Selling", render: (r) => money(r.wholesalerRate), className: "text-right" },
    { key: "distributorRate", header: "Distributor Selling", render: (r) => money(r.distributorRate), className: "text-right font-semibold" },
  ];

  const filters = { companyId: selectedCompanyId, search, supplierId };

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

      <div className="card p-4 flex flex-col lg:flex-row lg:items-end gap-4">
        <div className="flex-1">
          <SearchInput placeholder="Search product..." value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        </div>
        <div className="w-full lg:w-52">
          <Select
            label="Supplier"
            placeholder="All Suppliers"
            options={[{ value: "", label: "All Suppliers" }, ...suppliers.map((s) => ({ value: s._id, label: s.name }))]}
            value={supplierId}
            onChange={(v) => { setSupplierId(v); setPage(1); }}
          />
        </div>
        <Button
          variant="outline"
          onClick={() => { setSearch(""); setSupplierId(""); setPage(1); }}
          leftIcon={<RotateCcw size={14} />}
        >
          Clear
        </Button>
        <Button variant="outline" onClick={() => reportService.exportReport("price-list", filters)} leftIcon={<FileSpreadsheet size={14} />}>Excel</Button>
        <Button variant="outline" onClick={() => reportService.exportReport("price-list", filters, "pdf")} leftIcon={<FileText size={14} />}>PDF</Button>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={rows}
          isLoading={isLoading}
          emptyMessage="No price list entries found"
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>
    </div>
  );
}
