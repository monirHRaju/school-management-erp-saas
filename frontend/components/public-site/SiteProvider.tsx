'use client';

import React, { createContext, useContext, useState } from 'react';
import type { PublicSiteBundle, SiteLang } from '@/types/website';

interface SiteContextValue {
  bundle: PublicSiteBundle;
  lang: SiteLang;
  setLang: (lang: SiteLang) => void;
  basePath: string;
  previewToken?: string;
  pick: (en?: string | null, bn?: string | null) => string;
  href: (subPath: string) => string;
}

const SiteContext = createContext<SiteContextValue | null>(null);

export function SiteProvider({
  bundle,
  basePath,
  previewToken,
  children,
}: {
  bundle: PublicSiteBundle;
  basePath: string;
  previewToken?: string;
  children: React.ReactNode;
}) {
  const [lang, setLang] = useState<SiteLang>(bundle.settings.defaultLanguage || 'bn');

  const pick = (en?: string | null, bn?: string | null) => {
    if (lang === 'bn') return (bn && bn.trim()) || (en && en.trim()) || '';
    return (en && en.trim()) || (bn && bn.trim()) || '';
  };

  const href = (subPath: string) => {
    const clean = subPath.startsWith('/') ? subPath : `/${subPath}`;
    const full = `${basePath}${clean === '/' && basePath ? '' : clean}` || '/';
    if (!previewToken) return full;
    const sep = full.includes('?') ? '&' : '?';
    return `${full}${sep}previewToken=${encodeURIComponent(previewToken)}`;
  };

  const styleVars = {
    '--site-primary': bundle.settings.primaryColor || '#0f766e',
    '--site-accent': bundle.settings.accentColor || '#d97706',
  } as React.CSSProperties;

  return (
    <SiteContext.Provider value={{ bundle, lang, setLang, basePath, previewToken, pick, href }}>
      <div
        style={styleVars}
        className={`min-h-screen flex flex-col bg-slate-50 text-slate-900 ${lang === 'bn' ? 'font-bengali' : ''}`}
      >
        {children}
      </div>
    </SiteContext.Provider>
  );
}

export function usePublicSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('usePublicSite must be used inside SiteProvider');
  return ctx;
}
