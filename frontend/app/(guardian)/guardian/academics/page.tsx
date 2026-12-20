'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BookOpen, Calendar, Clock, GraduationCap, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useGuardianChild } from '@/context/GuardianChildContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';

interface SubjectItem {
  _id: string;
  name: string;
  code?: string;
  type?: 'Main' | 'Optional';
  writtenMark?: number;
  mcqMark?: number;
  practicalMark?: number;
}

interface TeacherItem {
  _id: string;
  name: string;
  designation?: string;
  qualification?: string;
  subjects?: string[];
  matchedSubjects?: string[];
  teachesChildClass?: boolean;
  photoUrl?: string;
}

interface HolidayItem {
  _id: string;
  date: string;
  name: string;
  description?: string;
}

interface RoutinePeriod {
  _id?: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}

interface RoutineDay {
  _id: string;
  day: string;
  periods: RoutinePeriod[];
}

interface AcademicsPayload {
  student: {
    _id: string;
    name: string;
    class: string;
    section?: string;
    group?: string;
    session?: string;
  };
  subjects: SubjectItem[];
  teachers: TeacherItem[];
  upcomingHolidays: HolidayItem[];
  weeklyHolidays: string[];
}

function GuardianAcademicsContent() {
  const t = useTranslations('guardian');
  const {
    childrenList: children,
    selectedChildId: selectedChild,
    setSelectedChildId: setSelectedChild,
    loadingChildren,
  } = useGuardianChild();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get('studentId') || '';

  const [data, setData] = useState<AcademicsPayload | null>(null);
  const [routines, setRoutines] = useState<RoutineDay[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialStudentId && children.some((c) => c._id === initialStudentId)) {
      setSelectedChild(initialStudentId);
    }
  }, [initialStudentId, children, setSelectedChild]);

  useEffect(() => {
    if (!selectedChild) return;
    const token = getToken();
    if (!token) return;
    setLoading(true);
    Promise.all([
      apiRequest<{ success: boolean; data: AcademicsPayload }>(
        `/api/guardian/children/${selectedChild}/academics`,
        { token }
      ).catch(() => ({ success: false, data: null as unknown as AcademicsPayload })),
      apiRequest<{ success: boolean; data: { routines: RoutineDay[] } }>(
        `/api/guardian/children/${selectedChild}/routine`,
        { token }
      ).catch(() => ({ success: false, data: { routines: [] as RoutineDay[] } })),
    ])
      .then(([acadRes, routRes]) => {
        if (acadRes.success) setData(acadRes.data);
        if (routRes.success) setRoutines(routRes.data?.routines || []);
      })
      .finally(() => setLoading(false));
  }, [selectedChild]);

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

  const subjects = data?.subjects || [];
  const teachers = data?.teachers || [];
  const holidays = data?.upcomingHolidays || [];
  const weeklyHolidays = data?.weeklyHolidays || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-bold text-foreground">{t('academicsTitle')}</h2>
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

      {loading ? (
        <div className="flex items-center justify-center py-14">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : (
        <>
          {/* Weekly Class Routine */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm">{t('classRoutineTitle')}</h3>
            </div>
            {routines.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">{t('noRoutineConfigured')}</p>
            ) : (
              <div className="divide-y divide-border">
                {routines.map((dayRow) => {
                  const todayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()];
                  const isToday = dayRow.day === todayName;
                  return (
                    <div key={dayRow._id} className={`p-4 space-y-2 ${isToday ? 'bg-primary/[0.03]' : ''}`}>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">{dayRow.day}</span>
                        {isToday && (
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            {t('todayLabel')}
                          </span>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {dayRow.periods.map((p, idx) => (
                          <div key={p._id || idx} className="rounded-lg border border-border bg-background p-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-foreground">{p.subject}</span>
                              {(p.startTime || p.endTime) && (
                                <span className="text-[11px] text-muted-foreground">
                                  {p.startTime}{p.endTime ? ` - ${p.endTime}` : ''}
                                </span>
                              )}
                            </div>
                            {(p.teacherName || p.room) && (
                              <p className="text-muted-foreground mt-0.5">
                                {p.teacherName}{p.teacherName && p.room ? ' · ' : ''}{p.room ? `Room ${p.room}` : ''}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subjects */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground text-sm">
                  {t('classSubjectsTitle', { cls: data?.student?.class || '' })}
                </h3>
              </div>
              <span className="text-xs text-muted-foreground">
                {subjects.length} {t('subjectsLabel')}
              </span>
            </div>
            {subjects.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">{t('noSubjectsConfigured')}</p>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {subjects.map((sub) => {
                  const totalFull =
                    (sub.writtenMark || 0) + (sub.mcqMark || 0) + (sub.practicalMark || 0);
                  return (
                    <div
                      key={sub._id}
                      className="rounded-lg border border-border bg-background p-3.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground text-sm truncate">{sub.name}</p>
                        {sub.code && (
                          <p className="text-xs text-muted-foreground font-mono mt-0.5">
                            {t('subjectCodeLabel')}: {sub.code}
                          </p>
                        )}
                        {totalFull > 0 && (
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {t('fullMarksLabel')}: {totalFull}
                          </p>
                        )}
                      </div>
                      {sub.type && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                            sub.type === 'Optional'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'bg-primary/10 text-primary'
                          }`}
                        >
                          {sub.type}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Teachers Directory */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm">{t('teachersDirectory')}</h3>
            </div>
            {teachers.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">{t('noTeachersListed')}</p>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {teachers.map((tc) => (
                  <div
                    key={tc._id}
                    className={`rounded-lg border p-3.5 flex items-start gap-3 ${
                      tc.teachesChildClass
                        ? 'border-primary/40 bg-primary/[0.03]'
                        : 'border-border bg-background'
                    }`}
                  >
                    {tc.photoUrl ? (
                      <img
                        src={tc.photoUrl}
                        alt={tc.name}
                        className="h-10 w-10 rounded-full object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-sm shrink-0">
                        {(tc.name || '?')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-medium text-foreground text-sm truncate">{tc.name}</p>
                        {tc.teachesChildClass && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                            {t('classSubjectMatch')}
                          </span>
                        )}
                      </div>
                      {tc.designation && (
                        <p className="text-xs text-muted-foreground">{tc.designation}</p>
                      )}
                      {tc.qualification && (
                        <p className="text-[11px] text-muted-foreground">{tc.qualification}</p>
                      )}
                      {tc.subjects && tc.subjects.length > 0 && (
                        <p className="text-[11px] text-foreground/80 mt-1">
                          {tc.subjects.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Academic Holidays */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground text-sm">{t('academicHolidays')}</h3>
              </div>
              {weeklyHolidays.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {t('weeklyOff')}: <strong className="text-foreground">{weeklyHolidays.join(', ')}</strong>
                </span>
              )}
            </div>
            {holidays.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">{t('noUpcomingHolidays')}</p>
            ) : (
              <div className="divide-y divide-border">
                {holidays.map((h) => (
                  <div key={h._id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{h.name}</p>
                      {h.description && (
                        <p className="text-xs text-muted-foreground truncate">{h.description}</p>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">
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
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function GuardianAcademicsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <GuardianAcademicsContent />
    </Suspense>
  );
}
