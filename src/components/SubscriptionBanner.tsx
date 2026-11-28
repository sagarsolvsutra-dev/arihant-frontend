'use client';

import React, { useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { AlertTriangle, Clock, X, ArrowRight } from 'lucide-react';
import { useAccessMode } from '@/hooks/useAccessMode';

/**
 * Early warning while the plan is still active but running out — "7 days
 * left", "expires in 3 weeks", that sort of thing. Dismissible, unlike
 * `ReadOnlyBanner`.
 *
 * This used to run its own independent fetch straight to SolvSutra
 * (`subscriptionApi.getMySubscription()`) with no grace-period concept — only
 * `isExpired`/`daysRemaining` — so it could say "Subscription Expired" for a
 * project `ReadOnlyBanner` was correctly showing as "still working, N days of
 * grace period left." Two banners on the same page, same subscription,
 * contradictory verdicts. Now reads the same `accessMode` store
 * `ReadOnlyBanner` reads (populated by `SubscriptionProvider`), and only ever
 * renders for `accessStatus === 'active'` — every other status (grace_period,
 * expired, suspended, cancelled, invalid_credentials, check_failed, ...) is
 * `ReadOnlyBanner`'s territory exclusively, so the two can't disagree.
 */
export default function SubscriptionBanner() {
  const router = useRouter();
  const pathname = usePathname();
  const access = useAccessMode();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  // Don't show banner on subscription page itself
  if (pathname === '/subscription') return null;

  // Only an early warning for a plan that is still genuinely active —
  // grace_period/expired/suspended/etc. are ReadOnlyBanner's job.
  if (access.accessStatus !== 'active') return null;

  const days = access.daysRemaining;
  if (days === null || days === undefined || days > 30) return null;

  const planName = access.planName || 'Current';
  const expiryLabel = access.expiryDate
    ? new Date(access.expiryDate).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : null;

  // Critical - 7 days or less
  if (days <= 7) {
    return (
      <div className="bg-orange-50 border-l-4 border-orange-500 px-4 py-3 mb-4 rounded-r-lg no-print">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <AlertTriangle className="w-5 h-5 text-orange-600 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-orange-900 text-sm">
                🚨 Only {days} {days === 1 ? 'day' : 'days'} left!
              </p>
              <p className="text-xs text-orange-700 mt-0.5">
                Your {planName} plan{expiryLabel ? ` expires on ${expiryLabel}` : ' is expiring soon'}.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => router.push('/subscription')}
              className="bg-orange-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-orange-700 flex items-center gap-1"
            >
              Renew Now <ArrowRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => setDismissed(true)}
              className="p-1 hover:bg-orange-100 rounded"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4 text-orange-600" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Expiring soon - 30 days or less
  return (
    <div className="bg-yellow-50 border-l-4 border-yellow-500 px-4 py-3 mb-4 rounded-r-lg no-print">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Clock className="w-5 h-5 text-yellow-600 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-yellow-900 text-sm">
              ⏰ Subscription Expiring Soon
            </p>
            <p className="text-xs text-yellow-700 mt-0.5">
              Your {planName} plan expires in {days} days{expiryLabel ? ` (${expiryLabel})` : ''}.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => router.push('/subscription')}
            className="bg-yellow-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-yellow-700 flex items-center gap-1"
          >
            View <ArrowRight className="w-3 h-3" />
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="p-1 hover:bg-yellow-100 rounded"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4 text-yellow-600" />
          </button>
        </div>
      </div>
    </div>
  );
}
