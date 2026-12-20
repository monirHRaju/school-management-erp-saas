'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, BookOpen, Calendar, CalendarCheck, CreditCard, Bell, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';

interface ChildOverview {
  _id: string;
  studentId?: string;
  name: string;
  nameBn?: string;
  class: string;
  section?: string;
  shift?: string;
  group?: string;
  rollNo?: string;
  photoUrl?: string;
  todayAttendance?: 'present' | 'absent' | 'late' | 'leave' | null;
  monthAttendance?: {
    totalDays: number;
    present: number;
    late: number;
    absent: number;
    leave: number;
    percentage: number;
  } | null;
  fees?: {
    totalDue: number;
    unpaidCount: number;
  } | null;
  homework?: {
    activeCount: number;
    dueTodayCount: number;
    overdueCount: number;
  } | null;
  latestResult?: {
    examId: string;
    examName: string;
    term?: string;
    totalMark: number;
    subjectsCount: number;
    isFail: boolean;
    gpa: string;
  } | null;
}

interface HolidayItem {
  _id: string;
  date: string;
  name: string;
  description?: string;
}

interface OverviewPayload {
  children: ChildOverview[];
  totals: {
    childrenCount: number;
    totalDue: number | null;
    unpaidFeesCount: number | null;
    unreadNoticesCount: number;
    activeHomeworkCount: number | null;
    dueTodayHomeworkCount: number | null;
    overdueHomeworkCount: number | null;
  };
  upcomingHolidays: HolidayItem[];
}

interface NoticeSummary {
  _id: string;
  title: string;
  createdAt: string;
  isRead: boolean;
  created_by?: { name: string; role: string };
}

export default function GuardianDashboard() {
  const { user, entitlements } = useAuth();
  const t = useTranslations('guardian');
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [notices, setNotices] = useState<NoticeSummary[]>([]);
  const [loading, setLoading] = useState(true);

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
  const showNotices = !entitlements || entitlements.features?.schoolNotices !== false;

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    Promise.all([
      apiRequest<{ success: boolean; data: OverviewPayload }>('/api/guardian/overview', { token }),
      showNotices
        ? apiRequest<{ success: boolean; data: NoticeSummary[] }>('/api/school-notices?limit=5', { token }).catch(
            () => ({ success: false, data: [] as NoticeSummary[] })
          )
        : Promise.resolve({ success: true, data: [] as NoticeSummary[] }),
    ])
      .then(([ovRes, noticesRes]) => {
        if (ovRes.success && ovRes.data) setOverview(ovRes.data);
        if (noticesRes.success) setNotices((noticesRes.data || []).slice(0, 5));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [showNotices]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const children = overview?.children || [];
  const totals = overview?.totals;
  const upcomingHolidays = overview?.upcomingHolidays || [];

  const todayBadge = (status: ChildOverview['todayAttendance']) => {
    if (!status) {
      return (
        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {t('todayNotMarked')}
        </span>
      );
    }
    const clsMap: Record<string, string> = {
      present: 'bg-green-500/10 text-green-600 dark:text-green-400',
      late: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      absent: 'bg-red-500/10 text-red-600 dark:text-red-400',
      leave: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    };
    const labelMap: Record<string, string> = {
      present: t('presentLabel'),
      late: t('lateLabel'),
      absent: t('absentLabel'),
      leave: t('leaveLabel'),
    };
    return (
      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${clsMap[status]}`}>
        {t('todayLabel')}: {labelMap[status]}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">
          {t('welcome', { name: user?.name || '' })}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t('subtitle')}
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/guardian/children"
          className="rounded-xl border border-border bg-card p-5 hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-sm">{t('myChildren')}</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="text-3xl font-bold text-foreground mt-1">{totals?.childrenCount ?? children.length}</p>
        </Link>

        {showNotices && (
          <Link
            href="/guardian/notices"
            className="rounded-xl border border-border bg-card p-5 hover:border-primary/40 transition-colors"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-sm">{t('unreadNotices')}</span>
              <Bell className="h-4 w-4 text-primary" />
            </div>
            <p className="text-3xl font-bold text-foreground mt-1">{totals?.unreadNoticesCount ?? 0}</p>
          </Link>
        )}

        {showHomework && (
          <Link
            href="/guardian/homework"
            className="rounded-xl border border-border bg-card p-5 hover:border-primary/40 transition-colors"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-sm">{t('hwTitle')}</span>
              <BookOpen className="h-4 w-4 text-primary" />
            </div>
            <p className="text-3xl font-bold text-foreground mt-1">{totals?.activeHomeworkCount ?? 0}</p>
            {(totals?.dueTodayHomeworkCount || totals?.overdueHomeworkCount) ? (
              <p className="text-xs text-muted-foreground mt-1">
                {totals.dueTodayHomeworkCount ? `${totals.dueTodayHomeworkCount} ${t('dueToday')}` : ''}
                {totals.dueTodayHomeworkCount && totals.overdueHomeworkCount ? ' · ' : ''}
                {totals.overdueHomeworkCount ? `${totals.overdueHomeworkCount} ${t('overdueLabel')}` : ''}
              </p>
            ) : (
              <p className="text-xs text-primary mt-1">{t('viewHomework')}</p>
            )}
          </Link>
        )}

        {showFees && (
          <Link
            href="/guardian/fees"
            className="rounded-xl border border-border bg-card p-5 hover:border-primary/40 transition-colors"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-sm">{t('totalDue')}</span>
              <CreditCard className="h-4 w-4 text-primary" />
            </div>
            <p className={`text-3xl font-bold mt-1 ${(totals?.totalDue ?? 0) > 0 ? 'text-red-500' : 'text-foreground'}`}>
              ৳{(totals?.totalDue ?? 0).toLocaleString()}
            </p>
            <p className="text-xs text-primary mt-1">{t('viewFees')}</p>
          </Link>
        )}
      </div>

      {/* Children cards */}
      {children.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-foreground">{t('myChildren')}</h3>
          <div className="grid gap-4 lg:grid-cols-2">
            {children.map((child) => (
              <div key={child._id} className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/guardian/children/${child._id}`} className="flex items-center gap-3 min-w-0 group">
                    {child.photoUrl ? (
                      <img
                        src={child.photoUrl}
                        alt={child.name}
                        className="h-12 w-12 rounded-full object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg shrink-0">
                        {(child.name || '?')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                        {child.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t('classInfo', { cls: child.class })}
                        {child.section ? ` · ${child.section}` : ''}
                        {child.rollNo ? ` · ${t('rollInfo', { roll: child.rollNo })}` : ''}
                      </p>
                    </div>
                  </Link>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {showAttendance && todayBadge(child.todayAttendance ?? null)}
                    <Link href={`/guardian/children/${child._id}`} className="text-xs text-primary hover:underline">
                      {t('view')}
                    </Link>
                  </div>
                </div>

                {/* Quick metrics per child */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border text-xs">
                  {showAttendance && (
                    <Link
                      href={`/guardian/attendance?studentId=${child._id}`}
                      className="rounded-lg bg-muted/40 p-2.5 hover:bg-muted/70 transition-colors"
                    >
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <CalendarCheck className="h-3.5 w-3.5" />
                        <span>{t('attendanceNavLabel')}</span>
                      </div>
                      <p className="text-sm font-bold text-foreground mt-1">
                        {child.monthAttendance ? `${child.monthAttendance.percentage}%` : '—'}
                      </p>
                    </Link>
                  )}

                  {showHomework && (
                    <Link
                      href={`/guardian/homework?studentId=${child._id}`}
                      className="rounded-lg bg-muted/40 p-2.5 hover:bg-muted/70 transition-colors"
                    >
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{t('hwTitle')}</span>
                      </div>
                      <p className="text-sm font-bold text-foreground mt-1">
                        {child.homework ? child.homework.activeCount : 0}
                      </p>
                    </Link>
                  )}

                  {showResults && (
                    <Link
                      href={`/guardian/results?studentId=${child._id}`}
                      className="rounded-lg bg-muted/40 p-2.5 hover:bg-muted/70 transition-colors"
                    >
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Award className="h-3.5 w-3.5" />
                        <span>{t('resultsNavLabel')}</span>
                      </div>
                      <p className="text-sm font-bold text-foreground mt-1">
                        {child.latestResult ? `GPA ${child.latestResult.gpa}` : '—'}
                      </p>
                    </Link>
                  )}

                  {showFees && (
                    <Link
                      href={`/guardian/fees?studentId=${child._id}`}
                      className="rounded-lg bg-muted/40 p-2.5 hover:bg-muted/70 transition-colors"
                    >
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>{t('due')}</span>
                      </div>
                      <p className={`text-sm font-bold mt-1 ${(child.fees?.totalDue ?? 0) > 0 ? 'text-red-500' : 'text-foreground'}`}>
                        ৳{(child.fees?.totalDue ?? 0).toLocaleString()}
                      </p>
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent notices */}
        {showNotices && notices.length > 0 && (
          <div className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h3 className="font-semibold text-foreground">{t('recentNotices')}</h3>
              <Link href="/guardian/notices" className="text-xs text-primary hover:underline">
                {t('viewAll')}
              </Link>
            </div>
            <div className="divide-y divide-border">
              {notices.map((notice) => (
                <Link
                  key={notice._id}
                  href="/guardian/notices"
                  className="flex items-center justify-between px-5 py-3 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {!notice.isRead && (
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                    )}
                    <p className={`text-sm truncate ${notice.isRead ? 'text-muted-foreground' : 'font-medium text-foreground'}`}>
                      {notice.title}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0 ml-3">
                    {new Date(notice.createdAt).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Upcoming holidays */}
        {upcomingHolidays.length > 0 && (
          <div className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground">{t('upcomingHolidays')}</h3>
              </div>
              {showAttendance && (
                <Link href="/guardian/attendance" className="text-xs text-primary hover:underline">
                  {t('viewCalendar')}
                </Link>
              )}
            </div>
            <div className="divide-y divide-border">
              {upcomingHolidays.map((h) => (
                <div key={h._id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{h.name}</p>
                    {h.description && (
                      <p className="text-xs text-muted-foreground truncate">{h.description}</p>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0 ml-3">
                    {new Date(h.date).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
