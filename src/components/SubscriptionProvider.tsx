'use client';

import { useEffect } from 'react';
import { setAccessState, type AccessState } from '@/lib/accessMode';
import { setMaintenanceModeState } from '@/lib/maintenanceMode';
import { subscriptionStatusService } from '@/lib/subscriptionHttp';
import subscriptionApi from '@/lib/subscriptionApi';

// Re-check periodically so a renewal made in another tab, the plan simply
// running out while the app is open, or an admin-side change on SolvSutra's
// end (suspend/reactivate/edit) takes effect without a manual reload. Kept
// short — this is a lightweight check, and a stale "suspended" banner after
// an admin has already reactivated the account is a worse failure mode than
// one extra request a minute.
const POLL_MS = 60 * 1000;

/**
 * Resolves whether this installation may still write data, and publishes the
 * answer to `lib/accessMode` for the rest of the app.
 *
 * Primary source is our OWN backend (`/api/subscription-status`), because that
 * is the same answer the backend enforces — UI and API can't disagree.
 * If the backend has no SolvSutra credentials configured, we fall back to the
 * browser-side key stored on the subscription page, so the lock still works
 * for installs that were only configured in the UI.
 */
export default function SubscriptionProvider() {
  useEffect(() => {
    let cancelled = false;

    const publish = (state: AccessState) => {
      if (!cancelled) setAccessState(state);
    };

    const check = async ({ force = false } = {}) => {
      // --- 1. ask our own backend ---
      try {
        const json = await subscriptionStatusService.get(force);
        {
          const d = json?.data;
          // `check_failed` means OUR backend couldn't reach SolvSutra (e.g. a
          // deployed backend whose SOLVSUTRA_API_URL points at something it
          // can't route to) — it is not a real verdict, just "we don't know."
          // Publishing it as-is used to short-circuit here and skip the
          // browser-direct fallback below entirely, even when THIS browser
          // could reach SolvSutra fine — the subscription page's own fetch
          // proved that by showing real plan data while this banner still
          // said "could not contact SolvSutra." Only a genuine, conclusive
          // answer should return early; an inconclusive one falls through.
          if (d && d.accessStatus !== 'not_configured' && d.accessStatus !== 'check_failed') {
            publish({
              allowed: d.allowed !== false,
              accessStatus: d.accessStatus,
              reason: d.reason,
              planName: d.planName,
              status: d.status,
              expiryDate: d.expiryDate,
              gracePeriodEndDate: d.gracePeriodEndDate,
              daysRemaining: d.daysRemaining,
              projectName: d.projectName,
            });
            return;
          }
        }
      } catch {
        // fall through to the browser-side check
      }

      // --- 2. fall back to the API key saved in this browser ---
      if (!(await subscriptionApi.hasConfig())) {
        publish({ allowed: true, accessStatus: 'not_configured' });
        return;
      }

      try {
        const res = await subscriptionApi.getMySubscription();
        const s = res.subscription;
        if (!s) {
          publish({ allowed: true, accessStatus: 'unknown' });
          return;
        }
        publish({
          allowed: s.allowed !== false,
          accessStatus: (s.accessStatus as AccessState['accessStatus']) || 'unknown',
          reason: s.reason,
          planName: s.plan?.name ?? null,
          status: s.status,
          expiryDate: s.expiryDate,
          gracePeriodEndDate: s.gracePeriodEndDate,
          daysRemaining: s.daysRemaining,
        });
      } catch {
        // Never lock the app because a check failed.
        publish({ allowed: true, accessStatus: 'check_failed' });
      }
    };

    // Maintenance has no write-lock or local-backend proxy to go through —
    // it's purely informational (header/sidebar countdown, the banner) — so
    // this talks to SolvSutra directly, same as MaintenanceBanner does.
    const checkMaintenance = async () => {
      if (!(await subscriptionApi.hasConfig())) {
        if (!cancelled) setMaintenanceModeState({ loading: false, hasPlan: false });
        return;
      }
      try {
        // Both in one place: MaintenanceBanner used to fetch the `show` verdict
        // itself, which meant two independent pollers that could disagree.
        const [detail, prompt] = await Promise.all([
          subscriptionApi.getMyMaintenance(),
          subscriptionApi.getMaintenanceStatus().catch(() => null),
        ]);
        const m = detail.maintenanceSubscription;
        if (cancelled) return;
        setMaintenanceModeState({
          loading: false,
          hasPlan: Boolean(m),
          planName: m?.plan.name ?? null,
          isFree: m?.plan.isFree ?? false,
          daysRemaining: m?.daysRemaining ?? null,
          isExpired: m?.isExpired ?? false,
          showPrompt: Boolean(prompt?.show),
        });
      } catch {
        if (!cancelled) setMaintenanceModeState({ loading: false, hasPlan: false });
      }
    };

    // Force on the initial check — a fresh app load/reload should always show
    // the truth immediately, not whatever the backend's verdict cache (up to
    // CACHE_MS old) happened to have from before an admin-side change.
    check({ force: true });
    checkMaintenance();
    const timer = setInterval(() => {
      check();
      checkMaintenance();
    }, POLL_MS);

    // A renewal completed in the subscription page dispatches this.
    const onRenewed = () => {
      check({ force: true });
      checkMaintenance();
    };
    window.addEventListener('subscription:refresh', onRenewed);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('subscription:refresh', onRenewed);
    };
  }, []);

  return null;
}
