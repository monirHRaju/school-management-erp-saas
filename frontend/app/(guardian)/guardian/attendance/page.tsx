'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, FilePlus2, Lock, X, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { useGuardianChild } from '@/context/GuardianChildContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';

interface Child {
  _id: string;
  name: string;
  class: string;
  section?: string;
  rollNo?: string;
}

interface AttendanceRecord {
  _id: string;
  date: string;
  status: 'present' | 'absent' | 'late' | 'leave';
}

interface HolidayRecord {
  _id: string;
  date: string;
  name: string;
  description?: string;
}

interface AttendanceSummary {
  totalDays: number;
  present: number;
  late: number;
  absent: number;
  leave: number;
  percentage: number;
}

interface AttendancePayload {
  month: string;
  records: AttendanceRecord[];
  holidays: HolidayRecord[];
  weeklyHolidays: string[];
  summary: AttendanceSummary;
  yearSummary?: AttendanceSummary;
}

interface LeaveRequestItem {
  _id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  createdAt: string;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function currentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function dateKeyUTC(d: string | Date) {
  const dt = new Date(d);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function GuardianAttendanceContent() {
  const t = useTranslations('guardian');
  const { entitlements } = useAuth();
  const { childrenList: children, selectedChildId: selectedChild, setSelectedChildId: setSelectedChild, loadingChildren } = useGuardianChild();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get('studentId') || '';

  const [month, setMonth] = useState(currentYearMonth);
  const [data, setData] = useState<AttendancePayload | null>(null);
  const [loadingAtt, setLoadingAtt] = useState(false);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestItem[]>([]);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveFrom, setLeaveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveTo, setLeaveTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [leaveMsg, setLeaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const attendanceEnabled = !entitlements || entitlements.effectiveSettings?.guardianShowAttendance !== false;

  useEffect(() => {
    if (initialStudentId && children.some((c) => c._id === initialStudentId)) {
      setSelectedChild(initialStudentId);
    }
  }, [initialStudentId, children, setSelectedChild]);

  const loadLeaveRequests = useCallback(async () => {
    if (!selectedChild) return;
    const token = getToken();
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; data: LeaveRequestItem[] }>(
        `/api/guardian/leave-requests?studentId=${selectedChild}`,
        { token }
      );
      if (res.success) setLeaveRequests(res.data || []);
    } catch {
      setLeaveRequests([]);
    }
  }, [selectedChild]);

  useEffect(() => {
    loadLeaveRequests();
  }, [loadLeaveRequests]);

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChild) return;
    const token = getToken();
    if (!token) return;
    setLeaveMsg(null);
    setSubmittingLeave(true);
    try {
      const res = await apiRequest<{ success: boolean; error?: string }>(
        '/api/guardian/leave-requests',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            studentId: selectedChild,
            fromDate: leaveFrom,
            toDate: leaveTo,
            reason: leaveReason.trim(),
          }),
        }
      );
      if (res.success) {
        setLeaveMsg({ type: 'success', text: t('leaveSubmitted') });
        setLeaveReason('');
        await loadLeaveRequests();
        setTimeout(() => setLeaveOpen(false), 800);
      } else {
        setLeaveMsg({ type: 'error', text: res.error || t('somethingWrong') });
      }
    } catch (err) {
      setLeaveMsg({ type: 'error', text: err instanceof Error ? err.message : t('somethingWrong') });
    } finally {
      setSubmittingLeave(false);
    }
  }

  const loadAttendance = useCallback(async () => {
    if (!selectedChild || !attendanceEnabled) return;
    const token = getToken();
    if (!token) return;
    setLoadingAtt(true);
    try {
      const res = await apiRequest<{ success: boolean; data: AttendancePayload }>(
        `/api/guardian/children/${selectedChild}/attendance?month=${month}`,
        { token }
      );
      if (res.success) {
        setData(res.data);
      }
    } catch {
      setData(null);
    } finally {
      setLoadingAtt(false);
    }
  }, [selectedChild, month, attendanceEnabled]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const calendarCells = useMemo(() => {
    const [year, mon] = month.split('-').map(Number);
    const firstWeekday = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();

    const recordMap = new Map<string, AttendanceRecord['status']>();
    (data?.records || []).forEach((r) => recordMap.set(dateKeyUTC(r.date), r.status));

    const holidayMap = new Map<string, HolidayRecord>();
    (data?.holidays || []).forEach((h) => holidayMap.set(dateKeyUTC(h.date), h));

    const weeklySet = new Set(data?.weeklyHolidays || ['Friday']);

    const cells: Array<{
      day: number | null;
      dateKey?: string;
      status?: AttendanceRecord['status'];
      holiday?: HolidayRecord;
      isWeeklyOff?: boolean;
    }> = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(Date.UTC(year, mon - 1, d));
      const key = `${year}-${String(mon).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const weekdayName = WEEKDAY_NAMES[dt.getUTCDay()];
      cells.push({
        day: d,
        dateKey: key,
        status: recordMap.get(key),
        holiday: holidayMap.get(key),
        isWeeklyOff: weeklySet.has(weekdayName),
      });
    }
    return cells;
  }, [month, data]);

  if (!attendanceEnabled) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-2">
        <Lock className="h-8 w-8 text-muted-foreground/50" />
        <p className="text-base font-medium text-foreground">{t('attendanceHiddenTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('attendanceHiddenDesc')}</p>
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

  const summary = data?.summary;
  const yearSummary = data?.yearSummary;
  const [yNum, mNum] = month.split('-').map(Number);
  const monthLabel = new Date(Date.UTC(yNum, mNum - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-bold text-foreground">{t('attendanceTitle')}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <div className="flex items-center rounded-lg border border-border bg-card">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="p-2 text-muted-foreground hover:text-foreground"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="bg-transparent px-2 py-1.5 text-sm text-foreground focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="p-2 text-muted-foreground hover:text-foreground"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setLeaveMsg(null);
              setLeaveOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            {t('applyLeave')}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
          <div className="rounded-xl border border-border bg-card p-4 col-span-2 sm:col-span-1">
            <p className="text-xs text-muted-foreground">{t('attendanceRate')}</p>
            <p className="text-2xl font-bold text-foreground mt-1">{summary.percentage}%</p>
            <p className="text-[11px] text-muted-foreground">
              {summary.present + summary.late}/{summary.totalDays} {t('daysCount')}
            </p>
          </div>
          <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-4">
            <p className="text-xs text-muted-foreground">{t('presentLabel')}</p>
            <p className="text-2xl font-bold text-green-600 dark:text-green-400 mt-1">{summary.present}</p>
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
            <p className="text-xs text-muted-foreground">{t('lateLabel')}</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{summary.late}</p>
          </div>
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
            <p className="text-xs text-muted-foreground">{t('absentLabel')}</p>
            <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">{summary.absent}</p>
          </div>
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
            <p className="text-xs text-muted-foreground">{t('leaveLabel')}</p>
            <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{summary.leave}</p>
          </div>
        </div>
      )}

      {/* Year summary strip */}
      {yearSummary && yearSummary.totalDays > 0 && (
        <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-foreground">
            {t('yearSummaryLabel', { year: String(yNum) })}
          </span>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span>
              <strong className="text-foreground">{yearSummary.percentage}%</strong> ({yearSummary.present + yearSummary.late}/{yearSummary.totalDays})
            </span>
            <span>{t('presentLabel')}: {yearSummary.present}</span>
            <span>{t('lateLabel')}: {yearSummary.late}</span>
            <span>{t('absentLabel')}: {yearSummary.absent}</span>
            <span>{t('leaveLabel')}: {yearSummary.leave}</span>
          </div>
        </div>
      )}

      {/* Calendar Grid */}
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-foreground">{monthLabel}</h3>
          {loadingAtt && (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          )}
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center">
          {SHORT_DAYS.map((d) => (
            <div key={d} className="py-1.5 text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell.day) {
              return <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-lg bg-muted/20" />;
            }

            let boxClass = 'border-border bg-background text-foreground';
            let badgeText = '';

            if (cell.status === 'present') {
              boxClass = 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300';
              badgeText = 'P';
            } else if (cell.status === 'late') {
              boxClass = 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
              badgeText = 'L';
            } else if (cell.status === 'absent') {
              boxClass = 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300';
              badgeText = 'A';
            } else if (cell.status === 'leave') {
              boxClass = 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';
              badgeText = 'Lv';
            } else if (cell.holiday) {
              boxClass = 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300';
              badgeText = 'H';
            } else if (cell.isWeeklyOff) {
              boxClass = 'border-border/60 bg-muted/40 text-muted-foreground';
              badgeText = t('offShort');
            }

            return (
              <div
                key={cell.dateKey}
                title={cell.holiday?.name || (cell.isWeeklyOff ? t('weeklyOff') : cell.status || '')}
                className={`h-14 sm:h-16 rounded-lg border p-1.5 flex flex-col justify-between text-left transition-colors ${boxClass}`}
              >
                <span className="text-xs font-semibold">{cell.day}</span>
                <div className="flex items-center justify-between gap-1">
                  {badgeText && (
                    <span className="text-[10px] font-bold uppercase tracking-wide">{badgeText}</span>
                  )}
                  {cell.holiday && (
                    <span className="hidden sm:inline truncate text-[10px] opacity-80">{cell.holiday.name}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-green-500" /> {t('presentLabel')} (P)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> {t('lateLabel')} (L)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> {t('absentLabel')} (A)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> {t('leaveLabel')} (Lv)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-purple-500" /> {t('holidayLabel')} (H)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" /> {t('weeklyOff')}
          </span>
        </div>
      </div>

      {/* Holidays this month */}
      {data?.holidays && data.holidays.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="border-b border-border px-5 py-3">
            <h3 className="font-semibold text-foreground text-sm">{t('monthHolidays')}</h3>
          </div>
          <div className="divide-y divide-border">
            {data.holidays.map((h) => (
              <div key={h._id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">{h.name}</p>
                  {h.description && <p className="text-xs text-muted-foreground">{h.description}</p>}
                </div>
                <span className="text-xs text-muted-foreground shrink-0">
                  {new Date(h.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Leave Applications History */}
      {leaveRequests.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="border-b border-border px-5 py-3">
            <h3 className="font-semibold text-foreground text-sm">{t('leaveRequestsTitle')}</h3>
          </div>
          <div className="divide-y divide-border">
            {leaveRequests.map((lr) => (
              <div key={lr._id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {new Date(lr.fromDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })}
                    {' → '}
                    {new Date(lr.toDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{lr.reason}</p>
                  {lr.reviewNote && <p className="text-xs text-primary mt-0.5">{lr.reviewNote}</p>}
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 ${
                    lr.status === 'approved'
                      ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                      : lr.status === 'rejected'
                      ? 'bg-red-500/10 text-red-500'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {lr.status === 'approved' ? <CheckCircle2 className="h-3 w-3" /> : lr.status === 'rejected' ? <XCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {lr.status === 'approved' ? t('approvedStatus') : lr.status === 'rejected' ? t('rejectedStatus') : t('pendingStatus')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Leave Application Modal */}
      {leaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">{t('applyLeave')}</h3>
              <button type="button" onClick={() => setLeaveOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitLeave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">{t('fromDateLabel')}</label>
                  <input
                    type="date"
                    required
                    value={leaveFrom}
                    onChange={(e) => setLeaveFrom(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">{t('toDateLabel')}</label>
                  <input
                    type="date"
                    required
                    value={leaveTo}
                    onChange={(e) => setLeaveTo(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">{t('leaveReasonLabel')}</label>
                <textarea
                  rows={3}
                  required
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              {leaveMsg && (
                <p className={`text-xs ${leaveMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>
                  {leaveMsg.text}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeaveOpen(false)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  {t('cancelLabel')}
                </button>
                <button
                  type="submit"
                  disabled={submittingLeave}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {submittingLeave ? t('processing') : t('submitLeaveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuardianAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <GuardianAttendanceContent />
    </Suspense>
  );
}
