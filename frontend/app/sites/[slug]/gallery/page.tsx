'use client';

import { useEffect, useState } from 'react';
import { Play, X, ImageIcon } from 'lucide-react';
import { usePublicSite } from '@/components/public-site/SiteProvider';
import { getPublicSiteGallery } from '@/lib/publicSiteApi';
import type { SiteGalleryEntry } from '@/types/website';

export default function GalleryPage() {
  const { bundle, lang, pick, previewToken } = usePublicSite();
  const [items, setItems] = useState<SiteGalleryEntry[]>(bundle.gallery);
  const [mediaType, setMediaType] = useState<'all' | 'photo' | 'video'>('all');
  const [selected, setSelected] = useState<SiteGalleryEntry | null>(null);

  useEffect(() => {
    getPublicSiteGallery(bundle.school.slug, {
      mediaType: mediaType === 'all' ? undefined : mediaType,
      previewToken,
    }).then((res) => {
      if (res) setItems(res);
    });
  }, [bundle.school.slug, mediaType, previewToken]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {lang === 'bn' ? 'ছবি ও ভিডিও গ্যালারি' : 'Photo & Video Gallery'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {pick(bundle.school.name, bundle.school.nameBn)}
          </p>
        </div>

        <div className="flex gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {[
            { key: 'all' as const, en: 'All', bn: 'সব' },
            { key: 'photo' as const, en: 'Photos', bn: 'ছবি' },
            { key: 'video' as const, en: 'Videos', bn: 'ভিডিও' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setMediaType(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium ${mediaType === t.key ? 'text-white' : 'text-slate-600'}`}
              style={mediaType === t.key ? { backgroundColor: 'var(--site-primary)' } : undefined}
            >
              {lang === 'bn' ? t.bn : t.en}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center text-slate-500">
          <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p>{lang === 'bn' ? 'গ্যালারিতে কোনো আইটেম নেই।' : 'No gallery items yet.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => setSelected(item)}
              className="group relative rounded-2xl overflow-hidden bg-slate-200 aspect-[16/10] text-left shadow-xs"
            >
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={pick(item.title, item.titleBn) || 'Gallery'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full bg-slate-800 flex items-center justify-center text-white">
                  <Play className="w-10 h-10" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
              {item.mediaType === 'video' && (
                <span className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center">
                  <Play className="w-4 h-4 fill-current" />
                </span>
              )}
              <div className="absolute bottom-0 inset-x-0 p-4 text-white">
                <p className="text-sm font-semibold line-clamp-1">
                  {pick(item.title, item.titleBn) || pick(item.caption, item.captionBn)}
                </p>
                {item.album && <p className="text-[11px] text-white/75">{item.album}</p>}
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl max-w-3xl w-full overflow-hidden border border-slate-700">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 text-white">
              <p className="font-semibold text-sm">{pick(selected.title, selected.titleBn) || 'Media'}</p>
              <button type="button" onClick={() => setSelected(null)} className="p-1.5 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-black flex items-center justify-center">
              {selected.mediaType === 'video' && selected.videoUrl ? (
                <a href={selected.videoUrl} target="_blank" rel="noopener noreferrer" className="py-16 text-white underline">
                  {selected.videoUrl}
                </a>
              ) : (
                <img src={selected.imageUrl} alt="Gallery preview" className="max-h-[75vh] w-auto rounded-xl" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
