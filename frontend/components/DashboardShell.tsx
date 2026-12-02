'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Crown,
  FilePenLine,
  Gift,
  Headphones,
  Home,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LogOut,
  Menu,
  MessageSquareReply,
  Moon,
  MoreHorizontal,
  Radio,
  Scissors,
  Search,
  Send,
  Settings,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '@/frontend/lib/i18n';
import { useTheme } from '@/frontend/lib/theme';
import type { ClientAuditLog } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

type NavLabelKey =
  | 'navHome'
  | 'navComposer'
  | 'navScheduled'
  | 'navAccounts'
  | 'navConnectFacebook'
  | 'navPeImage'
  | 'navSharePost'
  | 'navLive'
  | 'navAutoReply'
  | 'navVideoEditor'
  | 'navDeletePosts'
  | 'navPricing'
  | 'navReferrals'
  | 'navSettings'
  | 'navContact'
  | 'navMedia'
  | 'navActivity';

interface SidebarNavItem {
  href: string;
  labelKey: NavLabelKey;
  iconClass: string;
  icon: React.ComponentType<{ className?: string }>;
  isFacebook?: boolean;
}

const MAIN_MENU: SidebarNavItem[] = [
  { href: '/', labelKey: 'navHome', iconClass: 'cp-icon-purple', icon: Home },
  { href: '/composer', labelKey: 'navComposer', iconClass: 'cp-icon-purple', icon: FilePenLine },
  { href: '/scheduled', labelKey: 'navScheduled', iconClass: 'cp-icon-blue', icon: CalendarClock },
  {
    href: '/accounts',
    labelKey: 'navAccounts',
    iconClass: 'cp-icon-facebook',
    icon: Home,
    isFacebook: true,
  },
  {
    href: '/accounts/connect',
    labelKey: 'navConnectFacebook',
    iconClass: 'cp-icon-purple',
    icon: KeyRound,
  },
];

const TOOLS_MENU: SidebarNavItem[] = [
  { href: '/tools/pe-image', labelKey: 'navPeImage', iconClass: 'cp-icon-purple', icon: Layers },
  { href: '/tools/share-post', labelKey: 'navSharePost', iconClass: 'cp-icon-pink', icon: Share2 },
  { href: '/tools/live', labelKey: 'navLive', iconClass: 'cp-icon-red', icon: Radio },
  {
    href: '/auto-reply',
    labelKey: 'navAutoReply',
    iconClass: 'cp-icon-emerald',
    icon: MessageSquareReply,
  },
  {
    href: '/tools/video-editor',
    labelKey: 'navVideoEditor',
    iconClass: 'cp-icon-amber',
    icon: Scissors,
  },
  {
    href: '/tools/delete-posts',
    labelKey: 'navDeletePosts',
    iconClass: 'cp-icon-red',
    icon: Trash2,
  },
];

const ACCOUNT_MENU: SidebarNavItem[] = [
  { href: '/pricing', labelKey: 'navPricing', iconClass: 'cp-icon-amber', icon: CreditCard },
  { href: '/referrals', labelKey: 'navReferrals', iconClass: 'cp-icon-emerald', icon: Gift },
  { href: '/settings', labelKey: 'navSettings', iconClass: 'cp-icon-blue', icon: Settings },
  { href: '/contact', labelKey: 'navContact', iconClass: 'cp-icon-purple', icon: Headphones },
];

function FacebookMark({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<ClientAuditLog[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);
  const [planStatus, setPlanStatus] = useState<string>('Starter');
  const [loggingOut, setLoggingOut] = useState(false);

  const searchRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (r) => {
        if (r.status === 401) {
          router.replace('/login');
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((d) => {
        if (!active || !d?.user) return;
        setUserName(d.user.name || d.user.email || 'Account');
        setUserEmail(d.user.email ?? '');
        setUserAvatarUrl(d.user.avatar_url ?? null);
        const st = String(d.user.plan_status ?? 'trial');
        setPlanStatus(st === 'active' ? 'Pro' : 'Starter');
      })
      .catch(() => undefined);

    fetch('/api/audit-logs')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !Array.isArray(d?.logs)) return;
        const recent = (d.logs as ClientAuditLog[]).slice(0, 6);
        setNotifications(recent);
        setUnreadCount(recent.length > 0 ? Math.min(recent.length, 9) : 0);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const allNavItems = useMemo<SidebarNavItem[]>(
    () => [
      ...MAIN_MENU,
      ...TOOLS_MENU,
      ...ACCOUNT_MENU,
      { href: '/media', labelKey: 'navMedia', iconClass: 'cp-icon-pink', icon: ImageIcon },
      { href: '/activity', labelKey: 'navActivity', iconClass: 'cp-icon-blue', icon: Activity },
    ],
    []
  );

  const currentPageMeta = useMemo(() => {
    if (pathname === '/') return MAIN_MENU[0]!;
    if (pathname === '/pages') return MAIN_MENU[3]!;
    const exact = allNavItems.find((item) => item.href === pathname);
    if (exact) return exact;
    return (
      allNavItems
        .filter((item) => item.href !== '/' && pathname.startsWith(`${item.href}/`))
        .sort((a, b) => b.href.length - a.href.length)[0] ?? MAIN_MENU[0]!
    );
  }, [pathname, allNavItems]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allNavItems.slice(0, 8);
    return allNavItems.filter(
      (item) =>
        t(item.labelKey).toLowerCase().includes(q) || item.href.toLowerCase().includes(q)
    );
  }, [searchQuery, allNavItems, t]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Redirect to login regardless
    } finally {
      setProfileOpen(false);
      setMobileMenuOpen(false);
      setLoggingOut(false);
      router.replace('/login');
      router.refresh();
    }
  };

  const displayName = userName || (locale === 'km' ? 'គណនីរបស់ខ្ញុំ' : 'My Account');
  const displayInitial = (userName || userEmail || 'U').slice(0, 1).toUpperCase();

  const isActiveHref = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/accounts') return pathname === '/accounts' || pathname === '/pages';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavItem = (item: SidebarNavItem, onSelect?: () => void) => {
    const active = isActiveHref(item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onSelect}
        style={
          active
            ? {
                backgroundColor: 'var(--cp-primary-soft)',
                color: 'var(--cp-text)',
                borderColor: 'var(--cp-primary-soft-border)',
              }
            : { borderColor: 'transparent' }
        }
        className={`group relative flex min-h-[40px] items-center gap-3 rounded-xl border px-2.5 py-1.5 text-[13.5px] transition-all duration-150 ${
          active
            ? 'font-semibold'
            : 'font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-control-hover)] hover:text-[var(--cp-text)]'
        }`}
      >
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.iconClass} transition-transform duration-150 group-hover:scale-105`}
        >
          {item.isFacebook ? <FacebookMark className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
        </span>
        <span className="truncate">{t(item.labelKey)}</span>
      </Link>
    );
  };

  const renderSidebarContent = (showClose = false) => (
    <div className="flex h-full flex-col">
      {/* Top Brand */}
      <div
        className="flex h-16 shrink-0 items-center justify-between px-4"
        style={{ borderBottom: '1px solid var(--cp-border)' }}
      >
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="cp-icon-purple flex h-9 w-9 items-center justify-center rounded-xl transition-transform group-hover:scale-105">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-bold tracking-wider text-[var(--cp-text)]">
              STUDIO POST
            </div>
            <div className="text-[9.5px] font-semibold tracking-[0.14em] text-[var(--cp-text-muted)]">
              {t('brandSub')}
            </div>
          </div>
        </Link>
        {showClose && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="cp-header-control h-8 w-8 px-0"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Primary Gradient Purple CTA Button */}
      <div className="shrink-0 px-3.5 pt-3.5 pb-1.5">
        <Link
          href="/composer"
          onClick={() => setMobileMenuOpen(false)}
          className="cp-btn-primary min-h-[42px] w-full justify-between px-4 py-2 text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <FilePenLine className="h-4 w-4" />
            <span>{t('createPostCta')}</span>
          </span>
          <ChevronRight className="h-4 w-4 opacity-85" />
        </Link>
      </div>

      {/* Scrollable Navigation Groups (Main Menu, Tools, My Account) */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2.5" aria-label="Sidebar navigation">
        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
            {t('mainMenu')}
          </div>
          <div className="space-y-0.5">
            {MAIN_MENU.map((item) => renderNavItem(item, () => setMobileMenuOpen(false)))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
            {t('toolsMenu')}
          </div>
          <div className="space-y-0.5">
            {TOOLS_MENU.map((item) => renderNavItem(item, () => setMobileMenuOpen(false)))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
            {t('accountMenu')}
          </div>
          <div className="space-y-0.5">
            {ACCOUNT_MENU.map((item) => renderNavItem(item, () => setMobileMenuOpen(false)))}
          </div>
        </div>
      </nav>

      {/* Bottom Current Plan Card + Account Sign Out */}
      <div className="shrink-0 space-y-2 p-3" style={{ borderTop: '1px solid var(--cp-border)' }}>
        <Link
          href="/pricing"
          onClick={() => setMobileMenuOpen(false)}
          className="cp-surface-subtle group flex items-center justify-between rounded-xl px-3 py-2.5 transition hover:border-[var(--cp-primary)]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="cp-icon-amber flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
              <Crown className="h-4 w-4" />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="text-[10.5px] text-[var(--cp-text-muted)]">{t('currentPlan')}</div>
              <div className="truncate text-xs font-bold text-[var(--cp-text)]">{planStatus}</div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[var(--cp-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--cp-primary)]" />
        </Link>

        <button
          type="button"
          disabled={loggingOut}
          onClick={handleLogout}
          className="cp-btn-soft-rose min-h-[36px] w-full px-3 py-1.5 text-xs"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{t('logout')}</span>
        </button>
      </div>
    </div>
  );

  const BreadcrumbIcon = currentPageMeta.icon;

  return (
    <div className="flex min-h-screen bg-[var(--cp-canvas)] text-[var(--cp-text)]">
      {/* Desktop Fixed/Sticky Sidebar (250px) */}
      <aside
        className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col bg-[var(--cp-surface)] md:flex"
        style={{ borderRight: '1px solid var(--cp-border)' }}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer (< 768px) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-[264px] max-w-[85vw] bg-[var(--cp-surface)] shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Header Bar */}
        <header
          className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 px-4 backdrop-blur-md lg:px-7"
          style={{
            backgroundColor: 'var(--cp-header-bg)',
            borderBottom: '1px solid var(--cp-border)',
          }}
        >
          {/* Left: Mobile Menu + Breadcrumb Pill */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="cp-header-control h-10 w-10 px-0 md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="cp-surface-subtle inline-flex min-w-0 items-center gap-2 rounded-xl px-3 py-1.5 text-xs">
              <Link
                href="/"
                className="hidden font-semibold text-[var(--cp-text-muted)] transition hover:text-[var(--cp-text)] sm:inline"
              >
                Studio Post
              </Link>
              <ChevronRight className="hidden h-3.5 w-3.5 text-[var(--cp-text-muted)] sm:inline" />
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${currentPageMeta.iconClass}`}
              >
                {currentPageMeta.isFacebook ? (
                  <FacebookMark className="h-3 w-3" />
                ) : (
                  <BreadcrumbIcon className="h-3 w-3" />
                )}
              </span>
              <span className="truncate font-semibold text-[var(--cp-text)]">
                {t(currentPageMeta.labelKey)}
              </span>
            </div>
          </div>

          {/* Right: Search + Language Toggle + Theme Toggle + Notifications + Profile */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Global Search Bar */}
            <div ref={searchRef} className="relative hidden lg:block">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--cp-text-muted)]" />
                <input
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder={t('searchPlaceholder')}
                  className="cp-input h-9 w-52 py-1.5 pl-9 pr-3 text-xs xl:w-64"
                />
              </div>
              {searchOpen && (
                <div className="cp-card cp-animate-in absolute right-0 mt-2 w-72 overflow-hidden rounded-xl p-1.5 shadow-xl">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
                    Quick Jump
                  </div>
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[var(--cp-text-muted)]">
                      No matching tool found.
                    </div>
                  ) : (
                    searchResults.map((res) => {
                      const ResIcon = res.icon;
                      return (
                        <button
                          key={res.href}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            router.push(res.href);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--cp-text)] transition hover:bg-[var(--cp-control-hover)]"
                        >
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-md ${res.iconClass}`}
                          >
                            {res.isFacebook ? (
                              <FacebookMark className="h-3 w-3" />
                            ) : (
                              <ResIcon className="h-3 w-3" />
                            )}
                          </span>
                          <span className="truncate">{t(res.labelKey)}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Working Language Toggle (ខ្មែរ | EN) */}
            <div className="cp-segmented h-9 p-0.5">
              <button
                type="button"
                data-active={locale === 'km'}
                onClick={() => setLocale('km')}
                className="cp-segmented-item h-full px-2.5 py-0 text-[11px]"
              >
                ខ្មែរ
              </button>
              <button
                type="button"
                data-active={locale === 'en'}
                onClick={() => setLocale('en')}
                className="cp-segmented-item h-full px-2.5 py-0 text-[11px]"
              >
                EN
              </button>
            </div>

            {/* Working Theme Toggle (Sun / Moon) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="cp-header-control w-9 px-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--cp-text-secondary)]" />
              )}
            </button>

            {/* Notification Bell with Unread Badge & Mark-All-Read */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="cp-header-control relative w-9 px-0"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="cp-card cp-animate-in absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl p-3.5 shadow-2xl sm:w-96">
                  <div
                    className="flex items-center justify-between pb-2.5"
                    style={{ borderBottom: '1px solid var(--cp-border)' }}
                  >
                    <div>
                      <div className="text-xs font-bold text-[var(--cp-text)]">
                        ការជូនដំណឹង · Notifications
                      </div>
                      <div className="text-[11px] text-[var(--cp-text-muted)]">
                        {unreadCount > 0 ? `${unreadCount} មិនទាន់អាន` : 'បានអានទាំងអស់'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setUnreadCount(0)}
                          className="cp-header-control h-7 px-2 text-[11px]"
                        >
                          <CheckCheck className="h-3 w-3 text-emerald-400" />
                          <span>សម្គាល់ថាបានអាន</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="cp-header-control h-7 w-7 px-0"
                        aria-label="Close notifications"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 max-h-72 space-y-2 overflow-y-auto text-xs">
                    {notifications.length === 0 ? (
                      <div className="cp-surface-subtle rounded-xl p-4 text-center text-[var(--cp-text-muted)]">
                        {locale === 'km'
                          ? 'មិនទាន់មានសកម្មភាពថ្មីទេ'
                          : 'No recent activity yet.'}
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div key={item.id} className="cp-surface-subtle rounded-xl p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--cp-text)]">
                              {item.action}
                            </span>
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                          </div>
                          <div className="mt-1 text-[11px] text-[var(--cp-text-muted)]">
                            {formatPhnomPenhDateTime(item.created_at)}
                            {item.object_ref ? ` · ${item.object_ref}` : ''}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div
                    className="mt-2.5 flex items-center justify-between pt-2.5 text-[11px]"
                    style={{ borderTop: '1px solid var(--cp-border)' }}
                  >
                    <Link
                      href="/activity"
                      onClick={() => setNotifOpen(false)}
                      className="font-semibold text-[var(--cp-primary)] hover:underline"
                    >
                      មើលប្រវត្តិសកម្មភាពទាំងអស់ →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="cp-header-control px-2 sm:px-2.5"
                aria-label="Account menu"
              >
                {userAvatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={userAvatarUrl}
                    alt={displayName}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="cp-icon-purple flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold">
                    {displayInitial}
                  </span>
                )}
                <div className="hidden text-left leading-tight sm:block">
                  <div className="max-w-[110px] truncate text-xs font-semibold text-[var(--cp-text)]">
                    {displayName}
                  </div>
                  <div className="text-[10px] text-[var(--cp-text-muted)]">{planStatus}</div>
                </div>
                <ChevronDown className="hidden h-3.5 w-3.5 text-[var(--cp-text-muted)] sm:inline" />
              </button>

              {profileOpen && (
                <div className="cp-card cp-animate-in absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl p-2 shadow-2xl">
                  <div
                    className="px-3 py-2.5"
                    style={{ borderBottom: '1px solid var(--cp-border)' }}
                  >
                    <div className="truncate text-xs font-semibold text-[var(--cp-text)]">
                      {displayName}
                    </div>
                    <div className="truncate text-[11px] text-[var(--cp-text-muted)]">
                      {userEmail || '—'}
                    </div>
                  </div>
                  <div className="mt-1 space-y-0.5 text-xs">
                    {[
                      { href: '/settings', label: t('navSettings'), icon: Settings },
                      { href: '/pricing', label: t('navPricing'), icon: CreditCard },
                      { href: '/referrals', label: t('navReferrals'), icon: Gift },
                      { href: '/media', label: t('navMedia'), icon: ImageIcon },
                      { href: '/activity', label: t('navActivity'), icon: Activity },
                      { href: '/tg', label: t('navTelegram'), icon: Send },
                    ].map((link) => {
                      const Icon = link.icon;
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium text-[var(--cp-text-secondary)] transition hover:bg-[var(--cp-control-hover)] hover:text-[var(--cp-text)]"
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{link.label}</span>
                        </Link>
                      );
                    })}
                    <button
                      type="button"
                      disabled={loggingOut}
                      onClick={handleLogout}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 font-semibold text-[var(--cp-rose-text)] transition hover:bg-[var(--cp-rose-soft)]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t('logout')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Page Area */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 md:pb-8 lg:px-7 lg:py-7">
          {children}
        </main>

        {/* Bottom Footer Bar with ABA / KHQR badges */}
        <footer
          className="mt-auto hidden px-7 py-3.5 text-xs text-[var(--cp-text-muted)] md:flex md:items-center md:justify-between"
          style={{
            backgroundColor: 'var(--cp-surface)',
            borderTop: '1px solid var(--cp-border)',
          }}
        >
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/terms" className="transition hover:text-[var(--cp-text)]">
              Terms of Service
            </Link>
            <Link href="/privacy" className="transition hover:text-[var(--cp-text)]">
              Privacy Policy
            </Link>
            <Link href="/contact" className="transition hover:text-[var(--cp-text)]">
              Contact Us
            </Link>
            <Link href="/data-deletion" className="transition hover:text-[var(--cp-text)]">
              Data Deletion
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px]">We Accept</span>
            <span className="rounded-md bg-[#005C8A] px-2 py-0.5 text-[10px] font-bold tracking-wider text-white">
              ABA
            </span>
            <span className="rounded-md bg-[#D71920] px-2 py-0.5 text-[10px] font-bold tracking-wider text-white">
              KHQR
            </span>
            <span className="opacity-40">|</span>
            <span>Powered by Meta Graph API · © 2026 Studio Post</span>
          </div>
        </footer>

        {/* Mobile Bottom Navigation Bar (< 768px) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center px-1 py-1.5 backdrop-blur-md md:hidden"
          style={{
            backgroundColor: 'var(--cp-header-bg)',
            borderTop: '1px solid var(--cp-border)',
          }}
        >
          {MAIN_MENU.slice(0, 4).map((item) => {
            const active = isActiveHref(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold ${
                  active ? 'text-[var(--cp-primary)]' : 'text-[var(--cp-text-muted)]'
                }`}
              >
                <span
                  className="flex h-7 w-10 items-center justify-center rounded-full"
                  style={active ? { backgroundColor: 'var(--cp-primary-soft)' } : undefined}
                >
                  {item.isFacebook ? (
                    <FacebookMark className="h-4 w-4" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </span>
                <span className="max-w-[68px] truncate">{t(item.labelKey)}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold text-[var(--cp-text-muted)]"
          >
            <span className="flex h-7 w-10 items-center justify-center rounded-full">
              <MoreHorizontal className="h-4 w-4" />
            </span>
            <span>{t('navMore')}</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
