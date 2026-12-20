'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Award, BookOpen, CalendarCheck, CreditCard, GraduationCap, IdCard, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';

interface PromotionEntry {
  _id: string;
  fromSession?: string;
  fromClass?: string;
  fromRollNo?: string;
  toSession?: string;
  toClass?: string;
  toRollNo?: string;
  action: 'promoted' | 'repeated' | 'graduated';
  gpa?: string;
  rank?: number;
  promotedAt?: string;
}

interface Student {
  _id: string;
  studentId?: string;
  name: string;
  nameBn?: string;
  class: string;
  section?: string;
  shift?: string;
  group?: string;
  session?: string;
  rollNo?: string;
  status?: string;
  photoUrl?: string;
  bloodGroup?: string;
  fatherName?: string;
  motherName?: string;
  address?: string;
  guardianName?: string;
  guardianPhone?: string;
  dateOfBirth?: string;
  gender?: string;
  promotionHistory?: PromotionEntry[];
}

interface Fee {
  _id: string;
  category: string;
  month?: string;
  description?: string;
  total_fee: number;
  paid_amount: number;
  due_amount: number;
  status: string;
}

interface AttendanceSummary {
  totalDays: number;
  present: number;
  late?: number;
  absent: number;
  leave?: number;
  percentage: number;
}

export default function ChildDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('guardian');
  const { entitlements, school } = useAuth();
  const [student, setStudent] = useState<Student | null>(null);
  const [fees, setFees] = useState<Fee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [showIdCard, setShowIdCard] = useState(false);

  const showFees = !entitlements || entitlements.effectiveSettings?.guardianShowFees !== false;
  const showAttendance = !entitlements || entitlements.effectiveSettings?.guardianShowAttendance !== false;
  const showHomework =
    !entitlements ||
    (Boolean(entitlements.features?.homeworkModule) &&
      entitlements.effectiveSettings?.guardianShowHomework !== false);
  const showResults =
    !entitlements ||
    (Boolean(entitlements.features?.examsAndResults) &&
      entitlements.effectiveSettings?.guardianShowResults !== false);
  const showIdCardFeature = !entitlements || Boolean(entitlements.features?.admitCardsAndIds);

  useEffect(() => {
    const token = getToken();
    if (!token || !id) return;

    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    Promise.all([
      apiRequest<{ success: boolean; data: Student }>(`/api/guardian/children/${id}`, { token }),
      showFees
        ? apiRequest<{ success: boolean; data: Fee[] }>(`/api/guardian/children/${id}/fees`, { token }).catch(
            () => ({ success: false, data: [] as Fee[] })
          )
        : Promise.resolve({ success: true, data: [] as Fee[] }),
      showAttendance
        ? apiRequest<{ success: boolean; data: { summary: AttendanceSummary } }>(
            `/api/guardian/children/${id}/attendance?month=${month}`,
            { token }
          ).catch(() => ({ success: false, data: { summary: null as unknown as AttendanceSummary } }))
        : Promise.resolve({ success: true, data: { summary: null as unknown as AttendanceSummary } }),
    ])
      .then(([studentRes, feesRes, attendanceRes]) => {
        if (studentRes.success) setStudent(studentRes.data);
        if (feesRes.success) setFees(feesRes.data || []);
        if (attendanceRes.success) setAttendance(attendanceRes.data?.summary || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id, showFees, showAttendance]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!student) {
    return <p className="text-center text-muted-foreground py-20">{t('studentNotFound')}</p>;
  }

  const unpaidFees = fees.filter((f) => f.status !== 'paid');
  const totalDue = unpaidFees.reduce((sum, f) => sum + (f.due_amount || 0), 0);

  return (
    <div className="space-y-6">
      <Link href="/guardian/children" className="text-sm text-primary hover:underline inline-block">
        {t('backToChildren')}
      </Link>

      {/* Student profile card */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {student.photoUrl ? (
            <img
              src={student.photoUrl}
              alt={student.name}
              className="h-16 w-16 rounded-full object-cover border border-border shrink-0"
            />
          ) : (
            <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl shrink-0">
              {(student.name || '?')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-foreground">{student.name}</h2>
              {student.status && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    student.status === 'active'
                      ? 'bg-green-500/10 text-green-500'
                      : 'bg-red-500/10 text-red-500'
                  }`}
                >
                  {student.status}
                </span>
              )}
            </div>
            {student.nameBn && <p className="text-sm text-muted-foreground">{student.nameBn}</p>}
            {student.studentId && (
              <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                {t('studentIdLabel')}: {student.studentId}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pt-3 border-t border-border text-sm">
          <div>
            <span className="text-muted-foreground">{t('class')}:</span>{' '}
            <span className="text-foreground font-medium">{student.class}</span>
          </div>
          {student.section && (
            <div>
              <span className="text-muted-foreground">{t('section')}:</span>{' '}
              <span className="text-foreground font-medium">{student.section}</span>
            </div>
          )}
          {student.rollNo && (
            <div>
              <span className="text-muted-foreground">{t('rollNo')}:</span>{' '}
              <span className="text-foreground font-medium">{student.rollNo}</span>
            </div>
          )}
          {student.session && (
            <div>
              <span className="text-muted-foreground">{t('sessionLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.session}</span>
            </div>
          )}
          {student.shift && (
            <div>
              <span className="text-muted-foreground">{t('shiftLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.shift}</span>
            </div>
          )}
          {student.group && (
            <div>
              <span className="text-muted-foreground">{t('groupLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.group}</span>
            </div>
          )}
          {student.gender && (
            <div>
              <span className="text-muted-foreground">{t('genderLabel')}:</span>{' '}
              <span className="text-foreground font-medium capitalize">{student.gender}</span>
            </div>
          )}
          {student.bloodGroup && (
            <div>
              <span className="text-muted-foreground">{t('bloodGroupLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.bloodGroup}</span>
            </div>
          )}
          {student.dateOfBirth && (
            <div>
              <span className="text-muted-foreground">{t('dobLabel')}:</span>{' '}
              <span className="text-foreground font-medium">
                {new Date(student.dateOfBirth).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
          )}
          {student.fatherName && (
            <div>
              <span className="text-muted-foreground">{t('fatherNameLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.fatherName}</span>
            </div>
          )}
          {student.motherName && (
            <div>
              <span className="text-muted-foreground">{t('motherNameLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.motherName}</span>
            </div>
          )}
          {student.address && (
            <div className="col-span-2 sm:col-span-3 lg:col-span-4">
              <span className="text-muted-foreground">{t('addressLabel')}:</span>{' '}
              <span className="text-foreground font-medium">{student.address}</span>
            </div>
          )}
        </div>
      </div>

      {/* Quick navigation links */}
      <div className="flex flex-wrap gap-2">
        {showAttendance && (
          <Link
            href={`/guardian/attendance?studentId=${student._id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/40 transition-colors"
          >
            <CalendarCheck className="h-3.5 w-3.5 text-primary" />
            {t('viewAttendanceCalendar')}
          </Link>
        )}
        {showHomework && (
          <Link
            href={`/guardian/homework?studentId=${student._id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/40 transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5 text-primary" />
            {t('viewHomework')}
          </Link>
        )}
        {showResults && (
          <Link
            href={`/guardian/results?studentId=${student._id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/40 transition-colors"
          >
            <Award className="h-3.5 w-3.5 text-primary" />
            {t('viewResults')}
          </Link>
        )}
        <Link
          href={`/guardian/academics?studentId=${student._id}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/40 transition-colors"
        >
          <GraduationCap className="h-3.5 w-3.5 text-primary" />
          {t('subjectsAndTeachers')}
        </Link>
        {showFees && (
          <Link
            href={`/guardian/fees?studentId=${student._id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:border-primary/40 transition-colors"
          >
            <CreditCard className="h-3.5 w-3.5 text-primary" />
            {t('feesPayment')}
          </Link>
        )}
        {showIdCardFeature && (
          <button
            type="button"
            onClick={() => setShowIdCard((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              showIdCard
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-card text-foreground hover:border-primary/40'
            }`}
          >
            <IdCard className="h-3.5 w-3.5 text-primary" />
            {t('digitalIdCard')}
          </button>
        )}
      </div>

      {/* Digital Student ID Card */}
      {showIdCard && showIdCardFeature && (
        <div className="max-w-sm rounded-2xl border-2 border-primary/30 bg-card overflow-hidden shadow-sm">
          <div className="bg-primary px-4 py-3 text-primary-foreground flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{school?.name || 'School'}</p>
              <p className="text-[10px] uppercase tracking-wider opacity-85">{t('studentIdentityCard')}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const w = window.open('', '_blank', 'width=440,height=620');
                if (!w) return;
                const esc = (v?: string) =>
                  String(v || '—')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;');
                w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(student.name)} ID</title>
                  <style>body{font-family:Segoe UI,Arial,sans-serif;display:flex;justify-content:center;padding:24px;margin:0}
                  .card{width:320px;border:2px solid #1e293b;border-radius:14px;overflow:hidden}
                  .top{background:#1e293b;color:#fff;padding:12px 14px;text-align:center}
                  .top h2{margin:0;font-size:15px}.top p{margin:2px 0 0;font-size:10px;opacity:.85;text-transform:uppercase}
                  .body{padding:16px;text-align:center}
                  .pic{width:84px;height:84px;border-radius:50%;object-fit:cover;border:2px solid #cbd5e1;margin:0 auto 8px;display:block}
                  .init{width:84px;height:84px;border-radius:50%;background:#e2e8f0;color:#1e293b;font-size:28px;font-weight:700;display:flex;align-items:center;justify-content:center;margin:0 auto 8px}
                  .name{font-size:16px;font-weight:700;margin:0}.bn{font-size:12px;color:#475569;margin:2px 0 8px}
                  .grid{text-align:left;font-size:11px;border-top:1px solid #e2e8f0;padding-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:6px 10px}
                  .lbl{color:#64748b}.val{font-weight:600;color:#0f172a}
                  </style></head><body><div class="card"><div class="top"><h2>${esc(school?.name || 'School')}</h2><p>Student Identity Card</p></div>
                  <div class="body">${student.photoUrl ? `<img src="${esc(student.photoUrl)}" class="pic"/>` : `<div class="init">${esc((student.name || '?')[0].toUpperCase())}</div>`}
                  <p class="name">${esc(student.name)}</p>${student.nameBn ? `<p class="bn">${esc(student.nameBn)}</p>` : '<div style="height:6px"></div>'}
                  <div class="grid"><div><span class="lbl">ID:</span> <span class="val">${esc(student.studentId)}</span></div>
                  <div><span class="lbl">Roll:</span> <span class="val">${esc(student.rollNo)}</span></div>
                  <div><span class="lbl">Class:</span> <span class="val">${esc(student.class)}</span></div>
                  <div><span class="lbl">Section:</span> <span class="val">${esc(student.section)}</span></div>
                  <div><span class="lbl">Session:</span> <span class="val">${esc(student.session)}</span></div>
                  <div><span class="lbl">Blood:</span> <span class="val">${esc(student.bloodGroup)}</span></div>
                  <div style="grid-column:span 2"><span class="lbl">Guardian:</span> <span class="val">${esc(student.guardianPhone)}</span></div></div></div></div>
                  <script>window.onload=function(){window.print()}</script></body></html>`);
                w.document.close();
              }}
              className="inline-flex items-center gap-1 rounded-md bg-primary-foreground/15 px-2 py-1 text-[11px] font-medium hover:bg-primary-foreground/25"
            >
              <Printer className="h-3 w-3" /> {t('print')}
            </button>
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-3">
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt={student.name}
                  className="h-16 w-16 rounded-xl object-cover border border-border shrink-0"
                />
              ) : (
                <div className="h-16 w-16 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xl shrink-0">
                  {(student.name || '?')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-foreground truncate">{student.name}</p>
                {student.nameBn && <p className="text-xs text-muted-foreground truncate">{student.nameBn}</p>}
                {student.studentId && (
                  <p className="text-xs font-mono text-primary mt-0.5">ID: {student.studentId}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border text-xs">
              <div><span className="text-muted-foreground">{t('class')}:</span> <strong>{student.class}</strong></div>
              <div><span className="text-muted-foreground">{t('rollNo')}:</span> <strong>{student.rollNo || '—'}</strong></div>
              <div><span className="text-muted-foreground">{t('section')}:</span> <strong>{student.section || '—'}</strong></div>
              <div><span className="text-muted-foreground">{t('bloodGroupLabel')}:</span> <strong>{student.bloodGroup || '—'}</strong></div>
              {student.guardianPhone && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">{t('phoneLabel')}:</span> <strong>{student.guardianPhone}</strong>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick stats */}
      {(showFees || showAttendance) && (
        <div className="grid gap-4 sm:grid-cols-3">
          {showFees && (
            <>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm text-muted-foreground">{t('totalDue')}</p>
                <p className="text-2xl font-bold text-foreground mt-1">৳{totalDue.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm text-muted-foreground">{t('unpaidFeesLabel')}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{unpaidFees.length}</p>
              </div>
            </>
          )}
          {showAttendance && attendance && (
            <Link
              href={`/guardian/attendance?studentId=${student._id}`}
              className="rounded-xl border border-border bg-card p-4 hover:border-primary/40 transition-colors"
            >
              <p className="text-sm text-muted-foreground">{t('thisMonthAttendance')}</p>
              <p className="text-2xl font-bold text-foreground mt-1">{attendance.percentage}%</p>
              <p className="text-xs text-muted-foreground">
                {(attendance.present || 0) + (attendance.late || 0)}/{attendance.totalDays} {t('daysPresent')}
              </p>
            </Link>
          )}
        </div>
      )}

      {/* Fees table */}
      {showFees && fees.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h3 className="font-semibold text-foreground">{t('feesTitle')}</h3>
            <Link href={`/guardian/fees?studentId=${student._id}`} className="text-xs text-primary hover:underline">
              {t('viewAll')}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-medium">{t('category')}</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-medium">{t('month')}</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('total')}</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('due')}</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">{t('status')}</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">{t('action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {fees.map((fee) => (
                  <tr key={fee._id}>
                    <td className="px-4 py-2.5 text-foreground capitalize">{fee.category?.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{fee.month || '-'}</td>
                    <td className="px-4 py-2.5 text-right text-foreground">৳{fee.total_fee?.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right text-foreground">৳{fee.due_amount?.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          fee.status === 'paid'
                            ? 'bg-green-500/10 text-green-500'
                            : fee.status === 'partial'
                            ? 'bg-yellow-500/10 text-yellow-500'
                            : 'bg-red-500/10 text-red-500'
                        }`}
                      >
                        {fee.status === 'paid'
                          ? t('paidStatus')
                          : fee.status === 'partial'
                          ? t('partialStatus')
                          : t('unpaidStatus')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      {fee.status !== 'paid' ? (
                        <Link
                          href={`/guardian/fees?studentId=${student._id}&pay=${fee._id}`}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          {t('payNow')}
                        </Link>
                      ) : (
                        <Link
                          href={`/guardian/fees?studentId=${student._id}`}
                          className="text-xs font-medium text-muted-foreground hover:underline"
                        >
                          {t('viewFeesLink')}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Promotion History */}
      {student.promotionHistory && student.promotionHistory.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="border-b border-border px-5 py-3">
            <h3 className="font-semibold text-foreground">{t('academicHistory')}</h3>
          </div>
          <div className="divide-y divide-border">
            {student.promotionHistory.map((p) => (
              <div key={p._id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-medium text-foreground capitalize">{p.action}</span>
                  <span className="text-muted-foreground">
                    {': '}
                    {p.fromClass}
                    {p.fromSession ? ` (${p.fromSession})` : ''}
                    {' → '}
                    {p.toClass}
                    {p.toSession ? ` (${p.toSession})` : ''}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-3">
                  {p.gpa && <span>GPA: {p.gpa}</span>}
                  {p.rank != null && <span>#{p.rank}</span>}
                  {p.promotedAt && <span>{new Date(p.promotedAt).toLocaleDateString()}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
