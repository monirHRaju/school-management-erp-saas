'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { usePublicSite } from '@/components/public-site/SiteProvider';
import type { SitePageEntry } from '@/types/website';

export function CustomPageClient({ page }: { page: SitePageEntry | null }) {
  const { lang, pick, href } = usePublicSite();

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          {lang === 'bn' ? 'পৃষ্ঠাটি পাওয়া যায়নি' : 'Page Not Found'}
        </h1>
        <Link href={href('/')} className="inline-flex items-center gap-2 text-sm font-medium underline">
          <ArrowLeft className="w-4 h-4" /> {lang === 'bn' ? 'প্রচ্ছদে ফিরুন' : 'Back to Home'}
        </Link>
      </div>
    );
  }

  const title = pick(page.title, page.titleBn);
  const body = pick(page.body, page.bodyBn);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {page.coverImageUrl && (
          <img src={page.coverImageUrl} alt={title} className="w-full max-h-[340px] object-cover" />
        )}
        <div className="p-6 sm:p-10 space-y-5">
          <div className="h-1 w-10 rounded-full" style={{ backgroundColor: 'var(--site-accent)' }} />
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{title}</h1>
          {body ? (
            <div
              className="prose prose-slate max-w-none pt-2 border-t border-slate-100"
              dangerouslySetInnerHTML={{ __html: body }}
            />
          ) : (
            <p className="text-sm text-slate-500">
              {lang === 'bn' ? 'এই পৃষ্ঠায় কোনো তথ্য যুক্ত করা হয়নি।' : 'No content added yet.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
