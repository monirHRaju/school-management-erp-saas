'use client';

import Link from 'next/link';
import { MapPin, Phone, Mail, ExternalLink, GraduationCap } from 'lucide-react';
import { usePublicSite } from './SiteProvider';

export function SiteFooter() {
  const { bundle, lang, pick, href } = usePublicSite();
  const { school, settings, links } = bundle;

  const schoolName = pick(school.name, school.nameBn);
  const address = pick(settings.contact?.address || school.address, settings.contact?.addressBn);
  const phones = settings.contact?.phones?.length
    ? settings.contact.phones
    : school.contact
      ? [school.contact]
      : [];
  const footerNote = pick(settings.footerText, settings.footerTextBn);
  const importantLinks = links.important.slice(0, 6);
  const footerLinks = links.footer.length ? links.footer : links.useful.slice(0, 6);

  return (
    <footer className="mt-auto bg-slate-900 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {/* Column 1: Identity */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={schoolName}
                className="h-10 w-10 rounded-xl object-contain bg-white p-0.5"
              />
            ) : (
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: 'var(--site-primary)' }}
              >
                <GraduationCap className="w-5 h-5" />
              </div>
            )}
            <div>
              <p className="font-bold text-white leading-tight">{schoolName}</p>
              {settings.instituteCodes?.estdYear && (
                <p className="text-xs text-slate-400">
                  {lang === 'bn' ? 'স্থাপিত:' : 'Estd:'} {settings.instituteCodes.estdYear}
                </p>
              )}
            </div>
          </div>

          {footerNote && <p className="text-xs text-slate-400 leading-relaxed">{footerNote}</p>}

          <div className="flex flex-wrap gap-2 text-[11px]">
            {settings.instituteCodes?.eiin && (
              <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                EIIN: {settings.instituteCodes.eiin}
              </span>
            )}
            {settings.instituteCodes?.instituteCode && (
              <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                Code: {settings.instituteCodes.instituteCode}
              </span>
            )}
          </div>
        </div>

        {/* Column 2: Quick Navigation */}
        <div>
          <h3 className="text-sm font-semibold text-white mb-4">
            {lang === 'bn' ? 'দ্রুত নেভিগেশন' : 'Quick Links'}
          </h3>
          <ul className="space-y-2 text-sm">
            <li><Link href={href('/')} className="hover:text-white transition-colors">{lang === 'bn' ? 'প্রচ্ছদ' : 'Home'}</Link></li>
            <li><Link href={href('/notices')} className="hover:text-white transition-colors">{lang === 'bn' ? 'নোটিশ বোর্ড' : 'Notices'}</Link></li>
            <li><Link href={href('/teachers')} className="hover:text-white transition-colors">{lang === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Teachers'}</Link></li>
            <li><Link href={href('/committee')} className="hover:text-white transition-colors">{lang === 'bn' ? 'পরিচালনা পর্ষদ' : 'Committee'}</Link></li>
            <li><Link href={href('/gallery')} className="hover:text-white transition-colors">{lang === 'bn' ? 'গ্যালারি' : 'Gallery'}</Link></li>
            <li><Link href={href('/contact')} className="hover:text-white transition-colors">{lang === 'bn' ? 'যোগাযোগ' : 'Contact'}</Link></li>
          </ul>
        </div>

        {/* Column 3: Important External Links */}
        <div>
          <h3 className="text-sm font-semibold text-white mb-4">
            {lang === 'bn' ? 'গুরুত্বপূর্ণ লিংক' : 'Important Resources'}
          </h3>
          <ul className="space-y-2 text-sm">
            {[...importantLinks, ...footerLinks].slice(0, 7).map((l) => (
              <li key={l._id}>
                <a
                  href={l.url}
                  target={l.openInNewTab ? '_blank' : undefined}
                  rel={l.openInNewTab ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <span>{pick(l.label, l.labelBn)}</span>
                  <ExternalLink className="w-3 h-3 opacity-50" />
                </a>
              </li>
            ))}
            {importantLinks.length === 0 && footerLinks.length === 0 && (
              <li className="text-xs text-slate-500">
                {lang === 'bn' ? 'কোনো লিংক যুক্ত করা হয়নি' : 'No external links added yet'}
              </li>
            )}
          </ul>
        </div>

        {/* Column 4: Contact */}
        <div>
          <h3 className="text-sm font-semibold text-white mb-4">
            {lang === 'bn' ? 'যোগাযোগ' : 'Contact Info'}
          </h3>
          <div className="space-y-3 text-sm">
            {address && (
              <p className="flex items-start gap-2.5 text-slate-400">
                <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
                <span>{address}</span>
              </p>
            )}
            {phones.map((p) => (
              <p key={p} className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 shrink-0 text-slate-500" />
                <a href={`tel:${p}`} className="hover:text-white">{p}</a>
              </p>
            ))}
            {settings.contact?.email && (
              <p className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 shrink-0 text-slate-500" />
                <a href={`mailto:${settings.contact.email}`} className="hover:text-white break-all">
                  {settings.contact.email}
                </a>
              </p>
            )}

            {/* Social pills */}
            <div className="flex flex-wrap gap-2 pt-2">
              {settings.social?.facebook && (
                <a href={settings.social.facebook} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white">
                  Facebook
                </a>
              )}
              {settings.social?.youtube && (
                <a href={settings.social.youtube} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white">
                  YouTube
                </a>
              )}
              {settings.social?.whatsapp && (
                <a
                  href={`https://wa.me/${settings.social.whatsapp.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800/80 py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} {schoolName}. {lang === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}</p>
          <p>
            {lang === 'bn' ? 'পরিচালিত:' : 'Powered by'}{' '}
            <a href="/" className="text-slate-300 hover:text-white font-medium">
              Amar School ERP
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
