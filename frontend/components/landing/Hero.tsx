'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Play } from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  }),
};

const HERO_PILLS = [
  'শিক্ষার্থী ও প্রমোশন',
  'ফি, রসিদ ও আয়-ব্যয়',
  'পরীক্ষা ও ট্যাবুলেশন',
  'অভিভাবক পোর্টাল',
  'অটো SMS অ্যালার্ট',
  'স্কুল ওয়েবসাইট',
];

export default function Hero() {
  return (
    <section
      id="home"
      className="relative overflow-hidden bg-white pt-24 pb-12 lg:pt-28 lg:pb-0 font-bengali"
    >
      {/* Subtle dot grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage: `radial-gradient(#E8471D 1px, transparent 1px)`,
          backgroundSize: '32px 32px',
        }}
      />
      {/* Orange glow top-right */}
      <div className="pointer-events-none absolute -top-32 -right-32 w-125 h-125 rounded-full bg-orange-100 blur-3xl opacity-60" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-8">
          {/* Left: Text */}
          <div className="flex-1 text-center lg:text-left space-y-6">
            {/* Label */}
            <motion.p
              custom={0}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 bg-orange-50/80 border border-orange-100 px-3.5 py-1 rounded-full"
            >
              <span className="w-2 h-2 rounded-full bg-[#E8471D] animate-pulse" />
              বাংলাদেশের স্কুল, মাদ্রাসা ও কোচিংয়ের আধুনিক ক্লাউড ERP
            </motion.p>

            {/* Headline */}
            <motion.h1
              custom={1}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="text-4xl sm:text-5xl xl:text-6xl font-bold text-[#0D1B2A] leading-tight"
            >
              আধুনিক{' '}
              <span className="text-[#E8471D]">স্কুল ম্যানেজমেন্ট</span>
              <br />
              সফটওয়্যার{' '}
              <span className="relative inline-block">
                <span className="text-[#E8471D]">আমার স্কুল</span>
                <motion.span
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.5, delay: 0.8, ease: 'easeOut' }}
                  className="absolute left-0 -bottom-1 h-1 w-full bg-[#E8471D]/30 rounded-full origin-left"
                />
              </span>
            </motion.h1>

            {/* Description */}
            <motion.p
              custom={2}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="text-base sm:text-lg text-gray-600 leading-relaxed max-w-xl mx-auto lg:mx-0"
            >
              ভর্তি, মাসিক ফি ও রসিদ, হাজিরা, হোমওয়ার্ক, পরীক্ষা-ফলাফল, অভিভাবক পোর্টাল,
              অটো SMS ও নিজস্ব স্কুল ওয়েবসাইট — সবকিছু একটি সহজ ড্যাশবোর্ডে।
            </motion.p>

            {/* Feature tags */}
            <motion.div
              custom={3}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="flex flex-wrap gap-2 justify-center lg:justify-start"
            >
              {HERO_PILLS.map((f) => (
                <span
                  key={f}
                  className="text-xs font-medium text-gray-700 bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-full"
                >
                  ✓ {f}
                </span>
              ))}
            </motion.div>

            {/* CTAs */}
            <motion.div
              custom={4}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start"
            >
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#E8471D] text-white font-semibold rounded-full hover:bg-[#CC3D18] transition-all duration-200 shadow-lg hover:shadow-xl hover:-translate-y-0.5 group"
              >
                ফ্রিতে শুরু করুন
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                href="/try-demo"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#0D1B2A] text-white font-semibold rounded-full hover:bg-[#1B3A5C] transition-all duration-200 hover:-translate-y-0.5"
              >
                <Play className="w-4 h-4" />
                লাইভ ডেমো দেখুন
              </Link>
            </motion.div>

            {/* Honest trust note */}
            <motion.p
              custom={5}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="text-sm text-gray-500"
            >
              ৫০ জন শিক্ষার্থী পর্যন্ত সম্পূর্ণ ফ্রি · কোনো ক্রেডিট কার্ড লাগবে না · বাংলা ও ইংরেজি সাপোর্ট
            </motion.p>
          </div>

          {/* Right: Laptop Image */}
          <motion.div
            className="flex-1 w-full lg:self-end"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="relative">
              {/* Glow behind image */}
              <div className="absolute inset-8 bg-orange-200/40 rounded-full blur-3xl" />
              <Image
                src="/hero-laptop.png"
                alt="আমার স্কুল ড্যাশবোর্ড প্রিভিউ"
                width={760}
                height={520}
                className="relative w-full h-auto drop-shadow-2xl"
                priority
              />
            </div>
          </motion.div>
        </div>
      </div>

      {/* Wave divider */}
      <div className="hidden lg:block overflow-hidden leading-none">
        <svg viewBox="0 0 1440 48" className="w-full" preserveAspectRatio="none" style={{ height: 48 }}>
          <path d="M0,48 C360,0 1080,0 1440,48 L1440,48 L0,48 Z" fill="#F8FAFC" />
        </svg>
      </div>
    </section>
  );
}
