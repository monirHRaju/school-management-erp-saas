'use client';

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2, Pencil, ExternalLink } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { WebsiteModuleGuard } from '@/components/dashboard/website/WebsiteModuleGuard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SiteLinkEntry, SitePageEntry } from '@/types/website';

export default function WebsitePagesLinksPage() {
  return (
    <WebsiteModuleGuard>
      <PagesLinksContent />
    </WebsiteModuleGuard>
  );
}

function PagesLinksContent() {
  const { token } = useAuth();
  const [pages, setPages] = useState<SitePageEntry[]>([]);
  const [links, setLinks] = useState<SiteLinkEntry[]>([]);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [savingPage, setSavingPage] = useState(false);
  const [savingLink, setSavingLink] = useState(false);

  const [pageForm, setPageForm] = useState({
    title: '',
    titleBn: '',
    slug: '',
    body: '',
    bodyBn: '',
    menuGroup: 'about' as SitePageEntry['menuGroup'],
    showInMenu: true,
    isPublished: true,
    order: '0',
  });

  const [linkForm, setLinkForm] = useState({
    group: 'important' as 'important' | 'useful' | 'footer',
    label: '',
    labelBn: '',
    url: '',
    order: '0',
  });

  const loadAll = useCallback(async () => {
    if (!token) return;
    const [pRes, lRes] = await Promise.all([
      apiRequest<{ success: boolean; data: SitePageEntry[] }>('/api/website/pages', { token }),
      apiRequest<{ success: boolean; data: SiteLinkEntry[] }>('/api/website/links', { token }),
    ]);
    if (pRes.success) setPages(pRes.data || []);
    if (lRes.success) setLinks(lRes.data || []);
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function savePage(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSavingPage(true);
    try {
      const payload = { ...pageForm, order: Number(pageForm.order) || 0 };
      if (editingPageId) {
        await apiRequest(`/api/website/pages/${editingPageId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Page updated');
      } else {
        await apiRequest('/api/website/pages', {
          method: 'POST',
          body: JSON.stringify(payload),
          token,
        });
        toast.success('Page created');
      }
      setEditingPageId(null);
      setPageForm({
        title: '',
        titleBn: '',
        slug: '',
        body: '',
        bodyBn: '',
        menuGroup: 'about',
        showInMenu: true,
        isPublished: true,
        order: '0',
      });
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save page');
    } finally {
      setSavingPage(false);
    }
  }

  async function deletePage(id: string) {
    if (!token || !confirm('Delete this page?')) return;
    await apiRequest(`/api/website/pages/${id}`, { method: 'DELETE', token });
    toast.success('Page deleted');
    loadAll();
  }

  async function saveLink(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSavingLink(true);
    try {
      await apiRequest('/api/website/links', {
        method: 'POST',
        body: JSON.stringify({ ...linkForm, order: Number(linkForm.order) || 0 }),
        token,
      });
      toast.success('Link added');
      setLinkForm({ group: 'important', label: '', labelBn: '', url: '', order: '0' });
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add link');
    } finally {
      setSavingLink(false);
    }
  }

  async function deleteLink(id: string) {
    if (!token) return;
    await apiRequest(`/api/website/links/${id}`, { method: 'DELETE', token });
    toast.success('Link deleted');
    loadAll();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Custom Pages & Menu */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{editingPageId ? 'Edit Custom Page' : 'Custom Pages & Navbar Menu'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={savePage} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Page Title (EN) *</label>
                <Input required value={pageForm.title} onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })} placeholder="Admission Info" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Page Title (BN)</label>
                <Input value={pageForm.titleBn} onChange={(e) => setPageForm({ ...pageForm, titleBn: e.target.value })} placeholder="ভর্তি তথ্য" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">URL Slug</label>
                <Input value={pageForm.slug} onChange={(e) => setPageForm({ ...pageForm, slug: e.target.value })} placeholder="auto-generated" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Menu Dropdown Group</label>
                <select
                  value={pageForm.menuGroup}
                  onChange={(e) => setPageForm({ ...pageForm, menuGroup: e.target.value as SitePageEntry['menuGroup'] })}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Top Level Link</option>
                  <option value="about">About Dropdown</option>
                  <option value="academic">Academics Dropdown</option>
                  <option value="admission">Admission Dropdown</option>
                  <option value="administration">Administration Dropdown</option>
                  <option value="info">Information Dropdown</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Content (BN)</label>
              <textarea
                rows={4}
                value={pageForm.bodyBn}
                onChange={(e) => setPageForm({ ...pageForm, bodyBn: e.target.value })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Content (EN)</label>
              <textarea
                rows={3}
                value={pageForm.body}
                onChange={(e) => setPageForm({ ...pageForm, body: e.target.value })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={pageForm.showInMenu} onChange={(e) => setPageForm({ ...pageForm, showInMenu: e.target.checked })} className="accent-primary" />
                Show in Navbar
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={pageForm.isPublished} onChange={(e) => setPageForm({ ...pageForm, isPublished: e.target.checked })} className="accent-primary" />
                Published
              </label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={savingPage}>
                <Plus className="w-4 h-4 mr-1" /> {savingPage ? 'Saving…' : editingPageId ? 'Update Page' : 'Create Page'}
              </Button>
              {editingPageId && (
                <Button type="button" variant="outline" onClick={() => setEditingPageId(null)}>Cancel</Button>
              )}
            </div>
          </form>

          <div className="border-t border-border pt-4 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">Existing Pages ({pages.length})</p>
            {pages.map((p) => (
              <div key={p._id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{p.titleBn || p.title}</p>
                  <p className="text-[11px] text-muted-foreground font-mono">/p/{p.slug} {p.menuGroup ? `· ${p.menuGroup}` : ''}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setEditingPageId(p._id);
                      setPageForm({
                        title: p.title,
                        titleBn: p.titleBn || '',
                        slug: p.slug,
                        body: p.body || '',
                        bodyBn: p.bodyBn || '',
                        menuGroup: p.menuGroup || '',
                        showInMenu: p.showInMenu,
                        isPublished: p.isPublished !== false,
                        order: String(p.order ?? 0),
                      });
                    }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => deletePage(p._id)}>
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Important & Useful Links */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Important &amp; Useful External Links</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={saveLink} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Group</label>
              <select
                value={linkForm.group}
                onChange={(e) => setLinkForm({ ...linkForm, group: e.target.value as 'important' | 'useful' | 'footer' })}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="important">Important Links (e.g. Education Board, Ministry)</option>
                <option value="useful">Useful Links (e.g. NCTB, e-Book, Result Portal)</option>
                <option value="footer">Footer Links</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Label (EN) *</label>
                <Input required value={linkForm.label} onChange={(e) => setLinkForm({ ...linkForm, label: e.target.value })} placeholder="Education Board Result" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Label (BN)</label>
                <Input value={linkForm.labelBn} onChange={(e) => setLinkForm({ ...linkForm, labelBn: e.target.value })} placeholder="শিক্ষা বোর্ড ফলাফল" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">URL *</label>
              <Input required value={linkForm.url} onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })} placeholder="https://www.educationboardresults.gov.bd" />
            </div>
            <Button type="submit" disabled={savingLink}>
              <Plus className="w-4 h-4 mr-1" /> {savingLink ? 'Adding…' : 'Add Link'}
            </Button>
          </form>

          <div className="border-t border-border pt-4 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">Saved Links ({links.length})</p>
            {links.map((l) => (
              <div key={l._id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-muted">{l.group}</span>
                    <p className="text-sm font-medium truncate">{l.labelBn || l.label}</p>
                  </div>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:underline truncate max-w-full">
                    {l.url} <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => deleteLink(l._id)}>
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
