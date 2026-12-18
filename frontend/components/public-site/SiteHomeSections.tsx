'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Pin,
  Calendar,
  ArrowRight,
  ExternalLink,
  Users,
  GraduationCap,
  Award,
  Building2,
  Play,
  X,
  Quote,
  FileText,
  BookOpen,
} from 'lucide-react';
import { usePublicSite } from './SiteProvider';
import type { SiteGalleryEntry, SitePersonItem, SiteSectionConfig } from '@/types/website';

function formatDate(iso: string, lang: 'bn' | 'en') {
  try {
    return new Date(iso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function toYoutubeEmbed(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}?autoplay=1`;
      if (u.pathname.startsWith('/embed/')) return url;
    }
  } catch {
    return null;
  }
  return null;
}

function SectionHeading({
  title,
  actionLabel,
  actionHref,
}: {
  title: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <div
          className="h-1 w-10 rounded-full mb-2"
          style={{ backgroundColor: 'var(--site-accent)' }}
        />
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h2>
      </div>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
          style={{ color: 'var(--site-primary)' }}
        >
          {actionLabel} <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}

export function SiteHomeSections() {
  const { bundle, lang, pick, href } = usePublicSite();
  const { school, settings, slides, people, notices, news, gallery, links, stats } = bundle;

  const [slideIdx, setSlideIdx] = useState(0);
  const [expandedMsg, setExpandedMsg] = useState<SitePersonItem | null>(null);
  const [lightboxItem, setLightboxItem] = useState<SiteGalleryEntry | null>(null);

  useEffect(() => {
    if (slides.length <= 1) return;
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => clearInterval(id);
  }, [slides.length]);

  const orderedSections = [...(settings.sections || [])]
    .filter((s) => s.enabled)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const sectionTitle = (sec: SiteSectionConfig, fallbackEn: string, fallbackBn: string) =>
    lang === 'bn' ? sec.titleBn || sec.title || fallbackBn : sec.title || sec.titleBn || fallbackEn;

  const schoolName = pick(school.name, school.nameBn);
  const noticesEnabled = orderedSections.some((s) => s.key === 'notices');

  const renderSection = (sec: SiteSectionConfig) => {
    switch (sec.key) {
      case 'slider': {
        const activeSlide = slides[slideIdx] || null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Main Hero Slider */}
              <div className={`${noticesEnabled ? 'lg:col-span-8' : 'lg:col-span-12'} relative rounded-3xl overflow-hidden bg-slate-900 min-h-[300px] sm:min-h-[400px] shadow-md`}>
                {activeSlide ? (
                  <>
                    <img
                      src={activeSlide.imageUrl}
                      alt={pick(activeSlide.title, activeSlide.titleBn) || schoolName}
                      className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
                    <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-10 text-white">
                      <span
                        className="inline-block self-start text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full mb-3"
                        style={{ backgroundColor: 'var(--site-accent)' }}
                      >
                        {schoolName}
                      </span>
                      <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight max-w-2xl">
                        {pick(activeSlide.title, activeSlide.titleBn) ||
                          (lang === 'bn' ? `${schoolName}-এ স্বাগতম` : `Welcome to ${schoolName}`)}
                      </h1>
                      {(activeSlide.subtitle || activeSlide.subtitleBn) && (
                        <p className="mt-2 text-sm sm:text-base text-slate-200 max-w-xl">
                          {pick(activeSlide.subtitle, activeSlide.subtitleBn)}
                        </p>
                      )}
                      {activeSlide.ctaLabel && activeSlide.ctaUrl && (
                        <div className="mt-5">
                          <a
                            href={activeSlide.ctaUrl}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm hover:opacity-95"
                            style={{ backgroundColor: 'var(--site-primary)' }}
                          >
                            {activeSlide.ctaLabel} <ArrowRight className="w-4 h-4" />
                          </a>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div
                    className="h-full min-h-[300px] sm:min-h-[400px] flex flex-col justify-center p-8 sm:p-12 text-white"
                    style={{
                      background: 'linear-gradient(135deg, var(--site-primary) 0%, #0f172a 100%)',
                    }}
                  >
                    <p className="text-xs uppercase tracking-widest text-white/75 mb-2">
                      {settings.instituteCodes?.estdYear
                        ? `${lang === 'bn' ? 'প্রতিষ্ঠিত' : 'Established'} ${settings.instituteCodes.estdYear}`
                        : lang === 'bn'
                          ? 'স্বাগতম'
                          : 'Welcome'}
                    </p>
                    <h1 className="text-2xl sm:text-4xl font-bold leading-tight max-w-xl">
                      {schoolName}
                    </h1>
                    <p className="mt-3 text-sm sm:text-base text-white/85 max-w-lg">
                      {pick(settings.tagline, settings.taglineBn) ||
                        (lang === 'bn'
                          ? 'মানসম্মত শিক্ষা, নৈতিকতা ও আধুনিক প্রযুক্তির সমন্বয়ে আগামীর প্রজন্ম গড়ে তোলা।'
                          : 'Empowering students with quality education, character, and modern skills.')}
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                      <Link
                        href={href('/notices')}
                        className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-sm font-semibold hover:bg-slate-100 transition-colors"
                      >
                        {lang === 'bn' ? 'নোটিশ বোর্ড' : 'View Notices'}
                      </Link>
                      <Link
                        href={href('/contact')}
                        className="px-5 py-2.5 rounded-xl bg-white/15 text-white text-sm font-semibold hover:bg-white/25 transition-colors"
                      >
                        {lang === 'bn' ? 'যোগাযোগ' : 'Contact Us'}
                      </Link>
                    </div>
                  </div>
                )}

                {slides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((p) => (p - 1 + slides.length) % slides.length)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/40 text-white hover:bg-black/65 transition-colors"
                      aria-label="Previous slide"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((p) => (p + 1) % slides.length)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-black/40 text-white hover:bg-black/65 transition-colors"
                      aria-label="Next slide"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-4 right-5 z-20 flex items-center gap-1.5">
                      {slides.map((s, i) => (
                        <button
                          key={s._id}
                          type="button"
                          onClick={() => setSlideIdx(i)}
                          className={`h-2 rounded-full transition-all ${
                            i === slideIdx ? 'w-6 bg-white' : 'w-2 bg-white/50'
                          }`}
                          aria-label={`Slide ${i + 1}`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Hero Side Notice Spotlight */}
              {noticesEnabled && (
                <div className="lg:col-span-4 rounded-3xl bg-white border border-slate-200 shadow-xs flex flex-col overflow-hidden">
                  <div
                    className="px-5 py-4 text-white flex items-center justify-between"
                    style={{ backgroundColor: 'var(--site-primary)' }}
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      <h2 className="font-bold text-sm sm:text-base">
                        {lang === 'bn' ? 'সাম্প্রতিক নোটিশ' : 'Latest Notices'}
                      </h2>
                    </div>
                    <Link href={href('/notices')} className="text-xs font-medium text-white/90 hover:underline">
                      {lang === 'bn' ? 'সব দেখুন' : 'All'} →
                    </Link>
                  </div>

                  <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[340px]">
                    {notices.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-400">
                        {lang === 'bn' ? 'কোনো নোটিশ প্রকাশিত হয়নি।' : 'No notices published yet.'}
                      </div>
                    ) : (
                      notices.slice(0, 6).map((n) => (
                        <Link
                          key={n._id}
                          href={href(`/notices/${n.slug}`)}
                          className="block px-5 py-3.5 hover:bg-slate-50 transition-colors group"
                        >
                          <div className="flex items-start gap-3">
                            <div className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-center min-w-[48px]">
                              <p className="text-[11px] font-bold text-slate-700 leading-tight">
                                {new Date(n.publishedAt).getDate()}
                              </p>
                              <p className="text-[10px] text-slate-500 uppercase">
                                {new Date(n.publishedAt).toLocaleDateString('en', { month: 'short' })}
                              </p>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-800 group-hover:text-slate-950 line-clamp-2 leading-snug">
                                {n.isPinned && (
                                  <Pin className="inline w-3 h-3 mr-1 text-amber-500" />
                                )}
                                {pick(n.title, n.titleBn)}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'about': {
        const aboutTitle = pick(settings.about?.title, settings.about?.titleBn) ||
          sectionTitle(sec, 'About Our Institute', 'প্রতিষ্ঠান সম্পর্কে');
        const aboutSummary = pick(settings.about?.summary, settings.about?.summaryBn);
        const aboutBody = pick(settings.about?.body, settings.about?.bodyBn);
        if (!aboutSummary && !aboutBody && !settings.about?.imageUrl) return null;

        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              {settings.about?.imageUrl && (
                <div className="lg:col-span-5 min-h-[240px] bg-slate-100">
                  <img
                    src={settings.about.imageUrl}
                    alt={aboutTitle}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
              )}
              <div className={`${settings.about?.imageUrl ? 'lg:col-span-7' : 'lg:col-span-12'} p-6 sm:p-10 flex flex-col justify-center`}>
                <div
                  className="h-1 w-10 rounded-full mb-3"
                  style={{ backgroundColor: 'var(--site-accent)' }}
                />
                <h2 className="text-2xl font-bold text-slate-900 mb-3">{aboutTitle}</h2>
                {aboutSummary && (
                  <p className="text-slate-600 leading-relaxed mb-4">{aboutSummary}</p>
                )}
                {aboutBody && (
                  <div
                    className="prose prose-slate prose-sm max-w-none text-slate-600 line-clamp-6"
                    dangerouslySetInnerHTML={{ __html: aboutBody }}
                  />
                )}
                <div className="mt-6">
                  <Link
                    href={href('/contact')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white hover:opacity-95"
                    style={{ backgroundColor: 'var(--site-primary)' }}
                  >
                    {lang === 'bn' ? 'আরও জানুন ও যোগাযোগ' : 'Learn More & Contact'}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        );
      }

      case 'headMessages': {
        if (people.headMessages.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading
              title={sectionTitle(sec, 'Messages from Leadership', 'প্রতিষ্ঠান প্রধান ও সভাপতির বাণী')}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {people.headMessages.map((p) => {
                const msgHtml = pick(p.message, p.messageBn);
                return (
                  <div
                    key={p._id}
                    className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col justify-between gap-5 relative overflow-hidden"
                  >
                    <Quote
                      className="w-12 h-12 opacity-10 absolute top-5 right-6"
                      style={{ color: 'var(--site-primary)' }}
                    />
                    <div className="flex items-center gap-4">
                      {p.photoUrl ? (
                        <img
                          src={p.photoUrl}
                          alt={pick(p.name, p.nameBn)}
                          className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-xl shrink-0">
                          {pick(p.name, p.nameBn)[0] || 'H'}
                        </div>
                      )}
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">{pick(p.name, p.nameBn)}</h3>
                        <p className="text-sm font-medium" style={{ color: 'var(--site-primary)' }}>
                          {pick(p.designation, p.designationBn)}
                        </p>
                      </div>
                    </div>

                    {msgHtml && (
                      <div
                        className="text-sm text-slate-600 leading-relaxed line-clamp-5 prose prose-sm max-w-none"
                        dangerouslySetInnerHTML={{ __html: msgHtml }}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedMsg(p)}
                      className="self-start inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                      style={{ color: 'var(--site-primary)' }}
                    >
                      {lang === 'bn' ? 'সম্পূর্ণ বাণী পড়ুন' : 'Read full message'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      case 'notices': {
        // Already featured in hero spotlight; render full quick-grid only if slider is disabled or notices exist
        if (orderedSections.some((s) => s.key === 'slider')) return null;
        if (notices.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading
              title={sectionTitle(sec, 'Notice Board', 'নোটিশ বোর্ড')}
              actionLabel={lang === 'bn' ? 'সকল নোটিশ' : 'All Notices'}
              actionHref={href('/notices')}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {notices.map((n) => (
                <Link
                  key={n._id}
                  href={href(`/notices/${n.slug}`)}
                  className="rounded-2xl bg-white border border-slate-200 p-4 hover:shadow-sm transition-shadow flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 mb-1">{formatDate(n.publishedAt, lang)}</p>
                    <h3 className="font-semibold text-slate-900 truncate">{pick(n.title, n.titleBn)}</h3>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        );
      }

      case 'teachers': {
        if (people.teachers.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading
              title={sectionTitle(sec, 'Our Teachers', 'সম্মানিত শিক্ষকমণ্ডলী')}
              actionLabel={lang === 'bn' ? 'সকল শিক্ষক' : 'All Teachers'}
              actionHref={href('/teachers')}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {people.teachers.slice(0, 8).map((t) => (
                <div
                  key={t._id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs hover:shadow-md transition-shadow text-center flex flex-col items-center"
                >
                  {t.photoUrl ? (
                    <img
                      src={t.photoUrl}
                      alt={pick(t.name, t.nameBn)}
                      className="w-24 h-24 rounded-2xl object-cover border border-slate-200 mb-4"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 font-bold text-2xl mb-4">
                      {pick(t.name, t.nameBn)[0] || 'T'}
                    </div>
                  )}
                  <h3 className="font-bold text-slate-900">{pick(t.name, t.nameBn)}</h3>
                  <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--site-primary)' }}>
                    {pick(t.designation, t.designationBn)}
                  </p>
                  {t.department && (
                    <span className="mt-2 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-600">
                      {t.department}
                    </span>
                  )}
                  {t.qualification && (
                    <p className="text-xs text-slate-500 mt-1.5">{t.qualification}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'gallery': {
        if (gallery.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading
              title={sectionTitle(sec, 'Photo & Video Gallery', 'ছবি ও ভিডিও গ্যালারি')}
              actionLabel={lang === 'bn' ? 'পূর্ণ গ্যালারি' : 'Full Gallery'}
              actionHref={href('/gallery')}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {gallery.slice(0, 6).map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setLightboxItem(item)}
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
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  {item.mediaType === 'video' && (
                    <span className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow">
                      <Play className="w-4 h-4 fill-current" />
                    </span>
                  )}
                  <div className="absolute bottom-0 inset-x-0 p-4 text-white">
                    <p className="text-sm font-semibold line-clamp-1">
                      {pick(item.title, item.titleBn) || pick(item.caption, item.captionBn)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      }

      case 'committee': {
        if (people.committee.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading
              title={sectionTitle(sec, 'Managing Committee', 'পরিচালনা পর্ষদ')}
              actionLabel={lang === 'bn' ? 'সকল সদস্য' : 'All Members'}
              actionHref={href('/committee')}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {people.committee.slice(0, 8).map((c) => (
                <div
                  key={c._id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 text-center shadow-xs"
                >
                  {c.photoUrl ? (
                    <img
                      src={c.photoUrl}
                      alt={pick(c.name, c.nameBn)}
                      className="w-20 h-20 rounded-full object-cover mx-auto mb-3 border-2 border-slate-100"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400 font-bold text-xl">
                      {pick(c.name, c.nameBn)[0] || 'C'}
                    </div>
                  )}
                  <h3 className="font-bold text-slate-900">{pick(c.name, c.nameBn)}</h3>
                  <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--site-primary)' }}>
                    {pick(c.designation, c.designationBn)}
                  </p>
                  {c.tenure && <p className="text-[11px] text-slate-500 mt-1">{c.tenure}</p>}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'stats': {
        const cards = [
          {
            icon: GraduationCap,
            label: lang === 'bn' ? 'মোট শিক্ষার্থী' : 'Total Students',
            value: stats.totalStudents,
          },
          {
            icon: Users,
            label: lang === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Teachers',
            value: stats.totalTeachers,
          },
          {
            icon: Building2,
            label: lang === 'bn' ? 'শ্রেণি' : 'Classes',
            value: stats.totalClasses,
          },
          {
            icon: BookOpen,
            label: lang === 'bn' ? 'কর্মকর্তা ও কর্মচারী' : 'Staff Members',
            value: stats.totalStaff,
          },
        ];

        return (
          <section key={sec.key} className="my-6 py-12 text-white" style={{ backgroundColor: 'var(--site-primary)' }}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="text-center max-w-2xl mx-auto">
                <h2 className="text-2xl sm:text-3xl font-bold">
                  {sectionTitle(sec, 'At a Glance', 'প্রতিষ্ঠানের পরিসংখ্যান')}
                </h2>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {cards.map(({ icon: Icon, label, value }) => (
                  <div
                    key={label}
                    className="rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 p-5 text-center"
                  >
                    <Icon className="w-7 h-7 mx-auto mb-2 text-white/90" />
                    <p className="text-2xl sm:text-3xl font-extrabold">{value}</p>
                    <p className="text-xs sm:text-sm text-white/80 mt-1">{label}</p>
                  </div>
                ))}
              </div>

              {stats.classWise.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3 pt-2">
                  {stats.classWise.map((cw) => (
                    <div
                      key={cw.className}
                      className="rounded-xl bg-white/10 border border-white/10 px-4 py-3 text-center"
                    >
                      <p className="text-lg font-bold">{cw.count}</p>
                      <p className="text-xs text-white/80 truncate">{cw.className}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'topStudents': {
        if (people.topStudents.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading title={sectionTitle(sec, 'Top Achievers', 'কৃতি শিক্ষার্থী')} />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {people.topStudents.map((st) => (
                <div
                  key={st._id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 text-center shadow-xs relative"
                >
                  <span
                    className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: 'var(--site-accent)' }}
                  >
                    <Award className="w-3 h-3" /> {st.achievement || 'Merit'}
                  </span>
                  {st.photoUrl ? (
                    <img
                      src={st.photoUrl}
                      alt={pick(st.name, st.nameBn)}
                      className="w-20 h-20 rounded-2xl object-cover mx-auto mb-3 border border-slate-200"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400 font-bold text-xl">
                      {pick(st.name, st.nameBn)[0] || 'S'}
                    </div>
                  )}
                  <h3 className="font-bold text-slate-900">{pick(st.name, st.nameBn)}</h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {st.className} {st.roll ? `· Roll ${st.roll}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'news': {
        if (news.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading
              title={sectionTitle(sec, 'News & Events', 'সংবাদ ও কার্যক্রম')}
              actionLabel={lang === 'bn' ? 'সকল সংবাদ' : 'All News'}
              actionHref={href('/notices?type=news')}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {news.slice(0, 3).map((item) => (
                <Link
                  key={item._id}
                  href={href(`/notices/${item.slug}`)}
                  className="group rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
                >
                  {item.coverImageUrl ? (
                    <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                      <img
                        src={item.coverImageUrl}
                        alt={pick(item.title, item.titleBn)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="h-2" style={{ backgroundColor: 'var(--site-primary)' }} />
                  )}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{formatDate(item.publishedAt, lang)}</span>
                        <span className="uppercase px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold">
                          {item.type}
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 line-clamp-2 group-hover:underline">
                        {pick(item.title, item.titleBn)}
                      </h3>
                      {(item.summary || item.summaryBn) && (
                        <p className="mt-2 text-sm text-slate-600 line-clamp-2">
                          {pick(item.summary, item.summaryBn)}
                        </p>
                      )}
                    </div>
                    <span
                      className="mt-4 inline-flex items-center gap-1 text-xs font-semibold"
                      style={{ color: 'var(--site-primary)' }}
                    >
                      {lang === 'bn' ? 'বিস্তারিত পড়ুন' : 'Read more'} <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      }

      case 'links': {
        if (links.important.length === 0 && links.useful.length === 0) return null;
        return (
          <section key={sec.key} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <SectionHeading title={sectionTitle(sec, 'Important Links & Resources', 'গুরুত্বপূর্ণ ও প্রয়োজনীয় লিংক')} />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                {
                  title: lang === 'bn' ? 'গুরুত্বপূর্ণ লিংক সমূহ' : 'Important Links',
                  items: links.important,
                },
                {
                  title: lang === 'bn' ? 'প্রয়োজনীয় লিংক সমূহ' : 'Useful Resources',
                  items: links.useful,
                },
              ]
                .filter((col) => col.items.length > 0)
                .map((col) => (
                  <div key={col.title} className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
                    <h3 className="font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100">
                      {col.title}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {col.items.map((l) => (
                        <a
                          key={l._id}
                          href={l.url}
                          target={l.openInNewTab ? '_blank' : undefined}
                          rel={l.openInNewTab ? 'noopener noreferrer' : undefined}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/70 text-sm text-slate-700 font-medium transition-colors"
                        >
                          <span className="truncate">{pick(l.label, l.labelBn)}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="pb-10">
      {orderedSections.map(renderSection)}

      {/* Full Message Modal */}
      {expandedMsg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                {expandedMsg.photoUrl && (
                  <img
                    src={expandedMsg.photoUrl}
                    alt={pick(expandedMsg.name, expandedMsg.nameBn)}
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200"
                  />
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {pick(expandedMsg.name, expandedMsg.nameBn)}
                  </h3>
                  <p className="text-sm font-medium" style={{ color: 'var(--site-primary)' }}>
                    {pick(expandedMsg.designation, expandedMsg.designationBn)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExpandedMsg(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div
              className="prose prose-slate prose-sm max-w-none text-slate-700"
              dangerouslySetInnerHTML={{ __html: pick(expandedMsg.message, expandedMsg.messageBn) }}
            />
          </div>
        </div>
      )}

      {/* Gallery Lightbox / Video Modal */}
      {lightboxItem && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-700">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 text-white">
              <p className="font-semibold text-sm truncate">
                {pick(lightboxItem.title, lightboxItem.titleBn) || 'Media'}
              </p>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-black flex items-center justify-center">
              {lightboxItem.mediaType === 'video' && lightboxItem.videoUrl ? (
                (() => {
                  const embed = toYoutubeEmbed(lightboxItem.videoUrl);
                  return embed ? (
                    <iframe
                      src={embed}
                      className="w-full aspect-video rounded-xl"
                      allow="autoplay; encrypted-media"
                      allowFullScreen
                      title={lightboxItem.title || 'Video'}
                    />
                  ) : (
                    <a
                      href={lightboxItem.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-16 text-white underline"
                    >
                      Open Video Link
                    </a>
                  );
                })()
              ) : (
                <img
                  src={lightboxItem.imageUrl}
                  alt={pick(lightboxItem.title, lightboxItem.titleBn) || 'Photo'}
                  className="max-h-[75vh] w-auto rounded-xl object-contain"
                />
              )}
            </div>
            {(lightboxItem.caption || lightboxItem.captionBn) && (
              <p className="px-5 py-3 text-xs text-slate-300">
                {pick(lightboxItem.caption, lightboxItem.captionBn)}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
