"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FileSpreadsheet, FileDown, LayoutList, FileText } from "lucide-react";
import { DatePicker } from "@/components/ui/DatePicker";
import { Table, Column } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { useCompany } from "@/context/CompanyContext";
import { reportService } from "@/services/reportService";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/date";

interface BillAllocation {
  id: string | null;
  billNo: string;
  type?: string;
  allocatedAmount?: number;
}

interface LedgerEntry {
  date: string;
  type: string;
  particulars?: string;
  vchType?: string;
  vchNo?: string;
  opposingDrCr?: string;
  ref: string;
  id: string;
  debit: number;
  credit: number;
  pendingAmount: number | null;
  balance: number;
  narrations?: any[];
  bills?: BillAllocation[];
}

function money(n: number) {
  return `₹${(n || 0).toFixed(2)}`;
}

function formatTallyDate(d: string | Date | undefined) {
  if (!d) return "-";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "-";
  const day = date.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mon = months[date.getMonth()];
  const yy = String(date.getFullYear()).slice(-2);
  return `${day}-${mon}-${yy}`;
}

function formatTallyMoney(num: number | undefined | null) {
  if (num === null || num === undefined || isNaN(num) || Number(num) === 0) return "";
  return Number(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTallyTotal(num: number | undefined | null) {
  return Number(num || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const TYPE_EDIT_ROUTE: Record<string, string> = {
  Purchase: "/purchase/edit",
  "Purchase Return": "/purchase-return/edit",
  "Payment Paid": "/payments/edit",
  "Payment Received": "/payments/edit",
};

export default function SupplierLedgerPage() {
  const { id } = useParams<{ id: string }>();
  const { activeCompany, selectedCompanyId, isContextLoading } = useCompany();
  const router = useRouter();

  const [party, setParty] = useState<any>(null);
  const [openingBalance, setOpeningBalance] = useState(0);
  const [closingBalance, setClosingBalance] = useState(0);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [viewMode, setViewMode] = useState<"tally" | "grid">("tally");

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId || !id) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, isContextLoading, id, dateFrom, dateTo]);

  async function load() {
    setIsLoading(true);
    try {
      const res: any = await reportService.getSupplierLedger(id, selectedCompanyId, dateFrom, dateTo);
      setParty(res.party);
      setOpeningBalance(res.openingBalance || 0);
      setClosingBalance(res.closingBalance || 0);
      setEntries(res.entries || []);
    } catch (e: any) {
      toast.error(e.message || "Failed to load supplier ledger");
      setEntries([]);
    } finally {
      setIsLoading(false);
    }
  }

  const totalPurchases = entries.filter((e) => e.type === "Purchase").reduce((sum, e) => sum + (e.credit || 0), 0);
  const totalPaid = entries.filter((e) => e.type === "Payment Paid").reduce((sum, e) => sum + (e.debit || 0), 0);

  // Opening balance row calculations for Creditor (Supplier)
  const openBal = openingBalance || 0;
  const openDebit = openBal < 0 ? Math.abs(openBal) : 0;
  const openCredit = openBal > 0 ? openBal : 0;
  const openTag = openCredit > 0 ? "Dr" : (openDebit > 0 ? "Cr" : "Dr");
  const openDateStr = dateFrom ? formatTallyDate(dateFrom) : (entries[0]?.date ? formatTallyDate(entries[0].date) : "1-Apr-26");

  const showOpening = openBal !== 0 || Boolean(dateFrom);

  // Subtotals (including opening row)
  let subtotalDebit = showOpening ? openDebit : 0;
  let subtotalCredit = showOpening ? openCredit : 0;
  entries.forEach((e) => {
    subtotalDebit += Number(e.debit || 0);
    subtotalCredit += Number(e.credit || 0);
  });

  const diff = Math.abs(subtotalCredit - subtotalDebit);
  const isCreditGreater = subtotalCredit > subtotalDebit;
  const closingTag = isCreditGreater ? "Cr" : "Dr";
  const maxTotal = Math.max(subtotalDebit, subtotalCredit);

  const dateRangeText = dateFrom && dateTo
    ? `${formatTallyDate(dateFrom)} to ${formatTallyDate(dateTo)}`
    : dateFrom
    ? `From ${formatTallyDate(dateFrom)}`
    : dateTo
    ? `Up to ${formatTallyDate(dateTo)}`
    : entries.length > 0
    ? `${formatTallyDate(entries[0].date)} to ${formatTallyDate(entries[entries.length - 1].date)}`
    : "All Transactions";

  const openingRow: LedgerEntry = {
    date: dateFrom || "",
    type: "Opening Balance",
    particulars: "Opening Balance",
    vchType: "",
    vchNo: "-",
    opposingDrCr: openTag,
    ref: "-",
    id: "opening",
    debit: openDebit,
    credit: openCredit,
    pendingAmount: null,
    balance: openingBalance,
  };

  const gridColumns: Column<LedgerEntry>[] = [
    { key: "date", header: "Date", render: (r) => formatDate(r.date) },
    {
      key: "type",
      header: "Particulars",
      primary: true,
      render: (r) => (
        <span className="font-semibold text-gray-900">{r.particulars || r.type}</span>
      ),
    },
    {
      key: "vchType",
      header: "Vch Type",
      render: (r) => <span className="text-xs text-gray-700">{r.vchType || r.type}</span>,
    },
    {
      key: "billNo",
      header: "Vch / Bill No",
      render: (r) => {
        const isPayment = r.type === "Payment Paid" || r.type === "Payment Received";
        const hasRef = r.ref && r.ref !== "-";

        if (!isPayment) {
          if (!hasRef) return <span className="text-gray-400">-</span>;
          return TYPE_EDIT_ROUTE[r.type] ? (
            <button
              className="text-xs font-semibold text-blue-600 hover:underline"
              onClick={() => router.push(`${TYPE_EDIT_ROUTE[r.type]}/${r.id}`)}
            >
              {r.ref}
            </button>
          ) : (
            <span className="text-xs font-semibold text-gray-700">{r.ref}</span>
          );
        }

        return (
          <div className="flex flex-col gap-1 text-xs">
            {Array.isArray(r.bills) && r.bills.length > 0 ? (
              r.bills.map((b, idx) =>
                b.id ? (
                  <button
                    key={idx}
                    className="text-left font-semibold text-blue-600 hover:underline hover:text-blue-800"
                    onClick={() => router.push(`/purchase/edit/${b.id}`)}
                  >
                    Bill #{b.billNo}
                  </button>
                ) : (
                  <span key={idx} className="font-semibold text-blue-600">
                    Bill #{b.billNo}
                  </span>
                )
              )
            ) : hasRef ? (
              <button
                className="text-left text-xs font-medium text-gray-700 hover:text-blue-600 hover:underline"
                onClick={() => router.push(`/payments/edit/${r.id}`)}
              >
                {r.ref}
              </button>
            ) : (
              <span className="text-gray-400">-</span>
            )}
          </div>
        );
      },
    },
    {
      key: "narrations",
      header: "Narration",
      render: (r) => {
        if (!Array.isArray(r.narrations) || r.narrations.length === 0) {
          return <span className="text-gray-400">-</span>;
        }
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {r.narrations.map((n: any, idx: number) => {
              const type = n?.type || "";
              const code = n?.code || (typeof n === "string" ? n : "");
              if (!type && !code) return null;
              return (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-900 border border-amber-200"
                >
                  {type && <span className="font-semibold text-amber-700">{type}:</span>}
                  <span>{code}</span>
                </span>
              );
            })}
          </div>
        );
      },
    },
    { key: "debit", header: "Debit", render: (r) => (r.debit ? money(r.debit) : "-"), className: "text-right" },
    { key: "credit", header: "Credit", render: (r) => (r.credit ? money(r.credit) : "-"), className: "text-right" },
    {
      key: "balance",
      header: "Balance",
      render: (r) => (
        <span className={r.balance < 0 ? "text-green-700 font-semibold" : "text-gray-900 font-semibold"}>
          {r.balance < 0 ? `${money(Math.abs(r.balance))} Adv` : `${money(r.balance)} Cr`}
        </span>
      ),
      className: "text-right",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header & Actions Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/suppliers")} className="p-2 rounded-lg hover:bg-gray-100" title="Back to Suppliers">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-lg font-bold text-gray-900">{party?.name || "Supplier"} — Ledger Account</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {party?.phone ? `${party.phone} · ` : ""}
              {party?.city || ""}
              {party?.gstNo ? ` · GSTIN: ${party.gstNo}` : ""}
            </p>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex items-center bg-gray-100 p-1 rounded-lg border border-gray-200 self-start sm:self-auto">
          <button
            onClick={() => setViewMode("tally")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              viewMode === "tally" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <FileText size={14} />
            Tally Statement
          </button>
          <button
            onClick={() => setViewMode("grid")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              viewMode === "grid" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <LayoutList size={14} />
            Data Grid
          </button>
        </div>
      </div>

      {/* Date Filters & Export Controls Bar */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-end gap-3 print:hidden">
        <div className="w-full sm:w-44">
          <DatePicker label="From" value={dateFrom} onChange={setDateFrom} placeholder="From" />
        </div>
        <div className="w-full sm:w-44">
          <DatePicker label="To" value={dateTo} onChange={setDateTo} placeholder="To" minDate={dateFrom || undefined} />
        </div>
        <Button
          variant="outline"
          onClick={() => reportService.exportSupplierLedger(id, selectedCompanyId, dateFrom, dateTo)}
          leftIcon={<FileSpreadsheet size={14} />}
        >
          Excel
        </Button>
        <Button
          variant="outline"
          onClick={() => reportService.exportSupplierLedger(id, selectedCompanyId, dateFrom, dateTo, "pdf")}
          leftIcon={<FileDown size={14} />}
        >
          PDF
        </Button>
      </div>

      {/* Quick Stat Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:hidden">
        <div className="card p-4">
          <div className="text-xs text-gray-500">Total Purchases{dateFrom ? ` (from ${dateFrom})` : ""}</div>
          <div className="text-xl font-bold mt-1 text-gray-900">{money(totalPurchases)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-500">Total Paid{dateFrom ? ` (from ${dateFrom})` : ""}</div>
          <div className="text-xl font-bold mt-1 text-green-700">{money(totalPaid)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-500">Closing Balance</div>
          <div className={`text-xl font-bold mt-1 ${closingBalance < 0 ? "text-green-700" : "text-red-600"}`}>
            {closingBalance < 0 ? `${money(Math.abs(closingBalance))} Advance` : `${money(closingBalance)} Payable`}
          </div>
        </div>
      </div>

      {/* Primary Tally Statement View */}
      {viewMode === "tally" ? (
        <div className="bg-white border border-gray-300 shadow-sm rounded-lg p-6 sm:p-10 font-sans max-w-5xl mx-auto print:border-none print:shadow-none print:p-0">
          {/* Centered Company Header */}
          <div className="text-center mb-6">
            <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-gray-900">
              {activeCompany?.name || "ARIHANT ENTERPRISE"}
            </h1>
            {activeCompany?.address && (
              <div className="text-xs uppercase text-gray-600 mt-1 whitespace-pre-line leading-relaxed max-w-xl mx-auto">
                {activeCompany.address}
              </div>
            )}
            <div className="text-xs text-gray-500 mt-1 flex items-center justify-center gap-3">
              {activeCompany?.phone && <span>PH: {activeCompany.phone}</span>}
              {activeCompany?.gstNo && <span>GSTIN: {activeCompany.gstNo}</span>}
            </div>

            {/* Centered Party Header */}
            <div className="mt-5">
              <div className="inline-block text-base font-bold uppercase tracking-wide text-gray-900 border-b border-gray-900 pb-0.5">
                {party?.name || "Supplier"}
              </div>
              <div className="text-xs font-semibold text-gray-700 uppercase tracking-wider mt-1">
                Ledger Account
              </div>
              {(party?.address || party?.city) && (
                <div className="text-xs uppercase text-gray-600 mt-1 max-w-lg mx-auto">
                  {[party?.address, party?.city, party?.state, party?.pincode].filter(Boolean).join(", ")}
                </div>
              )}
              {party?.gstNo && (
                <div className="text-xs text-gray-500 mt-0.5">
                  GSTIN: {party.gstNo}
                </div>
              )}
            </div>

            {/* Date Range & Page Indicator */}
            <div className="mt-5 flex items-center justify-between text-xs text-gray-700">
              <div className="w-16"></div>
              <div className="font-semibold text-gray-800 text-center flex-1">
                {dateRangeText}
              </div>
              <div className="w-16 text-right text-gray-500">
                Page 1
              </div>
            </div>
          </div>

          {/* Tally Ledger Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-t border-b border-gray-900 font-bold text-gray-900">
                  <th className="py-2 px-2 text-left w-24">Date</th>
                  <th className="py-2 px-2 text-left">Particulars</th>
                  <th className="py-2 px-2 text-left w-28">Vch Type</th>
                  <th className="py-2 px-2 text-right w-20">Vch No.</th>
                  <th className="py-2 px-2 text-right w-32">Debit</th>
                  <th className="py-2 px-2 text-right w-32">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-400">
                      Loading ledger entries...
                    </td>
                  </tr>
                ) : entries.length === 0 && !showOpening ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-400">
                      No ledger activity found
                    </td>
                  </tr>
                ) : (
                  <>
                    {/* Opening Balance Row */}
                    {showOpening && (
                      <tr className="hover:bg-gray-50/50">
                        <td className="py-1.5 px-2 text-gray-900 whitespace-nowrap">
                          {openDateStr} <span className="font-semibold ml-1">{openTag}</span>
                        </td>
                        <td className="py-1.5 px-2 font-semibold text-gray-900">
                          Opening Balance
                        </td>
                        <td className="py-1.5 px-2 text-gray-500">-</td>
                        <td className="py-1.5 px-2 text-right text-gray-500">-</td>
                        <td className="py-1.5 px-2 text-right font-mono text-gray-900">
                          {openDebit > 0 ? formatTallyMoney(openDebit) : ""}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-gray-900">
                          {openCredit > 0 ? formatTallyMoney(openCredit) : ""}
                        </td>
                      </tr>
                    )}

                    {/* Dated Transaction Rows */}
                    {entries.map((r, idx) => {
                      const opposing = r.opposingDrCr || (r.credit ? "Dr" : "Cr");
                      const isPayment = r.type === "Payment Paid" || r.type === "Payment Received";
                      const vchTypeStr = r.vchType || (isPayment ? "Payment" : r.type);
                      const vchNoStr = r.vchNo || r.ref || "-";

                      return (
                        <tr key={r.id || idx} className="hover:bg-gray-50/50">
                          <td className="py-1.5 px-2 text-gray-900 whitespace-nowrap">
                            {formatTallyDate(r.date)} <span className="font-semibold ml-1">{opposing}</span>
                          </td>
                          <td className="py-1.5 px-2">
                            <div className="font-medium text-gray-900">
                              {r.particulars || r.type}
                            </div>
                            {/* Narrations */}
                            {Array.isArray(r.narrations) && r.narrations.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {r.narrations.map((n: any, nIdx: number) => {
                                  const code = n?.code || (typeof n === "string" ? n : "");
                                  const type = n?.type || "";
                                  if (!code && !type) return null;
                                  return (
                                    <span key={nIdx} className="text-[10px] text-gray-500 italic">
                                      ({type ? `${type}: ` : ""}{code})
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                            {/* Payment Bills Allocation */}
                            {Array.isArray(r.bills) && r.bills.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-0.5 text-[11px]">
                                {r.bills.map((b, bIdx) =>
                                  b.id ? (
                                    <button
                                      key={bIdx}
                                      onClick={() => router.push(`/purchase/edit/${b.id}`)}
                                      className="text-blue-600 hover:underline font-medium"
                                    >
                                      Bill #{b.billNo}
                                    </button>
                                  ) : (
                                    <span key={bIdx} className="text-gray-600 font-medium">
                                      Bill #{b.billNo}
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-gray-800 whitespace-nowrap">
                            {vchTypeStr}
                          </td>
                          <td className="py-1.5 px-2 text-right whitespace-nowrap">
                            {TYPE_EDIT_ROUTE[r.type] && r.id && r.id !== "opening" ? (
                              <button
                                onClick={() => router.push(`${TYPE_EDIT_ROUTE[r.type]}/${r.id}`)}
                                className="text-blue-600 hover:underline font-semibold"
                              >
                                {vchNoStr}
                              </button>
                            ) : (
                              <span className="font-medium text-gray-700">{vchNoStr}</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                            {r.debit ? formatTallyMoney(r.debit) : ""}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                            {r.credit ? formatTallyMoney(r.credit) : ""}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Subtotals Row */}
                    <tr className="border-t border-gray-900 font-normal">
                      <td colSpan={4} className="py-2 px-2"></td>
                      <td className="py-2 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                        {formatTallyTotal(subtotalDebit)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                        {formatTallyTotal(subtotalCredit)}
                      </td>
                    </tr>

                    {/* Closing Balance Balancing Row */}
                    {diff > 0.001 && (
                      <tr>
                        <td></td>
                        <td colSpan={3} className="py-1 px-2 font-bold text-gray-900">
                          <span className="mr-2">{closingTag}</span> Closing Balance
                        </td>
                        <td className="py-1 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                          {isCreditGreater ? formatTallyTotal(diff) : ""}
                        </td>
                        <td className="py-1 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                          {!isCreditGreater ? formatTallyTotal(diff) : ""}
                        </td>
                      </tr>
                    )}

                    {/* Grand Total Row with Double Bottom Rule */}
                    <tr className="border-t border-gray-900 border-b-4 border-double border-gray-900 font-bold">
                      <td colSpan={4} className="py-2 px-2"></td>
                      <td className="py-2 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                        {formatTallyTotal(maxTotal)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-gray-900 whitespace-nowrap">
                        {formatTallyTotal(maxTotal)}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Detailed Grid View */
        <div className="card">
          <Table
            columns={gridColumns}
            data={dateFrom ? [openingRow, ...entries] : entries}
            isLoading={isLoading}
            emptyMessage="No ledger activity found"
          />
        </div>
      )}
    </div>
  );
}
