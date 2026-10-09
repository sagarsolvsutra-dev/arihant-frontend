import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDate } from "./date";

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [17, 17, 17];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

export interface LedgerPdfCard {
  label: string;
  value: string;
  /** Hex color for the value text, e.g. "#15803d" for green. Defaults to near-black. */
  color?: string;
}

// Draws the same bordered "stat card" boxes (label above a bold value) the
// on-screen statement pages show — Opening Balance / Total Money In / Total
// Money Out / Current Balance for Bank Accounts, Opening Balance / Total
// Debit / Total Credit / Current Balance for Accounts — so the exported PDF
// is a visual match of the page it came from, not just a plain table with a
// couple of text lines above it.
export function exportLedgerToPDF(
  title: string,
  subtitle: string,
  columns: string[],
  rows: any[][],
  cards: LedgerPdfCard[]
) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(title, marginX, 15);
  doc.setFont("helvetica", "normal");

  doc.setFontSize(9);
  doc.setTextColor(102, 102, 102);
  doc.text(subtitle, marginX, 22);
  doc.setTextColor(0, 0, 0);

  const cardY = 28;
  const cardHeight = 20;
  const gap = 4;
  const totalWidth = pageWidth - marginX * 2;
  const cardWidth = (totalWidth - gap * (cards.length - 1)) / cards.length;

  cards.forEach((card, i) => {
    const x = marginX + i * (cardWidth + gap);
    doc.setDrawColor(217, 217, 217);
    doc.rect(x, cardY, cardWidth, cardHeight);

    doc.setFontSize(7);
    doc.setTextColor(102, 102, 102);
    doc.text(card.label, x + 3, cardY + 7, { maxWidth: cardWidth - 6 });

    const [r, g, b] = card.color ? hexToRgb(card.color) : [17, 17, 17];
    doc.setTextColor(r, g, b);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(card.value, x + 3, cardY + 16, { maxWidth: cardWidth - 6 });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
  });

  autoTable(doc, {
    startY: cardY + cardHeight + 8,
    head: [columns],
    body: rows,
    theme: "striped",
    headStyles: { fillColor: [17, 17, 17] },
    margin: { top: 10 },
  });

  doc.save(`${title.replace(/\s+/g, "_")}.pdf`);
}

export function exportTableToPDF(title: string, columns: string[], rows: any[][]) {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(16);
  doc.text(title, 14, 15);
  
  autoTable(doc, {
    startY: 25,
    head: [columns],
    body: rows,
    theme: "striped",
    headStyles: { fillColor: [0, 0, 0] },
  });

  doc.save(`${title.replace(/\s+/g, "_")}.pdf`);
}

export function exportInvoiceToPDF(
  record: any,
  type: "Sale" | "Purchase" | "Sale Return" | "Purchase Return",
  company: any,
  party: any // Customer or Supplier
) {
  const doc = new jsPDF();
  
  // Header - Company Info
  doc.setFontSize(20);
  doc.text(company?.name || "Company Name", 14, 20);
  
  doc.setFontSize(10);
  let y = 28;
  if (company?.address) {
    doc.text(company.address, 14, y);
    y += 6;
  }
  if (company?.phone) {
    doc.text(`Phone: ${company.phone}`, 14, y);
    y += 6;
  }
  if (company?.gstin) {
    doc.text(`GSTIN: ${company.gstin}`, 14, y);
    y += 6;
  }

  // Invoice Title
  doc.setFontSize(16);
  const title = type === "Sale" ? "Tax Invoice" : type;
  const titleWidth = doc.getTextWidth(title);
  doc.text(title, 210 - 14 - titleWidth, 20);

  // Invoice Details (Right side)
  doc.setFontSize(10);
  let rightY = 28;
  const invoiceNo = record.invoiceNo || record.returnNo;
  const dateStr = formatDate(record.invoiceDate || record.returnDate);
  
  doc.text(`Invoice No: ${invoiceNo}`, 210 - 14 - doc.getTextWidth(`Invoice No: ${invoiceNo}`), rightY);
  rightY += 6;
  doc.text(`Date: ${dateStr}`, 210 - 14 - doc.getTextWidth(`Date: ${dateStr}`), rightY);
  
  // Party Info (Left side)
  y += 6;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(type === "Sale" || type === "Sale Return" ? "Billed To:" : "Supplier:", 14, y);
  
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(party?.name || party?.companyName || "Unknown", 14, y);
  y += 6;
  if (party?.address) {
    doc.text(party.address, 14, y);
    y += 6;
  }
  if (party?.gstin) {
    doc.text(`GSTIN: ${party.gstin}`, 14, y);
    y += 6;
  }

  // Table
  const tableY = y + 10;
  
  const isPurchase = type.includes("Purchase");
  
  const columns = [
    "S.No", 
    "Item Name",
    "Qty (Pcs)", 
    "Free", 
    isPurchase ? "Rate" : "Rate",
    "Taxable", 
    "GST", 
    "Amount"
  ];
  
  const rows = (record.items || []).map((item: any, idx: number) => {
    const rate = isPurchase ? (item.beforeGstRate || 0) : (item.afterGstRate || 0);
    return [
      idx + 1,
      item.itemName || "-",
      item.totalPieces || (item.caseQty * (item.packing || 1) + item.pcsQty),
      item.freeQty || 0,
      `Rs ${rate.toFixed(2)}`,
      `Rs ${(item.taxableValue || 0).toFixed(2)}`,
      `${(item.gstPercent || 0)}%`,
      `Rs ${(item.netValue || item.amount || 0).toFixed(2)}`
    ];
  });

  autoTable(doc, {
    startY: tableY,
    head: [columns],
    body: rows,
    theme: "grid",
    headStyles: { fillColor: [66, 66, 66] },
    styles: { fontSize: 8 },
  });

  const finalY = (doc as any).lastAutoTable.finalY || tableY;
  
  // Totals
  doc.setFontSize(10);
  const totalsY = finalY + 10;
  
  const netAmount = record.netAmount || 0;
  const taxable = record.totalTaxableValue || 0;
  const gstAmt = record.totalGstAmount || 0;
  
  doc.text(`Total Taxable Value: Rs ${taxable.toFixed(2)}`, 140, totalsY);
  doc.text(`Total GST Amount: Rs ${gstAmt.toFixed(2)}`, 140, totalsY + 6);
  doc.setFont("helvetica", "bold");
  doc.text(`Grand Total: Rs ${netAmount.toFixed(2)}`, 140, totalsY + 14);

  // Notes
  if (record.notes) {
    doc.setFont("helvetica", "normal");
    doc.text(`Notes: ${record.notes}`, 14, totalsY);
  }

  doc.save(`${type.replace(/\s+/g, "_")}_${invoiceNo}.pdf`);
}
