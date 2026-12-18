'use client';

import Link from 'next/link';
import { ArrowLeft, Calendar, Download, User } from 'lucide-react';
import { usePublicSite } from '@/components/public-site/SiteProvider';
import type { SitePostItem } from '@/types/website';

export function PostDetailClient({ post }: { post: SitePostItem | null }) {
  const { lang, pick, href } = usePublicSite();

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          {lang === 'bn' ? 'পোস্টটি পাওয়া যায়নি' : 'Post Not Found'}
        </h1>
        <Link href={href('/notices')} className="inline-flex items-center gap-2 text-sm font-medium underline">
          <ArrowLeft className="w-4 h-4" /> {lang === 'bn' ? 'সকল নোটিশে ফিরুন' : 'Back to Notices'}
        </Link>
      </div>
    );
  }

  const title = pick(post.title, post.titleBn);
  const body = pick(post.body, post.bodyBn);
  const summary = pick(post.summary, post.summaryBn);

  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <Link
        href={href('/notices')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-950"
      >
        <ArrowLeft className="w-4 h-4" /> {lang === 'bn' ? 'নোটিশ ও সংবাদে ফিরুন' : 'Back to Notices'}
      </Link>

      <div className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {post.coverImageUrl && (
          <img src={post.coverImageUrl} alt={title} className="w-full max-h-[380px] object-cover" />
        )}
        <div className="p-6 sm:p-10 space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span
              className="uppercase font-semibold px-2.5 py-0.5 rounded-full text-white"
              style={{ backgroundColor: 'var(--site-primary)' }}
            >
              {post.type}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {new Date(post.publishedAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
            {post.authorName && (
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5" /> {post.authorName}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">{title}</h1>

          {summary && <p className="text-base text-slate-600 leading-relaxed">{summary}</p>}

          {body && (
            <div
              className="prose prose-slate max-w-none pt-2 border-t border-slate-100"
              dangerouslySetInnerHTML={{ __html: body }}
            />
          )}

          {post.attachmentUrl && (
            <div className="pt-4 border-t border-slate-100">
              <a
                href={post.attachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white hover:opacity-95"
                style={{ backgroundColor: 'var(--site-primary)' }}
              >
                <Download className="w-4 h-4" />
                {post.attachmentName || (lang === 'bn' ? 'সংযুক্ত ফাইল ডাউনলোড' : 'Download Attachment')}
              </a>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
