'use client';

import Link from 'next/link';
import { AlertTriangle, ShieldAlert, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function SubscriptionStatusBanner() {
  const { entitlements, user } = useAuth();
  if (!entitlements) return null;

  const isAdmin = user?.role === 'admin';

  if (entitlements.isSuspended) {
    return (
      <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-500" />
          <span>
            <strong>Account Suspended:</strong>{' '}
            {entitlements.suspensionReason || 'Your school subscription has been suspended. Please contact support.'}
          </span>
        </div>
      </div>
    );
  }

  if (entitlements.isReadOnly) {
    return (
      <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
          <span>
            <strong>Subscription Expired (Read-Only Mode):</strong>{' '}
            You can view existing data, but creating or editing records is paused until renewal.
          </span>
        </div>
        {isAdmin && (
          <Link
            href="/dashboard/subscription"
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
          >
            Renew Now <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    );
  }

  if (entitlements.isInGracePeriod) {
    return (
      <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            <strong>Grace Period Active:</strong>{' '}
            Your subscription has expired. {entitlements.graceDaysLeft ?? 1} day(s) left before read-only mode.
          </span>
        </div>
        {isAdmin && (
          <Link
            href="/dashboard/subscription"
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500 transition-colors"
          >
            Renew Plan <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    );
  }

  if (entitlements.daysLeft !== null && entitlements.daysLeft <= 7) {
    return (
      <div className="border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>
            {entitlements.status === 'trial' ? 'Trial ends' : 'Subscription renews'} in{' '}
            <strong>{entitlements.daysLeft} day(s)</strong>.
          </span>
        </div>
        {isAdmin && (
          <Link
            href="/dashboard/subscription"
            className="font-semibold text-amber-700 dark:text-amber-300 underline hover:no-underline"
          >
            Manage subscription
          </Link>
        )}
      </div>
    );
  }

  return null;
}
