// ============================================================
//  Subscription API Client — Shyam Enterprise
//  Connects to SolvSutra Super Admin to fetch/manage subscription
//
//  Two different destinations live in this file, and they must not be mixed up:
//   - Calls to SolvSutra itself (`callSuperAdmin`) are a raw, separate fetch,
//     authenticated with X-Api-Key/X-Api-Secret/X-Project-Id pulled from
//     localStorage. This is a DIFFERENT host (SolvSutra) with a DIFFERENT auth
//     scheme — routing it through `apiService` (this app's own JWT client,
//     pointed at THIS app's own backend) silently sends every subscription
//     read to the wrong server entirely. That was the actual bug found live:
//     getMySubscription/getPlans/getPayments/getMaintenance* were all calling
//     `apiService.get('/subscription/...')`, which resolved to THIS app's own
//     backend (no such routes exist there — 404), not SolvSutra.
//   - Calls to THIS app's own backend (`subscription-config`, `subscription-status`)
//     correctly keep using `apiService` — it already attaches this app's JWT
//     and handles 401s.
// ============================================================

import apiService, { endPointApi } from './subscriptionHttp';

const SUPER_ADMIN_API = process.env.NEXT_PUBLIC_SUPER_ADMIN_API || 'http://localhost:3005/api';

/**
 * The connection this app uses, held in memory for the life of the tab.
 *
 * The only record of it is the backend's SolvSutraConfig row; this is a cache of that, filled by
 * hydrateFromBackend(). Nothing is persisted in the browser - an API key in localStorage is
 * readable by any script that ever runs on this origin, and a stale copy outlives every attempt
 * to correct the real one.
 */
type SolvSutraConnection = {
  apiKey: string;
  apiSecret: string;
  projectId: string;
  apiUrl: string;
};

let memoryConfig: SolvSutraConnection | null = null;

/**
 * The SolvSutra URL this app's own BACKEND reports, remembered even before any credentials
 * exist.
 *
 * The backend reads it from its own environment and returns it from GET /subscription-config,
 * so it is the authoritative value for THIS deployment. SUPER_ADMIN_API below is frozen into
 * the bundle at build time and falls back to localhost when the variable was not set, which
 * in a browser means each visitor's own machine. Preferring this is what stops a deployed
 * site from calling localhost.
 */
let backendApiUrl: string | null = null;

const LEGACY_KEYS = [
  'solvsutra_api_key',
  'solvsutra_api_secret',
  'solvsutra_project_id',
  'solvsutra_api_url',
];

/**
 * Removes the credentials earlier builds kept in localStorage.
 *
 * Nothing writes them any more; this gets the old copies off machines that ran a previous build.
 * It also ends a specific long-running fault - a stale 'solvsutra_api_url' outlived changing
 * .env, rebuilding and restarting, because the browser copy silently won and a dead host kept
 * being called long after SolvSutra had moved.
 */
function clearLegacyMirror() {
  if (typeof window === 'undefined') return;
  LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
}
/**
 * Run once, the moment this module is first imported.
 *
 * Nothing reads these keys any more, but they do not remove themselves. Clearing them only on
 * save/disconnect left the API key sitting in localStorage on every machine that had run an
 * older build, for as long as nobody happened to reconnect - which is indistinguishable, from
 * the outside, from the app still using it.
 */
clearLegacyMirror();

/** Strips trailing slashes once, here, rather than at every concatenation site. */
const normalizeUrl = (url: string) => url.replace(/[/]+$/, '');

async function hydrateFromBackend(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const { data } = await apiService.get<any>(endPointApi.subscriptionConfig);
    // Captured BEFORE the `configured` test: an install with no credentials yet still needs
    // the right URL to send them to, and that is exactly the state the connect form runs in.
    if (data?.apiUrl) backendApiUrl = normalizeUrl(data.apiUrl);

    if (data?.configured && data.apiKey) {
      // The backend's saved apiUrl is the host these credentials were actually verified against,
      // not necessarily this build's default. Sending the right key to the wrong SolvSutra gets a
      // 401 that reads like bad credentials.
      memoryConfig = {
        apiKey: data.apiKey,
        apiSecret: data.apiSecret || '',
        projectId: data.projectId || '',
        apiUrl: normalizeUrl(data.apiUrl || backendApiUrl || SUPER_ADMIN_API),
      };
      return true;
    }
    // The backend is the record, and it says there is no connection.
    memoryConfig = null;
    return false;
  } catch {
    // Backend unreachable - that is "we do not know", not "not configured", so whatever is
    // already in memory stands.
    return !!memoryConfig;
  }
}

async function getSolvSutraConfig(): Promise<SolvSutraConnection | null> {
  if (typeof window === 'undefined') return null;
  if (memoryConfig) return memoryConfig;
  await hydrateFromBackend();
  return memoryConfig;
}

async function callSuperAdmin(endpoint: string, options: RequestInit = {}) {
  const config = await getSolvSutraConfig();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (config?.apiKey) headers['X-Api-Key'] = config.apiKey;
  if (config?.apiSecret) headers['X-Api-Secret'] = config.apiSecret;
  if (config?.projectId) headers['X-Project-Id'] = config.projectId;

  const res = await fetch(`${config?.apiUrl || backendApiUrl || SUPER_ADMIN_API}${endpoint}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

interface SubscriptionData {
  _id: string;
  subscriptionId: string;
  plan: {
    name: string;
    price: number;
    duration: number;
    durationUnit: string;
    features?: string[];
    isFree?: boolean;
    // Purchase is charged price + 18% GST — display always shows the base
    // price labeled "+ GST"; the GST-inclusive total is computed server-side
    // only at order-creation time.
    gstApplicable?: boolean;
  };
  project: {
    projectName: string;
    projectId: string;
    apiKey: string;
    server: {
      name: string;
      provider?: string;
      ipAddress?: string;
      hostname?: string;
      os?: string;
      ram?: string;
      storage?: string;
      status: string;
    } | null;
    domains: Array<{
      _id: string;
      domain: string;
      type: string;
      sslEnabled: boolean;
      sslExpiry?: string;
      status: string;
      provider?: string;
    }>;
  };
  startDate: string;
  // When the term currently running began. `startDate` is never moved on
  // renewal, so after a few renewals it is years behind the term in force —
  // showing it next to the expiry described a term the client never bought.
  currentTermStart?: string;
  expiryDate: string;
  gracePeriodEndDate: string;
  gracePeriodDays: number;
  status: string;
  renewalCount: number;
  daysRemaining: number;
  gracePeriodDaysRemaining: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
  autoRenew?: boolean;
  // Write-permission verdict, computed by SolvSutra so the banner, the UI lock
  // and the backend's 403 all agree. `allowed: false` = app is read-only.
  allowed?: boolean;
  accessStatus?:
    | 'active'
    | 'grace_period'
    | 'expired'
    | 'suspended'
    | 'cancelled'
    | 'unknown';
  reason?: string;
}

interface MaintenanceSubscriptionData {
  _id: string;
  maintenanceSubscriptionId: string;
  plan: {
    _id: string;
    name: string;
    price: number;
    currency: string;
    duration: number;
    durationUnit: string;
    features?: string[];
    isFree: boolean;
    gstApplicable?: boolean;
  };
  startDate: string;
  // When the term currently running began. `startDate` is never moved on
  // renewal, so after a few renewals it is years behind the term in force —
  // showing it next to the expiry described a term the client never bought.
  currentTermStart?: string;
  expiryDate: string;
  autoRenew: boolean;
  status: string;
  renewalCount: number;
  lastRenewedAt?: string;
  daysRemaining: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
}

export const subscriptionApi = {
  /**
   * Get current subscription for this Shyam instance
   */
  async getMySubscription(): Promise<{
    subscription: SubscriptionData | null;
    enableHostingPlan?: boolean;
    enableMaintenancePlan?: boolean;
  }> {
    return callSuperAdmin('/subscription/public/my');
  },

  /**
   * Get available plans for renewal.
   * The super-admin returns the Razorpay publishable key alongside the plans,
   * so checkout can be opened without hardcoding it in this app.
   */
  async getPlans(): Promise<{ plans: any[]; nextPlan?: any | null; razorpayKeyId?: string }> {
    return callSuperAdmin('/subscription/public/plans');
  },

  /**
   * Starts a HOSTED checkout and returns the URL to send the browser to.
   *
   * Razorpay only accepts a checkout from a domain registered against the merchant account, and
   * that account is SolvSutra's - so opening Razorpay here, on this app's own domain, has the
   * payment refused in production. It works on localhost only because test mode allows it, which
   * is exactly why this went unnoticed until it was live (it bit Globe Overseas this way).
   *
   * So the payment happens on SolvSutra's own domain instead and the browser comes straight back.
   * `returnUrl` is validated server-side against the URLs SolvSutra already holds for this
   * project - it is not a free-form redirect.
   */
  async createCheckoutSession(params: {
    kind: 'hosting' | 'maintenance';
    planId?: string;
    subscriptionId?: string;
    maintenancePlanId?: string;
    maintenanceSubscriptionId?: string;
    returnUrl: string;
  }): Promise<{ checkoutUrl: string; paymentId: string }> {
    return callSuperAdmin('/subscription/public/checkout/create', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  /**
   * Create Razorpay order for renewal
   *
   * Kept for reference only — a new checkout should call `createCheckoutSession` above instead.
   */
  async createRenewalOrder(planId?: string, subscriptionId?: string) {
    return callSuperAdmin('/subscription/public/renew/create-order', {
      method: 'POST',
      body: JSON.stringify({ planId, subscriptionId }),
    });
  },

  /**
   * Verify payment & auto-renew
   */
  async verifyRenewalPayment(payload: {
    paymentId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    return callSuperAdmin('/subscription/public/renew/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Get payment history.
   *
   * Each payment carries `invoiceType` ('normal' | 'tax'), `invoiceNumber` and
   * `invoiceStaffIssued`, which together decide what the row may offer:
   * a 'normal' invoice is the client's to download, a 'tax' one is issued by
   * SolvSutra staff under a number from the GST series they file and can only
   * be requested. `client` is SolvSutra's copy of this client's tax details,
   * so the request form doesn't ask for what it already holds.
   */
  async getPayments(): Promise<{
    payments: any[];
    client?: {
      companyName?: string;
      gstNumber?: string;
      panNumber?: string;
      address?: string;
      city?: string;
      state?: string;
    };
  }> {
    return callSuperAdmin('/subscription/public/payments');
  },

  /**
   * Ask SolvSutra to issue a proper GST tax invoice for a payment.
   *
   * Pressing it again on a request that is still pending updates the details
   * rather than queueing a second one, so this is safe to re-submit.
   */
  async requestTaxInvoice(
    paymentId: string,
    details: {
      /**
       * Whether OUR GSTIN should appear on the reissued invoice.
       *
       * Omitted means true, so this keeps meaning what it always did. False is for a company
       * with no GST registration: the invoice is still issued in its name, it simply carries
       * no GSTIN. The GST SolvSutra charged stays on the document either way.
       */
      withGst?: boolean;
      gstNumber?: string;
      panNumber?: string;
      legalName?: string;
      address?: string;
      city?: string;
      state?: string;
      note?: string;
    }
  ): Promise<{ message: string; request: any }> {
    return callSuperAdmin(`/subscription/public/payments/${paymentId}/tax-invoice-request`, {
      method: 'POST',
      body: JSON.stringify(details),
    });
  },

  /**
   * Every plan this project has actually held, hosting and maintenance,
   * newest first.
   *
   * Derived server-side from successful payments, so it cannot drift from what
   * was charged. The subscription itself only ever carries the plan in force
   * right now — without this a project on its fifth plan showed no sign of the
   * previous four.
   */
  async getPlanHistory(): Promise<{
    history: Array<{
      kind: 'hosting' | 'maintenance';
      planName: string;
      listPrice: number;
      durationUnit?: string;
      gstApplicable?: boolean;
      amountPaid: number;
      paidAt: string;
      paymentId: string;
      upgradedFrom?: string | null;
      creditApplied?: number;
    }>;
    counts: { total: number; hosting: number; maintenance: number };
  }> {
    return callSuperAdmin('/subscription/public/plan-history');
  },

  /**
   * Status of this project's tax-invoice requests, keyed by the readable
   * paymentId so a payment row can show where its request has got to.
   */
  async getTaxInvoiceRequests(): Promise<{
    requests: Array<{
      paymentId: string | null;
      status: 'pending' | 'issued' | 'rejected';
      issuedInvoiceNumber?: string | null;
      rejectionReason?: string | null;
      requestedAt?: string;
      handledAt?: string;
    }>;
  }> {
    return callSuperAdmin('/subscription/public/tax-invoice-requests');
  },

  /**
   * Download the PDF invoice for a successful payment and save it in the
   * browser. Not a JSON call, so it can't go through `callSuperAdmin` — it
   * rebuilds the same header set by hand instead.
   */
  async downloadInvoice(paymentId: string): Promise<void> {
    const config = await getSolvSutraConfig();
    const headers: Record<string, string> = {};
    if (config?.apiKey) headers['X-Api-Key'] = config.apiKey;
    if (config?.apiSecret) headers['X-Api-Secret'] = config.apiSecret;
    if (config?.projectId) headers['X-Project-Id'] = config.projectId;

    const res = await fetch(`${config?.apiUrl || backendApiUrl || SUPER_ADMIN_API}/subscription/public/payments/${paymentId}/invoice`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const data = await res.json();
        message = data.message || message;
      } catch {
        // Body wasn't JSON — fall back to the generic HTTP status message.
      }
      throw new Error(message);
    }

    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || `Invoice-${paymentId}.pdf`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  /**
   * Non-blocking maintenance-plan status. Unlike everything else here, this
   * never gates writes — it's purely "should we show a banner asking the
   * client to buy a maintenance plan", decided entirely on SolvSutra's side.
   */
  async getMaintenanceStatus(): Promise<{
    show: boolean;
    hasActivePlan: boolean;
    activePlanName: string | null;
    activePlanIsFree: boolean;
    activePlanExpiry: string | null;
  }> {
    return callSuperAdmin('/subscription/public/maintenance');
  },

  /**
   * Full maintenance-subscription detail — same idea as getMySubscription
   * above, for the maintenance plan instead of hosting.
   */
  async getMyMaintenance(): Promise<{ maintenanceSubscription: MaintenanceSubscriptionData | null }> {
    return callSuperAdmin('/subscription/public/maintenance/my');
  },

  /** Available maintenance plans to buy/switch to. */
  async getMaintenancePlans(): Promise<{ plans: any[]; nextPlan?: any | null; razorpayKeyId?: string }> {
    return callSuperAdmin('/subscription/public/maintenance/plans');
  },

  /** Create Razorpay order for a maintenance plan purchase/renewal. */
  async createMaintenanceRenewalOrder(maintenancePlanId?: string, maintenanceSubscriptionId?: string) {
    return callSuperAdmin('/subscription/public/maintenance/renew/create-order', {
      method: 'POST',
      body: JSON.stringify({ maintenancePlanId, maintenanceSubscriptionId }),
    });
  },

  /** Verify a maintenance plan payment & apply the renewal/switch. */
  async verifyMaintenanceRenewalPayment(payload: {
    paymentId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    return callSuperAdmin('/subscription/public/maintenance/renew/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Save the credentials to OUR backend, which verifies them against SolvSutra
   * and stores them so the write-lock can use the same values. They are also
   * mirrored into localStorage because the calls above talk to SolvSutra
   * straight from the browser.
   *
   * One place to enter them; both halves get configured.
   */
  /**
   * What the backend currently holds for this install.
   *
   * `source` says whether the values came from the saved SolvSutraConfig row or from the API's
   * own environment. That distinction is worth surfacing: the row WINS, so a stale row keeps
   * being used however often a deployment variable is corrected.
   */
  async getConfig(): Promise<{
    configured: boolean;
    source: 'database' | 'env';
    apiUrl: string;
    apiKey: string;
    apiSecret: string;
    projectId: string;
    projectName: string | null;
    lastVerifiedAt: string | null;
    envApiUrl: string;
    envDiffers: boolean;
  }> {
      const { data } = await apiService.get<any>(endPointApi.subscriptionConfig);
      if (data?.apiUrl) backendApiUrl = normalizeUrl(data.apiUrl);
      return {
        configured: Boolean(data?.configured),
        source: data?.source === 'database' ? 'database' : 'env',
        apiUrl: normalizeUrl(data?.apiUrl || backendApiUrl || SUPER_ADMIN_API),
        apiKey: data?.apiKey || '',
        apiSecret: data?.apiSecret || '',
        projectId: data?.projectId || '',
        projectName: data?.projectName ?? null,
        lastVerifiedAt: data?.lastVerifiedAt ?? null,
        // What SOLVSUTRA_API_URL says, as distinct from the URL in force. They diverge whenever a
        // saved row is overriding the environment - the case that makes "I changed the variable
        // and nothing happened" so baffling. Absent on older backends, hence the fallbacks.
        envApiUrl: data?.envApiUrl ? normalizeUrl(data.envApiUrl) : '',
        envDiffers: Boolean(data?.envDiffers),
      };
  },

  /**
   * Repoint this install at a different Super Admin, without retyping the credentials.
   *
   * The backend's PUT requires the key and secret, so the ones it already holds are resent with
   * the new URL. Saving therefore re-verifies them against the NEW host, which is what stops a
   * typo or a dead address from replacing a connection that works.
   */
  async saveApiUrl(apiUrl: string) {
    const cfg = await this.getConfig();
    if (!cfg.apiKey || !cfg.apiSecret) {
      throw new Error('Connect to SolvSutra first - there are no credentials to re-check this URL with.');
    }
    return this.saveConfig(cfg.apiKey, cfg.projectId, apiUrl, cfg.apiSecret);
  },

  async saveConfig(apiKey: string, projectId: string, apiUrl?: string, apiSecret?: string) {
    const data = await apiService.put<any>(endPointApi.subscriptionConfig, {
      apiKey,
      apiSecret,
      projectId,
      apiUrl,
    });

    // The backend has accepted and verified them; this is now the live connection. Held in
    // memory only - see clearLegacyMirror.
    memoryConfig = {
      apiKey,
      apiSecret: apiSecret || '',
      projectId,
      apiUrl: normalizeUrl(apiUrl || backendApiUrl || SUPER_ADMIN_API),
    };
    clearLegacyMirror();
    return data;
  },

  /**
   * Pull the credentials the backend already holds into this browser, so a
   * second device/browser doesn't have to be configured again.
   * Returns true when this browser is now configured.
   */
  hydrateFromBackend,

  /** Remove the stored credentials from the backend and this browser. */
  async disconnect() {
    try {
      await apiService.delete(endPointApi.subscriptionConfig);
    } catch {
      // Even if the backend call fails, clear this browser.
    }
    this.clearConfig();
  },

  /**
   * Check if config exists
   */
  async hasConfig(): Promise<boolean> {
    const config = await getSolvSutraConfig();
    return !!(config?.apiKey && config?.projectId);
  },

  /**
   * Clear config
   */
  clearConfig() {
    memoryConfig = null;
    clearLegacyMirror();
  },
};

export default subscriptionApi;
export type { SubscriptionData, MaintenanceSubscriptionData };