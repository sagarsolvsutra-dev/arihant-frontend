"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, FileDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { Table } from "@/components/ui/Table";
import { useCompany } from "@/context/CompanyContext";
import { accountService } from "@/services/accountService";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/date";
import { exportLedgerToPDF } from "@/lib/pdf";

export default function AccountStatementPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [totalDebit, setTotalDebit] = useState(0);
  const [totalCredit, setTotalCredit] = useState(0);
  const [openingBalanceAsOf, setOpeningBalanceAsOf] = useState(0);
  const [openingBalanceTypeAsOf, setOpeningBalanceTypeAsOf] = useState("Dr");

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    if (companyId && id) {
      loadStatement();
    }
  }, [companyId, id, dateFrom, dateTo]);

  const toSigned = (amount: number, type: string) => type === "Cr" ? -amount : amount;
  const fromSigned = (signed: number) => ({ amount: Math.abs(signed), type: signed < 0 ? "Cr" : "Dr" });

  const loadStatement = async () => {
    setLoading(true);
    try {
      const data = await accountService.getAccountStatement(id, dateFrom, dateTo);
      setAccount(data.account);

      // Balance as of `dateFrom` (folds in every Expense dated before the
      // filter) — NOT the account's raw, all-time openingBalance. See
      // bankAccountController's identical fix for the full rationale.
      const effectiveOpening = data.openingBalanceAsOf ?? (data.account.openingBalance || 0);
      const effectiveOpeningType = data.openingBalanceTypeAsOf ?? (data.account.openingBalanceType || "Dr");
      setOpeningBalanceAsOf(effectiveOpening);
      setOpeningBalanceTypeAsOf(effectiveOpeningType);

      let runningBalanceSigned = toSigned(effectiveOpening, effectiveOpeningType);

      const ledger: any[] = [{
        _id: "opening",
        date: data.account.createdAt,
        type: "Opening Balance",
        ref: "-",
        particulars: "-",
        debit: effectiveOpeningType === "Dr" ? effectiveOpening : 0,
        credit: effectiveOpeningType === "Cr" ? effectiveOpening : 0,
        balance: effectiveOpening,
        balanceType: effectiveOpeningType
      }];

      let currentTotalDebit = 0;
      let currentTotalCredit = 0;
      data.expenses.forEach((e: any) => {
        // Expenses post as Dr to the general account
        const debit = e.amount;
        const credit = 0;

        currentTotalDebit += debit;
        runningBalanceSigned += toSigned(debit, "Dr");

        const currentBal = fromSigned(runningBalanceSigned);

        // Expense has no referenceNo field of its own (unlike Payment) — fall
        // back to its attached Narration codes, same pattern the Ledger pages
        // already use. This page previously had no Ref No. column at all.
        const ref = Array.isArray(e.narrations) && e.narrations.length > 0
          ? e.narrations.map((n: any) => n.code).filter(Boolean).join(", ") || "-"
          : "-";

        ledger.push({
          _id: e._id,
          date: e.expenseDate,
          type: "Expense",
          ref,
          particulars: `${e.title || "-"} ${e.bankAccountId ? `(Paid via ${e.bankAccountId.bankName})` : "(Paid via Cash/Other)"}`,
          debit,
          credit,
          balance: currentBal.amount,
          balanceType: currentBal.type,
          narrations: e.narrations || [],
        });
      });

      // Chronological ascending — Opening Balance first, oldest-to-newest after
      // it (same fix as bank-accounts/[id]/page.tsx — see that file's comment
      // for the full rationale). The backend's getAccountStatement already
      // returns expenses sorted ascending, so no re-sort is needed here.
      setTransactions(ledger);
      setTotalDebit(currentTotalDebit);
      setTotalCredit(currentTotalCredit);

    } catch (err: any) {
      console.error(err);
      toast.error("Failed to load account statement");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!account) return;
    
    const pdfRows = transactions.map((t) => [
      formatDate(t.date),
      t.ref,
      t.particulars,
      t.type,
      t.debit > 0 ? `+${t.debit.toFixed(2)}` : "-",
      t.credit > 0 ? `-${t.credit.toFixed(2)}` : "-",
      `${t.balance.toFixed(2)} ${t.balanceType}`
    ]);

    exportLedgerToPDF(
      `${account.name || "Account"} Ledger`,
      `Group: ${account.accountGroupId?.name || "-"} | City: ${account.cityVillage || "-"}`,
      ["Date", "Ref No.", "Particulars", "Type", "Debit (Rs)", "Credit (Rs)", "Balance (Rs)"],
      pdfRows,
      [
        { label: "Opening Balance", value: `Rs ${openingBalanceAsOf.toFixed(2)} ${openingBalanceTypeAsOf}` },
        { label: "Total Debit (Dr)", value: `Rs ${totalDebit.toFixed(2)}` },
        { label: "Total Credit (Cr)", value: `Rs ${totalCredit.toFixed(2)}` },
        { label: "Current Balance", value: `Rs ${(account.currentBalance || 0).toFixed(2)} ${account.currentBalanceType || "Dr"}`, color: "#1d4ed8" },
      ]
    );
  };

  const columns = [
    { key: "date", header: "Date", accessor: (r: any) => formatDate(r.date) },
    {
      key: "particulars",
      header: "Particulars",
      accessor: (r: any) => (
        <div>
          <div className="font-medium text-gray-900">{r.particulars}</div>
          {r.ref && r.ref !== "-" && <div className="text-xs text-gray-500 mt-0.5">Ref No. : {r.ref}</div>}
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
    { key: "type", header: "Type", accessor: (r: any) => r.type },
    { 
      key: "debit", 
      header: "Debit (₹)", 
      accessor: (r: any) => r.debit > 0 ? <span className="font-medium">₹{r.debit.toFixed(2)}</span> : "-" 
    },
    { 
      key: "credit", 
      header: "Credit (₹)", 
      accessor: (r: any) => r.credit > 0 ? <span className="font-medium">₹{r.credit.toFixed(2)}</span> : "-" 
    },
    { 
      key: "balance", 
      header: "Balance (₹)", 
      accessor: (r: any) => <span className="font-semibold text-gray-800">₹{r.balance.toFixed(2)} {r.balanceType}</span> 
    },
  ];

  if (!account && !loading) {
    return <div className="p-6 text-gray-500">Account not found.</div>;
  }

  return (
    <div className="space-y-6 w-full px-6 mx-auto pb-10">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => router.push("/accounts")}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
        >
          <ArrowLeft size={20} className="text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{account?.name || "Account Ledger"}</h1>
          <p className="text-sm text-gray-500 mt-1">Group: {account?.accountGroupId?.name || "-"} | City: {account?.cityVillage || "-"}</p>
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
          <div className="text-2xl font-bold text-gray-800">₹{openingBalanceAsOf.toFixed(2)} <span className="text-sm font-normal text-gray-500">{openingBalanceTypeAsOf}</span></div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm text-gray-500 font-medium mb-1">Total Debit (Dr)</div>
          <div className="text-2xl font-bold text-gray-800">₹{totalDebit.toFixed(2)}</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm text-gray-500 font-medium mb-1">Total Credit (Cr)</div>
          <div className="text-2xl font-bold text-gray-800">₹{totalCredit.toFixed(2)}</div>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm text-gray-500 font-medium mb-1">Current Balance</div>
          <div className="text-2xl font-bold text-blue-600">₹{(account?.currentBalance || 0).toFixed(2)} <span className="text-sm font-normal text-blue-400">{account?.currentBalanceType}</span></div>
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
