'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { useAcademicConfig } from '@/lib/useAcademicConfig';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface PeriodRow {
  periodNo: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}

interface RoutineDoc {
  _id: string;
  class: string;
  section: string;
  day: string;
  periods: PeriodRow[];
}

export default function ClassRoutinesPage() {
  const { token } = useAuth();
  const { classes, sections, classSubjects } = useAcademicConfig();

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedDay, setSelectedDay] = useState('Sunday');
  const [routines, setRoutines] = useState<RoutineDoc[]>([]);
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedClass && classes.length > 0) {
      setSelectedClass(classes[0]);
    }
  }, [classes, selectedClass]);

  const loadRoutines = useCallback(async () => {
    if (!token || !selectedClass) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ class: selectedClass });
      if (selectedSection) qs.set('section', selectedSection);
      const res = await apiRequest<{ success: boolean; data: RoutineDoc[] }>(
        `/api/academic/routines?${qs}`,
        { token }
      );
      if (res.success) setRoutines(res.data || []);
    } catch {
      setRoutines([]);
    } finally {
      setLoading(false);
    }
  }, [token, selectedClass, selectedSection]);

  useEffect(() => {
    loadRoutines();
  }, [loadRoutines]);

  useEffect(() => {
    const match = routines.find(
      (r) => r.day === selectedDay && (r.section || '') === (selectedSection || '')
    );
    setPeriods(
      match?.periods?.length
        ? match.periods.map((p, idx) => ({
            periodNo: p.periodNo || idx + 1,
            startTime: p.startTime || '',
            endTime: p.endTime || '',
            subject: p.subject || '',
            teacherName: p.teacherName || '',
            room: p.room || '',
          }))
        : []
    );
  }, [routines, selectedDay, selectedSection]);

  const subjectsForClass = classSubjects.find((cs) => cs.class === selectedClass)?.subjects || [];

  function addPeriod() {
    setPeriods((prev) => [
      ...prev,
      {
        periodNo: prev.length + 1,
        startTime: '',
        endTime: '',
        subject: subjectsForClass[0] || '',
        teacherName: '',
        room: '',
      },
    ]);
  }

  function updatePeriod(idx: number, field: keyof PeriodRow, value: string | number) {
    setPeriods((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  }

  function removePeriod(idx: number) {
    setPeriods((prev) =>
      prev.filter((_, i) => i !== idx).map((p, i) => ({ ...p, periodNo: i + 1 }))
    );
  }

  async function handleSave() {
    if (!token || !selectedClass) return;
    if (periods.some((p) => !p.subject.trim())) {
      toast.error('Every period requires a subject name.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ success: boolean; error?: string }>(
        '/api/academic/routines',
        {
          method: 'PUT',
          token,
          body: JSON.stringify({
            class: selectedClass,
            section: selectedSection,
            day: selectedDay,
            periods,
          }),
        }
      );
      if (res.success) {
        toast.success(`Saved ${selectedDay} routine for Class ${selectedClass}.`);
        await loadRoutines();
      } else {
        toast.error(res.error || 'Failed to save routine.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save routine.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Weekly Class Routine</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Class</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Section (optional)</label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="">All sections</option>
              {sections.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Day Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-border pb-2">
          {WEEKDAYS.map((day) => {
            const hasPeriods = routines.some(
              (r) => r.day === day && (r.section || '') === (selectedSection || '') && r.periods.length > 0
            );
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  selectedDay === day
                    ? 'bg-primary text-primary-foreground'
                    : hasPeriods
                    ? 'bg-primary/10 text-primary hover:bg-primary/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-3">
            {periods.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                No periods set for {selectedDay}. Click &ldquo;Add Period&rdquo; to create a schedule.
              </p>
            ) : (
              <div className="space-y-2">
                {periods.map((p, idx) => (
                  <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center rounded-lg border border-border p-2.5">
                    <Input
                      type="text"
                      placeholder="Start (09:00)"
                      value={p.startTime}
                      onChange={(e) => updatePeriod(idx, 'startTime', e.target.value)}
                    />
                    <Input
                      type="text"
                      placeholder="End (09:45)"
                      value={p.endTime}
                      onChange={(e) => updatePeriod(idx, 'endTime', e.target.value)}
                    />
                    <Input
                      type="text"
                      placeholder="Subject *"
                      list="routine-subjects"
                      value={p.subject}
                      onChange={(e) => updatePeriod(idx, 'subject', e.target.value)}
                    />
                    <Input
                      type="text"
                      placeholder="Teacher"
                      value={p.teacherName}
                      onChange={(e) => updatePeriod(idx, 'teacherName', e.target.value)}
                    />
                    <Input
                      type="text"
                      placeholder="Room"
                      value={p.room}
                      onChange={(e) => updatePeriod(idx, 'room', e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removePeriod(idx)}
                      className="text-destructive justify-self-end"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <datalist id="routine-subjects">
                  {subjectsForClass.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={addPeriod} className="gap-1">
                <Plus className="h-3.5 w-3.5" /> Add Period
              </Button>
              <Button type="button" size="sm" onClick={handleSave} disabled={saving || !selectedClass} className="gap-1">
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save {selectedDay}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
