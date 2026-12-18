'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, Sparkles, X, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export interface GatePromptDetail {
  code: string;
  feature?: string;
  metric?: string;
  message: string;
}

const FEATURE_NAMES: Record<string, string> = {
  bulkFeeGeneration: 'Bulk Fee Generation',
  incomeExpenseTracking: 'Income & Expense Tracking',
  autoIncomeTracking: 'Auto Income Tracking',
  customFeeCategories: 'Custom Fee & Expense Categories',
  examsAndResults: 'Exams, Grading & Results',
  homeworkModule: 'Homework Management',
  schoolNotices: 'School Notices',
  admitCardsAndIds: 'Admit Cards & Student IDs',
  multipleRoles: 'Multiple Staff & Teacher Roles',
  guardianAccess: 'Guardian Portal',
  smsNotifications: 'SMS Notifications',
  autoSmsAlerts: 'Automated SMS Alerts',
  exportReports: 'Report Exports',
  bulkStudentImport: 'Bulk CSV Student Import',
  customBranding: 'Custom Branding & Logo',
  customStudentId: 'Custom Student IDs',
  website: 'School Website',
};

export function UpgradePromptModal({
  externalPrompt,
  onClearExternal,
}: {
  externalPrompt?: GatePromptDetail | null;
  onClearExternal?: () => void;
}) {
  const { user, entitlements } = useAuth();
  const [prompt, setPrompt] = useState<GatePromptDetail | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<GatePromptDetail>).detail;
      if (detail?.message) setPrompt(detail);
    };
    window.addEventListener('subscription:gate', handler);
    return () => window.removeEventListener('subscription:gate', handler);
  }, []);

  const active = externalPrompt || prompt;
  if (!active) return null;

  const close = () => {
    setPrompt(null);
    onClearExternal?.();
  };

  const isExpiredOrSuspended =
    active.code === 'SUBSCRIPTION_EXPIRED' || active.code === 'TENANT_SUSPENDED';
  const featureLabel = active.feature ? FEATURE_NAMES[active.feature] || active.feature : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isExpiredOrSuspended
                  ? 'bg-red-500/15 text-red-500'
                  : 'bg-indigo-500/15 text-indigo-500'
              }`}
            >
              {isExpiredOrSuspended ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                {active.code === 'QUOTA_EXCEEDED'
                  ? 'Plan Limit Reached'
                  : active.code === 'SUBSCRIPTION_EXPIRED'
                    ? 'Subscription Expired'
                    : active.code === 'TENANT_SUSPENDED'
                      ? 'Account Suspended'
                      : featureLabel || 'Upgrade Required'}
              </h3>
              {entitlements?.plan_name && (
                <p className="text-xs text-muted-foreground">
                  Current plan: <span className="capitalize font-medium">{entitlements.plan_name}</span>
                </p>
              )}
            </div>
          </div>
          <button
            onClick={close}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed">{active.message}</p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <button
            onClick={close}
            className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted"
          >
            Close
          </button>
          {user?.role === 'admin' ? (
            <Link
              href="/dashboard/subscription"
              onClick={close}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isExpiredOrSuspended ? 'Renew Subscription' : 'Upgrade Plan'}
            </Link>
          ) : (
            <span className="text-xs text-muted-foreground">Ask your school admin to upgrade</span>
          )}
        </div>
      </div>
    </div>
  );
}
