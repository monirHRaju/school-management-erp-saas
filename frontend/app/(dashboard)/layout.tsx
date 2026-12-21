'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import {
  Menu,
  LogOut,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  LayoutDashboard,
  GraduationCap,
  Receipt,
  CalendarCheck,
  ArrowLeftRight,
  MessageSquare,
  ShoppingCart,
  Bell,
  Megaphone,
  Users,
  CreditCard,
  Settings,
  BookOpen,
  UserCheck,
  UserPlus,
  Wallet,
  IdCard,
  PartyPopper,
  SlidersHorizontal,
  BookMarked,
  ClipboardList,
  BarChart2,
  Send,
  List,
  FileText,
  Trophy,
  Star,
  Table,
  BarChart,
  FileSpreadsheet,
  Lock,
  TrendingUp,
  Globe,
  Image as ImageIcon,
  Camera,
  Link2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import type { SubscriptionPlanFeatures } from '@/types/superAdmin';
import { ThemeToggle } from '@/components/theme-toggle';
import { NotificationBell } from '@/components/NotificationBell';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { SubscriptionStatusBanner } from '@/components/subscription/SubscriptionStatusBanner';
import { UpgradePromptModal, type GatePromptDetail } from '@/components/subscription/UpgradePromptModal';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';

type Role = 'admin' | 'staff' | 'accountant' | 'guardian' | 'teacher';

interface NavLeaf {
  href: string;
  labelKey: string;
  icon?: LucideIcon;
  requiredFeature?: keyof SubscriptionPlanFeatures;
  hideWhenLocked?: boolean;
  roles?: Role[];
}

interface NavItem {
  key: string;
  labelKey: string;
  icon: LucideIcon;
  roles: Role[];
  href?: string;
  requiredFeature?: keyof SubscriptionPlanFeatures;
  hideWhenLocked?: boolean;
  children?: NavLeaf[];
}

const navItems: NavItem[] = [
  {
    key: 'dashboard',
    labelKey: 'dashboard',
    icon: LayoutDashboard,
    href: '/dashboard',
    roles: ['admin', 'staff', 'accountant', 'teacher'],
  },
  {
    key: 'new-admission',
    labelKey: 'newAdmission',
    icon: UserPlus,
    href: '/dashboard/students/new',
    roles: ['admin', 'staff'],
  },
  {
    key: 'students',
    labelKey: 'students',
    icon: GraduationCap,
    roles: ['admin', 'staff', 'teacher'],
    children: [
      { href: '/dashboard/students', labelKey: 'allStudents', icon: List },
      { href: '/dashboard/students/promote', labelKey: 'promoteStudents', icon: TrendingUp, roles: ['admin', 'staff'] },
      { href: '/dashboard/students/admit-card', labelKey: 'admitCard', icon: FileText, requiredFeature: 'admitCardsAndIds' },
      { href: '/dashboard/students/id-card', labelKey: 'studentIdCard', icon: IdCard, requiredFeature: 'admitCardsAndIds' },
    ],
  },
  {
    key: 'reports',
    labelKey: 'reports',
    icon: FileSpreadsheet,
    roles: ['admin', 'staff'],
    requiredFeature: 'exportReports',
    children: [
      { href: '/dashboard/reports/students', labelKey: 'studentReport', icon: GraduationCap, requiredFeature: 'exportReports' },
    ],
  },
  {
    key: 'accounts',
    labelKey: 'accounts',
    icon: Wallet,
    roles: ['admin', 'staff', 'accountant'],
    children: [
      { href: '/dashboard/fees', labelKey: 'feesAndDue', icon: Receipt },
      { href: '/dashboard/income-expense', labelKey: 'incomeExpense', icon: ArrowLeftRight, requiredFeature: 'incomeExpenseTracking' },
    ],
  },
  {
    key: 'attendance',
    labelKey: 'attendance',
    icon: CalendarCheck,
    roles: ['admin', 'staff', 'teacher'],
    children: [
      { href: '/dashboard/attendance', labelKey: 'takeAttendance', icon: ClipboardList },
      { href: '/dashboard/attendance?tab=monthly', labelKey: 'attendanceReport', icon: BarChart2 },
      { href: '/dashboard/attendance?tab=holidays', labelKey: 'holidays', icon: PartyPopper },
    ],
  },
  {
    key: 'homework',
    labelKey: 'homework',
    icon: BookOpen,
    href: '/dashboard/homework',
    roles: ['admin', 'staff', 'teacher'],
    requiredFeature: 'homeworkModule',
  },
  {
    key: 'exams',
    labelKey: 'exams',
    icon: FileText,
    roles: ['admin', 'staff', 'teacher'],
    requiredFeature: 'examsAndResults',
    children: [
      { href: '/dashboard/exams', labelKey: 'examList', icon: List, requiredFeature: 'examsAndResults' },
      { href: '/dashboard/exams/grading', labelKey: 'gradingList', icon: Star, requiredFeature: 'examsAndResults' },
    ],
  },
  {
    key: 'results',
    labelKey: 'results',
    icon: Trophy,
    roles: ['admin', 'staff', 'teacher'],
    requiredFeature: 'examsAndResults',
    children: [
      { href: '/dashboard/results', labelKey: 'resultList', icon: ClipboardList, requiredFeature: 'examsAndResults' },
      { href: '/dashboard/results/entry', labelKey: 'markEntry', icon: FileText, requiredFeature: 'examsAndResults' },
      { href: '/dashboard/results/tabulation', labelKey: 'tabulationSheet', icon: Table, requiredFeature: 'examsAndResults' },
      { href: '/dashboard/results/reports/exam-summary', labelKey: 'examSummary', icon: BarChart2, requiredFeature: 'examsAndResults' },
      { href: '/dashboard/results/reports/exam-wise', labelKey: 'examWiseResult', icon: BarChart, requiredFeature: 'examsAndResults' },
      { href: '/dashboard/results/reports/annual', labelKey: 'annualResult', icon: BookMarked, requiredFeature: 'examsAndResults' },
    ],
  },
  {
    key: 'sms',
    labelKey: 'bulkSMS',
    icon: MessageSquare,
    roles: ['admin'],
    requiredFeature: 'smsNotifications',
    children: [
      { href: '/dashboard/sms', labelKey: 'sendSMS', icon: Send, requiredFeature: 'smsNotifications' },
      { href: '/dashboard/sms-order', labelKey: 'buySMS', icon: ShoppingCart, requiredFeature: 'smsNotifications' },
    ],
  },
  {
    key: 'notices',
    labelKey: 'notices',
    icon: Megaphone,
    roles: ['admin', 'staff', 'accountant', 'teacher'],
    children: [
      { href: '/dashboard/school-notices', labelKey: 'schoolNotices', icon: Megaphone, requiredFeature: 'schoolNotices' },
      { href: '/dashboard/notices', labelKey: 'systemNotices', icon: Bell },
    ],
  },
  {
    key: 'manage-users',
    labelKey: 'manageUsers',
    icon: Users,
    roles: ['admin'],
    children: [
      { href: '/dashboard/users', labelKey: 'staffAndUsers', icon: Users },
      { href: '/dashboard/teachers', labelKey: 'teachers', icon: UserCheck, requiredFeature: 'multipleRoles' },
    ],
  },
  {
    key: 'subscription',
    labelKey: 'subscription',
    icon: CreditCard,
    href: '/dashboard/subscription',
    roles: ['admin'],
  },
  {
    key: 'settings',
    labelKey: 'settings',
    icon: Settings,
    roles: ['admin'],
    children: [
      { href: '/dashboard/settings', labelKey: 'general', icon: SlidersHorizontal },
      { href: '/dashboard/settings/academic', labelKey: 'academic', icon: BookMarked },
    ],
  },
  {
    key: 'website',
    labelKey: 'website',
    icon: Globe,
    roles: ['admin', 'staff'],
    requiredFeature: 'website',
    hideWhenLocked: true,
    children: [
      { href: '/dashboard/website', labelKey: 'websiteOverview', icon: SlidersHorizontal, requiredFeature: 'website', hideWhenLocked: true },
      { href: '/dashboard/website/slides', labelKey: 'websiteSlides', icon: ImageIcon, requiredFeature: 'website', hideWhenLocked: true },
      { href: '/dashboard/website/people', labelKey: 'websitePeople', icon: Users, requiredFeature: 'website', hideWhenLocked: true },
      { href: '/dashboard/website/posts', labelKey: 'websitePosts', icon: FileText, requiredFeature: 'website', hideWhenLocked: true },
      { href: '/dashboard/website/gallery', labelKey: 'websiteGallery', icon: Camera, requiredFeature: 'website', hideWhenLocked: true },
      { href: '/dashboard/website/pages-links', labelKey: 'websitePagesLinks', icon: Link2, requiredFeature: 'website', hideWhenLocked: true },
    ],
  },
  {
    key: 'help',
    labelKey: 'help',
    icon: BookOpen,
    href: '/help',
    roles: ['admin', 'staff', 'accountant', 'teacher'],
  },
];

const STORAGE_KEY = 'sidebar-collapsed';
const OPEN_GROUPS_KEY = 'sidebar-open-groups';

// Collect all direct (non-group) nav hrefs so they get exclusive ownership of exact paths
const _directNavHrefs = navItems.filter((i) => i.href).map((i) => i.href as string);

function isLinkActive(pathname: string, href: string) {
  const cleanHref = href.split('?')[0];
  if (cleanHref === '/dashboard') return pathname === '/dashboard';
  if (pathname === cleanHref) return true;
  // Allow prefix match only if no other direct nav item already claims this exact pathname
  if (_directNavHrefs.some((dh) => dh !== cleanHref && pathname === dh)) return false;
  return pathname.startsWith(cleanHref + '/');
}

function NavGroup({
  items,
  pathname,
  showLabels,
  openGroups,
  onToggleGroup,
  onLinkClick,
  hasFeature,
  entitlementsLoaded,
  onLockedClick,
  mobile = false,
  t,
}: {
  items: NavItem[];
  pathname: string;
  showLabels: boolean;
  openGroups: Set<string>;
  onToggleGroup: (key: string) => void;
  onLinkClick?: () => void;
  hasFeature: (feature: keyof SubscriptionPlanFeatures) => boolean;
  entitlementsLoaded: boolean;
  onLockedClick: (feature: keyof SubscriptionPlanFeatures, label: string) => void;
  mobile?: boolean;
  t: ReturnType<typeof useTranslations<'nav'>>;
}) {
  return (
    <>
      {items.map((item) => {
        const { key, labelKey, icon: Icon, href, children, requiredFeature, hideWhenLocked } = item;
        const label = t(labelKey as Parameters<typeof t>[0]);
        const itemLocked = Boolean(
          requiredFeature && (hideWhenLocked ? !entitlementsLoaded || !hasFeature(requiredFeature) : !hasFeature(requiredFeature))
        );
        if (itemLocked && hideWhenLocked) return null;

        // Single link
        if (href) {
          if (itemLocked && requiredFeature) {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onLockedClick(requiredFeature, label)}
                title={!showLabels ? `${label} (Upgrade required)` : undefined}
                className={`group relative flex w-full items-center gap-3 rounded-lg px-3 ${mobile ? 'py-3 text-base' : 'py-2.5 text-[13px]'} font-medium text-sidebar-foreground/45 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground/75 transition-all duration-200`}
              >
                <Icon className={`${mobile ? 'h-5 w-5' : 'h-4.5 w-4.5'} shrink-0 opacity-60`} />
                {showLabels && (
                  <>
                    <span className="truncate whitespace-nowrap flex-1 text-left">{label}</span>
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500/80" />
                  </>
                )}
              </button>
            );
          }

          const isActive = isLinkActive(pathname, href);
          return (
            <Link
              key={key}
              href={href}
              onClick={onLinkClick}
              title={!showLabels ? label : undefined}
              className={`group relative flex items-center gap-3 rounded-lg px-3 ${mobile ? 'py-3 text-base' : 'py-2.5 text-[13px]'} font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-sidebar-primary/20 text-sidebar-primary'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.75 rounded-r-full bg-sidebar-primary" />
              )}
              <Icon className={`${mobile ? 'h-5 w-5' : 'h-4.5 w-4.5'} shrink-0 transition-colors ${isActive ? 'text-sidebar-primary' : 'text-sidebar-foreground/60 group-hover:text-sidebar-foreground/90'}`} />
              {showLabels && <span className="truncate whitespace-nowrap">{label}</span>}
            </Link>
          );
        }

        // Collapsible group
        if (!children) return null;
        const open = openGroups.has(key);
        const groupActive = !itemLocked && children.some((c) => isLinkActive(pathname, c.href));

        return (
          <div key={key}>
            <button
              type="button"
              onClick={() => {
                if (itemLocked && requiredFeature) {
                  onLockedClick(requiredFeature, label);
                } else {
                  onToggleGroup(key);
                }
              }}
              title={!showLabels ? (itemLocked ? `${label} (Upgrade required)` : label) : undefined}
              className={`group relative flex w-full items-center gap-3 rounded-lg px-3 ${mobile ? 'py-3 text-base' : 'py-2.5 text-[13px]'} font-medium transition-all duration-200 ${
                itemLocked
                  ? 'text-sidebar-foreground/45 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground/75'
                  : groupActive
                    ? 'bg-sidebar-primary/20 text-sidebar-primary'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground'
              }`}
            >
              {groupActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.75 rounded-r-full bg-sidebar-primary" />
              )}
              <Icon className={`${mobile ? 'h-5 w-5' : 'h-4.5 w-4.5'} shrink-0 ${groupActive ? 'text-sidebar-primary' : 'text-sidebar-foreground/60 group-hover:text-sidebar-foreground/90'}`} />
              {showLabels && (
                <>
                  <span className="truncate whitespace-nowrap flex-1 text-left">{label}</span>
                  {itemLocked ? (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500/80" />
                  ) : (
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                    />
                  )}
                </>
              )}
            </button>

            {showLabels && open && !itemLocked && (
              <div className="mt-1 ml-7 mb-1 space-y-0.5 border-l border-sidebar-border/60 pl-3">
                {children.map((leaf) => {
                  const ChildIcon = leaf.icon;
                  const childLabel = t(leaf.labelKey as Parameters<typeof t>[0]);
                  const childLocked = Boolean(
                    leaf.requiredFeature &&
                    (leaf.hideWhenLocked ? !entitlementsLoaded || !hasFeature(leaf.requiredFeature) : !hasFeature(leaf.requiredFeature))
                  );
                  if (childLocked && leaf.hideWhenLocked) return null;

                  if (childLocked && leaf.requiredFeature) {
                    return (
                      <button
                        key={leaf.href}
                        type="button"
                        onClick={() => onLockedClick(leaf.requiredFeature!, childLabel)}
                        className={`flex w-full items-center gap-2 rounded-md px-2.5 ${mobile ? 'py-2 text-sm' : 'py-2 text-[12.5px]'} text-sidebar-foreground/40 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground/70 transition-colors`}
                      >
                        {ChildIcon && <ChildIcon className="h-3.5 w-3.5 shrink-0 opacity-50" />}
                        <span className="truncate flex-1 text-left">{childLabel}</span>
                        <Lock className="h-3 w-3 shrink-0 text-amber-500/80" />
                      </button>
                    );
                  }

                  const childActive = isLinkActive(pathname, leaf.href);
                  return (
                    <Link
                      key={leaf.href}
                      href={leaf.href}
                      onClick={onLinkClick}
                      className={`flex items-center gap-2 rounded-md px-2.5 ${mobile ? 'py-2 text-sm' : 'py-2 text-[12.5px]'} transition-colors ${
                        childActive
                          ? 'bg-sidebar-primary/20 text-sidebar-primary font-medium'
                          : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground'
                      }`}
                    >
                      {ChildIcon && <ChildIcon className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                      <span className="truncate">{childLabel}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated, loading, user, school, entitlements, hasFeature, logout } = useAuth();
  const t = useTranslations('nav');
  const tHeader = useTranslations('header');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [lockedPrompt, setLockedPrompt] = useState<GatePromptDetail | null>(null);

  const handleLockedClick = useCallback((feature: keyof SubscriptionPlanFeatures, label: string) => {
    setMobileMenuOpen(false);
    setLockedPrompt({
      code: 'PLAN_FEATURE_REQUIRED',
      feature,
      message: `${label} is not available on your current plan. Upgrade your subscription to unlock this module.`,
    });
  }, []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'true') setCollapsed(true);
      const storedGroups = localStorage.getItem(OPEN_GROUPS_KEY);
      if (storedGroups) {
        try {
          const arr = JSON.parse(storedGroups);
          if (Array.isArray(arr)) setOpenGroups(new Set(arr));
        } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(STORAGE_KEY, String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const toggleGroup = useCallback((key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try { localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(Array.from(next))); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const showLabels = !collapsed || hovered;

  const filteredNav = useMemo(() => {
    const role = user?.role || 'staff';
    return navItems
      .filter((item) => item.roles.includes(role as Role))
      .map((item) =>
        item.children
          ? {
              ...item,
              children: item.children.filter((c) => !c.roles || c.roles.includes(role as Role)),
            }
          : item
      );
  }, [user?.role]);

  // Auto-open group when current path matches a child
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenGroups((prev) => {
      const next = new Set(prev);
      let changed = false;
      filteredNav.forEach((item) => {
        if (item.children && item.children.some((c) => isLinkActive(pathname, c.href))) {
          if (!next.has(item.key)) {
            next.add(item.key);
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
  }, [pathname, filteredNav]);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      window.location.href = '/login';
    }
    if (!loading && isAuthenticated && user?.role === 'guardian') {
      window.location.href = '/guardian';
    }
  }, [loading, isAuthenticated, user?.role]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  if (!isAuthenticated) {
    return null;
  }

  // Build a human-readable page title from the pathname
  const pageTitle =
    pathname === '/dashboard'
      ? t('dashboard')
      : pathname
          .split('/')
          .slice(2)
          .map((s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' '))
          .join(' / ') || t('dashboard');

  const schoolInitial = (school?.name || 'S')[0].toUpperCase();

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside
        onMouseEnter={() => collapsed && setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`hidden md:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300 ease-in-out sticky top-0 h-screen ${
          showLabels ? 'w-64' : 'w-17'
        }`}
      >
        <div className="flex h-full flex-col">
          {/* Sidebar header */}
          <div className="flex items-center justify-between border-b border-sidebar-border p-4 min-h-14.25">
            <Link href="/dashboard" className="flex items-center gap-2 min-w-0">
              {showLabels ? (
                <div className="min-w-0">
                  <span className="block text-base font-semibold tracking-tight text-sidebar-foreground truncate">
                    {school?.name || 'School'}
                  </span>
                  {entitlements?.plan_name && (
                    <span className="inline-block mt-0.5 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.2 rounded bg-sidebar-primary/15 text-sidebar-primary">
                      {entitlements.plan_name}
                    </span>
                  )}
                </div>
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary/10 text-sm font-bold text-sidebar-primary">
                  {schoolInitial}
                </span>
              )}
            </Link>
            {showLabels && (
              <button
                onClick={toggleCollapsed}
                className="rounded-md p-1.5 text-sidebar-foreground/40 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
                aria-label={tHeader('collapseExpand')}
              >
                <ChevronLeft className={`h-4 w-4 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>

          {/* Navigation */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden py-2 px-2 space-y-1">
            <NavGroup
              items={filteredNav}
              pathname={pathname}
              showLabels={showLabels}
              openGroups={openGroups}
              onToggleGroup={toggleGroup}
              hasFeature={hasFeature}
              entitlementsLoaded={Boolean(entitlements)}
              onLockedClick={handleLockedClick}
              t={t}
            />
          </div>

          {/* Collapsed expand button */}
          {!showLabels && (
            <div className="border-t border-sidebar-border p-2">
              <button
                onClick={toggleCollapsed}
                className="flex w-full items-center justify-center rounded-lg p-2.5 text-sidebar-foreground/40 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
                aria-label={tHeader('expandSidebar')}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile nav sheet */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="w-72 p-0 flex flex-col">
          <div className="flex flex-col border-b border-sidebar-border p-4 shrink-0">
            <span className="text-lg font-semibold text-sidebar-foreground">
              {school?.name || 'School'}
            </span>
          </div>
          <nav className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1 p-4">
            <NavGroup
              items={filteredNav}
              pathname={pathname}
              showLabels
              openGroups={openGroups}
              onToggleGroup={toggleGroup}
              onLinkClick={() => setMobileMenuOpen(false)}
              hasFeature={hasFeature}
              entitlementsLoaded={Boolean(entitlements)}
              onLockedClick={handleLockedClick}
              mobile
              t={t}
            />
          </nav>
        </SheetContent>
      </Sheet>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top header */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={tHeader('openMenu')}
          >
            <Menu className="h-5 w-5" />
          </Button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-medium text-foreground md:text-base">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Language switcher */}
            <LocaleSwitcher />

            <ThemeToggle />
            <NotificationBell noticesHref="/dashboard/school-notices" />

            <div className="hidden items-center gap-2 border-l border-border pl-3 md:flex">
              <Link
                href="/dashboard/profile"
                className="text-sm text-foreground hover:text-primary transition-colors"
              >
                {user?.name}
              </Link>
              <span className="text-xs text-muted-foreground">({user?.role})</span>
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={logout}
              aria-label={tHeader('logout')}
              className="text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <SubscriptionStatusBanner />

        <main className="flex-1 p-4 md:p-6 lg:p-8">{children}</main>
      </div>

      <UpgradePromptModal
        externalPrompt={lockedPrompt}
        onClearExternal={() => setLockedPrompt(null)}
      />
    </div>
  );
}
