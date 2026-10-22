"use client";

/**
 * Global quick-search command palette — Ctrl+K / Cmd+K from anywhere in the
 * dashboard. Mounted once in AdminLayout, so it is available on every
 * dashboard page.
 *
 * Searches Customers / Items / Suppliers in parallel (scoped to the active
 * company) and offers a few static navigation shortcuts, each gated by the
 * same canAction() the list pages already use so a staff member never sees an
 * action they can't perform.
 *
 * Read-only: this component never mutates data. It only reads through the
 * existing service layer and navigates.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Users,
  Package,
  Truck,
  X,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  Zap,
  ShoppingBag,
  ShoppingCart,
  PlusCircle,
  Loader2,
} from "lucide-react";
import { useCompany } from "@/context/CompanyContext";
import { canAction, PermissionModule, PermissionAction } from "@/lib/permissions";
import { customerService } from "@/services/customerService";
import { itemService } from "@/services/itemService";
import { supplierService } from "@/services/supplierService";

type ResultGroupKey = "customers" | "items" | "suppliers";

interface PaletteResult {
  id: string;
  label: string;
  secondary: string;
  href: string;
  group: ResultGroupKey;
}

interface QuickAction {
  label: string;
  href: string;
  icon: React.ElementType;
  moduleKey: PermissionModule;
  action: PermissionAction;
}

const GROUP_META: Record<ResultGroupKey, { label: string; icon: React.ElementType }> = {
  customers: { label: "Customers", icon: Users },
  items: { label: "Items", icon: Package },
  suppliers: { label: "Suppliers", icon: Truck },
};

// Drill-down routes verified against src/app/(dashboard):
//   customers/sales/[id] · items/stock/[id] · suppliers/purchases/[id]
const DRILLDOWN_ROUTE: Record<ResultGroupKey, (id: string) => string> = {
  customers: (id) => `/customers/sales/${id}`,
  items: (id) => `/items/stock/${id}`,
  suppliers: (id) => `/suppliers/purchases/${id}`,
};

const QUICK_ACTIONS: QuickAction[] = [
  { label: "New Sale", href: "/sale/add", icon: ShoppingCart, moduleKey: "sale", action: "create" },
  { label: "New Purchase", href: "/purchase/add", icon: ShoppingBag, moduleKey: "purchase", action: "create" },
  { label: "Add Item", href: "/items/add", icon: PlusCircle, moduleKey: "items", action: "create" },
];

const RESULTS_PER_GROUP = 5;

/** Pull a record list out of either `{data,pagination}` or a bare array. */
function toList(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  return payload?.data || [];
}

/** Join the parts of a secondary line, skipping blanks. */
function joinParts(...parts: (string | number | undefined | null)[]): string {
  return parts
    .map((p) => (p === null || p === undefined ? "" : String(p).trim()))
    .filter(Boolean)
    .join(" · ");
}

export const CommandPalette: React.FC = () => {
  const router = useRouter();
  const { activeCompany } = useCompany();
  const companyId = activeCompany?._id || "";

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PaletteResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Guards against a slower earlier request's response overwriting a faster
  // later one — same pattern as customers/page.tsx's loadRecords().
  const requestSeqRef = useRef(0);

  const close = useCallback(() => setIsOpen(false), []);

  // ---- Global Ctrl+K / Cmd+K listener -------------------------------------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        // preventDefault so the browser's own find/search bar doesn't open.
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Let any other part of the app open the palette (the header search button).
  useEffect(() => {
    const onOpen = () => setIsOpen(true);
    window.addEventListener("open-command-palette", onOpen);
    return () => window.removeEventListener("open-command-palette", onOpen);
  }, []);

  // ---- Open/close side effects -------------------------------------------
  useEffect(() => {
    if (!isOpen) {
      // Reset so the next open starts clean rather than showing stale hits.
      setQuery("");
      setResults([]);
      setHighlight(0);
      setLoading(false);
      document.body.style.overflow = "unset";
      return;
    }

    // Same body-scroll lock convention as components/ui/Dialog.tsx.
    document.body.style.overflow = "hidden";
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // ---- Debounced parallel search -----------------------------------------
  useEffect(() => {
    if (!isOpen) return;

    const term = query.trim();
    if (!term) {
      // Bump the sequence so an in-flight request can't land after the clear.
      requestSeqRef.current++;
      setResults([]);
      setLoading(false);
      setHighlight(0);
      return;
    }

    // No active company (e.g. super_admin before a company is resolved) —
    // the palette still opens, it just has nothing company-scoped to search.
    if (!companyId) {
      requestSeqRef.current++;
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(async () => {
      const mySeq = ++requestSeqRef.current;
      try {
        const [customersRes, itemsRes, suppliersRes] = await Promise.all([
          customerService.getCustomers(companyId, 1, RESULTS_PER_GROUP, term).catch(() => null),
          itemService.getItems(companyId, 1, RESULTS_PER_GROUP, term).catch(() => null),
          supplierService.getSuppliers(companyId, 1, RESULTS_PER_GROUP, term).catch(() => null),
        ]);
        if (requestSeqRef.current !== mySeq) return;

        const next: PaletteResult[] = [];

        toList(customersRes)
          .slice(0, RESULTS_PER_GROUP)
          .forEach((c: any) => {
            if (!c?._id) return;
            next.push({
              id: c._id,
              label: c.name || "(unnamed customer)",
              secondary: joinParts(c.city, c.mobile || c.phone) || "Customer",
              href: DRILLDOWN_ROUTE.customers(c._id),
              group: "customers",
            });
          });

        toList(itemsRes)
          .slice(0, RESULTS_PER_GROUP)
          .forEach((i: any) => {
            if (!i?._id) return;
            next.push({
              id: i._id,
              label: i.itemName || "(unnamed item)",
              secondary:
                joinParts(
                  i.codeBarCode,
                  i.hsnCode ? `HSN ${i.hsnCode}` : "",
                  i.itemSubGroupId?.name
                ) || "Item",
              href: DRILLDOWN_ROUTE.items(i._id),
              group: "items",
            });
          });

        toList(suppliersRes)
          .slice(0, RESULTS_PER_GROUP)
          .forEach((s: any) => {
            if (!s?._id) return;
            next.push({
              id: s._id,
              label: s.name || "(unnamed supplier)",
              secondary: joinParts(s.city, s.mobile || s.phone) || "Supplier",
              href: DRILLDOWN_ROUTE.suppliers(s._id),
              group: "suppliers",
            });
          });

        setResults(next);
        setHighlight(0);
      } catch {
        if (requestSeqRef.current !== mySeq) return;
        setResults([]);
      } finally {
        if (requestSeqRef.current === mySeq) setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [isOpen, query, companyId]);

  // ---- Permission-gated quick actions ------------------------------------
  // canAction() reads the user out of localStorage, so it's only evaluated
  // once the palette is actually open (i.e. client-side, post-hydration).
  const quickActions = useMemo(() => {
    if (!isOpen) return [];
    return QUICK_ACTIONS.filter((a) => canAction(a.moduleKey, a.action));
  }, [isOpen]);

  const hasQuery = query.trim().length > 0;

  // The flattened, keyboard-navigable list: records when searching, otherwise
  // just the quick actions.
  const navigable = useMemo(() => {
    const recordTargets = results.map((r) => r.href);
    const actionTargets = quickActions.map((a) => a.href);
    return hasQuery ? [...recordTargets, ...actionTargets] : actionTargets;
  }, [results, quickActions, hasQuery]);

  // Keep the highlight inside bounds whenever the list length changes.
  useEffect(() => {
    setHighlight((h) => (navigable.length === 0 ? 0 : Math.min(h, navigable.length - 1)));
  }, [navigable.length]);

  const go = useCallback(
    (href: string) => {
      setIsOpen(false);
      router.push(href);
    },
    [router]
  );

  // ---- Keyboard navigation within the palette ----------------------------
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (navigable.length === 0) return;
      setHighlight((h) => (h + 1) % navigable.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (navigable.length === 0) return;
      setHighlight((h) => (h - 1 + navigable.length) % navigable.length);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const target = navigable[highlight];
      if (target) go(target);
    }
  };

  // Scroll the highlighted row into view as the user arrows through.
  useEffect(() => {
    if (!isOpen) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-nav-index="${highlight}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [highlight, isOpen, navigable.length]);

  if (!isOpen) return null;

  // Group the record results for rendering while keeping each row's index in
  // the flattened navigable list (so Up/Down crosses groups seamlessly).
  const groupedResults = (["customers", "items", "suppliers"] as ResultGroupKey[])
    .map((key) => ({
      key,
      rows: results
        .map((r, idx) => ({ ...r, navIndex: idx }))
        .filter((r) => r.group === key),
    }))
    .filter((g) => g.rows.length > 0);

  const actionIndexOffset = hasQuery ? results.length : 0;

  return (
    <div className="fixed inset-0 z-[120] flex items-start justify-center p-4 pt-[12vh]">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-brand-950/50 backdrop-blur-xs animate-fadeIn"
        onClick={close}
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick search"
        className="relative z-10 w-full max-w-xl bg-surface border border-line rounded-xl shadow-2xl overflow-hidden flex flex-col animate-slideUp"
      >
        {/* Search field */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-line">
          <Search className="h-4 w-4 text-ink-faint shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search customers, items, suppliers…"
            className="flex-1 bg-transparent outline-none text-sm text-ink placeholder:text-ink-faint"
          />
          {loading && <Loader2 className="h-4 w-4 text-brand-500 animate-spin shrink-0" />}
          <button
            type="button"
            onClick={close}
            aria-label="Close search"
            className="shrink-0 p-1 rounded-lg text-ink-muted hover:bg-brand-50 hover:text-brand-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[55vh] overflow-y-auto py-2">
          {hasQuery && !companyId && (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">
              No active company selected — record search is unavailable.
            </p>
          )}

          {hasQuery &&
            companyId &&
            groupedResults.map((group) => {
              const Meta = GROUP_META[group.key];
              const GroupIcon = Meta.icon;
              return (
                <div key={group.key} className="mb-1">
                  <div className="flex items-center gap-2 px-4 py-1.5">
                    <GroupIcon className="h-3.5 w-3.5 text-brand-600" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      {Meta.label}
                    </span>
                  </div>
                  {group.rows.map((row) => {
                    const active = row.navIndex === highlight;
                    return (
                      <button
                        key={`${group.key}-${row.id}`}
                        type="button"
                        data-nav-index={row.navIndex}
                        onMouseEnter={() => setHighlight(row.navIndex)}
                        onClick={() => go(row.href)}
                        className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left transition-colors ${
                          active ? "bg-brand-50 text-brand-700" : "text-ink hover:bg-brand-50"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold truncate">{row.label}</span>
                          <span className="block text-[11px] text-ink-muted truncate">
                            {row.secondary}
                          </span>
                        </span>
                        {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-brand-600" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}

          {hasQuery && companyId && !loading && results.length === 0 && (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">
              No results for &ldquo;{query.trim()}&rdquo;
            </p>
          )}

          {/* Quick actions — the sole content of the pre-typing empty state. */}
          {quickActions.length > 0 && (
            <div className={hasQuery ? "mt-1 border-t border-line-soft pt-2" : ""}>
              <div className="flex items-center gap-2 px-4 py-1.5">
                <Zap className="h-3.5 w-3.5 text-accent-600" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Quick actions
                </span>
              </div>
              {quickActions.map((action, i) => {
                const navIndex = actionIndexOffset + i;
                const active = navIndex === highlight;
                const ActionIcon = action.icon;
                return (
                  <button
                    key={action.href}
                    type="button"
                    data-nav-index={navIndex}
                    onMouseEnter={() => setHighlight(navIndex)}
                    onClick={() => go(action.href)}
                    className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${
                      active ? "bg-brand-50 text-brand-700" : "text-ink hover:bg-brand-50"
                    }`}
                  >
                    <ActionIcon className="h-4 w-4 shrink-0 text-brand-600" />
                    <span className="text-sm font-medium flex-1 truncate">{action.label}</span>
                    {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-brand-600" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center gap-4 px-4 py-2 border-t border-line bg-surface-sunken text-[10px] text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <ArrowUp className="h-3 w-3" />
            <ArrowDown className="h-3 w-3" />
            Navigate
          </span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" />
            Open
          </span>
          <span className="inline-flex items-center gap-1">Esc Close</span>
        </div>
      </div>
    </div>
  );
};
