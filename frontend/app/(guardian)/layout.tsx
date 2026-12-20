'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, LogOut, ChevronRight, Home, Users, CreditCard, Bell, UserCircle, BookOpen, Lock, CalendarCheck, Award, GraduationCap, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { GuardianChildProvider, useGuardianChild } from '@/context/GuardianChildContext';
import { ThemeToggle } from '@/components/theme-toggle';
import { NotificationBell } from '@/components/NotificationBell';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';

const navConfig = [
  { href: '/guardian', key: 'home', icon: Home },
  { href: '/guardian/children', key: 'myChildren', icon: Users },
  { href: '/guardian/attendance', key: 'attendance', icon: CalendarCheck },
  { href: '/guardian/homework', key: 'homework', icon: BookOpen },
  { href: '/guardian/results', key: 'results', icon: Award },
  { href: '/guardian/academics', key: 'academics', icon: GraduationCap },
  { href: '/guardian/fees', key: 'feesPayment', icon: CreditCard },
  { href: '/guardian/notices', key: 'notices', icon: Bell },
  { href: '/guardian/profile', key: 'profile', icon: UserCircle },
] as const;

function HeaderChildSwitcher() {
  const { childrenList, selectedChildId, setSelectedChildId } = useGuardianChild();
  if (childrenList.length <= 1) return null;
  return (
    <select
      value={selectedChildId}
      onChange={(e) => setSelectedChildId(e.target.value)}
      aria-label="Active child"
      className="max-w-44 truncate rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
    >
      {childrenList.map((c) => (
        <option key={c._id} value={c._id}>
          {c.name} ({c.class})
        </option>
      ))}
    </select>
  );
}

function NavLinks({
  pathname,
  onLinkClick,
  visibleKeys,
  mobile = false,
  t,
}: {
  pathname: string;
  onLinkClick?: () => void;
  visibleKeys: Set<string>;
  mobile?: boolean;
  t: ReturnType<typeof useTranslations<'guardianNav'>>;
}) {
  return (
    <nav className={mobile ? 'flex flex-1 flex-col gap-1 p-4' : 'flex-1 space-y-0.5 p-2'}>
      {navConfig.filter(({ key }) => visibleKeys.has(key)).map(({ href, key, icon: Icon }) => {
        const isActive =
          pathname === href || (href !== '/guardian' && pathname.startsWith(href));
        const label = t(key);
        return (
          <Link
            key={href}
            href={href}
            onClick={onLinkClick}
            className={
              mobile
                ? `flex items-center justify-between rounded-lg px-4 py-3 text-base font-medium transition-colors ${
                    isActive
                      ? 'bg-sidebar-primary/20 text-sidebar-primary'
                      : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground'
                  }`
                : `group relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-sidebar-primary/20 text-sidebar-primary'
                      : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground'
                  }`
            }
          >
            {isActive && !mobile && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.75 rounded-r-full bg-sidebar-primary" />
            )}
            <span className="flex items-center gap-2.5">
              <Icon className={`h-4 w-4 ${isActive ? 'text-sidebar-primary' : 'text-sidebar-foreground/60 group-hover:text-sidebar-foreground/90'}`} />
              {label}
            </span>
            {mobile && <ChevronRight className="h-4 w-4 opacity-50" />}
          </Link>
        );
      })}
    </nav>
  );
}

export default function GuardianLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated, loading, user, school, entitlements, logout } = useAuth();
  const t = useTranslations('guardianNav');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      window.location.href = '/login';
    }
    if (!loading && isAuthenticated && user?.role !== 'guardian') {
      window.location.href = '/dashboard';
    }
  }, [loading, isAuthenticated, user?.role]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">{t('loading')}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== 'guardian') return null;

  // Gracefully block portal if school subscription does not include Guardian Access or is suspended
  if (entitlements && (entitlements.isSuspended || !entitlements.features?.guardianAccess)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">Guardian Portal Unavailable</h2>
          <p className="text-sm text-muted-foreground">
            {entitlements.isSuspended
              ? 'This school account is currently suspended. Please contact your school administration.'
              : 'Guardian portal access is not enabled on your school’s current subscription plan. Please contact your school administration.'}
          </p>
          <Button variant="outline" onClick={logout} className="gap-2">
            <LogOut className="h-4 w-4" />
            {t('logout')}
          </Button>
        </div>
      </div>
    );
  }

  const visibleKeys = new Set<string>(['home', 'myChildren', 'academics', 'profile']);
  if (!entitlements || entitlements.effectiveSettings?.guardianShowAttendance !== false) {
    visibleKeys.add('attendance');
  }
  if (!entitlements || entitlements.effectiveSettings?.guardianShowFees !== false) {
    visibleKeys.add('feesPayment');
  }
  if (
    !entitlements ||
    (entitlements.features?.homeworkModule && entitlements.effectiveSettings?.guardianShowHomework !== false)
  ) {
    visibleKeys.add('homework');
  }
  if (
    !entitlements ||
    (entitlements.features?.examsAndResults && entitlements.effectiveSettings?.guardianShowResults !== false)
  ) {
    visibleKeys.add('results');
  }
  if (!entitlements || entitlements.features?.schoolNotices !== false) {
    visibleKeys.add('notices');
  }

  const pageTitle = (() => {
    const match = navConfig.find(
      (n) => n.href === pathname || (n.href !== '/guardian' && pathname.startsWith(n.href))
    );
    return match ? t(match.key) : t('home');
  })();

  const mobileBottomItems = navConfig
    .filter((item) =>
      ['home', 'attendance', 'homework', 'results', 'feesPayment'].includes(item.key) &&
      visibleKeys.has(item.key)
    )
    .slice(0, 5);

  return (
    <GuardianChildProvider>
      <div className="flex min-h-screen bg-background">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex sticky top-0 h-screen">
          <div className="flex h-full flex-col">
            <div className="border-b border-sidebar-border p-4">
              <Link href="/guardian" className="text-lg font-semibold tracking-tight text-sidebar-foreground">
                {school?.name || 'School'}
              </Link>
              <p className="text-xs text-sidebar-foreground/60 mt-0.5">{t('guardianPortal')}</p>
            </div>
            <NavLinks pathname={pathname} visibleKeys={visibleKeys} t={t} />
          </div>
        </aside>

        {/* Mobile nav sheet */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="left" className="w-72 p-0 bg-sidebar">
            <div className="flex flex-col border-b border-sidebar-border p-4">
              <span className="text-lg font-semibold text-sidebar-foreground">
                {school?.name || 'School'}
              </span>
              <span className="text-xs text-sidebar-foreground/60">{t('guardianPortal')}</span>
            </div>
            <NavLinks pathname={pathname} visibleKeys={visibleKeys} onLinkClick={() => setMobileMenuOpen(false)} mobile t={t} />
          </SheetContent>
        </Sheet>

        {/* Main content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-sm font-medium text-foreground md:text-base">{pageTitle}</h1>
            </div>
            <div className="flex items-center gap-1.5">
              <HeaderChildSwitcher />
              <LocaleSwitcher />
              <ThemeToggle />
              {visibleKeys.has('notices') && <NotificationBell noticesHref="/guardian/notices" />}
              <div className="hidden items-center gap-2 border-l border-border pl-3 md:flex">
                <span className="text-sm text-foreground">{user?.name}</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                aria-label={t('logout')}
                className="text-muted-foreground hover:text-foreground"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>

          {user?.mustChangePassword && pathname !== '/guardian/profile' && (
            <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  {t('defaultPasswordBanner')}
                </span>
                <Link
                  href="/guardian/profile#change-password"
                  className="font-semibold underline underline-offset-2 hover:opacity-80"
                >
                  {t('changeNow')} →
                </Link>
              </div>
            </div>
          )}

          <main className="flex-1 p-4 pb-20 md:p-6 md:pb-8 lg:p-8">{children}</main>
        </div>

        {/* Mobile bottom navigation bar */}
        {mobileBottomItems.length > 0 && (
          <nav
            aria-label="Mobile navigation"
            className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 py-1.5 md:hidden"
          >
            {mobileBottomItems.map(({ href, key, icon: Icon }) => {
              const isActive =
                pathname === href || (href !== '/guardian' && pathname.startsWith(href));
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium transition-colors ${
                    isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate max-w-14">{t(key)}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </GuardianChildProvider>
  );
}
