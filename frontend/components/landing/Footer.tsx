import Link from 'next/link';
import { GraduationCap, MapPin, Mail, Phone, ArrowRight } from 'lucide-react';

const FEATURES_LINKS = [
  { label: 'শিক্ষার্থী ও প্রমোশন', href: '#features' },
  { label: 'ফি কালেকশন ও আয়-ব্যয়', href: '#features' },
  { label: 'পরীক্ষা ও ট্যাবুলেশন', href: '#features' },
  { label: 'অভিভাবক পোর্টাল ও SMS', href: '#features' },
  { label: 'স্কুলের নিজস্ব ওয়েবসাইট', href: '#features' },
];

const QUICK_LINKS = [
  { label: 'হোম', href: '#home' },
  { label: 'ফিচারসমূহ', href: '#features' },
  { label: 'কেন আমার স্কুল', href: '#why' },
  { label: 'প্রাইসিং', href: '#pricing' },
  { label: 'সহায়তা ও গাইড', href: '/help' },
  { label: 'ব্লগ', href: '/blog' },
  { label: 'লগইন', href: '/login' },
];

export default function Footer() {
  return (
    <footer className="bg-[#0D1B2A] text-gray-400 font-bengali">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="lg:col-span-1">
            <Link href="/" className="flex items-center gap-2 mb-4">
              <div className="w-9 h-9 rounded-xl bg-[#E8471D] flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-white">
                আমার <span className="text-[#E8471D]">স্কুল</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed mb-5">
              আমার স্কুল হলো একটি আধুনিক ক্লাউড শিক্ষা প্রতিষ্ঠান ব্যবস্থাপনা সফটওয়্যার, যা স্কুল, কলেজ,
              মাদ্রাসা ও কোচিং সেন্টারের কার্যক্রম ডিজিটাল করে তোলে।
            </p>
            <div className="space-y-2 text-sm">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#E8471D] mt-0.5 shrink-0" />
                <span>উত্তর দত্তপাড়া, টেকবাড়ি, এরশাদনগর-১৭১২, টঙ্গী পূর্ব, গাজীপুর, বাংলাদেশ</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#E8471D] shrink-0" />
                <a href="mailto:monirhraju@gmail.com" className="hover:text-white transition-colors">
                  monirhraju@gmail.com
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#E8471D] shrink-0" />
                <a href="tel:+8801712378140" className="hover:text-white transition-colors">
                  +880 1712 378 140
                </a>
              </div>
            </div>
          </div>

          {/* Features */}
          <div>
            <h4 className="text-white font-bold mb-4">প্রধান ফিচারসমূহ</h4>
            <ul className="space-y-2">
              {FEATURES_LINKS.map((l) => (
                <li key={l.label}>
                  <a
                    href={l.href}
                    className="text-sm hover:text-[#E8471D] transition-colors"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-bold mb-4">দ্রুত লিংক</h4>
            <ul className="space-y-2">
              {QUICK_LINKS.map((l) => (
                <li key={l.label}>
                  {l.href.startsWith('#') ? (
                    <a href={l.href} className="text-sm hover:text-[#E8471D] transition-colors">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className="text-sm hover:text-[#E8471D] transition-colors">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Get Started card */}
          <div>
            <h4 className="text-white font-bold mb-4">শুরু করুন</h4>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3">
              <p className="text-sm text-white font-semibold">
                ৫০ জন শিক্ষার্থী পর্যন্ত সম্পূর্ণ ফ্রি
              </p>
              <p className="text-xs text-gray-400 leading-relaxed">
                কয়েক মিনিটেই আপনার প্রতিষ্ঠানের অ্যাকাউন্ট তৈরি করে ড্যাশবোর্ড ব্যবহার শুরু করুন অথবা লাইভ ডেমো দেখুন।
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#E8471D] rounded-full hover:bg-[#CC3D18] transition-colors"
                >
                  ফ্রি অ্যাকাউন্ট খুলুন <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/try-demo"
                  className="inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold text-gray-200 bg-white/10 rounded-full hover:bg-white/15 transition-colors"
                >
                  লাইভ ডেমো দেখুন
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/10 py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <p>© {new Date().getFullYear()} আমার স্কুল। সর্বস্বত্ব সংরক্ষিত।</p>
          <p>
            Developed by{' '}
            <a
              href="https://monir-h-raju.web.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#E8471D] hover:underline"
            >
              Monir Hossain Raju
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
