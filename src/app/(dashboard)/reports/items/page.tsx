"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileSpreadsheet, FileText } from "lucide-react";
import { SearchInput } from "@/components/ui/SearchInput";
import { DatePicker } from "@/components/ui/DatePicker";
import { Table, Column } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { ClearFiltersButton } from "@/components/ui/ClearFiltersButton";
import { useCompany } from "@/context/CompanyContext";
import { reportService } from "@/services/reportService";
import { toast } from "@/lib/toast";

interface ItemReportRow {
  itemId: string;
  itemName: string;
  subGroupName?: string | null;
  packing: number;
  currentStockFreshPcs: number;
  currentStockExpiredPcs: number;
  currentStockDamagedPcs: number;
  purchasedQty: number;
  purchasedAmount: number;
  soldQty: number;
  soldAmount: number;
  purchaseReturnedQty: number;
  purchaseReturnedAmount: number;
  saleReturnedQty: number;
  saleReturnedAmount: number;
  // Case + loose-Pcs split of every quantity above, computed server-side
  // (truncation toward zero, so a negative total reads as "0 Case -3 Pcs").
  purchasedCase: number;
  purchasedLoosePcs: number;
  soldCase: number;
  soldLoosePcs: number;
  purchaseReturnedCase: number;
  purchaseReturnedLoosePcs: number;
  saleReturnedCase: number;
  saleReturnedLoosePcs: number;
  currentStockFreshCase: number;
  currentStockFreshLoosePcs: number;
  currentStockExpiredCase: number;
  currentStockExpiredLoosePcs: number;
  currentStockDamagedCase: number;
  currentStockDamagedLoosePcs: number;
}

function money(n: number) {
  return `₹${(n || 0).toFixed(2)}`;
}

// Mirrors the Full Report's own CaseCell so the two reports present
// quantities identically — see reports/full-stock/page.tsx.
// `tone` only recolours the headline number — the Fresh/Expired/Damaged
// colour cue this page already had is kept rather than flattened to grey.
function CaseCell({
  caseQty,
  pcs,
  total,
  tone = "text-gray-900",
}: {
  caseQty: number;
  pcs: number;
  total: number;
  tone?: string;
}) {
  return (
    <div className="whitespace-nowrap">
      <div className={`font-medium ${tone}`}>
        {caseQty} <span className="text-gray-400">Case</span> {pcs} <span className="text-gray-400">Pcs</span>
      </div>
      <div className="text-[11px] text-gray-400">= {total} pcs</div>
    </div>
  );
}

export default function ItemReportPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const router = useRouter();

  const [rows, setRows] = useState<ItemReportRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) return;
    const timer = setTimeout(() => load(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, isContextLoading, page, search, dateFrom, dateTo]);

  async function load() {
    setIsLoading(true);
    try {
      const res: any = await reportService.getItemReport({
        companyId: selectedCompanyId,
        page,
        limit: 10,
        search,
        dateFrom,
        dateTo,
      });
      setRows(res.data || []);
      setTotalPages(res.pagination?.totalPages || 1);
    } catch (e: any) {
      toast.error(e.message || "Failed to load item report");
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  }

  const columns: Column<ItemReportRow>[] = [
    { key: "itemName", header: "Item Name", primary: true, render: (r) => r.itemName, className: "font-semibold text-gray-900" },
    { key: "subGroupName", header: "Sub Group", render: (r) => r.subGroupName || "-" },
    { key: "packing", header: "Packing", render: (r) => r.packing, className: "text-center" },
    {
      key: "purchased",
      header: "Purchased",
      render: (r) => <CaseCell caseQty={r.purchasedCase} pcs={r.purchasedLoosePcs} total={r.purchasedQty} />,
    },
    { key: "purchasedAmount", header: "Purchased Amt", render: (r) => money(r.purchasedAmount), className: "text-right" },
    {
      key: "sold",
      header: "Sold",
      render: (r) => <CaseCell caseQty={r.soldCase} pcs={r.soldLoosePcs} total={r.soldQty} />,
    },
    { key: "soldAmount", header: "Sold Amt", render: (r) => money(r.soldAmount), className: "text-right" },
    {
      key: "purchaseReturned",
      header: "Pur. Ret",
      render: (r) => (
        <CaseCell caseQty={r.purchaseReturnedCase} pcs={r.purchaseReturnedLoosePcs} total={r.purchaseReturnedQty} />
      ),
    },
    {
      key: "saleReturned",
      header: "Sale Ret",
      render: (r) => (
        <CaseCell caseQty={r.saleReturnedCase} pcs={r.saleReturnedLoosePcs} total={r.saleReturnedQty} />
      ),
    },
    {
      key: "stockFresh",
      header: "Stock - Fresh",
      render: (r) => (
        <CaseCell
          caseQty={r.currentStockFreshCase}
          pcs={r.currentStockFreshLoosePcs}
          total={r.currentStockFreshPcs}
          tone="text-green-700"
        />
      ),
    },
    {
      key: "stockExpired",
      header: "Stock - Expired",
      render: (r) => (
        <CaseCell
          caseQty={r.currentStockExpiredCase}
          pcs={r.currentStockExpiredLoosePcs}
          total={r.currentStockExpiredPcs}
          tone="text-amber-600"
        />
      ),
    },
    {
      key: "stockDamaged",
      header: "Stock - Damaged",
      render: (r) => (
        <CaseCell
          caseQty={r.currentStockDamagedCase}
          pcs={r.currentStockDamagedLoosePcs}
          total={r.currentStockDamagedPcs}
          tone="text-red-600"
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => router.push("/reports")} className="p-2 rounded-lg hover:bg-gray-100" title="Back to Reports">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-lg font-bold text-gray-900">Item Report</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Purchased / sold / returned quantity &amp; value per item, within the selected date range. Current stock is always as-of-now.
          </p>
        </div>
      </div>

      <div className="card p-4 flex flex-col lg:flex-row lg:items-end gap-4">
        <div className="flex-1">
          <SearchInput placeholder="Search by item name..." value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        </div>
        <div className="w-full sm:w-40">
          <DatePicker label="From" value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1); }} placeholder="From" />
        </div>
        <div className="w-full sm:w-40">
          <DatePicker label="To" value={dateTo} onChange={(v) => { setDateTo(v); setPage(1); }} placeholder="To" minDate={dateFrom || undefined} />
        </div>
        <ClearFiltersButton onClear={() => { setSearch(""); setDateFrom(""); setDateTo(""); setPage(1); }} />
        <Button
          variant="outline"

          onClick={() => reportService.exportReport("items", { companyId: selectedCompanyId, search, dateFrom, dateTo })}
          leftIcon={<FileSpreadsheet size={14} />}
        >
          Excel
        </Button>
        <Button
          variant="outline"
          onClick={() => reportService.exportReport("items", { companyId: selectedCompanyId, search, dateFrom, dateTo }, "pdf")}
          leftIcon={<FileText size={14} />}
        >
          PDF
        </Button>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={rows}
          isLoading={isLoading}
          emptyMessage="No items found"
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>
    </div>
  );
}
