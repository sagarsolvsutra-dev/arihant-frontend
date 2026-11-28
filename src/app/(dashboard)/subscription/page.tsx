'use client';

import React, { useState, useEffect, useRef } from 'react';
import subscriptionApi, { SubscriptionData, MaintenanceSubscriptionData } from '@/lib/subscriptionApi';
import {
  CreditCard,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Sparkles,
  Crown,
  Shield,
  Clock,
  RefreshCw,
  Receipt,
  ExternalLink,
  Settings as SettingsIcon,
  Wrench,
  Server,
  Globe,
  ArrowUpCircle,
  Download,
} from 'lucide-react';
import { toast } from '@/lib/toast';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * Where SolvSutra sends the browser back to after a hosted checkout, and what it appends.
 *
 * Razorpay only accepts a checkout from a domain registered against the merchant account, and
 * that account belongs to SolvSutra - so this app cannot open Razorpay itself. It hands the
 * browser over and reads the outcome out of the query string on the way back.
 */
const RETURN_PATH = '/subscription';

// Base price only — the GST-inclusive total is computed server-side and
// only ever shown inside the actual Razorpay checkout at purchase time.
function formatPlanPrice(price: number, gstApplicable?: boolean) {
  const base = `₹${price.toLocaleString('en-IN')}`;
  return gstApplicable && price > 0 ? `${base} + GST` : base;
}

/**
 * The mid-term upgrade credit, when SolvSutra has quoted one.
 *
 * Moving up a plan part-way through a term credits what is left of the term
 * already paid for, so the list price is not what gets charged. The quote is
 * computed server-side (and recomputed at order time from the same function),
 * so showing it here means the price on the button is the price on the bill.
 */
function UpgradeCredit({
  upgrade,
  gstApplicable,
}: {
  upgrade: { credit: number; payable: number; remainingDays: number; fromPlanName?: string | null };
  gstApplicable?: boolean;
}) {
  return (
    <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
      <div className="flex items-baseline justify-between gap-2">
        <span>
          {upgrade.fromPlanName ? `Unused ${upgrade.fromPlanName} ` : 'Unused '}
          ({upgrade.remainingDays} days) credited
        </span>
        <span className="font-semibold">−₹{upgrade.credit.toLocaleString('en-IN')}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2 border-t border-emerald-200 pt-1">
        <span className="font-semibold">You pay</span>
        <span className="text-sm font-bold">
          ₹{upgrade.payable.toLocaleString('en-IN')}
          {gstApplicable ? ' + GST' : ''}
        </span>
      </div>
    </div>
  );
}


/**
 * The GSTINs on offer, shown only when there is a real choice to make.
 *
 * A company registers separately in each state it bills from, so several are legitimate and only
 * the client knows which belongs on this invoice. Renders nothing when everything known already
 * agrees with what is typed - a row of buttons that all say the same thing is noise.
 */
function GstinChoices({ current, onFile, lastRequested, onPick }: { current: string; onFile?: Array<string | undefined>; lastRequested?: string; onPick: (v: string) => void }) {
  const options: Array<{ value: string; label: string }> = [];
  const add = (value: string | undefined, label: string) => {
    const v = (value ?? '').trim().toUpperCase();
    if (!v || options.some((o) => o.value === v)) return;
    options.push({ value: v, label });
  };
  add(lastRequested, 'Last requested');
  (onFile ?? []).forEach((g) => add(g, 'On file'));

  if (options.length < 2 && options.every((o) => o.value === current.trim().toUpperCase())) return null;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {options.map((o) => {
        const active = o.value === current.trim().toUpperCase();
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onPick(o.value)}
            className={
              active
                ? 'rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-xs text-blue-800'
                : 'rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-600 hover:border-blue-300'
            }
          >
            <span className="font-medium">{o.label}:</span>{' '}
            <span className="font-mono">{o.value}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function SubscriptionPage() {
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [nextPlan, setNextPlan] = useState<any | null>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [downloadingPaymentId, setDownloadingPaymentId] = useState<string | null>(null);
  // Tax invoices aren't the client's to download — SolvSutra staff issue them
  // under a number from the GST series they file. These track the request for
  // one: where it has got to, and the details to ask for.
  const [taxRequests, setTaxRequests] = useState<Record<string, any>>({});
  const [clientTaxDetails, setClientTaxDetails] = useState<any>({});
  const [taxDialogPayment, setTaxDialogPayment] = useState<any | null>(null);
  /**
   * Which of the two choices the dialog is showing.
   *
   * "Without GST" is for a company with no registration. It hides the GSTIN and PAN fields and
   * tells SolvSutra to leave our GSTIN off - the name and address still matter, which is why it
   * stays a dialog rather than firing a request off on one click.
   */
  const [taxWithGst, setTaxWithGst] = useState(true);
  const [taxForm, setTaxForm] = useState({
    gstNumber: '',
    panNumber: '',
    legalName: '',
    address: '',
    city: '',
    state: '',
    note: '',
  });
  const [submittingTaxRequest, setSubmittingTaxRequest] = useState(false);
  // The list was hard-sliced to the first 5, so every payment after the fifth
  // — and the invoice attached to it — was simply unreachable.
  const [paymentPage, setPaymentPage] = useState(1);
  const PAYMENTS_PER_PAGE = 5;
  // Every plan this project has ever held. The subscription itself only carries
  // the one in force now, so without this a project on its fifth plan showed no
  // sign of the previous four.
  const [planHistory, setPlanHistory] = useState<any[]>([]);
  const [showPlanHistory, setShowPlanHistory] = useState(false);
  const [razorpayKeyId, setRazorpayKeyId] = useState('');
  const [renewing, setRenewing] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showPlans, setShowPlans] = useState(false);
  const [setupApiKey, setSetupApiKey] = useState('');
  const [setupApiSecret, setSetupApiSecret] = useState('');
  const [setupProjectId, setSetupProjectId] = useState('');
  const [connecting, setConnecting] = useState(false);
  // Which subscription cards this project is configured to show at all —
  // set per-project in SolvSutra, default true either way.
  const [enableHostingPlan, setEnableHostingPlan] = useState(true);
  const [enableMaintenancePlan, setEnableMaintenancePlan] = useState(true);

  const [maintenance, setMaintenance] = useState<MaintenanceSubscriptionData | null>(null);
  const [maintenancePlans, setMaintenancePlans] = useState<any[]>([]);
  const [nextMaintenancePlan, setNextMaintenancePlan] = useState<any | null>(null);
  const [renewingMaintenance, setRenewingMaintenance] = useState(false);
  const [showMaintenancePlans, setShowMaintenancePlans] = useState(false);

  /**
   * Reads the outcome SolvSutra appended on its way back, then scrubs it from the URL.
   *
   * The result has to travel in the query string - the browser genuinely left this origin, so
   * nothing in memory survived the round trip. It is cleared immediately so a refresh (or a
   * bookmark) does not announce a payment that happened ten minutes ago.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('checkout');
    if (!outcome) return;

    if (outcome === 'success') {
      toast.success('🎉 Payment successful! Your plan is active. It may take a moment to appear below.');
      window.dispatchEvent(new Event('subscription:refresh'));
    } else if (outcome === 'cancelled') {
      toast.info('Payment cancelled. Nothing was charged.');
    } else {
      toast.error('Payment did not complete. Nothing was charged. Try again, or contact SolvSutra if money was deducted.');
    }

    params.delete('checkout');
    params.delete('paymentId');
    const query = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, []);

    /**
   * Runs once per mount, not twice.
   *
   * React StrictMode deliberately double-invokes effects in development. Without this the
   * bootstrap below fires twice, so a failure announces itself as two identical toasts and
   * every page load costs two round-trips.
   */
  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    // Credentials live on the backend, so a browser that has never been set up
    // still works — pull them down before deciding to show the setup form.
    (async () => {
      const ready = await subscriptionApi.hydrateFromBackend();
      if (!ready) {
        setShowSetup(true);
        setLoading(false);
        return;
      }
      loadData();
    })();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [subRes, plansRes, paymentsRes, maintRes, maintPlansRes, taxRes, historyRes] = await Promise.all([
        subscriptionApi.getMySubscription(),
        subscriptionApi.getPlans(),
        subscriptionApi.getPayments().catch(() => ({ payments: [] })),
        // A maintenance-side failure (not yet configured for this project,
        // a transient hiccup) must not take down the hosting card too —
        // Promise.all rejects as soon as any one promise does, so these two
        // fail open to an empty/no-plan state instead of the whole page
        // erroring out.
        subscriptionApi.getMyMaintenance().catch(() => ({ maintenanceSubscription: null })),
        subscriptionApi.getMaintenancePlans().catch(() => ({ plans: [], nextPlan: null })),
        subscriptionApi.getTaxInvoiceRequests().catch(() => ({ requests: [] })),
        subscriptionApi.getPlanHistory().catch(() => ({ history: [], counts: { total: 0, hosting: 0, maintenance: 0 } })),
      ]);
      setSubscription(subRes.subscription);
      setEnableHostingPlan(subRes.enableHostingPlan !== false);
      setEnableMaintenancePlan(subRes.enableMaintenancePlan !== false);
      setPlans(plansRes.plans || []);
      setNextPlan(plansRes.nextPlan || null);
      setRazorpayKeyId(plansRes.razorpayKeyId || '');
      setPayments(paymentsRes.payments || []);
      setClientTaxDetails((paymentsRes as any).client || {});
      setTaxRequests(
        Object.fromEntries(
          (taxRes.requests || [])
            .filter((r: any) => r.paymentId)
            .map((r: any) => [r.paymentId, r])
        )
      );
      setPlanHistory(historyRes.history || []);
      setMaintenance(maintRes.maintenanceSubscription);
      setMaintenancePlans(maintPlansRes.plans || []);
      setNextMaintenancePlan(maintPlansRes.nextPlan || null);
    } catch (err: any) {
      const msg = String(err?.message || '');
      // A rejected key means the credentials no longer match SolvSutra —
      // regenerated, or the project was removed. Dropping the user on the
      // setup form with no explanation left them guessing, so say why.
      const badCredentials = /api key|invalid|unauthor/i.test(msg);

      if (badCredentials) {
        toast.error(
          'SolvSutra rejected these credentials. The API key may have been regenerated, or the project removed - enter the new details.'
        );
        setShowSetup(true);
      } else if (/failed to fetch|networkerror|load failed/i.test(msg)) {
        toast.error(
          'Could not reach SolvSutra. Check the connection, or try again shortly.'
        );
      } else {
        toast.error(msg || 'Failed to load subscription');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupApiKey || !setupApiSecret || !setupProjectId) {
      toast.error('Please enter API key, API secret and Project ID');
      return;
    }
    setConnecting(true);
    try {
      // The backend verifies against SolvSutra before storing, so a wrong key
      // is reported here instead of silently leaving the lock switched off.
      // apiUrl is not asked for — subscriptionApi sends this app's own
      // NEXT_PUBLIC_SUPER_ADMIN_API, which is the URL the browser already
      // reaches SolvSutra on.
      const res = await subscriptionApi.saveConfig(
        setupApiKey.trim(),
        setupProjectId.trim(),
        undefined,
        setupApiSecret.trim()
      );
      toast.success(res?.message || 'Connected');
      // The write-lock verdict may have changed — tell the app to re-check.
      window.dispatchEvent(new Event('subscription:refresh'));
      setShowSetup(false);
      loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not connect');
    } finally {
      setConnecting(false);
    }
  };

  /**
   * Hands the browser to SolvSutra to take the payment, then comes back here.
   *
   * This app used to open Razorpay itself. Razorpay only accepts a checkout from a domain
   * registered against the merchant account, and that account is SolvSutra's - so the charge was
   * refused in production while working perfectly on localhost, where test mode allows it.
   *
   * Nothing about the order or its verification moved: SolvSutra creates the same order and runs
   * the same verification, just on a page served from its own domain.
   */
  const startCheckout = async (
    kind: 'hosting' | 'maintenance',
    params: { planId?: string; subscriptionId?: string; maintenancePlanId?: string; maintenanceSubscriptionId?: string }
  ) => {
    const setBusy = kind === 'maintenance' ? setRenewingMaintenance : setRenewing;
    setBusy(true);
    try {
      const { checkoutUrl } = await subscriptionApi.createCheckoutSession({
        kind,
        ...params,
        returnUrl: `${window.location.origin}${RETURN_PATH}`,
      });
      // Leaving the app entirely, so the busy flag is never cleared on this path - clearing it
      // would flash the button back to idle while the navigation is still in flight.
      window.location.href = checkoutUrl;
    } catch (err: any) {
      toast.error(err?.message || 'Could not start checkout');
      setBusy(false);
    }
  };

  const handleRenew = (planId?: string) =>
    startCheckout('hosting', { planId, subscriptionId: subscription?._id });

  const handleRenewMaintenance = (maintenancePlanId?: string) =>
    startCheckout('maintenance', { maintenancePlanId, maintenanceSubscriptionId: maintenance?._id });

  const handleDownloadInvoice = async (paymentId: string) => {
    setDownloadingPaymentId(paymentId);
    try {
      await subscriptionApi.downloadInvoice(paymentId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download invoice');
    } finally {
      setDownloadingPaymentId(null);
    }
  };

  /**
   * What a payment row may offer, in one place so the button shown and the
   * document SolvSutra would actually produce can never disagree.
   *
   * A 'normal' invoice is the client's to download. A 'tax' one is issued by
   * SolvSutra staff under a number from the GST series they file — offering
   * Download for those only ever produced a 403.
   */
  const invoiceAction = (payment: any) => {
    if (payment.status !== 'success') return { kind: 'none' as const };
    if (payment.invoiceType !== 'tax') return { kind: 'download' as const };
    if (payment.invoiceStaffIssued) {
      return { kind: 'issued' as const, invoiceNumber: payment.invoiceNumber };
    }
    const request = taxRequests[payment.paymentId];
    if (request?.status === 'issued') {
      return { kind: 'issued' as const, invoiceNumber: request.issuedInvoiceNumber };
    }
    if (request?.status === 'pending') return { kind: 'pending' as const };
    return { kind: 'request' as const, rejectionReason: request?.rejectionReason };
  };

  const openTaxDialog = (payment: any) => {
    // Prefill from what SolvSutra already holds, then from any earlier request
    // for this payment — a rejected one usually just needs a corrected GSTIN.
    const prior = taxRequests[payment.paymentId] || {};
    setTaxForm({
      gstNumber: prior.gstNumber || clientTaxDetails.gstNumber || '',
      panNumber: prior.panNumber || clientTaxDetails.panNumber || '',
      legalName: prior.legalName || clientTaxDetails.companyName || '',
      address: prior.address || clientTaxDetails.address || '',
      city: prior.city || clientTaxDetails.city || '',
      state: prior.state || clientTaxDetails.state || '',
      note: '',
    });
    setTaxDialogPayment(payment);
  };

  const handleRequestTaxInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxDialogPayment) return;
    if (taxWithGst && !taxForm.gstNumber.trim()) {
      toast.error('GST number is required');
      return;
    }
    setSubmittingTaxRequest(true);
    try {
      // Without GST the two tax identifiers are not merely left blank - they are not sent at
      // all, so a number already on file cannot be read back in and printed on an invoice that
      // was asked for precisely so it would not carry one.
      const res = await subscriptionApi.requestTaxInvoice(taxDialogPayment.paymentId, {
        ...taxForm,
        withGst: taxWithGst,
        gstNumber: taxWithGst ? taxForm.gstNumber : '',
        panNumber: taxWithGst ? taxForm.panNumber : '',
      });
      toast.success(res.message || 'Tax invoice requested');
      setTaxDialogPayment(null);
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Could not request a tax invoice');
    } finally {
      setSubmittingTaxRequest(false);
    }
  };

  const getStatusInfo = () => {
    if (!subscription) return null;

    const days = subscription.daysRemaining;

    // `accessStatus` is the same grace-period-aware source of truth the Renew
    // button's lock is gated on (see the disabled prop below) — key the badge
    // off it first so the two can never disagree. Suspended/cancelled/grace
    // are all states the raw day-count can't tell apart from a plain expiry.
    // Falls through to the day-count logic only when accessStatus is absent
    // (older cached data) or reports the subscription as still active.
    if (subscription.accessStatus === 'suspended') {
      return {
        icon: XCircle,
        bg: 'bg-red-50 border-red-200',
        text: 'text-red-700',
        badge: 'bg-red-100 text-red-700',
        label: 'Suspended',
        message: subscription.reason || 'Subscription suspended by SolvSutra',
      };
    }
    if (subscription.accessStatus === 'cancelled') {
      return {
        icon: XCircle,
        bg: 'bg-red-50 border-red-200',
        text: 'text-red-700',
        badge: 'bg-red-100 text-red-700',
        label: 'Cancelled',
        message: subscription.reason || 'Subscription cancelled',
      };
    }
    if (subscription.accessStatus === 'grace_period') {
      return {
        icon: Shield,
        bg: 'bg-amber-50 border-amber-200',
        text: 'text-amber-700',
        badge: 'bg-amber-100 text-amber-700',
        label: 'Grace Period',
        message: `Expired ${Math.abs(days)} days ago — renew within ${subscription.gracePeriodDaysRemaining ?? 0} days to keep access`,
      };
    }
    if (subscription.accessStatus === 'expired' || subscription.status === 'expired' || days < 0) {
      return {
        icon: XCircle,
        bg: 'bg-red-50 border-red-200',
        text: 'text-red-700',
        badge: 'bg-red-100 text-red-700',
        label: 'Expired',
        message: `Expired ${Math.abs(days)} days ago`,
      };
    }
    if (days <= 7) {
      return {
        icon: AlertTriangle,
        bg: 'bg-orange-50 border-orange-200',
        text: 'text-orange-700',
        badge: 'bg-orange-100 text-orange-700',
        label: 'Critical',
        message: `Only ${days} days left`,
      };
    }
    if (days <= 30) {
      return {
        icon: Clock,
        bg: 'bg-yellow-50 border-yellow-200',
        text: 'text-yellow-700',
        badge: 'bg-yellow-100 text-yellow-700',
        label: 'Expiring Soon',
        message: `${days} days left`,
      };
    }
    return {
      icon: CheckCircle2,
      bg: 'bg-green-50 border-green-200',
      text: 'text-green-700',
      badge: 'bg-green-100 text-green-700',
      label: 'Active',
      message: `${days} days remaining`,
    };
  };

  const getMaintenanceStatusInfo = () => {
    if (!maintenance) return null;

    const days = maintenance.daysRemaining;
    // Cancelled is an admin action independent of the plan's own term — a
    // plan cancelled before its calendar expiry still has `isExpired: false`
    // (that's purely date-derived), so this has to be its own branch rather
    // than falling through to the day-count logic below, which would show a
    // misleading Active/Expiring-Soon badge for a plan that's actually dead.
    if (maintenance.status === 'cancelled') {
      return {
        icon: XCircle,
        bg: 'bg-red-50 border-red-200',
        text: 'text-red-700',
        badge: 'bg-red-100 text-red-700',
        label: 'Cancelled',
        message: 'This maintenance plan has been cancelled',
      };
    }
    if (maintenance.status === 'expired' || days < 0) {
      return {
        icon: XCircle,
        bg: 'bg-red-50 border-red-200',
        text: 'text-red-700',
        badge: 'bg-red-100 text-red-700',
        label: 'Expired',
        message: `Expired ${Math.abs(days)} days ago`,
      };
    }
    if (days <= 7) {
      return {
        icon: AlertTriangle,
        bg: 'bg-orange-50 border-orange-200',
        text: 'text-orange-700',
        badge: 'bg-orange-100 text-orange-700',
        label: 'Critical',
        message: `Only ${days} days left`,
      };
    }
    if (days <= 30) {
      return {
        icon: Clock,
        bg: 'bg-yellow-50 border-yellow-200',
        text: 'text-yellow-700',
        badge: 'bg-yellow-100 text-yellow-700',
        label: 'Expiring Soon',
        message: `${days} days left`,
      };
    }
    return {
      icon: CheckCircle2,
      bg: 'bg-teal-50 border-teal-200',
      text: 'text-teal-700',
      badge: 'bg-teal-100 text-teal-700',
      label: maintenance.plan.isFree ? 'Free' : 'Active',
      message: `${days} days remaining`,
    };
  };

  if (loading) {
    // Mirrors the real layout below (header → plan card → 3 date tiles →
    // payment history) so the page doesn't jump around once data lands.
    return (
      <div className="page-bg min-h-screen px-6 py-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-6 w-56" />
            <Skeleton className="mt-2 h-3 w-40" />
          </div>
          <Skeleton className="h-9 w-9 rounded-lg" />
        </div>

        {/* Main plan card */}
        <div className="card p-6 space-y-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="h-14 w-14 rounded-xl" />
              <div>
                <Skeleton className="h-7 w-40" />
                <Skeleton className="mt-2 h-4 w-32" />
              </div>
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>

          <Skeleton className="h-5 w-48" />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-gray-100 bg-white p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="mt-2 h-5 w-28" />
              </div>
            ))}
          </div>

          <Skeleton className="h-11 w-full rounded-xl" />
        </div>

        {/* Payment history */}
        <div className="card p-6">
          <Skeleton className="h-5 w-40" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4">
                <div className="flex-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="mt-2 h-3 w-24" />
                </div>
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Setup Screen
  if (showSetup) {
    return (
      <div className="page-bg min-h-screen px-6 py-6">
        <div className="max-w-2xl mx-auto">
          <div className="card p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 bg-brand-600 rounded-xl flex items-center justify-center">
                <SettingsIcon className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-brand-700">
                  Connect to SolvSutra Super Admin
                </h1>
                <p className="text-sm text-gray-500">
                  Configure your subscription credentials
                </p>
              </div>
            </div>

            <div className="bg-brand-50 border border-brand-200 rounded-xl p-4 mb-6">
              <p className="text-sm text-brand-700">
                <strong>How to get these credentials:</strong>
                <br />
                1. Login to SolvSutra Super Admin Panel<br />
                2. Go to <strong>Projects</strong> → Click 👁️ Eye icon on your project<br />
                3. Copy <strong>API Key</strong>, <strong>API Secret</strong> and <strong>Project ID (PRJ_...)</strong>
              </p>
            </div>

            <form onSubmit={handleSetup} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Project ID
                </label>
                <input
                  type="text"
                  required
                  value={setupProjectId}
                  onChange={(e) => setSetupProjectId(e.target.value)}
                  placeholder="PRJ_48F4D43C58B3"
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  API Key
                </label>
                <input
                  type="text"
                  required
                  value={setupApiKey}
                  onChange={(e) => setSetupApiKey(e.target.value)}
                  placeholder="ss_xxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-600"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  API Secret
                </label>
                <input
                  type="text"
                  required
                  value={setupApiSecret}
                  onChange={(e) => setSetupApiSecret(e.target.value)}
                  placeholder="ss_secret_xxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-600"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-brand-600 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all disabled:opacity-60"
                disabled={connecting}>
                {connecting ? 'Checking credentials…' : 'Connect & View Subscription'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const statusInfo = getStatusInfo();
  const StatusIcon = statusInfo?.icon || CheckCircle2;

  // Already on the top scoped plan — no next plan to upgrade to. Rather than
  // leave that slot empty, show the tier just below current as a read-only
  // reference so the plan ladder stays visible even at the top.
  const previousPlan = (() => {
    if (nextPlan || !subscription) return null;
    const currentIndex = plans.findIndex((p) => p.name === subscription.plan.name);
    return currentIndex > 0 ? plans[currentIndex - 1] : null;
  })();

  const previousMaintenancePlan = (() => {
    if (nextMaintenancePlan || !maintenance) return null;
    const currentIndex = maintenancePlans.findIndex((p) => p.name === maintenance.plan.name);
    return currentIndex > 0 ? maintenancePlans[currentIndex - 1] : null;
  })();

  return (
    <div className="page-bg min-h-screen px-6 py-6 space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-brand-700 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-brand-600" />
            Subscription
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage your plan, expiry & renewals
          </p>
        </div>
        <button
          onClick={() => {
            loadData();
            window.dispatchEvent(new Event('subscription:refresh'));
          }}
          className="p-2 hover:bg-gray-100 rounded-lg"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4 text-gray-600" />
        </button>
      </div>

      <div className={`grid grid-cols-1 gap-6 items-stretch ${enableHostingPlan && enableMaintenancePlan ? "xl:grid-cols-2" : ""}`}>
        {/* Main Subscription Card */}
        {enableHostingPlan && (!subscription ? (
          <div className="card p-8 text-center">
            <AlertTriangle className="w-12 h-12 text-orange-500 mx-auto mb-3" />
            <h3 className="font-semibold text-gray-900 mb-2">No Active Subscription</h3>
            <p className="text-sm text-gray-500 mb-4">
              Choose a plan below to get started
            </p>
            <button
              onClick={() => setShowPlans(true)}
              className="bg-brand-600 text-white px-5 py-2 rounded-xl font-semibold hover:bg-brand-700"
            >
              View Plans
            </button>
          </div>
        ) : (
          <div className={`card p-6 border-2 flex flex-col ${statusInfo?.bg}`}>
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 bg-brand-600 rounded-xl flex items-center justify-center">
                  <Crown className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-brand-700">
                    {subscription.plan.name}
                  </h2>
                  <p className="text-sm text-gray-600">
                    Server &amp; Database Hosting
                  </p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${statusInfo?.badge}`}
              >
                {statusInfo?.label}
              </span>
            </div>

            {/* Status Message */}
            <div className={`flex items-center gap-2 mb-6 ${statusInfo?.text}`}>
              <StatusIcon className="w-5 h-5" />
              <span className="font-semibold">{statusInfo?.message}</span>
            </div>

            {/* Subscription Details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-white p-4 rounded-xl border border-gray-100">
                <p className="text-xs text-gray-500 mb-1">Start Date</p>
                <p className="font-bold text-gray-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  {new Date(subscription.currentTermStart || subscription.startDate).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-gray-100">
                <p className="text-xs text-gray-500 mb-1">Expiry Date</p>
                <p className="font-bold text-gray-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  {new Date(subscription.expiryDate).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-gray-100">
                <p className="text-xs text-gray-500 mb-1">Plan Price</p>
                <p className="font-bold text-gray-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-gray-400" />
                  {formatPlanPrice(subscription.plan.price, subscription.plan.gstApplicable)} /{' '}
                  {subscription.plan.durationUnit}
                </p>
              </div>
            </div>

            {/* Additional Info */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-gray-100">
              <div>
                <p className="text-xs text-gray-500">Renewals</p>
                <p className="font-semibold text-gray-900">
                  {subscription.renewalCount} times
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Grace Period</p>
                <p className="font-semibold text-gray-900">
                  {subscription.gracePeriodDays} days
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Subscription ID</p>
                <p className="font-mono text-xs text-gray-900">
                  {subscription.subscriptionId}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Auto Renew</p>
                <p className="font-semibold text-gray-900">
                  {subscription.autoRenew ? '✅ Yes' : '❌ No'}
                </p>
              </div>
            </div>

            {/* Hosting — which server/domain this plan actually runs on, purely informational */}
            {(subscription.project.server || subscription.project.domains?.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-gray-100 pt-4 mt-4">
                {subscription.project.server && (
                  <div className="flex items-start gap-2">
                    <Server className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs text-gray-500">Server</p>
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {subscription.project.server.name}
                        {subscription.project.server.provider ? ` (${subscription.project.server.provider})` : ''}
                      </p>
                      {subscription.project.server.ipAddress && (
                        <p className="text-xs text-gray-500 font-mono">{subscription.project.server.ipAddress}</p>
                      )}
                    </div>
                  </div>
                )}
                {subscription.project.domains?.length > 0 && (
                  <div className="flex items-start gap-2">
                    <Globe className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs text-gray-500">{subscription.project.domains.length > 1 ? 'Domains' : 'Domain'}</p>
                      {subscription.project.domains.map((d) => (
                        <p key={d._id} className="text-sm font-semibold text-gray-900 truncate">
                          {d.domain}
                          {d.sslEnabled && <span className="ml-1 text-xs font-normal text-emerald-600">🔒 SSL</span>}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Renew Button */}
            <div className="flex flex-col gap-3 mt-auto pt-6 border-t border-gray-100 sm:flex-row sm:flex-wrap sm:items-stretch">
              {/* A free plan can't be "renewed" (nothing to pay) — the
                  button never shows for one. For a paid plan it's always
                  visible, but stays disabled while the plan is still fully
                  active — it enables as soon as grace period starts (not only
                  once access is fully locked out), so a client can renew
                  the moment the amber "Grace Period" badge appears. Falls
                  back to daysRemaining for older cached data without
                  accessStatus. */}
              {!subscription.plan.isFree && (
                <button
                  onClick={() => handleRenew()}
                  disabled={
                    renewing ||
                    (subscription.accessStatus
                      ? subscription.accessStatus === 'active'
                      : subscription.daysRemaining > 0)
                  }
                  // A faded copy of the gradient (`disabled:opacity-50` alone)
                  // still reads as "another active button", not
                  // "unavailable" — cancel the gradient and swap in a plain
                  // neutral grey, the unambiguous disabled signal.
                  className="w-full sm:w-auto sm:min-w-0 sm:flex-1 sm:basis-[220px] text-center bg-brand-600 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {renewing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Renew Now - {formatPlanPrice(subscription.plan.price, subscription.plan.gstApplicable)}
                    </>
                  )}
                </button>
              )}
              {nextPlan && !nextPlan.isFree && (
                <button
                  onClick={() => handleRenew(nextPlan._id)}
                  disabled={renewing}
                  className="w-full sm:w-auto sm:min-w-0 sm:flex-1 sm:basis-[220px] text-center bg-brand-700 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  Upgrade to {nextPlan.name} - {formatPlanPrice(nextPlan.price, nextPlan.gstApplicable)}
                </button>
              )}
              {previousPlan && (
                <div
                  className="flex w-full items-center justify-center gap-2 text-center rounded-xl border border-dashed border-gray-300 bg-gray-50 px-5 py-3 text-sm text-gray-500 sm:w-auto sm:min-w-0 sm:flex-1 sm:basis-[220px]"
                  title="You're on the top plan available for this project — shown for reference"
                >
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-gray-400" />
                  Previous tier: {previousPlan.name} - {formatPlanPrice(previousPlan.price, previousPlan.gstApplicable)}
                </div>
              )}
              <button
                onClick={() => setShowPlans(true)}
                className="w-full whitespace-nowrap sm:w-auto px-5 py-3 border border-gray-300 rounded-xl font-semibold hover:bg-gray-50"
              >
                Change Plan
              </button>
            </div>
          </div>
        ))}

        {/* Maintenance Plan Card */}
        {enableMaintenancePlan && (() => {
          const maintStatusInfo = getMaintenanceStatusInfo();
          const MaintStatusIcon = maintStatusInfo?.icon || Wrench;

          if (!maintenance) {
            return (
              <div className="card p-8 text-center">
                <Wrench className="w-12 h-12 text-teal-500 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 mb-2">No Maintenance Plan</h3>
                <p className="text-sm text-gray-500 mb-4">
                  Ongoing bug fixes and small changes — browse plans to get started
                </p>
                <button
                  onClick={() => setShowMaintenancePlans(true)}
                  className="bg-teal-600 text-white px-5 py-2 rounded-xl font-semibold hover:bg-teal-700"
                >
                  Browse Maintenance Plans
                </button>
              </div>
            );
          }

          return (
            <div className={`card p-6 border-2 flex flex-col ${maintStatusInfo?.bg}`}>
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-xl flex items-center justify-center">
                    <Wrench className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-brand-700">{maintenance.plan.name}</h2>
                    <p className="text-sm text-gray-600">Maintenance Plan</p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${maintStatusInfo?.badge}`}>
                  {maintStatusInfo?.label}
                </span>
              </div>

              <div className={`flex items-center gap-2 mb-6 ${maintStatusInfo?.text}`}>
                <MaintStatusIcon className="w-5 h-5" />
                <span className="font-semibold">{maintStatusInfo?.message}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-white p-4 rounded-xl border border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">Start Date</p>
                  <p className="font-bold text-gray-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    {new Date(maintenance.currentTermStart || maintenance.startDate).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">Expiry Date</p>
                  <p className="font-bold text-gray-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    {new Date(maintenance.expiryDate).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">Plan Price</p>
                  <p className="font-bold text-gray-900 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-gray-400" />
                    {maintenance.plan.isFree
                      ? 'Free'
                      : `${formatPlanPrice(maintenance.plan.price, maintenance.plan.gstApplicable)} / ${maintenance.plan.durationUnit}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100">
                <div>
                  <p className="text-xs text-gray-500">Renewals</p>
                  <p className="font-semibold text-gray-900">{maintenance.renewalCount} times</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Maintenance ID</p>
                  <p className="font-mono text-xs text-gray-900">{maintenance.maintenanceSubscriptionId}</p>
                </div>
              </div>

              <div className="flex flex-col gap-3 mt-auto pt-6 border-t border-gray-100 sm:flex-row sm:flex-wrap sm:items-stretch">
                {!maintenance.plan.isFree && (
                  <button
                    onClick={() => handleRenewMaintenance()}
                    // Also clickable when cancelled mid-term: `isExpired`
                    // alone is purely date-derived, so a plan cancelled
                    // before its calendar expiry would otherwise have no
                    // renew path at all.
                    disabled={renewingMaintenance || !(maintenance.isExpired || maintenance.status === 'cancelled')}
                    // A faded copy of the gradient (`disabled:opacity-50`
                    // alone) still reads as "another active button", not
                    // "unavailable" — cancel the gradient and swap in a
                    // plain neutral grey, the unambiguous disabled signal.
                    className="w-full sm:w-auto sm:min-w-0 sm:flex-1 sm:basis-[220px] text-center bg-gradient-to-r from-teal-500 to-cyan-600 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                  >
                    {renewingMaintenance ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        Renew Now - {formatPlanPrice(maintenance.plan.price, maintenance.plan.gstApplicable)}
                      </>
                    )}
                  </button>
                )}
                {nextMaintenancePlan && !nextMaintenancePlan.isFree && (
                  <button
                    onClick={() => handleRenewMaintenance(nextMaintenancePlan._id)}
                    disabled={renewingMaintenance}
                    className="w-full sm:w-auto sm:min-w-0 sm:flex-1 sm:basis-[220px] text-center bg-gradient-to-r from-teal-600 to-cyan-700 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    Upgrade to {nextMaintenancePlan.name} - {formatPlanPrice(nextMaintenancePlan.price, nextMaintenancePlan.gstApplicable)}
                  </button>
                )}
                {previousMaintenancePlan && (
                  <div
                    className="flex w-full items-center justify-center gap-2 text-center rounded-xl border border-dashed border-gray-300 bg-gray-50 px-5 py-3 text-sm text-gray-500 sm:w-auto sm:min-w-0 sm:flex-1 sm:basis-[220px]"
                    title="You're on the top maintenance plan available for this project — shown for reference"
                  >
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-gray-400" />
                    Previous tier: {previousMaintenancePlan.name} - {formatPlanPrice(previousMaintenancePlan.price, previousMaintenancePlan.gstApplicable)}
                  </div>
                )}
                <button
                  onClick={() => setShowMaintenancePlans(true)}
                  className="w-full whitespace-nowrap sm:w-auto sm:flex-none px-5 py-3 border border-gray-300 rounded-xl font-semibold hover:bg-gray-50"
                >
                  Change Plan
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Payment History */}
      <div className="card p-6">
        <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Receipt className="w-5 h-5 text-brand-600" />
          Payment History
        </h3>
        {/* Which plans this project has actually held. Derived server-side from
            successful payments, so it can't drift from what was charged. */}
        {planHistory.length > 0 && (
          <button
            onClick={() => setShowPlanHistory(true)}
            className="mb-4 flex w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-left transition-colors hover:bg-gray-100"
          >
            <span className="text-sm font-semibold text-gray-800">
              Plans taken
              <span className="ml-2 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">
                {planHistory.length}
              </span>
            </span>
            <span className="text-xs font-semibold text-brand-600">View →</span>
          </button>
        )}
        {payments.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-6">
            No payments yet
          </p>
        ) : (
          <div className="space-y-2">
            {payments
              .slice((paymentPage - 1) * PAYMENTS_PER_PAGE, paymentPage * PAYMENTS_PER_PAGE)
              .map((payment: any) => (
              <div
                key={payment._id}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  {payment.status === 'success' ? (
                    <CheckCircle2 className="w-5 h-5 text-green-600" />
                  ) : payment.status === 'failed' ? (
                    <XCircle className="w-5 h-5 text-red-600" />
                  ) : (
                    <Clock className="w-5 h-5 text-yellow-600" />
                  )}
                  <div>
                    <p className="font-semibold text-sm">
                      ₹{payment.amount?.toLocaleString('en-IN')} -{' '}
                      {payment.planId?.name || payment.maintenancePlanId?.name || 'Plan'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {new Date(payment.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-1 text-xs font-bold rounded-full ${payment.status === 'success'
                      ? 'bg-green-100 text-green-700'
                      : payment.status === 'failed'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-yellow-100 text-yellow-700'
                      }`}
                  >
                    {payment.status}
                  </span>
                  {(() => {
                    const action = invoiceAction(payment);
                    if (action.kind === 'download') {
                      return (
                        <button
                          onClick={() => handleDownloadInvoice(payment._id)}
                          disabled={downloadingPaymentId === payment._id}
                          title="Download Invoice"
                          aria-label="Download Invoice"
                          className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-500 hover:text-gray-700 disabled:opacity-50"
                        >
                          {downloadingPaymentId === payment._id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                        </button>
                      );
                    }
                    if (action.kind === 'issued') {
                      // Once staff have issued it the invoice is the client's,
                      // to take as often as they need — so this is a label AND
                      // a download, not a dead badge.
                      return (
                        <>
                          <span className="px-2 py-1 text-xs font-semibold rounded-full bg-brand-50 text-brand-700 whitespace-nowrap">
                            {action.invoiceNumber
                              ? `Tax invoice ${action.invoiceNumber}`
                              : 'Tax invoice issued'}
                          </span>
                          <button
                            onClick={() => handleDownloadInvoice(payment._id)}
                            disabled={downloadingPaymentId === payment._id}
                            title="Download tax invoice"
                            aria-label="Download tax invoice"
                            className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-500 hover:text-gray-700 disabled:opacity-50"
                          >
                            {downloadingPaymentId === payment._id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>
                        </>
                      );
                    }
                    if (action.kind === 'pending') {
                      return (
                        <span
                          className="px-2 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-700"
                          title="Requested — SolvSutra staff will issue it"
                        >
                          Request sent
                        </span>
                      );
                    }
                    if (action.kind === 'request') {
                      return (
                        <button
                          onClick={() => openTaxDialog(payment)}
                          title={
                            action.rejectionReason
                              ? `Previous request declined: ${action.rejectionReason}`
                              : 'Request a GST tax invoice from SolvSutra'
                          }
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                            action.rejectionReason
                              ? 'border-red-200 text-red-700 hover:bg-red-50'
                              : 'border-gray-300 text-gray-700 hover:bg-gray-200'
                          }`}
                        >
                          {action.rejectionReason ? 'Ask again' : 'Request tax invoice'}
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>
              </div>
            ))}

            {payments.length > PAYMENTS_PER_PAGE && (
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-gray-100">
                <p className="text-xs text-gray-500">
                  {(paymentPage - 1) * PAYMENTS_PER_PAGE + 1}–
                  {Math.min(paymentPage * PAYMENTS_PER_PAGE, payments.length)} / {payments.length}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPaymentPage((p) => Math.max(1, p - 1))}
                    disabled={paymentPage === 1}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Prev
                  </button>
                  <button
                    onClick={() =>
                      setPaymentPage((p) =>
                        Math.min(Math.ceil(payments.length / PAYMENTS_PER_PAGE), p + 1)
                      )
                    }
                    disabled={paymentPage >= Math.ceil(payments.length / PAYMENTS_PER_PAGE)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Plans Modal */}
      {showPlans && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowPlans(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-brand-700">Available Plans</h2>
                <p className="text-sm text-gray-500">
                  Choose a plan that fits your business
                </p>
              </div>
              <button
                onClick={() => setShowPlans(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                ✕
              </button>
            </div>

            {nextPlan && (
              <div className="mb-5 rounded-xl border-2 border-brand-300 bg-gradient-to-br from-brand-50 to-brand-100 p-5">
                <div className="mb-2 flex items-center gap-2">
                  <ArrowUpCircle className="w-5 h-5 text-brand-600" />
                  <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">Recommended</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{nextPlan.name}</h3>
                    <p className="text-sm text-gray-600">
                      {nextPlan.isFree ? 'Free plan' : `${formatPlanPrice(nextPlan.price, nextPlan.gstApplicable)} / ${nextPlan.durationUnit}`}
                    </p>
                  </div>
                  {!nextPlan.isFree && (
                    <button
                      onClick={() => {
                        setShowPlans(false);
                        handleRenew(nextPlan._id);
                      }}
                      disabled={renewing}
                      className="bg-brand-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      Switch to {nextPlan.name}
                    </button>
                  )}
                </div>
              </div>
            )}

            {plans.length === 0 && !nextPlan && (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-16 text-center">
                <CreditCard className="h-9 w-9 text-gray-300" />
                <p className="text-sm font-medium text-gray-500">No plans available</p>
                <p className="max-w-sm text-xs text-gray-400">
                  SolvSutra hasn&apos;t made any hosting plans available for this project yet. Contact your account manager to get one configured.
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plans.map((plan: any) => (
                <div
                  key={plan._id}
                  className={`p-5 rounded-xl border-2 ${subscription?.plan.name === plan.name
                    ? 'border-brand-600 bg-brand-50'
                    : 'border-gray-200 hover:border-brand-300'
                    }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-bold text-lg text-gray-900">
                      {plan.name}
                    </h3>
                    {subscription?.plan.name === plan.name && (
                      <span className="text-xs bg-brand-600 text-white px-2 py-1 rounded-full font-bold">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 mb-3">
                    {plan.description}
                  </p>
                  <div className="mb-3">
                    <span className="text-2xl font-bold text-brand-700">
                      {formatPlanPrice(plan.price, plan.gstApplicable)}
                    </span>
                    <span className="text-sm text-gray-500">
                      {' '}
                      / {plan.durationUnit}
                    </span>
                  </div>
                  {/* The unused part of the current term is credited against an
                      upgrade, so the list price above is not what gets charged.
                      SolvSutra works this out server-side; showing it here means
                      the number on the button is the number on the bill. */}
                  {plan.upgrade && <UpgradeCredit upgrade={plan.upgrade} gstApplicable={plan.gstApplicable} />}
                  {plan.features && plan.features.length > 0 && (
                    <ul className="space-y-1 mb-4">
                      {plan.features.map((f: string, i: number) => (
                        <li
                          key={i}
                          className="flex items-center gap-2 text-sm text-gray-700"
                        >
                          <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                  {!plan.isFree && subscription?.plan.name !== plan.name && (
                    <button
                      onClick={() => {
                        setShowPlans(false);
                        handleRenew(plan._id);
                      }}
                      disabled={renewing}
                      className="w-full bg-brand-600 text-white py-2 rounded-lg font-semibold hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      {renewing ? 'Processing...' : `Switch to ${plan.name}`}
                    </button>
                  )}
                  {plan.isFree && (
                    <div className="text-center text-sm text-gray-500 bg-gray-100 py-2 rounded-lg">
                      Free Plan
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Maintenance Plans Modal */}
      {showMaintenancePlans && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowMaintenancePlans(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-brand-700">Maintenance Plans</h2>
                <p className="text-sm text-gray-500">
                  Ongoing bug fixes and small changes after your free period
                </p>
              </div>
              <button
                onClick={() => setShowMaintenancePlans(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                ✕
              </button>
            </div>

            {nextMaintenancePlan && (
              <div className="mb-5 rounded-xl border-2 border-teal-300 bg-gradient-to-br from-teal-50 to-cyan-50 p-5">
                <div className="mb-2 flex items-center gap-2">
                  <ArrowUpCircle className="w-5 h-5 text-teal-600" />
                  <span className="rounded-full bg-teal-600 px-2 py-0.5 text-xs font-bold text-white">Recommended</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{nextMaintenancePlan.name}</h3>
                    <p className="text-sm text-gray-600">
                      {nextMaintenancePlan.isFree
                        ? 'Free plan'
                        : `${formatPlanPrice(nextMaintenancePlan.price, nextMaintenancePlan.gstApplicable)} / ${nextMaintenancePlan.durationUnit}`}
                    </p>
                  </div>
                  {!nextMaintenancePlan.isFree && (
                    <button
                      onClick={() => {
                        setShowMaintenancePlans(false);
                        handleRenewMaintenance(nextMaintenancePlan._id);
                      }}
                      disabled={renewingMaintenance}
                      className="bg-teal-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      Switch to {nextMaintenancePlan.name}
                    </button>
                  )}
                </div>
              </div>
            )}

            {maintenancePlans.length === 0 && !nextMaintenancePlan && (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-16 text-center">
                <Wrench className="h-9 w-9 text-gray-300" />
                <p className="text-sm font-medium text-gray-500">No maintenance plans available</p>
                <p className="max-w-sm text-xs text-gray-400">
                  SolvSutra hasn&apos;t made any maintenance plans available for this project yet. Contact your account manager to get one configured.
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {maintenancePlans.map((plan: any) => {
                const isCurrent = maintenance?.plan.name === plan.name;
                return (
                  <div
                    key={plan._id}
                    className={`p-5 rounded-xl border-2 ${isCurrent ? 'border-teal-500 bg-teal-50' : 'border-gray-200 hover:border-teal-300'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-bold text-lg text-gray-900">{plan.name}</h3>
                      {isCurrent && (
                        <span className="text-xs bg-teal-600 text-white px-2 py-1 rounded-full font-bold">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 mb-3">{plan.description}</p>
                    <div className="mb-3">
                      {plan.isFree ? (
                        <span className="text-2xl font-bold text-brand-700">Free</span>
                      ) : (
                        <>
                          <span className="text-2xl font-bold text-brand-700">
                            {formatPlanPrice(plan.price, plan.gstApplicable)}
                          </span>
                          <span className="text-sm text-gray-500"> / {plan.durationUnit}</span>
                        </>
                      )}
                    </div>
                    {plan.upgrade && <UpgradeCredit upgrade={plan.upgrade} gstApplicable={plan.gstApplicable} />}
                    {plan.features && plan.features.length > 0 && (
                      <ul className="space-y-1 mb-4">
                        {plan.features.map((f: string, i: number) => (
                          <li key={i} className="flex items-center gap-2 text-sm text-gray-700">
                            <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    )}
                    {!plan.isFree && !isCurrent && (
                      <button
                        onClick={() => {
                          setShowMaintenancePlans(false);
                          handleRenewMaintenance(plan._id);
                        }}
                        disabled={renewingMaintenance}
                        className="w-full bg-teal-600 text-white py-2 rounded-lg font-semibold hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        {renewingMaintenance ? 'Processing...' : `Switch to ${plan.name}`}
                      </button>
                    )}
                    {plan.isFree && (
                      <div className="text-center text-sm text-gray-500 bg-gray-100 py-2 rounded-lg">
                        Included free
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Plans taken */}
      {showPlanHistory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowPlanHistory(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-5">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Plans taken
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Every plan this project has taken - hosting and maintenance, newest first.
                </p>
              </div>
              <button
                onClick={() => setShowPlanHistory(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            <div className="divide-y divide-gray-100 px-5 py-2">
              {planHistory.map((h: any) => (
                <div
                  key={h.paymentId}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-gray-900">{h.planName}</span>
                    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                      {h.kind === 'hosting' ? 'Hosting' : 'Maintenance'}
                    </span>
                    {h.upgradedFrom && (
                      <span className="ml-2 text-xs text-emerald-700">
                        ← {h.upgradedFrom}
                        {h.creditApplied
                          ? ` (credit ₹${h.creditApplied.toLocaleString('en-IN')})`
                          : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-right text-xs text-gray-500">
                    <div className="font-semibold text-gray-700">
                      ₹{(h.amountPaid || 0).toLocaleString('en-IN')}
                    </div>
                    <div>
                      {new Date(h.paidAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      · {h.paymentId}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-gray-100 p-4">
              <button
                onClick={() => setShowPlanHistory(false)}
                className="w-full rounded-lg border border-gray-300 py-2 font-semibold text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tax invoice request */}
      {taxDialogPayment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">
                Request a tax invoice
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                ₹{taxDialogPayment.amount?.toLocaleString('en-IN')} —{' '}
                {taxDialogPayment.planId?.name ||
                  taxDialogPayment.maintenancePlanId?.name ||
                  'Plan'}
              </p>
              <p className="text-xs text-gray-500 mt-2">
                SolvSutra will issue a GST invoice with these details and send it to you.
                (SolvSutra will issue the invoice against these details and send it to you.)
              </p>
            </div>

            <form onSubmit={handleRequestTaxInvoice} className="p-5 space-y-3">
              {/*
                The choice, inside the dialog rather than on the payment row. Both reissue the
                same payment and the GST SolvSutra charged appears either way — the only
                difference is whether YOUR GSTIN is printed, which decides whether there is
                anything to claim input credit against.
              */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { on: true, title: 'With GST', sub: 'Carries your GSTIN' },
                  { on: false, title: 'Without GST', sub: 'In your name only, no GSTIN' },
                ].map((opt) => (
                  <button
                    key={String(opt.on)}
                    type="button"
                    onClick={() => setTaxWithGst(opt.on)}
                    className={
                      taxWithGst === opt.on
                        ? 'rounded-lg border-2 border-blue-500 bg-blue-50 p-3 text-left'
                        : 'rounded-lg border border-gray-200 bg-white p-3 text-left hover:border-blue-300'
                    }
                  >
                    <span className={taxWithGst === opt.on ? 'block text-sm font-semibold text-blue-800' : 'block text-sm font-semibold text-gray-700'}>
                      {opt.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-500">{opt.sub}</span>
                  </button>
                ))}
              </div>


              {/* Hidden rather than disabled without GST: a greyed-out box invites the question
                  "why can I not type here", where its absence answers it. */}
              {taxWithGst && (              <div>
                <label className="label">GSTIN *</label>
                <input
                  className="input"
                  value={taxForm.gstNumber}
                  onChange={(e) => setTaxForm({ ...taxForm, gstNumber: e.target.value })}
                  placeholder="24ABCDE1234F1Z5"
                  required
                />
                <GstinChoices
                  current={taxForm.gstNumber}
                  onFile={clientTaxDetails?.gstNumbers?.length ? clientTaxDetails.gstNumbers : [clientTaxDetails?.gstNumber]}
                  lastRequested={taxRequests?.[taxDialogPayment.paymentId]?.gstNumber}
                  onPick={(value: string) => setTaxForm({ ...taxForm, gstNumber: value })}
                />
              </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

                {taxWithGst && (                <div>
                  <label className="label">PAN</label>
                  <input
                    className="input"
                    value={taxForm.panNumber}
                    onChange={(e) => setTaxForm({ ...taxForm, panNumber: e.target.value })}
                  />
                </div>
                )}
                <div>
                  <label className="label">Legal name</label>
                  <input
                    className="input"
                    value={taxForm.legalName}
                    onChange={(e) => setTaxForm({ ...taxForm, legalName: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label">Address</label>
                <input
                  className="input"
                  value={taxForm.address}
                  onChange={(e) => setTaxForm({ ...taxForm, address: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">City</label>
                  <input
                    className="input"
                    value={taxForm.city}
                    onChange={(e) => setTaxForm({ ...taxForm, city: e.target.value })}
                  />
                </div>
                <div>
                  {/* State drives the CGST+SGST vs IGST split on SolvSutra's side. */}
                  <label className="label">State</label>
                  <input
                    className="input"
                    value={taxForm.state}
                    onChange={(e) => setTaxForm({ ...taxForm, state: e.target.value })}
                    placeholder="Gujarat"
                  />
                </div>
              </div>
              <div>
                <label className="label">Note</label>
                <textarea
                  className="input"
                  rows={2}
                  value={taxForm.note}
                  onChange={(e) => setTaxForm({ ...taxForm, note: e.target.value })}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTaxDialogPayment(null)}
                  className="flex-1 py-2 rounded-lg font-semibold border border-gray-300 text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTaxRequest}
                  className="flex-1 py-2 rounded-lg font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {submittingTaxRequest ? 'Sending...' : 'Send request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    
    </div>
  );
}