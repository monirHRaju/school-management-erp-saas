'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSuperAdmin } from '@/context/SuperAdminContext';
import { apiRequest } from '@/lib/api';
import type { SubscriptionPlan, SubscriptionPlanFeatures } from '@/types/superAdmin';
import { Plus, Pencil, Trash2, Check, X, ToggleLeft, ToggleRight, Star } from 'lucide-react';

const FEATURE_GROUPS: { group: string; items: { key: keyof SubscriptionPlanFeatures; label: string }[] }[] = [
  {
    group: 'Finance & Fees',
    items: [
      { key: 'bulkFeeGeneration', label: 'Bulk Fee Generation' },
      { key: 'incomeExpenseTracking', label: 'Income / Expense Tracking' },
      { key: 'autoIncomeTracking', label: 'Auto Income on Fee Payment' },
      { key: 'customFeeCategories', label: 'Custom Fee/Expense Categories' },
    ],
  },
  {
    group: 'Academics & Communication',
    items: [
      { key: 'examsAndResults', label: 'Exams, Grading & Results' },
      { key: 'homeworkModule', label: 'Homework Module' },
      { key: 'schoolNotices', label: 'School Notices' },
      { key: 'admitCardsAndIds', label: 'Admit Cards & ID Cards' },
    ],
  },
  {
    group: 'Users & Portals',
    items: [
      { key: 'multipleRoles', label: 'Multiple Roles (Teacher/Accountant)' },
      { key: 'guardianAccess', label: 'Guardian Portal Access' },
    ],
  },
  {
    group: 'Messaging & Reports',
    items: [
      { key: 'smsNotifications', label: 'SMS Notifications & Ordering' },
      { key: 'autoSmsAlerts', label: 'Auto-SMS Alerts (Absent/Fee/Pay)' },
      { key: 'exportReports', label: 'Export Reports (CSV/PDF)' },
      { key: 'bulkStudentImport', label: 'Bulk Student CSV Import' },
    ],
  },
  {
    group: 'Branding & Customization',
    items: [
      { key: 'customBranding', label: 'Custom Logo & Receipt Footer' },
      { key: 'customStudentId', label: 'Custom 6-Digit Student ID' },
      { key: 'website', label: 'School Website (Subdomain)' },
    ],
  },
];

const ALL_FEATURES = FEATURE_GROUPS.flatMap((g) => g.items);

const EMPTY_FEATURES: SubscriptionPlanFeatures = {
  bulkFeeGeneration: false,
  incomeExpenseTracking: false,
  autoIncomeTracking: false,
  customFeeCategories: false,
  examsAndResults: false,
  homeworkModule: false,
  schoolNotices: false,
  admitCardsAndIds: false,
  multipleRoles: false,
  guardianAccess: false,
  smsNotifications: false,
  autoSmsAlerts: false,
  exportReports: false,
  bulkStudentImport: false,
  customBranding: false,
  customStudentId: false,
  website: false,
};

type PlanFormState = {
  name: string;
  slug: string;
  description: string;
  monthlyPrice: string;
  yearlyPrice: string;
  currency: string;
  gracePeriodDays: string;
  monthlyBonusSms: string;
  maxStudents: string;
  maxStaff: string;
  maxTeachers: string;
  maxClasses: string;
  maxExamsPerSession: string;
  maxBulkImportRows: string;
  maxMonthlySmsSends: string;
  attendanceEditWindowDays: string;
  features: SubscriptionPlanFeatures;
  isActive: boolean;
  isPublic: boolean;
  mostPopular: boolean;
  order: string;
};

const DEFAULT_FORM: PlanFormState = {
  name: '',
  slug: '',
  description: '',
  monthlyPrice: '0',
  yearlyPrice: '0',
  currency: 'BDT',
  gracePeriodDays: '7',
  monthlyBonusSms: '0',
  maxStudents: '50',
  maxStaff: '1',
  maxTeachers: '0',
  maxClasses: '8',
  maxExamsPerSession: '2',
  maxBulkImportRows: '0',
  maxMonthlySmsSends: '0',
  attendanceEditWindowDays: '7',
  features: { ...EMPTY_FEATURES },
  isActive: true,
  isPublic: true,
  mostPopular: false,
  order: '0',
};

export default function SuperAdminPlansPage() {
  const { token } = useSuperAdmin();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editPlan, setEditPlan] = useState<SubscriptionPlan | null>(null);
  const [form, setForm] = useState<PlanFormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SubscriptionPlan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: SubscriptionPlan[] }>(
        '/api/super-admin/plans',
        { token: token! }
      );
      if (res.success) setPlans(res.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchPlans(); }, [fetchPlans]);

  function openCreate() {
    setEditPlan(null);
    setForm(DEFAULT_FORM);
    setFormError('');
    setShowModal(true);
  }

  function openEdit(plan: SubscriptionPlan) {
    setEditPlan(plan);
    const lim = plan.limits;
    setForm({
      name: plan.name,
      slug: plan.slug,
      description: plan.description || '',
      monthlyPrice: String(plan.pricing?.monthly ?? plan.price ?? 0),
      yearlyPrice: String(plan.pricing?.yearly ?? ((plan.price ?? 0) * 10)),
      currency: plan.pricing?.currency || plan.currency || 'BDT',
      gracePeriodDays: String(plan.gracePeriodDays ?? 7),
      monthlyBonusSms: String(plan.monthlyBonusSms ?? 0),
      maxStudents: String(lim?.maxStudents ?? plan.maxStudents ?? 50),
      maxStaff: String(lim?.maxStaff ?? plan.maxAdmins ?? 1),
      maxTeachers: String(lim?.maxTeachers ?? -1),
      maxClasses: String(lim?.maxClasses ?? -1),
      maxExamsPerSession: String(lim?.maxExamsPerSession ?? -1),
      maxBulkImportRows: String(lim?.maxBulkImportRows ?? -1),
      maxMonthlySmsSends: String(lim?.maxMonthlySmsSends ?? -1),
      attendanceEditWindowDays: String(plan.settingDefaults?.attendanceEditWindowDays ?? 7),
      features: { ...EMPTY_FEATURES, ...(plan.features || {}) },
      isActive: plan.isActive,
      isPublic: plan.isPublic ?? true,
      mostPopular: plan.mostPopular ?? false,
      order: String(plan.order ?? 0),
    });
    setFormError('');
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    const monthly = Number(form.monthlyPrice) || 0;
    const yearly = Number(form.yearlyPrice) || 0;
    const maxStudents = Number(form.maxStudents);
    const maxStaff = Number(form.maxStaff);

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      description: form.description.trim(),
      price: monthly,
      currency: form.currency || 'BDT',
      pricing: { monthly, yearly, currency: form.currency || 'BDT' },
      gracePeriodDays: Number(form.gracePeriodDays) || 0,
      monthlyBonusSms: Number(form.monthlyBonusSms) || 0,
      maxStudents,
      maxAdmins: maxStaff,
      limits: {
        maxStudents,
        maxStaff,
        maxTeachers: Number(form.maxTeachers),
        maxClasses: Number(form.maxClasses),
        maxExamsPerSession: Number(form.maxExamsPerSession),
        maxBulkImportRows: Number(form.maxBulkImportRows),
        maxMonthlySmsSends: Number(form.maxMonthlySmsSends),
      },
      features: form.features,
      settingDefaults: {
        attendanceEditWindowDays: Number(form.attendanceEditWindowDays),
      },
      isActive: form.isActive,
      isPublic: form.isPublic,
      mostPopular: form.mostPopular,
      order: Number(form.order) || 0,
    };

    try {
      if (editPlan) {
        await apiRequest(`/api/super-admin/plans/${editPlan._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
          token: token!,
        });
      } else {
        await apiRequest('/api/super-admin/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
          token: token!,
        });
      }
      setShowModal(false);
      fetchPlans();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/super-admin/plans/${deleteTarget._id}`, {
        method: 'DELETE',
        token: token!,
      });
      setDeleteTarget(null);
      fetchPlans();
    } catch (err) {
      console.error(err);
    } finally {
      setDeleting(false);
    }
  }

  async function toggleActive(plan: SubscriptionPlan) {
    try {
      await apiRequest(`/api/super-admin/plans/${plan._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !plan.isActive }),
        token: token!,
      });
      fetchPlans();
    } catch (err) {
      console.error(err);
    }
  }

  async function toggleMostPopular(plan: SubscriptionPlan) {
    try {
      await apiRequest(`/api/super-admin/plans/${plan._id}`, {
        method: 'PUT',
        body: JSON.stringify({ mostPopular: !plan.mostPopular }),
        token: token!,
      });
      fetchPlans();
    } catch (err) {
      console.error(err);
    }
  }

  const planColors: Record<string, string> = {
    free:     'bg-zinc-700/50 text-zinc-300',
    standard: 'bg-indigo-500/15 text-indigo-300',
    pro:      'bg-violet-500/15 text-violet-300',
  };

  const fmtLimit = (v?: number | null) => (v === -1 ? '∞' : v ?? '—');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Subscription Plans</h2>
          <p className="text-sm text-zinc-500 mt-0.5">
            {plans.length} plan{plans.length !== 1 ? 's' : ''} configured · quotas, modules &amp; setting caps
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl transition-colors"
        >
          <Plus className="w-4 h-4" /> New Plan
        </button>
      </div>

      {/* Plans Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : plans.length === 0 ? (
        <div className="text-center py-20 text-zinc-600">
          <p>No plans yet.</p>
          <button onClick={openCreate} className="mt-3 text-indigo-400 hover:text-indigo-300 text-sm">
            Create the first plan →
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const monthly = plan.pricing?.monthly ?? plan.price ?? 0;
            const yearly = plan.pricing?.yearly ?? monthly * 10;
            const lim = plan.limits;
            const enabledCount = ALL_FEATURES.filter((f) => plan.features?.[f.key]).length;

            return (
              <div
                key={plan._id}
                className={`bg-zinc-900 border rounded-2xl p-5 space-y-4 relative transition-all ${
                  plan.isActive ? 'border-zinc-800/60' : 'border-zinc-800/30 opacity-60'
                } ${plan.mostPopular ? 'ring-1 ring-amber-500/40' : ''}`}
              >
                {plan.mostPopular && (
                  <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-amber-500 rounded-full text-[10px] font-bold text-black tracking-wide uppercase whitespace-nowrap">
                    Most Popular
                  </div>
                )}

                {/* Badge + toggles */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${planColors[plan.slug] || planColors.free}`}>
                        {plan.slug}
                      </span>
                      {plan.isPublic === false && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                          Private
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-white mt-2">{plan.name}</h3>
                    <p className="text-2xl font-extrabold text-white mt-1">
                      ৳{monthly.toLocaleString()}
                      <span className="text-sm font-normal text-zinc-500">/mo</span>
                    </p>
                    {yearly > 0 && (
                      <p className="text-xs text-zinc-500">৳{yearly.toLocaleString()}/yr · {plan.gracePeriodDays ?? 7}d grace</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-1 shrink-0">
                    <button
                      onClick={() => toggleMostPopular(plan)}
                      title={plan.mostPopular ? 'Remove Most Popular' : 'Mark as Most Popular'}
                      className={`transition-colors ${plan.mostPopular ? 'text-amber-400 hover:text-amber-300' : 'text-zinc-600 hover:text-amber-500'}`}
                    >
                      <Star className={`w-5 h-5 ${plan.mostPopular ? 'fill-amber-400' : ''}`} />
                    </button>
                    <button
                      onClick={() => toggleActive(plan)}
                      title={plan.isActive ? 'Deactivate' : 'Activate'}
                      className={`transition-colors ${plan.isActive ? 'text-emerald-400 hover:text-emerald-300' : 'text-zinc-600 hover:text-zinc-400'}`}
                    >
                      {plan.isActive ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                    </button>
                  </div>
                </div>

                {/* Quotas summary */}
                <div className="grid grid-cols-4 gap-2 text-xs">
                  <div className="bg-zinc-800/50 rounded-lg px-2 py-1.5 text-center">
                    <p className="text-zinc-500 text-[10px]">Students</p>
                    <p className="font-semibold text-zinc-200">{fmtLimit(lim?.maxStudents ?? plan.maxStudents)}</p>
                  </div>
                  <div className="bg-zinc-800/50 rounded-lg px-2 py-1.5 text-center">
                    <p className="text-zinc-500 text-[10px]">Staff</p>
                    <p className="font-semibold text-zinc-200">{fmtLimit(lim?.maxStaff ?? plan.maxAdmins)}</p>
                  </div>
                  <div className="bg-zinc-800/50 rounded-lg px-2 py-1.5 text-center">
                    <p className="text-zinc-500 text-[10px]">Teachers</p>
                    <p className="font-semibold text-zinc-200">{fmtLimit(lim?.maxTeachers)}</p>
                  </div>
                  <div className="bg-zinc-800/50 rounded-lg px-2 py-1.5 text-center">
                    <p className="text-zinc-500 text-[10px]">Classes</p>
                    <p className="font-semibold text-zinc-200">{fmtLimit(lim?.maxClasses)}</p>
                  </div>
                </div>

                {/* Features list */}
                <div>
                  <p className="text-[11px] font-medium text-zinc-500 mb-1.5">
                    Features ({enabledCount}/{ALL_FEATURES.length} enabled)
                  </p>
                  <ul className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {ALL_FEATURES.map(({ key, label }) => (
                      <li
                        key={key}
                        className={`flex items-center gap-2 text-xs ${plan.features?.[key] ? 'text-zinc-300' : 'text-zinc-600'}`}
                      >
                        {plan.features?.[key]
                          ? <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          : <X className="w-3.5 h-3.5 shrink-0" />}
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-2 border-t border-zinc-800/60">
                  <button
                    onClick={() => openEdit(plan)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800/60 hover:bg-zinc-700/60 rounded-lg transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Plan
                  </button>
                  <button
                    onClick={() => setDeleteTarget(plan)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
              <h2 className="font-semibold text-white">{editPlan ? `Edit Plan: ${editPlan.name}` : 'New Subscription Plan'}</h2>
              <button onClick={() => setShowModal(false)} className="text-zinc-500 hover:text-zinc-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
              {/* Identity */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Plan Name *</label>
                  <input
                    required value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                    placeholder="e.g. Standard"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Slug *</label>
                  <input
                    required value={form.slug} disabled={Boolean(editPlan)}
                    onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 font-mono disabled:opacity-50 focus:outline-none focus:border-indigo-500"
                    placeholder="e.g. standard"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Display Order</label>
                  <input
                    type="number" min="0" value={form.order}
                    onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  placeholder="Short summary shown on pricing cards"
                />
              </div>

              {/* Pricing & Billing */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Monthly (৳)</label>
                  <input
                    type="number" min="0" value={form.monthlyPrice}
                    onChange={(e) => setForm((f) => ({ ...f, monthlyPrice: e.target.value }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Yearly (৳)</label>
                  <input
                    type="number" min="0" value={form.yearlyPrice}
                    onChange={(e) => setForm((f) => ({ ...f, yearlyPrice: e.target.value }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Grace Days</label>
                  <input
                    type="number" min="0" value={form.gracePeriodDays}
                    onChange={(e) => setForm((f) => ({ ...f, gracePeriodDays: e.target.value }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Bonus SMS/mo</label>
                  <input
                    type="number" min="0" value={form.monthlyBonusSms}
                    onChange={(e) => setForm((f) => ({ ...f, monthlyBonusSms: e.target.value }))}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Resource Quotas */}
              <div>
                <p className="text-xs font-semibold text-zinc-300 mb-2">Resource Quotas (-1 = unlimited)</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'maxStudents', label: 'Max Students' },
                    { key: 'maxStaff', label: 'Max Staff' },
                    { key: 'maxTeachers', label: 'Max Teachers' },
                    { key: 'maxClasses', label: 'Max Classes' },
                    { key: 'maxExamsPerSession', label: 'Max Exams' },
                    { key: 'maxBulkImportRows', label: 'CSV Import Cap' },
                    { key: 'maxMonthlySmsSends', label: 'Monthly SMS Cap' },
                    { key: 'attendanceEditWindowDays', label: 'Attendance Days' },
                  ].map(({ key, label }) => (
                    <div key={key}>
                      <label className="block text-[11px] text-zinc-400 mb-1">{label}</label>
                      <input
                        type="number" min="-1"
                        value={form[key as keyof PlanFormState] as string}
                        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Grouped Features */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-zinc-300">Plan Modules &amp; Features</p>
                {FEATURE_GROUPS.map(({ group, items }) => (
                  <div key={group} className="bg-zinc-800/40 rounded-xl p-3 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{group}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {items.map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-2 cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={Boolean(form.features[key])}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                features: { ...f.features, [key]: e.target.checked },
                              }))
                            }
                            className="w-4 h-4 rounded border-zinc-600 bg-zinc-800 accent-indigo-500"
                          />
                          <span className="text-xs text-zinc-300 group-hover:text-white">{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Flags */}
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox" checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                    className="w-4 h-4 rounded border-zinc-600 bg-zinc-800 accent-indigo-500"
                  />
                  <span className="text-xs text-zinc-300">Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox" checked={form.isPublic}
                    onChange={(e) => setForm((f) => ({ ...f, isPublic: e.target.checked }))}
                    className="w-4 h-4 rounded border-zinc-600 bg-zinc-800 accent-indigo-500"
                  />
                  <span className="text-xs text-zinc-300">Public (visible in upgrade catalog)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox" checked={form.mostPopular}
                    onChange={(e) => setForm((f) => ({ ...f, mostPopular: e.target.checked }))}
                    className="w-4 h-4 rounded border-zinc-600 bg-zinc-800 accent-amber-500"
                  />
                  <span className="text-xs text-zinc-300 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-400" /> Most Popular
                  </span>
                </label>
              </div>

              {formError && <p className="text-sm text-red-400">{formError}</p>}

              <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
                <button
                  type="button" onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-xl"
                >
                  {saving ? 'Saving…' : editPlan ? 'Save Changes' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-red-900/50 rounded-2xl p-6">
            <h2 className="font-semibold text-red-400 mb-2">Delete Plan</h2>
            <p className="text-sm text-zinc-400 mb-5">
              Are you sure you want to delete <strong className="text-zinc-200">{deleteTarget.name}</strong>?
              Schools currently on this plan will need to be reassigned.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm text-zinc-400 border border-zinc-700 rounded-xl hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete} disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-600 disabled:opacity-50 rounded-xl"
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
