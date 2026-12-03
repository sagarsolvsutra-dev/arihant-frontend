"use client";

import React, { useState, useEffect, useRef } from "react";
import SubscriptionProvider from "@/components/SubscriptionProvider";
import SubscriptionBanner from "@/components/SubscriptionBanner";
import ReadOnlyBanner from "@/components/ReadOnlyBanner";
import PlanStatusIndicator from "@/components/PlanStatusIndicator";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  Tag,
  Settings,
  Users,
  Layers,
  Bell,
  Building2,
  LogOut,
  ChevronDown,
  ArrowLeft,
  User as UserIcon,
  FileText,
  Menu,
  X,
  RotateCcw,
  ArrowLeftRight,
  UserCog,
  Search,
  AlertTriangle,
  Package,
  Landmark,
  CheckCircle2,
  CreditCard,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { CommandPalette } from "@/components/ui/CommandPalette";
import { useCompany } from "@/context/CompanyContext";
import { formatDate } from "@/lib/date";
import { can, PermissionsMap, PermissionModule } from "@/lib/permissions";
import { BrandLogo } from "@/components/ui/BrandLogo";
import {
  notificationService,
  NotificationGroup,
  NotificationSeverity,
} from "@/services/notificationService";

interface AdminLayoutProps {
  children: React.ReactNode;
}

// Each master-data page is its own separately-grantable permission module
// now (see lib/permissions.ts's history note) — every link here is gated on
// its own moduleKey's "view" grant, not one shared "masters" flag.
const MASTER_LINKS: { label: string; href: string; moduleKey: PermissionModule; section: "Parties & Items" | "Inventory" | "Accounting" }[] = [
  { label: "Suppliers", href: "/suppliers", moduleKey: "suppliers", section: "Parties & Items" },
  { label: "Supplier Groups", href: "/supplier-groups", moduleKey: "supplierGroups", section: "Parties & Items" },
  { label: "Customers", href: "/customers", moduleKey: "customers", section: "Parties & Items" },
  { label: "Customer Groups", href: "/customer-groups", moduleKey: "customerGroups", section: "Parties & Items" },
  { label: "Salesmans", href: "/salesmen", moduleKey: "salesmen", section: "Parties & Items" },
  { label: "Items / M.R.Ps.", href: "/items", moduleKey: "items", section: "Parties & Items" },
  { label: "Categories", href: "/item-names", moduleKey: "itemNames", section: "Parties & Items" },
  { label: "Item Sub Groups", href: "/item-sub-groups", moduleKey: "itemSubGroups", section: "Parties & Items" },
  { label: "Schemes", href: "/schemes", moduleKey: "schemes", section: "Parties & Items" },
  { label: "Godowns", href: "/godowns", moduleKey: "godowns", section: "Inventory" },
  { label: "Godown Groups", href: "/godown-groups", moduleKey: "godownGroups", section: "Inventory" },
  { label: "HSN Codes", href: "/hsn", moduleKey: "hsn", section: "Inventory" },
  { label: "Bank Accounts", href: "/bank-accounts", moduleKey: "bankAccounts", section: "Accounting" },
  { label: "Accounts", href: "/accounts", moduleKey: "accounts", section: "Accounting" },
  { label: "Account Groups", href: "/account-groups", moduleKey: "accountGroups", section: "Accounting" },
  { label: "Narrations", href: "/narrations", moduleKey: "narrations", section: "Accounting" },
];

// Presentation for the notification bell's groups. Severity comes from the
// backend (it's the one that knows whether e.g. a bank balance is merely zero
// or genuinely negative) and maps straight onto the shared .icon-chip-* /
// .badge-soft-* design tokens, so a new severity never needs new CSS here.
const SEVERITY_CHIP: Record<NotificationSeverity, string> = {
  danger: "icon-chip-danger",
  warning: "icon-chip-warning",
  info: "icon-chip-info",
};
const SEVERITY_BADGE: Record<NotificationSeverity, string> = {
  danger: "badge-soft-danger",
  warning: "badge-soft-warning",
  info: "badge-soft-brand",
};
const GROUP_ICON: Record<NotificationGroup["type"], React.ReactNode> = {
  lowStock: <Package className="h-4 w-4" />,
  overdueCustomers: <AlertTriangle className="h-4 w-4" />,
  bankBalances: <Landmark className="h-4 w-4" />,
};

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const { activeCompany, companies, selectedCompanyId, setSelectedCompanyId, canSwitchCompany } = useCompany();
  const pathname = usePathname();
  const router = useRouter();
  const [notificationGroups, setNotificationGroups] = useState<NotificationGroup[]>([]);
  const [notificationsCount, setNotificationsCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isMastersOpen, setIsMastersOpen] = useState(false);
  const [sidebarView, setSidebarView] = useState<"main" | "masters">("main");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  // Resolved after mount only — reading navigator during render would produce
  // a server/client hydration mismatch on the shortcut hint.
  const [isMacPlatform, setIsMacPlatform] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMacPlatform(/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  // Close the mobile sidebar drawer whenever the route changes
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [pathname]);

  // Close user menu on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setShowUserMenu(false);
      }
    }
    if (showUserMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showUserMenu]);

  // Close notification dropdown on click outside — same pattern as the user
  // menu above, with its own ref so the two don't close each other.
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target as Node)
      ) {
        setShowNotifications(false);
      }
    }
    if (showNotifications) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showNotifications]);

  // Real notification data: loaded once on mount and refreshed whenever the
  // tab regains focus (alerts like low stock / overdue customers change from
  // other people's actions, so a long-open tab would otherwise go stale).
  // Failures are swallowed to console deliberately — the bell is header
  // chrome on every page, so a flaky/expired-token call must never block the
  // layout from rendering or fire a toast on every single navigation.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await notificationService.getNotifications();
        if (cancelled) return;
        setNotificationGroups(Array.isArray(res?.groups) ? res.groups : []);
        setNotificationsCount(typeof res?.count === "number" ? res.count : 0);
      } catch (err) {
        console.error("Failed to load notifications:", err);
      }
    };

    load();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Keep sidebar view in sync with the current route: switch TO "masters" when the
  // pathname matches a master page, and back to "main" otherwise — the "otherwise"
  // half was previously missing, so navigating from a master page to a non-master
  // one (e.g. a Supplier's purchase-history drill-down link to /purchase/edit/:id,
  // or browser Back/Forward) left the sidebar stuck showing the Masters submenu
  // with no Dashboard/Purchase/Sell links visible.
  useEffect(() => {
    const masterPaths = ["/hsn", "/items", "/item-names", "/item-sub-groups", "/customers", "/customer-groups", "/suppliers", "/supplier-groups", "/godowns", "/godown-groups", "/salesmen", "/schemes", "/bank-accounts", "/account-groups", "/accounts", "/narrations"];
    const isMasterPath = masterPaths.some(path => pathname === path || pathname?.startsWith(path));
    setSidebarView(isMasterPath ? "masters" : "main");
  }, [pathname]);

  // Read user from localStorage immediately (no useEffect delay)
  const [user, setUser] = useState<any>(() => {
    if (typeof window !== "undefined") {
      const userData = localStorage.getItem("user");
      if (userData) {
        try {
          return JSON.parse(userData);
        } catch {
          return null;
        }
      }
    }
    return null;
  });

  const isSuperAdmin = user?.role === "super_admin";
  const isCompanyAdmin = user?.role === "company_admin";
  const isStaff = user?.role === "staff";

  // Only meaningful for staff — company_admin always has full access
  // regardless of what (if anything) is granted here. See CLAUDE.md's
  // Staff & Permissions section / lib/permissions.ts for the canonical
  // module list + per-module CRUD shape this must stay in sync with.
  // Nav visibility is driven by "view" specifically — a staff member with
  // e.g. sale.create but not sale.view still needs to be ABLE to open Sale
  // to use that create permission, so "view" is really "can open this
  // module's pages at all," not a narrower read-only distinction here.
  const permissions: PermissionsMap = user?.permissions || {};
  const hasPermission = (key: PermissionModule) => isCompanyAdmin || can(permissions, key, "view");
  // Gates the Masters toggle button itself — shown if ANY master-data module
  // is viewable, even though each individual link inside is gated on its own
  // moduleKey (see MASTER_LINKS.filter above).
  const hasAnyMasterPermission = isCompanyAdmin || MASTER_LINKS.some((l) => hasPermission(l.moduleKey));

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      // Try to call backend logout (best effort)
      const token = localStorage.getItem("token");
      if (token) {
        try {
          await fetch(
            `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api"}/auth/logout`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
            }
          );
        } catch {
          // Continue with client-side logout even if backend fails
        }
      }

      // Clear all client-side state
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("selectedCompanyId");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("auth-state-change"));
      }

      toast.success("Logged out successfully");
      setConfirmLogout(false);

      // Force full reload to clear all state
      setTimeout(() => {
        window.location.href = "/login";
      }, 300);
    } catch (err) {
      toast.error("Logout failed");
      setLoggingOut(false);
    }
  };

  const getMenuItems = () => {
    if (isSuperAdmin) {
      return [
        {
          id: "sa-dashboard",
          label: "Dashboard",
          englishLabel: "Dashboard",
          icon: <LayoutDashboard className="h-5 w-5" />,
          href: "/dashboard",
        },
        {
          id: "sa-companies",
          label: "Companies",
          englishLabel: "Companies",
          icon: <Building2 className="h-5 w-5" />,
          href: "/super-admin/companies",
        },
        {
          id: "sa-users",
          label: "Users",
          englishLabel: "Users",
          icon: <Users className="h-5 w-5" />,
          href: "/super-admin/users",
        },
        {
          // Admins only. The screen shows and edits the SolvSutra billing connection,
          // including its API key.
          id: "sa-subscription",
          label: "Subscription",
          englishLabel: "Subscription",
          icon: <CreditCard className="h-5 w-5" />,
          href: "/subscription",
        },
      ];
    }
    // Company Admin always sees every module (hasPermission short-circuits
    // true for them); Staff only sees the modules they've actually been
    // granted — built dynamically from `permissions` instead of the old
    // hardcoded "staff gets Dashboard+Reports only, nothing else" menu.
    const items = [
      {
        id: "ca-dashboard",
        label: "Dashboard",
        englishLabel: "Dashboard",
        icon: <LayoutDashboard className="h-5 w-5" />,
        href: "/dashboard",
      },
      {
        // A company_admin is who actually renews the plan, so the link belongs in their menu
        // too - the route allows them, and without this they had to know the URL.
        id: "ca-subscription",
        label: "Subscription",
        englishLabel: "Subscription",
        icon: <CreditCard className="h-5 w-5" />,
        href: "/subscription",
      },
    ];

    if (hasPermission("purchase")) {
      items.push({
        id: "ca-purchase",
        label: "Purchase",
        englishLabel: "Purchase",
        icon: <ShoppingBag className="h-5 w-5" />,
        href: "/purchase",
      });
    }
    if (hasPermission("sale")) {
      items.push({
        id: "ca-sell",
        label: "Sell",
        englishLabel: "Sell",
        icon: <Tag className="h-5 w-5" />,
        href: "/sale",
      });
    }
    if (hasPermission("purchaseReturn")) {
      items.push({
        id: "ca-purchase-return",
        label: "Purchase Return",
        englishLabel: "Purchase Return",
        icon: <RotateCcw className="h-5 w-5" />,
        href: "/purchase-return",
      });
    }
    if (hasPermission("saleReturn")) {
      items.push({
        id: "ca-sale-return",
        label: "Sale Return",
        englishLabel: "Sale Return",
        icon: <RotateCcw className="h-5 w-5" />,
        href: "/sale-return",
      });
    }
    if (hasPermission("stockTransfer")) {
      items.push({
        id: "ca-stock-transfer",
        label: "Stock Transfer",
        englishLabel: "Stock Transfer",
        icon: <ArrowLeftRight className="h-5 w-5" />,
        href: "/stock-transfer",
      });
    }
    if (hasPermission("payments")) {
      items.push({
        id: "ca-payments",
        label: "Payment Receiver",
        englishLabel: "Payment Receiver",
        icon: <Layers className="h-5 w-5" />,
        href: "/payments",
      });
      items.push({
        id: "ca-bank-transfer",
        label: "Bank Transfer",
        englishLabel: "Bank Transfer",
        icon: <ArrowLeftRight className="h-5 w-5" />,
        href: "/bank-transfer",
      });
      items.push({
        id: "ca-expenses",
        label: "Expenses",
        englishLabel: "Expenses",
        icon: <Tag className="h-5 w-5" />,
        href: "/expenses",
      });
    }
    if (hasPermission("reports")) {
      items.push({
        id: "ca-reports",
        label: "Reports",
        englishLabel: "Reports",
        icon: <FileText className="h-5 w-5" />,
        href: "/reports",
      });
    }
    // Staff management is a company_admin-only capability, not a
    // permission a company_admin can grant to staff — a staff member can
    // never create/manage other staff, regardless of their permissions.
    if (isCompanyAdmin) {
      items.push({
        id: "ca-staff",
        label: "Staff",
        englishLabel: "Staff",
        icon: <UserCog className="h-5 w-5" />,
        href: "/staff",
      });
    }

    // Everyone, with no permission gate: this is the account holder's own details and
    // password, not a module anyone should be able to lose access to by permission.
    items.push({
      id: "ca-settings",
      label: "Settings",
      englishLabel: "Settings",
      icon: <UserCog className="h-5 w-5" />,
      href: "/settings",
    });

    return items;
  };

  const menuItems = getMenuItems();

  const masterItems: any[] = [];

  const getFormattedDate = () => {
    return formatDate(new Date());
  };

  const getMenuSection = (id: string) => {
    if (id.startsWith("sa-") || id.endsWith("dashboard") || id.endsWith("subscription")) return "OVERVIEW";
    if (["ca-purchase", "ca-sell", "ca-purchase-return", "ca-sale-return", "ca-stock-transfer"].includes(id)) return "TRANSACTIONS";
    if (["ca-payments", "ca-bank-transfer", "ca-expenses"].includes(id)) return "FINANCE";
    if (id === "ca-reports") return "INSIGHTS";
    if (["ca-staff", "ca-settings"].includes(id)) return "ADMINISTRATION";
    return "OVERVIEW";
  };

  const renderMenuItem = (item: {
    id: string;
    label: string;
    icon: React.ReactNode;
    href: string;
  }) => {
    const isActive = pathname === item.href || (item.href !== "/" && item.href !== "#" && pathname?.startsWith(`${item.href}/`));
    return (
      <Link
        key={item.id}
        href={item.href}
        className={`nav-item w-full py-2 px-3 rounded-lg text-xs text-center transition-all duration-200 ${isActive
          ? "nav-item-active font-bold"
          : "nav-item-idle font-semibold"
          }`}
      >
        {item.label}
      </Link>
    );
  };

  return (
    <div className="flex h-screen bg-[#fafafa] overflow-hidden text-gray-800 font-sans">
      {/* Mobile sidebar backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-brand-950/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`w-64 sidebar flex flex-col justify-between shrink-0 overflow-hidden border-r border-line bg-surface
          fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out
          lg:static lg:translate-x-0
          ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Mobile-only close button */}
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="lg:hidden absolute top-3 right-3 z-10 p-1.5 rounded-full text-gray-500 hover:bg-gray-100 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex-1 relative w-full overflow-hidden">
          {/* Main Menu Panel */}
          <div
            className={`absolute inset-0 flex flex-col justify-between pb-4 transition-all duration-300 ease-in-out ${sidebarView === "main"
              ? "translate-x-0 opacity-100 pointer-events-auto"
              : "-translate-x-full opacity-0 pointer-events-none"
              }`}
          >
            <div className="flex flex-col gap-6 py-5">
              {/* Logo Section */}
              <div className="px-5 flex items-center gap-3">
                <BrandLogo size={40} className="rounded-xl shadow-sm" />
                <div className="flex flex-col min-w-0 flex-1">
                  {canSwitchCompany && companies.length > 1 ? (
                    // Only a super_admin (canSwitchCompany) ever gets more than one
                    // company to choose from — company_admin/staff are always locked
                    // to their own. Previously nothing in the app ever called
                    // setSelectedCompanyId, so a super_admin had no way to pick which
                    // company's data they were viewing/editing at all.
                    <select
                      value={selectedCompanyId}
                      onChange={(e) => setSelectedCompanyId(e.target.value)}
                      className="font-bold text-xs tracking-tight text-gray-900 leading-tight bg-transparent border-none outline-none cursor-pointer max-w-full truncate -ml-0.5"
                      title="Switch company"
                    >
                      {companies.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-bold text-sm tracking-tight text-gray-900 leading-tight truncate">
                      {activeCompany ? activeCompany.name : "Arihant ERP"}
                    </span>
                  )}
                  <span className="text-[10px] text-gray-400 font-medium tracking-wider">
                    {isSuperAdmin ? "System Admin" : "Enterprise Hub"}
                  </span>
                </div>
              </div>

              {/* Navigation Links */}
              <nav className="flex flex-col gap-2 px-3 overflow-y-auto max-h-[calc(100vh-180px)]">
                {["OVERVIEW", "TRANSACTIONS", "FINANCE", "INSIGHTS", "ADMINISTRATION"].map((section) => {
                  const sectionItems = menuItems.filter((item) => getMenuSection(item.id) === section);
                  if (sectionItems.length === 0) return null;
                  return (
                    <div key={section} className="flex flex-col gap-1.5">
                      <div className="px-3 pt-1 pb-1 text-[10px] font-bold tracking-[0.16em] text-ink-faint uppercase">
                        {section}
                      </div>
                      {sectionItems.map(renderMenuItem)}
                    </div>
                  );
                })}

                {!isSuperAdmin && hasAnyMasterPermission && (
                  <div className="flex flex-col gap-1.5">
                    <div className="px-3 pt-1 pb-1 text-[10px] font-bold tracking-[0.16em] text-ink-faint uppercase">
                      MASTERS
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarView("masters")}
                      className="nav-item nav-item-idle w-full py-2 px-3 rounded-lg text-xs font-semibold text-center transition-all duration-200 cursor-pointer"
                    >
                      Masters
                    </button>
                  </div>
                )}
              </nav>
            </div>

            {/* Settings Footer inside Main Menu Panel */}
            <div className="p-3 border-t border-line-soft mt-auto">
              <Link
                href="/settings"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-ink hover:text-brand-700 hover:bg-brand-50 font-semibold transition-colors group"
              >
                <Settings className="h-5 w-5 text-ink-faint group-hover:text-brand-600 transition-colors" />
                <span className="font-semibold">Settings</span>
              </Link>
            </div>
          </div>

          {/* Masters Panel */}
          <div
            className={`absolute inset-0 flex flex-col overflow-hidden bg-surface transition-all duration-300 ease-in-out ${sidebarView === "masters"
              ? "translate-x-0 opacity-100 pointer-events-auto"
              : "translate-x-full opacity-0 pointer-events-none"
              }`}
          >
            {/* Masters Dark Header */}
            <div className="surface-brand flex items-center gap-3 px-4 py-4 shrink-0">
              <button
                type="button"
                onClick={() => setSidebarView("main")}
                className="p-1 hover:bg-white/20 rounded-full transition-colors cursor-pointer text-ink-invert flex items-center justify-center"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <span className="font-bold text-base tracking-wide">Masters</span>
            </div>

            {/* Masters Sub-menu list styled as screenshot */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2 bg-surface-sunken">
              {(["Parties & Items", "Inventory", "Accounting"] as const).map((section) => {
                const visibleLinks = MASTER_LINKS.filter((sub) => sub.section === section && hasPermission(sub.moduleKey));
                if (visibleLinks.length === 0) return null;
                return (
                  <div key={section} className="flex flex-col gap-1.5">
                    <div className="px-1 pt-2 pb-1 text-[10px] font-bold tracking-[0.16em] text-ink-faint uppercase">
                      {section}
                    </div>
                    {visibleLinks.map((sub) => {
                      const isSubActive = pathname === sub.href || pathname.startsWith(`${sub.href}/`);
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className={`nav-item w-full py-2 px-3 rounded-lg text-xs font-semibold text-center transition-all duration-150 ${isSubActive
                            ? "nav-item-active"
                            : "nav-item-idle"
                            }`}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-surface border-b border-line flex items-center justify-between px-3 sm:px-6 shrink-0 gap-2 sticky top-0 z-30 shadow-sm">
          {/* Hamburger (mobile only) + Welcome/Date info */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden shrink-0 p-1.5 -ml-1 rounded-lg text-ink-muted hover:bg-brand-50 hover:text-brand-700 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex flex-col min-w-0">
              {/* Chrome, not the page's heading — the real <h1> belongs to
                  PageHeader on each page, and two <h1>s on one document is an
                  accessibility smell. */}
              <p className="text-sm font-bold text-ink truncate">
                Welcome back, {user?.name || "User"} 👋
              </p>
              <span className="hidden sm:block text-[10px] text-ink-muted font-medium">
                {getFormattedDate()}
              </span>
            </div>
          </div>

          {/* Global quick search — opens the Ctrl+K command palette.
              Text + shortcut chip collapse to an icon-only button below `sm`
              so the mobile header doesn't overflow. */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
            aria-label="Search"
            title="Search (Ctrl+K)"
            className="shrink-0 sm:flex-1 sm:max-w-xs flex items-center gap-2 px-2 sm:px-3 py-1.5 rounded-lg border border-line bg-surface-sunken text-ink-muted hover:border-brand-300 hover:text-brand-700 transition-colors"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline text-xs flex-1 text-left">Search…</span>
            <span className="hidden sm:inline-flex items-center rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-faint">
              {isMacPlatform ? "⌘K" : "Ctrl K"}
            </span>
          </button>

          {/* Action icons, Company Switcher, Profile */}
          <div className="flex items-center gap-2 sm:gap-5 shrink-0">
            {/* Role Badge */}
            {user && (
              <span className="badge-primary hidden sm:inline-flex">
                {isSuperAdmin && " Super Admin"}
                {isCompanyAdmin && "Company Admin"}
                {isStaff && "Staff"}
              </span>
            )}

            {/* Role Badge */}

            {/* Notification bell — real, backend-driven alerts (low stock,
                overdue customers, low bank balances). See
                notificationController.js for the exact rules. */}
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                aria-label={`Notifications${notificationsCount > 0 ? ` (${notificationsCount})` : ""}`}
                aria-expanded={showNotifications}
                aria-haspopup="true"
                className="relative p-1.5 rounded-full text-ink-muted hover:bg-brand-50 hover:text-brand-700 transition-colors"
              >
                <Bell className="h-5 w-5" />
                {/* Never rendered at all when there's nothing to report. */}
                {notificationsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[1.05rem] h-[1.05rem] px-1 flex items-center justify-center bg-danger-600 text-ink-invert text-[10px] font-bold leading-none rounded-full border-2 border-surface">
                    {notificationsCount > 9 ? "9+" : notificationsCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 top-full mt-2 w-[20rem] sm:w-[22rem] max-h-[26rem] overflow-y-auto bg-surface rounded-xl shadow-xl border border-line z-50 animate-fadeIn">
                  <div className="px-4 py-3 border-b border-line-soft bg-brand-50/60 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">
                      Notifications
                    </span>
                    {notificationsCount > 0 && (
                      <span className="badge-soft badge-soft-danger">
                        {notificationsCount}
                      </span>
                    )}
                  </div>

                  {notificationGroups.length === 0 ? (
                    <div className="px-4 py-8 flex flex-col items-center gap-2 text-center">
                      <span className="icon-chip icon-chip-success">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                      <span className="text-sm font-semibold text-ink">
                        All caught up
                      </span>
                      <span className="text-[11px] text-ink-faint">
                        No low stock, overdue customers or low bank balances.
                      </span>
                    </div>
                  ) : (
                    notificationGroups.map((group) => (
                      <div
                        key={group.type}
                        className="border-b border-line-soft last:border-b-0"
                      >
                        <div className="px-4 py-2.5 flex items-center gap-2.5 bg-surface-sunken">
                          <span className={`icon-chip ${SEVERITY_CHIP[group.severity]}`}>
                            {GROUP_ICON[group.type]}
                          </span>
                          <span className="text-xs font-bold text-ink flex-1 truncate">
                            {group.label}
                          </span>
                          <span className={`badge-soft ${SEVERITY_BADGE[group.severity]}`}>
                            {group.total}
                          </span>
                        </div>
                        {group.items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setShowNotifications(false);
                              router.push(item.href);
                            }}
                            className="w-full text-left px-4 py-2.5 hover:bg-brand-50 transition-colors"
                          >
                            <span className="block text-xs font-semibold text-ink truncate">
                              {item.title}
                            </span>
                            <span className="block text-[11px] text-ink-muted truncate">
                              {item.subtitle}
                            </span>
                          </button>
                        ))}
                        {group.total > group.items.length && (
                          <div className="px-4 pb-2.5 text-[10px] text-ink-faint">
                            + {group.total - group.items.length} more
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Profile Avatar with Dropdown */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center gap-2 px-2 py-1.5 hover:bg-brand-50 rounded-lg text-ink-muted hover:text-brand-700 transition-colors group"
              >
                <div className="avatar-brand h-9 w-9 font-bold text-xs rounded-xl flex items-center justify-center shadow-sm">
                  {(user?.name || "AD").charAt(0).toUpperCase()}
                </div>
                <div className="hidden md:flex flex-col leading-none text-left">
                  <span className="text-xs font-bold text-gray-950">
                    {user?.name || "User"}
                  </span>
                  <span className="text-[9px] text-gray-500 mt-0.5">
                    {isSuperAdmin ? "System Owner" : "Company User"}
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-gray-400 transition-transform ${showUserMenu ? "rotate-180" : ""
                    }`}
                />
              </button>

              {/* Dropdown Menu */}
              {showUserMenu && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-surface rounded-xl shadow-xl border border-line overflow-hidden z-50 animate-fadeIn">
                  {/* User info card */}
                  <div className="px-4 py-3 border-b border-line-soft bg-brand-50/60">
                    <div className="flex items-center gap-2.5">
                      <div className="avatar-brand h-9 w-9 font-bold text-sm rounded-xl flex items-center justify-center">
                        {(user?.name || "AD").charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-gray-900 truncate">
                          {user?.name || "User"}
                        </div>
                        <div className="text-[10px] text-gray-500 truncate">
                          {user?.email || ""}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Settings */}
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      router.push("/settings");
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-ink-muted hover:bg-brand-50 hover:text-brand-700 transition-colors"
                  >
                    <Settings className="h-4 w-4 text-gray-500" />
                    <div className="flex flex-col items-start leading-tight">
                      <span className="font-medium">Settings</span>
                      <span className="text-[10px] text-gray-400">
                        Application Settings
                      </span>
                    </div>
                  </button>

                  {/* Logout */}
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      setConfirmLogout(true);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-danger-600 hover:bg-danger-50 transition-colors border-t border-line-soft"
                  >
                    <LogOut className="h-4 w-4 text-red-500" />
                    <div className="flex flex-col items-start leading-tight">
                      <span className="font-medium text-red-600">
                        Logout
                      </span>
                      <span className="text-[10px] text-gray-400">
                        Sign out securely
                      </span>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Child Workspace wrapper */}
        {/*
          Outside the scrolling <main> on purpose: a nag that scrolls away is a nag nobody
          reads, and the read-only one is the only thing explaining why half the buttons are
          dead.
        */}
        <ReadOnlyBanner />
        <SubscriptionBanner />

        <main className="flex-1 overflow-y-auto p-4 bg-[#fafafa]">
          {children}
        </main>
      </div>

      {/* Global command palette — mounted once here so Ctrl+K works on every
          dashboard page. */}
      <CommandPalette />

      {/*
        Renders nothing. The single place that polls the subscription lock and publishes it to
        accessMode / maintenanceMode; every banner, the plan indicator and the write-block read
        from there rather than each fetching for itself.
      */}
      <SubscriptionProvider />

      {/* Logout Confirmation */}
      <ConfirmationDialog
        isOpen={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={handleLogout}
        title="Sign out"
        message={`Are you sure you want to end your session${activeCompany ? ` from ${activeCompany.name}` : ""
          }? You'll need to log in again to access the dashboard.`}
        confirmText="Sign out"
        cancelText="Stay signed in"
        variant="danger"
        isLoading={loggingOut}
        userName={user?.name}
        userEmail={user?.email}
      />
    </div>
  );
};
