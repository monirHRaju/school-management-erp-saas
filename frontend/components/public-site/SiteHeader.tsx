'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Menu,
  X,
  ChevronDown,
  Bell,
  Phone,
  LogIn,
  Globe,
  GraduationCap,
} from 'lucide-react';
import { usePublicSite } from './SiteProvider';

const GROUP_LABELS: Record<string, { en: string; bn: string }> = {
  about: { en: 'About', bn: 'আমাদের সম্পর্কে' },
  academic: { en: 'Academics', bn: 'একাডেমিক' },
  admission: { en: 'Admission', bn: 'ভর্তি তথ্য' },
  administration: { en: 'Administration', bn: 'প্রশাসন' },
  info: { en: 'Information', bn: 'তথ্য' },
};

export function SiteHeader() {
  const { bundle, lang, setLang, pick, href } = usePublicSite();
  const { school, settings, menuPages, notices } = bundle;
  const [mobileOpen, setMobileOpen] = useState(false);

  const schoolName = pick(school.name, school.nameBn);
  const tagline = pick(settings.tagline, settings.taglineBn);
  const topbarText = pick(settings.topbarNotice?.text, settings.topbarNotice?.textBn)
    || (notices[0] ? pick(notices[0].title, notices[0].titleBn) : '');

  const pagesByGroup = menuPages.reduce<Record<string, typeof menuPages>>((acc, p) => {
    const g = p.menuGroup || '';
    if (!acc[g]) acc[g] = [];
    acc[g].push(p);
    return acc;
  }, {});

  const topLevelPages = pagesByGroup[''] || [];
  const groupedKeys = Object.keys(pagesByGroup).filter((k) => k !== '');

  const navItems = [
    { label: lang === 'bn' ? 'প্রচ্ছদ' : 'Home', to: href('/') },
    { label: lang === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Teachers', to: href('/teachers') },
    { label: lang === 'bn' ? 'কমিটি' : 'Committee', to: href('/committee') },
    { label: lang === 'bn' ? 'নোটিশ ও সংবাদ' : 'Notices', to: href('/notices') },
    { label: lang === 'bn' ? 'গ্যালারি' : 'Gallery', to: href('/gallery') },
    { label: lang === 'bn' ? 'যোগাযোগ' : 'Contact', to: href('/contact') },
  ];

  const primaryPhone = settings.contact?.phones?.[0] || school.contact;
  const codes = settings.instituteCodes;

  return (
    <>
      {!settings.isPublished && (
        <div className="bg-amber-500 text-slate-950 text-xs font-semibold text-center py-1.5 px-4">
          {lang === 'bn'
            ? 'প্রিভিউ মোড — এই ওয়েবসাইটটি এখনো প্রকাশিত (Published) নয়।'
            : 'Preview Mode — This school website is currently in draft and only visible to admins.'}
        </div>
      )}

      {/* Top utility bar */}
      <div
        className="text-white text-xs"
        style={{ backgroundColor: 'var(--site-primary)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {settings.topbarNotice?.enabled && topbarText && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-semibold shrink-0">
                  <Bell className="w-3 h-3" />
                  {lang === 'bn' ? 'জরুরি' : 'Notice'}
                </span>
                {settings.topbarNotice?.link ? (
                  <a
                    href={settings.topbarNotice.link}
                    className="truncate hover:underline text-white/95"
                  >
                    {topbarText}
                  </a>
                ) : (
                  <Link href={href('/notices')} className="truncate hover:underline text-white/95">
                    {topbarText}
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0 text-white/90">
            {codes?.eiin && (
              <span className="hidden sm:inline">EIIN: <strong>{codes.eiin}</strong></span>
            )}
            {codes?.instituteCode && (
              <span className="hidden md:inline">Code: <strong>{codes.instituteCode}</strong></span>
            )}
            {primaryPhone && (
              <a href={`tel:${primaryPhone}`} className="hidden lg:inline-flex items-center gap-1 hover:text-white">
                <Phone className="w-3 h-3" /> {primaryPhone}
              </a>
            )}
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2 py-0.5 font-semibold transition-colors"
              aria-label="Toggle language"
            >
              <Globe className="w-3 h-3" />
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </div>
      </div>

      {/* Main sticky navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-4">
          <Link href={href('/')} className="flex items-center gap-3 min-w-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={schoolName}
                className="h-11 w-11 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              />
            ) : (
              <div
                className="h-11 w-11 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                style={{ backgroundColor: 'var(--site-primary)' }}
              >
                <GraduationCap className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base sm:text-lg font-bold text-slate-900 truncate leading-tight">
                {schoolName}
              </p>
              {tagline && (
                <p className="text-xs text-slate-500 truncate">{tagline}</p>
              )}
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.slice(0, 1).map((item) => (
              <Link
                key={item.label}
                href={item.to}
                className="px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors"
              >
                {item.label}
              </Link>
            ))}

            {groupedKeys.map((gKey) => {
              const label = GROUP_LABELS[gKey]
                ? lang === 'bn'
                  ? GROUP_LABELS[gKey].bn
                  : GROUP_LABELS[gKey].en
                : gKey;
              return (
                <div key={gKey} className="relative group">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors"
                  >
                    {label}
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                  </button>
                  <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-150 absolute left-0 top-full pt-1.5 w-52 z-50">
                    <div className="rounded-xl bg-white border border-slate-200 shadow-lg p-1.5 space-y-0.5">
                      {pagesByGroup[gKey].map((p) => (
                        <Link
                          key={p._id}
                          href={href(`/p/${p.slug}`)}
                          className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                        >
                          {pick(p.title, p.titleBn)}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}

            {topLevelPages.map((p) => (
              <Link
                key={p._id}
                href={href(`/p/${p.slug}`)}
                className="px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors"
              >
                {pick(p.title, p.titleBn)}
              </Link>
            ))}

            {navItems.slice(1).map((item) => (
              <Link
                key={item.label}
                href={item.to}
                className="px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors"
              >
                {item.label}
              </Link>
            ))}

            <a
              href="/login"
              className="ml-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--site-primary)' }}
            >
              <LogIn className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'পোর্টাল লগইন' : 'Portal Login'}
            </a>
          </nav>

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.to}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ))}
            {menuPages.map((p) => (
              <Link
                key={p._id}
                href={href(`/p/${p.slug}`)}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {pick(p.title, p.titleBn)}
              </Link>
            ))}
            <a
              href="/login"
              className="mt-2 flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--site-primary)' }}
            >
              <LogIn className="w-4 h-4" />
              {lang === 'bn' ? 'পোর্টাল লগইন' : 'Portal Login'}
            </a>
          </div>
        )}
      </header>
    </>
  );
}
