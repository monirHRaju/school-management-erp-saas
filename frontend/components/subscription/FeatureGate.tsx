'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { SubscriptionPlanFeatures } from '@/types/superAdmin';

interface FeatureGateProps {
  feature: keyof SubscriptionPlanFeatures;
  title?: string;
  description?: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function FeatureGate({
  feature,
  title = 'Upgrade Required',
  description = 'This module is not included in your current subscription plan.',
  fallback,
  children,
}: FeatureGateProps) {
  const { hasFeature, user, entitlements } = useAuth();

  if (hasFeature(feature)) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  return (
    <div className="mx-auto max-w-lg my-10 rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-4">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
        <Lock className="h-6 w-6" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
        {entitlements?.plan_name && (
          <p className="text-xs text-muted-foreground">
            Current plan: <span className="font-medium capitalize text-foreground">{entitlements.plan_name}</span>
          </p>
        )}
      </div>
      {user?.role === 'admin' ? (
        <Link
          href="/dashboard/subscription"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
        >
          <Sparkles className="h-4 w-4" />
          View Upgrade Plans
        </Link>
      ) : (
        <p className="text-xs text-muted-foreground">
          Please contact your school administrator to upgrade the subscription plan.
        </p>
      )}
    </div>
  );
}
