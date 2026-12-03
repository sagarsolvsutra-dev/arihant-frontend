"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Tag,
  Users,
  Bell,
  Building2,
  Package,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Plus,
  BarChart3,
  RotateCcw,
  Undo2,
  ArrowLeftRight,
  Wallet,
  UserCog,
} from "lucide-react";
import { dashboardService, DashboardResponse, DashboardActivityItem } from "@/services/dashboardService";
import { canAction } from "@/lib/permissions";
import { toast } from "@/lib/toast";
import { DatePicker } from "@/components/ui/DatePicker";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

function formatCurrency(value: number): string {
  return `₹${(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

// Small, page-local relative-time formatter for the Recent Activity feed —
// "Recent Activity" specifically calls for relative time ("10 min ago"), not
// the absolute dd/mm/yyyy lib/date.ts's formatDate() gives everywhere else,
// so this is deliberately not routed through that shared helper.
function timeAgo(dateStr: string): string {
  const then = new Date(dateStr).getTime();
  if (isNaN(then)) return "-";
  const diffMs = Date.now() - then;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(dateStr).toLocaleDateString("en-GB");
}

const ACTIVITY_META: Record<
  DashboardActivityItem["type"],
  { label: string; icon: React.ElementType; href: string; color: string }
> = {
  Sale: { label: "Sale", icon: TrendingUp, href: "/sale/edit", color: "text-green-600 bg-green-50" },
  Purchase: { label: "Purchase", icon: ShoppingBag, href: "/purchase/edit", color: "text-blue-600 bg-blue-50" },
  PurchaseReturn: { label: "Purchase Return", icon: RotateCcw, href: "/purchase-return/edit", color: "text-amber-600 bg-amber-50" },
  SaleReturn: { label: "Sale Return", icon: Undo2, href: "/sale-return/edit", color: "text-orange-600 bg-orange-50" },
  StockTransfer: { label: "Stock Transfer", icon: ArrowLeftRight, href: "/stock-transfer/edit", color: "text-purple-600 bg-purple-50" },
};

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null);
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [dateTo, setDateTo] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (userData) {
      setUser(JSON.parse(userData));
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setIsLoading(true);
    dashboardService
      .getDashboard(dateFrom, dateTo)
      .then((res) => {
        if (!cancelled) {
          setData(res);
        }
      })
      .catch((e: any) => {
        if (!cancelled) toast.error(e.message || "Failed to load dashboard");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, dateFrom, dateTo]);

  if (!user) {
    return (
      <div className="space-y-4 p-6 animate-pulse" aria-label="Loading dashboard">
        <div className="h-8 w-48 rounded bg-gray-200" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-28 rounded-xl bg-gray-100" />)}
        </div>
      </div>
    );
  }

  const isSuperAdmin = user.role === "super_admin";
  const isCompanyAdmin = user.role === "company_admin";
  const isStaff = user.role === "staff";

  const companyData = data && data.role !== "super_admin" ? data : null;
  const superAdminData = data && data.role === "super_admin" ? data : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-black">
          Welcome, {user.name}! 👋
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          {isSuperAdmin && "System-wide Management Dashboard"}
          {isCompanyAdmin && `${user.companyName || "Your Company"} Dashboard`}
          {isStaff && `Staff Dashboard - ${user.companyName}`}
        </p>
      </div>

      {/* Super Admin Panel - Hero */}
      {isSuperAdmin && (
        <div className="hero-panel">
          <div className="flex items-start gap-3 mb-4">
            <div className="p-2 bg-white/10 rounded-lg">
              <Building2 className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Super Admin Panel</h2>
              <p className="text-gray-300 text-sm mt-1">
                System-wide management - Create companies, admins, and monitor all operations
              </p>
            </div>
          </div>
          <div className="flex gap-3 flex-wrap mt-4">
            <a href="/super-admin/companies" className="hero-panel-link">
              <Building2 className="h-4 w-4" />
              Manage Companies
            </a>
            <a href="/super-admin/users" className="hero-panel-link-outline">
              <Users className="h-4 w-4" />
              Manage Users
            </a>
            <a href="/super-admin/companies" className="hero-panel-link-outline">
              <Plus className="h-4 w-4" />
              Create New Company
            </a>
          </div>
        </div>
      )}


      {/* Stats Cards */}
      {isSuperAdmin ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="stat-card stat-card-brand">
            <div className="flex items-center justify-between">
              <p className="stat-label">Total Companies</p>
              <span className="icon-chip icon-chip-brand !h-9 !w-9"><Building2 className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : superAdminData?.kpis.totalCompanies ?? 0}</p>
            <p className="text-xs text-gray-500 mt-2">
              {isLoading ? " " : `${superAdminData?.kpis.activeCompanies ?? 0} active`}
            </p>
          </div>
          <div className="stat-card stat-card-accent">
            <div className="flex items-center justify-between">
              <p className="stat-label">Company Admins</p>
              <span className="icon-chip icon-chip-accent !h-9 !w-9"><UserCog className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : superAdminData?.kpis.totalCompanyAdmins ?? 0}</p>
            <p className="text-xs text-gray-500 mt-2">Across all companies</p>
          </div>
          <div className="stat-card stat-card-info">
            <div className="flex items-center justify-between">
              <p className="stat-label">Staff Accounts</p>
              <span className="icon-chip icon-chip-info !h-9 !w-9"><Users className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : superAdminData?.kpis.totalStaff ?? 0}</p>
            <p className="text-xs text-gray-500 mt-2">Across all companies</p>
          </div>
          <div className="stat-card stat-card-warning">
            <div className="flex items-center justify-between">
              <p className="stat-label">Inactive Companies</p>
              <span className="icon-chip icon-chip-warning !h-9 !w-9"><AlertTriangle className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">
              {isLoading
                ? "—"
                : (superAdminData?.kpis.totalCompanies ?? 0) - (superAdminData?.kpis.activeCompanies ?? 0)}
            </p>
            <p className="text-xs text-gray-500 mt-2">Need attention</p>
          </div>
        </div>
      ) : (
        <>
          {/* Filter and Stats */}
          <div className="flex items-center justify-between mb-4 flex-wrap gap-4">
            <h2 className="text-lg font-bold text-gray-800">Overview</h2>
            <div className="flex items-center gap-3">
              <div className="w-36">
                <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From Date" />
              </div>
              <div className="w-36">
                <DatePicker value={dateTo} onChange={setDateTo} placeholder="To Date" minDate={dateFrom || undefined} />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="stat-card stat-card-success">
              <div className="flex items-center justify-between">
                <p className="stat-label">Sales</p>
                <span className="icon-chip icon-chip-success !h-9 !w-9"><TrendingUp className="h-[18px] w-[18px]" /></span>
              </div>
              <p className="stat-value">{isLoading ? "—" : formatCurrency(companyData?.kpis.filteredSalesAmount ?? 0)}</p>
              <p className="text-xs text-gray-500 mt-2">
                {isLoading ? " " : `${companyData?.kpis.filteredSalesCount ?? 0} invoice(s) in period`}
              </p>
            </div>

            <div className="stat-card stat-card-brand">
              <div className="flex items-center justify-between">
                <p className="stat-label">Purchases</p>
                <span className="icon-chip icon-chip-brand !h-9 !w-9"><ShoppingBag className="h-[18px] w-[18px]" /></span>
              </div>
              <p className="stat-value">{isLoading ? "—" : formatCurrency(companyData?.kpis.filteredPurchasesAmount ?? 0)}</p>
              <p className="text-xs text-gray-500 mt-2">
                {isLoading ? " " : `${companyData?.kpis.filteredPurchasesCount ?? 0} invoice(s) in period`}
              </p>
            </div>

          <div className="stat-card stat-card-accent">
            <div className="flex items-center justify-between">
              <p className="stat-label">Total Items</p>
              <span className="icon-chip icon-chip-accent !h-9 !w-9"><Package className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : companyData?.kpis.totalItems ?? 0}</p>
            <p className={`text-xs mt-2 ${!isLoading && (companyData?.kpis.lowStockItems ?? 0) > 0 ? "text-amber-600 font-semibold" : "text-gray-500"}`}>
              {isLoading ? " " : `${companyData?.kpis.lowStockItems ?? 0} below reorder level`}
            </p>
          </div>

          <div className="stat-card stat-card-info">
            <div className="flex items-center justify-between">
              <p className="stat-label">Total Customers</p>
              <span className="icon-chip icon-chip-info !h-9 !w-9"><Users className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : companyData?.kpis.totalCustomers ?? 0}</p>
            <p className="text-xs text-gray-500 mt-2">Active customers</p>
          </div>

          <div className="stat-card stat-card-warning">
            <div className="flex items-center justify-between">
              <p className="stat-label">Receivable</p>
              <span className="icon-chip icon-chip-warning !h-9 !w-9"><Wallet className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : formatCurrency(companyData?.kpis.totalReceivable ?? 0)}</p>
            <p className="text-xs text-gray-500 mt-2">Pending from customers</p>
          </div>

          <div className="stat-card stat-card-danger">
            <div className="flex items-center justify-between">
              <p className="stat-label">Payable</p>
              <span className="icon-chip icon-chip-danger !h-9 !w-9"><TrendingDown className="h-[18px] w-[18px]" /></span>
            </div>
            <p className="stat-value">{isLoading ? "—" : formatCurrency(companyData?.kpis.totalPayable ?? 0)}</p>
            <p className="text-xs text-gray-500 mt-2">Pending to suppliers</p>
          </div>
          </div>
        </>
      )}

      {/* Separate Sales & Purchases Charts */}
      {!isSuperAdmin && !isLoading && companyData?.chartData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-green-50 rounded-lg">
                <TrendingUp className="h-5 w-5 text-green-600" />
              </div>
              <h2 className="text-lg font-bold text-black">Sales Trend</h2>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={companyData.chartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#666' }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#666' }} tickFormatter={(val) => `₹${val}`} width={80} />
                  <Tooltip 
                    cursor={{ fill: '#f9fafb' }} 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: any) => [formatCurrency(Number(value) || 0), undefined]}
                  />
                  <Bar dataKey="sales" name="Sales" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-blue-50 rounded-lg">
                <ShoppingBag className="h-5 w-5 text-blue-600" />
              </div>
              <h2 className="text-lg font-bold text-black">Purchases Trend</h2>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={companyData.chartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#666' }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#666' }} tickFormatter={(val) => `₹${val}`} width={80} />
                  <Tooltip 
                    cursor={{ fill: '#f9fafb' }} 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: any) => [formatCurrency(Number(value) || 0), undefined]}
                  />
                  <Bar dataKey="purchases" name="Purchases" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}



      {/* Due Payment Reminders */}
      {!isSuperAdmin && !isLoading && (companyData?.dueReminders?.length ?? 0) > 0 && (
        <div className="card p-6 border border-red-200 bg-red-50/50">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertTriangle className="h-5 w-5 text-red-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-red-900">Payment Reminders (Due)</h2>
              <p className="text-sm text-red-700">Payments that are due today or overdue.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {companyData?.dueReminders.map((reminder, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-white rounded-lg border border-red-100 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-lg shrink-0 ${reminder.direction === 'pay' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                    {reminder.direction === 'pay' ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-black truncate">
                      {reminder.partyName}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      Due: {new Date(reminder.dueDate).toLocaleDateString("en-GB")}
                      <span className="mx-1">•</span>
                      {reminder.refNo}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <p className={`text-sm font-bold ${reminder.direction === 'pay' ? 'text-red-600' : 'text-green-600'}`}>
                    {formatCurrency(reminder.amount)}
                  </p>
                  <p className="text-[10px] text-gray-400 uppercase tracking-wider">
                    {reminder.direction === 'pay' ? 'To Pay' : 'To Collect'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
