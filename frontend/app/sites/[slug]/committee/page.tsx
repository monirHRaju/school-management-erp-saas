'use client';

import { usePublicSite } from '@/components/public-site/SiteProvider';

export default function CommitteePage() {
  const { bundle, lang, pick } = usePublicSite();
  const members = bundle.people.committee;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
          {lang === 'bn' ? 'পরিচালনা পর্ষদ' : 'Managing Committee'}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {pick(bundle.school.name, bundle.school.nameBn)}
        </p>
      </div>

      {members.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center text-slate-500">
          {lang === 'bn' ? 'কমিটির কোনো সদস্য যুক্ত করা হয়নি।' : 'No committee members added yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {members.map((m) => (
            <div key={m._id} className="rounded-2xl bg-white border border-slate-200 p-6 text-center shadow-xs space-y-2">
              {m.photoUrl ? (
                <img
                  src={m.photoUrl}
                  alt={pick(m.name, m.nameBn)}
                  className="w-24 h-24 rounded-full object-cover mx-auto border-2 border-slate-100"
                  loading="lazy"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400 font-bold text-2xl">
                  {pick(m.name, m.nameBn)[0] || 'C'}
                </div>
              )}
              <h2 className="font-bold text-slate-900 pt-1">{pick(m.name, m.nameBn)}</h2>
              <p className="text-xs font-semibold" style={{ color: 'var(--site-primary)' }}>
                {pick(m.designation, m.designationBn)}
              </p>
              {m.tenure && <p className="text-xs text-slate-500">{m.tenure}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
