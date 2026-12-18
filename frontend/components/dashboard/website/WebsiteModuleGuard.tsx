'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Globe,
  SlidersHorizontal,
  Image as ImageIcon,
  Users,
  FileText,
  Camera,
  Link2,
  ShieldOff,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const TABS = [
  { href: '/dashboard/website', label: 'Overview & Settings', icon: SlidersHorizontal },
  { href: '/dashboard/website/slides', label: 'Hero Slides', icon: ImageIcon },
  { href: '/dashboard/website/people', label: 'People & Messages', icon: Users },
  { href: '/dashboard/website/posts', label: 'Notices & News', icon: FileText },
  { href: '/dashboard/website/gallery', label: 'Gallery', icon: Camera },
  { href: '/dashboard/website/pages-links', label: 'Pages & Links', icon: Link2 },
];

export function WebsiteModuleGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, entitlements, hasFeature, loading } = useAuth();

  if (loading || !entitlements) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const allowedRole = user?.role === 'admin' || user?.role === 'staff';
  if (!allowedRole || !hasFeature('website')) {
    return (
      <div className="max-w-lg mx-auto mt-12 rounded-2xl border border-border bg-card p-8 text-center space-y-3">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground">
          <ShieldOff className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">School Website Module Not Enabled</h2>
        <p className="text-sm text-muted-foreground">
          {!allowedRole
            ? 'Only school admins and staff can manage the school website.'
            : 'The School Website module is currently turned off for your institute. Please contact your platform administrator.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">School Website CMS</h1>
            <p className="text-xs text-muted-foreground">
              Manage your public institute website, notices, teachers, gallery, and pages.
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap gap-1.5">
          {TABS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}
