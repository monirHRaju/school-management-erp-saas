'use client';

import { useState, useRef } from 'react';
import { motion, AnimatePresence, useInView } from 'framer-motion';
import {
  Users,
  Banknote,
  CalendarCheck,
  Award,
  MessageSquare,
  Globe,
  BookOpen,
  IdCard,
  TrendingUp,
  UserCheck,
  FileSpreadsheet,
  Smartphone,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

interface SpotlightItem {
  icon: React.ElementType;
  badge: string;
  title: string;
  desc: string;
  points: string[];
}

const SPOTLIGHT_FEATURES: SpotlightItem[] = [
  {
    icon: Users,
    badge: 'পোর্টাল',
    title: 'ডেডিকেটেড অভিভাবক পোর্টাল',
    desc: 'অভিভাবকরা মোবাইল নম্বর দিয়ে লগইন করে সন্তানের সব একাডেমিক ও আর্থিক তথ্য দেখতে পারবেন।',
    points: ['একাধিক সন্তানের জন্য এক অ্যাকাউন্টেই চাইল্ড সুইচার', 'দৈনিক হাজিরা, হোমওয়ার্ক ও পরীক্ষার ফলাফল দেখা', 'বকেয়া ফি ও পেমেন্ট হিস্ট্রি তাৎক্ষণিক পর্যবেক্ষণ'],
  },
  {
    icon: Globe,
    badge: 'Pro ফিচার',
    title: 'প্রতিষ্ঠানের নিজস্ব ওয়েবসাইট',
    desc: 'আলাদা ডেভেলপার খরচ ছাড়াই প্রতিটি স্কুলের জন্য তৈরি সাবডোমেইন ওয়েবসাইট ও কনটেন্ট ম্যানেজার।',
    points: ['হিরো স্লাইডার, নোটিশ বোর্ড, নিউজ ও ইভেন্ট প্রকাশ', 'শিক্ষক ও পরিচালনা কমিটির প্রোফাইল ডিরেক্টরি', 'ফটো/ভিডিও গ্যালারি, কাস্টম পেজ ও থিম কাস্টমাইজেশন'],
  },
  {
    icon: Banknote,
    badge: 'অটোমেটেড',
    title: 'স্মার্ট ফি, ৩-কপি রসিদ ও আয়-ব্যয়',
    desc: 'এক ক্লিকে পুরো ক্লাসের মাসিক ফি তৈরি এবং ফি আদায়ের সাথে সাথে অটো আয় এন্ট্রি।',
    points: ['আংশিক পেমেন্ট, ছাড় (Waiver) ও বকেয়া তালিকা', 'অফিস, হিসাব ও অভিভাবকের জন্য ৩ কপি প্রিন্ট রসিদ', 'স্কুলের নিজস্ব লোগো ও ফুটারসহ কাস্টম ইনভয়েস'],
  },
  {
    icon: Award,
    badge: 'একাডেমিক',
    title: 'পরীক্ষা, ট্যাবুলেশন ও ১-ক্লিক প্রমোশন',
    desc: 'বোর্ড স্ট্যান্ডার্ড গ্রেডিং থেকে শুরু করে মার্কশিট প্রিন্ট ও নতুন সেশনে উত্তীর্ণ শিক্ষার্থীদের প্রমোশন।',
    points: ['বিষয়ভিত্তিক নম্বর এন্ট্রি ও অটো GPA/মেধাতালিকা', 'ট্যাবুলেশন শিট, বার্ষিক ও পরীক্ষায় উত্তীর্ণ রিপোর্ট', 'ফলাফল বা ম্যানুয়াল মোডে রোলসহ পরবর্তী ক্লাসে প্রমোশন'],
  },
  {
    icon: MessageSquare,
    badge: 'অটো SMS',
    title: 'স্বয়ংক্রিয় SMS ও বাল্ক নোটিশ',
    desc: 'অনুপস্থিতি, ফি তৈরি বা পেমেন্ট রসিদ — প্রতিটি ইভেন্টে অভিভাবকের মোবাইলে অটো SMS।',
    points: ['অনুপস্থিত শিক্ষার্থীর অভিভাবককে সাথে সাথে সতর্কবার্তা', 'বকেয়া রিমাইন্ডার ও জরুরি স্কুল নোটিশ বাল্ক SMS', 'ড্যাশবোর্ড থেকেই সহজ SMS প্যাক অর্ডার ও লগ'],
  },
  {
    icon: BookOpen,
    badge: 'দৈনন্দিন কাজ',
    title: 'হাজিরা, হোমওয়ার্ক ও অ্যাডমিট/আইডি কার্ড',
    desc: 'দৈনিক ক্লাস পরিচালনা ও কার্ড জেনারেশনের সব কাজ কাগজ-কলম ছাড়াই মিনিটে সম্পন্ন।',
    points: ['মোবাইল থেকেই ক্লাসভিত্তিক হাজিরা ও মাসিক % রিপোর্ট', 'দৈনিক হোমওয়ার্ক প্রদান ও কমপ্লিশন ট্র্যাকিং', 'ছবিসহ অ্যাডমিট কার্ড, আইডি কার্ড ও CSV বাল্ক ভর্তি'],
  },
];

interface ModuleTab {
  key: string;
  label: string;
  icon: React.ElementType;
  items: { icon: React.ElementType; title: string; desc: string }[];
}

const MODULE_TABS: ModuleTab[] = [
  {
    key: 'students',
    label: 'শিক্ষার্থী ও একাডেমিক',
    icon: Users,
    items: [
      { icon: Users, title: 'সম্পূর্ণ শিক্ষার্থী প্রোফাইল', desc: 'ছবি, অভিভাবকের তথ্য, কাস্টম স্টুডেন্ট আইডি ও দ্রুত সার্চ/ফিল্টার।' },
      { icon: TrendingUp, title: 'স্বয়ংক্রিয় ক্লাস প্রমোশন', desc: 'বার্ষিক পরীক্ষার ফলাফল অনুযায়ী মেধাক্রমসহ পরবর্তী শ্রেণিতে উত্তীর্ণ করা।' },
      { icon: IdCard, title: 'অ্যাডমিট কার্ড ও আইডি কার্ড', desc: 'প্রতিষ্ঠানের লোগো ও শিক্ষার্থীর ছবিসহ প্রিন্ট-রেডি প্রবেশপত্র ও আইডি কার্ড।' },
      { icon: FileSpreadsheet, title: 'CSV বাল্ক ইমপোর্ট ও এক্সপোর্ট', desc: 'এক্সেল/CSV ফাইল থেকে শত শত শিক্ষার্থীর তথ্য একসাথে আপলোড ও রিপোর্ট এক্সপোর্ট।' },
    ],
  },
  {
    key: 'finance',
    label: 'ফি ও হিসাবরক্ষণ',
    icon: Banknote,
    items: [
      { icon: Banknote, title: 'বাল্ক মাসিক ফি জেনারেট', desc: 'নির্দিষ্ট শ্রেণি বা সব শিক্ষার্থীর জন্য এক ক্লিকে মাসিক বেতন ও ফি বিল তৈরি।' },
      { icon: FileSpreadsheet, title: 'আংশিক পেমেন্ট ও ছাড়', desc: 'আংশিক ফি গ্রহণ, টিউশন ফি ছাড় এবং সাথে সাথে বকেয়া আপডেট।' },
      { icon: TrendingUp, title: 'আয়-ব্যয় লেজার ও অটো আয়', desc: 'ফি আদায় করলে অটো ইনকাম এন্ট্রি হয়; বেতন, ভাড়া, ইউটিলিটি খরচের পূর্ণ হিসাব।' },
      { icon: IdCard, title: 'কাস্টম ক্যাটাগরি ও ৩-কপি রসিদ', desc: 'কাস্টম ফি/খরচ ক্যাটাগরি এবং স্কুলের লোগোসহ ৩ কপি প্রিন্ট রসিদ।' },
    ],
  },
  {
    key: 'academics',
    label: 'হাজিরা, হোমওয়ার্ক ও পরীক্ষা',
    icon: CalendarCheck,
    items: [
      { icon: CalendarCheck, title: 'দৈনিক হাজিরা ও ছুটির ক্যালেন্ডার', desc: 'ক্লাসভিত্তিক উপস্থিতি গ্রহণ, মাসিক % রিপোর্ট এবং সরকারি/প্রাতিষ্ঠানিক ছুটি সেটিং।' },
      { icon: BookOpen, title: 'হোমওয়ার্ক ও ক্লাস রুটিন', desc: 'শ্রেণি ও বিষয়ভিত্তিক দৈনিক হোমওয়ার্ক প্রদান, রুটিন ও সেশন/শিফট কনফিগারেশন।' },
      { icon: Award, title: 'গ্রেডিং, মার্ক এন্ট্রি ও ট্যাবুলেশন', desc: 'কাস্টম গ্রেড স্কেল, নম্বর এন্ট্রি, ট্যাবুলেশন শিট ও প্রোগ্রেস রিপোর্ট কার্ড।' },
      { icon: FileSpreadsheet, title: 'পরীক্ষাভিত্তিক ও বার্ষিক রিপোর্ট', desc: 'Exam Summary, Exam-wise ও Annual Result রিপোর্ট এক ক্লিকে প্রিন্ট/PDF।' },
    ],
  },
  {
    key: 'portals',
    label: 'পোর্টাল, SMS ও ওয়েবসাইট',
    icon: Globe,
    items: [
      { icon: UserCheck, title: 'মাল্টি-রোল স্টাফ অ্যাক্সেস', desc: 'Admin, Teacher, Accountant ও Staff — প্রতিটি রোলের জন্য আলাদা অনুমতি ও নিরাপত্তা।' },
      { icon: Smartphone, title: 'অভিভাবক পোর্টাল ও Android অ্যাপ', desc: 'অভিভাবকরা মোবাইল বা Android অ্যাপ থেকে সন্তানের হাজিরা, হোমওয়ার্ক, রেজাল্ট ও ফি দেখবেন।' },
      { icon: MessageSquare, title: 'অটো SMS ও ডিজিটাল নোটিশ', desc: 'অনুপস্থিতি, ফি তৈরি ও পেমেন্টে অটো SMS এবং স্কুল নোটিশ বোর্ড পরিচালনা।' },
      { icon: Globe, title: 'সাবডোমেইন স্কুল ওয়েবসাইট', desc: 'হোম স্লাইডার, শিক্ষক, কমিটি, গ্যালারি ও নোটিশসহ নিজস্ব ওয়েবসাইট (Pro প্ল্যান)।' },
    ],
  },
];

const INSTITUTIONS = ['স্কুল', 'কলেজ', 'মাদ্রাসা', 'কিন্ডারগার্টেন', 'কোচিং সেন্টার'];

export default function Features() {
  const [activeTab, setActiveTab] = useState(MODULE_TABS[0].key);
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const currentModule = MODULE_TABS.find((t) => t.key === activeTab) ?? MODULE_TABS[0];

  return (
    <section id="features" className="py-20 bg-[#F8FAFC] font-bengali">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8471D] bg-orange-100/80 px-3.5 py-1 rounded-full tracking-wider uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            পূর্ণাঙ্গ ও আপডেটেড ফিচারসমূহ
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-[#0D1B2A]">
            প্রতিষ্ঠান পরিচালনার{' '}
            <span className="text-[#E8471D]">সকল আধুনিক সুবিধা</span> এক প্ল্যাটফর্মে
          </h2>
          <p className="mt-3 text-gray-600 max-w-2xl mx-auto text-sm sm:text-base">
            ভর্তি ও ক্লাস প্রমোশন থেকে শুরু করে অভিভাবক পোর্টাল, অটো SMS এবং স্কুলের নিজস্ব ওয়েবসাইট পর্যন্ত — যা কিছু সত্যিকারের কাজে লাগে তার সবই তৈরি আছে।
          </p>

          {/* Supported institutions strip */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-gray-500 mr-1">উপযোগী:</span>
            {INSTITUTIONS.map((inst) => (
              <span
                key={inst}
                className="text-xs font-semibold text-[#0D1B2A] bg-white border border-gray-200 px-3 py-1 rounded-full"
              >
                {inst}
              </span>
            ))}
          </div>
        </motion.div>

        {/* 1. Highlighted Capabilities Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-16">
          {SPOTLIGHT_FEATURES.map((item, i) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.45, delay: i * 0.06 }}
                className="group bg-white border border-gray-200/80 rounded-2xl p-6 shadow-sm hover:border-[#E8471D] hover:shadow-lg hover:-translate-y-1 transition-all duration-200 flex flex-col"
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="w-11 h-11 rounded-xl bg-orange-50 group-hover:bg-[#E8471D] flex items-center justify-center transition-colors duration-200 shrink-0">
                    <Icon className="w-5 h-5 text-[#E8471D] group-hover:text-white transition-colors duration-200" />
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-orange-50 text-[#E8471D] border border-orange-100">
                    {item.badge}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-[#0D1B2A] mb-2">{item.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed mb-4">{item.desc}</p>

                <ul className="mt-auto space-y-2 pt-3 border-t border-gray-100">
                  {item.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2 text-xs text-gray-600">
                      <CheckCircle2 className="w-4 h-4 text-[#E8471D] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            );
          })}
        </div>

        {/* 2. Interactive Module Explorer */}
        <div className="bg-[#0D1B2A] rounded-3xl p-6 sm:p-10 text-white shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 mb-8">
            <div>
              <span className="text-xs font-semibold text-[#E8471D] uppercase tracking-wider">
                মডিউলভিত্তিক বিস্তারিত
              </span>
              <h3 className="mt-1 text-2xl sm:text-3xl font-bold">
                প্রতিটি মডিউলে কী কী <span className="text-[#E8471D]">পাচ্ছেন?</span>
              </h3>
            </div>

            <div className="flex flex-wrap gap-2">
              {MODULE_TABS.map((tab) => {
                const TabIcon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
                      active
                        ? 'bg-[#E8471D] text-white shadow-md'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={currentModule.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              {currentModule.items.map((item) => {
                const ItemIcon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="bg-white/5 border border-white/10 rounded-2xl p-5 hover:bg-white/10 transition-colors"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#E8471D]/20 flex items-center justify-center mb-3">
                      <ItemIcon className="w-5 h-5 text-[#E8471D]" />
                    </div>
                    <h4 className="font-bold text-white text-base mb-1.5">{item.title}</h4>
                    <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm text-gray-300">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <span>✓ বাংলা ও ইংরেজি ভাষা পরিবর্তন</span>
              <span>✓ ডার্ক ও লাইট মোড</span>
              <span>✓ Web + Android অ্যাপ সাপোর্ট</span>
              <span>✓ প্রতিষ্ঠানের সম্পূর্ণ ডেটা আইসোলেশন</span>
            </div>
            <a href="#pricing" className="font-semibold text-[#E8471D] hover:underline">
              প্ল্যান ও প্রাইসিং দেখুন →
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
