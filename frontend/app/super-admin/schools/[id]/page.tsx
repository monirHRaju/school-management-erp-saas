'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { useSuperAdmin } from '@/context/SuperAdminContext';
import { apiRequest } from '@/lib/api';
import type {
  SchoolDetail,
  SchoolUser,
  SubscriptionPlan,
  SubscriptionPlanFeatures,
  SubscriptionLogEntry,
  SubscriptionStatus,
} from '@/types/superAdmin';
import { Users, BookOpen, Calendar, ChevronLeft, ShieldAlert, History, Sliders, Globe, ExternalLink } from 'lucide-react';

const planColors: Record<string, string> = {
  free:     'bg-zinc-700/50 text-zinc-300',
  standard: 'bg-indigo-500/15 text-indigo-300',
  pro:      'bg-violet-500/15 text-violet-300',
};

const statusColors: Record<string, string> = {
  active:       'bg-emerald-500/15 text-emerald-300',
  trial:        'bg-sky-500/15 text-sky-300',
  grace_period: 'bg-amber-500/15 text-amber-300',
  expired:      'bg-red-500/15 text-red-300',
  suspended:    'bg-red-600/25 text-red-300',
};

const FEATURE_LIST: { key: keyof SubscriptionPlanFeatures; label: string }[] = [
  { key: 'bulkFeeGeneration', label: 'Bulk Fee Generation' },
  { key: 'incomeExpenseTracking', label: 'Income / Expense Tracking' },
  { key: 'autoIncomeTracking', label: 'Auto Income on Payment' },
  { key: 'customFeeCategories', label: 'Custom Fee Categories' },
  { key: 'examsAndResults', label: 'Exams & Results' },
  { key: 'homeworkModule', label: 'Homework Module' },
  { key: 'schoolNotices', label: 'School Notices' },
  { key: 'admitCardsAndIds', label: 'Admit Cards & IDs' },
  { key: 'multipleRoles', label: 'Multiple Roles' },
  { key: 'guardianAccess', label: 'Guardian Portal' },
  { key: 'smsNotifications', label: 'SMS Notifications' },
  { key: 'autoSmsAlerts', label: 'Auto-SMS Alerts' },
  { key: 'exportReports', label: 'Export Reports' },
  { key: 'bulkStudentImport', label: 'Bulk CSV Import' },
  { key: 'customBranding', label: 'Custom Branding' },
  { key: 'customStudentId', label: 'Custom Student ID' },
  { key: 'website', label: 'School Website' },
];

type TriState = 'inherit' | 'on' | 'off';

export default function SchoolDetailPage() {
  const { token, isAuthenticated, loading } = useSuperAdmin();
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [detail, setDetail] = useState<SchoolDetail | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [logs, setLogs] = useState<SubscriptionLogEntry[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState('');

  // School settings form
  const [infoForm, setInfoForm] = useState({ name: '', contact: '' });
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');

  // Plan form
  const [planForm, setPlanForm] = useState({
    plan_slug: '',
    billing_cycle: 'monthly',
    subscription_expiry: '',
  });
  const [savingPlan, setSavingPlan] = useState(false);
  const [planMsg, setPlanMsg] = useState('');

  // Lifecycle / Status form
  const [statusForm, setStatusForm] = useState<{
    subscription_status: SubscriptionStatus;
    suspension_reason: string;
    grace_period_ends_at: string;
  }>({
    subscription_status: 'active',
    suspension_reason: '',
    grace_period_ends_at: '',
  });
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Expanded Custom limits form
  const [limitsForm, setLimitsForm] = useState({
    maxStudents: '',
    maxStaff: '',
    maxTeachers: '',
    maxGuardians: '',
    maxClasses: '',
    maxExamsPerSession: '',
    maxBulkImportRows: '',
    maxMonthlySmsSends: '',
  });
  const [savingLimits, setSavingLimits] = useState(false);
  const [limitsMsg, setLimitsMsg] = useState('');

  // Per-tenant feature overrides (tri-state)
  const [featureOverrides, setFeatureOverrides] = useState<Record<string, TriState>>({});
  const [savingFeatures, setSavingFeatures] = useState(false);
  const [featuresMsg, setFeaturesMsg] = useState('');
  const [togglingWebsite, setTogglingWebsite] = useState(false);
  const [websiteMsg, setWebsiteMsg] = useState('');

  // Reset password
  const [resetUser, setResetUser] = useState<SchoolUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState('');
  const [resetError, setResetError] = useState('');

  // Delete school
  const [showDelete, setShowDelete] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) router.push('/super-admin/login');
  }, [loading, isAuthenticated, router]);

  const fetchPlans = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; data: SubscriptionPlan[] }>(
        '/api/super-admin/plans',
        { token }
      );
      if (res.success) setPlans(res.data ?? []);
    } catch { /* ignore */ }
  }, [token]);

  const fetchLogs = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; data: SubscriptionLogEntry[] }>(
        `/api/super-admin/schools/${id}/logs?limit=25`,
        { token }
      );
      if (res.success) setLogs(res.data ?? []);
    } catch { /* ignore */ }
  }, [token, id]);

  const fetchDetail = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    setError('');
    try {
      const res = await apiRequest<{ success: boolean; data: SchoolDetail }>(
        `/api/super-admin/schools/${id}`,
        { token }
      );
      if (res.success) {
        const s = res.data.school;
        setDetail(res.data);
        setInfoForm({ name: s.name, contact: s.contact || '' });
        setPlanForm({
          plan_slug: s.plan_slug || 'free',
          billing_cycle: s.billing_cycle || 'monthly',
          subscription_expiry: s.subscription_expiry
            ? new Date(s.subscription_expiry).toISOString().split('T')[0]
            : '',
        });
        setStatusForm({
          subscription_status: (s.subscription_status || 'active') as SubscriptionStatus,
          suspension_reason: s.suspension_reason || '',
          grace_period_ends_at: s.grace_period_ends_at
            ? new Date(s.grace_period_ends_at).toISOString().split('T')[0]
            : '',
        });
        const cl = s.custom_limits;
        const staffCustom = cl?.maxStaff != null ? cl.maxStaff : cl?.maxAdmins;
        setLimitsForm({
          maxStudents:        cl?.maxStudents        != null ? String(cl.maxStudents)        : '',
          maxStaff:           staffCustom            != null ? String(staffCustom)           : '',
          maxTeachers:        cl?.maxTeachers        != null ? String(cl.maxTeachers)        : '',
          maxGuardians:       cl?.maxGuardians       != null ? String(cl.maxGuardians)       : '',
          maxClasses:         cl?.maxClasses         != null ? String(cl.maxClasses)         : '',
          maxExamsPerSession: cl?.maxExamsPerSession != null ? String(cl.maxExamsPerSession) : '',
          maxBulkImportRows:  cl?.maxBulkImportRows  != null ? String(cl.maxBulkImportRows)  : '',
          maxMonthlySmsSends: cl?.maxMonthlySmsSends != null ? String(cl.maxMonthlySmsSends) : '',
        });

        const cf = res.data.entitlements?.custom_features || s.custom_features || {};
        const nextTri: Record<string, TriState> = {};
        for (const { key } of FEATURE_LIST) {
          if (Object.prototype.hasOwnProperty.call(cf, key)) {
            nextTri[key] = cf[key] ? 'on' : 'off';
          } else {
            nextTri[key] = 'inherit';
          }
        }
        setFeatureOverrides(nextTri);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load school');
    } finally {
      setLoadingData(false);
    }
  }, [token, id]);

  useEffect(() => {
    if (isAuthenticated && token) {
      fetchDetail();
      fetchPlans();
      fetchLogs();
    }
  }, [isAuthenticated, token, fetchDetail, fetchPlans, fetchLogs]);

  async function handleSaveInfo(e: React.FormEvent) {
    e.preventDefault();
    setSavingInfo(true); setInfoMsg('');
    try {
      await apiRequest(`/api/super-admin/schools/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: infoForm.name, contact: infoForm.contact }),
        token: token!,
      });
      setInfoMsg('Saved');
      fetchDetail();
    } catch (err) {
      setInfoMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingInfo(false);
      setTimeout(() => setInfoMsg(''), 3000);
    }
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setSavingPlan(true); setPlanMsg('');
    try {
      await apiRequest(`/api/super-admin/schools/${id}/plan`, {
        method: 'PUT',
        body: JSON.stringify({
          plan_slug: planForm.plan_slug,
          billing_cycle: planForm.billing_cycle,
          subscription_expiry: planForm.subscription_expiry || null,
        }),
        token: token!,
      });
      setPlanMsg('Plan updated');
      fetchDetail();
      fetchLogs();
    } catch (err) {
      setPlanMsg(err instanceof Error ? err.message : 'Failed to update plan');
    } finally {
      setSavingPlan(false);
      setTimeout(() => setPlanMsg(''), 3000);
    }
  }

  async function handleSaveStatus(e: React.FormEvent) {
    e.preventDefault();
    setSavingStatus(true); setStatusMsg('');
    try {
      await apiRequest(`/api/super-admin/schools/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          subscription_status: statusForm.subscription_status,
          suspension_reason: statusForm.suspension_reason,
          grace_period_ends_at: statusForm.grace_period_ends_at || null,
        }),
        token: token!,
      });
      setStatusMsg('Status updated');
      fetchDetail();
      fetchLogs();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setSavingStatus(false);
      setTimeout(() => setStatusMsg(''), 3000);
    }
  }

  async function handleExtendTrial(days: number) {
    setSavingStatus(true); setStatusMsg('');
    try {
      await apiRequest(`/api/super-admin/schools/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ extend_trial_days: days, note: `Extended trial by ${days} days` }),
        token: token!,
      });
      setStatusMsg(`Trial extended +${days}d`);
      fetchDetail();
      fetchLogs();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed');
    } finally {
      setSavingStatus(false);
      setTimeout(() => setStatusMsg(''), 3000);
    }
  }

  async function handleSaveLimits(e: React.FormEvent) {
    e.preventDefault();
    setSavingLimits(true); setLimitsMsg('');
    try {
      const payload: Record<string, number | null> = {};
      for (const [k, v] of Object.entries(limitsForm)) {
        payload[k] = v !== '' ? Number(v) : null;
      }
      await apiRequest(`/api/super-admin/schools/${id}/limits`, {
        method: 'PUT',
        body: JSON.stringify(payload),
        token: token!,
      });
      setLimitsMsg('Limits updated');
      fetchDetail();
      fetchLogs();
    } catch (err) {
      setLimitsMsg(err instanceof Error ? err.message : 'Failed to update limits');
    } finally {
      setSavingLimits(false);
      setTimeout(() => setLimitsMsg(''), 3000);
    }
  }

  async function handleSaveFeatures() {
    setSavingFeatures(true); setFeaturesMsg('');
    try {
      const payload: Record<string, boolean | null> = {};
      for (const [k, v] of Object.entries(featureOverrides)) {
        payload[k] = v === 'inherit' ? null : v === 'on';
      }
      await apiRequest(`/api/super-admin/schools/${id}/features`, {
        method: 'PUT',
        body: JSON.stringify({ features: payload }),
        token: token!,
      });
      setFeaturesMsg('Feature overrides saved');
      fetchDetail();
      fetchLogs();
    } catch (err) {
      setFeaturesMsg(err instanceof Error ? err.message : 'Failed to save features');
    } finally {
      setSavingFeatures(false);
      setTimeout(() => setFeaturesMsg(''), 3000);
    }
  }

  async function handleToggleWebsite(mode: 'on' | 'off' | 'inherit') {
    setTogglingWebsite(true); setWebsiteMsg('');
    try {
      const enabled = mode === 'inherit' ? null : mode === 'on';
      await apiRequest(`/api/super-admin/schools/${id}/website`, {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
        token: token!,
      });
      setWebsiteMsg(
        mode === 'on'
          ? 'Website & dashboard menu enabled'
          : mode === 'off'
            ? 'Website & dashboard menu disabled'
            : 'Website access set to inherit from plan'
      );
      fetchDetail();
      fetchLogs();
    } catch (err) {
      setWebsiteMsg(err instanceof Error ? err.message : 'Failed to update website status');
    } finally {
      setTogglingWebsite(false);
      setTimeout(() => setWebsiteMsg(''), 3500);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetUser) return;
    setResetting(true); setResetMsg(''); setResetError('');
    try {
      await apiRequest(`/api/super-admin/schools/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ userId: resetUser._id, newPassword }),
        token: token!,
      });
      setResetMsg(`Password reset for ${resetUser.name}`);
      setResetUser(null);
      setNewPassword('');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetting(false);
    }
  }

  async function handleDelete() {
    if (deleteConfirm !== detail?.school.slug) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/super-admin/schools/${id}`, {
        method: 'DELETE',
        token: token!,
      });
      router.push('/super-admin/schools');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setDeleting(false);
      setShowDelete(false);
    }
  }

  if (loading || loadingData) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  if (error && !detail) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <p className="text-red-400">{error}</p>
        <Link href="/super-admin/schools" className="text-indigo-400 hover:text-indigo-300 text-sm">← Back to schools</Link>
      </div>
    );
  }

  const school = detail?.school;
  const users = detail?.users || [];
  const ent = detail?.entitlements;
  const currentPlan = plans.find((p) => p.slug === school?.plan_slug);
  const effectiveStatus = ent?.status || school?.subscription_status || 'active';

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/super-admin/schools" className="inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-300">
          <ChevronLeft className="w-4 h-4" /> Schools
        </Link>
        <span className="text-zinc-700">/</span>
        <span className="text-sm text-zinc-300 font-medium">{school?.name}</span>
        <span className={`ml-1 text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${planColors[school?.plan_slug || 'free'] || planColors.free}`}>
          {school?.plan_slug || 'free'}
        </span>
        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${statusColors[effectiveStatus] || statusColors.active}`}>
          {effectiveStatus.replace('_', ' ')}
        </span>
      </div>

      {resetMsg && (
        <div className="rounded-xl bg-emerald-900/20 border border-emerald-800/60 px-4 py-3 text-emerald-400 text-sm">{resetMsg}</div>
      )}
      {error && (
        <div className="rounded-xl bg-red-900/20 border border-red-800/60 px-4 py-3 text-red-400 text-sm">{error}</div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: BookOpen, label: 'Active Students', value: `${ent?.usage?.students.used ?? detail?.studentCount ?? 0} / ${ent?.usage?.students.unlimited ? '∞' : (ent?.usage?.students.max ?? '—')}` },
          { icon: Users,    label: 'Staff / Teachers', value: `${ent?.usage?.staff?.used ?? 0} staff · ${ent?.usage?.teachers?.used ?? 0} tch` },
          { icon: Calendar, label: 'Joined',   value: school?.createdAt ? new Date(school.createdAt).toLocaleDateString() : '—' },
          { icon: Calendar, label: 'Expires',  value: school?.subscription_expiry ? new Date(school.subscription_expiry).toLocaleDateString() : 'No expiry' },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="bg-zinc-900 border border-zinc-800/60 rounded-xl p-4 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-zinc-500">{label}</p>
              <p className="text-sm font-semibold text-zinc-200 truncate">{value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* School Info */}
        <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl p-5 space-y-4">
          <h3 className="font-semibold text-white">School Info</h3>
          <form onSubmit={handleSaveInfo} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">School Name</label>
              <input
                value={infoForm.name}
                onChange={(e) => setInfoForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Contact</label>
              <input
                value={infoForm.contact}
                onChange={(e) => setInfoForm((f) => ({ ...f, contact: e.target.value }))}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                placeholder="contact@school.com"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit" disabled={savingInfo}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl disabled:opacity-50"
              >
                {savingInfo ? 'Saving…' : 'Save'}
              </button>
              {infoMsg && <span className={`text-sm ${infoMsg.includes('fail') ? 'text-red-400' : 'text-emerald-400'}`}>{infoMsg}</span>}
            </div>
          </form>
        </div>

        {/* Subscription Plan */}
        <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl p-5 space-y-4">
          <h3 className="font-semibold text-white">Subscription Plan</h3>
          {currentPlan && (
            <div className="bg-zinc-800/40 rounded-lg px-3 py-2 text-xs text-zinc-400 space-y-0.5">
              <p>Current: <span className="text-zinc-200 font-medium">{currentPlan.name}</span> — ৳{currentPlan.price}/mo</p>
              <p>SMS Balance: <span className="text-zinc-200 font-medium">{school?.sms_balance ?? 0}</span></p>
            </div>
          )}
          <form onSubmit={handleSavePlan} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Plan</label>
                <select
                  value={planForm.plan_slug}
                  onChange={(e) => setPlanForm((f) => ({ ...f, plan_slug: e.target.value }))}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                >
                  {plans.length === 0 && <option value="free">free</option>}
                  {plans.map((p) => (
                    <option key={p._id} value={p.slug}>{p.name} — ৳{p.price}/mo</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Billing Cycle</label>
                <select
                  value={planForm.billing_cycle}
                  onChange={(e) => setPlanForm((f) => ({ ...f, billing_cycle: e.target.value }))}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="lifetime">Lifetime</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Expiry Date</label>
              <input
                type="date" value={planForm.subscription_expiry}
                onChange={(e) => setPlanForm((f) => ({ ...f, subscription_expiry: e.target.value }))}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit" disabled={savingPlan}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl disabled:opacity-50"
              >
                {savingPlan ? 'Updating…' : 'Update Plan'}
              </button>
              {planMsg && <span className={`text-sm ${planMsg.includes('fail') ? 'text-red-400' : 'text-emerald-400'}`}>{planMsg}</span>}
            </div>
          </form>
        </div>

        {/* Tenant Lifecycle & Status */}
        <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" /> Lifecycle &amp; Access Status
            </h3>
            <div className="flex gap-1.5">
              <button
                type="button" onClick={() => handleExtendTrial(7)} disabled={savingStatus}
                className="px-2.5 py-1 text-[11px] font-medium bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 rounded-lg"
              >
                +7d Trial
              </button>
              <button
                type="button" onClick={() => handleExtendTrial(14)} disabled={savingStatus}
                className="px-2.5 py-1 text-[11px] font-medium bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 rounded-lg"
              >
                +14d Trial
              </button>
            </div>
          </div>
          <form onSubmit={handleSaveStatus} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Status</label>
                <select
                  value={statusForm.subscription_status}
                  onChange={(e) => setStatusForm((f) => ({ ...f, subscription_status: e.target.value as SubscriptionStatus }))}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="grace_period">Grace Period</option>
                  <option value="expired">Expired (Read-Only)</option>
                  <option value="suspended">Suspended (Blocked)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Grace Ends At</label>
                <input
                  type="date" value={statusForm.grace_period_ends_at}
                  onChange={(e) => setStatusForm((f) => ({ ...f, grace_period_ends_at: e.target.value }))}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            {statusForm.subscription_status === 'suspended' && (
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Suspension Reason</label>
                <input
                  value={statusForm.suspension_reason}
                  onChange={(e) => setStatusForm((f) => ({ ...f, suspension_reason: e.target.value }))}
                  placeholder="Shown to school users on login"
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-red-500"
                />
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                type="submit" disabled={savingStatus}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium rounded-xl disabled:opacity-50"
              >
                {savingStatus ? 'Saving…' : 'Update Status'}
              </button>
              {statusMsg && <span className={`text-sm ${statusMsg.includes('fail') ? 'text-red-400' : 'text-emerald-400'}`}>{statusMsg}</span>}
            </div>
          </form>
        </div>

        {/* Expanded Custom Limits Override */}
        <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="font-semibold text-white">Custom Quotas Override</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Leave blank to inherit from plan. Set -1 for unlimited.</p>
          </div>
          <form onSubmit={handleSaveLimits} className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { key: 'maxStudents', label: 'Students' },
                { key: 'maxStaff', label: 'Staff' },
                { key: 'maxTeachers', label: 'Teachers' },
                { key: 'maxGuardians', label: 'Guardians' },
                { key: 'maxClasses', label: 'Classes' },
                { key: 'maxExamsPerSession', label: 'Exams' },
                { key: 'maxBulkImportRows', label: 'CSV Cap' },
                { key: 'maxMonthlySmsSends', label: 'SMS/mo' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-[11px] text-zinc-400 mb-1">{label}</label>
                  <input
                    type="number" min="-1"
                    value={limitsForm[key as keyof typeof limitsForm]}
                    onChange={(e) => setLimitsForm((f) => ({ ...f, [key]: e.target.value }))}
                    placeholder="Plan"
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-500 placeholder-zinc-600"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit" disabled={savingLimits}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium rounded-xl disabled:opacity-50"
              >
                {savingLimits ? 'Saving…' : 'Save Quotas'}
              </button>
              <button
                type="button"
                onClick={() => setLimitsForm({
                  maxStudents: '', maxStaff: '', maxTeachers: '', maxGuardians: '',
                  maxClasses: '', maxExamsPerSession: '', maxBulkImportRows: '', maxMonthlySmsSends: '',
                })}
                className="px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-xl"
              >
                Reset to Plan
              </button>
              {limitsMsg && <span className={`text-sm ${limitsMsg.includes('fail') ? 'text-red-400' : 'text-emerald-400'}`}>{limitsMsg}</span>}
            </div>
          </form>
        </div>
      </div>

      {/* School Website & Subdomain Access */}
      <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="w-4 h-4 text-teal-400" />
            <h3 className="font-semibold text-white">School Website &amp; Dashboard Menu</h3>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              ent?.features?.website ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-700/60 text-zinc-400'
            }`}>
              {ent?.features?.website ? 'Enabled' : 'Disabled'}
            </span>
            {ent?.features?.website && (
              <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                detail?.siteSettings?.isPublished ? 'bg-sky-500/15 text-sky-300' : 'bg-amber-500/15 text-amber-300'
              }`}>
                {detail?.siteSettings?.isPublished ? 'Published Live' : 'Draft Mode'}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400">
            Subdomain: <span className="font-mono text-zinc-200">{school?.slug}.{process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'yourdomain.com'}</span>
            {' · '}
            <Link href={`/sites/${school?.slug}`} target="_blank" className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300">
              Preview path <ExternalLink className="w-3 h-3" />
            </Link>
          </p>
          <p className="text-[11px] text-zinc-500">
            Turning this off hides the Website menu from the school&apos;s dashboard and takes the public subdomain offline.
          </p>
          {websiteMsg && <p className="text-xs text-emerald-400">{websiteMsg}</p>}
        </div>
        <div className="flex items-center gap-1.5 bg-zinc-800/70 p-1 rounded-xl shrink-0">
          {([
            { mode: 'on' as const, label: 'Turn ON', activeCls: 'bg-emerald-600 text-white' },
            { mode: 'off' as const, label: 'Turn OFF', activeCls: 'bg-red-600 text-white' },
            { mode: 'inherit' as const, label: 'Plan Default', activeCls: 'bg-zinc-700 text-white' },
          ]).map(({ mode, label, activeCls }) => {
            const currentMode = featureOverrides.website || 'inherit';
            return (
              <button
                key={mode}
                type="button"
                disabled={togglingWebsite}
                onClick={() => handleToggleWebsite(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ${
                  currentMode === mode ? activeCls : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Tenant Feature Overrides Matrix */}
      <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-400" /> Per-Tenant Feature Overrides
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Override individual plan modules for this school without changing their subscription plan.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {featuresMsg && <span className={`text-xs ${featuresMsg.includes('fail') ? 'text-red-400' : 'text-emerald-400'}`}>{featuresMsg}</span>}
            <button
              type="button"
              onClick={() => {
                const cleared: Record<string, TriState> = {};
                FEATURE_LIST.forEach(({ key }) => { cleared[key] = 'inherit'; });
                setFeatureOverrides(cleared);
              }}
              className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-lg"
            >
              Reset All
            </button>
            <button
              type="button" onClick={handleSaveFeatures} disabled={savingFeatures}
              className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg"
            >
              {savingFeatures ? 'Saving…' : 'Save Feature Overrides'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {FEATURE_LIST.map(({ key, label }) => {
            const state = featureOverrides[key] || 'inherit';
            const planDefault = Boolean(currentPlan?.features?.[key]);
            return (
              <div
                key={key}
                className={`rounded-xl border p-3 flex flex-col gap-2 ${
                  state === 'on'
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : state === 'off'
                      ? 'border-red-500/40 bg-red-500/5'
                      : 'border-zinc-800 bg-zinc-800/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-200">{label}</span>
                  <span className="text-[10px] text-zinc-500">Plan: {planDefault ? 'ON' : 'OFF'}</span>
                </div>
                <div className="grid grid-cols-3 gap-1 bg-zinc-900/80 p-0.5 rounded-lg text-[11px]">
                  {(['inherit', 'on', 'off'] as TriState[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFeatureOverrides((prev) => ({ ...prev, [key]: mode }))}
                      className={`py-1 rounded-md capitalize font-medium transition-colors ${
                        state === mode
                          ? mode === 'on'
                            ? 'bg-emerald-600 text-white'
                            : mode === 'off'
                              ? 'bg-red-600 text-white'
                              : 'bg-zinc-700 text-zinc-100'
                          : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subscription Audit History */}
      <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800/60 flex items-center gap-2">
          <History className="w-4 h-4 text-zinc-400" />
          <h3 className="font-semibold text-white">Subscription History</h3>
        </div>
        {logs.length === 0 ? (
          <p className="px-5 py-8 text-center text-zinc-600 text-sm">No subscription changes recorded yet.</p>
        ) : (
          <div className="divide-y divide-zinc-800/50 max-h-72 overflow-y-auto">
            {logs.map((log) => (
              <div key={log._id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-zinc-200 capitalize">{log.action.replace('_', ' ')}</span>
                  {log.from_plan && log.to_plan && log.from_plan !== log.to_plan && (
                    <span className="ml-2 text-indigo-400">{log.from_plan} → {log.to_plan}</span>
                  )}
                  {log.note && <p className="text-zinc-500 mt-0.5">{log.note}</p>}
                </div>
                <div className="text-right text-zinc-500">
                  <p>{log.actor_name || log.actor_type}</p>
                  <p className="text-[11px]">{new Date(log.createdAt).toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Staff Accounts Table */}
      <div className="bg-zinc-900 border border-zinc-800/60 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800/60">
          <h3 className="font-semibold text-white">Users <span className="text-zinc-500 font-normal text-sm">({users.length})</span></h3>
        </div>
        {users.length === 0 ? (
          <p className="px-5 py-10 text-center text-zinc-600 text-sm">No users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800/40">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Name</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider hidden sm:table-cell">Email / Phone</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wider">Role</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/40">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="px-5 py-3 font-medium text-zinc-200">{u.name}</td>
                    <td className="px-5 py-3 text-zinc-500 hidden sm:table-cell">{u.email || u.phone || '—'}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                        u.role === 'admin' ? 'bg-amber-500/15 text-amber-300'
                        : u.role === 'accountant' ? 'bg-emerald-500/15 text-emerald-300'
                        : u.role === 'teacher' ? 'bg-indigo-500/15 text-indigo-300'
                        : 'bg-zinc-700/50 text-zinc-300'
                      }`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => { setResetUser(u); setNewPassword(''); setResetError(''); }}
                        className="text-indigo-400 hover:text-indigo-300 text-xs font-medium"
                      >
                        Reset password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Danger Zone */}
      <div className="bg-zinc-900 border border-red-900/40 rounded-2xl p-5 space-y-3">
        <h3 className="font-semibold text-red-400">Danger Zone</h3>
        <p className="text-xs text-zinc-500">Permanently delete this school and all associated data across all modules. This cannot be undone.</p>
        <button
          onClick={() => setShowDelete(true)}
          className="px-4 py-2 text-sm font-medium text-red-400 border border-red-800/60 rounded-xl hover:bg-red-900/20"
        >
          Delete School
        </button>
      </div>

      {/* Reset Password Modal */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
            <h2 className="font-semibold text-white mb-1">Reset Password</h2>
            <p className="text-sm text-zinc-400 mb-4">Set a new password for <strong className="text-zinc-200">{resetUser.name}</strong></p>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">New Password</label>
                <input
                  type="password" required minLength={6} value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
              {resetError && <p className="text-sm text-red-400">{resetError}</p>}
              <div className="flex justify-end gap-3">
                <button
                  type="button" onClick={() => setResetUser(null)}
                  className="px-4 py-2 text-sm text-zinc-400 border border-zinc-700 rounded-xl hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={resetting}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-xl"
                >
                  {resetting ? 'Resetting…' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-red-900/50 rounded-2xl p-6">
            <h2 className="font-semibold text-red-400 mb-2">Delete School</h2>
            <p className="text-sm text-zinc-400 mb-4">
              This will permanently delete <strong className="text-zinc-200">{school?.name}</strong> and all users, students, fees, exams, and records.
            </p>
            <p className="text-xs text-zinc-500 mb-2">Type the school slug to confirm:</p>
            <input
              value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder={school?.slug}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 font-mono mb-4 focus:outline-none focus:border-red-500"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button" onClick={() => { setShowDelete(false); setDeleteConfirm(''); }}
                className="px-4 py-2 text-sm text-zinc-400 border border-zinc-700 rounded-xl hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete} disabled={deleting || deleteConfirm !== school?.slug}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
