"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FileSpreadsheet, FileDown, RotateCcw } from "lucide-react";
import { DatePicker } from "@/components/ui/DatePicker";
import { Table, Column } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { TallyStatement, TallyViewToggle, formatTallyDate } from "@/components/ui/TallyStatement";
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
  const [entryType, setEntryType] = useState("all");

  useEffect(() => {
    if (isContextLoading || !selectedCompanyId || !id) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId, isContextLoading, id, dateFrom, dateTo, entryType]);

  async function load() {
    setIsLoading(true);
    try {
      const res: any = await reportService.getSupplierLedger(id, selectedCompanyId, dateFrom, dateTo, entryType);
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
        <TallyViewToggle value={viewMode} onChange={setViewMode} />
      </div>

      {/* Date Filters & Export Controls Bar */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-end gap-3 print:hidden">
        <div className="w-full sm:w-44">
          <DatePicker label="From" value={dateFrom} onChange={setDateFrom} placeholder="From" />
        </div>
        <div className="w-full sm:w-44">
          <DatePicker label="To" value={dateTo} onChange={setDateTo} placeholder="To" minDate={dateFrom || undefined} />
        </div>
        <div className="w-full sm:w-44">
          <Select
            label="Entry Type"
            searchable={false}
            options={[
              { value: "all", label: "All Entries" },
              { value: "bills", label: "Bills / Debit Notes" },
              { value: "pending", label: "Pending Bills Only" },
              { value: "paid", label: "Completed / Paid Bills" },
              { value: "credit", label: "Credit / Return Bills" },
              { value: "payments", label: "Payments Made" },
            ]}
            value={entryType}
            onChange={setEntryType}
          />
        </div>
        <Button
          variant="outline"
          onClick={() => { setDateFrom(""); setDateTo(""); setEntryType("all"); }}
          leftIcon={<RotateCcw size={14} />}
        >
          Clear Filters
        </Button>
        <Button
          variant="outline"
          onClick={() => reportService.exportSupplierLedger(id, selectedCompanyId, dateFrom, dateTo, "excel", entryType)}
          leftIcon={<FileSpreadsheet size={14} />}
        >
          Excel
        </Button>
        <Button
          variant="outline"
          onClick={() => reportService.exportSupplierLedger(id, selectedCompanyId, dateFrom, dateTo, "pdf", entryType)}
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
        <TallyStatement
          company={activeCompany}
          party={party}
          partyFallbackName="Supplier"
          dateRangeText={dateRangeText}
          entries={entries}
          isLoading={isLoading}
          showOpening={showOpening}
          openDateStr={openDateStr}
          openTag={openTag}
          openDebit={openDebit}
          openCredit={openCredit}
          subtotalDebit={subtotalDebit}
          subtotalCredit={subtotalCredit}
          paymentVchTypeLabel="Payment"
          isVoucherClickable={(r) => Boolean(r.type && TYPE_EDIT_ROUTE[r.type] && r.id && r.id !== "opening")}
          onVoucherClick={(r) => router.push(`${TYPE_EDIT_ROUTE[r.type as string]}/${r.id}`)}
          onBillClick={(billId) => router.push(`/purchase/edit/${billId}`)}
        />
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
