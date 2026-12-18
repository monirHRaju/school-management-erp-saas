'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import type {
  SubscriptionInfo,
  UsageInfo,
  SubscriptionPlan,
  SubscriptionPlanFeatures,
  SubscriptionOrder,
} from '@/types/superAdmin';
import {
  Check,
  X,
  Zap,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Receipt,
  Sparkles,
} from 'lucide-react';

const planColors: Record<string, { badge: string; ring: string; glow: string }> = {
  free:     { badge: 'bg-zinc-700/60 text-zinc-200',       ring: 'border-zinc-600/50',     glow: '' },
  standard: { badge: 'bg-indigo-500/20 text-indigo-400',   ring: 'border-indigo-500/40',   glow: 'shadow-indigo-500/10' },
  pro:      { badge: 'bg-violet-500/20 text-violet-400',   ring: 'border-violet-500/40',   glow: 'shadow-violet-500/10' },
};

const FEATURE_LABELS: { key: keyof SubscriptionPlanFeatures; label: string }[] = [
  { key: 'bulkFeeGeneration', label: 'Bulk Fee Generation' },
  { key: 'incomeExpenseTracking', label: 'Income / Expense Tracking' },
  { key: 'autoIncomeTracking', label: 'Auto Income on Fee Payment' },
  { key: 'customFeeCategories', label: 'Custom Fee/Expense Categories' },
  { key: 'examsAndResults', label: 'Exams, Grading & Results' },
  { key: 'homeworkModule', label: 'Homework Module' },
  { key: 'schoolNotices', label: 'School Notices' },
  { key: 'admitCardsAndIds', label: 'Admit Cards & Student IDs' },
  { key: 'multipleRoles', label: 'Multiple Roles (Teacher / Accountant)' },
  { key: 'guardianAccess', label: 'Guardian Portal Access' },
  { key: 'smsNotifications', label: 'SMS Notifications' },
  { key: 'autoSmsAlerts', label: 'Automated SMS Alerts' },
  { key: 'exportReports', label: 'Export Reports' },
  { key: 'bulkStudentImport', label: 'Bulk CSV Student Import' },
  { key: 'customBranding', label: 'Custom Logo & Receipt Footer' },
  { key: 'customStudentId', label: 'Custom Student IDs' },
  { key: 'website', label: 'School Website (Subdomain)' },
];

function UsageBar({
  label,
  used,
  max,
  unlimited,
  overridden,
}: {
  label: string;
  used: number;
  max: number;
  unlimited: boolean;
  overridden?: boolean;
}) {
  const pct = unlimited || max <= 0 ? 0 : Math.min(100, (used / max) * 100);
  const isWarning = !unlimited && max > 0 && pct >= 80;
  const isDanger = !unlimited && (max === 0 ? used > 0 : pct >= 100);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground flex items-center gap-1.5">
          {label}
          {overridden && (
            <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-400">
              Custom
            </span>
          )}
        </span>
        <span className={`font-medium ${isDanger ? 'text-red-500' : isWarning ? 'text-amber-500' : 'text-foreground'}`}>
          {used} / {unlimited ? '∞' : max}
        </span>
      </div>
      {!unlimited ? (
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              isDanger ? 'bg-red-500' : isWarning ? 'bg-amber-500' : 'bg-indigo-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <div className="h-2 bg-indigo-500/20 rounded-full">
          <div className="h-full w-full bg-gradient-to-r from-indigo-500/60 to-violet-500/60 rounded-full" />
        </div>
      )}
    </div>
  );
}

export default function SubscriptionPage() {
  const t = useTranslations('subscription');
  const { token, refreshEntitlements } = useAuth();
  const [subInfo, setSubInfo] = useState<SubscriptionInfo | null>(null);
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [allPlans, setAllPlans] = useState<SubscriptionPlan[]>([]);
  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  // Upgrade / Renewal Order Modal
  const [orderPlan, setOrderPlan] = useState<SubscriptionPlan | null>(null);
  const [orderDuration, setOrderDuration] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'bank'>('bkash');
  const [senderLast4, setSenderLast4] = useState('');
  const [trxId, setTrxId] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [subRes, usageRes, plansRes, ordersRes] = await Promise.all([
        apiRequest<{ success: boolean; data: SubscriptionInfo }>('/api/subscription/plan', { token }),
        apiRequest<{ success: boolean; data: UsageInfo }>('/api/subscription/usage', { token }),
        apiRequest<{ success: boolean; data: SubscriptionPlan[] }>('/api/subscription/plans', { token }),
        apiRequest<{ success: boolean; data: SubscriptionOrder[] }>('/api/subscription/orders?limit=15', { token }).catch(
          () => ({ success: false, data: [] as SubscriptionOrder[] })
        ),
      ]);
      if (subRes.success) setSubInfo(subRes.data);
      if (usageRes.success) setUsage(usageRes.data);
      if (plansRes.success) setAllPlans(plansRes.data ?? []);
      if (ordersRes.success) setOrders(ordersRes.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openOrderModal = (plan: SubscriptionPlan) => {
    setOrderPlan(plan);
    setOrderDuration(billingCycle === 'yearly' ? '12' : '1');
    setSenderLast4('');
    setTrxId('');
    setOrderNote('');
  };

  const computedOrderAmount = (() => {
    if (!orderPlan) return 0;
    const monthly = orderPlan.pricing?.monthly ?? orderPlan.price ?? 0;
    const yearly = orderPlan.pricing?.yearly ?? monthly * 10;
    if (billingCycle === 'yearly') return yearly;
    return monthly * Math.max(1, parseInt(orderDuration, 10) || 1);
  })();

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !orderPlan) return;
    setSubmittingOrder(true);
    try {
      await apiRequest('/api/subscription/orders', {
        method: 'POST',
        body: JSON.stringify({
          plan_slug: orderPlan.slug,
          billing_cycle: billingCycle,
          duration_months: billingCycle === 'yearly' ? 12 : Number(orderDuration) || 1,
          payment_method: paymentMethod,
          sender_last4: senderLast4.trim(),
          manual_trxid: trxId.trim(),
          note: orderNote.trim(),
        }),
        token,
      });
      toast.success('Payment request submitted! It will be activated once verified by Super Admin.');
      setOrderPlan(null);
      await fetchAll();
      await refreshEntitlements();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit order');
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const plan = subInfo?.plan;
  const slug = subInfo?.plan_slug || 'free';
  const colors = planColors[slug] || planColors.free;
  const expiry = subInfo?.subscription_expiry;
  const status = subInfo?.status || 'active';
  const isExpired = Boolean(subInfo?.isExpired);
  const isInGrace = Boolean(subInfo?.isInGracePeriod);
  const isReadOnly = Boolean(subInfo?.isReadOnly);
  const daysLeft = subInfo?.daysLeft ?? null;
  const effectiveFeatures = subInfo?.effective_features || plan?.features;
  const overriddenFeatures = new Set(subInfo?.overridden_features || []);
  const overriddenLimits = new Set(subInfo?.overridden_limits || []);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-foreground">{t('title')}</h2>
        <p className="text-sm text-muted-foreground mt-0.5">{t('subtitle')}</p>
      </div>

      {/* Current Plan Card */}
      <div className={`bg-card border-2 ${colors.ring} rounded-2xl p-6 shadow-lg ${colors.glow}`}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${colors.badge}`}>{slug}</span>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${
                  status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : status === 'trial'
                      ? 'bg-sky-500/15 text-sky-500'
                      : status === 'grace_period'
                        ? 'bg-amber-500/15 text-amber-500'
                        : 'bg-red-500/15 text-red-500'
                }`}
              >
                {status.replace('_', ' ')}
              </span>
            </div>
            <h3 className="text-2xl font-extrabold text-foreground mt-2">{plan?.name || t('freePlan')}</h3>
            {plan && (
              <p className="text-3xl font-black text-foreground mt-1">
                ৳{(plan.pricing?.monthly ?? plan.price).toLocaleString()}
                <span className="text-base font-normal text-muted-foreground">{t('perMonth')}</span>
              </p>
            )}
          </div>

          <div className="text-sm text-muted-foreground space-y-1 sm:text-right">
            {expiry ? (
              <p className={daysLeft !== null && daysLeft <= 7 ? 'text-amber-500 font-medium' : ''}>
                {isReadOnly
                  ? t('expiredLabel')
                  : isInGrace
                    ? `Grace period: ${subInfo?.graceDaysLeft ?? 1} day(s) left`
                    : t('daysRemaining', { n: daysLeft ?? 0 })}
              </p>
            ) : (
              <p>{t('noExpirySet')}</p>
            )}
            {expiry && (
              <p className="text-xs">
                {new Date(expiry).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            )}
            {plan && (plan.pricing?.monthly ?? plan.price) > 0 && (
              <button
                onClick={() => openOrderModal(plan)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" /> Renew Current Plan
              </button>
            )}
          </div>
        </div>

        {/* Status warnings */}
        {daysLeft !== null && daysLeft <= 7 && !isExpired && (
          <div className="mt-4 flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-600 dark:text-amber-300">{t('expiringSoon')}</p>
          </div>
        )}
        {isInGrace && (
          <div className="mt-4 flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
            <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-600 dark:text-amber-300">
              Your subscription expired. You have {subInfo?.graceDaysLeft ?? 1} day(s) in grace period before read-only mode.
            </p>
          </div>
        )}
        {isReadOnly && (
          <div className="mt-4 flex items-start gap-2 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <p className="text-sm text-red-600 dark:text-red-300">{t('expired')}</p>
          </div>
        )}
      </div>

      {/* Live Usage vs Quotas */}
      {usage && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h3 className="font-semibold text-foreground">{t('currentUsage')}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <UsageBar
              label={t('students')}
              used={usage.students.used}
              max={usage.students.max}
              unlimited={usage.students.unlimited}
              overridden={overriddenLimits.has('maxStudents')}
            />
            <UsageBar
              label={t('staffAccounts')}
              used={(usage.staff ?? usage.admins).used}
              max={(usage.staff ?? usage.admins).max}
              unlimited={(usage.staff ?? usage.admins).unlimited}
              overridden={overriddenLimits.has('maxStaff')}
            />
            {usage.teachers && (
              <UsageBar
                label="Teacher Accounts"
                used={usage.teachers.used}
                max={usage.teachers.max}
                unlimited={usage.teachers.unlimited}
                overridden={overriddenLimits.has('maxTeachers')}
              />
            )}
            {usage.guardians && (
              <UsageBar
                label="Guardian Accounts"
                used={usage.guardians.used}
                max={usage.guardians.max}
                unlimited={usage.guardians.unlimited}
                overridden={overriddenLimits.has('maxGuardians')}
              />
            )}
            {usage.classes && (
              <UsageBar
                label="Academic Classes"
                used={usage.classes.used}
                max={usage.classes.max}
                unlimited={usage.classes.unlimited}
                overridden={overriddenLimits.has('maxClasses')}
              />
            )}
            {usage.exams && (
              <UsageBar
                label="Exams"
                used={usage.exams.used}
                max={usage.exams.max}
                unlimited={usage.exams.unlimited}
                overridden={overriddenLimits.has('maxExamsPerSession')}
              />
            )}
          </div>
        </div>
      )}

      {/* Effective Features */}
      {effectiveFeatures && (
        <div className="bg-card border border-border rounded-2xl p-5">
          <h3 className="font-semibold text-foreground mb-4">{t('planFeatures')}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {FEATURE_LABELS.map(({ key, label }) => {
              const enabled = Boolean(effectiveFeatures[key]);
              const isOverridden = overriddenFeatures.has(key);
              return (
                <div
                  key={key}
                  className={`flex items-center gap-2 text-sm ${enabled ? 'text-foreground' : 'text-muted-foreground'}`}
                >
                  {enabled ? (
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <X className="w-4 h-4 shrink-0 text-muted-foreground/40" />
                  )}
                  <span className="truncate">{label}</span>
                  {isOverridden && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-400">
                      Custom
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Upgrade Plans Catalog */}
      {allPlans.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Zap className="w-4 h-4 text-indigo-400" /> {t('upgradeYourPlan')}
            </h3>
            <div className="inline-flex rounded-xl border border-border bg-muted p-1 text-xs">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  billingCycle === 'monthly' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                  billingCycle === 'yearly' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground'
                }`}
              >
                Yearly (Save ~17%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {allPlans.map((p) => {
              const isCurrent = p.slug === slug;
              const c = planColors[p.slug] || planColors.free;
              const monthly = p.pricing?.monthly ?? p.price ?? 0;
              const yearly = p.pricing?.yearly ?? monthly * 10;
              const displayPrice = billingCycle === 'yearly' ? yearly : monthly;
              const maxStudents = p.limits?.maxStudents ?? p.maxStudents;
              const maxStaff = p.limits?.maxStaff ?? p.maxAdmins;

              return (
                <div
                  key={p._id}
                  className={`relative bg-card border rounded-2xl p-5 flex flex-col gap-3 transition-all ${
                    isCurrent
                      ? `border-2 ${c.ring}`
                      : p.mostPopular
                        ? 'border-amber-500/50 hover:border-amber-400/70'
                        : 'border-border hover:border-primary/50'
                  }`}
                >
                  {p.mostPopular && !isCurrent && (
                    <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-amber-500 rounded-full text-[10px] font-bold text-black tracking-wide uppercase whitespace-nowrap">
                      {t('mostPopular')}
                    </div>
                  )}
                  {isCurrent && (
                    <span className="absolute top-3 right-3 text-[10px] font-bold uppercase tracking-wide text-indigo-400 bg-indigo-500/15 px-2 py-0.5 rounded-full">
                      {t('current')}
                    </span>
                  )}
                  <div>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${c.badge}`}>{p.slug}</span>
                    <h4 className="text-base font-bold text-foreground mt-2">{p.name}</h4>
                    <p className="text-2xl font-extrabold text-foreground mt-0.5">
                      ৳{displayPrice.toLocaleString()}
                      <span className="text-xs font-normal text-muted-foreground">
                        {billingCycle === 'yearly' ? '/yr' : t('perMonthShort')}
                      </span>
                    </p>
                    {(p.monthlyBonusSms ?? 0) > 0 && (
                      <p className="text-[11px] text-emerald-500 mt-0.5">+{p.monthlyBonusSms} bonus SMS / month</p>
                    )}
                  </div>
                  <ul className="space-y-1 flex-1">
                    <li className="text-xs text-muted-foreground">
                      {maxStudents === -1 ? t('unlimitedStudents') : t('upToStudents', { n: maxStudents })}
                    </li>
                    <li className="text-xs text-muted-foreground">
                      {maxStaff === -1 ? t('unlimitedAdmins') : t('upToAdmins', { n: maxStaff })}
                    </li>
                    {FEATURE_LABELS.filter((f) => p.features?.[f.key]).slice(0, 5).map((f) => (
                      <li key={f.key} className="text-xs text-muted-foreground flex items-center gap-1">
                        <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                        {f.label}
                      </li>
                    ))}
                  </ul>
                  {displayPrice > 0 && (
                    <button
                      type="button"
                      onClick={() => openOrderModal(p)}
                      className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors mt-1"
                    >
                      {isCurrent ? 'Renew Plan' : `Upgrade to ${p.name}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Billing & Order History */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Receipt className="w-4 h-4 text-muted-foreground" />
          <h3 className="font-semibold text-foreground">Billing &amp; Upgrade Requests</h3>
        </div>
        {orders.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No upgrade or renewal requests submitted yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <th className="text-left px-4 py-2.5 font-medium">Date</th>
                  <th className="text-left px-4 py-2.5 font-medium">Plan</th>
                  <th className="text-right px-4 py-2.5 font-medium">Amount</th>
                  <th className="text-left px-4 py-2.5 font-medium">Payment</th>
                  <th className="text-left px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(o.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="font-semibold text-foreground capitalize">{o.plan_name || o.requested_plan_slug}</span>
                      <span className="text-muted-foreground ml-1">({o.duration_months} mo)</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-foreground">৳{o.amount.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      <span className="uppercase">{o.payment_method}</span>
                      {o.manual_trxid && <span className="ml-1.5 font-mono">TrxID: {o.manual_trxid}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      {o.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-500">
                          <CheckCircle2 className="w-3 h-3" /> Approved
                        </span>
                      ) : o.status === 'rejected' ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-medium text-red-500">
                            <XCircle className="w-3 h-3" /> Rejected
                          </span>
                          {o.reject_reason && <p className="text-[11px] text-red-400 mt-0.5">{o.reject_reason}</p>}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-500">
                          <Clock className="w-3 h-3" /> Pending Review
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upgrade / Renewal Order Modal */}
      {orderPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {orderPlan.slug === slug ? 'Renew' : 'Upgrade to'} {orderPlan.name}
                </h3>
                <p className="text-xs text-muted-foreground capitalize">
                  {billingCycle} billing · Manual payment verification
                </p>
              </div>
              <button onClick={() => setOrderPlan(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-3.5">
              {billingCycle === 'monthly' && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Duration</label>
                  <select
                    value={orderDuration}
                    onChange={(e) => setOrderDuration(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option value="1">1 Month</option>
                    <option value="3">3 Months</option>
                    <option value="6">6 Months</option>
                    <option value="12">12 Months</option>
                  </select>
                </div>
              )}

              <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/20 p-3 flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">Total Payable</span>
                <span className="text-lg font-extrabold text-indigo-500">৳{computedOrderAmount.toLocaleString()}</span>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'bkash' | 'nagad' | 'rocket' | 'bank')}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Sender Last 4 Digits *</label>
                  <input
                    required
                    maxLength={4}
                    pattern="\d{4}"
                    value={senderLast4}
                    onChange={(e) => setSenderLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 3378"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Transaction ID (TrxID) *</label>
                  <input
                    required
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="e.g. BKA9X21..."
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Note (optional)</label>
                <input
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Any reference or message for admin"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setOrderPlan(null)}
                  className="px-4 py-2 text-xs font-medium text-muted-foreground border border-border rounded-xl hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-xl"
                >
                  {submittingOrder ? 'Submitting…' : 'Submit Payment Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
