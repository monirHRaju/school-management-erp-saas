'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2, Pencil, Download, Pin } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { WebsiteModuleGuard } from '@/components/dashboard/website/WebsiteModuleGuard';
import { WebsiteImageInput } from '@/components/dashboard/website/WebsiteImageInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SitePostItem, SitePostType } from '@/types/website';

interface ErpNotice {
  _id: string;
  title: string;
  message: string;
  createdAt: string;
}

export default function WebsitePostsPage() {
  return (
    <WebsiteModuleGuard>
      <PostsContent />
    </WebsiteModuleGuard>
  );
}

function PostsContent() {
  const { token } = useAuth();
  const [posts, setPosts] = useState<SitePostItem[]>([]);
  const [filterType, setFilterType] = useState<'all' | SitePostType>('all');
  const [erpNotices, setErpNotices] = useState<ErpNotice[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    type: 'notice' as SitePostType,
    title: '',
    titleBn: '',
    summary: '',
    summaryBn: '',
    body: '',
    bodyBn: '',
    coverImageUrl: '',
    attachmentUrl: '',
    attachmentName: '',
    isPinned: false,
    isPublished: true,
  });

  const resetForm = () => {
    setEditingId(null);
    setForm({
      type: filterType === 'all' ? 'notice' : filterType,
      title: '',
      titleBn: '',
      summary: '',
      summaryBn: '',
      body: '',
      bodyBn: '',
      coverImageUrl: '',
      attachmentUrl: '',
      attachmentName: '',
      isPinned: false,
      isPublished: true,
    });
  };

  const loadPosts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const q = filterType === 'all' ? '' : `?type=${filterType}`;
      const res = await apiRequest<{ success: boolean; data: SitePostItem[] }>(`/api/website/posts${q}`, { token });
      if (res.success) setPosts(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [token, filterType]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  async function openErpNotices() {
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; data: ErpNotice[] }>('/api/website/erp-notices', { token });
      if (res.success) {
        setErpNotices(res.data || []);
        setShowImport(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load ERP notices');
    }
  }

  async function importNotice(noticeId: string) {
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; alreadyImported?: boolean }>(
        `/api/website/posts/import-notice/${noticeId}`,
        { method: 'POST', token }
      );
      toast.success(res.alreadyImported ? 'Already published on website' : 'Notice published to website');
      loadPosts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/api/website/posts/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
          token,
        });
        toast.success('Post updated');
      } else {
        await apiRequest('/api/website/posts', {
          method: 'POST',
          body: JSON.stringify(form),
          token,
        });
        toast.success('Post published');
      }
      resetForm();
      loadPosts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!token || !confirm('Delete this post?')) return;
    await apiRequest(`/api/website/posts/${id}`, { method: 'DELETE', token });
    toast.success('Deleted');
    loadPosts();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {(['all', 'notice', 'news', 'event'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border ${
                filterType === t
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <Button type="button" variant="outline" size="sm" onClick={openErpNotices}>
          <Download className="w-4 h-4 mr-1.5" /> Import from School Notices
        </Button>
      </div>

      {showImport && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between py-3">
            <CardTitle className="text-sm">Import Public ERP School Notices</CardTitle>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowImport(false)}>Close</Button>
          </CardHeader>
          <CardContent className="space-y-2 max-h-60 overflow-y-auto">
            {erpNotices.length === 0 ? (
              <p className="text-xs text-muted-foreground">No &quot;All&quot; target school notices found.</p>
            ) : (
              erpNotices.map((n) => (
                <div key={n._id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{n.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{n.message}</p>
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={() => importNotice(n._id)}>
                    Publish to Website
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
            <CardTitle className="text-base">{editingId ? 'Edit Post' : 'Create Notice / News'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as SitePostType })}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="notice">Notice</option>
                  <option value="news">News / Blog</option>
                  <option value="event">Event</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Title (EN) *</label>
                  <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Title (BN)</label>
                  <Input value={form.titleBn} onChange={(e) => setForm({ ...form, titleBn: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Summary (BN)</label>
                <Input value={form.summaryBn} onChange={(e) => setForm({ ...form, summaryBn: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Full Body (BN)</label>
                <textarea
                  rows={4}
                  value={form.bodyBn}
                  onChange={(e) => setForm({ ...form, bodyBn: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Full Body (EN)</label>
                <textarea
                  rows={3}
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <WebsiteImageInput
                label="Cover Image"
                value={form.coverImageUrl}
                onChange={(url) => setForm({ ...form, coverImageUrl: url })}
                folder="posts"
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">PDF / Attachment URL</label>
                  <Input value={form.attachmentUrl} onChange={(e) => setForm({ ...form, attachmentUrl: e.target.value })} placeholder="https://..." />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Attachment Label</label>
                  <Input value={form.attachmentName} onChange={(e) => setForm({ ...form, attachmentName: e.target.value })} placeholder="Download Routine" />
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={form.isPinned} onChange={(e) => setForm({ ...form, isPinned: e.target.checked })} className="accent-primary" />
                  Pin to top
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} className="accent-primary" />
                  Published
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={saving}>
                  <Plus className="w-4 h-4 mr-1" />
                  {saving ? 'Saving…' : editingId ? 'Update' : 'Publish'}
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
            <CardTitle className="text-base">Published Posts ({posts.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground py-8 text-center">Loading…</p>
            ) : posts.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No posts yet.</p>
            ) : (
              <div className="space-y-2.5">
                {posts.map((p) => (
                  <div key={p._id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="uppercase font-semibold px-1.5 py-0.5 rounded bg-muted">{p.type}</span>
                        {p.isPinned && <Pin className="w-3 h-3 text-amber-500" />}
                        <span>{new Date(p.publishedAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-sm font-semibold truncate mt-0.5">{p.titleBn || p.title}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingId(p._id);
                          setForm({
                            type: p.type,
                            title: p.title,
                            titleBn: p.titleBn || '',
                            summary: p.summary || '',
                            summaryBn: p.summaryBn || '',
                            body: p.body || '',
                            bodyBn: p.bodyBn || '',
                            coverImageUrl: p.coverImageUrl || '',
                            attachmentUrl: p.attachmentUrl || '',
                            attachmentName: p.attachmentName || '',
                            isPinned: p.isPinned,
                            isPublished: p.isPublished !== false,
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
