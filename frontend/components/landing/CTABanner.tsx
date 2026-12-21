'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';

const FAQ_ITEMS = [
  {
    q: 'কিভাবে আমাদের স্কুল আমার স্কুল ব্যবহার শুরু করবে?',
    a: 'আমাদের ওয়েবসাইটে রেজিস্ট্রেশন করলেই সাথে সাথে আপনার প্রতিষ্ঠানের Free প্ল্যান চালু হয়ে যাবে (৫০ জন শিক্ষার্থী পর্যন্ত ফ্রি)। অথবা লাইভ ডেমো দেখতে "ডেমো দেখুন" পেজ থেকে আবেদন করতে পারেন।',
  },
  {
    q: 'বিকাশ বা নগদের মাধ্যমে কি Standard বা Pro প্ল্যানে আপগ্রেড করা যায়?',
    a: 'হ্যাঁ, ড্যাশবোর্ডের Subscription মেনু থেকে Standard (৳৭০০/মাস) বা Pro (৳১,২০০/মাস) প্ল্যান নির্বাচন করে বিকাশ, নগদ, রকেট বা ব্যাংক ট্রান্সফারের TrxID জমা দিলেই যাচাই শেষে প্ল্যান সক্রিয় করা হয়।',
  },
  {
    q: 'অভিভাবক পোর্টাল ও অটো SMS কিভাবে কাজ করে?',
    a: 'Standard ও Pro প্ল্যানে অভিভাবকরা তাদের মোবাইল নম্বর দিয়ে আলাদা পোর্টালে লগইন করে সন্তানের হাজিরা, হোমওয়ার্ক, রেজাল্ট ও ফি দেখতে পারেন। Pro প্ল্যানে শিক্ষার্থী অনুপস্থিত হলে, ফি তৈরি হলে বা পেমেন্ট করলে স্বয়ংক্রিয় SMS পাঠানো যায়।',
  },
  {
    q: 'স্কুলের নিজস্ব ওয়েবসাইট কি আলাদা করে তৈরি করতে হবে?',
    a: 'না, Pro প্ল্যানে আপনার স্কুলের জন্য স্বয়ংক্রিয়ভাবে একটি সাবডোমেইন ওয়েবসাইট (যেমন: yourschool.amaarapp.online) যুক্ত থাকে — যেখান থেকে ড্যাশবোর্ডের মাধ্যমেই স্লাইডার, শিক্ষক তালিকা, গ্যালারি ও নোটিশ বোর্ড পরিচালনা করা যায়।',
  },
  {
    q: 'পুরনো এক্সেল ফাইল থেকে শিক্ষার্থী তথ্য কি ইমপোর্ট করা যাবে?',
    a: 'হ্যাঁ, Standard ও Pro প্ল্যানে CSV বাল্ক ইমপোর্ট সুবিধা রয়েছে, যার মাধ্যমে শত শত শিক্ষার্থীর তথ্য একসাথে যুক্ত করা যায়।',
  },
];

function FAQItem({ item, index, inView }: { item: (typeof FAQ_ITEMS)[0]; index: number; inView: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.4, delay: index * 0.08 }}
      className="border border-gray-200 rounded-xl overflow-hidden"
    >
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-4 text-left bg-white hover:bg-gray-50 transition-colors"
      >
        <span className="font-semibold text-[#0D1B2A] text-sm pr-4">{item.q}</span>
        <ChevronDown
          className={`w-5 h-5 text-[#E8471D] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-6 pb-5 pt-3 text-sm text-gray-600 leading-relaxed bg-gray-50 border-t border-gray-100">
              {item.a}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function CTABanner() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <>
      {/* FAQ Section */}
      <section id="faq" className="py-20 bg-[#F8FAFC] font-bengali">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row gap-12" ref={ref}>
            {/* Left */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6 }}
              className="lg:w-80 shrink-0"
            >
              <span className="text-sm font-semibold text-[#E8471D] uppercase tracking-wider">
                সাধারণত জিজ্ঞাসিত প্রশ্ন
              </span>
              <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-[#0D1B2A] leading-tight">
                আমার স্কুল সম্পর্কে
                <br />
                <span className="text-[#E8471D]">বহুল জিজ্ঞাসিত প্রশ্ন</span>
              </h2>
              <p className="mt-4 text-sm text-gray-500 leading-relaxed">
                সাবস্ক্রিপশন, অভিভাবক পোর্টাল, ফি কালেকশন ও স্কুল ওয়েবসাইট সম্পর্কে সাধারণ প্রশ্নের উত্তর।
              </p>
              <ul className="mt-5 space-y-2 text-sm text-gray-600">
                {[
                  '৫০ শিক্ষার্থী পর্যন্ত ফ্রি শুরু',
                  'বিকাশ/নগদ/রকেট পেমেন্ট',
                  'অভিভাবক পোর্টাল ও SMS',
                  'সাবডোমেইন স্কুল ওয়েবসাইট',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E8471D] shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/help"
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D1B2A] text-white text-sm font-semibold rounded-full hover:bg-[#1B3A5C] transition-all"
              >
                ব্যবহারকারী গাইড পড়ুন <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>

            {/* Right: accordion */}
            <div className="flex-1 space-y-3">
              {FAQ_ITEMS.map((item, i) => (
                <FAQItem key={item.q} item={item} index={i} inView={inView} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section id="contact" className="py-16 bg-[#E8471D] font-bengali">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
              আপনার প্রতিষ্ঠান ডিজিটাল করতে প্রস্তুত?
            </h2>
            <p className="text-orange-100 mb-8 text-lg">
              কোনো ক্রেডিট কার্ড ছাড়াই আজই ফ্রি অ্যাকাউন্ট তৈরি করুন অথবা লাইভ ডেমো দেখুন।
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/try-demo"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white text-[#E8471D] font-bold rounded-full hover:bg-orange-50 transition-all shadow-lg hover:-translate-y-0.5"
              >
                ডেমো দেখুন <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#0D1B2A] text-white font-bold rounded-full hover:bg-[#1B3A5C] transition-all hover:-translate-y-0.5"
              >
                ফ্রিতে অ্যাকাউন্ট খুলুন
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
}
