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
import { exportLedgerToPDF } from "@/lib/pdf";

export default function BankStatementPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;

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

  const handleDownloadPDF = () => {
    if (!bankAccount) return;
    
    const pdfRows = transactions.map((t) => [
      formatDate(t.date),
      t.ref,
      t.particulars,
      t.type,
      t.credit > 0 ? `+${t.credit.toFixed(2)}` : "-",
      t.debit > 0 ? `-${t.debit.toFixed(2)}` : "-",
      t.balance.toFixed(2)
    ]);

    exportLedgerToPDF(
      `${bankAccount.bankName || "Bank"} Statement`,
      `A/c No: ${bankAccount.accountNumber || "-"} | Branch: ${bankAccount.branch || "-"}`,
      ["Date", "Ref No.", "Particulars (Party)", "Voucher Type", "Money In (Rs)", "Money Out (Rs)", "Balance (Rs)"],
      pdfRows,
      [
        { label: "Opening Balance", value: `Rs ${openingBalanceAsOf.toFixed(2)}` },
        { label: "Total Money In", value: `Rs ${totalIn.toFixed(2)}`, color: "#15803d" },
        { label: "Total Money Out", value: `Rs ${totalOut.toFixed(2)}`, color: "#dc2626" },
        { label: "Current Balance", value: `Rs ${(bankAccount.currentBalance || 0).toFixed(2)}`, color: "#1d4ed8" },
      ]
    );
  };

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

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <h3 className="font-semibold text-gray-800">Transaction Ledger</h3>
        </div>
        <Table columns={columns} data={transactions} isLoading={loading} emptyMessage="No transactions found." />
      </div>
    </div>
  );
}
