'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Calendar, Pin, ArrowRight, FileText } from 'lucide-react';
import { usePublicSite } from '@/components/public-site/SiteProvider';
import { getPublicSitePosts } from '@/lib/publicSiteApi';
import type { SitePostItem, SitePostType } from '@/types/website';

function NoticesArchiveInner() {
  const { bundle, lang, pick, href, previewToken } = usePublicSite();
  const searchParams = useSearchParams();
  const initialType = (searchParams.get('type') as SitePostType | 'all') || 'all';

  const [filterType, setFilterType] = useState<'all' | SitePostType>(
    ['notice', 'news', 'event'].includes(initialType) ? initialType : 'all'
  );
  const [posts, setPosts] = useState<SitePostItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getPublicSitePosts(bundle.school.slug, {
      type: filterType === 'all' ? undefined : filterType,
      page,
      limit: 12,
      previewToken,
    }).then((res) => {
      if (cancelled) return;
      if (res) {
        setPosts(res.data);
        setTotalPages(res.totalPages);
      } else {
        setPosts([]);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [bundle.school.slug, filterType, page, previewToken]);

  const tabs: { key: 'all' | SitePostType; en: string; bn: string }[] = [
    { key: 'all', en: 'All Updates', bn: 'সকল প্রকাশনা' },
    { key: 'notice', en: 'Notices', bn: 'নোটিশ' },
    { key: 'news', en: 'News', bn: 'সংবাদ' },
    { key: 'event', en: 'Events', bn: 'কার্যক্রম' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {lang === 'bn' ? 'নোটিশ ও সংবাদ বোর্ড' : 'Notices, News & Events'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {pick(bundle.school.name, bundle.school.nameBn)}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setFilterType(tab.key);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                filterType === tab.key ? 'text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
              style={filterType === tab.key ? { backgroundColor: 'var(--site-primary)' } : undefined}
            >
              {lang === 'bn' ? tab.bn : tab.en}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">
          {lang === 'bn' ? 'লোড হচ্ছে…' : 'Loading…'}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center text-slate-500">
          <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p>{lang === 'bn' ? 'কোনো তথ্য পাওয়া যায়নি।' : 'No notices or news found.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((post) => (
            <Link
              key={post._id}
              href={href(`/notices/${post.slug}`)}
              className="group rounded-2xl bg-white border border-slate-200 p-5 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                {post.coverImageUrl && (
                  <img
                    src={post.coverImageUrl}
                    alt={pick(post.title, post.titleBn)}
                    className="w-full h-40 object-cover rounded-xl mb-2"
                    loading="lazy"
                  />
                )}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(post.publishedAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US')}
                  </span>
                  <span className="inline-flex items-center gap-1 uppercase px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                    {post.isPinned && <Pin className="w-2.5 h-2.5 text-amber-500" />}
                    {post.type}
                  </span>
                </div>
                <h2 className="font-bold text-slate-900 group-hover:underline line-clamp-2">
                  {pick(post.title, post.titleBn)}
                </h2>
                {(post.summary || post.summaryBn) && (
                  <p className="text-sm text-slate-600 line-clamp-3">
                    {pick(post.summary, post.summaryBn)}
                  </p>
                )}
              </div>
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--site-primary)' }}
              >
                {lang === 'bn' ? 'বিস্তারিত পড়ুন' : 'Read details'} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center gap-2 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:opacity-40"
          >
            {lang === 'bn' ? 'পূর্ববর্তী' : 'Previous'}
          </button>
          <span className="px-4 py-2 text-sm text-slate-600">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:opacity-40"
          >
            {lang === 'bn' ? 'পরবর্তী' : 'Next'}
          </button>
        </div>
      )}
    </div>
  );
}

export default function NoticesArchivePage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-slate-500">Loading…</div>}>
      <NoticesArchiveInner />
    </Suspense>
  );
}
