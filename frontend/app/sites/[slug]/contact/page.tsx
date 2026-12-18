'use client';

import { MapPin, Phone, Mail, Clock } from 'lucide-react';
import { usePublicSite } from '@/components/public-site/SiteProvider';

export default function ContactPage() {
  const { bundle, lang, pick } = usePublicSite();
  const { school, settings } = bundle;
  const address = pick(settings.contact?.address || school.address, settings.contact?.addressBn);
  const phones = settings.contact?.phones?.length
    ? settings.contact.phones
    : school.contact
      ? [school.contact]
      : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
          {lang === 'bn' ? 'যোগাযোগ' : 'Contact Us'}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{pick(school.name, school.nameBn)}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
          <h2 className="text-lg font-bold text-slate-900">
            {lang === 'bn' ? 'প্রতিষ্ঠানের ঠিকানা ও তথ্য' : 'Institute Details'}
          </h2>

          {address && (
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--site-primary)' }} />
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  {lang === 'bn' ? 'ঠিকানা' : 'Address'}
                </p>
                <p className="text-sm text-slate-800 mt-0.5">{address}</p>
              </div>
            </div>
          )}

          {phones.length > 0 && (
            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--site-primary)' }} />
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  {lang === 'bn' ? 'ফোন' : 'Phone'}
                </p>
                <div className="space-y-1 mt-0.5">
                  {phones.map((ph) => (
                    <a key={ph} href={`tel:${ph}`} className="block text-sm text-slate-800 hover:underline">
                      {ph}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {settings.contact?.email && (
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--site-primary)' }} />
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  {lang === 'bn' ? 'ইমেইল' : 'Email'}
                </p>
                <a href={`mailto:${settings.contact.email}`} className="text-sm text-slate-800 hover:underline">
                  {settings.contact.email}
                </a>
              </div>
            </div>
          )}

          {settings.contact?.officeHours && (
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--site-primary)' }} />
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  {lang === 'bn' ? 'অফিস সময়' : 'Office Hours'}
                </p>
                <p className="text-sm text-slate-800 mt-0.5">{settings.contact.officeHours}</p>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs min-h-[320px] flex items-center justify-center">
          {settings.contact?.mapEmbedUrl ? (
            <iframe
              src={settings.contact.mapEmbedUrl}
              className="w-full h-full min-h-[360px] border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title="School location map"
            />
          ) : (
            <div className="p-8 text-center text-slate-400 text-sm">
              <MapPin className="w-8 h-8 mx-auto mb-2 opacity-40" />
              {address || (lang === 'bn' ? 'মানচিত্র যুক্ত করা হয়নি।' : 'Map embed URL not configured.')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
