'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2, Play } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { WebsiteModuleGuard } from '@/components/dashboard/website/WebsiteModuleGuard';
import { WebsiteImageInput } from '@/components/dashboard/website/WebsiteImageInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SiteGalleryEntry } from '@/types/website';

export default function WebsiteGalleryPage() {
  return (
    <WebsiteModuleGuard>
      <GalleryContent />
    </WebsiteModuleGuard>
  );
}

function GalleryContent() {
  const { token } = useAuth();
  const [items, setItems] = useState<SiteGalleryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    mediaType: 'photo' as 'photo' | 'video',
    album: 'General',
    title: '',
    titleBn: '',
    captionBn: '',
    imageUrl: '',
    videoUrl: '',
    order: '0',
  });

  const loadItems = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: SiteGalleryEntry[] }>('/api/website/gallery', { token });
      if (res.success) setItems(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      await apiRequest('/api/website/gallery', {
        method: 'POST',
        body: JSON.stringify({ ...form, order: Number(form.order) || 0 }),
        token,
      });
      toast.success('Added to gallery');
      setForm({
        mediaType: 'photo',
        album: 'General',
        title: '',
        titleBn: '',
        captionBn: '',
        imageUrl: '',
        videoUrl: '',
        order: '0',
      });
      loadItems();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add item');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!token || !confirm('Remove from gallery?')) return;
    await apiRequest(`/api/website/gallery/${id}`, { method: 'DELETE', token });
    toast.success('Removed');
    loadItems();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="text-base">Add Photo or Video</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Type</label>
                <select
                  value={form.mediaType}
                  onChange={(e) => setForm({ ...form, mediaType: e.target.value as 'photo' | 'video' })}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="photo">Photo</option>
                  <option value="video">YouTube Video</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Album</label>
                <Input value={form.album} onChange={(e) => setForm({ ...form, album: e.target.value })} />
              </div>
            </div>

            <WebsiteImageInput
              label={form.mediaType === 'photo' ? 'Photo *' : 'Thumbnail Image (optional)'}
              value={form.imageUrl}
              onChange={(url) => setForm({ ...form, imageUrl: url })}
              folder="gallery"
            />

            {form.mediaType === 'video' && (
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">YouTube Video URL *</label>
                <Input
                  required
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=..."
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Title (BN)</label>
                <Input value={form.titleBn} onChange={(e) => setForm({ ...form, titleBn: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Title (EN)</label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              <Plus className="w-4 h-4 mr-1" /> {saving ? 'Adding…' : 'Add to Gallery'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="text-base">Gallery Items ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No gallery items yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {items.map((item) => (
                <div key={item._id} className="group relative rounded-xl overflow-hidden border border-border bg-muted aspect-[4/3]">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.title || 'Media'} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-800 text-white">
                      <Play className="w-8 h-8" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-black/70 px-2.5 py-1.5 text-white flex items-center justify-between gap-2">
                    <span className="text-xs truncate">{item.titleBn || item.title || item.album}</span>
                    <button
                      type="button"
                      onClick={() => handleDelete(item._id)}
                      className="text-red-400 hover:text-red-300 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
