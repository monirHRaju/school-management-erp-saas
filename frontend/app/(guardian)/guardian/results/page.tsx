'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Award, Calendar, IdCard, Lock, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { useGuardianChild } from '@/context/GuardianChildContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { openAdmitCardWindow, type AdmitCardSchool, type AdmitCardStudent } from '@/lib/admitCard';

interface Child {
  _id: string;
  name: string;
  class: string;
  section?: string;
  rollNo?: string;
}

interface ExamSummary {
  examId: string;
  examName: string;
  term?: string;
  examDate?: string | null;
  session?: string;
  class?: string;
  subjectsCount: number;
  totalMark: number;
  gpa: string;
  isFail: boolean;
  result: 'PASS' | 'FAIL';
}

interface UpcomingExam {
  _id: string;
  name: string;
  term?: string;
  examDate?: string | null;
  session?: string;
  class?: string;
}

interface SubjectResultRow {
  _id: string;
  subject: string;
  writtenMark: number;
  mcqMark: number;
  practicalMark: number;
  totalMark: number;
  grade: string;
  gradePoint: number;
  isFail: boolean;
}

interface ResultDetailPayload {
  student: {
    _id: string;
    name: string;
    nameBn?: string;
    studentId?: string;
    class?: string;
    section?: string;
    shift?: string;
    group?: string;
    session?: string;
    rollNo?: string;
    photoUrl?: string;
    fatherName?: string;
    motherName?: string;
  };
  school: {
    name?: string;
    nameBn?: string;
    address?: string;
    contact?: string;
    logoUrl?: string;
  };
  exam: {
    _id?: string;
    name?: string;
    term?: string;
    examDate?: string | null;
    session?: string;
    class?: string;
  } | null;
  subjects: SubjectResultRow[];
  summary: {
    subjectsCount: number;
    totalMark: number;
    gpa: string;
    isFail: boolean;
    result: 'PASS' | 'FAIL' | null;
    rank: number | null;
    totalParticipants: number | null;
    highestMark: number | null;
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openReportCardWindow(payload: ResultDetailPayload) {
  const { student, school, exam, subjects, summary } = payload;
  const rowsHtml = subjects
    .map(
      (r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td class="left">${escapeHtml(r.subject)}</td>
        <td>${r.writtenMark}</td>
        <td>${r.mcqMark}</td>
        <td>${r.practicalMark}</td>
        <td><strong>${r.totalMark}</strong></td>
        <td><strong>${escapeHtml(r.grade)}</strong></td>
        <td>${Number(r.gradePoint || 0).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const logoHtml = school.logoUrl
    ? `<img src="${escapeHtml(school.logoUrl)}" class="logo" alt="logo" />`
    : '';

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(student.name)} - ${escapeHtml(exam?.name || 'Result')}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #111; margin: 0; padding: 16px; font-size: 12px; }
  .sheet { border: 1.5px solid #222; padding: 18px; }
  .head { display: flex; align-items: center; gap: 14px; border-bottom: 1.5px solid #222; padding-bottom: 12px; }
  .logo { width: 56px; height: 56px; object-fit: contain; }
  .school h1 { margin: 0; font-size: 20px; }
  .school h2 { margin: 2px 0 0; font-size: 14px; font-weight: 500; }
  .school p { margin: 2px 0 0; font-size: 11px; color: #444; }
  .banner { text-align: center; margin: 14px 0; padding: 6px; background: #f4f4f5; border: 1px solid #d4d4d8; font-weight: 700; font-size: 14px; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 14px; margin-bottom: 14px; font-size: 12px; }
  .meta div span { color: #555; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #333; padding: 6px 8px; text-align: center; }
  th { background: #f4f4f5; font-weight: 600; }
  td.left { text-align: left; }
  .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 14px; }
  .stat { border: 1px solid #333; padding: 8px; text-align: center; }
  .stat .lbl { font-size: 10px; color: #555; text-transform: uppercase; }
  .stat .val { font-size: 16px; font-weight: 700; margin-top: 2px; }
  .foot { display: flex; justify-content: space-between; margin-top: 44px; padding-top: 6px; }
  .sig { width: 180px; text-align: center; border-top: 1px solid #333; padding-top: 4px; font-size: 11px; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      ${logoHtml}
      <div class="school">
        <h1>${escapeHtml(school.name || 'School')}</h1>
        ${school.nameBn ? `<h2>${escapeHtml(school.nameBn)}</h2>` : ''}
        ${school.address ? `<p>${escapeHtml(school.address)}</p>` : ''}
        ${school.contact ? `<p>Contact: ${escapeHtml(school.contact)}</p>` : ''}
      </div>
    </div>
    <div class="banner">ACADEMIC TRANSCRIPT — ${escapeHtml(exam?.name || 'Exam Result')}${exam?.term ? ` (${escapeHtml(exam.term)})` : ''}</div>
    <div class="meta">
      <div><span>Student:</span> <strong>${escapeHtml(student.name)}</strong></div>
      <div><span>Class:</span> <strong>${escapeHtml(student.class || '—')}${student.section ? ` (${escapeHtml(student.section)})` : ''}</strong></div>
      <div><span>Roll No:</span> <strong>${escapeHtml(student.rollNo || '—')}</strong></div>
      <div><span>Student ID:</span> <strong>${escapeHtml(student.studentId || '—')}</strong></div>
      <div><span>Session:</span> <strong>${escapeHtml(student.session || exam?.session || '—')}</strong></div>
      <div><span>Father:</span> <strong>${escapeHtml(student.fatherName || '—')}</strong></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th class="left">Subject</th>
          <th>Written</th>
          <th>MCQ</th>
          <th>Practical</th>
          <th>Total</th>
          <th>Grade</th>
          <th>GP</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="summary">
      <div class="stat"><div class="lbl">Total Marks</div><div class="val">${summary.totalMark}</div></div>
      <div class="stat"><div class="lbl">GPA</div><div class="val">${escapeHtml(summary.gpa)}</div></div>
      <div class="stat"><div class="lbl">Result</div><div class="val">${escapeHtml(summary.result || '—')}</div></div>
      <div class="stat"><div class="lbl">Class Rank</div><div class="val">${summary.rank != null ? `${summary.rank}${summary.totalParticipants ? ` / ${summary.totalParticipants}` : ''}` : '—'}</div></div>
    </div>
    <div class="foot">
      <div class="sig">Guardian Signature</div>
      <div class="sig">Class Teacher</div>
      <div class="sig">Principal / Headmaster</div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}

function GuardianResultsContent() {
  const t = useTranslations('guardian');
  const { entitlements } = useAuth();
  const { childrenList: children, selectedChildId: selectedChild, setSelectedChildId: setSelectedChild, loadingChildren } = useGuardianChild();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get('studentId') || '';

  const [examsWithResults, setExamsWithResults] = useState<ExamSummary[]>([]);
  const [upcomingExams, setUpcomingExams] = useState<UpcomingExam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [detail, setDetail] = useState<ResultDetailPayload | null>(null);
  const [loadingExams, setLoadingExams] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [printingAdmit, setPrintingAdmit] = useState<string | null>(null);

  const resultsEnabled =
    !entitlements ||
    (Boolean(entitlements.features?.examsAndResults) &&
      entitlements.effectiveSettings?.guardianShowResults !== false);
  const admitCardEnabled = !entitlements || Boolean(entitlements.features?.admitCardsAndIds);

  useEffect(() => {
    if (initialStudentId && children.some((c) => c._id === initialStudentId)) {
      setSelectedChild(initialStudentId);
    }
  }, [initialStudentId, children, setSelectedChild]);

  const handlePrintAdmitCard = useCallback(
    async (examId?: string) => {
      if (!selectedChild || !admitCardEnabled) return;
      const token = getToken();
      if (!token) return;
      setPrintingAdmit(examId || 'default');
      try {
        const qs = examId ? `?examId=${examId}` : '';
        const res = await apiRequest<{
          success: boolean;
          data: {
            student: AdmitCardStudent;
            school: AdmitCardSchool;
            exam: { name?: string; examDate?: string } | null;
          };
        }>(`/api/guardian/children/${selectedChild}/admit-card${qs}`, { token });
        if (res.success && res.data) {
          const examDateStr = res.data.exam?.examDate
            ? new Date(res.data.exam.examDate).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : undefined;
          openAdmitCardWindow([res.data.student], res.data.school || {}, {
            examName: res.data.exam?.name || t('upcomingExams'),
            examDate: examDateStr,
          });
        }
      } finally {
        setPrintingAdmit(null);
      }
    },
    [selectedChild, admitCardEnabled, t]
  );

  const loadExams = useCallback(async () => {
    if (!selectedChild || !resultsEnabled) return;
    const token = getToken();
    if (!token) return;
    setLoadingExams(true);
    setDetail(null);
    setSelectedExamId('');
    try {
      const res = await apiRequest<{
        success: boolean;
        data: { examsWithResults: ExamSummary[]; upcomingExams: UpcomingExam[] };
      }>(`/api/guardian/children/${selectedChild}/exams`, { token });
      if (res.success && res.data) {
        const list = res.data.examsWithResults || [];
        setExamsWithResults(list);
        setUpcomingExams(res.data.upcomingExams || []);
        if (list.length > 0) setSelectedExamId(list[0].examId);
      }
    } catch {
      setExamsWithResults([]);
      setUpcomingExams([]);
    } finally {
      setLoadingExams(false);
    }
  }, [selectedChild, resultsEnabled]);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (!selectedChild || !selectedExamId || !resultsEnabled) return;
    const token = getToken();
    if (!token) return;
    setLoadingDetail(true);
    apiRequest<{ success: boolean; data: ResultDetailPayload }>(
      `/api/guardian/children/${selectedChild}/results?examId=${selectedExamId}`,
      { token }
    )
      .then((res) => {
        if (res.success) setDetail(res.data);
      })
      .catch(() => setDetail(null))
      .finally(() => setLoadingDetail(false));
  }, [selectedChild, selectedExamId, resultsEnabled]);

  if (!resultsEnabled) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-2">
        <Lock className="h-8 w-8 text-muted-foreground/50" />
        <p className="text-base font-medium text-foreground">{t('resultsHiddenTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('resultsHiddenDesc')}</p>
      </div>
    );
  }

  if (loadingChildren) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (children.length === 0) {
    return <p className="text-center text-muted-foreground py-20">{t('noChildrenAccount')}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-bold text-foreground">{t('resultsTitle')}</h2>
        </div>

        {children.length > 1 && (
          <select
            value={selectedChild}
            onChange={(e) => setSelectedChild(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
          >
            {children.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} ({t('class')} {c.class})
              </option>
            ))}
          </select>
        )}
      </div>

      {loadingExams ? (
        <div className="flex items-center justify-center py-14">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : examsWithResults.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center space-y-2">
          <Award className="h-10 w-10 mx-auto text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">{t('noResultsYet')}</p>
        </div>
      ) : (
        <>
          {/* Exam selector pills */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {examsWithResults.map((ex) => {
              const active = ex.examId === selectedExamId;
              return (
                <button
                  key={ex.examId}
                  type="button"
                  onClick={() => setSelectedExamId(ex.examId)}
                  className={`text-left rounded-xl border p-4 transition-colors ${
                    active
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-card hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{ex.examName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {ex.term ? `${ex.term} · ` : ''}{ex.subjectsCount} {t('subjectsLabel')}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        ex.isFail
                          ? 'bg-red-500/10 text-red-500'
                          : 'bg-green-500/10 text-green-600 dark:text-green-400'
                      }`}
                    >
                      {ex.result}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{t('totalMarks')}: <strong className="text-foreground">{ex.totalMark}</strong></span>
                    <span>GPA: <strong className="text-foreground">{ex.gpa}</strong></span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Exam Result Detail */}
          {loadingDetail ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : detail && (
            <div className="space-y-4">
              <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{t('totalMarks')}</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{detail.summary.totalMark}</p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">GPA</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{detail.summary.gpa}</p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{t('status')}</p>
                  <p
                    className={`text-2xl font-bold mt-1 ${
                      detail.summary.isFail ? 'text-red-500' : 'text-green-600 dark:text-green-400'
                    }`}
                  >
                    {detail.summary.result || '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">{t('classRank')}</p>
                  <p className="text-2xl font-bold text-foreground mt-1">
                    {detail.summary.rank != null
                      ? `#${detail.summary.rank}${detail.summary.totalParticipants ? ` / ${detail.summary.totalParticipants}` : ''}`
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
                  <div>
                    <h3 className="font-semibold text-foreground">{detail.exam?.name || t('subjectMarks')}</h3>
                    {detail.summary.highestMark != null && (
                      <p className="text-xs text-muted-foreground">
                        {t('classHighest')}: {detail.summary.highestMark}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openReportCardWindow(detail)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {t('printMarksheet')}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 text-xs">
                        <th className="px-4 py-2.5 text-left text-muted-foreground font-medium">{t('subjectCol')}</th>
                        <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('writtenCol')}</th>
                        <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('mcqCol')}</th>
                        <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('practicalCol')}</th>
                        <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('total')}</th>
                        <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">{t('gradeCol')}</th>
                        <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">GP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.subjects.map((row) => (
                        <tr key={row._id}>
                          <td className="px-4 py-2.5 font-medium text-foreground">{row.subject}</td>
                          <td className="px-4 py-2.5 text-right text-muted-foreground">{row.writtenMark}</td>
                          <td className="px-4 py-2.5 text-right text-muted-foreground">{row.mcqMark}</td>
                          <td className="px-4 py-2.5 text-right text-muted-foreground">{row.practicalMark}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-foreground">{row.totalMark}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                                row.isFail
                                  ? 'bg-red-500/10 text-red-500'
                                  : 'bg-green-500/10 text-green-600 dark:text-green-400'
                              }`}
                            >
                              {row.grade}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right text-foreground">
                            {Number(row.gradePoint || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Upcoming Exams */}
      {upcomingExams.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="border-b border-border px-5 py-3 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground text-sm">{t('upcomingExams')}</h3>
          </div>
          <div className="divide-y divide-border">
            {upcomingExams.map((ex) => (
              <div key={ex._id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">{ex.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {ex.term ? `${ex.term}` : ''}{ex.class ? ` · ${t('class')} ${ex.class}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-muted-foreground">
                    {ex.examDate
                      ? new Date(ex.examDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                      : t('dateTba')}
                  </span>
                  {admitCardEnabled && (
                    <button
                      type="button"
                      onClick={() => handlePrintAdmitCard(ex._id)}
                      disabled={printingAdmit === ex._id}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      <IdCard className="h-3.5 w-3.5 text-primary" />
                      {printingAdmit === ex._id ? t('loadingReceipt') : t('printAdmitCard')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuardianResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <GuardianResultsContent />
    </Suspense>
  );
}
