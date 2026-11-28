"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileSpreadsheet, FileText, RotateCcw } from "lucide-react";
import { SearchInput } from "@/components/ui/SearchInput";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { Table, Column } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { useCompany } from "@/context/CompanyContext";
import { reportService } from "@/services/reportService";
import { itemService } from "@/services/itemService";
import { godownService } from "@/services/godownService";
import { customerService } from "@/services/customerService";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/date";

interface SaleReportLine {
  recordId: string;
  invoiceNo: string;
  invoiceDate: string;
  itemName: string;
  subGroupName?: string | null;
  godownId: string;
  customerName?: string;
  caseQty: number;
  pcsQty: number;
  totalPieces: number;
  freeQty: number;
  packing: number;
  rate: number;
  amount: number;
  taxableValue: number;
  gstAmount: number;
  netValue: number;
  netAmount?: number;
  receivedAmount?: number;
  pendingAmount?: number;
  paymentType?: string;
  paymentMode?: string;
  dueDate?: string;
}

function money(n: number) {
  return `₹${(n || 0).toFixed(2)}`;
}

export default function SaleReportPage() {
  const { selectedCompanyId, isContextLoading } = useCompany();
  const router = useRouter();

  const [rows, setRows] = useState<SaleReportLine[]>([]);
  const [totals, setTotals] = useState({ taxableValue: 0, gstAmount: 0, netValue: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [itemId, setItemId] = useState("");
  const [godownId, setGodownId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [items, setItems] = useState<any[]>([]);
  const [godowns, setGodowns] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);

  useEffect(() => {
    if (!selectedCompanyId) return;
    itemService.getItems(selectedCompanyId, 1, 1000).then((res: any) => setItems(res.data || res || []));
    godownService.getGodowns(selectedCompanyId, 1, 1000).then((res: any) => setGodowns(res.data || res || []));
    customerService.getCustomers(selectedCompanyId, 1, 1000).then((res: any) => setCustomers(res.data || res || []));
  }, [selectedCompanyId]);

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId) return;
    const timer = setTimeout(() => load(), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, isContextLoading, page, search, dateFrom, dateTo, itemId, godownId, customerId, paymentStatus]);

  async function load() {
    setIsLoading(true);
    try {
      const res: any = await reportService.getSaleReport({
        companyId: selectedCompanyId,
        page,
        limit: 20,
        search,
        dateFrom,
        dateTo,
        itemId,
        godownId,
        customerId,
        paymentStatus,
      });
      setRows(res.data || []);
      setTotals(res.totals || { taxableValue: 0, gstAmount: 0, netValue: 0 });
      setTotalPages(res.pagination?.totalPages || 1);
    } catch (e: any) {
      toast.error(e.message || "Failed to load sale report");
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  }

  const godownName = (id: string) => godowns.find((g) => g._id === id)?.name || "-";

  const columns: Column<SaleReportLine>[] = [
    { key: "invoiceNo", header: "Invoice No", primary: true, render: (r) => (
        <button className="text-blue-600 hover:underline" onClick={() => router.push(`/sale/edit/${r.recordId}`)}>
          {r.invoiceNo}
        </button>
      ) },
    { key: "invoiceDate", header: "Date", render: (r) => formatDate(r.invoiceDate) },
    { key: "customerName", header: "Customer", render: (r) => r.customerName || "-" },
    { key: "itemName", header: "Item", render: (r) => r.itemName },
    { key: "subGroupName", header: "Sub Group", render: (r) => r.subGroupName || "-" },
    { key: "godown", header: "Godown", render: (r) => godownName(r.godownId) },
    { key: "caseQty", header: "Case", render: (r) => r.caseQty, className: "text-right" },
    { key: "pcsQty", header: "Pcs", render: (r) => r.pcsQty, className: "text-right" },
    { key: "totalPieces", header: "Total Pcs", render: (r) => r.totalPieces, className: "text-right" },
    { key: "rate", header: "Rate", render: (r) => money(r.rate), className: "text-right" },
    { key: "taxableValue", header: "Taxable", render: (r) => money(r.taxableValue), className: "text-right" },
    { key: "gstAmount", header: "GST", render: (r) => money(r.gstAmount), className: "text-right" },
    { key: "netValue", header: "Net Value", render: (r) => money(r.netValue), className: "text-right font-semibold" },
    { key: "receivedAmount", header: "Received", render: (r) => money(r.receivedAmount || 0), className: "text-right" },
    { key: "pendingAmount", header: "Pending", render: (r) => money(r.pendingAmount || 0), className: "text-right" },
    { key: "paymentStatus", header: "Status", render: (r) => {
      const pending = Number(r.pendingAmount || 0);
      const received = Number(r.receivedAmount || 0);
      return pending <= 0.01
        ? <span className="badge-success">Paid</span>
        : received > 0.01
          ? <span className="badge-warning">Partial</span>
          : <span className="badge-danger">Pending</span>;
    }, className: "text-center" },
    { key: "dueDate", header: "Due Date", render: (r) => r.dueDate ? formatDate(r.dueDate) : "-" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => router.push("/reports")} className="p-2 rounded-lg hover:bg-gray-100" title="Back to Reports">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-lg font-bold text-gray-900">Sale Report</h1>
          <p className="text-xs text-gray-500 mt-0.5">Line-by-line sale detail, filterable by date, item, godown &amp; customer.</p>
        </div>
      </div>

      <div className="card p-4 flex flex-col xl:flex-row xl:items-end gap-4 flex-wrap">
        <div className="flex-1 min-w-[160px]">
          <SearchInput placeholder="Search by invoice no..." value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        </div>
        <div className="w-full xl:w-44">
          <Select label="Customer" placeholder="All Customers" options={[{ value: "", label: "All Customers" }, ...customers.map((c) => ({ value: c._id, label: c.name }))]} value={customerId} onChange={(v) => { setCustomerId(v); setPage(1); }} />
        </div>
        <div className="w-full xl:w-40">
          <Select
            label="Payment"
            placeholder="All Payments"
            searchable={false}
            options={[
              { value: "all", label: "All" },
              { value: "pending", label: "Pending" },
              { value: "partial", label: "Partially Paid" },
              { value: "paid", label: "Fully Paid" },
            ]}
            value={paymentStatus}
            onChange={(v) => { setPaymentStatus(v); setPage(1); }}
          />
        </div>
        <div className="w-full xl:w-44">
          <Select label="Item" placeholder="All Items" options={[{ value: "", label: "All Items" }, ...items.map((i) => ({ value: i._id, label: i.itemName }))]} value={itemId} onChange={(v) => { setItemId(v); setPage(1); }} />
        </div>
        <div className="w-full xl:w-40">
          <Select label="Godown" placeholder="All Godowns" options={[{ value: "", label: "All Godowns" }, ...godowns.map((g) => ({ value: g._id, label: g.name }))]} value={godownId} onChange={(v) => { setGodownId(v); setPage(1); }} />
        </div>
        <div className="w-full xl:w-36">
          <DatePicker label="From" value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1); }} placeholder="From" />
        </div>
        <div className="w-full xl:w-36">
          <DatePicker label="To" value={dateTo} onChange={(v) => { setDateTo(v); setPage(1); }} placeholder="To" minDate={dateFrom || undefined} />
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setSearch(""); setDateFrom(""); setDateTo(""); setItemId(""); setGodownId(""); setCustomerId(""); setPaymentStatus("all"); setPage(1);
          }}
          leftIcon={<RotateCcw size={14} />}
        >
          Clear Filters
        </Button>
        <Button
          variant="outline"

          onClick={() => reportService.exportReport("sales", { companyId: selectedCompanyId, search, dateFrom, dateTo, itemId, godownId, customerId, paymentStatus })}
          leftIcon={<FileSpreadsheet size={14} />}
        >
          Excel
        </Button>
        <Button
          variant="outline"
          onClick={() => reportService.exportReport("sales", { companyId: selectedCompanyId, search, dateFrom, dateTo, itemId, godownId, customerId, paymentStatus }, "pdf")}
          leftIcon={<FileText size={14} />}
        >
          PDF
        </Button>
      </div>

      <div className="card p-4 flex flex-wrap gap-6">
        <div>
          <div className="text-xs text-gray-500">Taxable Value</div>
          <div className="text-base font-bold text-gray-900">{money(totals.taxableValue)}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">GST Amount</div>
          <div className="text-base font-bold text-gray-900">{money(totals.gstAmount)}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Net Value</div>
          <div className="text-base font-bold text-gray-900">{money(totals.netValue)}</div>
        </div>
      </div>

      <div className="card">
        <Table
          columns={columns}
          data={rows}
          isLoading={isLoading}
          emptyMessage="No sale lines found"
          pagination={{ currentPage: page, totalPages, onPageChange: setPage }}
        />
      </div>
    </div>
  );
}
