'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion, useInView } from 'framer-motion';
import { Check, X, Sparkles, ArrowRight, MessageSquare } from 'lucide-react';
import { FALLBACK_PUBLIC_PLANS, fetchPublicPlans, type PublicPlan } from '@/lib/publicPlans';
import type { SubscriptionPlanFeatures } from '@/types/superAdmin';

const FEATURE_ROWS: { key: keyof SubscriptionPlanFeatures; label: string }[] = [
  { key: 'bulkFeeGeneration', label: '১-ক্লিক বাল্ক মাসিক ফি জেনারেট' },
  { key: 'incomeExpenseTracking', label: 'আয়-ব্যয় ও অটো আয় ট্র্যাকিং' },
  { key: 'examsAndResults', label: 'পরীক্ষা, গ্রেডিং, মার্কশিট ও ট্যাবুলেশন' },
  { key: 'homeworkModule', label: 'দৈনিক হোমওয়ার্ক মডিউল' },
  { key: 'admitCardsAndIds', label: 'ছবিসহ অ্যাডমিট ও স্টুডেন্ট আইডি কার্ড' },
  { key: 'guardianAccess', label: 'ডেডিকেটেড অভিভাবক পোর্টাল' },
  { key: 'multipleRoles', label: 'মাল্টি-রোল (শিক্ষক, হিসাবরক্ষক, স্টাফ)' },
  { key: 'smsNotifications', label: 'বাল্ক SMS ও স্কুল নোটিশ বোর্ড' },
  { key: 'bulkStudentImport', label: 'CSV বাল্ক শিক্ষার্থী ইমপোর্ট' },
  { key: 'customBranding', label: 'কাস্টম লোগো ও রসিদ ফুটার' },
  { key: 'autoSmsAlerts', label: 'অটোমেটিক SMS অ্যালার্ট (অনুপস্থিত/ফি/পেমেন্ট)' },
  { key: 'exportReports', label: 'রিপোর্ট এক্সপোর্ট (PDF / Excel)' },
  { key: 'customStudentId', label: 'কাস্টম স্টুডেন্ট আইডি ফরম্যাট' },
  { key: 'website', label: 'প্রতিষ্ঠানের নিজস্ব সাবডোমেইন ওয়েবসাইট' },
];

function formatLimit(value: number | undefined, suffix: string): string {
  if (value === undefined || value === null) return '—';
  if (value === -1) return `আনলিমিটেড ${suffix}`;
  return `সর্বোচ্চ ${value.toLocaleString('bn-BD')} ${suffix}`;
}

export default function Pricing() {
  const [plans, setPlans] = useState<PublicPlan[]>(FALLBACK_PUBLIC_PLANS);
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  useEffect(() => {
    let active = true;
    fetchPublicPlans().then((data) => {
      if (active && data.length > 0) setPlans(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section id="pricing" className="py-20 bg-[#0D1B2A] font-bengali">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-center mb-10"
        >
          <span className="text-sm font-semibold text-[#E8471D] uppercase tracking-wider">
            স্বচ্ছ ও সাশ্রয়ী প্রাইসিং
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-white">
            আপনার প্রতিষ্ঠানের প্রয়োজন অনুযায়ী{' '}
            <span className="text-[#E8471D]">সঠিক প্ল্যান</span> বেছে নিন
          </h2>
          <p className="mt-3 text-gray-400 text-sm sm:text-base max-w-2xl mx-auto">
            ফ্রি প্ল্যান দিয়ে শুরু করুন এবং প্রতিষ্ঠানের শিক্ষার্থী ও চাহিদা বাড়ার সাথে সাথে সহজেই আপগ্রেড করুন।
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-7 inline-flex items-center rounded-full bg-white/10 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`px-5 py-2 rounded-full text-sm font-semibold transition-all ${
                cycle === 'monthly'
                  ? 'bg-[#E8471D] text-white shadow-md'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              মাসিক বিলিং
            </button>
            <button
              type="button"
              onClick={() => setCycle('yearly')}
              className={`px-5 py-2 rounded-full text-sm font-semibold transition-all flex items-center gap-2 ${
                cycle === 'yearly'
                  ? 'bg-[#E8471D] text-white shadow-md'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              বার্ষিক বিলিং
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full">
                ২ মাস ফ্রি
              </span>
            </button>
          </div>
        </motion.div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan, idx) => {
            const monthly = plan.pricing?.monthly ?? plan.price ?? 0;
            const yearly = plan.pricing?.yearly ?? monthly * 10;
            const displayPrice = cycle === 'yearly' ? yearly : monthly;
            const maxStudents = plan.limits?.maxStudents ?? plan.maxStudents;
            const maxStaff = plan.limits?.maxStaff ?? plan.maxAdmins;
            const maxTeachers = plan.limits?.maxTeachers;
            const maxClasses = plan.limits?.maxClasses;
            const isPopular = Boolean(plan.mostPopular);
            const isPro = plan.slug === 'pro';

            return (
              <motion.div
                key={plan.slug}
                initial={{ opacity: 0, y: 24 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.45, delay: idx * 0.08 + 0.1 }}
                className={`relative rounded-3xl p-7 flex flex-col transition-all ${
                  isPopular
                    ? 'bg-white text-[#0D1B2A] border-2 border-[#E8471D] shadow-2xl lg:-translate-y-2'
                    : 'bg-white/5 text-white border border-white/10 hover:border-white/25'
                }`}
              >
                {isPopular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-4 py-1 rounded-full bg-[#E8471D] text-white text-xs font-bold shadow-lg whitespace-nowrap">
                    <Sparkles className="w-3.5 h-3.5" />
                    {plan.badgeText || 'সবচেয়ে জনপ্রিয়'}
                  </div>
                )}

                {!isPopular && isPro && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-4 py-1 rounded-full bg-amber-400 text-[#0D1B2A] text-xs font-bold shadow-lg whitespace-nowrap">
                    {plan.badgeText || 'সম্পূর্ণ পাওয়ার'}
                  </div>
                )}

                <div className="mb-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-bold">{plan.name}</h3>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full uppercase ${
                        isPopular
                          ? 'bg-orange-100 text-[#E8471D]'
                          : 'bg-white/10 text-gray-300'
                      }`}
                    >
                      {plan.slug}
                    </span>
                  </div>
                  {plan.description && (
                    <p
                      className={`mt-2 text-xs sm:text-sm leading-relaxed ${
                        isPopular ? 'text-gray-600' : 'text-gray-300'
                      }`}
                    >
                      {plan.description}
                    </p>
                  )}
                </div>

                {/* Price */}
                <div className="pb-5 mb-5 border-b border-current/10">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-extrabold">
                      ৳{displayPrice.toLocaleString('en-US')}
                    </span>
                    <span className={`text-sm ${isPopular ? 'text-gray-500' : 'text-gray-400'}`}>
                      {displayPrice === 0
                        ? '/ আজীবন ফ্রি'
                        : cycle === 'yearly'
                          ? '/ বছর'
                          : '/ মাস'}
                    </span>
                  </div>
                  {cycle === 'yearly' && monthly > 0 && (
                    <p className={`text-xs mt-1 ${isPopular ? 'text-emerald-700' : 'text-emerald-300'}`}>
                      প্রতি মাসে গড় খরচ মাত্র ৳{Math.round(yearly / 12).toLocaleString('en-US')} (সাশ্রয় ৳{(monthly * 12 - yearly).toLocaleString('en-US')})
                    </p>
                  )}
                  {(plan.monthlyBonusSms ?? 0) > 0 && (
                    <div
                      className={`mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg ${
                        isPopular
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/20'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      প্রতি মাসে +{plan.monthlyBonusSms}টি বোনাস SMS
                    </div>
                  )}
                </div>

                {/* Quotas summary */}
                <div
                  className={`rounded-2xl p-4 mb-5 space-y-1.5 text-xs ${
                    isPopular ? 'bg-slate-50 border border-slate-200/80' : 'bg-white/5 border border-white/10'
                  }`}
                >
                  <p className="font-bold text-sm mb-1.5">প্রতিষ্ঠানের সীমা (Quotas)</p>
                  <p>• {formatLimit(maxStudents, 'জন শিক্ষার্থী')}</p>
                  <p>• {formatLimit(maxStaff, 'জন অ্যাডমিন/স্টাফ')}</p>
                  {maxTeachers !== undefined && (
                    <p>
                      •{' '}
                      {maxTeachers === 0
                        ? 'শিক্ষক অ্যাকাউন্ট প্রযোজ্য নয়'
                        : formatLimit(maxTeachers, 'জন শিক্ষক অ্যাকাউন্ট')}
                    </p>
                  )}
                  {maxClasses !== undefined && <p>• {formatLimit(maxClasses, 'টি শ্রেণি')}</p>}
                </div>

                {/* Features list */}
                <ul className="space-y-2.5 flex-1 mb-7">
                  {FEATURE_ROWS.map((row) => {
                    const enabled = Boolean(plan.features?.[row.key]);
                    return (
                      <li
                        key={row.key}
                        className={`flex items-start gap-2.5 text-xs sm:text-sm ${
                          enabled
                            ? isPopular
                              ? 'text-gray-800'
                              : 'text-gray-200'
                            : isPopular
                              ? 'text-gray-400 line-through'
                              : 'text-gray-500 line-through'
                        }`}
                      >
                        {enabled ? (
                          <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <X className="w-4 h-4 text-gray-400/60 shrink-0 mt-0.5" />
                        )}
                        <span>{row.label}</span>
                      </li>
                    );
                  })}
                </ul>

                {/* CTA */}
                <Link
                  href={`/register?plan=${plan.slug}`}
                  className={`w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-full font-bold text-sm transition-all ${
                    isPopular
                      ? 'bg-[#E8471D] text-white hover:bg-[#CC3D18] shadow-lg hover:-translate-y-0.5'
                      : isPro
                        ? 'bg-white text-[#0D1B2A] hover:bg-orange-50 shadow-md hover:-translate-y-0.5'
                        : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                  }`}
                >
                  {displayPrice === 0 ? 'ফ্রিতে অ্যাকাউন্ট খুলুন' : `${plan.name} দিয়ে শুরু করুন`}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.div>
            );
          })}
        </div>

        {/* Payment & SMS note */}
        <div className="mt-10 text-center text-xs sm:text-sm text-gray-400 space-y-1">
          <p>
            ফ্রি প্ল্যানে অ্যাকাউন্ট তৈরি করে ড্যাশবোর্ড থেকে বিকাশ (bKash), নগদ (Nagad), রকেট বা ব্যাংক ট্রান্সফারের মাধ্যমে যেকোনো সময় আপগ্রেড করতে পারবেন।
          </p>
          <p>
            বড় প্রতিষ্ঠানের জন্য ৮০০+ শিক্ষার্থী বা কাস্টম লিমিট প্রয়োজন হলে{' '}
            <Link href="/try-demo" className="text-[#E8471D] font-semibold hover:underline">
              আমাদের সাথে যোগাযোগ করুন
            </Link>
            ।
          </p>
        </div>
      </div>
    </section>
  );
}
