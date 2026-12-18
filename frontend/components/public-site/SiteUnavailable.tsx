import Link from 'next/link';
import { Globe, ArrowLeft } from 'lucide-react';

export function SiteUnavailable({ slug }: { slug: string }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-500">
          <Globe className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Website Not Available</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          The school website for <span className="font-mono font-semibold text-slate-800">{slug}</span> is either not
          published yet, disabled, or does not exist.
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Go to School Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
