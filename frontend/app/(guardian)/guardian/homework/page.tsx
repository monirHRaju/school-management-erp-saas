'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { useGuardianChild, type GuardianChildItem } from '@/context/GuardianChildContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { BookOpen, CheckCircle2, Circle, ChevronDown, ChevronUp, Paperclip, AlertCircle, Clock, Lock } from 'lucide-react';

interface Homework {
  _id: string;
  title: string;
  description: string;
  subject: string;
  class: string;
  section: string;
  group: string;
  due_date: string;
  assigned_date: string;
  attachment_url: string;
  created_by?: { name: string; role: string };
  completedStudentIds?: string[];
}

function isOverdue(due_date: string) {
  return new Date(due_date) < new Date(new Date().toDateString());
}

function isDueToday(due_date: string) {
  return new Date(due_date).toDateString() === new Date().toDateString();
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const SUBJECT_COLORS: Record<string, string> = {
  math: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  english: 'bg-green-500/10 text-green-600 dark:text-green-400',
  science: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
  bangla: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  history: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  default: 'bg-primary/10 text-primary',
};

function subjectColor(subject: string) {
  const key = subject.toLowerCase();
  return SUBJECT_COLORS[key] || SUBJECT_COLORS.default;
}

function GuardianHomeworkContent() {
  const t = useTranslations('guardian');
  const { entitlements } = useAuth();
  const { childrenList: children, selectedChildId, setSelectedChildId } = useGuardianChild();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get('studentId') || '';

  const [childFilter, setChildFilter] = useState(initialStudentId);
  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filterSubject, setFilterSubject] = useState('');
  const [showPast, setShowPast] = useState(false);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const hwEnabled =
    !entitlements ||
    (Boolean(entitlements.features?.homeworkModule) &&
      entitlements.effectiveSettings?.guardianShowHomework !== false);

  useEffect(() => {
    if (initialStudentId && children.some((c) => c._id === initialStudentId)) {
      setChildFilter(initialStudentId);
      setSelectedChildId(initialStudentId);
    } else if (children.length === 1) {
      setChildFilter(children[0]._id);
    }
  }, [initialStudentId, children, setSelectedChildId]);

  useEffect(() => {
    if (!hwEnabled) {
      setLoading(false);
      return;
    }
    const token = getToken();
    if (!token) return;
    setLoading(true);
    const params = new URLSearchParams({ limit: '50', status: 'active' });
    if (childFilter) params.set('studentId', childFilter);
    apiRequest<{ success: boolean; data: Homework[] }>(`/api/homework?${params}`, { token })
      .then((res) => { if (res.success) setHomeworks(res.data || []); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [childFilter, hwEnabled]);

  const matchedChildrenFor = (hw: Homework): GuardianChildItem[] => {
    const pool = childFilter ? children.filter((c) => c._id === childFilter) : children;
    return pool.filter((c) => {
      if (c.class !== hw.class) return false;
      if (hw.section && c.section && hw.section !== c.section) return false;
      if (hw.group && c.group && hw.group !== c.group) return false;
      return true;
    });
  };

  const isHwCompletedForView = (hw: Homework) => {
    const matched = matchedChildrenFor(hw);
    if (matched.length === 0) return false;
    const completedSet = new Set(hw.completedStudentIds || []);
    return matched.every((c) => completedSet.has(c._id));
  };

  async function handleToggleComplete(hwId: string, studentId: string, nextCompleted: boolean) {
    const token = getToken();
    if (!token) return;
    const key = `${hwId}:${studentId}`;
    setTogglingKey(key);
    try {
      const res = await apiRequest<{ success: boolean; data: { completed: boolean } }>(
        `/api/guardian/homework/${hwId}/toggle`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({ studentId, completed: nextCompleted }),
        }
      );
      if (res.success) {
        setHomeworks((prev) =>
          prev.map((hw) => {
            if (hw._id !== hwId) return hw;
            const current = new Set(hw.completedStudentIds || []);
            if (res.data.completed) current.add(studentId);
            else current.delete(studentId);
            return { ...hw, completedStudentIds: Array.from(current) };
          })
        );
      }
    } finally {
      setTogglingKey(null);
    }
  }

  if (!hwEnabled) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-2">
        <Lock className="h-8 w-8 text-muted-foreground/50" />
        <p className="text-base font-medium text-foreground">{t('homeworkHiddenTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('homeworkHiddenDesc')}</p>
      </div>
    );
  }

  const subjects = Array.from(new Set(homeworks.map((h) => h.subject))).sort();

  const filtered = homeworks.filter((h) => {
    if (filterSubject && h.subject !== filterSubject) return false;
    if (!showPast && isOverdue(h.due_date)) return false;
    if (hideCompleted && isHwCompletedForView(h)) return false;
    return true;
  });

  const upcoming = filtered.filter((h) => !isOverdue(h.due_date));
  const overdue = filtered.filter((h) => isOverdue(h.due_date));

  const visibleUpcomingTotal = homeworks.filter((h) => !isOverdue(h.due_date)).length;
  const completedUpcomingTotal = homeworks.filter((h) => !isOverdue(h.due_date) && isHwCompletedForView(h)).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-bold text-foreground">{t('hwTitle')}</h2>
          </div>
          {visibleUpcomingTotal > 0 && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('hwProgress', { done: completedUpcomingTotal, total: visibleUpcomingTotal })}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {children.length > 1 && (
            <select
              value={childFilter}
              onChange={(e) => {
                const v = e.target.value;
                setChildFilter(v);
                if (v) setSelectedChildId(v);
                setFilterSubject('');
              }}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
            >
              <option value="">{t('allChildren')}</option>
              {children.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({t('class')} {c.class})
                </option>
              ))}
            </select>
          )}
          {subjects.length > 0 && (
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
            >
              <option value="">{t('allSubjects')}</option>
              {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          <button
            type="button"
            onClick={() => setHideCompleted((v) => !v)}
            className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
              hideCompleted
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-input text-muted-foreground hover:text-foreground'
            }`}
          >
            {hideCompleted ? t('showingPending') : t('hideCompleted')}
          </button>
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
              showPast
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-input text-muted-foreground hover:text-foreground'
            }`}
          >
            {showPast ? t('hidingPast') : t('showPast')}
          </button>
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-2">
          <BookOpen className="h-10 w-10 opacity-20" />
          <p>{t('noHomework')}</p>
        </div>
      )}

      {/* Upcoming homework */}
      {upcoming.length > 0 && (
        <div className="space-y-2">
          {upcoming.map((hw) => (
            <HomeworkCard
              key={hw._id}
              hw={hw}
              matchedChildren={matchedChildrenFor(hw)}
              showChildBadge={children.length > 1 && !childFilter}
              expanded={expanded === hw._id}
              onToggle={() => setExpanded(expanded === hw._id ? null : hw._id)}
              onToggleComplete={handleToggleComplete}
              togglingKey={togglingKey}
              singleTargetChildId={childFilter || (children.length === 1 ? children[0]._id : '')}
              selectedChildIdFallback={selectedChildId}
            />
          ))}
        </div>
      )}

      {/* Overdue section */}
      {showPast && overdue.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-destructive flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4" /> {t('overdueLabel')} ({overdue.length})
          </h3>
          {overdue.map((hw) => (
            <HomeworkCard
              key={hw._id}
              hw={hw}
              matchedChildren={matchedChildrenFor(hw)}
              showChildBadge={children.length > 1 && !childFilter}
              expanded={expanded === hw._id}
              onToggle={() => setExpanded(expanded === hw._id ? null : hw._id)}
              onToggleComplete={handleToggleComplete}
              togglingKey={togglingKey}
              singleTargetChildId={childFilter || (children.length === 1 ? children[0]._id : '')}
              selectedChildIdFallback={selectedChildId}
              overdue
            />
          ))}
        </div>
      )}
    </div>
  );
}

function HomeworkCard({
  hw,
  matchedChildren,
  showChildBadge,
  expanded,
  onToggle,
  onToggleComplete,
  togglingKey,
  singleTargetChildId,
  overdue = false,
}: {
  hw: Homework;
  matchedChildren: GuardianChildItem[];
  showChildBadge: boolean;
  expanded: boolean;
  onToggle: () => void;
  onToggleComplete: (hwId: string, studentId: string, nextCompleted: boolean) => void;
  togglingKey: string | null;
  singleTargetChildId: string;
  selectedChildIdFallback: string;
  overdue?: boolean;
}) {
  const t = useTranslations('guardian');
  const dueToday = isDueToday(hw.due_date);
  const completedSet = new Set(hw.completedStudentIds || []);
  const allDone = matchedChildren.length > 0 && matchedChildren.every((c) => completedSet.has(c._id));
  const quickTargetId = singleTargetChildId || (matchedChildren.length === 1 ? matchedChildren[0]._id : '');
  const quickDone = quickTargetId ? completedSet.has(quickTargetId) : false;

  return (
    <div
      className={`rounded-xl border bg-card transition-colors ${
        allDone
          ? 'border-green-500/30 bg-green-500/[0.03]'
          : overdue
          ? 'border-destructive/30'
          : dueToday
          ? 'border-amber-400/40'
          : 'border-border'
      }`}
    >
      <div className="flex items-start justify-between px-4 py-3.5 gap-3">
        {quickTargetId && (
          <button
            type="button"
            onClick={() => onToggleComplete(hw._id, quickTargetId, !quickDone)}
            disabled={togglingKey === `${hw._id}:${quickTargetId}`}
            aria-label={quickDone ? t('markPending') : t('markDone')}
            title={quickDone ? t('markPending') : t('markDone')}
            className="mt-0.5 shrink-0 text-muted-foreground hover:text-primary transition-colors disabled:opacity-50"
          >
            {quickDone ? (
              <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
            ) : (
              <Circle className="h-5 w-5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onToggle}
          className="flex flex-1 items-start justify-between text-left gap-3 cursor-pointer select-none active:bg-muted/30 min-w-0"
          style={{ WebkitTapHighlightColor: 'transparent' }}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className={`mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${subjectColor(hw.subject)}`}>
              {hw.subject}
            </span>
            <div className="min-w-0">
              <p className={`font-medium truncate ${allDone ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                {hw.title}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('class')} {hw.class}{hw.section ? ` — ${t('section')} ${hw.section}` : ''}{hw.group ? ` (${hw.group})` : ''}
                {showChildBadge && matchedChildren.length > 0 ? ` · ${matchedChildren.map((c) => c.name).join(', ')}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <div className={`flex items-center gap-1 text-xs font-medium ${
                allDone
                  ? 'text-green-600 dark:text-green-400'
                  : overdue
                  ? 'text-destructive'
                  : dueToday
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'text-muted-foreground'
              }`}>
                <Clock className="h-3 w-3" />
                {allDone ? t('doneLabel') : dueToday ? t('dueToday') : overdue ? t('overdueLabel') : formatDate(hw.due_date)}
              </div>
              {(dueToday || overdue) && !allDone && (
                <p className="text-[10px] text-muted-foreground">{formatDate(hw.due_date)}</p>
              )}
            </div>
            {expanded
              ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
              : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
            }
          </div>
        </button>
      </div>

      {expanded && (
        <div className="border-t border-border px-4 py-4 space-y-3">
          <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{hw.description}</p>
          {hw.attachment_url && (
            <a
              href={hw.attachment_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            >
              <Paperclip className="h-3.5 w-3.5" /> {t('viewAttachment')}
            </a>
          )}

          {matchedChildren.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {matchedChildren.map((child) => {
                const done = completedSet.has(child._id);
                const busy = togglingKey === `${hw._id}:${child._id}`;
                return (
                  <button
                    key={child._id}
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleComplete(hw._id, child._id, !done)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                      done
                        ? 'border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-300'
                        : 'border-border bg-background text-foreground hover:border-primary/40'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                    {matchedChildren.length > 1
                      ? `${child.name}: ${done ? t('doneLabel') : t('markDone')}`
                      : done
                      ? t('completedStatus')
                      : t('markDone')}
                  </button>
                );
              })}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            {hw.created_by ? `${t('postedBy', { name: hw.created_by.name, role: hw.created_by.role })} · ` : ''}
            {t('assigned')} {formatDate(hw.assigned_date || hw.due_date)} · {t('dueLabel')} {formatDate(hw.due_date)}
          </p>
        </div>
      )}
    </div>
  );
}

export default function GuardianHomeworkPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <GuardianHomeworkContent />
    </Suspense>
  );
}
