'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ClientPage, ClientPost } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

export function DeletePostsTool() {
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [posts, setPosts] = useState<ClientPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageFilter, setPageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, postRes] = await Promise.all([fetch('/api/pages'), fetch('/api/posts')]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setPages(pd.pages ?? []);
      }
      if (postRes.ok) {
        const postData = await postRes.json();
        setPosts(postData.posts ?? []);
      }
    } catch {
      setNotice({ type: 'error', text: 'មិនអាចទាញបញ្ជី Post បានទេ។' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (pageFilter !== 'all' && !post.targets.some((t) => t.page_id === pageFilter)) return false;
      if (statusFilter !== 'all' && post.status !== statusFilter) return false;
      if (q && !post.caption.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [posts, pageFilter, statusFilter, search]);

  const allSelected =
    filteredPosts.length > 0 && filteredPosts.every((p) => selectedIds.includes(p.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const executeBulkDelete = async () => {
    setConfirmOpen(false);
    setDeleting(true);
    setNotice(null);
    let deletedCount = 0;
    let failedCount = 0;

    for (const id of selectedIds) {
      try {
        const res = await fetch(`/api/posts/${id}`, { method: 'DELETE' });
        if (res.ok) {
          deletedCount += 1;
        } else {
          failedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }

    setSelectedIds([]);
    setNotice({
      type: failedCount > 0 ? 'error' : 'success',
      text:
        failedCount > 0
          ? `បានលុប ${deletedCount} Post · បរាជ័យ ${failedCount} Post`
          : `បានលុប ${deletedCount} Post ដោយជោគជ័យ!`,
    });
    setDeleting(false);
    await loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <span className="cp-icon-red flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
            <Trash2 className="h-5 w-5" />
          </span>
          <div>
            <h1 className="cp-heading text-2xl">លុប Post · Bulk Delete Posts</h1>
            <p className="text-xs text-[var(--cp-text-muted)]">
              ជ្រើសរើស Post ច្រើនក្នុងពេលតែមួយ ដើម្បីលុបចេញពី Facebook Page និងប្រព័ន្ធ Studio Post
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="cp-btn-secondary min-h-[42px] px-4 py-2 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>ធ្វើបច្ចុប្បន្នភាព</span>
        </button>
      </div>

      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="cp-card cp-animate-in w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center gap-3">
              <span className="cp-icon-red flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="cp-heading text-base">បញ្ជាក់ការលុប Post</h2>
                <p className="text-xs text-[var(--cp-text-muted)]">
                  សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-[var(--cp-text-secondary)]">
              តើអ្នកពិតជាចង់លុប <strong>{selectedIds.length} Post</strong> ដែលបានជ្រើសមែនទេ?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="cp-btn-secondary min-h-[40px] px-4 py-2 text-xs"
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={executeBulkDelete}
                className="cp-btn-soft-rose min-h-[40px] px-4 py-2 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                បញ្ជាក់ការលុប
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="cp-card grid grid-cols-1 gap-3 rounded-2xl p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cp-text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ស្វែងរកខ្លឹមសារ Post..."
            className="cp-input h-10 pl-10 text-xs"
          />
        </div>
        <select
          value={pageFilter}
          onChange={(e) => setPageFilter(e.target.value)}
          className="cp-input h-10 text-xs"
        >
          <option value="all">គ្រប់ Page ទាំងអស់ ({pages.length})</option>
          {pages.map((pg) => (
            <option key={pg.id} value={pg.id}>
              {pg.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="cp-input h-10 text-xs"
        >
          <option value="all">ស្ថានភាពទាំងអស់</option>
          <option value="published">បានផុស (Published)</option>
          <option value="scheduled">កំណត់ពេល (Scheduled)</option>
          <option value="failed">បរាជ័យ (Failed)</option>
          <option value="draft">ព្រាង (Draft)</option>
        </select>
      </div>

      {/* Posts Table / List Card */}
      <div className="cp-card rounded-2xl p-5">
        <div
          className="flex flex-wrap items-center justify-between gap-3 pb-4"
          style={{ borderBottom: '1px solid var(--cp-border)' }}
        >
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[var(--cp-text)]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) =>
                setSelectedIds(e.target.checked ? filteredPosts.map((p) => p.id) : [])
              }
              className="h-4 w-4 rounded accent-indigo-500"
            />
            <span>
              ជ្រើសទាំងអស់ ({selectedIds.length}/{filteredPosts.length})
            </span>
          </label>

          <button
            type="button"
            disabled={selectedIds.length === 0 || deleting}
            onClick={() => setConfirmOpen(true)}
            className="cp-btn-soft-rose min-h-[40px] px-4 py-2 text-xs"
          >
            {deleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            <span>លុប Post ដែលបានជ្រើស ({selectedIds.length})</span>
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--cp-text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--cp-primary)]" />
              កំពុងផ្ទុកបញ្ជី Post...
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="cp-surface-subtle rounded-2xl border-dashed p-10 text-center">
              <Trash2 className="mx-auto h-8 w-8 text-[var(--cp-text-muted)]" />
              <p className="mt-3 text-sm font-semibold text-[var(--cp-text)]">
                មិនមាន Post សម្រាប់លុបទេ
              </p>
              <Link href="/composer" className="cp-btn-primary mt-4 min-h-[40px] px-5 py-2 text-xs">
                បង្កើត Post ថ្មី
              </Link>
            </div>
          ) : (
            filteredPosts.map((post) => {
              const checked = selectedIds.includes(post.id);
              return (
                <div
                  key={post.id}
                  onClick={() => toggleSelect(post.id)}
                  style={
                    checked
                      ? {
                          borderColor: 'var(--cp-rose-border)',
                          backgroundColor: 'var(--cp-rose-soft)',
                        }
                      : undefined
                  }
                  className="cp-surface-subtle flex cursor-pointer items-start gap-3 rounded-xl p-4 transition"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(post.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 h-4 w-4 shrink-0 rounded accent-rose-500"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="cp-badge-neutral rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase">
                          {post.post_type}
                        </span>
                        <span className="cp-badge-blue rounded-full px-2 py-0.5 text-[10px] font-semibold">
                          {post.status}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--cp-text-muted)]">
                        {formatPhnomPenhDateTime(post.scheduled_at ?? post.created_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-[var(--cp-text)]">
                      {post.caption}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {post.targets.map((t) => (
                        <span
                          key={t.id}
                          className="cp-badge-neutral rounded-md px-2 py-0.5 text-[10.5px]"
                        >
                          {t.page_name ?? t.page_id}
                        </span>
                      ))}
                    </div>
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
