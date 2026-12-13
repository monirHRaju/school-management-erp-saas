'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  History,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Eye,
  AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { useAcademicConfig } from '@/lib/useAcademicConfig';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

type PromotionBasis = 'annual' | 'exam' | 'manual';
type PromotionAction = 'promote' | 'repeat' | 'graduated' | 'skip';

interface SessionOption {
  _id: string;
  name: string;
  year: string;
  status: 'active' | 'inactive';
}

interface ExamOption {
  _id: string;
  name: string;
  session: string;
  class: string;
  term: string;
}

interface AcademicClassInfo {
  _id: string;
  name: string;
  order?: number;
  nextClass?: string;
  tuitionFee?: number;
  sessionFee?: number;
}

interface PreviewItem {
  studentId: string;
  studentCode: string;
  name: string;
  nameBn: string;
  photoUrl: string;
  currentSession: string;
  currentClass: string;
  currentSection: string;
  currentShift: string;
  currentGroup: string;
  currentRollNo: string;
  currentMonthlyFee: number | null;
  examSummary: {
    total: number;
    gpa: string;
    hasFail: boolean;
    result: 'PASS' | 'FAIL';
    rank: number;
  } | null;
  suggestedAction: PromotionAction;
  suggestedTargetClass: string;
  suggestedRollNo: string;
  meritRollNo: string | null;
  sequentialRollNo: string;
  alreadyPromotedToTarget: boolean;
}

interface EditableRow extends PreviewItem {
  action: PromotionAction;
  targetClass: string;
  targetSection: string;
  targetRollNo: string;
  note: string;
}

interface PreviewResponse {
  meta: {
    fromSession: string;
    fromClass: string;
    fromSection: string;
    targetSession: string;
    basis: PromotionBasis;
    examId: string | null;
    examName: string;
    examsAndResultsEnabled: boolean;
    defaultNextClass: string;
    classes: AcademicClassInfo[];
    summary: {
      total: number;
      passed: number;
      failed: number;
      noResult: number;
    };
  };
  items: PreviewItem[];
}

interface PromotionBatchSummary {
  _id: string;
  fromSession: string;
  fromClass: string;
  fromSection: string;
  targetSession: string;
  basis: PromotionBasis;
  examName: string;
  feeOptions: { updateMonthlyFee: boolean; generateSessionFee: boolean };
  summary: {
    promoted: number;
    repeated: number;
    graduated: number;
    skipped: number;
    feesCreated: number;
  };
  status: 'completed' | 'rolled_back';
  createdBy?: { _id: string; name: string; email?: string } | null;
  rolledBackBy?: { _id: string; name: string; email?: string } | null;
  rolledBackAt?: string | null;
  createdAt: string;
}

interface PromotionBatchDetail extends PromotionBatchSummary {
  items: {
    student_id: string;
    studentName: string;
    action: 'promoted' | 'repeated' | 'graduated';
    previousState: { session?: string; class?: string; section?: string; rollNo?: string };
    nextState: { session?: string; class?: string; section?: string; rollNo?: string; status?: string };
  }[];
}

const selectClass =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function PromoteStudentsContent() {
  const searchParams = useSearchParams();
  const { token, user, hasFeature } = useAuth();
  const { classes: configClasses, sections } = useAcademicConfig();

  const canManage = user?.role === 'admin' || user?.role === 'staff';
  const isAdmin = user?.role === 'admin';
  const examsEnabled = hasFeature('examsAndResults');

  const [activeTab, setActiveTab] = useState<'promote' | 'history'>('promote');

  // Academic dropdown data
  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [exams, setExams] = useState<ExamOption[]>([]);
  const [classDetails, setClassDetails] = useState<AcademicClassInfo[]>([]);
  const [metaLoading, setMetaLoading] = useState(true);

  // Step 1: Source & target selection
  const [fromSession, setFromSession] = useState(() => searchParams.get('fromSession') || '');
  const [fromClass, setFromClass] = useState(() => searchParams.get('fromClass') || '');
  const [fromSection, setFromSection] = useState(() => searchParams.get('fromSection') || '');
  const [targetSession, setTargetSession] = useState('');
  const [basis, setBasis] = useState<PromotionBasis>(() => {
    const q = searchParams.get('basis');
    if (q === 'annual' || q === 'exam' || q === 'manual') return q;
    return 'annual';
  });
  const [examId, setExamId] = useState('');

  // Step 2: Preview & editable rows
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewMeta, setPreviewMeta] = useState<PreviewResponse['meta'] | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [bulkNextClass, setBulkNextClass] = useState('');
  const [bulkSection, setBulkSection] = useState('__keep__');

  // Step 3: Fee options & execution
  const [updateMonthlyFee, setUpdateMonthlyFee] = useState(true);
  const [generateSessionFee, setGenerateSessionFee] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [lastResult, setLastResult] = useState<{
    batchId: string;
    fromSession: string;
    fromClass: string;
    targetSession: string;
    summary: PromotionBatchSummary['summary'];
  } | null>(null);

  // History tab state
  const [historyLoading, setHistoryLoading] = useState(false);
  const [batches, setBatches] = useState<PromotionBatchSummary[]>([]);
  const [detailBatch, setDetailBatch] = useState<PromotionBatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [undoTarget, setUndoTarget] = useState<PromotionBatchSummary | null>(null);
  const [undoing, setUndoing] = useState(false);

  // Ensure basis respects plan entitlements
  useEffect(() => {
    if (!examsEnabled && (basis === 'annual' || basis === 'exam')) {
      setBasis('manual');
    }
  }, [examsEnabled, basis]);

  // Load sessions, classes (with order/nextClass/fees), and exams
  useEffect(() => {
    if (!token) return;
    let active = true;
    const loadMeta = async () => {
      setMetaLoading(true);
      try {
        const [sessRes, clsRes, examRes] = await Promise.all([
          apiRequest<{ success: boolean; data: SessionOption[] }>('/api/academic/sessions', { token }),
          apiRequest<{ success: boolean; data: AcademicClassInfo[] }>('/api/academic/classes?status=active', { token }),
          examsEnabled
            ? apiRequest<{ success: boolean; data: ExamOption[] }>('/api/exams?status=active', { token }).catch(() => ({
                success: false,
                data: [] as ExamOption[],
              }))
            : Promise.resolve({ success: true, data: [] as ExamOption[] }),
        ]);
        if (!active) return;
        setSessions(sessRes.data || []);
        setClassDetails(clsRes.data || []);
        setExams(examRes.data || []);
      } catch (e) {
        if (active) toast.error(e instanceof Error ? e.message : 'Failed to load academic options');
      } finally {
        if (active) setMetaLoading(false);
      }
    };
    loadMeta();
    return () => {
      active = false;
    };
  }, [token, examsEnabled]);

  const classOptions = useMemo(() => {
    if (classDetails.length > 0) return classDetails.map((c) => c.name);
    return configClasses;
  }, [classDetails, configClasses]);

  const classInfoMap = useMemo(() => {
    return new Map(classDetails.map((c) => [c.name, c]));
  }, [classDetails]);

  // Sort exams matching selected session/class to the top
  const sortedExams = useMemo(() => {
    return [...exams].sort((a, b) => {
      const aScore =
        (fromSession && a.session === fromSession ? 2 : 0) +
        (fromClass && a.class === fromClass ? 1 : 0);
      const bScore =
        (fromSession && b.session === fromSession ? 2 : 0) +
        (fromClass && b.class === fromClass ? 1 : 0);
      return bScore - aScore;
    });
  }, [exams, fromSession, fromClass]);

  const fetchHistory = useCallback(async () => {
    if (!token) return;
    setHistoryLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: PromotionBatchSummary[] }>(
        '/api/promotions/history',
        { token }
      );
      setBatches(res.data || []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load promotion history');
    } finally {
      setHistoryLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistory();
    }
  }, [activeTab, fetchHistory]);

  const handleLoadPreview = async () => {
    if (!fromSession || !fromClass) {
      toast.error('Please select From Session and From Class.');
      return;
    }
    if (basis === 'exam' && !examId) {
      toast.error('Please select a specific exam.');
      return;
    }
    setLoadingPreview(true);
    setLastResult(null);
    try {
      const params = new URLSearchParams({
        fromSession,
        fromClass,
        basis,
      });
      if (fromSection) params.set('fromSection', fromSection);
      if (targetSession) params.set('targetSession', targetSession);
      if (basis === 'exam' && examId) params.set('examId', examId);

      const res = await apiRequest<{ success: boolean; data: PreviewResponse }>(
        `/api/promotions/preview?${params.toString()}`,
        { token: token ?? undefined }
      );

      const meta = res.data.meta;
      setPreviewMeta(meta);
      setBulkNextClass(meta.defaultNextClass || '');
      setBulkSection('__keep__');

      const editable: EditableRow[] = (res.data.items || []).map((it) => ({
        ...it,
        action: it.suggestedAction,
        targetClass: it.suggestedTargetClass,
        targetSection: it.currentSection,
        targetRollNo: it.suggestedRollNo,
        note: '',
      }));
      setRows(editable);

      if (editable.length === 0) {
        toast('No active students found in this session and class.', { icon: 'ℹ️' });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to preview promotion list');
    } finally {
      setLoadingPreview(false);
    }
  };

  // Live summary counts from current editable rows
  const selectionSummary = useMemo(() => {
    const counts = { promote: 0, repeat: 0, graduated: 0, skip: 0 };
    for (const r of rows) {
      counts[r.action] += 1;
    }
    return counts;
  }, [rows]);

  const updateRow = (studentId: string, patch: Partial<EditableRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.studentId !== studentId) return r;
        const next = { ...r, ...patch };
        if (patch.action === 'repeat' && !patch.targetClass) {
          next.targetClass = fromClass;
        } else if (patch.action === 'promote' && !next.targetClass) {
          next.targetClass = bulkNextClass || previewMeta?.defaultNextClass || '';
        }
        return next;
      })
    );
  };

  // Bulk helpers
  const applyDefaultNextClassToPromoted = (cls: string) => {
    setBulkNextClass(cls);
    setRows((prev) =>
      prev.map((r) => (r.action === 'promote' ? { ...r, targetClass: cls } : r))
    );
  };

  const applySectionToActive = (sec: string) => {
    setBulkSection(sec);
    setRows((prev) =>
      prev.map((r) => {
        if (r.action === 'skip' || r.action === 'graduated') return r;
        return {
          ...r,
          targetSection: sec === '__keep__' ? r.currentSection : sec,
        };
      })
    );
  };

  const handleAssignRollsByMerit = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        targetRollNo: r.meritRollNo || r.sequentialRollNo,
      }))
    );
    toast.success('Assigned new roll numbers by exam merit rank.');
  };

  const handleKeepCurrentRolls = () => {
    setRows((prev) => prev.map((r) => ({ ...r, targetRollNo: r.currentRollNo })));
    toast.success('Restored current roll numbers.');
  };

  const handleResetByResult = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        action: r.suggestedAction,
        targetClass:
          r.suggestedAction === 'promote'
            ? bulkNextClass || r.suggestedTargetClass
            : r.suggestedTargetClass,
        targetRollNo: r.suggestedRollNo,
      }))
    );
    toast.success('Applied result-based promotion defaults.');
  };

  const handleMarkAllAction = (action: PromotionAction) => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        action,
        targetClass:
          action === 'promote'
            ? bulkNextClass || previewMeta?.defaultNextClass || r.targetClass
            : action === 'repeat'
            ? fromClass
            : r.targetClass,
      }))
    );
  };

  const validateBeforeExecute = () => {
    if (!targetSession) {
      toast.error('Please select Target Session before confirming.');
      return false;
    }
    const nonSkipped = rows.filter((r) => r.action !== 'skip');
    if (nonSkipped.length === 0) {
      toast.error('At least one student must be set to Promote, Repeat, or Graduated.');
      return false;
    }
    const missingTarget = rows.find((r) => r.action === 'promote' && !r.targetClass.trim());
    if (missingTarget) {
      toast.error(`Please select a target class for ${missingTarget.name}.`);
      return false;
    }
    return true;
  };

  const handleExecutePromotion = async () => {
    if (!token) return;
    setExecuting(true);
    try {
      const payload = {
        fromSession,
        fromClass,
        fromSection,
        targetSession,
        basis: previewMeta?.basis || basis,
        examId: previewMeta?.examId || undefined,
        feeOptions: {
          updateMonthlyFee,
          generateSessionFee,
        },
        items: rows.map((r) => ({
          studentId: r.studentId,
          action: r.action,
          targetClass: r.targetClass,
          targetSection: r.targetSection,
          targetRollNo: r.targetRollNo,
          totalMark: r.examSummary?.total,
          gpa: r.examSummary?.gpa,
          rank: r.examSummary?.rank,
          result: r.examSummary?.result,
          note: r.note,
        })),
      };

      const res = await apiRequest<{
        success: boolean;
        data: { batchId: string; summary: PromotionBatchSummary['summary'] };
      }>('/api/promotions/execute', {
        method: 'POST',
        body: JSON.stringify(payload),
        token,
      });

      setConfirmOpen(false);
      setLastResult({
        batchId: res.data.batchId,
        fromSession,
        fromClass,
        targetSession,
        summary: res.data.summary,
      });
      setRows([]);
      setPreviewMeta(null);
      toast.success('Student promotion completed successfully!');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Promotion execution failed');
    } finally {
      setExecuting(false);
    }
  };

  const handleViewBatchDetail = async (batchId: string) => {
    if (!token) return;
    setDetailLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: PromotionBatchDetail }>(
        `/api/promotions/history/${batchId}`,
        { token }
      );
      setDetailBatch(res.data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load batch details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUndoBatch = async () => {
    if (!token || !undoTarget) return;
    setUndoing(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        data: { restoredCount: number; deletedFeesCount: number };
      }>(`/api/promotions/undo/${undoTarget._id}`, {
        method: 'POST',
        body: JSON.stringify({}),
        token,
      });
      toast.success(
        `Rolled back ${res.data.restoredCount} student(s)${
          res.data.deletedFeesCount ? ` and removed ${res.data.deletedFeesCount} unpaid fee(s)` : ''
        }.`
      );
      setUndoTarget(null);
      fetchHistory();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Undo failed');
    } finally {
      setUndoing(false);
    }
  };

  if (!canManage) {
    return (
      <div className="space-y-4">
        <Link href="/dashboard/students">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Back to Students
          </Button>
        </Link>
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Only administrators and staff can promote students.
          </CardContent>
        </Card>
      </div>
    );
  }

  const targetFeePreviewClass = bulkNextClass ? classInfoMap.get(bulkNextClass) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard/students">
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <GraduationCap className="h-6 w-6 text-violet-600 dark:text-violet-400" />
              Student Promotion
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5 ml-10">
            Promote passed students to the next class, retain repeating students, or graduate final-year students in a new session.
          </p>
        </div>

        <div className="flex items-center gap-2 ml-10 sm:ml-0">
          <Button
            variant={activeTab === 'promote' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('promote')}
            className="gap-1.5"
          >
            <Sparkles className="h-4 w-4" />
            Promote Class
          </Button>
          <Button
            variant={activeTab === 'history' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('history')}
            className="gap-1.5"
          >
            <History className="h-4 w-4" />
            History
          </Button>
        </div>
      </div>

      {activeTab === 'promote' ? (
        <>
          {/* Completion Success Banner */}
          {lastResult && (
            <Card className="border-emerald-500/40 bg-emerald-500/5">
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-base">
                      Promotion Complete: {lastResult.fromClass} ({lastResult.fromSession}) → {lastResult.targetSession}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      Promoted: <strong>{lastResult.summary.promoted}</strong> · Repeated:{' '}
                      <strong>{lastResult.summary.repeated}</strong> · Graduated:{' '}
                      <strong>{lastResult.summary.graduated}</strong> · Skipped:{' '}
                      <strong>{lastResult.summary.skipped}</strong> · Session Fees Created:{' '}
                      <strong>{lastResult.summary.feesCreated}</strong>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 print:hidden">
                  <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
                    <Printer className="h-4 w-4" /> Print
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setActiveTab('history')} className="gap-1.5">
                    <History className="h-4 w-4" /> View History
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 1: Source & Target Configuration */}
          <Card className="print:hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
                  1
                </span>
                Select Source Class, Target Session &amp; Basis
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>
                    From Session <span className="text-destructive">*</span>
                  </Label>
                  <select
                    value={fromSession}
                    onChange={(e) => setFromSession(e.target.value)}
                    className={selectClass}
                    disabled={metaLoading}
                  >
                    <option value="">Select session...</option>
                    {sessions.map((s) => (
                      <option key={s._id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>
                    From Class <span className="text-destructive">*</span>
                  </Label>
                  <select
                    value={fromClass}
                    onChange={(e) => setFromClass(e.target.value)}
                    className={selectClass}
                    disabled={metaLoading}
                  >
                    <option value="">Select class...</option>
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>From Section (Optional)</Label>
                  <select
                    value={fromSection}
                    onChange={(e) => setFromSection(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">All Sections</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>
                    Target New Session <span className="text-destructive">*</span>
                  </Label>
                  <select
                    value={targetSession}
                    onChange={(e) => setTargetSession(e.target.value)}
                    className={selectClass}
                    disabled={metaLoading}
                  >
                    <option value="">Select target session...</option>
                    {sessions.map((s) => (
                      <option key={s._id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {sessions.length === 0 && !metaLoading && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  No academic sessions found. Create your current and new sessions in{' '}
                  <Link href="/dashboard/settings/academic/sessions" className="underline font-medium">
                    Academic Settings → Sessions
                  </Link>
                  .
                </p>
              )}

              {fromSession && targetSession && fromSession === targetSession && (
                <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Target session is the same as From Session. Usually you should select the new academic session (e.g., 2027).
                </p>
              )}

              {/* Basis Selection */}
              <div className="space-y-2 pt-1">
                <Label>Promotion Basis</Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={!examsEnabled}
                    onClick={() => setBasis('annual')}
                    className={cn(
                      'flex flex-col items-start rounded-lg border p-3 text-left transition-all',
                      basis === 'annual'
                        ? 'border-violet-600 bg-violet-600/10 ring-1 ring-violet-600'
                        : 'border-border hover:bg-muted/50',
                      !examsEnabled && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-sm font-semibold flex items-center gap-1.5">
                        <Award className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                        Annual Result
                      </span>
                      {!examsEnabled && <Lock className="h-3.5 w-3.5 text-amber-500" />}
                    </div>
                    <span className="text-xs text-muted-foreground mt-1">
                      Uses overall annual GPA &amp; pass/fail settings across exams.
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!examsEnabled}
                    onClick={() => setBasis('exam')}
                    className={cn(
                      'flex flex-col items-start rounded-lg border p-3 text-left transition-all',
                      basis === 'exam'
                        ? 'border-violet-600 bg-violet-600/10 ring-1 ring-violet-600'
                        : 'border-border hover:bg-muted/50',
                      !examsEnabled && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-sm font-semibold flex items-center gap-1.5">
                        <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        Specific Exam
                      </span>
                      {!examsEnabled && <Lock className="h-3.5 w-3.5 text-amber-500" />}
                    </div>
                    <span className="text-xs text-muted-foreground mt-1">
                      Uses pass/fail &amp; merit rank from a single final exam.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBasis('manual')}
                    className={cn(
                      'flex flex-col items-start rounded-lg border p-3 text-left transition-all',
                      basis === 'manual'
                        ? 'border-violet-600 bg-violet-600/10 ring-1 ring-violet-600'
                        : 'border-border hover:bg-muted/50'
                    )}
                  >
                    <span className="text-sm font-semibold flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Manual / All Students
                    </span>
                    <span className="text-xs text-muted-foreground mt-1">
                      Promote or graduate all students manually without exam results.
                    </span>
                  </button>
                </div>
              </div>

              {basis === 'exam' && examsEnabled && (
                <div className="max-w-sm space-y-1.5">
                  <Label>
                    Select Exam <span className="text-destructive">*</span>
                  </Label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Choose an exam...</option>
                    {sortedExams.map((ex) => (
                      <option key={ex._id} value={ex._id}>
                        {ex.name}
                        {ex.session ? ` (${ex.session}` : ''}
                        {ex.class ? ` · ${ex.class}` : ''}
                        {ex.session ? ')' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-1">
                <Button onClick={handleLoadPreview} disabled={loadingPreview} className="gap-2">
                  {loadingPreview ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Load Students for Promotion
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Review & Adjust Table */}
          {previewMeta && (
            <Card>
              <CardHeader className="pb-3 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
                      2
                    </span>
                    Review Students ({rows.length})
                  </CardTitle>

                  {/* Result & Selection Summary Badges */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {previewMeta.basis !== 'manual' && (
                      <>
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                          Passed: {previewMeta.summary.passed}
                        </Badge>
                        <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
                          Failed: {previewMeta.summary.failed}
                        </Badge>
                        {previewMeta.summary.noResult > 0 && (
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30">
                            No Result: {previewMeta.summary.noResult}
                          </Badge>
                        )}
                        <span className="text-muted-foreground">|</span>
                      </>
                    )}
                    <Badge variant="secondary">Promoting: {selectionSummary.promote}</Badge>
                    <Badge variant="secondary">Repeating: {selectionSummary.repeat}</Badge>
                    <Badge variant="secondary">Graduating: {selectionSummary.graduated}</Badge>
                    <Badge variant="outline">Skipped: {selectionSummary.skip}</Badge>
                  </div>
                </div>

                {/* Bulk Toolbar */}
                {rows.length > 0 && (
                  <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3 print:hidden">
                    <div className="space-y-1 min-w-44">
                      <Label className="text-xs">Default Next Class (for Promote)</Label>
                      <select
                        value={bulkNextClass}
                        onChange={(e) => applyDefaultNextClassToPromoted(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                      >
                        <option value="">Select next class...</option>
                        {classOptions.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1 min-w-40">
                      <Label className="text-xs">Target Section</Label>
                      <select
                        value={bulkSection}
                        onChange={(e) => applySectionToActive(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                      >
                        <option value="__keep__">Keep Current Section</option>
                        <option value="">Blank / None</option>
                        {sections.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      {previewMeta.basis !== 'manual' && (
                        <>
                          <Button type="button" size="sm" variant="outline" onClick={handleResetByResult}>
                            Reset by Result
                          </Button>
                          <Button type="button" size="sm" variant="outline" onClick={handleAssignRollsByMerit}>
                            Roll by Merit Rank
                          </Button>
                        </>
                      )}
                      <Button type="button" size="sm" variant="outline" onClick={handleKeepCurrentRolls}>
                        Keep Current Rolls
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => handleMarkAllAction('promote')}>
                        Promote All
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => handleMarkAllAction('graduated')}>
                        Graduate All
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => handleMarkAllAction('skip')}>
                        Skip All
                      </Button>
                    </div>
                  </div>
                )}
              </CardHeader>

              <CardContent className="p-0">
                {rows.length === 0 ? (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    No active students found in {previewMeta.fromClass} ({previewMeta.fromSession}).
                  </div>
                ) : (
                  <div className="overflow-x-auto border-t">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
                          <th className="px-3 py-2.5 text-left font-medium">SL</th>
                          <th className="px-3 py-2.5 text-left font-medium">Student</th>
                          <th className="px-3 py-2.5 text-left font-medium">Current</th>
                          {previewMeta.basis !== 'manual' && (
                            <th className="px-3 py-2.5 text-center font-medium">Exam Result</th>
                          )}
                          <th className="px-3 py-2.5 text-left font-medium">Action</th>
                          <th className="px-3 py-2.5 text-left font-medium">Target Class</th>
                          <th className="px-3 py-2.5 text-left font-medium">Target Section</th>
                          <th className="px-3 py-2.5 text-left font-medium w-28">New Roll</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, idx) => {
                          const isDisabledTarget = r.action === 'skip' || r.action === 'graduated';
                          return (
                            <tr
                              key={r.studentId}
                              className={cn(
                                'border-b last:border-0 transition-colors',
                                r.action === 'skip'
                                  ? 'opacity-60 bg-muted/20'
                                  : 'hover:bg-muted/30'
                              )}
                            >
                              <td className="px-3 py-2.5 text-muted-foreground">{idx + 1}</td>
                              <td className="px-3 py-2.5">
                                <div className="font-medium">{r.name}</div>
                                <div className="text-xs text-muted-foreground flex items-center gap-2">
                                  {r.studentCode && <span className="font-mono">ID: {r.studentCode}</span>}
                                  {r.alreadyPromotedToTarget && (
                                    <span className="text-amber-600 dark:text-amber-400 font-medium">
                                      Already promoted to {targetSession}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                                {r.currentClass}
                                {r.currentSection ? ` · ${r.currentSection}` : ''}
                                {r.currentRollNo ? ` · Roll ${r.currentRollNo}` : ''}
                              </td>
                              {previewMeta.basis !== 'manual' && (
                                <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                  {r.examSummary ? (
                                    <div className="inline-flex flex-col items-center gap-0.5">
                                      <span
                                        className={cn(
                                          'inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                          r.examSummary.result === 'PASS'
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-destructive/15 text-destructive'
                                        )}
                                      >
                                        {r.examSummary.result} · Rank #{r.examSummary.rank}
                                      </span>
                                      <span className="text-[11px] text-muted-foreground">
                                        Total {r.examSummary.total} · GPA {r.examSummary.gpa}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                      No Result
                                    </span>
                                  )}
                                </td>
                              )}
                              <td className="px-3 py-2.5">
                                <select
                                  value={r.action}
                                  onChange={(e) =>
                                    updateRow(r.studentId, { action: e.target.value as PromotionAction })
                                  }
                                  className="h-9 rounded-md border border-input bg-background px-2 text-xs font-medium"
                                >
                                  <option value="promote">Promote</option>
                                  <option value="repeat">Repeat</option>
                                  <option value="graduated">Graduated</option>
                                  <option value="skip">Skip</option>
                                </select>
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  value={r.targetClass}
                                  disabled={isDisabledTarget}
                                  onChange={(e) => updateRow(r.studentId, { targetClass: e.target.value })}
                                  className="h-9 rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                                >
                                  <option value="">
                                    {r.action === 'graduated'
                                      ? 'Graduating'
                                      : r.action === 'skip'
                                      ? 'Skipped'
                                      : 'Select class...'}
                                  </option>
                                  {classOptions.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  value={r.targetSection}
                                  disabled={isDisabledTarget}
                                  onChange={(e) => updateRow(r.studentId, { targetSection: e.target.value })}
                                  className="h-9 rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                                >
                                  <option value="">None</option>
                                  {sections.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2.5">
                                <Input
                                  value={r.targetRollNo}
                                  disabled={isDisabledTarget}
                                  onChange={(e) => updateRow(r.studentId, { targetRollNo: e.target.value })}
                                  placeholder="Roll"
                                  className="h-9 w-24 text-xs"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Step 3: Fee Options & Execute */}
          {previewMeta && rows.length > 0 && (
            <Card className="print:hidden">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
                    3
                  </span>
                  Fee Options &amp; Confirm Promotion
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
                    <input
                      type="checkbox"
                      checked={updateMonthlyFee}
                      onChange={(e) => setUpdateMonthlyFee(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-input accent-violet-600"
                    />
                    <div className="space-y-0.5">
                      <span className="text-sm font-medium block">
                        Update monthly tuition fee from target class
                      </span>
                      <span className="text-xs text-muted-foreground block">
                        Sets each promoted/repeating student&apos;s monthly fee to the target class&apos;s Tuition Fee (if &gt; 0); keeps existing fee when target class fee is 0.
                        {targetFeePreviewClass && (targetFeePreviewClass.tuitionFee ?? 0) > 0 && (
                          <strong className="block mt-0.5 text-foreground">
                            {targetFeePreviewClass.name} Tuition Fee: ৳{' '}
                            {targetFeePreviewClass.tuitionFee!.toLocaleString()}
                          </strong>
                        )}
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
                    <input
                      type="checkbox"
                      checked={generateSessionFee}
                      onChange={(e) => setGenerateSessionFee(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-input accent-violet-600"
                    />
                    <div className="space-y-0.5">
                      <span className="text-sm font-medium block">
                        Generate Session Fee for {targetSession || 'new session'}
                      </span>
                      <span className="text-xs text-muted-foreground block">
                        Auto-creates an unpaid &ldquo;Session Fee ({targetSession || 'new session'})&rdquo; from the target class&apos;s Session Fee (if &gt; 0), without duplicating existing fees. Previous unpaid dues remain intact.
                        {targetFeePreviewClass && (targetFeePreviewClass.sessionFee ?? 0) > 0 && (
                          <strong className="block mt-0.5 text-foreground">
                            {targetFeePreviewClass.name} Session Fee: ৳{' '}
                            {targetFeePreviewClass.sessionFee!.toLocaleString()}
                          </strong>
                        )}
                      </span>
                    </div>
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t">
                  <p className="text-sm text-muted-foreground">
                    Ready to process{' '}
                    <strong className="text-foreground">
                      {selectionSummary.promote + selectionSummary.repeat + selectionSummary.graduated}
                    </strong>{' '}
                    student(s) from{' '}
                    <strong className="text-foreground">
                      {fromClass} ({fromSession})
                    </strong>{' '}
                    →{' '}
                    <strong className="text-foreground">
                      {targetSession || 'Select target session'}
                    </strong>
                    .
                  </p>
                  <Button
                    type="button"
                    disabled={executing}
                    onClick={() => {
                      if (validateBeforeExecute()) setConfirmOpen(true);
                    }}
                    className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                  >
                    Confirm &amp; Execute Promotion
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        /* Promotion History Tab */
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              Promotion History
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchHistory} disabled={historyLoading}>
              Refresh
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto border-t">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-3 text-left font-medium">Date</th>
                    <th className="px-4 py-3 text-left font-medium">Transition</th>
                    <th className="px-4 py-3 text-left font-medium">Basis</th>
                    <th className="px-4 py-3 text-left font-medium">Summary</th>
                    <th className="px-4 py-3 text-center font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                      </td>
                    </tr>
                  ) : batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        No promotion batches recorded yet.
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => (
                      <tr key={b._id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                          <div>{new Date(b.createdAt).toLocaleDateString('en-GB')}</div>
                          <div>{b.createdBy?.name || 'System'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">
                            {b.fromClass} ({b.fromSession}) → {b.targetSession}
                          </div>
                          {b.fromSection && (
                            <div className="text-xs text-muted-foreground">Section: {b.fromSection}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 capitalize text-xs">
                          {b.basis === 'exam' && b.examName ? `Exam: ${b.examName}` : b.basis}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <span className="text-foreground font-medium">{b.summary.promoted}</span> promoted ·{' '}
                          <span className="text-foreground font-medium">{b.summary.repeated}</span> repeated ·{' '}
                          <span className="text-foreground font-medium">{b.summary.graduated}</span> graduated
                          {b.summary.feesCreated > 0 && ` · ${b.summary.feesCreated} fees`}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge variant={b.status === 'completed' ? 'default' : 'secondary'}>
                            {b.status === 'completed' ? 'Completed' : 'Rolled Back'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleViewBatchDetail(b._id)}
                              disabled={detailLoading}
                              className="gap-1"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Details
                            </Button>
                            {isAdmin && b.status === 'completed' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setUndoTarget(b)}
                                className="gap-1 text-destructive hover:text-destructive"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Undo
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Execute Confirmation Dialog */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Student Promotion</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  You are about to process students from{' '}
                  <strong>
                    {fromClass} ({fromSession})
                  </strong>{' '}
                  into session <strong>{targetSession}</strong>:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-foreground">
                  <li>
                    Promote to next class: <strong>{selectionSummary.promote}</strong>
                  </li>
                  <li>
                    Repeat in same class: <strong>{selectionSummary.repeat}</strong>
                  </li>
                  <li>
                    Graduate (status → Graduated): <strong>{selectionSummary.graduated}</strong>
                  </li>
                  <li>
                    Skipped (unchanged): <strong>{selectionSummary.skip}</strong>
                  </li>
                </ul>
                <p className="text-xs text-muted-foreground pt-1">
                  Administrators can roll back this batch from the History tab if no generated session fees have received payments.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={executing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleExecutePromotion();
              }}
              disabled={executing}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {executing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Yes, Promote Students
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch Detail Dialog */}
      <Dialog open={!!detailBatch} onOpenChange={(o) => !o && setDetailBatch(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              Promotion Batch: {detailBatch?.fromClass} ({detailBatch?.fromSession}) → {detailBatch?.targetSession}
            </DialogTitle>
          </DialogHeader>
          {detailBatch && (
            <div className="overflow-y-auto space-y-3 py-2 flex-1">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant={detailBatch.status === 'completed' ? 'default' : 'secondary'}>
                  {detailBatch.status === 'completed' ? 'Completed' : 'Rolled Back'}
                </Badge>
                <span className="text-muted-foreground">
                  Created: {new Date(detailBatch.createdAt).toLocaleString('en-GB')}
                </span>
                {detailBatch.rolledBackAt && (
                  <span className="text-muted-foreground">
                    · Rolled back: {new Date(detailBatch.rolledBackAt).toLocaleString('en-GB')}
                  </span>
                )}
              </div>
              <div className="rounded-md border overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-3 py-2 text-left font-medium">Student</th>
                      <th className="px-3 py-2 text-left font-medium">Action</th>
                      <th className="px-3 py-2 text-left font-medium">From</th>
                      <th className="px-3 py-2 text-left font-medium">To</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailBatch.items.map((it) => (
                      <tr key={it.student_id} className="border-b last:border-0">
                        <td className="px-3 py-2 font-medium">{it.studentName}</td>
                        <td className="px-3 py-2 capitalize">{it.action}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {it.previousState.class} ({it.previousState.session})
                          {it.previousState.rollNo ? ` · Roll ${it.previousState.rollNo}` : ''}
                        </td>
                        <td className="px-3 py-2">
                          {it.action === 'graduated'
                            ? 'Graduated'
                            : `${it.nextState.class} (${it.nextState.session})${
                                it.nextState.rollNo ? ` · Roll ${it.nextState.rollNo}` : ''
                              }`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailBatch(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Undo Batch Confirmation */}
      <AlertDialog open={!!undoTarget} onOpenChange={(o) => !o && setUndoTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Undo Promotion Batch?</AlertDialogTitle>
            <AlertDialogDescription>
              This will restore all students from{' '}
              <strong>
                {undoTarget?.fromClass} ({undoTarget?.fromSession}) → {undoTarget?.targetSession}
              </strong>{' '}
              back to their previous class, session, roll number, and monthly fee, and remove any unpaid Session Fees generated by this batch.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={undoing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleUndoBatch();
              }}
              disabled={undoing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {undoing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Yes, Undo Batch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function PromoteStudentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <PromoteStudentsContent />
    </Suspense>
  );
}
