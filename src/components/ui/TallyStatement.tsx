"use client";

import React from "react";
import { FileText, LayoutList } from "lucide-react";

/* ------------------------------------------------------------------ *
 * Shared Tally-statement formatters.
 * These used to be duplicated verbatim in the Customer and Supplier
 * ledger pages; this file is now their single home.
 * ------------------------------------------------------------------ */

export function formatTallyDate(d: string | Date | undefined) {
  if (!d) return "-";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "-";
  const day = date.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mon = months[date.getMonth()];
  const yy = String(date.getFullYear()).slice(-2);
  return `${day}-${mon}-${yy}`;
}

export function formatTallyMoney(num: number | undefined | null) {
  if (num === null || num === undefined || isNaN(num) || Number(num) === 0) return "";
  return Number(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatTallyTotal(num: number | undefined | null) {
  return Number(num || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/* ------------------------------------------------------------------ */

export interface TallyEntry {
  id?: string;
  date?: string | Date;
  particulars?: string;
  type?: string;
  vchType?: string;
  vchNo?: string;
  ref?: string;
  opposingDrCr?: string;
  debit?: number;
  credit?: number;
  narrations?: any[];
  bills?: { id?: string | null; billNo: string }[];
}

export interface TallyParty {
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gstNo?: string;
}

export interface TallyStatementProps {
  company?: { name?: string; address?: string; phone?: string; gstNo?: string } | null;
  party?: TallyParty | null;
  /** Fallback shown when `party.name` is empty (e.g. "Supplier" / "Customer"). */
  partyFallbackName?: string;
  /** Line under the underlined party name. Defaults to "Ledger Account". */
  partySubtitle?: string;
  dateRangeText: string;

  entries: TallyEntry[];
  isLoading?: boolean;

  /* Opening balance row (optional) */
  showOpening?: boolean;
  openDateStr?: string;
  /** "Dr" | "Cr" */
  openTag?: string;
  openDebit?: number;
  openCredit?: number;

  /**
   * Footer rows.
   * NOTE: these must ALREADY include the opening row's amounts — that is how
   * both ledger pages compute them today (they seed the running total with
   * openDebit/openCredit when `showOpening`, then add every entry). The
   * balancing row's `diff` / `isCreditGreater` / `maxTotal` are derived from
   * these two numbers inside this component.
   */
  subtotalDebit: number;
  subtotalCredit: number;
  /** Defaults to the derived "Cr" when credit > debit, else "Dr". */
  closingTag?: string;

  emptyMessage?: string;

  /** Vch No. cell. When omitted the cell renders as plain text, not a button. */
  onVoucherClick?: (e: TallyEntry) => void;
  /**
   * Decides, per row, whether the Vch No. cell is clickable at all — lets the
   * caller keep its own "do I have an edit route for this row type?" rule.
   * Only consulted when `onVoucherClick` is supplied.
   * Defaults to "any row with a real id".
   */
  isVoucherClickable?: (e: TallyEntry) => boolean;
  /** Bill #N chips. When omitted the chip renders as plain text, not a button. */
  onBillClick?: (billId: string) => void;

  /** Vch Type shown for Payment rows that carry no explicit `vchType`. */
  paymentVchTypeLabel?: string;

  /* Column header overrides (Bank/Account statements call these Money In/Out) */
  debitHeader?: string;
  creditHeader?: string;
}

export function TallyStatement({
  company,
  party,
  partyFallbackName = "",
  partySubtitle = "Ledger Account",
  dateRangeText,
  entries,
  isLoading = false,
  showOpening = false,
  openDateStr = "",
  openTag = "",
  openDebit = 0,
  openCredit = 0,
  subtotalDebit,
  subtotalCredit,
  closingTag,
  emptyMessage = "No ledger activity found",
  onVoucherClick,
  isVoucherClickable,
  onBillClick,
  paymentVchTypeLabel = "Payment",
  debitHeader = "Debit",
  creditHeader = "Credit",
}: TallyStatementProps) {
  const diff = Math.abs(subtotalCredit - subtotalDebit);
  const isCreditGreater = subtotalCredit > subtotalDebit;
  const resolvedClosingTag = closingTag ?? (isCreditGreater ? "Cr" : "Dr");
  const maxTotal = Math.max(subtotalDebit, subtotalCredit);

  const canClickVoucher = (r: TallyEntry) =>
    Boolean(onVoucherClick) &&
    (isVoucherClickable ? isVoucherClickable(r) : Boolean(r.id && r.id !== "opening"));

  return (
    <div className="bg-white border border-gray-300 shadow-sm rounded-lg p-6 sm:p-10 font-sans max-w-5xl mx-auto print:border-none print:shadow-none print:p-0">
      {/* Centered Company Header */}
      <div className="text-center mb-6">
        <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-gray-900">
          {company?.name || "ARIHANT ENTERPRISE"}
        </h1>
        {company?.address && (
          <div className="text-xs uppercase text-gray-600 mt-1 whitespace-pre-line leading-relaxed max-w-xl mx-auto">
            {company.address}
          </div>
        )}
        <div className="text-xs text-gray-500 mt-1 flex items-center justify-center gap-3">
          {company?.phone && <span>PH: {company.phone}</span>}
          {company?.gstNo && <span>GSTIN: {company.gstNo}</span>}
        </div>

        {/* Centered Party Header */}
        <div className="mt-5">
          <div className="inline-block text-base font-bold uppercase tracking-wide text-gray-900 border-b border-gray-900 pb-0.5">
            {party?.name || partyFallbackName}
          </div>
          <div className="text-xs font-semibold text-gray-700 uppercase tracking-wider mt-1">
            {partySubtitle}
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
              <th className="py-2 px-2 text-right w-32">{debitHeader}</th>
              <th className="py-2 px-2 text-right w-32">{creditHeader}</th>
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
                  {emptyMessage}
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
                  const vchTypeStr = r.vchType || (isPayment ? paymentVchTypeLabel : r.type);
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
                              b.id && onBillClick ? (
                                <button
                                  key={bIdx}
                                  onClick={() => onBillClick(b.id as string)}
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
                        {canClickVoucher(r) ? (
                          <button
                            onClick={() => onVoucherClick!(r)}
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
                      <span className="mr-2">{resolvedClosingTag}</span> Closing Balance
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
  );
}

/* ------------------------------------------------------------------ */

export interface TallyViewToggleProps {
  value: "tally" | "grid";
  onChange: (value: "tally" | "grid") => void;
}

export function TallyViewToggle({ value, onChange }: TallyViewToggleProps) {
  return (
    <div className="flex items-center bg-gray-100 p-1 rounded-lg border border-gray-200 self-start sm:self-auto">
      <button
        onClick={() => onChange("tally")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
          value === "tally" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
        }`}
      >
        <FileText size={14} />
        Tally Statement
      </button>
      <button
        onClick={() => onChange("grid")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
          value === "grid" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
        }`}
      >
        <LayoutList size={14} />
        Data Grid
      </button>
    </div>
  );
}
