'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, AlertTriangle, ArrowRight } from 'lucide-react';
import { useAccessMode } from '@/hooks/useAccessMode';

/**
 * Persistent strip explaining why the app is locked, or warning that it is
 * about to be. Unlike `SubscriptionBanner` this one cannot be dismissed —
 * while the app is read-only the user needs to keep seeing why.
 */
export default function ReadOnlyBanner() {
  const access = useAccessMode();

  const fmt = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString('en-GB') : '—';

  // --- locked ---
  if (access.readOnly) {
    const label =
      access.accessStatus === 'suspended'
        ? 'Subscription suspended'
        : access.accessStatus === 'cancelled'
        ? 'Subscription cancelled'
        : 'Subscription expired';

    return (
      <div className="bg-red-600 text-white px-4 py-3 mb-4 rounded-xl shadow-sm no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Lock className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-sm">{label} — read-only</p>
              <p className="text-xs text-red-100 mt-0.5">
                Adding, changing and deleting are switched off. Renewing the plan turns them back on straight away.
                {access.expiryDate ? ` (expired ${fmt(access.expiryDate)})` : ''}
              </p>
            </div>
          </div>
          <Link
            href="/subscription"
            className="bg-white text-red-700 px-4 py-2 rounded-lg text-xs font-bold hover:bg-red-50 flex items-center gap-1.5 shrink-0"
          >
            Renew <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  // --- expired but still inside the grace period: work continues ---
  if (access.accessStatus === 'grace_period') {
    const graceLeft =
      access.gracePeriodEndDate
        ? Math.ceil(
            (new Date(access.gracePeriodEndDate).getTime() - Date.now()) / 86400000
          )
        : null;

    return (
      <div className="bg-amber-50 border-l-4 border-amber-500 px-4 py-3 mb-4 rounded-r-lg no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold text-amber-900 text-sm">
                Plan expired — grace period running
              </p>
              <p className="text-xs text-amber-700 mt-0.5">
                {graceLeft !== null && graceLeft >= 0
                  ? `${graceLeft} day(s) left before the app becomes read-only.`
                  : 'The app becomes read-only shortly.'}
              </p>
            </div>
          </div>
          <Link
            href="/subscription"
            className="bg-amber-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-amber-700 flex items-center gap-1 shrink-0"
          >
            Renew <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    );
  }

  /*
    `invalid_credentials` and `check_failed` deliberately render nothing.

    Neither says anything about the customer's plan — they mean this app could not ASK, which
    on an install that has not been connected yet is simply the normal state. Showing a
    prominent strip for it alarmed people about an app that was working, and on the
    Subscription screen its "fix" button pointed at the page they were already on. The
    Subscription screen reports a genuinely broken connection; it is the one that can act on it.
  */

  return null;
}
