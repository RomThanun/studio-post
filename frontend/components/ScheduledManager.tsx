'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import type { ClientMetaConnection, ClientPage, ClientPost } from '@/frontend/lib/types';
import {
  formatPhnomPenhDateTime,
  phnomPenhInputToUtcIso,
  utcIsoToPhnomPenhDateKey,
  utcIsoToPhnomPenhInput,
} from '@/frontend/lib/timezone';

const KHMER_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
];

const KHMER_WEEKDAYS = ['អា', 'ច', 'អ', 'ព', 'ព្រ', 'សុ', 'ស'];

function statusMeta(status: ClientPost['status']): { label: string; cls: string; dot: string } {
  switch (status) {
    case 'scheduled':
    case 'processing':
      return { label: 'កំពុងរង់ចាំផុស', cls: 'cp-badge-blue', dot: 'bg-blue-500' };
    case 'published':
      return { label: 'បានផុស', cls: 'cp-badge-emerald', dot: 'bg-emerald-500' };
    case 'partial_failed':
    case 'failed':
      return { label: 'ត្រូវពិនិត្យ', cls: 'cp-badge-rose', dot: 'bg-rose-500' };
    case 'paused':
      return { label: 'ផ្អាកបណ្ដោះអាសន្ន', cls: 'cp-badge-amber', dot: 'bg-amber-500' };
    case 'cancelled':
      return { label: 'បានបោះបង់', cls: 'cp-badge-neutral', dot: 'bg-slate-400' };
    default:
      return { label: 'ព្រាង', cls: 'cp-badge-neutral', dot: 'bg-slate-400' };
  }
}

export function ScheduledManager() {
  const [posts, setPosts] = useState<ClientPost[]>([]);
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [metaConnections, setMetaConnections] = useState<ClientMetaConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0);
  const [pageFilter, setPageFilter] = useState<string>('all');
  const [showFailedOnly, setShowFailedOnly] = useState(false);

  const [editingPost, setEditingPost] = useState<ClientPost | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editTimePP, setEditTimePP] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [postRes, pageRes] = await Promise.all([fetch('/api/posts'), fetch('/api/pages')]);
      if (postRes.ok) {
        const pd = await postRes.json();
        setPosts(pd.posts ?? []);
      }
      if (pageRes.ok) {
        const pgd = await pageRes.json();
        setPages(pgd.pages ?? []);
        setMetaConnections(pgd.metaConnections ?? []);
      }
    } catch {
      setNotice('មិនអាចទាញទិន្នន័យកាលវិភាគបានទេ។');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mutatePost = async (
    postId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyId(postId);
    setNotice(null);
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Update failed');
      setNotice(successMsg);
      setEditingPost(null);
      await loadData();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const publishOrRetryPost = async (postId: string, retryFailedOnly: boolean) => {
    setBusyId(postId);
    setNotice(null);
    try {
      const res = await fetch(`/api/posts/${postId}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retryFailedOnly }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Publish failed');
      setNotice(
        `${retryFailedOnly ? 'បានសាកល្បងឡើងវិញ' : 'បានផុស'}: ជោគជ័យ ${data.publishedCount} · បរាជ័យ ${data.failedCount}`
      );
      await loadData();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setBusyId(null);
    }
  };

  const queuedCount = posts.filter((p) => p.status === 'scheduled' || p.status === 'processing').length;
  const publishedCount = posts.filter((p) => p.status === 'published').length;
  const failedCount = posts.filter((p) => p.status === 'failed' || p.status === 'partial_failed').length;

  const postDateCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of posts) {
      const key = utcIsoToPhnomPenhDateKey(p.scheduled_at ?? p.created_at);
      if (key) map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [posts]);

  const calendarData = useMemo(() => {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + calendarMonthOffset, 1);
    const year = target.getFullYear();
    const month = target.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ day: number | null; key: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, key: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key });
    }
    return {
      title: `ខែ ${KHMER_MONTHS[month]} ${year}`,
      cells,
    };
  }, [calendarMonthOffset]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (showFailedOnly && p.status !== 'failed' && p.status !== 'partial_failed') return false;
      if (pageFilter !== 'all' && !p.targets.some((t) => t.page_id === pageFilter)) return false;
      if (selectedDateKey) {
        const key = utcIsoToPhnomPenhDateKey(p.scheduled_at ?? p.created_at);
        if (key !== selectedDateKey) return false;
      }
      return true;
    });
  }, [posts, showFailedOnly, pageFilter, selectedDateKey]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="cp-icon-blue flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
            <CalendarClock className="h-6 w-6" />
          </span>
          <div>
            <h1 className="cp-heading text-2xl">កំណត់ម៉ោងផុស</h1>
            <p className="text-xs text-[var(--cp-text-muted)]">
              ម៉ោងប្រព័ន្ធ: Asia/Phnom_Penh (UTC+7)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="cp-btn-secondary min-h-[44px] cursor-pointer self-start px-4 py-2 text-sm sm:self-center"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>ធ្វើបច្ចុប្បន្នភាព</span>
        </button>
      </div>

      {/* Top Row: 3 Glossy Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="cp-card flex items-center gap-4 rounded-2xl p-5">
          <span className="cp-icon-blue flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xs font-medium text-[var(--cp-text-muted)]">កំពុងរង់ចាំផុស</div>
            <div className="mt-0.5 text-2xl font-bold text-[var(--cp-text)]">{queuedCount}</div>
          </div>
        </div>

        <div className="cp-card flex items-center gap-4 rounded-2xl p-5">
          <span className="cp-icon-emerald flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xs font-medium text-[var(--cp-text-muted)]">បានផុស</div>
            <div className="mt-0.5 text-2xl font-bold text-[var(--cp-emerald-text)]">
              {publishedCount}
            </div>
          </div>
        </div>

        <div className="cp-card flex items-center gap-4 rounded-2xl p-5">
          <span className="cp-icon-red flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xs font-medium text-[var(--cp-text-muted)]">ត្រូវពិនិត្យ</div>
            <div className="mt-0.5 text-2xl font-bold text-[var(--cp-rose-text)]">
              {failedCount}
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="cp-badge-blue cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-lg p-1 opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Edit Modal */}
      {editingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="cp-card cp-animate-in w-full max-w-lg rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="cp-heading text-base">កែសម្រួល Post · Edit Post</h2>
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="cp-header-control h-8 w-8 cursor-pointer px-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                  ខ្លឹមសារ Post
                </label>
                <textarea
                  rows={4}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="cp-input"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                  កាលបរិច្ឆេទ និងម៉ោង (Asia/Phnom_Penh)
                </label>
                <input
                  type="datetime-local"
                  value={editTimePP}
                  onChange={(e) => setEditTimePP(e.target.value)}
                  className="cp-input"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="cp-btn-secondary min-h-[42px] cursor-pointer px-4 py-2 text-xs"
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const utc = editTimePP ? phnomPenhInputToUtcIso(editTimePP) : null;
                    void mutatePost(
                      editingPost.id,
                      { action: 'edit', caption: editCaption, scheduledAt: utc },
                      'បានរក្សាទុកការកែប្រែរួចរាល់!'
                    );
                  } catch {
                    setNotice('ម៉ោងមិនត្រឹមត្រូវ។');
                  }
                }}
                className="cp-btn-primary min-h-[42px] cursor-pointer px-4 py-2 text-xs"
              >
                រក្សាទុក
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Grid (4 cols Khmer Calendar / 8 cols Filters + Posts List) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Card: Khmer Monthly Calendar (ប្រតិទិន) */}
        <div className="cp-card rounded-2xl p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="cp-heading text-base">ប្រតិទិន</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCalendarMonthOffset((m) => m - 1)}
                className="cp-header-control h-8 w-8 cursor-pointer px-0"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[110px] text-center text-xs font-semibold text-[var(--cp-text)]">
                {calendarData.title}
              </span>
              <button
                type="button"
                onClick={() => setCalendarMonthOffset((m) => m + 1)}
                className="cp-header-control h-8 w-8 cursor-pointer px-0"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--cp-text-muted)]">
            {KHMER_WEEKDAYS.map((d, i) => (
              <div key={`${d}-${i}`} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {calendarData.cells.map((cell, idx) => {
              if (!cell.day || !cell.key) {
                return <div key={`blank-${idx}`} className="h-10" />;
              }
              const active = selectedDateKey === cell.key;
              const hasPosts = (postDateCounts.get(cell.key) ?? 0) > 0;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedDateKey(active ? null : cell.key)}
                  style={
                    active
                      ? {
                          backgroundImage: 'linear-gradient(135deg, #6366F1, #7C3AED)',
                          color: '#FFFFFF',
                        }
                      : hasPosts
                        ? {
                            backgroundColor: 'var(--cp-primary-soft)',
                            color: 'var(--cp-primary-soft-text)',
                          }
                        : undefined
                  }
                  className="relative flex h-10 cursor-pointer flex-col items-center justify-center rounded-xl text-xs font-semibold transition hover:bg-[var(--cp-control-hover)]"
                >
                  <span>{cell.day}</span>
                  {hasPosts && (
                    <span
                      className={`mt-0.5 h-1 w-1 rounded-full ${
                        active ? 'bg-white' : 'bg-[var(--cp-primary)]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedDateKey(null);
              setCalendarMonthOffset(0);
            }}
            className="cp-btn-secondary mt-4 min-h-[42px] w-full cursor-pointer px-3 py-2 text-xs"
          >
            បង្ហាញកាលបរិច្ឆេទទាំងអស់
          </button>
        </div>

        {/* Right Column: Account & Page Filters + Scheduled Posts Container */}
        <div className="space-y-4 lg:col-span-8">
          <div className="cp-card grid grid-cols-1 gap-3 rounded-2xl p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--cp-text-muted)]">
                Facebook Account
              </label>
              <select className="cp-input py-2 text-xs" defaultValue="all">
                <option value="all">
                  {metaConnections.length > 0
                    ? `${metaConnections[0]?.fb_user_name ?? 'Facebook Account'} (គណនីទាំងអស់)`
                    : 'គណនីទាំងអស់ (មិនទាន់ភ្ជាប់ Facebook)'}
                </option>
                {metaConnections.map((conn) => (
                  <option key={conn.id} value={conn.id}>
                    {conn.fb_user_name ?? conn.fb_user_id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--cp-text-muted)]">
                Page
              </label>
              <select
                value={pageFilter}
                onChange={(e) => setPageFilter(e.target.value)}
                className="cp-input py-2 text-xs"
              >
                <option value="all">គ្រប់ Page ទាំងអស់ ({pages.length})</option>
                {pages.map((pg) => (
                  <option key={pg.id} value={pg.id}>
                    {pg.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="cp-card rounded-2xl p-5">
            <div
              className="flex flex-wrap items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--cp-border)' }}
            >
              <div>
                <h2 className="cp-heading text-base">
                  បញ្ជី Post {selectedDateKey ? `(${selectedDateKey})` : 'ទាំងអស់'}
                </h2>
                <p className="text-xs text-[var(--cp-text-muted)]">
                  បង្ហាញ {filteredPosts.length} Post
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFailedOnly((v) => !v)}
                  className={`min-h-[40px] cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    showFailedOnly ? 'cp-btn-soft-rose' : 'cp-btn-secondary'
                  }`}
                >
                  ប្រវត្តិ Failed ({failedCount})
                </button>
                <Link href="/composer" className="cp-btn-primary min-h-[40px] px-4 py-2 text-xs">
                  <Plus className="h-4 w-4" />
                  <span>បង្កើតផុស</span>
                </Link>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--cp-text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--cp-primary)]" />
                  កំពុងផ្ទុកបញ្ជី Post...
                </div>
              ) : filteredPosts.length === 0 ? (
                <div className="cp-surface-subtle rounded-2xl border-dashed p-10 text-center">
                  <CalendarClock className="mx-auto h-8 w-8 text-[var(--cp-text-muted)]" />
                  <p className="mt-3 text-sm font-semibold text-[var(--cp-text)]">
                    មិនមាន Post នៅកាលបរិច្ឆេទនេះទេ
                  </p>
                  <p className="mt-1 text-xs text-[var(--cp-text-muted)]">
                    សូមជ្រើសថ្ងៃផ្សេង ឬបង្កើត Post ថ្មីមួយ
                  </p>
                  <Link
                    href="/composer"
                    className="cp-btn-primary mt-4 min-h-[42px] px-5 py-2 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    បង្កើតផុសថ្មី
                  </Link>
                </div>
              ) : (
                filteredPosts.map((post) => {
                  const st = statusMeta(post.status);
                  const isBusy = busyId === post.id;
                  const canEditOrCancel = ['scheduled', 'paused', 'draft'].includes(post.status);
                  const hasFailedTargets = post.targets.some((t) => t.publish_status === 'failed');

                  return (
                    <div key={post.id} className="cp-surface-subtle rounded-2xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                            {st.label}
                          </span>
                          <span className="cp-badge-neutral rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase">
                            {post.post_type}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--cp-text-muted)]">
                          {formatPhnomPenhDateTime(post.scheduled_at ?? post.created_at)}
                        </span>
                      </div>

                      <p className="mt-2.5 whitespace-pre-wrap text-sm text-[var(--cp-text)]">
                        {post.caption}
                      </p>

                      <div
                        className="mt-3.5 flex flex-col gap-3 pt-3 sm:flex-row sm:items-center sm:justify-between"
                        style={{ borderTop: '1px solid var(--cp-border)' }}
                      >
                        <div className="flex flex-wrap gap-1.5">
                          {post.targets.map((t) => (
                            <span
                              key={t.id}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                                t.publish_status === 'published'
                                  ? 'cp-badge-emerald'
                                  : t.publish_status === 'failed'
                                    ? 'cp-badge-rose'
                                    : 'cp-badge-neutral'
                              }`}
                              title={t.error_message ?? undefined}
                            >
                              {t.page_name ?? t.page_id}: {t.publish_status}
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {canEditOrCancel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingPost(post);
                                setEditCaption(post.caption);
                                setEditTimePP(
                                  post.scheduled_at ? utcIsoToPhnomPenhInput(post.scheduled_at) : ''
                                );
                              }}
                              className="cp-btn-secondary min-h-[38px] cursor-pointer px-3 py-1.5 text-xs"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}

                          {post.status === 'scheduled' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                mutatePost(post.id, { action: 'pause' }, 'បានផ្អាក Post នេះហើយ។')
                              }
                              className="cp-btn-soft-amber min-h-[38px] cursor-pointer px-3 py-1.5 text-xs"
                            >
                              <Pause className="h-3.5 w-3.5" />
                              Pause
                            </button>
                          )}

                          {post.status === 'paused' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                mutatePost(
                                  post.id,
                                  { action: 'resume' },
                                  'បានបើកដំណើរការ Post ឡើងវិញ។'
                                )
                              }
                              className="cp-btn-soft-emerald min-h-[38px] cursor-pointer px-3 py-1.5 text-xs"
                            >
                              <Play className="h-3.5 w-3.5" />
                              Resume
                            </button>
                          )}

                          {canEditOrCancel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                mutatePost(
                                  post.id,
                                  { action: 'cancel' },
                                  'បានបោះបង់កាលវិភាគ Post។'
                                )
                              }
                              className="cp-btn-soft-rose min-h-[38px] cursor-pointer px-3 py-1.5 text-xs"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          )}

                          {post.status === 'draft' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => publishOrRetryPost(post.id, false)}
                              className="cp-btn-primary min-h-[38px] cursor-pointer px-3 py-1.5 text-xs"
                            >
                              <Send className="h-3.5 w-3.5" />
                              ផុសឥឡូវ
                            </button>
                          )}

                          {hasFailedTargets && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => publishOrRetryPost(post.id, true)}
                              className="cp-btn-primary min-h-[38px] cursor-pointer px-3.5 py-1.5 text-xs"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
