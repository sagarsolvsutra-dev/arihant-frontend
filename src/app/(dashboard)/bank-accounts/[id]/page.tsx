"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, FileDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { Table } from "@/components/ui/Table";
import { useCompany } from "@/context/CompanyContext";
import { bankAccountService } from "@/services/bankAccountService";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/date";
import { TallyStatement, TallyViewToggle, formatTallyDate } from "@/components/ui/TallyStatement";

export default function BankStatementPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;
  // Tally Statement is the default view — it is the printable, Tally-style
  // ledger users actually asked for; Data Grid keeps the richer per-row
  // narration chips and colour coding for on-screen work.
  const [viewMode, setViewMode] = useState<"tally" | "grid">("tally");

  const [loading, setLoading] = useState(true);
  const [bankAccount, setBankAccount] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [totalIn, setTotalIn] = useState(0);
  const [totalOut, setTotalOut] = useState(0);
  const [openingBalanceAsOf, setOpeningBalanceAsOf] = useState(0);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    if (companyId && id) {
      loadStatement();
    }
  }, [companyId, id, dateFrom, dateTo]);

  const loadStatement = async () => {
    setLoading(true);
    try {
      const data = await bankAccountService.getBankAccountStatement(id, dateFrom, dateTo);
      setBankAccount(data.bankAccount);

      // Balance as of `dateFrom` (folds in every payment dated before the
      // filter) — NOT the account's raw, all-time openingBalance. Without
      // this, applying a date filter silently dropped every prior payment's
      // effect, leaving the table's running balance understated relative to
      // the always-live "Current Balance" KPI. Identical to the account's raw
      // openingBalance when no dateFrom is set (nothing to fold in).
      const effectiveOpening = data.openingBalanceAsOf ?? (data.bankAccount.openingBalance || 0);
      setOpeningBalanceAsOf(effectiveOpening);

      // Transform payments into a running balance ledger
      let runningBalance = effectiveOpening;

      // Add Opening Balance as first row
      const ledger: any[] = [{
        _id: "opening",
        date: data.bankAccount.createdAt,
        type: "Opening Balance",
        ref: "-",
        particulars: "-",
        credit: runningBalance > 0 ? runningBalance : 0,
        debit: runningBalance < 0 ? Math.abs(runningBalance) : 0,
        balance: runningBalance
      }];

      // Calculate running balance
      let currentTotalIn = 0;
      let currentTotalOut = 0;
      data.payments.forEach((p: any) => {
        let debit = 0;
        let credit = 0;

        if (p.paymentType === "Receive") {
          credit = p.amount; // Money came IN
          currentTotalIn += credit;
          runningBalance += p.amount;
        } else if (p.paymentType === "Pay") {
          debit = p.amount; // Money went OUT
          currentTotalOut += debit;
          runningBalance -= p.amount;
        }

        // Ref No. — the Payment's own referenceNo if set, else a join of
        // whatever Narration codes are attached to it (same paymentRef-style
        // fallback the Customer/Supplier Ledger already uses), matching the
        // Tally "Bank Book" reference's own dedicated Ref.No. column — this
        // page previously had no Ref No. at all, only Particulars/Voucher Type.
        const ref = p.referenceNo || (Array.isArray(p.narrations) && p.narrations.length > 0
          ? p.narrations.map((n: any) => n.code).filter(Boolean).join(", ")
          : "-") || "-";

        ledger.push({
          _id: p._id,
          date: p.paymentDate,
          type: p.paymentType === "Receive" ? "Receipt" : "Payment",
          ref,
          particulars: p.partyType === "BankAccount" ? `${p.partyId?.bankName} (Bank Transfer)` :
                       p.partyType === "Expense" ? `${p.partyId?.title} (Expense)` :
                       p.partyId?.name || p.partyId?.companyName || "-",
          credit,
          debit,
          balance: runningBalance,
          narrations: p.narrations || []
        });
      });

      // Chronological ascending — Opening Balance first, oldest-to-newest after
      // it, matching the standard Tally-style statement convention (confirmed
      // directly against a reference screenshot). The backend's own
      // getBankAccountStatement already returns payments sorted ascending
      // (paymentDate: 1), so no re-sort is needed here — an earlier version of
      // this page reversed the array to put newest-first, which is exactly
      // backwards from what was asked for.
      setTransactions(ledger);
      setTotalIn(currentTotalIn);
      setTotalOut(currentTotalOut);

    } catch (err: any) {
      console.error(err);
      toast.error("Failed to load bank statement");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (!bankAccount) return;
    // Server-rendered by utils/tallyPdf.js — the identical renderer behind the
    // Customer/Supplier ledger PDFs, so every statement in the app prints on
    // the same letterhead. Replaces this page's old client-side jsPDF table,
    // which looked nothing like the ledger PDFs.
    const safe = String(bankAccount.bankName || "Bank").replace(/[^A-Za-z0-9_-]/g, "_");
    try {
      await bankAccountService.exportStatement(id, dateFrom, dateTo, `${safe}_Statement.pdf`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to download statement PDF");
    }
  };

  // ---- Tally Statement derivations -------------------------------------
  // `transactions` already carries the Opening Balance as its own first row
  // (index 0) for the Data Grid. The Tally view renders that row itself from
  // the open* props, so the entries list must EXCLUDE it or it prints twice.
  const openingRow = transactions[0];
  const tallyEntries = transactions.slice(1).map((t) => ({
    id: t._id,
    date: t.date,
    particulars: t.particulars,
    type: t.type,
    vchType: t.type,
    vchNo: t.ref,
    ref: t.ref,
    // A bank account is a creditor-style ledger: money IN is a Credit and
    // increases the balance, money OUT is a Debit — the same direction this
    // page's own running balance and the server-side PDF both use.
    opposingDrCr: t.credit > 0 ? "Dr" : "Cr",
    debit: t.debit,
    credit: t.credit,
    narrations: t.narrations,
  }));

  const openDebit = openingRow?.debit || 0;
  const openCredit = openingRow?.credit || 0;
  const openTag = openCredit > 0 ? "Cr" : "Dr";
  const openDateStr = formatTallyDate(openingRow?.date);

  // Subtotals MUST include the opening amounts — see TallyStatement's prop
  // docs; it derives the closing-balance balancing row from these two.
  const subtotalDebit = openDebit + tallyEntries.reduce((sum, e) => sum + (e.debit || 0), 0);
  const subtotalCredit = openCredit + tallyEntries.reduce((sum, e) => sum + (e.credit || 0), 0);

  const dateRangeText =
    dateFrom || dateTo
      ? `${dateFrom ? formatTallyDate(dateFrom) : "Beginning"} to ${dateTo ? formatTallyDate(dateTo) : "Date"}`
      : transactions.length > 1
        ? `${formatTallyDate(transactions[1].date)} to ${formatTallyDate(transactions[transactions.length - 1].date)}`
        : "All Transactions";

  const columns = [
    { key: "date", header: "Date", accessor: (r: any) => formatDate(r.date) },
    {
      key: "particulars",
      header: "Particulars (Party)",
      accessor: (r: any) => (
        <div>
          <div className="font-medium text-gray-900">{r.particulars}</div>
          {r.ref && r.ref !== "-" && (
            <div className="text-xs text-gray-500 mt-0.5">
              {r.type === "Receipt" ? "Receipt No." : "Payment No."} : {r.ref}
            </div>
          )}
          {Array.isArray(r.narrations) && r.narrations.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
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
          )}
        </div>
      ),
    },
    { key: "type", header: "Voucher Type", accessor: (r: any) => r.type },
    { 
      key: "credit", 
      header: "Money In (₹)", 
      accessor: (r: any) => r.credit > 0 ? <span className="text-green-600 font-medium">₹{r.credit.toFixed(2)}</span> : "-" 
    },
    { 
      key: "debit", 
      header: "Money Out (₹)", 
      accessor: (r: any) => r.debit > 0 ? <span className="text-red-600 font-medium">₹{r.debit.toFixed(2)}</span> : "-" 
    },
    { 
      key: "balance", 
      header: "Balance (₹)", 
      accessor: (r: any) => <span className="font-semibold text-gray-800">₹{r.balance.toFixed(2)}</span> 
    },
  ];

  if (!bankAccount && !loading) {
    return <div className="p-6 text-gray-500">Bank account not found.</div>;
  }

  return (
    <div className="space-y-6 w-full px-6 mx-auto pb-10">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => router.push("/bank-accounts")}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
        >
          <ArrowLeft size={20} className="text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{bankAccount?.bankName || "Bank Statement"}</h1>
          <p className="text-sm text-gray-500 mt-1">A/c No: {bankAccount?.accountNumber || "-"} | Branch: {bankAccount?.branch || "-"}</p>
        </div>
        <div className="ml-auto flex flex-col md:flex-row items-center gap-2">
           <div className="w-32">
             <DatePicker
               value={dateFrom}
               onChange={setDateFrom}
               placeholder="From"
               className="!py-1.5 !text-xs"
             />
           </div>
           <div className="w-32">
             <DatePicker
               value={dateTo}
               onChange={setDateTo}
               placeholder="To"
               className="!py-1.5 !text-xs"
             />
           </div>
           <TallyViewToggle value={viewMode} onChange={setViewMode} />
           <Button variant="outline" onClick={handleDownloadPDF} title="Download PDF">
             <FileDown size={16} className="mr-2" /> PDF
           </Button>
           <Button variant="outline" onClick={loadStatement} title="Refresh">
             <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
           </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm text-gray-500 font-medium mb-1">Opening Balance{dateFrom ? ` (as of ${dateFrom})` : ""}</div>
          <div className="text-2xl font-bold text-gray-800">₹{openingBalanceAsOf.toFixed(2)}</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-green-200">
          <div className="text-sm text-green-600 font-medium mb-1">Total Money In</div>
          <div className="text-2xl font-bold text-green-700">₹{totalIn.toFixed(2)}</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-red-200">
          <div className="text-sm text-red-600 font-medium mb-1">Total Money Out</div>
          <div className="text-2xl font-bold text-red-700">₹{totalOut.toFixed(2)}</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm text-gray-500 font-medium mb-1">Current Balance</div>
          <div className="text-2xl font-bold text-blue-600">₹{(bankAccount?.currentBalance || 0).toFixed(2)}</div>
        </div>
      </div>

      {viewMode === "tally" ? (
        <TallyStatement
          company={activeCompany}
          party={{
            name: bankAccount?.bankName,
            address: [bankAccount?.accountNumber ? `A/C ${bankAccount.accountNumber}` : "", bankAccount?.branch || ""]
              .filter(Boolean)
              .join(" - "),
          }}
          partyFallbackName="Bank Account"
          dateRangeText={dateRangeText}
          entries={tallyEntries}
          isLoading={loading}
          showOpening
          openDateStr={openDateStr}
          openTag={openTag}
          openDebit={openDebit}
          openCredit={openCredit}
          subtotalDebit={subtotalDebit}
          subtotalCredit={subtotalCredit}
          emptyMessage="No transactions found."
          paymentVchTypeLabel="Payment"
          onVoucherClick={(e) => e.id && router.push(`/payments/edit/${e.id}`)}
          isVoucherClickable={(e) => Boolean(e.id) && e.id !== "opening"}
        />
      ) : (
        <div className="card">
          <div className="p-4 border-b border-line flex justify-between items-center">
            <h3 className="font-semibold text-ink">Transaction Ledger</h3>
          </div>
          <Table columns={columns} data={transactions} isLoading={loading} emptyMessage="No transactions found." />
        </div>
      )}
    </div>
  );
}
