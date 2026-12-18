'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import Image from 'next/image';
import {
  Settings2,
  BookOpen,
  Loader2,
  Camera,
  Plus,
  X,
  Tags,
  Lock,
  Sliders,
  MessageSquare,
  Wallet,
  Users,
  CalendarClock,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface SchoolProfile {
  _id: string;
  name: string;
  nameBn?: string;
  slug: string;
  contact?: string;
  address?: string;
  logoUrl?: string;
}

interface SettingLock {
  locked: boolean;
  requiredFeatures?: string[];
  maxAllowed?: number;
}

interface PreferencesPayload {
  plan_slug: string;
  rawSettings: Record<string, boolean | number | string>;
  effectiveSettings: Record<string, boolean | number | string>;
  settingLocks: Record<string, SettingLock>;
}

function LockBadge() {
  return (
    <Link
      href="/dashboard/subscription"
      className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 transition-colors"
    >
      <Lock className="h-2.5 w-2.5" /> Upgrade
    </Link>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  locked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  locked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 rounded-xl border p-3.5 transition-colors ${
        locked ? 'border-border/60 bg-muted/40 opacity-75' : 'border-border bg-background'
      }`}
    >
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          {locked && <LockBadge />}
        </div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        disabled={locked || disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary disabled:cursor-not-allowed"
      />
    </div>
  );
}

export default function SettingsPage() {
  const t = useTranslations('settings');
  const { token, hasFeature, isReadOnly, refreshEntitlements } = useAuth();
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [contact, setContact] = useState('');
  const [address, setAddress] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoPreview, setLogoPreview] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Categories state
  const [feeCategories, setFeeCategories] = useState<string[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<string[]>([]);
  const [newFeeCategory, setNewFeeCategory] = useState('');
  const [newExpenseCategory, setNewExpenseCategory] = useState('');
  const [savingCategories, setSavingCategories] = useState(false);

  // Subscription-wise preferences state
  const [prefs, setPrefs] = useState<Record<string, boolean | number | string>>({});
  const [locks, setLocks] = useState<Record<string, SettingLock>>({});
  const [savingPrefs, setSavingPrefs] = useState(false);

  const canCustomBranding = hasFeature('customBranding');
  const canCustomCategories = hasFeature('customFeeCategories');

  useEffect(() => {
    if (!token) return;
    Promise.all([
      apiRequest<{ success: boolean; data: SchoolProfile }>('/api/settings', { token }),
      apiRequest<{ success: boolean; data: { feeCategories: string[]; expenseCategories: string[] } }>(
        '/api/settings/categories',
        { token }
      ),
      apiRequest<{ success: boolean; data: PreferencesPayload }>('/api/settings/preferences', { token }).catch(
        () => null
      ),
    ])
      .then(([settingsRes, catRes, prefRes]) => {
        if (settingsRes.success && settingsRes.data) {
          setProfile(settingsRes.data);
          setName(settingsRes.data.name);
          setNameBn(settingsRes.data.nameBn ?? '');
          setContact(settingsRes.data.contact ?? '');
          setAddress(settingsRes.data.address ?? '');
          setLogoUrl(settingsRes.data.logoUrl ?? '');
          setLogoPreview(settingsRes.data.logoUrl ?? '');
        }
        if (catRes.success && catRes.data) {
          setFeeCategories(catRes.data.feeCategories || []);
          setExpenseCategories(catRes.data.expenseCategories || []);
        }
        if (prefRes?.success && prefRes.data) {
          setPrefs(prefRes.data.effectiveSettings || {});
          setLocks(prefRes.data.settingLocks || {});
        }
      })
      .catch(() => toast.error('Failed to load settings'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSavePreferences = async () => {
    if (!token) return;
    setSavingPrefs(true);
    try {
      // Only send unlocked keys so locked keys are never rejected
      const payload: Record<string, boolean | number | string> = {};
      for (const [k, v] of Object.entries(prefs)) {
        if (!locks[k]?.locked) {
          payload[k] = v;
        }
      }
      const res = await apiRequest<{
        success: boolean;
        data: {
          effectiveSettings: Record<string, boolean | number | string>;
          settingLocks: Record<string, SettingLock>;
        };
      }>('/api/settings/preferences', {
        method: 'PATCH',
        body: JSON.stringify(payload),
        token,
      });
      if (res.success && res.data) {
        setPrefs(res.data.effectiveSettings || {});
        setLocks(res.data.settingLocks || {});
      }
      await refreshEntitlements();
      toast.success('Operational preferences saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save preferences');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveCategories = async () => {
    if (!token) return;
    setSavingCategories(true);
    try {
      await apiRequest('/api/settings/categories', {
        method: 'PUT',
        body: JSON.stringify({ feeCategories, expenseCategories }),
        token,
      });
      toast.success('Categories saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingCategories(false);
    }
  };

  const addFeeCategory = () => {
    const v = newFeeCategory.trim();
    if (!v || feeCategories.includes(v)) return;
    setFeeCategories([...feeCategories, v]);
    setNewFeeCategory('');
  };

  const addExpenseCategory = () => {
    const v = newExpenseCategory.trim();
    if (!v || expenseCategories.includes(v)) return;
    setExpenseCategories([...expenseCategories, v]);
    setNewExpenseCategory('');
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo must be under 2 MB');
      return;
    }
    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !name.trim()) {
      toast.error('School name is required');
      return;
    }
    setSaving(true);
    try {
      let finalLogoUrl = logoUrl;

      if (logoFile && canCustomBranding) {
        const toBase64 = (file: File) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        const dataUrl = await toBase64(logoFile);
        const uploadRes = await apiRequest<{ success: boolean; data?: { url: string }; error?: string }>(
          '/api/students/photo',
          { method: 'POST', body: JSON.stringify({ image: dataUrl, type: 'logo' }), token }
        );
        if (!uploadRes.success || !uploadRes.data) {
          throw new Error(uploadRes.error || 'Logo upload failed');
        }
        finalLogoUrl = uploadRes.data.url;
      }

      await apiRequest('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          nameBn: nameBn.trim(),
          contact: contact.trim(),
          address: address.trim(),
          ...(canCustomBranding ? { logoUrl: finalLogoUrl } : {}),
        }),
        token,
      });
      setLogoUrl(finalLogoUrl);
      setLogoFile(null);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const attendanceCap = locks.attendanceEditWindowDays?.maxAllowed;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Link
          href="/dashboard/subscription"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          Manage Plan &amp; Limits
        </Link>
      </div>

      {/* School Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings2 className="h-4 w-4" />
            {t('schoolProfile')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            {/* Logo */}
            <div className="flex items-center gap-4">
              <div
                className={`relative h-20 w-20 overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted flex items-center justify-center transition-colors ${
                  canCustomBranding && !isReadOnly ? 'cursor-pointer hover:border-primary' : 'opacity-60 cursor-not-allowed'
                }`}
                onClick={() => canCustomBranding && !isReadOnly && fileInputRef.current?.click()}
              >
                {logoPreview ? (
                  <Image src={logoPreview} alt="School logo" fill className="object-cover" />
                ) : (
                  <Camera className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">{t('logoLabel')}</p>
                  {!canCustomBranding && <LockBadge />}
                </div>
                <p className="text-xs text-muted-foreground">{t('logoNote')}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-1.5"
                  disabled={!canCustomBranding || isReadOnly}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('chooseFile')}
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleLogoChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="schoolName">{t('schoolNameEnLabel')}</Label>
                <Input
                  id="schoolName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter school name in English"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="schoolNameBn">{t('schoolNameBnLabel')}</Label>
                <Input
                  id="schoolNameBn"
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder="বিদ্যালয়ের নাম বাংলায়"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="slug">{t('schoolIdLabel')}</Label>
                <Input
                  id="slug"
                  value={profile?.slug ?? ''}
                  readOnly
                  className="bg-muted text-muted-foreground cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contact">{t('contact')}</Label>
                <Input
                  id="contact"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g. +880 1700 000000"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="address">{t('address')}</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Dattapara, Tongi, Gazipur"
              />
            </div>

            <Button type="submit" disabled={saving || isReadOnly} className="w-full sm:w-auto">
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('save')}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Subscription-Wise Operational Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sliders className="h-4 w-4" />
            Subscription-Wise Operational Settings
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Customize automation, finance rules, guardian visibility, and attendance policies unlocked by your current plan.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Auto-SMS Alerts */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5" /> Auto-SMS Triggers
            </h3>
            <div className="space-y-2">
              <ToggleRow
                label="Auto-SMS on Student Absence"
                description="Automatically notify guardians via SMS when a student is marked absent."
                checked={Boolean(prefs.autoSmsOnAbsent)}
                locked={Boolean(locks.autoSmsOnAbsent?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, autoSmsOnAbsent: v }))}
              />
              <ToggleRow
                label="Auto-SMS on Fee Generation"
                description="Notify guardians automatically when a new student fee is created."
                checked={Boolean(prefs.autoSmsOnFeeGenerate)}
                locked={Boolean(locks.autoSmsOnFeeGenerate?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, autoSmsOnFeeGenerate: v }))}
              />
              <ToggleRow
                label="Auto-SMS on Payment Received"
                description="Send an instant SMS receipt confirmation when fee payment is collected."
                checked={Boolean(prefs.autoSmsOnPayment)}
                locked={Boolean(locks.autoSmsOnPayment?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, autoSmsOnPayment: v }))}
              />
            </div>
          </div>

          {/* Finance & Receipts */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5" /> Finance &amp; Receipts
            </h3>
            <div className="space-y-2">
              <ToggleRow
                label="Allow Partial Fee Payments"
                description="When disabled, fee collection requires paying the full remaining due amount."
                checked={Boolean(prefs.allowPartialPayments)}
                locked={Boolean(locks.allowPartialPayments?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, allowPartialPayments: v }))}
              />
              <ToggleRow
                label="Auto-Record Fee Payments as Income"
                description="Automatically create a corresponding Income entry whenever a fee is collected."
                checked={Boolean(prefs.autoIncomeOnFeePayment)}
                locked={Boolean(locks.autoIncomeOnFeePayment?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, autoIncomeOnFeePayment: v }))}
              />
              <ToggleRow
                label="Show School Logo on Invoices & Prints"
                description="Display your custom school logo on printed fee receipts and admit cards."
                checked={Boolean(prefs.invoiceShowLogo)}
                locked={Boolean(locks.invoiceShowLogo?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, invoiceShowLogo: v }))}
              />
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Label htmlFor="invoiceFooter" className="text-sm font-medium">Custom Invoice Footer Text</Label>
                  {locks.invoiceFooterText?.locked && <LockBadge />}
                </div>
                <Input
                  id="invoiceFooter"
                  value={String(prefs.invoiceFooterText || '')}
                  disabled={Boolean(locks.invoiceFooterText?.locked) || isReadOnly}
                  maxLength={200}
                  onChange={(e) => setPrefs((p) => ({ ...p, invoiceFooterText: e.target.value }))}
                  placeholder="e.g. Fees paid are non-refundable. Thank you!"
                />
              </div>
            </div>
          </div>

          {/* Guardian Portal Visibility */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Guardian Portal Controls
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <ToggleRow
                label="Show Fees & Payments"
                description="Allow guardians to view dues and download payment receipts."
                checked={Boolean(prefs.guardianShowFees)}
                locked={Boolean(locks.guardianShowFees?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, guardianShowFees: v }))}
              />
              <ToggleRow
                label="Show Attendance"
                description="Allow guardians to view monthly student attendance."
                checked={Boolean(prefs.guardianShowAttendance)}
                locked={Boolean(locks.guardianShowAttendance?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, guardianShowAttendance: v }))}
              />
              <ToggleRow
                label="Show Homework"
                description="Allow guardians to view assigned class homework."
                checked={Boolean(prefs.guardianShowHomework)}
                locked={Boolean(locks.guardianShowHomework?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, guardianShowHomework: v }))}
              />
              <ToggleRow
                label="Show Exam Results"
                description="Allow guardians to view published exam results."
                checked={Boolean(prefs.guardianShowResults)}
                locked={Boolean(locks.guardianShowResults?.locked)}
                disabled={isReadOnly}
                onChange={(v) => setPrefs((p) => ({ ...p, guardianShowResults: v }))}
              />
            </div>
          </div>

          {/* Attendance & Policy */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" /> Attendance Policy
            </h3>
            <div className="rounded-xl border border-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">Attendance Edit Window (Days Back)</p>
                <p className="text-xs text-muted-foreground">
                  How many past days teachers/staff can modify attendance (-1 = unlimited).
                  {attendanceCap != null && attendanceCap !== -1 && (
                    <span className="ml-1 font-medium text-amber-600 dark:text-amber-400">
                      Plan max: {attendanceCap} days.
                    </span>
                  )}
                </p>
              </div>
              <Input
                type="number"
                min={attendanceCap === -1 || attendanceCap == null ? -1 : 0}
                max={attendanceCap != null && attendanceCap !== -1 ? attendanceCap : 365}
                value={String(prefs.attendanceEditWindowDays ?? 7)}
                disabled={isReadOnly}
                onChange={(e) => setPrefs((p) => ({ ...p, attendanceEditWindowDays: Number(e.target.value) }))}
                className="w-28"
              />
            </div>
          </div>

          <Button onClick={handleSavePreferences} disabled={savingPrefs || isReadOnly} className="w-full sm:w-auto">
            {savingPrefs && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Operational Settings
          </Button>
        </CardContent>
      </Card>

      {/* Fee & Expense Categories */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2 text-base">
            <span className="flex items-center gap-2">
              <Tags className="h-4 w-4" />
              {t('feeExpenseCategories')}
            </span>
            {!canCustomCategories && <LockBadge />}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <Label className="mb-2 block text-sm font-medium">{t('feeCategories')}</Label>
            <div className="flex flex-wrap gap-2 mb-3">
              {feeCategories.map((cat) => (
                <span key={cat} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                  {cat}
                  {canCustomCategories && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setFeeCategories(feeCategories.filter((c) => c !== cat))}
                      className="ml-1 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {canCustomCategories && (
              <div className="flex gap-2">
                <Input
                  value={newFeeCategory}
                  onChange={(e) => setNewFeeCategory(e.target.value)}
                  placeholder={t('newFeeCategory')}
                  className="max-w-xs"
                  disabled={isReadOnly}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addFeeCategory())}
                />
                <Button type="button" variant="outline" size="sm" onClick={addFeeCategory} disabled={isReadOnly}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          <div>
            <Label className="mb-2 block text-sm font-medium">{t('expenseCategories')}</Label>
            <div className="flex flex-wrap gap-2 mb-3">
              {expenseCategories.map((cat) => (
                <span key={cat} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                  {cat}
                  {canCustomCategories && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setExpenseCategories(expenseCategories.filter((c) => c !== cat))}
                      className="ml-1 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {canCustomCategories && (
              <div className="flex gap-2">
                <Input
                  value={newExpenseCategory}
                  onChange={(e) => setNewExpenseCategory(e.target.value)}
                  placeholder={t('newExpenseCategory')}
                  className="max-w-xs"
                  disabled={isReadOnly}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addExpenseCategory())}
                />
                <Button type="button" variant="outline" size="sm" onClick={addExpenseCategory} disabled={isReadOnly}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          <Button
            onClick={handleSaveCategories}
            disabled={savingCategories || !canCustomCategories || isReadOnly}
            className="w-full sm:w-auto"
          >
            {savingCategories && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('saveCategories')}
          </Button>
        </CardContent>
      </Card>

      {/* Academic Configuration Link */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-4 w-4" />
            {t('academicConfig')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">{t('academicConfigDesc')}</p>
          <Link
            href="/dashboard/settings/academic"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-sm hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            {t('openAcademic')}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
