'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Radio,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { ClientPage, ClientPost } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime, utcIsoToPhnomPenhDateKey } from '@/frontend/lib/timezone';

const QUICK_FORMATS = [
  {
    type: 'pe',
    title: 'Power Editor (PE)',
    subtitle: 'រូបភាព Card & Link ទាក់ទាញ',
    iconClass: 'cp-icon-purple',
    icon: Layers,
  },
  {
    type: 'video',
    title: 'Video',
    subtitle: 'ផ្សាយវីដេអូ HD ទៅច្រើន Page',
    iconClass: 'cp-icon-blue',
    icon: Film,
  },
  {
    type: 'photo',
    title: 'Photo',
    subtitle: 'បង្ហោះរូបភាពច្បាស់ស្អាត',
    iconClass: 'cp-icon-pink',
    icon: ImageIcon,
  },
  {
    type: 'text',
    title: 'Text',
    subtitle: 'សរសេរអត្ថបទ និង Status រហ័ស',
    iconClass: 'cp-icon-emerald',
    icon: FileText,
  },
  {
    type: 'story',
    title: 'Story',
    subtitle: 'បង្ហោះ Story 24 ម៉ោងលើ Page',
    iconClass: 'cp-icon-amber',
    icon: Sparkles,
  },
  {
    type: 'live',
    title: 'Live',
    subtitle: 'ផ្សាយផ្ទាល់ទៅកាន់ Facebook Page',
    iconClass: 'cp-icon-red',
    icon: Radio,
  },
] as const;

function FacebookMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

function postStatusBadge(status: ClientPost['status']) {
  if (status === 'published') return { label: 'បានផុស', cls: 'cp-badge-emerald' };
  if (status === 'scheduled' || status === 'processing')
    return { label: 'កំណត់ពេល', cls: 'cp-badge-blue' };
  if (status === 'failed' || status === 'partial_failed')
    return { label: 'ត្រូវពិនិត្យ', cls: 'cp-badge-rose' };
  if (status === 'paused') return { label: 'ផ្អាក', cls: 'cp-badge-amber' };
  return { label: 'ព្រាង', cls: 'cp-badge-neutral' };
}

export function DashboardHome() {
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [posts, setPosts] = useState<ClientPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetch('/api/pages'), fetch('/api/posts')])
      .then(async ([pRes, postRes]) => {
        if (pRes.ok) {
          const pd = await pRes.json();
          setPages(pd.pages ?? []);
        }
        if (postRes.ok) {
          const postData = await postRes.json();
          setPosts(postData.posts ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const connectedPages = pages.filter((p) => p.status === 'connected');
  const publishedCount = posts.filter((p) => p.status === 'published').length;
  const scheduledCount = posts.filter(
    (p) => p.status === 'scheduled' || p.status === 'processing'
  ).length;
  const needsReviewCount =
    posts.filter((p) => p.status === 'failed' || p.status === 'partial_failed').length +
    pages.filter((p) => p.status !== 'connected').length;

  const todayKey = utcIsoToPhnomPenhDateKey(new Date().toISOString());
  const todaysPosts = posts.filter(
    (p) => utcIsoToPhnomPenhDateKey(p.scheduled_at ?? p.created_at) === todayKey
  );
  const displayPosts = todaysPosts.length > 0 ? todaysPosts : posts;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cp-heading text-2xl">បង្កើត Post</h1>
          <p className="text-xs text-[var(--cp-text-muted)]">
            ជ្រើសប្រភេទមាតិកាដើម្បីចាប់ផ្ដើមផ្សាយទៅកាន់ Facebook Page របស់អ្នកភ្លាមៗ
          </p>
        </div>

        <Link href="/scheduled" className="cp-btn-secondary min-h-[44px] px-4 py-2 text-sm">
          <CalendarClock className="h-4 w-4 text-[var(--cp-primary)]" />
          <span>Schedule</span>
        </Link>
      </div>

      {/* Onboarding Empty State Banner when user has 0 connected Facebook Pages */}
      {!loading && pages.length === 0 && (
        <div className="cp-card cp-animate-in flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <span className="cp-icon-facebook flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
              <FacebookMark className="h-6 w-6" />
            </span>
            <div>
              <h2 className="cp-heading text-base">
                មិនទាន់មាន Facebook Page ភ្ជាប់នៅឡើយទេ
              </h2>
              <p className="mt-0.5 text-xs text-[var(--cp-text-secondary)]">
                សូមភ្ជាប់គណនី Facebook របស់អ្នកតាមរយៈ Meta OAuth ផ្លូវការ ដើម្បីចាប់ផ្ដើមផុស កំណត់ម៉ោង និងឆ្លើយ Comment ដោយស្វ័យប្រវត្តិ។
              </p>
            </div>
          </div>
          <Link
            href="/accounts/connect"
            className="cp-btn-facebook min-h-[44px] shrink-0 px-5 py-2.5 text-sm"
          >
            <FacebookMark className="h-4 w-4" />
            <span>ភ្ជាប់គណនី Facebook ឥឡូវនេះ</span>
          </Link>
        </div>
      )}

      {/* Top 2-Column Grid (8 cols left Quick-Create 3x2 / 4 cols right Facebook Pages Summary) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Card: 3x2 Quick-Create Grid */}
        <div className="cp-card rounded-2xl p-5 lg:col-span-8">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {QUICK_FORMATS.map((fmt) => {
              const Icon = fmt.icon;
              return (
                <Link
                  key={fmt.type}
                  href={`/composer?type=${fmt.type}`}
                  className="cp-surface-subtle group flex flex-col justify-between rounded-2xl p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--cp-primary)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${fmt.iconClass} transition-transform duration-150 group-hover:scale-105`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <ArrowRight className="h-4 w-4 text-[var(--cp-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--cp-primary)]" />
                  </div>
                  <div className="mt-4">
                    <div className="text-sm font-semibold text-[var(--cp-text)]">{fmt.title}</div>
                    <div className="mt-0.5 text-xs text-[var(--cp-text-muted)]">{fmt.subtitle}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Right Card: Facebook Pages Summary Widget */}
        <div className="cp-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="cp-icon-facebook flex h-10 w-10 items-center justify-center rounded-xl">
                  <FacebookMark className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="cp-heading text-base">Facebook Pages</h2>
                  <p className="text-xs text-[var(--cp-text-muted)]">
                    បានភ្ជាប់ {connectedPages.length} / {pages.length} ទំព័រ
                  </p>
                </div>
              </div>
              <span className="cp-badge-emerald rounded-full px-2.5 py-0.5 text-xs font-semibold">
                {connectedPages.length} Active
              </span>
            </div>

            <div className="mt-4 space-y-2">
              {loading ? (
                <div className="flex items-center gap-2 py-6 text-xs text-[var(--cp-text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading pages…
                </div>
              ) : pages.length === 0 ? (
                <div className="cp-surface-subtle rounded-xl border-dashed p-4 text-center">
                  <div className="text-xs font-medium text-[var(--cp-text-secondary)]">
                    មិនទាន់មាន Page ភ្ជាប់ទេ
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--cp-text-muted)]">
                    ភ្ជាប់គណនី Facebook ដើម្បីទាញយក Page របស់អ្នក
                  </p>
                </div>
              ) : (
                pages.slice(0, 4).map((pg) => (
                  <div
                    key={pg.id}
                    className="cp-surface-subtle flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="cp-icon-facebook flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                        {pg.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--cp-text)]">
                          {pg.name}
                        </div>
                        <div className="truncate text-[11px] text-[var(--cp-text-muted)]">
                          {pg.category ?? 'Facebook Page'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        pg.status === 'connected' ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                      title={pg.status}
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          <Link
            href={pages.length === 0 ? '/accounts/connect' : '/accounts'}
            className={`${pages.length === 0 ? 'cp-btn-facebook' : 'cp-btn-secondary'} mt-4 min-h-[44px] w-full px-4 py-2 text-xs`}
          >
            <span>{pages.length === 0 ? 'ភ្ជាប់គណនី Facebook ឥឡូវនេះ' : 'គ្រប់គ្រងគណនី'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Middle Row: 4 Glossy Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Page បានភ្ជាប់',
            sub: 'Connected Pages',
            value: connectedPages.length,
            iconClass: 'cp-icon-purple',
            icon: Layers,
          },
          {
            label: 'បានផុស',
            sub: 'Published Posts',
            value: publishedCount,
            iconClass: 'cp-icon-emerald',
            icon: CheckCircle2,
          },
          {
            label: 'កំណត់ពេល',
            sub: 'Scheduled Queue',
            value: scheduledCount,
            iconClass: 'cp-icon-blue',
            icon: CalendarClock,
          },
          {
            label: 'ត្រូវពិនិត្យ',
            sub: 'Needs Attention',
            value: needsReviewCount,
            iconClass: 'cp-icon-red',
            icon: AlertTriangle,
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="cp-card flex items-center gap-3.5 rounded-2xl p-4 sm:p-5">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${stat.iconClass}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--cp-text-secondary)]">
                  {stat.label}
                </div>
                <div className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--cp-text)]">
                  {stat.value}
                </div>
                <div className="hidden truncate text-[10.5px] text-[var(--cp-text-muted)] sm:block">
                  {stat.sub}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Section: Post ថ្ងៃនេះ (Today's Posts) */}
      <div className="cp-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="cp-heading text-lg">Post ថ្ងៃនេះ</h2>
            <p className="text-xs text-[var(--cp-text-muted)]">
              មើលស្ថានភាព Post ថ្មីៗ និងចែករំលែកទៅកាន់ Page ផ្សេងទៀតបានភ្លាមៗ
            </p>
          </div>
          <Link href="/scheduled" className="text-xs font-semibold text-[var(--cp-primary)] hover:underline">
            មើលទាំងអស់ →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            <div className="col-span-full flex items-center justify-center gap-2 py-10 text-xs text-[var(--cp-text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading posts…
            </div>
          ) : displayPosts.length === 0 ? (
            <div className="cp-surface-subtle col-span-full rounded-2xl border-dashed p-10 text-center">
              <p className="text-sm font-medium text-[var(--cp-text-secondary)]">
                មិនទាន់មាន Post ថ្ងៃនេះទេ
              </p>
              <Link href="/composer" className="cp-btn-primary mt-4 min-h-[44px] px-5 py-2 text-sm">
                បង្កើត Post ដំបូង
              </Link>
            </div>
          ) : (
            displayPosts.slice(0, 6).map((post) => {
              const badge = postStatusBadge(post.status);
              const firstTarget = post.targets[0];
              const pageName = firstTarget?.page_name ?? 'Facebook Page';
              const shareUrl = firstTarget?.external_post_id
                ? `https://facebook.com/${firstTarget.external_post_id}`
                : `https://facebook.com/${firstTarget?.fb_page_id ?? 'page'}/posts/${post.id.slice(0, 8)}`;

              return (
                <div
                  key={post.id}
                  className="cp-surface-subtle flex flex-col justify-between rounded-2xl p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="cp-icon-facebook flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                          {pageName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--cp-text)]">
                            {pageName}
                          </div>
                          <div className="text-[10.5px] text-[var(--cp-text-muted)]">
                            {formatPhnomPenhDateTime(post.scheduled_at ?? post.created_at)}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--cp-text-secondary)]">
                      {post.caption}
                    </p>
                  </div>

                  <div
                    className="mt-4 flex items-center justify-between gap-2 pt-3"
                    style={{ borderTop: '1px solid var(--cp-border)' }}
                  >
                    <Link
                      href={`/tools/share-post?url=${encodeURIComponent(shareUrl)}`}
                      className="cp-btn-secondary min-h-[36px] flex-1 px-3 py-1.5 text-xs"
                    >
                      <Share2 className="h-3.5 w-3.5 text-pink-500" />
                      <span>Share Post</span>
                    </Link>
                    <Link
                      href="/scheduled"
                      className="cp-header-control h-9 px-3 text-xs"
                      title="View details"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
