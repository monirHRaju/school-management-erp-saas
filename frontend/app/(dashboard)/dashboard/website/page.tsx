'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  ExternalLink,
  Save,
  ArrowUp,
  ArrowDown,
  Globe,
  Eye,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { WebsiteModuleGuard } from '@/components/dashboard/website/WebsiteModuleGuard';
import { WebsiteImageInput } from '@/components/dashboard/website/WebsiteImageInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SiteSettingsData } from '@/types/website';

interface OverviewResponse {
  school: { name: string; nameBn?: string; slug: string; logoUrl?: string; contact?: string; address?: string };
  settings: SiteSettingsData;
  counts: { slides: number; people: number; posts: number; gallery: number; links: number; pages: number };
  statsPreview: { totalStudents: number; totalTeachers: number; totalStaff: number; totalClasses: number };
  previewToken: string;
}

const COLOR_PRESETS = [
  { name: 'Academic Teal', primary: '#0f766e', accent: '#d97706' },
  { name: 'Royal Navy', primary: '#1e3a8a', accent: '#e11d48' },
  { name: 'Forest Emerald', primary: '#047857', accent: '#f59e0b' },
  { name: 'Indigo Slate', primary: '#4338ca', accent: '#0ea5e9' },
  { name: 'Maroon Heritage', primary: '#881337', accent: '#ca8a04' },
];

export default function WebsiteOverviewPage() {
  return (
    <WebsiteModuleGuard>
      <WebsiteOverviewContent />
    </WebsiteModuleGuard>
  );
}

function WebsiteOverviewContent() {
  const { token } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [form, setForm] = useState<SiteSettingsData | null>(null);
  const [phonesText, setPhonesText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; data: OverviewResponse }>('/api/website/overview', { token });
      if (res.success && res.data) {
        setData(res.data);
        setForm(res.data.settings);
        setPhonesText((res.data.settings.contact?.phones || []).join(', '));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load website settings');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function saveSettings(override?: Partial<SiteSettingsData>) {
    if (!token || !form) return;
    setSaving(true);
    try {
      const payload: SiteSettingsData = {
        ...form,
        ...override,
        contact: {
          ...form.contact,
          phones: phonesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      };
      const res = await apiRequest<{ success: boolean; data: SiteSettingsData }>('/api/website/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
        token,
      });
      if (res.success && res.data) {
        setForm(res.data);
        toast.success('Website settings saved');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  function moveSection(index: number, dir: -1 | 1) {
    if (!form) return;
    const sorted = [...form.sections].sort((a, b) => (a.order || 0) - (b.order || 0));
    const target = index + dir;
    if (target < 0 || target >= sorted.length) return;
    const tmp = sorted[index];
    sorted[index] = sorted[target];
    sorted[target] = tmp;
    const reordered = sorted.map((s, i) => ({ ...s, order: i + 1 }));
    setForm({ ...form, sections: reordered });
  }

  if (loading || !data || !form) {
    return <div className="py-12 text-center text-sm text-muted-foreground">Loading website configuration…</div>;
  }

  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'localhost:3000';
  const proto = rootDomain.includes('localhost') ? 'http' : 'https';
  const subdomainUrl = `${proto}://${data.school.slug}.${rootDomain}`;
  const previewHref = `/sites/${data.school.slug}?previewToken=${encodeURIComponent(data.previewToken)}`;

  const sortedSections = [...(form.sections || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

  return (
    <div className="space-y-6">
      {/* Status & Live URL Banner */}
      <Card>
        <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  form.isPublished
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}
              >
                {form.isPublished ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                {form.isPublished ? 'Published Live' : 'Draft Mode (Hidden from public)'}
              </span>
              <span className="text-xs text-muted-foreground font-mono">{subdomainUrl}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {data.counts.slides} slides · {data.counts.people} people · {data.counts.posts} notices/news ·{' '}
              {data.counts.gallery} gallery items · {data.counts.pages} pages
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={previewHref}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
            >
              <Eye className="w-3.5 h-3.5" /> Preview Site <ExternalLink className="w-3 h-3" />
            </Link>
            <Button
              type="button"
              variant={form.isPublished ? 'outline' : 'default'}
              disabled={saving}
              onClick={() => saveSettings({ isPublished: !form.isPublished })}
            >
              <Globe className="w-4 h-4 mr-1.5" />
              {form.isPublished ? 'Unpublish Site' : 'Publish Site Live'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Branding & Theme */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Branding, Theme &amp; Topbar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Color Presets</label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setForm({ ...form, primaryColor: p.primary, accentColor: p.accent })}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-xs hover:bg-muted"
                  >
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.primary }} />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Primary Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    className="h-9 w-11 rounded border border-border cursor-pointer"
                  />
                  <Input
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Accent Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.accentColor}
                    onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                    className="h-9 w-11 rounded border border-border cursor-pointer"
                  />
                  <Input
                    value={form.accentColor}
                    onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Default Language</label>
                <select
                  value={form.defaultLanguage}
                  onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value as 'bn' | 'en' })}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="bn">বাংলা (Bangla)</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">EIIN Number</label>
                <Input
                  value={form.instituteCodes?.eiin || ''}
                  onChange={(e) =>
                    setForm({ ...form, instituteCodes: { ...form.instituteCodes, eiin: e.target.value } })
                  }
                  placeholder="e.g. 123456"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Institute Code</label>
                <Input
                  value={form.instituteCodes?.instituteCode || ''}
                  onChange={(e) =>
                    setForm({ ...form, instituteCodes: { ...form.instituteCodes, instituteCode: e.target.value } })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Established Year</label>
                <Input
                  value={form.instituteCodes?.estdYear || ''}
                  onChange={(e) =>
                    setForm({ ...form, instituteCodes: { ...form.instituteCodes, estdYear: e.target.value } })
                  }
                  placeholder="e.g. 1998"
                />
              </div>
            </div>

            <WebsiteImageInput
              label="Website Logo"
              value={form.logoUrl || ''}
              onChange={(url) => setForm({ ...form, logoUrl: url })}
              folder="branding"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Tagline (EN)</label>
                <Input
                  value={form.tagline || ''}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Tagline (BN)</label>
                <Input
                  value={form.taglineBn || ''}
                  onChange={(e) => setForm({ ...form, taglineBn: e.target.value })}
                />
              </div>
            </div>

            <div className="rounded-xl border border-border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Top Bar Urgent Notice</span>
                <input
                  type="checkbox"
                  checked={form.topbarNotice?.enabled !== false}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      topbarNotice: { ...form.topbarNotice, enabled: e.target.checked },
                    })
                  }
                  className="accent-primary"
                />
              </div>
              <Input
                placeholder="Topbar announcement (Bangla)"
                value={form.topbarNotice?.textBn || ''}
                onChange={(e) =>
                  setForm({ ...form, topbarNotice: { ...form.topbarNotice, textBn: e.target.value } })
                }
              />
              <Input
                placeholder="Topbar announcement (English)"
                value={form.topbarNotice?.text || ''}
                onChange={(e) =>
                  setForm({ ...form, topbarNotice: { ...form.topbarNotice, text: e.target.value } })
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Home Page Section Order & Visibility */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Homepage Sections (Toggle &amp; Order)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sortedSections.map((sec, idx) => (
              <div
                key={sec.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 bg-background"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={sec.enabled}
                    onChange={(e) => {
                      const next = sortedSections.map((s) =>
                        s.key === sec.key ? { ...s, enabled: e.target.checked } : s
                      );
                      setForm({ ...form, sections: next });
                    }}
                    className="accent-primary"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{sec.titleBn || sec.title || sec.key}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">{sec.key}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={idx === sortedSections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* About Institute */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">About Institute Section</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Heading (EN)</label>
                <Input
                  value={form.about?.title || ''}
                  onChange={(e) => setForm({ ...form, about: { ...form.about, title: e.target.value } })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Heading (BN)</label>
                <Input
                  value={form.about?.titleBn || ''}
                  onChange={(e) => setForm({ ...form, about: { ...form.about, titleBn: e.target.value } })}
                />
              </div>
            </div>

            <WebsiteImageInput
              label="Campus / Building Photo"
              value={form.about?.imageUrl || ''}
              onChange={(url) => setForm({ ...form, about: { ...form.about, imageUrl: url } })}
              folder="about"
            />

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Summary (BN)</label>
              <textarea
                rows={3}
                value={form.about?.summaryBn || ''}
                onChange={(e) => setForm({ ...form, about: { ...form.about, summaryBn: e.target.value } })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Summary (EN)</label>
              <textarea
                rows={3}
                value={form.about?.summary || ''}
                onChange={(e) => setForm({ ...form, about: { ...form.about, summary: e.target.value } })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {/* Contact, Social, Stats & SEO */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contact, Social, Stats &amp; SEO</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Address (EN)</label>
                <Input
                  value={form.contact?.address || ''}
                  onChange={(e) => setForm({ ...form, contact: { ...form.contact, address: e.target.value } })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Address (BN)</label>
                <Input
                  value={form.contact?.addressBn || ''}
                  onChange={(e) => setForm({ ...form, contact: { ...form.contact, addressBn: e.target.value } })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Phones (comma separated)</label>
                <Input value={phonesText} onChange={(e) => setPhonesText(e.target.value)} placeholder="017..., 018..." />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Public Email</label>
                <Input
                  value={form.contact?.email || ''}
                  onChange={(e) => setForm({ ...form, contact: { ...form.contact, email: e.target.value } })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Facebook URL</label>
                <Input
                  value={form.social?.facebook || ''}
                  onChange={(e) => setForm({ ...form, social: { ...form.social, facebook: e.target.value } })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">YouTube URL</label>
                <Input
                  value={form.social?.youtube || ''}
                  onChange={(e) => setForm({ ...form, social: { ...form.social, youtube: e.target.value } })}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Google Map Embed URL</label>
              <Input
                value={form.contact?.mapEmbedUrl || ''}
                onChange={(e) => setForm({ ...form, contact: { ...form.contact, mapEmbedUrl: e.target.value } })}
                placeholder="https://www.google.com/maps/embed?..."
              />
            </div>

            <div className="rounded-xl border border-border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Auto-sync Live ERP Student/Teacher Counts</span>
                <input
                  type="checkbox"
                  checked={form.statsConfig?.autoSyncFromErp !== false}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statsConfig: {
                        autoSyncFromErp: e.target.checked,
                        customTotalStudents: form.statsConfig?.customTotalStudents ?? null,
                        customTotalTeachers: form.statsConfig?.customTotalTeachers ?? null,
                        customTotalStaff: form.statsConfig?.customTotalStaff ?? null,
                        classWiseStats: form.statsConfig?.classWiseStats || [],
                      },
                    })
                  }
                  className="accent-primary"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Live ERP preview: {data.statsPreview.totalStudents} students · {data.statsPreview.totalTeachers} teachers ·{' '}
                {data.statsPreview.totalClasses} classes
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">SEO Title</label>
                <Input
                  value={form.seo?.title || ''}
                  onChange={(e) => setForm({ ...form, seo: { ...form.seo, title: e.target.value } })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">SEO Description</label>
                <Input
                  value={form.seo?.description || ''}
                  onChange={(e) => setForm({ ...form, seo: { ...form.seo, description: e.target.value } })}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button type="button" size="lg" disabled={saving} onClick={() => saveSettings()}>
          <Save className="w-4 h-4 mr-2" />
          {saving ? 'Saving…' : 'Save Website Settings'}
        </Button>
      </div>
    </div>
  );
}
