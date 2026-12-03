"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { Button } from "@/components/ui/Button";
import { Table } from "@/components/ui/Table";
import { FormToolbar } from "@/components/ui/FormToolbar";
import { useCompany } from "@/context/CompanyContext";
import { purchaseReturnService } from "@/services/purchaseReturnService";
import { purchaseService } from "@/services/purchaseService";
import { itemService } from "@/services/itemService";
import { supplierService } from "@/services/supplierService";
import { godownService } from "@/services/godownService";
import { bankAccountService } from "@/services/bankAccountService";
import { narrationService } from "@/services/narrationService";
import { toast } from "@/lib/toast";
import { usesBankAccount } from "@/lib/paymentModes";
import { Plus, X, Pencil, Package, Boxes, Search, Printer } from "lucide-react";

interface MrpEntry {
  mrp?: number;
  mrpActive?: boolean;
  purchaseRate?: number;
  retailRate?: number;
  packing?: number;
  purchaseQty?: number;
  salesQty?: number;
  openingStockFreshPcs?: number;
  openingStockExpiredPcs?: number;
  openingStockDamagedPcs?: number;
  godownStock?: {
    godownId: string;
    openingStockFreshPcs?: number;
    openingStockExpiredPcs?: number;
    openingStockDamagedPcs?: number;
  }[];
}

interface ItemRecord {
  _id: string;
  itemName: string;
  hsnCode?: string;
  supplierId?: { _id: string; name: string } | string;
  itemSubGroupId?: { _id: string; name: string } | string;
  mrp?: number;
  purchaseRate?: number;
  purchaseQty?: number;
  packing?: number;
  retailRate?: number;
  salesQty?: number;
  gstPercentage?: number;
  openingStockFreshPcs?: number;
  openingStockExpiredPcs?: number;
  openingStockDamagedPcs?: number;
  isActive?: boolean;
  mrpEntries?: MrpEntry[];
}

interface SupplierRecord {
  _id: string;
  name: string;
}

interface Line {
  key: string;
  itemId: string;
  itemName: string;
  packing: number;
  purchaseQty: number;
  mrp: number;
  caseQty: number;
  pcsQty: number;
  freeQty: number;
  totalPieces: number;
  godownId: string;
  beforeGstRate: number;
  lessPercent: number;
  lessRs: number;
  cdPercent: number;
  cdRs: number;
  afterGstRate: number;
  amount: number;
  taxableValue: number;
  gstPercent: number;
  gstAmount: number;
  netValue: number;
  // Which stock bucket this line is being returned from — Fresh (resellable) or
  // Damaged. Determines which bucket applyStockDelta decrements on the backend.
  condition: "Fresh" | "Expired" | "Damaged";
}

function computeLine(entry: {
  caseQty: number; pcsQty: number; freeQty: number; beforeGstRate: number;
  lessPercent: number; lessRs: number; cdPercent: number; cdRs: number;
}, item: ItemRecord) {
  const packing = item.packing || 1;
  const purchaseQty = item.purchaseQty || 1;
  const gstPercent = item.gstPercentage || 0;

  const billedPieces = entry.caseQty * packing + entry.pcsQty;
  const totalPieces = billedPieces + entry.freeQty;
  const pricePerPiece = purchaseQty > 0 ? entry.beforeGstRate / purchaseQty : 0;

  const amount = pricePerPiece * billedPieces;
  const lessAmt = (amount * entry.lessPercent) / 100 + entry.lessRs;
  const cdAmt = (amount * entry.cdPercent) / 100 + entry.cdRs;
  const taxableValue = amount - lessAmt - cdAmt;
  const gstAmount = (taxableValue * gstPercent) / 100;
  const netValue = taxableValue + gstAmount;

  const discountedRate =
    billedPieces > 0
      ? (taxableValue / billedPieces) * purchaseQty
      : entry.beforeGstRate - (entry.beforeGstRate * (entry.lessPercent + entry.cdPercent)) / 100;
  const afterGstRate = discountedRate + (discountedRate * gstPercent) / 100;

  return { packing, purchaseQty, gstPercent, totalPieces, amount, taxableValue, gstAmount, netValue, afterGstRate };
}

function toDateInputValue(d: any) {
  if (!d) return "";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

// "Godown Name - Group Name" — auto-derived from the godown's own godownGroupId
// (already populated by godownService.getGodowns), instead of relying on the group
// being manually typed into the godown's name.
function godownLabel(g: { name: string; godownGroupId?: { _id: string; name: string } | string | null }) {
  const groupName = typeof g.godownGroupId === "object" && g.godownGroupId ? g.godownGroupId.name : "";
  return groupName ? `${g.name} - ${groupName}` : g.name;
}

// Same item name can legitimately repeat across different Sub Groups — include the
// Sub Group in the Item Name dropdown's own label so two "Namkeen"s are distinguishable
// without having to already know which HSN code belongs to which.
function itemLabel(i: { itemName: string; hsnCode?: string; itemSubGroupId?: { _id: string; name: string } | string }) {
  const subGroupName = typeof i.itemSubGroupId === "object" && i.itemSubGroupId ? i.itemSubGroupId.name : "";
  const namePart = subGroupName ? `${i.itemName} - ${subGroupName}` : i.itemName;
  return i.hsnCode ? `${namePart} (${i.hsnCode})` : namePart;
}

// Fresh = green (sellable), Expired = amber (existing), Damaged = red (new, genuinely
// separate third state — see quirk history for why Expired used to be called Damaged
// internally; both are now real, independently-tracked stock buckets).
function conditionPillClass(condition: string) {
  if (condition === "Expired") return "bg-amber-100 text-amber-700";
  if (condition === "Damaged") return "bg-red-100 text-red-700";
  return "bg-green-100 text-green-700";
}

export default function EditPurchaseReturnPage() {
  const router = useRouter();
  const params = useParams();
  const purchaseReturnId = params?.id as string;
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // See purchase/add/page.tsx for why this ref exists — blocks a rapid double-click
  // from firing two concurrent saves that could race on the same item's stock update.
  const savingRef = useRef(false);
  const [looking, setLooking] = useState(false);
  const [items, setItems] = useState<ItemRecord[]>([]);
  // Unfiltered — see purchase/add/page.tsx for why this exists alongside `items`.
  const [allItems, setAllItems] = useState<ItemRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  // Unfiltered — see allItems above for why this exists alongside `suppliers`.
  const [allSuppliers, setAllSuppliers] = useState<SupplierRecord[]>([]);
  const [godowns, setGodowns] = useState<{ _id: string; name: string; godownGroupId?: { _id: string; name: string } | string | null }[]>([]);
  const [allGodowns, setAllGodowns] = useState<{ _id: string; name: string; godownGroupId?: { _id: string; name: string } | string | null }[]>([]);
  const [allNarrations, setAllNarrations] = useState<any[]>([]);
  const [attachedNarrations, setAttachedNarrations] = useState<{ _id: string; type: string; code: string }[]>([]);

  const [returnNo, setReturnNo] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [originalInvoiceNo, setOriginalInvoiceNo] = useState("");
  const [originalPurchaseId, setOriginalPurchaseId] = useState("");
  // Set (or re-set) whenever "Fetch" resolves an original invoice — a return can't
  // predate the purchase it's returning against. Not populated on initial load from
  // the saved record; re-fetch via the button if this needs to be enforced again.
  const [originalInvoiceDate, setOriginalInvoiceDate] = useState("");
  // Raw line items from the fetched original Purchase (not the return's own
  // `lines`), kept so handleAddLine can check the same "can't return more than
  // was billed" cap the backend enforces — but at Add Line time, before the
  // line ever joins the grid, instead of only surfacing after Save. Only
  // populated once "Fetch" resolves in this session (matches the backend's own
  // "if (original)" guard — on Edit, re-fetching is required to re-arm this
  // client-side check).
  const [originalItems, setOriginalItems] = useState<any[]>([]);
  const [notes, setNotes] = useState("");
  const [refundAmount, setRefundAmount] = useState("0");
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [bankAccountId, setBankAccountId] = useState("");
  const [banks, setBanks] = useState<any[]>([]);
  const [dueDate, setDueDate] = useState("");

  // Per-line, not header-level — each added line carries its own godown, so a single
  // return can send different items back out of different godowns.
  const [godownId, setGodownId] = useState("");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [selectedRateIndex, setSelectedRateIndex] = useState<number | null>(null);
  const [mrp, setMrp] = useState("0");
  const [caseQty, setCaseQty] = useState("0");
  const [pcsQty, setPcsQty] = useState("0");
  const [freeQty, setFreeQty] = useState("0");
  const [beforeGstRate, setBeforeGstRate] = useState("0");
  const [lessPercent, setLessPercent] = useState("0");
  const [lessRs, setLessRs] = useState("0");
  const [cdPercent, setCdPercent] = useState("0");
  const [cdRs, setCdRs] = useState("0");
  const [condition, setCondition] = useState<"Fresh" | "Expired" | "Damaged">("Fresh");

  const [lines, setLines] = useState<Line[]>([]);
  // See sale/add/page.tsx for why this ref exists — lets handleEditLine restore a
  // line's own values without the item-select auto-fill effect immediately overwriting them.
  const skipAutoFillRef = useRef(false);

  useEffect(() => {
    if (!companyId) return;
    itemService.getItems(companyId, 1, 1000).then((res: any) => {
      const list = res.data || res || [];
      setAllItems(list);
      setItems(list.filter((i: ItemRecord) => i.isActive !== false));
    });
    supplierService.getSuppliers(companyId, 1, 1000).then((res: any) => {
      const list = res.data || res || [];
      setAllSuppliers(list);
      setSuppliers(list.filter((s: SupplierRecord & { isActive?: boolean }) => (s as any).isActive !== false));
    });
    godownService.getGodowns(companyId, 1, 1000).then((res: any) => {
      const list = res.data || res || [];
      setAllGodowns(list);
      setGodowns(list.filter((g: any) => g.isActive !== false));
    });
    bankAccountService.getBankAccounts().then((res: any) => {
      setBanks(res.data || res || []);
    });
    narrationService.getNarrations(companyId, 1, 1000, "").then((res: any) => {
      setAllNarrations(res.data || []);
    }).catch(() => setAllNarrations([]));
  }, [companyId]);

  useEffect(() => {
    if (!purchaseReturnId) return;
    purchaseReturnService
      .getPurchaseReturnById(purchaseReturnId)
      .then((r: any) => {
        setReturnNo(r.returnNo || "");
        setReturnDate(toDateInputValue(r.returnDate));
        setSupplierId(typeof r.supplierId === "string" ? r.supplierId : r.supplierId?._id || "");
        setOriginalInvoiceNo(r.originalInvoiceNo || "");
        setOriginalPurchaseId(r.originalPurchaseId || "");
        setNotes(r.notes || "");
        setRefundAmount(String(r.refundAmount ?? 0));
        setPaymentMode(r.paymentMode || "Cash");
        setBankAccountId(typeof r.bankAccountId === "string" ? r.bankAccountId : r.bankAccountId?._id || "");
        setDueDate(toDateInputValue(r.dueDate));
        setLines(
          (r.items || []).map((it: any, idx: number) => ({
            key: `${it.itemId}-${idx}`,
            itemId: it.itemId,
            itemName: it.itemName,
            packing: it.packing,
            purchaseQty: it.purchaseQty,
            mrp: it.mrp,
            godownId: typeof it.godownId === "string" ? it.godownId : it.godownId?._id || "",
            caseQty: it.caseQty,
            pcsQty: it.pcsQty,
            freeQty: it.freeQty,
            totalPieces: it.totalPieces,
            beforeGstRate: it.beforeGstRate,
            lessPercent: it.lessPercent,
            lessRs: it.lessRs,
            cdPercent: it.cdPercent,
            cdRs: it.cdRs,
            afterGstRate: it.afterGstRate,
            amount: it.amount,
            taxableValue: it.taxableValue,
            gstPercent: it.gstPercent,
            gstAmount: it.gstAmount,
            netValue: it.netValue,
            condition: ["Fresh", "Expired", "Damaged"].includes(it.condition) ? it.condition : "Fresh",
          }))
        );
        setAttachedNarrations(r.narrations ? r.narrations.map((n: any) => ({ _id: n.narrationId, type: n.type, code: n.code })) : []);
      })
      .catch((err: any) => {
        console.error(err);
        toast.error("Failed to load purchase return");
      })
      .finally(() => setLoading(false));
  }, [purchaseReturnId]);

  // A return loaded from a saved record is usually already linked to a real
  // original Purchase (originalPurchaseId) — the Add-Line-time validation
  // below shouldn't require the user to click "Fetch" again just to re-arm
  // it. Loads the original Purchase directly by id (not by invoice-number
  // lookup, which is what the Fetch button uses) as soon as the saved
  // record's own originalPurchaseId is known.
  useEffect(() => {
    if (!originalPurchaseId) return;
    purchaseService
      .getPurchaseById(originalPurchaseId)
      .then((original: any) => setOriginalItems(original.items || []))
      .catch((err: any) => console.error("Failed to load original purchase for return-quantity validation", err));
  }, [originalPurchaseId]);

  const itemsForSupplier = supplierId
    ? items.filter((i) => (typeof i.supplierId === "string" ? i.supplierId : i.supplierId?._id) === supplierId)
    : items;

  // See purchase/add/page.tsx for why this fallback exists.
  const selectedItemFallback =
    selectedItemId && !itemsForSupplier.some((i) => i._id === selectedItemId)
      ? allItems.find((i) => i._id === selectedItemId)
      : undefined;
  const itemDropdownOptions = selectedItemFallback ? [...itemsForSupplier, selectedItemFallback] : itemsForSupplier;

  // Same "keep a deactivated-but-referenced record selectable" fallback, applied to
  // Supplier — a single, header-level value here, so inject it back as an extra option
  // if it's been filtered out by the active-only filter.
  const selectedSupplierFallback =
    supplierId && !suppliers.some((s) => s._id === supplierId)
      ? allSuppliers.find((s) => s._id === supplierId)
      : undefined;
  const supplierDropdownOptions = selectedSupplierFallback ? [...suppliers, selectedSupplierFallback] : suppliers;

  // Same fallback applied to Godown. Godown is per-line here, so the "referenced" set
  // isn't just one value — it's every grid line's own godownId plus whatever's
  // currently selected in the entry row.
  const referencedGodownIds = new Set([...lines.map((l) => l.godownId), godownId].filter(Boolean));
  const missingGodowns = allGodowns.filter(
    (g) => referencedGodownIds.has(g._id) && !godowns.some((gd) => gd._id === g._id)
  );
  const godownDropdownOptions = missingGodowns.length ? [...godowns, ...missingGodowns] : godowns;

  const selectedItem = items.find((i) => i._id === selectedItemId) || allItems.find((i) => i._id === selectedItemId) || null;

  const activeRateEntries = (selectedItem?.mrpEntries || []).filter((e) => e.mrpActive !== false);

  useEffect(() => {
    if (skipAutoFillRef.current) {
      skipAutoFillRef.current = false;
      return;
    }
    if (!selectedItem) return;
    if (activeRateEntries.length > 0) {
      setSelectedRateIndex(0);
      setMrp(String(activeRateEntries[0].mrp ?? 0));
      setBeforeGstRate(String(activeRateEntries[0].purchaseRate ?? 0));
    } else {
      setSelectedRateIndex(null);
      setMrp(String(selectedItem.mrp ?? 0));
      setBeforeGstRate(String(selectedItem.purchaseRate ?? 0));
    }
  }, [selectedItemId]);

  const handleRateSelect = (idxStr: string) => {
    const idx = parseInt(idxStr, 10);
    const entry = activeRateEntries[idx];
    if (!entry) return;
    setSelectedRateIndex(idx);
    setMrp(String(entry.mrp ?? 0));
    setBeforeGstRate(String(entry.purchaseRate ?? 0));
  };

  const selectedRateEntry = selectedRateIndex !== null ? activeRateEntries[selectedRateIndex] : null;

  // See purchase/add/page.tsx — memoized so it only changes reference when
  // selectedItem/selectedRateEntry actually do, instead of defeating the `preview`
  // useMemo below by being a fresh object literal every render.
  const effectiveItem = useMemo(() => {
    if (!selectedItem) return null;
    return {
      ...selectedItem,
      packing: selectedRateEntry?.packing ?? selectedItem.packing,
      purchaseQty: selectedRateEntry?.purchaseQty ?? selectedItem.purchaseQty,
    };
  }, [selectedItem, selectedRateEntry]);

  const preview = useMemo(() => {
    if (!effectiveItem) return null;
    return computeLine(
      {
        caseQty: parseFloat(caseQty) || 0,
        pcsQty: parseFloat(pcsQty) || 0,
        freeQty: parseFloat(freeQty) || 0,
        beforeGstRate: parseFloat(beforeGstRate) || 0,
        lessPercent: parseFloat(lessPercent) || 0,
        lessRs: parseFloat(lessRs) || 0,
        cdPercent: parseFloat(cdPercent) || 0,
        cdRs: parseFloat(cdRs) || 0,
      },
      effectiveItem
    );
  }, [effectiveItem, caseQty, pcsQty, freeQty, beforeGstRate, lessPercent, lessRs, cdPercent, cdRs]);

  const resetEntryRow = () => {
    setSelectedItemId("");
    setSelectedRateIndex(null);
    setMrp("0");
    setCaseQty("0");
    setPcsQty("0");
    setFreeQty("0");
    setBeforeGstRate("0");
    setLessPercent("0");
    setLessRs("0");
    setCdPercent("0");
    setCdRs("0");
    setCondition("Fresh");
  };

  const handleAddLine = () => {
    if (!selectedItem) {
      toast.error("Select an item first");
      return;
    }
    const c = parseFloat(caseQty) || 0;
    const p = parseFloat(pcsQty) || 0;
    const fq = parseFloat(freeQty) || 0;
    const rate = parseFloat(beforeGstRate) || 0;
    const lessPercentVal = parseFloat(lessPercent) || 0;
    const lessRsVal = parseFloat(lessRs) || 0;
    const cdPercentVal = parseFloat(cdPercent) || 0;
    const cdRsVal = parseFloat(cdRs) || 0;
    if (!godownId) {
      toast.error("Select a Godown for this line");
      return;
    }
    if (c <= 0 && p <= 0) {
      toast.error("Enter Case or Pcs quantity");
      return;
    }
    if (c < 0 || p < 0 || fq < 0) {
      toast.error("Quantities cannot be negative");
      return;
    }
    if (!Number.isInteger(c) || !Number.isInteger(p) || !Number.isInteger(fq)) {
      toast.error("Case, Pcs, and Free Qty must be whole numbers");
      return;
    }
    if (rate < 0 || lessPercentVal < 0 || lessRsVal < 0 || cdPercentVal < 0 || cdRsVal < 0) {
      toast.error("Rate and discount values cannot be negative");
      return;
    }
    if (!preview) return;
    // See purchase/add/page.tsx — nothing previously capped combined discounts
    // against the line's own amount.
    if (preview.taxableValue < 0) {
      toast.error("Discounts cannot exceed the line amount");
      return;
    }

    const line: Line = {
      key: `${selectedItem._id}-${Date.now()}`,
      itemId: selectedItem._id,
      itemName: selectedItem.itemName,
      packing: preview.packing,
      purchaseQty: preview.purchaseQty,
      mrp: parseFloat(mrp) || 0,
      godownId,
      caseQty: c,
      pcsQty: p,
      freeQty: parseFloat(freeQty) || 0,
      totalPieces: preview.totalPieces,
      beforeGstRate: parseFloat(beforeGstRate) || 0,
      lessPercent: parseFloat(lessPercent) || 0,
      lessRs: parseFloat(lessRs) || 0,
      cdPercent: parseFloat(cdPercent) || 0,
      cdRs: parseFloat(cdRs) || 0,
      afterGstRate: preview.afterGstRate,
      amount: preview.amount,
      taxableValue: preview.taxableValue,
      gstPercent: preview.gstPercent,
      gstAmount: preview.gstAmount,
      netValue: preview.netValue,
      condition,
    };

    // Mirrors purchaseReturnController.js's validateAgainstOriginal — same key
    // (itemId|mrp), same "billed" computation from the fetched original
    // Purchase's lines — but checked here, before the line joins the grid,
    // instead of only surfacing as a Save-time error the user then has to go
    // back and fix.
    if (originalItems.length > 0) {
      const key = `${line.itemId}|${line.mrp}`;
      const originallyBilled = originalItems
        .filter((o: any) => `${o.itemId}|${o.mrp}` === key)
        .reduce((sum: number, o: any) => sum + (o.caseQty || 0) * (o.packing || 1) + (o.pcsQty || 0), 0);
      const alreadyReturning = lines
        .filter((l) => `${l.itemId}|${l.mrp}` === key)
        .reduce((sum, l) => sum + l.caseQty * l.packing + l.pcsQty, 0);
      const returningNow = alreadyReturning + line.caseQty * line.packing + line.pcsQty;
      if (returningNow > originallyBilled) {
        toast.error(
          `Cannot return more than was originally purchased for "${line.itemName}" (originally billed: ${originallyBilled} pcs, returning: ${returningNow} pcs)`
        );
        return;
      }
    }

    setLines((prev) => [...prev, line]);
    resetEntryRow();
  };

  const handleRemoveLine = (key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const handleEditLine = (line: Line) => {
    const targetItem = items.find((i) => i._id === line.itemId) || allItems.find((i) => i._id === line.itemId);
    const targetActiveEntries = (targetItem?.mrpEntries || []).filter((e) => e.mrpActive !== false);
    const idx = targetActiveEntries.findIndex((e) => Math.abs((e.mrp ?? 0) - line.mrp) < 0.001);
    const targetSupplierId = typeof targetItem?.supplierId === "string" ? targetItem.supplierId : targetItem?.supplierId?._id;

    skipAutoFillRef.current = true;
    // If the target item has no supplier, clear the filter rather than leaving a
    // stale one active — see purchase/add/page.tsx.
    setSupplierId(targetSupplierId || "");
    setSelectedItemId(line.itemId);
    setSelectedRateIndex(idx >= 0 ? idx : null);
    setGodownId(line.godownId);
    setMrp(String(line.mrp));
    setCaseQty(String(line.caseQty));
    setPcsQty(String(line.pcsQty));
    setFreeQty(String(line.freeQty));
    setBeforeGstRate(String(line.beforeGstRate));
    setLessPercent(String(line.lessPercent));
    setLessRs(String(line.lessRs));
    setCdPercent(String(line.cdPercent));
    setCdRs(String(line.cdRs));
    setCondition(line.condition || "Fresh");

    handleRemoveLine(line.key);
  };

  const handleLookupInvoice = async () => {
    if (!companyId || !originalInvoiceNo.trim()) {
      toast.error("Enter an invoice number to look up");
      return;
    }
    setLooking(true);
    try {
      const original: any = await purchaseReturnService.lookupOriginalInvoice(companyId, originalInvoiceNo.trim());
      setOriginalPurchaseId(original._id);
      setOriginalItems(original.items || []);
      setOriginalInvoiceDate(original.invoiceDate ? new Date(original.invoiceDate).toISOString().slice(0, 10) : "");

      const firstItemId = original.items?.[0]?.itemId;
      const matchedItem = items.find((i) => i._id === firstItemId);
      const suggestedSupplierId =
        matchedItem && (typeof matchedItem.supplierId === "string" ? matchedItem.supplierId : matchedItem.supplierId?._id);
      if (suggestedSupplierId) setSupplierId(suggestedSupplierId);

      const loadedLines: Line[] = (original.items || []).map((l: any, idx: number) => ({
        key: `orig-${idx}-${Date.now()}`,
        itemId: l.itemId,
        itemName: l.itemName,
        packing: l.packing,
        purchaseQty: l.purchaseQty,
        mrp: l.mrp,
        godownId: typeof l.godownId === "string" ? l.godownId : l.godownId?._id || "",
        caseQty: l.caseQty,
        pcsQty: l.pcsQty,
        freeQty: l.freeQty,
        totalPieces: l.totalPieces,
        beforeGstRate: l.beforeGstRate,
        lessPercent: l.lessPercent,
        lessRs: l.lessRs,
        cdPercent: l.cdPercent,
        cdRs: l.cdRs,
        afterGstRate: l.afterGstRate,
        amount: l.amount,
        taxableValue: l.taxableValue,
        gstPercent: l.gstPercent,
        gstAmount: l.gstAmount,
        netValue: l.netValue,
        condition: "Fresh" as const,
      }));
      setLines(loadedLines);
      toast.success(`Loaded ${loadedLines.length} item(s) from invoice ${original.invoiceNo}`);
    } catch (err: any) {
      toast.error(err.message || "No purchase invoice found with that number");
    } finally {
      setLooking(false);
    }
  };

  const totals = useMemo(() => {
    return lines.reduce(
      (acc, l) => {
        acc.totalItems += 1;
        acc.totalCase += l.caseQty;
        acc.totalPcs += l.pcsQty;
        acc.totalQty += l.totalPieces;
        acc.totalTaxableValue += l.taxableValue;
        acc.totalGstAmount += l.gstAmount;
        acc.totalAmount += l.amount;
        acc.netAmount += l.netValue;
        return acc;
      },
      { totalItems: 0, totalCase: 0, totalPcs: 0, totalQty: 0, totalTaxableValue: 0, totalGstAmount: 0, totalAmount: 0, netAmount: 0 }
    );
  }, [lines]);

  // See purchase/add/page.tsx — negative means the supplier has refunded more than
  // this return is worth (a genuine excess, not an error); left unclamped, shown
  // as a clearly-labeled Excess Refund instead.
  const pendingAmountValue = totals.netAmount - (parseFloat(refundAmount) || 0);

  // Downloads the server-rendered GST debit memo for this purchase return.
  // Prints whatever is SAVED on the server, not any unsaved edits in this form.
  const handlePrintInvoice = async () => {
    try {
      await purchaseReturnService.downloadInvoice(
        purchaseReturnId,
        `Debit_Memo_${returnNo || purchaseReturnId}.pdf`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to download invoice");
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!companyId) return;
    if (savingRef.current) return;

    if (!returnNo.trim() || !returnDate) {
      toast.error("Please fill Return No and Return Date");
      return;
    }
    if (!supplierId) {
      toast.error("Please select a Supplier");
      return;
    }
    if (lines.length === 0) {
      toast.error("Add at least one item");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await purchaseReturnService.updatePurchaseReturn(purchaseReturnId, {
        returnNo: returnNo.trim(),
        returnDate,
        supplierId,
        originalInvoiceNo: originalInvoiceNo.trim(),
        originalPurchaseId: originalPurchaseId || null,
        notes,
        refundAmount: parseFloat(refundAmount) || 0,
        paymentMode,
        bankAccountId: usesBankAccount(paymentMode) ? bankAccountId : undefined,
        dueDate: dueDate || null,
        items: lines.map((l) => ({
          itemId: l.itemId,
          mrp: l.mrp,
          godownId: l.godownId,
          caseQty: l.caseQty,
          pcsQty: l.pcsQty,
          freeQty: l.freeQty,
          beforeGstRate: l.beforeGstRate,
          lessPercent: l.lessPercent,
          lessRs: l.lessRs,
          cdPercent: l.cdPercent,
          cdRs: l.cdRs,
          condition: l.condition,
        })),
        narrationIds: attachedNarrations.map((n) => ({ narrationId: n._id, code: n.code })),
      });
      toast.success("Purchase Return updated");
      router.push("/purchase-return");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to update purchase return");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!companyId) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">Please select a company first.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="space-y-4 p-6 animate-pulse" aria-label="Loading">
          <div className="h-8 w-48 rounded bg-gray-200" />
          <div className="h-4 w-72 rounded bg-gray-200" />
          <div className="h-64 rounded-xl bg-gray-100" />
        </div>
      </div>
    );
  }

  const inputClass = "!h-[32px] !py-1 !px-2 !text-sm !rounded-md !bg-white";
  const selectClass = "!h-[32px] !py-1 !px-2 !text-sm !rounded-md !bg-white flex items-center";
  const rowLabel = "w-[150px] align-top pt-1.5 font-medium text-gray-700 whitespace-nowrap";

  const selectedGodownBucket = godownId
    ? selectedRateEntry?.godownStock?.find((g) => String(g.godownId) === String(godownId))
    : undefined;
  const stockPcs = godownId
    ? selectedGodownBucket?.openingStockFreshPcs ?? 0
    : selectedRateEntry?.openingStockFreshPcs ?? selectedItem?.openingStockFreshPcs ?? 0;
  const stockPacking = selectedRateEntry?.packing ?? selectedItem?.packing ?? 1;
  const stockCase = Math.floor(stockPcs / stockPacking);
  const stockLoose = stockPcs - stockCase * stockPacking;
  const stockExpiredPcs = godownId
    ? selectedGodownBucket?.openingStockExpiredPcs ?? 0
    : selectedRateEntry?.openingStockExpiredPcs ?? selectedItem?.openingStockExpiredPcs ?? 0;

  const gridColumns = [
    { key: "idx", header: "#", accessor: (_: Line, i: number) => i + 1 },
    { key: "item", header: "Item Name", accessor: (l: Line) => l.itemName },
    {
      key: "subGroup",
      header: "Sub Group",
      accessor: (l: Line) => {
        const item = allItems.find((i) => i._id === l.itemId);
        const sub = item && typeof item.itemSubGroupId === "object" ? item.itemSubGroupId?.name : "";
        return sub || "-";
      },
    },
    {
      key: "godown",
      header: "Godown",
      accessor: (l: Line) => {
        // allGodowns, not the active-only `godowns` — a line can reference a
        // godown that's since been deactivated, and this grid row must still
        // show its real name instead of silently falling back to "-".
        const g = allGodowns.find((gd) => gd._id === l.godownId);
        return g ? godownLabel(g) : "-";
      },
    },
    { key: "mrp", header: "MRP Rs", align: "right" as const, accessor: (l: Line) => l.mrp.toFixed(2) },
    { key: "case", header: "Case", align: "right" as const, accessor: (l: Line) => l.caseQty },
    { key: "pcs", header: "Pcs", align: "right" as const, accessor: (l: Line) => l.pcsQty },
    { key: "totalPieces", header: "Total Pcs", align: "right" as const, accessor: (l: Line) => l.totalPieces },
    {
      key: "condition",
      header: "Condition",
      accessor: (l: Line) => (
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${conditionPillClass(l.condition)}`}>
          {l.condition}
        </span>
      ),
    },
    { key: "rate", header: "Rate Rs", align: "right" as const, accessor: (l: Line) => l.beforeGstRate.toFixed(2) },
    { key: "amount", header: "Amount Rs", align: "right" as const, accessor: (l: Line) => l.netValue.toFixed(2) },
    {
      key: "actions",
      header: "",
      accessor: (l: Line) => (
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => handleEditLine(l)} className="text-blue-500 hover:text-blue-700" title="Edit this line">
            <Pencil size={15} />
          </button>
          <button type="button" onClick={() => handleRemoveLine(l.key)} className="text-red-500 hover:text-red-700" title="Remove this line">
            <X size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto page-bg min-h-screen font-sans">
      <FormToolbar
        title="Purchase Return - Edit"
        onSave={handleSave}
        isSaving={saving}
        onCancel={() => router.push("/purchase-return")}
        onClose={() => router.push("/purchase-return")}
        extraActions={
          // Explicit type="button" — a bare <button> inside a <form> defaults
          // to submit, which has already caused a real accidental-save bug here.
          <Button type="button" variant="outline" size="sm" onClick={handlePrintInvoice} leftIcon={<Printer size={14} />}>
            Print Invoice
          </Button>
        }
      />

      <div className="p-3 flex flex-col xl:flex-row gap-4 text-sm">
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {/* Header */}
          <div className="border border-gray-300 bg-white p-4 rounded-md shadow-sm">
            <table className="w-full border-separate" style={{ borderSpacing: "0 10px" }}>
              <tbody>
                <tr>
                  <td className={rowLabel}>Original Invoice No.</td>
                  <td className="relative z-[66]">
                    <div className="flex items-center gap-2 w-72">
                      <Input
                        value={originalInvoiceNo}
                        onChange={(e) => {
                          const next = e.target.value;
                          setOriginalInvoiceNo(next);
                          // See purchase-return/add/page.tsx for why this reset exists.
                          if (originalPurchaseId) setOriginalPurchaseId("");
                        }}
                        className={`${inputClass} flex-1`}
                        placeholder="Optional - auto-fills items below"
                      />
                      <Button type="button" size="sm" variant="outline" onClick={handleLookupInvoice} disabled={looking} leftIcon={<Search size={14} />}>
                        {looking ? "..." : "Fetch"}
                      </Button>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Return No. <span className="text-red-500 font-bold">*</span></td>
                  <td>
                    <div className="w-48">
                      <Input value={returnNo} onChange={(e) => setReturnNo(e.target.value)} className={inputClass} />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Return Date <span className="text-red-500 font-bold">*</span></td>
                  <td className="relative z-[65]">
                    <div className="w-48">
                      <DatePicker
                        value={returnDate}
                        onChange={setReturnDate}
                        className={inputClass}
                        placeholder="Select date"
                        minDate={originalInvoiceDate}
                        helperText={originalInvoiceDate ? `Cannot be before the original invoice (${originalInvoiceDate.split("-").reverse().join("-")})` : undefined}
                      />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Supplier <span className="text-red-500 font-bold">*</span></td>
                  <td className="relative z-[62]">
                    <div className="w-48">
                      <Select
                        options={supplierDropdownOptions.map((s) => ({ value: s._id, label: s.name }))}
                        value={supplierId}
                        onChange={(val) => {
                          setSupplierId(val);
                          setSelectedItemId("");
                        }}
                        className={selectClass}
                        placeholder="Select Supplier"
                      />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Notes</td>
                  <td>
                    <Input value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputClass} w-full`} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Entry row */}
          <div className="border border-gray-300 bg-white p-4 rounded-md shadow-sm">
            <h3 className="font-semibold text-gray-800 mb-3 border-b pb-2">Add Return Item</h3>
            <table className="w-full border-separate" style={{ borderSpacing: "0 8px" }}>
              <tbody>
                <tr>
                  <td className={rowLabel}>Item Name</td>
                  <td className="relative z-[55]">
                    <Select
                      options={itemDropdownOptions.map((i) => ({ value: i._id, label: itemLabel(i) }))}
                      value={selectedItemId}
                      onChange={setSelectedItemId}
                      className={selectClass}
                      placeholder={!supplierId ? "Select Supplier first" : itemsForSupplier.length === 0 ? "No items for this supplier" : "Select Item"}
                      disabled={!supplierId || itemsForSupplier.length === 0}
                    />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Godown <span className="text-red-500 font-bold">*</span></td>
                  <td className="relative z-[54]">
                    <Select
                      options={godownDropdownOptions.map((g) => ({ value: g._id, label: godownLabel(g) }))}
                      value={godownId}
                      onChange={setGodownId}
                      className={selectClass}
                      placeholder="Select Godown"
                    />
                  </td>
                </tr>
                {selectedItem && activeRateEntries.length > 0 && (
                  <tr>
                    <td className={rowLabel}>Rate</td>
                    <td className="relative z-[52]">
                      <Select
                        options={activeRateEntries.map((e, i) => ({
                          value: String(i),
                          label: `MRP ₹${(e.mrp || 0).toFixed(2)} - Rate ₹${(e.purchaseRate || 0).toFixed(2)}`,
                        }))}
                        value={selectedRateIndex !== null ? String(selectedRateIndex) : ""}
                        onChange={handleRateSelect}
                        className={selectClass}
                        placeholder="Select Rate"
                      />
                    </td>
                  </tr>
                )}
                <tr>
                  <td className={rowLabel}>M.R.P. Rs.</td>
                  <td>
                    <Input type="number" value={mrp} onChange={(e) => setMrp(e.target.value)} className={`${inputClass} text-right w-full`} />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Quantity</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium whitespace-nowrap mr-2 w-8">Case</span>
                        <Input type="number" value={caseQty} onChange={(e) => setCaseQty(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium whitespace-nowrap mr-2 w-6">Pcs</span>
                        <Input type="number" value={pcsQty} onChange={(e) => setPcsQty(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                      <div className="flex items-center flex-[1.2]">
                        <span className="text-xs text-gray-500 font-medium whitespace-nowrap mr-2 w-14">FQ (Free)</span>
                        <Input type="number" value={freeQty} onChange={(e) => setFreeQty(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Condition</td>
                  <td className="relative z-[50]">
                    <div className="w-48">
                      <Select
                        options={[
                          { value: "Fresh", label: "Fresh" },
                          { value: "Expired", label: "Expired" },
                          { value: "Damaged", label: "Damaged" },
                        ]}
                        value={condition}
                        onChange={(v) => setCondition(v as "Fresh" | "Expired" | "Damaged")}
                        className={selectClass}
                      />
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1">Reason for the return, for your records — stock is always taken from regular (Fresh) stock either way.</p>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Before GST Rate</td>
                  <td>
                    <Input type="number" value={beforeGstRate} onChange={(e) => setBeforeGstRate(e.target.value)} className={`${inputClass} text-right w-full`} />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Less %age / Rs</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium mr-2 w-4">%</span>
                        <Input type="number" value={lessPercent} onChange={(e) => setLessPercent(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium mr-2 w-4">Rs</span>
                        <Input type="number" value={lessRs} onChange={(e) => setLessRs(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>C.D. %age / Rs</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium mr-2 w-4">%</span>
                        <Input type="number" value={cdPercent} onChange={(e) => setCdPercent(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium mr-2 w-4">Rs</span>
                        <Input type="number" value={cdRs} onChange={(e) => setCdRs(e.target.value)} className={`${inputClass} text-right w-full`} />
                      </div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={`${rowLabel} font-bold text-red-700`}>After GST Rate</td>
                  <td>
                    <Input readOnly value={preview ? preview.afterGstRate.toFixed(4) : "0.0000"} className={`${inputClass} text-right bg-gray-50 text-red-600 font-bold w-full`} />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Amount</td>
                  <td>
                    <Input readOnly value={preview ? preview.amount.toFixed(2) : "0.00"} className={`${inputClass} text-right bg-gray-50 w-full`} />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Taxable Value</td>
                  <td>
                    <Input readOnly value={preview ? preview.taxableValue.toFixed(2) : "0.00"} className={`${inputClass} text-right bg-gray-50 w-full`} />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>GST Category</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium mr-2 w-4">%</span>
                        <Input readOnly value={preview ? preview.gstPercent.toFixed(2) : "0.00"} className={`${inputClass} text-right bg-gray-50 w-full`} />
                      </div>
                      <div className="flex items-center flex-1">
                        <span className="text-xs text-gray-500 font-medium mr-2 w-6">Amt</span>
                        <Input readOnly value={preview ? preview.gstAmount.toFixed(2) : "0.00"} className={`${inputClass} text-right bg-gray-50 w-full`} />
                      </div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className={`${rowLabel} font-bold text-blue-900`}>Net Value</td>
                  <td>
                    <Input readOnly value={preview ? preview.netValue.toFixed(2) : "0.00"} className={`${inputClass} text-right bg-gray-100 font-bold text-blue-900 w-full`} />
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="mt-3 flex justify-end">
              <Button type="button" onClick={handleAddLine} leftIcon={<Plus size={16} />} size="sm">
                Add Line
              </Button>
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <div className="border border-gray-300 bg-white rounded-md shadow-sm overflow-hidden">
            <Table columns={gridColumns as any} data={lines} emptyMessage="No items added yet. Fetch an original invoice or add a line manually." />
          </div>

          {/* Item Reference Panel */}
          <div className="border border-gray-300 bg-white rounded-md shadow-sm h-fit overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-200 bg-gray-50">
              <Package size={16} className="text-gray-500" />
              <h3 className="font-semibold text-gray-800 text-sm">Item Reference</h3>
            </div>
            {!selectedItem ? (
              <p className="text-sm text-gray-400 p-4">Select an item to see its rates and stock.</p>
            ) : (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-gray-50 rounded-lg p-2.5">
                    <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">MRP</div>
                    <div className="text-sm font-bold text-gray-900 mt-0.5">₹{(selectedRateEntry?.mrp ?? selectedItem.mrp ?? 0).toFixed(2)}</div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-2.5">
                    <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">Purc. Rate</div>
                    <div className="text-sm font-bold text-gray-900 mt-0.5">₹{(selectedRateEntry?.purchaseRate ?? selectedItem.purchaseRate ?? 0).toFixed(2)}</div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-2.5">
                    <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">Sale Rate</div>
                    <div className="text-sm font-bold text-gray-900 mt-0.5">₹{(selectedRateEntry?.retailRate ?? selectedItem.retailRate ?? 0).toFixed(2)}</div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-2.5">
                    <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">Packing</div>
                    <div className="text-sm font-bold text-gray-900 mt-0.5">{selectedRateEntry?.packing ?? selectedItem.packing ?? 1}</div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-medium uppercase tracking-wide mb-2">
                    <Boxes size={12} />
                    Stock in this Godown (returning reduces this — Condition is a record of why, it does not change which stock is taken)
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="bg-green-50 border border-green-100 rounded-lg py-2">
                      <div className="text-sm font-bold text-green-700">{stockPcs.toFixed(1)}</div>
                      <div className="text-[10px] text-green-600">Total Pcs</div>
                    </div>
                    <div className="bg-green-50 border border-green-100 rounded-lg py-2">
                      <div className="text-sm font-bold text-green-700">{stockCase}</div>
                      <div className="text-[10px] text-green-600">Case</div>
                    </div>
                    <div className="bg-green-50 border border-green-100 rounded-lg py-2">
                      <div className="text-sm font-bold text-green-700">{stockLoose.toFixed(1)}</div>
                      <div className="text-[10px] text-green-600">Loose</div>
                    </div>
                    <div className="bg-amber-50 border border-amber-100 rounded-lg py-2">
                      <div className="text-sm font-bold text-amber-700">{stockExpiredPcs.toFixed(1)}</div>
                      <div className="text-[10px] text-amber-600">Expired</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Totals */}
          <div className="border border-gray-300 bg-white p-4 rounded-md shadow-sm">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div>
                <div className="text-xs text-gray-500">No. of Items</div>
                <div className="font-bold text-lg">{totals.totalItems}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Total Case</div>
                <div className="font-bold text-lg">{totals.totalCase}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Total Qty (Pcs)</div>
                <div className="font-bold text-lg">{totals.totalQty}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Total Pcs (Loose)</div>
                <div className="font-bold text-lg">{totals.totalPcs}</div>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-gray-200 grid grid-cols-2 md:grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-xs text-gray-500">Taxable Value</div>
                <div className="font-semibold">₹{totals.totalTaxableValue.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">GST Amount</div>
                <div className="font-semibold">₹{totals.totalGstAmount.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-500">Net Amount</div>
                <div className="font-bold text-blue-900 text-lg">₹{totals.netAmount.toFixed(2)}</div>
              </div>
            </div>
          </div>

          {/* Payment */}
          <div className="border border-gray-300 bg-white p-4 rounded-md shadow-sm">
            <h3 className="font-semibold text-gray-800 mb-3 border-b pb-2">Refund</h3>
            <table className="w-full border-separate" style={{ borderSpacing: "0 8px" }}>
              <tbody>
                <tr>
                  <td className={rowLabel}>Refund Amount</td>
                  <td>
                    <Input type="number" min="0" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className={`${inputClass} text-right w-48`} />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Payment Mode</td>
                  <td className="relative z-[31]">
                    <div className="w-48">
                      <Select
                        options={[
                          { value: "Cash", label: "Cash" },
                          { value: "Bank", label: "Bank Account" }
                        ]}
                        value={paymentMode}
                        onChange={setPaymentMode}
                        searchable={false}
                      />
                    </div>
                  </td>
                </tr>
                {usesBankAccount(paymentMode) && (
                  <>
                    <tr>
                      <td className={rowLabel}>Bank Account</td>
                      <td className="relative z-[32]">
                        <Select
                          options={banks.map((b) => ({ value: b._id, label: `${b.bankName} - ${b.accountNumber} (Bal: ₹${(b.currentBalance || 0).toFixed(2)})` }))}
                          value={bankAccountId}
                          onChange={setBankAccountId}
                          placeholder="Select Bank"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td className={rowLabel}>Narrations</td>
                      <td className="relative z-[32]">
                        <div className="w-full">
                          <Select
                            options={allNarrations
                              .filter((n) => !attachedNarrations.some((a) => a._id === n._id))
                              .map((n) => ({ value: n._id, label: `${n.type}: ${n.code}` }))}
                            value={""}
                            onChange={(val) => {
                              const narration = allNarrations.find((n) => n._id === val);
                              if (narration && !attachedNarrations.some((n) => n._id === narration._id)) {
                                setAttachedNarrations((prev) => [...prev, { _id: narration._id, type: narration.type, code: narration.code }]);
                              }
                            }}
                            placeholder="Select a Narration to attach"
                          />
                          {attachedNarrations.length > 0 && (
                            <div className="flex flex-col gap-2 mt-2">
                              {attachedNarrations.map((n, idx) => (
                                <div key={n._id} className="flex items-center gap-2">
                                  <div className="flex-1 w-48">
                                    <Input
                                      value={n.code}
                                      onChange={(e) => {
                                        const newNarrations = [...attachedNarrations];
                                        newNarrations[idx].code = e.target.value;
                                        setAttachedNarrations(newNarrations);
                                      }}
                                      className={inputClass}
                                      placeholder={`Enter ${n.type}`}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setAttachedNarrations((prev) => prev.filter((x) => x._id !== n._id))}
                                    className="text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors p-1"
                                  >
                                    <X size={16} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  </>
                )}
                <tr>
                  <td className={rowLabel}>{pendingAmountValue < 0 ? "Excess Refund" : "Pending Amount"}</td>
                  <td>
                    <Input
                      readOnly
                      value={Math.abs(pendingAmountValue).toFixed(2)}
                      className={`${inputClass} text-right bg-gray-50 font-bold w-48 ${pendingAmountValue < 0 ? "text-green-600" : "text-red-600"}`}
                    />
                  </td>
                </tr>
                <tr>
                  <td className={rowLabel}>Due Date</td>
                  <td className="relative z-[30]">
                    <div className="w-48">
                      <DatePicker value={dueDate} onChange={setDueDate} className={inputClass} placeholder="Select date" />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
