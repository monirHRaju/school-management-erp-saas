'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  Cloud,
  Wallet,
  MousePointerClick,
  ShieldCheck,
  Headphones,
  Languages,
} from 'lucide-react';

const WHY = [
  {
    icon: Cloud,
    title: 'ক্লাউড ও মোবাইল ফ্রেন্ডলি',
    desc: 'কম্পিউটার, ট্যাবলেট বা মোবাইল ব্রাউজার এবং Android অ্যাপ — যেকোনো ডিভাইস থেকে নিরাপদ অ্যাক্সেস।',
  },
  {
    icon: Wallet,
    title: 'স্বচ্ছ ও সাশ্রয়ী প্রাইসিং',
    desc: '৫০ জন শিক্ষার্থী পর্যন্ত সম্পূর্ণ ফ্রি প্ল্যান এবং প্রয়োজনে মাত্র ৳৭০০/মাস থেকে আপগ্রেডের সুবিধা।',
  },
  {
    icon: MousePointerClick,
    title: 'সহজ বাংলা ও ইংরেজি UI',
    desc: 'কোনো জটিল ট্রেনিং ছাড়াই শিক্ষক ও অফিস স্টাফ সহজে ব্যবহার করতে পারেন; এক ক্লিকে বাংলা-ইংরেজি পরিবর্তন।',
  },
  {
    icon: ShieldCheck,
    title: 'মাল্টি-রোল নিরাপত্তা',
    desc: 'Admin, Teacher, Accountant ও Guardian — প্রতিটি রোলের জন্য আলাদা অ্যাক্সেস ও এনক্রিপ্টেড ডেটা সুরক্ষা।',
  },
  {
    icon: Languages,
    title: 'অটোমেটেড ওয়ার্কফ্লো',
    desc: 'ফি আদায় করলে অটো আয় এন্ট্রি, অনুপস্থিতিতে অটো SMS এবং ফলাফল অনুযায়ী অটো প্রমোশন।',
  },
  {
    icon: Headphones,
    title: 'সরাসরি সাপোর্ট ও বাংলা গাইড',
    desc: 'প্রতিটি মডিউলের ধাপে ধাপে বাংলা ব্যবহারকারী গাইড এবং সরাসরি ফোন/ইমেইল সাপোর্ট।',
  },
];

export default function Stats() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <section id="why" className="py-20 bg-white font-bengali">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <span className="text-sm font-semibold text-[#E8471D] uppercase tracking-wider">
            কেন আমার স্কুল?
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-[#0D1B2A]">
            আপনার প্রতিষ্ঠানের জন্য{' '}
            <span className="text-[#E8471D]">আমার স্কুল</span> কেন সেরা পছন্দ?
          </h2>
          <p className="mt-4 text-gray-500 max-w-xl mx-auto">
            অতিরিক্ত জটিলতা ছাড়াই একটি পরিচ্ছন্ন, দ্রুত ও নির্ভরযোগ্য ব্যবস্থাপনা অভিজ্ঞতা।
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {WHY.map((w, i) => {
            const Icon = w.icon;
            return (
              <motion.div
                key={w.title}
                initial={{ opacity: 0, y: 20 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.4, delay: i * 0.07 + 0.15 }}
                className="group bg-[#F8FAFC] border border-gray-100 rounded-2xl p-6 shadow-sm hover:bg-[#E8471D] hover:border-[#E8471D] hover:shadow-lg hover:-translate-y-1 transition-all duration-200"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-orange-50 flex items-center justify-center shrink-0 group-hover:bg-white/20 transition-colors duration-200">
                    <Icon className="w-6 h-6 text-[#E8471D] group-hover:text-white transition-colors duration-200" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[#0D1B2A] group-hover:text-white mb-1 transition-colors duration-200">
                      {w.title}
                    </h3>
                    <p className="text-sm text-gray-600 group-hover:text-white/85 leading-relaxed transition-colors duration-200">
                      {w.desc}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
