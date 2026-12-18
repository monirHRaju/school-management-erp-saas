'use client';

import { useState } from 'react';
import { Phone, Mail } from 'lucide-react';
import { usePublicSite } from '@/components/public-site/SiteProvider';

export default function TeachersDirectoryPage() {
  const { bundle, lang, pick } = usePublicSite();
  const [tab, setTab] = useState<'teacher' | 'staff'>('teacher');

  const items = tab === 'teacher' ? bundle.people.teachers : bundle.people.staff;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {lang === 'bn' ? 'শিক্ষকমণ্ডলী ও কর্মচারী' : 'Teachers & Staff Directory'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {pick(bundle.school.name, bundle.school.nameBn)}
          </p>
        </div>

        <div className="flex gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('teacher')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === 'teacher' ? 'text-white' : 'text-slate-600'}`}
            style={tab === 'teacher' ? { backgroundColor: 'var(--site-primary)' } : undefined}
          >
            {lang === 'bn' ? `শিক্ষকমণ্ডলী (${bundle.people.teachers.length})` : `Teachers (${bundle.people.teachers.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('staff')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium ${tab === 'staff' ? 'text-white' : 'text-slate-600'}`}
            style={tab === 'staff' ? { backgroundColor: 'var(--site-primary)' } : undefined}
          >
            {lang === 'bn' ? `কর্মচারী (${bundle.people.staff.length})` : `Staff (${bundle.people.staff.length})`}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center text-slate-500">
          {lang === 'bn' ? 'কোনো তথ্য যুক্ত করা হয়নি।' : 'No profiles added yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((p) => (
            <div key={p._id} className="rounded-2xl bg-white border border-slate-200 p-6 text-center shadow-xs space-y-2">
              {p.photoUrl ? (
                <img
                  src={p.photoUrl}
                  alt={pick(p.name, p.nameBn)}
                  className="w-24 h-24 rounded-2xl object-cover mx-auto border border-slate-200"
                  loading="lazy"
                />
              ) : (
                <div className="w-24 h-24 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400 font-bold text-2xl">
                  {pick(p.name, p.nameBn)[0] || 'T'}
                </div>
              )}
              <h2 className="font-bold text-slate-900 pt-1">{pick(p.name, p.nameBn)}</h2>
              <p className="text-xs font-semibold" style={{ color: 'var(--site-primary)' }}>
                {pick(p.designation, p.designationBn)}
              </p>
              {p.department && (
                <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-600">
                  {p.department}
                </span>
              )}
              {p.qualification && <p className="text-xs text-slate-500">{p.qualification}</p>}
              {(p.phone || p.social?.email) && (
                <div className="pt-2 flex justify-center gap-2 text-xs text-slate-500">
                  {p.phone && (
                    <a href={`tel:${p.phone}`} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200">
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {p.social?.email && (
                    <a href={`mailto:${p.social.email}`} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200">
                      <Mail className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
