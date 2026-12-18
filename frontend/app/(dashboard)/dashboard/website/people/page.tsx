'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2, Pencil, Download } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { WebsiteModuleGuard } from '@/components/dashboard/website/WebsiteModuleGuard';
import { WebsiteImageInput } from '@/components/dashboard/website/WebsiteImageInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SitePersonItem, SitePersonType } from '@/types/website';

interface ErpTeacher {
  _id: string;
  name: string;
  designation?: string;
  qualification?: string;
  subjects?: string[];
  photoUrl?: string;
  phone?: string;
  email?: string;
}

const PERSON_TABS: { key: SitePersonType; label: string }[] = [
  { key: 'headMessage', label: 'Head Teacher Msg' },
  { key: 'chairmanMessage', label: 'Chairman Msg' },
  { key: 'teacher', label: 'Teachers' },
  { key: 'committee', label: 'Committee' },
  { key: 'staff', label: 'Staff' },
  { key: 'topStudent', label: 'Top Students' },
];

export default function WebsitePeoplePage() {
  return (
    <WebsiteModuleGuard>
      <PeopleContent />
    </WebsiteModuleGuard>
  );
}

function PeopleContent() {
  const { token } = useAuth();
  const [activeType, setActiveType] = useState<SitePersonType>('headMessage');
  const [items, setItems] = useState<SitePersonItem[]>([]);
  const [erpTeachers, setErpTeachers] = useState<ErpTeacher[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    nameBn: '',
    designation: '',
    designationBn: '',
    photoUrl: '',
    message: '',
    messageBn: '',
    qualification: '',
    department: '',
    phone: '',
    tenure: '',
    className: '',
    roll: '',
    achievement: '',
    order: '0',
    isActive: true,
  });

  const resetForm = useCallback(() => {
    setEditingId(null);
    setForm({
      name: '',
      nameBn: '',
      designation: '',
      designationBn: '',
      photoUrl: '',
      message: '',
      messageBn: '',
      qualification: '',
      department: '',
      phone: '',
      tenure: '',
      className: '',
      roll: '',
      achievement: '',
      order: '0',
      isActive: true,
    });
  }, []);

  const loadItems = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: SitePersonItem[] }>(
        `/api/website/people?type=${activeType}`,
        { token }
      );
      if (res.success) setItems(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [token, activeType]);

  useEffect(() => {
    loadItems();
    resetForm();
  }, [loadItems, resetForm]);

  async function openTeacherImport() {
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; data: ErpTeacher[] }>('/api/website/erp-teachers', { token });
      if (res.success) {
        setErpTeachers(res.data || []);
        setShowImport(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to fetch ERP teachers');
    }
  }

  async function importErpTeacher(t: ErpTeacher) {
    if (!token) return;
    try {
      await apiRequest('/api/website/people', {
        method: 'POST',
        body: JSON.stringify({
          type: 'teacher',
          name: t.name,
          designation: t.designation || 'Assistant Teacher',
          qualification: t.qualification || '',
          department: (t.subjects || []).join(', '),
          photoUrl: t.photoUrl || '',
          phone: t.phone || '',
          email: t.email || '',
        }),
        token,
      });
      toast.success(`Added ${t.name}`);
      loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        type: activeType,
        order: Number(form.order) || 0,
      };
      if (editingId) {
        await apiRequest(`/api/website/people/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Updated');
      } else {
        await apiRequest('/api/website/people', {
          method: 'POST',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Added');
      }
      resetForm();
      loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!token || !confirm('Delete this profile?')) return;
    await apiRequest(`/api/website/people/${id}`, { method: 'DELETE', token });
    toast.success('Deleted');
    loadItems();
  }

  const isMessageType = activeType === 'headMessage' || activeType === 'chairmanMessage';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PERSON_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveType(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                activeType === t.key
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeType === 'teacher' && (
          <Button type="button" variant="outline" size="sm" onClick={openTeacherImport}>
            <Download className="w-4 h-4 mr-1.5" /> Import from ERP Teachers
          </Button>
        )}
      </div>

      {showImport && activeType === 'teacher' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between py-3">
            <CardTitle className="text-sm">Select ERP Teachers to Add to Website</CardTitle>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowImport(false)}>Close</Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {erpTeachers.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active teachers found in ERP.</p>
            ) : (
              erpTeachers.map((t) => (
                <div key={t._id} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{t.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{t.designation || 'Teacher'}</p>
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={() => importErpTeacher(t)}>
                    Add
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">{editingId ? 'Edit Entry' : 'Add Entry'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Name (EN) *</label>
                  <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Name (BN)</label>
                  <Input value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} />
                </div>
              </div>

              {activeType !== 'topStudent' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Designation (EN)</label>
                    <Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Designation (BN)</label>
                    <Input value={form.designationBn} onChange={(e) => setForm({ ...form, designationBn: e.target.value })} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Class</label>
                    <Input value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} placeholder="Class 10" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Roll</label>
                    <Input value={form.roll} onChange={(e) => setForm({ ...form, roll: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Result / Merit</label>
                    <Input value={form.achievement} onChange={(e) => setForm({ ...form, achievement: e.target.value })} placeholder="GPA 5.00" />
                  </div>
                </div>
              )}

              <WebsiteImageInput
                label="Photo"
                value={form.photoUrl}
                onChange={(url) => setForm({ ...form, photoUrl: url })}
                folder="people"
              />

              {isMessageType && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Message (BN)</label>
                    <textarea
                      rows={4}
                      value={form.messageBn}
                      onChange={(e) => setForm({ ...form, messageBn: e.target.value })}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Message (EN)</label>
                    <textarea
                      rows={4}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {activeType === 'teacher' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Subject / Dept</label>
                    <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Qualification</label>
                    <Input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} />
                  </div>
                </div>
              )}

              {activeType === 'committee' && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Tenure</label>
                  <Input value={form.tenure} onChange={(e) => setForm({ ...form, tenure: e.target.value })} placeholder="2025 - 2027" />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Order</label>
                  <Input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-xs pt-4">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="accent-primary"
                  />
                  Active
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={saving}>
                  <Plus className="w-4 h-4 mr-1" />
                  {saving ? 'Saving…' : editingId ? 'Update' : 'Add'}
                </Button>
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm}>Cancel</Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">Entries ({items.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground py-8 text-center">Loading…</p>
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No entries yet.</p>
            ) : (
              <div className="space-y-2.5">
                {items.map((p) => (
                  <div key={p._id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {p.photoUrl ? (
                        <img src={p.photoUrl} alt={p.name} className="w-11 h-11 rounded-xl object-cover shrink-0" />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-muted flex items-center justify-center font-bold text-sm shrink-0">
                          {p.name[0]}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{p.nameBn || p.name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {p.designationBn || p.designation || p.className} {p.achievement ? `· ${p.achievement}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingId(p._id);
                          setForm({
                            name: p.name,
                            nameBn: p.nameBn || '',
                            designation: p.designation || '',
                            designationBn: p.designationBn || '',
                            photoUrl: p.photoUrl || '',
                            message: p.message || '',
                            messageBn: p.messageBn || '',
                            qualification: p.qualification || '',
                            department: p.department || '',
                            phone: p.phone || '',
                            tenure: p.tenure || '',
                            className: p.className || '',
                            roll: p.roll || '',
                            achievement: p.achievement || '',
                            order: String(p.order ?? 0),
                            isActive: p.isActive !== false,
                          });
                        }}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(p._id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
