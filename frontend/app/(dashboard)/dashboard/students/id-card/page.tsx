'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  IdCard,
  Loader2,
  Printer,
  RotateCcw,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { useAcademicConfig } from '@/lib/useAcademicConfig';
import { FeatureGate } from '@/components/subscription/FeatureGate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Student } from '@/types/student';
import {
  buildStudentIdCardPreviewHTML,
  DEFAULT_ID_CARD_INSTRUCTIONS,
  openStudentIdCardWindow,
  type IdCardLayoutMode,
  type IdCardOptions,
  type IdCardSizeMode,
  type IdCardStudent,
} from '@/lib/studentIdCard';

const selectClass = cn(
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
);

interface SchoolSettingsResponse {
  name?: string;
  nameBn?: string;
  contact?: string;
  address?: string;
  logoUrl?: string;
}

interface SessionItem {
  _id: string;
  name: string;
  year?: string;
  status: string;
}

interface SavedTemplatePrefs {
  motto: string;
  cardTitle: string;
  sessionOverride: string;
  validUntil: string;
  principalTitle: string;
  principalName: string;
  principalSignatureUrl: string;
  showStudentId: boolean;
  showSection: boolean;
  showGuardianOnBack: boolean;
  showInstructionsOnBack: boolean;
  instructionsText: string;
  backHeading: string;
  email: string;
  website: string;
  layout: IdCardLayoutMode;
  cardSize: IdCardSizeMode;
  mirrorBackForDuplex: boolean;
  showCutMarks: boolean;
  primaryColor: string;
  accentOrange: string;
  accentGreen: string;
  badgeColor: string;
  schoolNameColor: string;
}

const DEFAULT_COLORS = {
  primaryColor: '#2114cc',
  accentOrange: '#e86f0c',
  accentGreen: '#008f2d',
  badgeColor: '#5b08e8',
  schoolNameColor: '#f9e814',
};

const DEFAULT_PREFS: SavedTemplatePrefs = {
  motto: '"Promised To Ensure Quality Education."',
  cardTitle: 'ID CARD',
  sessionOverride: String(new Date().getFullYear()),
  validUntil: '',
  principalTitle: 'Principal',
  principalName: '',
  principalSignatureUrl: '',
  showStudentId: true,
  showSection: false,
  showGuardianOnBack: true,
  showInstructionsOnBack: true,
  instructionsText: DEFAULT_ID_CARD_INSTRUCTIONS.join('\n'),
  backHeading: 'IF FOUND, PLEASE RETURN TO',
  email: '',
  website: '',
  layout: 'front-back-pair',
  cardSize: 'cr80',
  mirrorBackForDuplex: true,
  showCutMarks: true,
  ...DEFAULT_COLORS,
};

const SAMPLE_STUDENT: IdCardStudent = {
  studentId: '100001',
  name: 'Sample Student Name',
  class: 'Six',
  section: 'A',
  rollNo: '01',
  session: String(new Date().getFullYear()),
  dateOfBirth: '2012-01-03',
  bloodGroup: 'B+',
  guardianPhone: '01800-000000',
  fatherName: 'Guardian Name',
  address: 'School Road, City',
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function StudentIdCardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedStudentId = searchParams.get('studentId') || '';
  const t = useTranslations('idCard');
  const { token, school } = useAuth();
  const { classes, sections, loading: configLoading } = useAcademicConfig();

  const storageKey = `student-id-card-prefs-${school?._id || 'default'}`;

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [classFilter, setClassFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [students, setStudents] = useState<Student[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);

  const [schoolSettings, setSchoolSettings] = useState<SchoolSettingsResponse | null>(null);
  const [schoolNameOverride, setSchoolNameOverride] = useState('');
  const [schoolNameBnOverride, setSchoolNameBnOverride] = useState('');
  const [schoolAddressOverride, setSchoolAddressOverride] = useState('');
  const [schoolContactOverride, setSchoolContactOverride] = useState('');

  const [prefs, setPrefs] = useState<SavedTemplatePrefs>(DEFAULT_PREFS);
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  // Hydrate template preferences from localStorage once school._id is known
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedTemplatePrefs>;
        setPrefs((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      /* ignore corrupt storage */
    } finally {
      setPrefsHydrated(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!prefsHydrated || typeof window === 'undefined') return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {
      /* ignore quota errors */
    }
  }, [prefs, prefsHydrated, storageKey]);

  // Fetch school settings & academic sessions
  useEffect(() => {
    if (!token) return;
    apiRequest<{ success: boolean; data: SchoolSettingsResponse }>('/api/settings', { token })
      .then((res) => {
        if (res.success && res.data) {
          setSchoolSettings(res.data);
          setSchoolNameOverride(res.data.name || school?.name || '');
          setSchoolNameBnOverride(res.data.nameBn || '');
          setSchoolAddressOverride(res.data.address || '');
          setSchoolContactOverride(res.data.contact || '');
        }
      })
      .catch(() => {
        setSchoolNameOverride(school?.name || '');
      });

    apiRequest<{ success: boolean; data: SessionItem[] }>('/api/academic/sessions', { token })
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setSessions(res.data);
        }
      })
      .catch(() => {});
  }, [token, school?.name]);

  // Load preselected single student if ?studentId=... is in the URL
  useEffect(() => {
    if (!token || !preselectedStudentId) return;
    setLoadingStudents(true);
    apiRequest<{ success: boolean; data: Student }>(`/api/students/${preselectedStudentId}`, { token })
      .then((res) => {
        if (res.success && res.data) {
          setStudents([res.data]);
          setSelectedIds(new Set([res.data._id]));
          setPreviewIndex(0);
          if (res.data.class) setClassFilter(res.data.class);
          if (res.data.section) setSectionFilter(res.data.section);
          if (res.data.session) setSessionFilter(res.data.session);
        }
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load student');
      })
      .finally(() => setLoadingStudents(false));
  }, [token, preselectedStudentId]);

  const loadFilteredStudents = useCallback(async () => {
    if (!token) return;
    if (!classFilter && !searchTerm.trim() && !sessionFilter) {
      toast.error(t('selectFilterFirst'));
      return;
    }
    setLoadingStudents(true);
    try {
      const params = new URLSearchParams({ status: 'active' });
      if (classFilter) params.set('class', classFilter);
      if (sectionFilter) params.set('section', sectionFilter);
      if (sessionFilter) params.set('session', sessionFilter);
      if (searchTerm.trim()) params.set('q', searchTerm.trim());

      const res = await apiRequest<{ success: boolean; data: Student[] }>(
        `/api/students?${params.toString()}`,
        { token }
      );
      const list = res.data || [];
      setStudents(list);
      setSelectedIds(new Set(list.map((s) => s._id)));
      setPreviewIndex(0);
      if (list.length === 0) {
        toast.error(t('noMatchingStudents'));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load students');
    } finally {
      setLoadingStudents(false);
    }
  }, [token, classFilter, sectionFilter, sessionFilter, searchTerm, t]);

  async function handleSignatureUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.error(t('sigTooLarge'));
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setPrefs((p) => ({ ...p, principalSignatureUrl: dataUrl }));
    } catch {
      toast.error('Failed to read image');
    }
  }

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === students.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(students.map((s) => s._id)));
    }
  };

  const selectedStudents = useMemo(
    () => students.filter((s) => selectedIds.has(s._id)),
    [students, selectedIds]
  );

  const previewStudent: IdCardStudent = useMemo(() => {
    if (students.length === 0) return SAMPLE_STUDENT;
    const clamped = Math.min(Math.max(previewIndex, 0), students.length - 1);
    return students[clamped];
  }, [students, previewIndex]);

  const cardSchool = useMemo(
    () => ({
      name: schoolNameOverride.trim() || school?.name || 'School Name',
      nameBn: schoolNameBnOverride.trim() || undefined,
      address: schoolAddressOverride.trim() || undefined,
      contact: schoolContactOverride.trim() || undefined,
      logoUrl: schoolSettings?.logoUrl || undefined,
      email: prefs.email.trim() || undefined,
      website: prefs.website.trim() || undefined,
    }),
    [
      schoolNameOverride,
      schoolNameBnOverride,
      schoolAddressOverride,
      schoolContactOverride,
      school?.name,
      schoolSettings?.logoUrl,
      prefs.email,
      prefs.website,
    ]
  );

  const cardOptions: IdCardOptions = useMemo(
    () => ({
      motto: prefs.motto,
      cardTitle: prefs.cardTitle,
      sessionOverride: prefs.sessionOverride,
      validUntil: prefs.validUntil.trim() || undefined,
      principalTitle: prefs.principalTitle,
      principalName: prefs.principalName.trim() || undefined,
      principalSignatureUrl: prefs.principalSignatureUrl || undefined,
      showStudentId: prefs.showStudentId,
      showSection: prefs.showSection,
      showGuardianOnBack: prefs.showGuardianOnBack,
      showInstructionsOnBack: prefs.showInstructionsOnBack,
      instructions: prefs.instructionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      backHeading: prefs.backHeading,
      layout: prefs.layout,
      cardSize: prefs.cardSize,
      mirrorBackForDuplex: prefs.mirrorBackForDuplex,
      showCutMarks: prefs.showCutMarks,
      primaryColor: prefs.primaryColor,
      accentOrange: prefs.accentOrange,
      accentGreen: prefs.accentGreen,
      badgeColor: prefs.badgeColor,
      schoolNameColor: prefs.schoolNameColor,
    }),
    [prefs]
  );

  const previewHtml = useMemo(
    () => buildStudentIdCardPreviewHTML(previewStudent, cardSchool, cardOptions),
    [previewStudent, cardSchool, cardOptions]
  );

  const handlePrint = () => {
    const targets = selectedStudents.length > 0 ? selectedStudents : students;
    if (targets.length === 0) {
      toast.error(t('loadStudentsFirst'));
      return;
    }
    const ok = openStudentIdCardWindow(targets, cardSchool, cardOptions);
    if (!ok) {
      toast.error(t('allowPopups'));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/dashboard/students')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <IdCard className="h-6 w-6 text-primary" />
              {t('title')}
            </h1>
            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={handlePrint}
            disabled={selectedStudents.length === 0}
            className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" />
            {t('printCards')} ({selectedStudents.length})
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-12 items-start">
        {/* Left column: Student selection + Customization */}
        <div className="space-y-6 xl:col-span-7">
          {/* 1. Student Selection */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                {t('selectStudents')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="id-class">{t('class')}</Label>
                  <select
                    id="id-class"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className={selectClass}
                    disabled={configLoading}
                  >
                    <option value="">{t('allClasses')}</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-section">{t('section')}</Label>
                  <select
                    id="id-section"
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                    className={selectClass}
                    disabled={configLoading}
                  >
                    <option value="">{t('allSections')}</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-session">{t('session')}</Label>
                  <select
                    id="id-session"
                    value={sessionFilter}
                    onChange={(e) => setSessionFilter(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">{t('allSessions')}</option>
                    {sessions.map((ses) => (
                      <option key={ses._id} value={ses.name}>{ses.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-search">{t('searchStudent')}</Label>
                  <div className="relative">
                    <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-3" />
                    <Input
                      id="id-search"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') loadFilteredStudents();
                      }}
                      placeholder={t('searchPlaceholder')}
                      className="pl-8"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  onClick={loadFilteredStudents}
                  disabled={loadingStudents}
                  variant="secondary"
                  className="gap-2"
                >
                  {loadingStudents ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Users className="h-4 w-4" />
                  )}
                  {t('loadStudents')}
                </Button>

                {students.length > 0 && (
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>
                      {t('selectedCount', {
                        selected: selectedIds.size,
                        total: students.length,
                      })}
                    </span>
                    <Button type="button" size="sm" variant="outline" onClick={toggleAll}>
                      {selectedIds.size === students.length ? t('deselectAll') : t('selectAll')}
                    </Button>
                  </div>
                )}
              </div>

              {students.length > 0 && (
                <div className="max-h-56 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                  {students.map((s, idx) => {
                    const checked = selectedIds.has(s._id);
                    const isPreviewed = idx === previewIndex;
                    return (
                      <div
                        key={s._id}
                        className={cn(
                          'flex items-center justify-between gap-3 px-3 py-2 text-sm transition-colors',
                          isPreviewed ? 'bg-primary/5' : 'hover:bg-muted/40'
                        )}
                      >
                        <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudent(s._id)}
                            className="h-4 w-4 rounded border-border accent-primary shrink-0"
                          />
                          {s.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={s.photoUrl}
                              alt={s.name}
                              className="h-8 w-8 rounded-full object-cover border border-border shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-xs font-semibold shrink-0">
                              {s.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium truncate">{s.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {s.class ? `Class ${s.class}` : ''}
                              {s.section ? ` (${s.section})` : ''}
                              {s.rollNo ? ` · Roll ${s.rollNo}` : ''}
                              {s.studentId ? ` · ID ${s.studentId}` : ''}
                            </p>
                          </div>
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          variant={isPreviewed ? 'default' : 'ghost'}
                          className="h-7 px-2.5 text-xs shrink-0"
                          onClick={() => setPreviewIndex(idx)}
                        >
                          {t('previewBtn')}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Front Card Design & Content */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('frontSettings')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="motto">{t('schoolMotto')}</Label>
                  <Input
                    id="motto"
                    value={prefs.motto}
                    onChange={(e) => setPrefs((p) => ({ ...p, motto: e.target.value }))}
                    placeholder='"Promised To Ensure Quality Education."'
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cardTitle">{t('badgeText')}</Label>
                  <Input
                    id="cardTitle"
                    value={prefs.cardTitle}
                    onChange={(e) => setPrefs((p) => ({ ...p, cardTitle: e.target.value }))}
                    placeholder="ID CARD"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sessionOverride">{t('defaultSession')}</Label>
                  <Input
                    id="sessionOverride"
                    value={prefs.sessionOverride}
                    onChange={(e) => setPrefs((p) => ({ ...p, sessionOverride: e.target.value }))}
                    placeholder="2026"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="principalTitle">{t('authorityTitle')}</Label>
                  <Input
                    id="principalTitle"
                    value={prefs.principalTitle}
                    onChange={(e) => setPrefs((p) => ({ ...p, principalTitle: e.target.value }))}
                    placeholder="Principal"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="principalName">{t('principalName')}</Label>
                  <Input
                    id="principalName"
                    value={prefs.principalName}
                    onChange={(e) => setPrefs((p) => ({ ...p, principalName: e.target.value }))}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sigFile">{t('principalSignature')}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="sigFile"
                      type="file"
                      accept="image/*"
                      onChange={handleSignatureUpload}
                      className="text-xs"
                    />
                    {prefs.principalSignatureUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setPrefs((p) => ({ ...p, principalSignatureUrl: '' }))}
                        aria-label="Remove signature"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Upload className="h-3 w-3" /> {t('sigHint')}
                  </p>
                </div>
              </div>

              {prefs.principalSignatureUrl && (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">{t('sigPreview')}:</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prefs.principalSignatureUrl}
                    alt="Principal signature"
                    className="h-12 object-contain border border-border rounded px-2 bg-white"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showStudentId}
                    onChange={(e) => setPrefs((p) => ({ ...p, showStudentId: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t('showStudentId')}
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showSection}
                    onChange={(e) => setPrefs((p) => ({ ...p, showSection: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t('showSection')}
                </label>
              </div>
            </CardContent>
          </Card>

          {/* 3. Back Card School Details & Terms */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('backSettings')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="schoolNameOverride">{t('schoolName')}</Label>
                  <Input
                    id="schoolNameOverride"
                    value={schoolNameOverride}
                    onChange={(e) => setSchoolNameOverride(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="schoolNameBnOverride">{t('schoolNameBn')}</Label>
                  <Input
                    id="schoolNameBnOverride"
                    value={schoolNameBnOverride}
                    onChange={(e) => setSchoolNameBnOverride(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="schoolAddressOverride">{t('schoolAddress')}</Label>
                  <Input
                    id="schoolAddressOverride"
                    value={schoolAddressOverride}
                    onChange={(e) => setSchoolAddressOverride(e.target.value)}
                    placeholder="School address"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="schoolContactOverride">{t('schoolContact')}</Label>
                  <Input
                    id="schoolContactOverride"
                    value={schoolContactOverride}
                    onChange={(e) => setSchoolContactOverride(e.target.value)}
                    placeholder="01XXXXXXXXX"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">{t('schoolEmail')}</Label>
                  <Input
                    id="email"
                    value={prefs.email}
                    onChange={(e) => setPrefs((p) => ({ ...p, email: e.target.value }))}
                    placeholder="info@school.edu.bd"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="website">{t('schoolWebsite')}</Label>
                  <Input
                    id="website"
                    value={prefs.website}
                    onChange={(e) => setPrefs((p) => ({ ...p, website: e.target.value }))}
                    placeholder="www.school.edu.bd"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="backHeading">{t('backHeading')}</Label>
                  <Input
                    id="backHeading"
                    value={prefs.backHeading}
                    onChange={(e) => setPrefs((p) => ({ ...p, backHeading: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="validUntil">{t('validUntil')}</Label>
                  <Input
                    id="validUntil"
                    value={prefs.validUntil}
                    onChange={(e) => setPrefs((p) => ({ ...p, validUntil: e.target.value }))}
                    placeholder="e.g. 31 Dec 2026"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="instructions">{t('instructionsLabel')}</Label>
                <textarea
                  id="instructions"
                  rows={3}
                  value={prefs.instructionsText}
                  onChange={(e) => setPrefs((p) => ({ ...p, instructionsText: e.target.value }))}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
              </div>

              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showGuardianOnBack}
                    onChange={(e) => setPrefs((p) => ({ ...p, showGuardianOnBack: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t('showGuardianOnBack')}
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showInstructionsOnBack}
                    onChange={(e) => setPrefs((p) => ({ ...p, showInstructionsOnBack: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t('showInstructionsOnBack')}
                </label>
              </div>
            </CardContent>
          </Card>

          {/* 4. Print Layout & Theme Colors */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                {t('layoutAndColors')}
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1"
                onClick={() => setPrefs((p) => ({ ...p, ...DEFAULT_COLORS }))}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('resetColors')}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="layoutMode">{t('printLayout')}</Label>
                  <select
                    id="layoutMode"
                    value={prefs.layout}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, layout: e.target.value as IdCardLayoutMode }))
                    }
                    className={selectClass}
                  >
                    <option value="front-back-pair">{t('layoutPair')}</option>
                    <option value="duplex-sheets">{t('layoutDuplex')}</option>
                    <option value="front-only">{t('layoutFrontOnly')}</option>
                    <option value="back-only">{t('layoutBackOnly')}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cardSize">{t('cardSize')}</Label>
                  <select
                    id="cardSize"
                    value={prefs.cardSize}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, cardSize: e.target.value as IdCardSizeMode }))
                    }
                    className={selectClass}
                  >
                    <option value="cr80">{t('sizeCr80')}</option>
                    <option value="large">{t('sizeLarge')}</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showCutMarks}
                    onChange={(e) => setPrefs((p) => ({ ...p, showCutMarks: e.target.checked }))}
                    className="h-4 w-4 accent-primary"
                  />
                  {t('showCutMarks')}
                </label>
                {prefs.layout === 'duplex-sheets' && (
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.mirrorBackForDuplex}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, mirrorBackForDuplex: e.target.checked }))
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    {t('mirrorDuplex')}
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
                <label className="space-y-1 text-xs font-medium">
                  <span>{t('colorHeader')}</span>
                  <input
                    type="color"
                    value={prefs.primaryColor}
                    onChange={(e) => setPrefs((p) => ({ ...p, primaryColor: e.target.value }))}
                    className="block h-9 w-full cursor-pointer rounded border border-input bg-background p-1"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  <span>{t('colorAccent1')}</span>
                  <input
                    type="color"
                    value={prefs.accentOrange}
                    onChange={(e) => setPrefs((p) => ({ ...p, accentOrange: e.target.value }))}
                    className="block h-9 w-full cursor-pointer rounded border border-input bg-background p-1"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  <span>{t('colorAccent2')}</span>
                  <input
                    type="color"
                    value={prefs.accentGreen}
                    onChange={(e) => setPrefs((p) => ({ ...p, accentGreen: e.target.value }))}
                    className="block h-9 w-full cursor-pointer rounded border border-input bg-background p-1"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  <span>{t('colorBadge')}</span>
                  <input
                    type="color"
                    value={prefs.badgeColor}
                    onChange={(e) => setPrefs((p) => ({ ...p, badgeColor: e.target.value }))}
                    className="block h-9 w-full cursor-pointer rounded border border-input bg-background p-1"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium">
                  <span>{t('colorTitle')}</span>
                  <input
                    type="color"
                    value={prefs.schoolNameColor}
                    onChange={(e) => setPrefs((p) => ({ ...p, schoolNameColor: e.target.value }))}
                    className="block h-9 w-full cursor-pointer rounded border border-input bg-background p-1"
                  />
                </label>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Sticky Live Front + Back Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">{t('livePreview')}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {students.length > 0
                    ? `${previewStudent.name} (${previewIndex + 1} / ${students.length})`
                    : t('samplePreviewHint')}
                </p>
              </div>
              {students.length > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={previewIndex <= 0}
                    onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                    aria-label="Previous student"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={previewIndex >= students.length - 1}
                    onClick={() => setPreviewIndex((i) => Math.min(students.length - 1, i + 1))}
                    aria-label="Next student"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="p-3">
              <div className="rounded-xl bg-muted/40 border border-border overflow-hidden">
                <iframe
                  title="Student ID Card Preview"
                  srcDoc={previewHtml}
                  onLoad={(e) => {
                    const iframe = e.currentTarget;
                    try {
                      const doc = iframe.contentDocument;
                      if (doc?.body) {
                        const h = Math.max(335, doc.body.scrollHeight + 8);
                        iframe.style.height = `${h}px`;
                      }
                    } catch {
                      /* ignore */
                    }
                  }}
                  className="w-full h-[355px] border-0 transition-[height] duration-150"
                />
              </div>
              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  onClick={handlePrint}
                  disabled={selectedStudents.length === 0}
                  className="flex-1 gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  <Printer className="h-4 w-4" />
                  {t('generateAndPrint')} ({selectedStudents.length})
                </Button>
              </div>
              {students.length === 0 && (
                <p className="mt-2 text-xs text-center text-muted-foreground">
                  {t('loadToEnablePrint')}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function StudentIdCardPage() {
  return (
    <FeatureGate
      feature="admitCardsAndIds"
      title="Admit Cards & Student IDs"
      description="Generate printable front & back Student ID cards with school branding, photos, and signatures by upgrading your plan."
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <StudentIdCardContent />
      </Suspense>
    </FeatureGate>
  );
}
