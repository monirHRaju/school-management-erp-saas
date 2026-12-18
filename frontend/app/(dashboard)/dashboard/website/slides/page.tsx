'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { WebsiteModuleGuard } from '@/components/dashboard/website/WebsiteModuleGuard';
import { WebsiteImageInput } from '@/components/dashboard/website/WebsiteImageInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SiteSlideItem } from '@/types/website';

const EMPTY_FORM = {
  imageUrl: '',
  title: '',
  titleBn: '',
  subtitle: '',
  subtitleBn: '',
  ctaLabel: '',
  ctaUrl: '',
  order: '0',
  isActive: true,
};

export default function WebsiteSlidesPage() {
  return (
    <WebsiteModuleGuard>
      <SlidesContent />
    </WebsiteModuleGuard>
  );
}

function SlidesContent() {
  const { token } = useAuth();
  const [slides, setSlides] = useState<SiteSlideItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadSlides = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: SiteSlideItem[] }>('/api/website/slides', { token });
      if (res.success) setSlides(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadSlides();
  }, [loadSlides]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const payload = { ...form, order: Number(form.order) || 0 };
      if (editingId) {
        await apiRequest(`/api/website/slides/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Slide updated');
      } else {
        await apiRequest('/api/website/slides', {
          method: 'POST',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Slide added');
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
      loadSlides();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save slide');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!token || !confirm('Delete this slide?')) return;
    try {
      await apiRequest(`/api/website/slides/${id}`, { method: 'DELETE', token });
      toast.success('Slide deleted');
      loadSlides();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  function startEdit(s: SiteSlideItem) {
    setEditingId(s._id);
    setForm({
      imageUrl: s.imageUrl,
      title: s.title || '',
      titleBn: s.titleBn || '',
      subtitle: s.subtitle || '',
      subtitleBn: s.subtitleBn || '',
      ctaLabel: s.ctaLabel || '',
      ctaUrl: s.ctaUrl || '',
      order: String(s.order ?? 0),
      isActive: s.isActive,
    });
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="text-base">{editingId ? 'Edit Slide' : 'Add Hero Slide'}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <WebsiteImageInput
              label="Banner Image *"
              value={form.imageUrl}
              onChange={(url) => setForm({ ...form, imageUrl: url })}
              folder="slides"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Title (BN)</label>
                <Input value={form.titleBn} onChange={(e) => setForm({ ...form, titleBn: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Title (EN)</label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Subtitle (BN)</label>
                <Input value={form.subtitleBn} onChange={(e) => setForm({ ...form, subtitleBn: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Subtitle (EN)</label>
                <Input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Button Label</label>
                <Input value={form.ctaLabel} onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })} placeholder="Admission" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Button URL</label>
                <Input value={form.ctaUrl} onChange={(e) => setForm({ ...form, ctaUrl: e.target.value })} placeholder="/contact" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Order</label>
                <Input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="accent-primary"
              />
              Active on website
            </label>
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={saving}>
                <Plus className="w-4 h-4 mr-1" />
                {saving ? 'Saving…' : editingId ? 'Update Slide' : 'Add Slide'}
              </Button>
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="text-base">Slides ({slides.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading slides…</p>
          ) : slides.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No slides added yet.</p>
          ) : (
            <div className="space-y-3">
              {slides.map((s) => (
                <div key={s._id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <img src={s.imageUrl} alt={s.title || 'Slide'} className="w-24 h-16 rounded-lg object-cover shrink-0 bg-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm truncate">{s.titleBn || s.title || '(Untitled slide)'}</p>
                    <p className="text-xs text-muted-foreground truncate">{s.subtitleBn || s.subtitle}</p>
                    <span className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${s.isActive ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground'}`}>
                      {s.isActive ? `Active · #${s.order}` : 'Hidden'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" onClick={() => startEdit(s)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(s._id)}>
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
  );
}
