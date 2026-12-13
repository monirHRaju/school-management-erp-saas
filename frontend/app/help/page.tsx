'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  BookOpen,
  GraduationCap,
  Receipt,
  CalendarCheck,
  Trophy,
  MessageSquare,
  Settings,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Printer,
  ChevronRight,
  ExternalLink,
  Phone,
  Mail,
  FileText,
  Users,
  CreditCard,
  SlidersHorizontal,
  PartyPopper,
  ShieldCheck,
  Sparkles,
  HelpCircle,
  LayoutDashboard
} from 'lucide-react';

interface HelpSection {
  id: string;
  title: string;
  icon: any;
  description: string;
  badge?: string;
  steps: {
    title: string;
    description: string;
    bulletPoints?: string[];
    tips?: string;
    warning?: string;
    path?: string;
  }[];
}

const HELP_DATA: HelpSection[] = [
  {
    id: 'setup',
    title: '১. প্রাথমিক স্কুল ও একাডেমিক সেটআপ',
    icon: Settings,
    badge: 'প্রথম কাজ',
    description: 'সফটওয়্যার ব্যবহারের শুরুতে প্রতিষ্ঠান প্রধান বা অ্যাডমিনের প্রাথমিক তথ্য, সেশন, ক্লাস ও বিষয়সমূহ কনফিগার করার নির্দেশিকা।',
    steps: [
      {
        title: 'ধাপ ১: সাধারণ তথ্য ও লোগো যুক্ত করা',
        description: 'আপনার স্কুলের নাম, ঠিকানা, অফিসিয়াল ফোন নম্বর এবং প্রধান শিক্ষকের স্বাক্ষর আপলোড করুন। এই তথ্যগুলো ফি রসিদ, প্রবেশপত্র ও মার্কশিটে স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।',
        bulletPoints: [
          'ড্যাশবোর্ড থেকে Settings (সেটিংস) → General (সাধারণ) মেনুতে যান।',
          'প্রতিষ্ঠানের পূর্ণ নাম, ঠিকানা, ইমেইল এবং মোবাইল নম্বর দিন।',
          'স্কুলের অফিসিয়াল লোগো এবং প্রধান শিক্ষকের ডিজিটাল স্বাক্ষরের ছবি আপলোড করুন।',
          '"সংরক্ষণ করুন" (Save) বাটনে চাপ দিন।'
        ],
        tips: 'লোগো এবং স্বাক্ষরের ছবি PNG ফরম্যাটে দিলে রসিদ ও মার্কশিটে সবচেয়ে নিখুঁতভাবে প্রিন্ট হবে।',
        path: '/dashboard/settings'
      },
      {
        title: 'ধাপ ২: শিক্ষাবর্ষ (সেশন) ও ক্লাস নির্ধারণ',
        description: 'প্রতিটি নতুন বছরের জন্য সেশন (যেমন: ২০২৫, ২০২৬) এবং স্কুলের সকল শ্রেণি (Class) ও শাখা (Section) যুক্ত করুন।',
        bulletPoints: [
          'সেটিংস থেকে Academic (একাডেমিক) মেনুতে প্রবেশ করুন।',
          '"সেশন যোগ করুন" অপশনে চলতি শিক্ষাবর্ষ (যেমন: ২০২৬) লিখুন এবং চালু রাখুন।',
          'এরপর আপনার প্রতিষ্ঠানে পাঠদানকৃত শ্রেণিগুলো (যেমন: নার্সারি, ১ম, ২য়, ১০ম ইত্যাদি) পর্যায়ক্রমে যুক্ত করুন।',
          'প্রতিটি ক্লাসের শাখা বা সেকশন (যেমন: ক, খ, A, B) এবং প্রতি শাখার সর্বোচ্চ আসন সংখ্যা নির্ধারণ করুন।'
        ],
        path: '/dashboard/settings/academic'
      },
      {
        title: 'ধাপ ৩: বিষয়সমূহ (Subjects) যুক্ত করা',
        description: 'শ্রেণিভিত্তিক পাঠ্য বিষয় ও পরীক্ষার পূর্ণমান নির্ধারণ করুন।',
        bulletPoints: [
          'একাডেমিক সেটিংস থেকে "বিষয়সমূহ" (Subjects) ট্যাবে ক্লিক করুন।',
          'শ্রেণি নির্বাচন করে বিষয়ের নাম (বাংলা, ইংরেজি, গণিত ইত্যাদি) এবং বিষয় কোড লিখুন।',
          'থিওরি ও প্র্যাক্টিক্যাল পূর্ণমান থাকলে তা উল্লেখ করে সংরক্ষণ করুন।'
        ],
        tips: 'নম্বর এন্ট্রি ও রেজাল্ট প্রসেসিং সহজ করতে আগেই সকল বিষয়ের তালিকা তৈরি করে নিন।'
      },
      {
        title: 'ধাপ ৪: শিক্ষক ও স্টাফ অ্যাকাউন্ট তৈরি',
        description: 'সহকারী শিক্ষক ও হিসাবরক্ষকদের জন্য আলাদা ইউজার আইডি তৈরি করে দায়িত্ব বণ্টন করুন।',
        bulletPoints: [
          'ড্যাশবোর্ড থেকে "ব্যবহারকারী পরিচালনা" (Manage Users) মেনুতে যান।',
          '"নতুন ব্যবহারকারী" বাটনে ক্লিক করে নাম, মোবাইল নম্বর এবং পাসওয়ার্ড দিন।',
          'রোল নির্ধারণ করুন: Teacher (শিক্ষক), Accountant (হিসাবরক্ষক) অথবা Staff (কর্মী)।',
          'শিক্ষকগণ কেবল তাদের নির্ধারিত ক্লাসের হাজিরা ও নম্বর ইনপুট করতে পারবেন, আর্থিক তথ্যের নিয়ন্ত্রণ অ্যাডমিনের হাতে থাকবে।'
        ],
        path: '/dashboard/users'
      }
    ]
  },
  {
    id: 'students',
    title: '২. শিক্ষার্থী ভর্তি ও তথ্য পরিচালনা',
    icon: GraduationCap,
    badge: 'দৈনন্দিন কাজ',
    description: 'নতুন শিক্ষার্থী ভর্তি, ছবি আপলোড, স্টুডেন্ট ডাটাবেজ ফিল্টারিং এবং প্রবেশপত্র (Admit Card) প্রিন্ট করার নিয়ম।',
    steps: [
      {
        title: 'ধাপ ১: নতুন শিক্ষার্থী ভর্তি ফরম পূরণ',
        description: 'অফিস বা অনলাইন আবেদনের মাধ্যমে আসা শিক্ষার্থীর তথ্য সফটওয়্যারে এন্ট্রি করুন।',
        bulletPoints: [
          'ড্যাশবোর্ডের বামের সাইডবার থেকে "নতুন ভর্তি" (New Admission) অপশনে যান।',
          'শিক্ষার্থীর পূর্ণ নাম (বাংলা ও ইংরেজি), জন্ম তারিখ ও রক্তের গ্রুপ দিন।',
          'শিক্ষাবর্ষ, শ্রেণি, শাখা ও রোল নম্বর বরাদ্দ করুন।',
          'পিতা-মাতার নাম এবং SMS নোটিফিকেশনের জন্য সচল অভিভাবক মোবাইল নম্বর দিন।',
          'শিক্ষার্থীর পাসপোর্টের সাইজের ছবি আপলোড করুন এবং "ভর্তি নিশ্চিত করুন" বাটনে চাপুন।'
        ],
        tips: 'অভিভাবকের মোবাইল নম্বরটি ইংরেজি ডিজিটে (যেমন: 017XXXXXXXX) দিলে স্বয়ংক্রিয় SMS পৌঁছাতে কোনো সমস্যা হয় না।',
        path: '/dashboard/students/new'
      },
      {
        title: 'ধাপ ২: সকল শিক্ষার্থীর তালিকা দেখা ও ফিল্টার করা',
        description: 'শ্রেণি, শাখা বা রোল অনুযায়ী মুহূর্তেই যেকোনো শিক্ষার্থীর তথ্য অনুসন্ধান করুন।',
        bulletPoints: [
          '"শিক্ষার্থী" → "সকল শিক্ষার্থী" (All Students) পেজে যান।',
          'নির্দিষ্ট শ্রেণি বা সেকশন সিলেক্ট করলেই সেই ক্লাসের সকল শিক্ষার্থীর তালিকা চলে আসবে।',
          'সার্চ বক্সে শিক্ষার্থীর নাম, রোল বা মোবাইল নম্বর লিখে খুঁজুন।',
          'প্রয়োজনে "এডিট" আইকনে ক্লিক করে যেকোনো তথ্য বা ছবি আপডেট করতে পারবেন।'
        ],
        path: '/dashboard/students'
      },
      {
        title: 'ধাপ ৩: পরীক্ষার প্রবেশপত্র (Admit Card) প্রিন্ট',
        description: 'পরীক্ষার পূর্বে এক ক্লিকে পুরো ক্লাসের শিক্ষার্থীদের জন্য ছবি ও রুলসসহ প্রবেশপত্র তৈরি করুন।',
        bulletPoints: [
          '"শিক্ষার্থী" মেনু থেকে "প্রবেশপত্র" (Admit Card) অপশনে ক্লিক করুন।',
          'পরীক্ষার নাম, শিক্ষাবর্ষ এবং শ্রেণি সিলেক্ট করুন।',
          'সফটওয়্যারটি স্বয়ংক্রিয়ভাবে প্রতিষ্ঠানের লোগো, শিক্ষার্থীর ছবি, রোল ও পরীক্ষার সময়সূচিসহ কার্ড প্রস্তুত করবে।',
          '"প্রিন্ট" বাটনে ক্লিক করে সরাসরি A4 পেপারে প্রিন্ট করে নিন।'
        ],
        tips: 'প্রিন্ট ডায়ালগে "More settings" এ গিয়ে Headers and Footers অপশন বন্ধ রাখলে প্রবেশপত্র আরও পরিচ্ছন্ন দেখাবে।',
        path: '/dashboard/students/admit-card'
      }
    ]
  },
  {
    id: 'fees',
    title: '৩. ফি কালেকশন ও হিসাবরক্ষণ',
    icon: Receipt,
    badge: 'হিসাব শাখা',
    description: 'মাসিক ফি তৈরি, তাৎক্ষণিক রসিদ প্রিন্ট, বকেয়া তালিকা পর্যবেক্ষণ এবং আয়-ব্যয়ের হিসাব সংরক্ষণ।',
    steps: [
      {
        title: 'ধাপ ১: ফি-এর ধরন নির্ধারণ (Fee Types)',
        description: 'আপনার প্রতিষ্ঠানে কী কী ধরণের ফি প্রচলিত আছে তা আগে সেট করে নিন।',
        bulletPoints: [
          'ড্যাশবোর্ড থেকে "হিসাব" → "ফি ও বকেয়া" মেনুতে যান।',
          'ফি কাঠামোতে যুক্ত করুন: যেমন মাসিক বেতন, সেশন চার্জ, পরীক্ষার ফি, ভর্তি ফি, পরিবহন ইত্যাদি।',
          'প্রতিটি ক্লাসের জন্য নির্ধারিত টাকার পরিমাণ সেট করে রাখুন।'
        ],
        path: '/dashboard/fees'
      },
      {
        title: 'ধাপ ২: পুরো ক্লাসের জন্য এক ক্লিকে মাসিক ফি তৈরি (Generate Fee)',
        description: 'প্রতি মাসের শুরুতে নির্দিষ্ট শ্রেণির সকল শিক্ষার্থীর নামে একসাথে ফি বিল তৈরি করুন।',
        bulletPoints: [
          '"ফি ও বকেয়া" পেজে গিয়ে "ফি জেনারেট করুন" বাটনে ক্লিক করুন।',
          'শ্রেণি ও সংশ্লিষ্ট মাস (যেমন: জানুয়ারি, ফেব্রুয়ারি) নির্বাচন করুন।',
          'নিশ্চিত করলেই ওই ক্লাসের সকল শিক্ষার্থীর একাউন্টে বকেয়া হিসেবে ইনভয়েস যুক্ত হবে।'
        ]
      },
      {
        title: 'ধাপ ৩: শিক্ষার্থী থেকে ফি গ্রহণ ও ক্যাশ রসিদ প্রিন্ট',
        description: 'অভিভাবক বা শিক্ষার্থী যখন ফি পরিশোধ করতে আসবে:',
        bulletPoints: [
          'শিক্ষার্থীর রোল বা মোবাইল নম্বর দিয়ে সার্চ করে তার প্রোফাইল খুলুন।',
          'যে যে ফি পরিশোধ করা হচ্ছে সেগুলো টিক চিহ্ন দিন (বা আংশিক পরিশোধ হলে টাকার পরিমাণ লিখুন)।',
          'পেমেন্ট মেথড (Cash / bKash / Nagad) সিলেক্ট করে "ফি গ্রহণ করুন" বাটনে চাপ দিন।',
          'সাথে সাথে ৩ কপির ক্যাশ রসিদ (অফিস কপি, ব্যাংক/হিসাব কপি, অভিভাবক কপি) স্ক্রিনে আসবে যা এক ক্লিকে প্রিন্ট করা যায়।'
        ],
        tips: 'সিস্টেমে অটোমেটিক ইনভয়েস নম্বর তৈরি হয়, তাই ম্যানুয়াল কোনো খাতা লেখার প্রয়োজন হয় না।'
      },
      {
        title: 'ধাপ ৪: বকেয়া তালিকা (Due List) ও রিমাইন্ডার SMS',
        description: 'কার কত টাকা বকেয়া আছে তা এক নজরে দেখে SMS নোটিফিকেশন দিন।',
        bulletPoints: [
          'বকেয়া ফিল্টারে ক্লিক করে শ্রেণি সিলেক্ট করলে কাদের বেতন বাকি আছে তাদের তালিকা দেখাবে।',
          'সরাসরি তালিকা থেকে নির্দিষ্ট বা সকল বকেয়াদারদের অভিভাবকের মোবাইলে বকেয়া নোটিশ পাঠাতে পারবেন।'
        ]
      },
      {
        title: 'ধাপ ৫: দৈনিক আয়-ব্যয় এবং ক্যাশ রিপোর্ট',
        description: 'দিনের শেষে ক্যাশ মিলানো ও প্রতিষ্ঠানের খরচ নোট করা।',
        bulletPoints: [
          '"হিসাব" → "আয় / ব্যয়" মেনু থেকে শিক্ষাপ্রতিষ্ঠানের সকল সাধারণ খরচ (যেমন: বিদ্যুৎ বিল, আপ্যায়ন, স্টেশনারি) এন্ট্রি করুন।',
          'দৈনিক বা মাসিক নির্দিষ্ট তারিখের মধ্যে মোট কত টাকা ফি জমা হলো এবং কত টাকা খরচ হলো তার সামারি রিপোর্ট ডাউনলোড করুন।'
        ],
        path: '/dashboard/income-expense'
      }
    ]
  },
  {
    id: 'attendance',
    title: '৪. ডিজিটাল উপস্থিতি ও অটো SMS',
    icon: CalendarCheck,
    badge: 'দৈনিক কাজ',
    description: 'ক্লাসরুমের দৈনিক হাজিরা গ্রহণ, অনুপস্থিত শিক্ষার্থীদের অভিভাবককে বার্তা প্রদান এবং ছুটির তালিকা।',
    steps: [
      {
        title: 'ধাপ ১: মোবাইল বা কম্পিউটার দিয়ে হাজিরা গ্রহণ',
        description: 'ক্লাস শিক্ষক বা দায়িত্বপ্রাপ্ত স্টাফ খুব দ্রুত হাজিরা মার্ক করতে পারবেন:',
        bulletPoints: [
          'সাইডবার থেকে "উপস্থিতি" → "উপস্থিতি নিন" (Take Attendance) মেনুতে প্রবেশ করুন।',
          'সংশ্লিষ্ট শ্রেণি ও সেকশন সিলেক্ট করুন। ডিফল্টভাবে সকল শিক্ষার্থী "উপস্থিত" (Present) থাকে।',
          'যেসব শিক্ষার্থী অনুপস্থিত শুধুমাত্র তাদের নামের পাশে "Absent" এ ক্লিক করুন।',
          '"উপস্থিতি সম্পন্ন করুন" বাটনে চাপ দিন।'
        ],
        tips: 'মোবাইল ব্রাউজার দিয়েও শিক্ষকগণ ক্লাসে দাঁড়িয়ে ২ মিনিটে সম্পূর্ণ হাজিরা সম্পন্ন করতে পারেন।',
        path: '/dashboard/attendance'
      },
      {
        title: 'ধাপ ২: অনুপস্থিতি SMS এলার্ট (Absent SMS Alert)',
        description: 'হাজিরা সাবমিট করার সাথে সাথে অনুপস্থিত শিক্ষার্থীদের অভিভাবকের মোবাইলে সতর্কবার্তা পাঠানো যায়।',
        bulletPoints: [
          'হাজিরা সাবমিট উইন্ডোতে "অনুপস্থিতদের SMS পাঠান" অপশন চালু রাখুন।',
          'স্বয়ংক্রিয়ভাবে অভিভাবকের মোবাইলে বাংলায় এসএমএস চলে যাবে: "সম্মানিত অভিভাবক, আপনার সন্তান [নাম] আজ [তারিখ] বিদ্যালয়ে অনুপস্থিত রয়েছে।"'
        ]
      },
      {
        title: 'ধাপ ৩: মাসিক উপস্থিতি প্রতিবেদন (Monthly Attendance Sheet)',
        description: 'মাস শেষে হাজিরা রেজিস্টার শিট প্রিন্ট ও পর্যালোচনা।',
        bulletPoints: [
          '"উপস্থিতি প্রতিবেদন" (Attendance Report) ট্যাবে যান।',
          'মাস এবং শ্রেণি নির্ধারণ করলে পুরো মাসের দৈনিক উপস্থিতি ও উপস্থিতির হার (%) এক নজরে ছক আকারে দেখা যাবে।'
        ]
      },
      {
        title: 'ধাপ ৪: ছুটির তালিকা (Holidays) নির্ধারণ',
        description: 'সরকারি ছুটি ও প্রতিষ্ঠানের নিজস্ব বন্ধের দিন তালিকাভুক্ত করুন।',
        bulletPoints: [
          '"ছুটির দিন" মেনু থেকে ছুটির উপলক্ষ (যেমন: ঈদ, পূজা, জাতীয় দিবস) এবং তারিখের রেঞ্জ যুক্ত করুন।',
          'ছুটির দিনগুলোতে উপস্থিতির হিসাব স্বয়ংক্রিয়ভাবে বন্ধ থাকবে।'
        ]
      }
    ]
  },
  {
    id: 'exams',
    title: '৫. পরীক্ষা, গ্রেডিং ও মার্কশিট তৈরি',
    icon: Trophy,
    badge: 'ফলাফল শাখা',
    description: 'পরীক্ষার শিডিউল তৈরি, নম্বর প্রদান, ট্যাবুলেশন শিট জেনারেট এবং প্রোগ্রেস রিপোর্ট প্রিন্ট।',
    steps: [
      {
        title: 'ধাপ ১: পরীক্ষার নাম তৈরি ও সময়সূচি',
        description: 'সেশনের অধীনে পরীক্ষাগুলোর তালিকা প্রস্তুত করুন।',
        bulletPoints: [
          'ড্যাশবোর্ড থেকে "পরীক্ষা" → "পরীক্ষার তালিকা" (Exam List) এ যান।',
          '"নতুন পরীক্ষা তৈরি করুন" এ ক্লিক করে নাম দিন: যেমন "১ম সাময়িক পরীক্ষা ২০২৬" বা "বার্ষিক মূল্যায়ন"।',
          'পরীক্ষা শুরুর তারিখ ও সমাপ্তির তারিখ নির্ধারণ করুন।'
        ],
        path: '/dashboard/exams'
      },
      {
        title: 'ধাপ ২: গ্রেডিং সিস্টেম কনফিগারেশন',
        description: 'শিক্ষা বোর্ডের নিয়ম অনুসারে গ্রেড ও গ্রেড পয়েন্ট নির্ধারণ:',
        bulletPoints: [
          '"পরীক্ষা" → "গ্রেডিং" (Grading) মেনুতে যান।',
          'স্ট্যান্ডার্ড গ্রেড নির্ধারণ করুন (যেমন: ৮০-১০০ = A+ [5.00], ৭০-৭৯ = A [4.00], ৩৩ এর নিচে = F [0.00])।',
          'একবার গ্রেডিং রুলস সেট করলে সকল পরীক্ষার জন্য তা প্রযোজ্য হবে।'
        ],
        path: '/dashboard/exams/grading'
      },
      {
        title: 'ধাপ ৩: বিষয়ভিত্তিক নম্বর এন্ট্রি (Mark Entry)',
        description: 'শিক্ষকগণ তাদের বিষয়ের প্রাপ্ত নম্বর সহজে সফটওয়্যারে ইনপুট দিতে পারবেন।',
        bulletPoints: [
          '"ফলাফল" → "নম্বর প্রদান" (Mark Entry) অপশনে যান।',
          'পরীক্ষা, শ্রেণি, সেকশন এবং বিষয় সিলেক্ট করে "শিক্ষার্থীদের তালিকা আনুন" এ চাপ দিন।',
          'প্রত্যেক শিক্ষার্থীর রোল ও নামের পাশে প্রাপ্ত নম্বর লিখে "সংরক্ষণ করুন" (Save Marks) এ ক্লিক করুন।'
        ],
        tips: 'নম্বর ইনপুটের সময় কিবোর্ডের Tab বা Enter চাপলে দ্রুত পরবর্তী শিক্ষার্থীর ঘরে কার্সর চলে যাবে।',
        path: '/dashboard/results/entry'
      },
      {
        title: 'ধাপ ৪: ট্যাবুলেশন শিট ও প্রোগ্রেস রিপোর্ট / মার্কশিট প্রিন্ট',
        description: 'ফলাফল প্রকাশ ও অভিভাবকদের কাছে দেওয়ার জন্য দৃষ্টিনন্দন মার্কশিট প্রিন্ট।',
        bulletPoints: [
          '"ট্যাবুলেশন শিট" মেনুতে গিয়ে এক ক্লিকে পুরো ক্লাসের সকল বিষয়ের ফলাফল, মোট নম্বর, গ্রেড ও মেধা স্থান (Rank) সম্বলিত মাস্টার শিট দেখুন ও প্রিন্ট করুন।',
          '"ফলাফল তালিকা" থেকে যেকোনো শিক্ষার্থীর নামের পাশে "মার্কশিট" বাটনে ক্লিক করলে প্রাতিষ্ঠানিক লোগো, স্বাক্ষর ও গ্রেড পয়েন্টসহ পূর্ণাঙ্গ রিপোর্ট কার্ড তৈরি হবে।'
        ],
        path: '/dashboard/results'
      }
    ]
  },
  {
    id: 'sms',
    title: '৬. এসএমএস ও ডিজিটাল নোটিশ বোর্ড',
    icon: MessageSquare,
    badge: 'যোগাযোগ',
    description: 'অভিভাবকদের মোবাইল নম্বরে বার্তা প্রেরণ, নোটিশ প্রকাশ এবং রিচার্জের নিয়মাবলী।',
    steps: [
      {
        title: 'ধাপ ১: জরুরি নোটিশ বা সাধারণ SMS পাঠানো',
        description: 'স্কুল বন্ধের নোটিশ, জরুরি সভা বা পরীক্ষার তথ্য সকল অভিভাবককে জানাতে:',
        bulletPoints: [
          'ড্যাশবোর্ডের "বার্তা পাঠান" → "এসএমএস পাঠান" (Send SMS) মেনুতে যান।',
          'প্রাপক নির্বাচন করুন: "সকল অভিভাবক", "নির্দিষ্ট শ্রেণি" অথবা "শিক্ষকবৃন্দ"।',
          'বক্সের মধ্যে বাংলায় বা ইংরেজিতে বার্তা টাইপ করুন।',
          '"এসএমএস পাঠান" এ ক্লিক করলেই দ্রুত মেসেজ ডেলিভারি হয়ে যাবে।'
        ],
        tips: 'বাংলায় মেসেজ পাঠানোর সময় প্রতি ৭০ অক্ষরে একটি SMS কাউন্ট হয়। মেসেজ সংক্ষিপ্ত রাখলে খরচ সাশ্রয় হবে।',
        path: '/dashboard/sms'
      },
      {
        title: 'ধাপ ২: ডিজিটাল স্কুল নোটিশ প্রকাশ',
        description: 'ওয়েবসাইট ও স্টুডেন্ট পোর্টালে দেখানোর জন্য নোটিশ বোর্ড আপডেট রাখা।',
        bulletPoints: [
          '"বিজ্ঞপ্তি" → "স্কুলের বিজ্ঞপ্তি" (School Notices) এ গিয়ে "নতুন বিজ্ঞপ্তি তৈরি" এ চাপ দিন।',
          'বিজ্ঞপ্তির শিরোনাম এবং বিস্তারিত বিবরণ লিখুন। প্রয়োজনে PDF ফাইল বা ছবি সংযুক্ত করুন।'
        ],
        path: '/dashboard/school-notices'
      },
      {
        title: 'ধাপ ৩: এসএমএস প্যাক রিচার্জ বা ক্রয় করা',
        description: 'আপনার স্কুল একাউন্টে SMS ব্যালেন্স শেষ হয়ে গেলে:',
        bulletPoints: [
          '"বার্তা পাঠান" → "এসএমএস কিনুন" (Buy SMS) মেনুতে প্রবেশ করুন।',
          'আপনার প্রয়োজনীয় প্যাকেজ (১০০০, ৫০০০ বা ১০০০০ SMS) সিলেক্ট করুন।',
          'বিকাশ/নগদ বা ব্যাংক ট্রান্সফারের মাধ্যমে পেমেন্ট সম্পন্ন করে রিকোয়েস্ট জমা দিন। সুপার অ্যাডমিন কয়েক মিনিটের মধ্যে ব্যালেন্স যুক্ত করে দেবেন।'
        ],
        path: '/dashboard/sms-order'
      }
    ]
  },
  {
    id: 'faq',
    title: '৭. সচরাচর জিজ্ঞাসা ও ট্রাবলশুটিং (FAQ)',
    icon: HelpCircle,
    badge: 'সহায়তা',
    description: 'ব্যবহারকারীদের সচরাচর যেসব সমস্যার সম্মুখীন হতে হয় এবং তাদের তাৎক্ষণিক সমাধান।',
    steps: [
      {
        title: 'প্রশ্ন ১: প্রিন্ট করার সময় পেজের মার্জিন কেটে যাচ্ছে বা এক পেজে আসছে না। কী করব?',
        description: 'ব্রাউজারের প্রিন্ট উইন্ডো ওপেন হলে ডানপাশের সেটিংস লক্ষ্য করুন:',
        bulletPoints: [
          'Paper Size সিলেক্ট করুন: "A4"।',
          'Margins অপশন সিলেক্ট করুন: "Default" অথবা "None"।',
          'Options থেকে "Headers and Footers" অপশনটি আনচেক (Uncheck) করে দিন।',
          'প্রয়োজনে Scale অপশনটি "Fit to printable area" অথবা "95%" নির্ধারণ করুন।'
        ]
      },
      {
        title: 'প্রশ্ন ২: কোনো শিক্ষার্থীর ফি মওকুফ (Discount / Waiver) কীভাবে দিতে হবে?',
        description: 'দরিদ্র বা মেধাবী শিক্ষার্থীদের জন্য ফি ছাড়ের নিয়ম:',
        bulletPoints: [
          'শিক্ষার্থীর বকেয়া ফি কালেকশন করার সময় "ছাড়" (Discount) এর বক্সে যে পরিমাণ টাকা মওকুফ করতে চান তা লিখুন।',
          'সিস্টেম মোট বিল থেকে ছাড়ের টাকা বিয়োগ করে অবশিষ্ট টাকার রসিদ প্রস্তুত করবে।'
        ]
      },
      {
        title: 'প্রশ্ন ৩: মোবাইল ফোন থেকে সফটওয়্যারটি ব্যবহার করা সম্ভব কি?',
        description: 'হ্যাঁ, আমাদের সফটওয়্যারটি সম্পূর্ণ মোবাইল ফ্রেন্ডলি ও রেসপন্সিভ ডিজাইন করা।',
        bulletPoints: [
          'যেকোনো অ্যান্ড্রয়েড বা আইফোনের Google Chrome ব্রাউজার দিয়ে https://amaarapp.online এ প্রবেশ করে সহজে কাজ করতে পারবেন।',
          'মোবাইলের হোম স্ক্রিনে যুক্ত করতে Chrome মেনু থেকে "Add to Home Screen" অপশনে চাপ দিন।'
        ]
      },
      {
        title: 'প্রশ্ন ৪: নতুন বছরের শুরুতে শিক্ষার্থীদের নতুন ক্লাসে প্রমোশন দেব কীভাবে?',
        description: 'প্রতি বছর নতুন করে ভর্তি না করে আগের শিক্ষার্থীদের এক ক্লিকে পরবর্তী ক্লাসে প্রমোশন দেওয়া যায়।',
        bulletPoints: [
          'প্রথমে Settings → Academic → Sessions থেকে নতুন শিক্ষাবর্ষ (যেমন ২০২৭) তৈরি করুন এবং Classes-এ প্রতিটি শ্রেণির Next Class নির্ধারণ করুন।',
          'বার্ষিক বা চূড়ান্ত পরীক্ষার ফলাফল চূড়ান্ত হওয়ার পর "শিক্ষার্থী → শিক্ষার্থী প্রমোশন" (Promote Students) অথবা বার্ষিক ফলাফল পাতার "Promote Passed Students" বাটন ব্যবহার করুন।',
          'Annual Result, Specific Exam অথবা Manual মোডে উত্তীর্ণ শিক্ষার্থীদের মেধাক্রম অনুযায়ী রোল নম্বর, রিপিট বা সমাপনী শ্রেণির শিক্ষার্থীদের Graduated নির্বাচন করে প্রমোশন সম্পন্ন করুন এবং প্রয়োজনে নতুন সেশন ফি ও মাসিক বেতন আপডেট করুন।'
        ]
      }
    ]
  }
];

export default function HelpPage() {
  const [activeTab, setActiveTab] = useState<string>('setup');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Filter sections based on search query
  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return HELP_DATA;
    const q = searchQuery.toLowerCase().trim();
    return HELP_DATA.filter((sec) => {
      const matchTitle = sec.title.toLowerCase().includes(q);
      const matchDesc = sec.description.toLowerCase().includes(q);
      const matchStep = sec.steps.some(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.bulletPoints?.some((b) => b.toLowerCase().includes(q))
      );
      return matchTitle || matchDesc || matchStep;
    });
  }, [searchQuery]);

  const currentSection = useMemo(() => {
    return filteredData.find((s) => s.id === activeTab) || filteredData[0] || HELP_DATA[0];
  }, [filteredData, activeTab]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-bengali">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 shadow-sm print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-9 h-9 rounded-xl bg-[#E8471D] flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-[#0D1B2A] dark:text-white">
                আমার <span className="text-[#E8471D]">স্কুল</span>
              </span>
            </Link>
            <span className="hidden sm:inline-block text-xs font-semibold px-2.5 py-1 bg-orange-100 text-[#E8471D] dark:bg-orange-950/60 dark:text-orange-300 rounded-full">
              ব্যবহারকারী নির্দেশিকা
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="প্রিন্ট বা PDF হিসেবে সংরক্ষণ করুন"
            >
              <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span className="hidden md:inline">প্রিন্ট / PDF</span>
            </button>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg bg-[#E8471D] hover:bg-[#CC3D18] text-white shadow-sm transition"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>ড্যাশবোর্ডে যান</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <div className="bg-gradient-to-b from-white to-slate-100 dark:from-slate-900 dark:to-slate-950 border-b border-slate-200 dark:border-slate-800 py-10 px-4 sm:px-6 lg:px-8 print:py-4">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/50 rounded-full text-xs font-semibold text-[#E8471D] mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            সহজ ও ধাপে ধাপে নির্দেশিকা
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-3">
            আমার স্কুল ERP হেল্প ও ব্যবহারকারী গাইড
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto mb-6">
            স্কুল অ্যাডমিন, শিক্ষক, ও হিসাবরক্ষকদের জন্য সফটওয়্যারের সকল মডিউল ব্যবহারের পূর্ণাঙ্গ বাংলায় গাইড ও টিপস।
          </p>

          {/* Search Bar */}
          <div className="relative max-w-xl mx-auto print:hidden">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="যেকোনো বিষয় খুঁজুন (যেমন: ফি আদায়, হাজিরা, প্রবেশপত্র, রেজাল্ট, এসএমএস)..."
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#E8471D] focus:border-transparent shadow-sm"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-2 py-1"
              >
                রিসেট
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Documentation Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sidebar Navigation */}
          <aside className="lg:col-span-4 xl:col-span-3 space-y-2 sticky top-24 print:hidden">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 py-1">
              নির্দেশিকার অধ্যায়সমূহ
            </div>
            <nav className="space-y-1">
              {filteredData.map((sec) => {
                const IconComponent = sec.icon;
                const isActive = currentSection?.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    onClick={() => {
                      setActiveTab(sec.id);
                      window.scrollTo({ top: 340, behavior: 'smooth' });
                    }}
                    className={`w-full flex items-center justify-between text-left px-3.5 py-3 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-[#E8471D] text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <IconComponent className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`} />
                      <span className="truncate">{sec.title}</span>
                    </div>
                    {sec.badge && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sec.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Quick Contact Card */}
            <div className="mt-8 p-4 rounded-2xl bg-orange-50/80 dark:bg-slate-900 border border-orange-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <div className="font-bold text-sm text-[#0D1B2A] dark:text-white flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#E8471D]" />
                সরাসরি সহায়তা প্রয়োজন?
              </div>
              <p>যেকোনো প্রযুক্তিগত সহায়তা বা কাস্টমাইজেশনের জন্য আমাদের সাপোর্ট টিমের সাথে যোগাযোগ করুন।</p>
              <div className="pt-2 border-t border-orange-200/60 dark:border-slate-800 space-y-1">
                <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                  <Phone className="w-3.5 h-3.5 text-[#E8471D]" />
                  <span>01712-378140</span>
                </div>
                <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                  <Mail className="w-3.5 h-3.5 text-[#E8471D]" />
                  <span>support@amaarapp.online</span>
                </div>
              </div>
            </div>
          </aside>

          {/* Content Area */}
          <section className="lg:col-span-8 xl:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
            {currentSection ? (
              <div className="space-y-8">
                {/* Section Header */}
                <div className="border-b border-slate-100 dark:border-slate-800 pb-5">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-[#E8471D] flex items-center justify-center font-bold">
                      <currentSection.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                        {currentSection.title}
                      </h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        {currentSection.description}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Steps List */}
                <div className="space-y-6">
                  {currentSection.steps.map((step, idx) => (
                    <div
                      key={idx}
                      className="border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 rounded-xl p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[#E8471D]/10 text-[#E8471D] font-bold text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <h3 className="font-bold text-base text-slate-900 dark:text-white">
                            {step.title}
                          </h3>
                        </div>
                        {step.path && (
                          <Link
                            href={step.path}
                            className="hidden sm:inline-flex items-center gap-1 text-xs text-[#E8471D] hover:underline font-medium print:hidden"
                          >
                            <span>সরাসরি পেজে যান</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {step.description}
                      </p>

                      {step.bulletPoints && step.bulletPoints.length > 0 && (
                        <ul className="space-y-2 pt-1 text-sm text-slate-700 dark:text-slate-300">
                          {step.bulletPoints.map((bp, bIdx) => (
                            <li key={bIdx} className="flex items-start gap-2.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              <span>{bp}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Tips Callout */}
                      {step.tips && (
                        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">দরকারী টিপস: </span>
                            {step.tips}
                          </div>
                        </div>
                      )}

                      {/* Warning Callout */}
                      {step.warning && (
                        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">সতর্কতা: </span>
                            {step.warning}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Section Bottom Navigation */}
                <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between print:hidden">
                  <div className="text-xs text-slate-400">
                    আমার স্কুল ERP — ভার্সন ২.০ (বাংলা ম্যানুয়াল)
                  </div>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#E8471D] hover:underline"
                  >
                    <span>সফটওয়্যার ড্যাশবোর্ডে প্রবেশ করুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="text-center py-12 text-slate-500">
                কোনো তথ্য খুঁজে পাওয়া যায়নি। অনুসন্ধান ফিল্টারটি মুছে আবার চেষ্টা করুন।
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-6 text-center text-xs text-slate-500 dark:text-slate-400 print:hidden">
        <p>© {new Date().getFullYear()} আমার স্কুল (amaarapp.online) — সর্বস্বত্ব সংরক্ষিত।</p>
      </footer>
    </div>
  );
}
