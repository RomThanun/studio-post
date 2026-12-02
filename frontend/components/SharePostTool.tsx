'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  FileText,
  Link2,
  Loader2,
  Search,
  Send,
  Share2,
  X,
} from 'lucide-react';
import type { ClientMetaConnection, ClientPage, ClientPost } from '@/frontend/lib/types';

function FacebookMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

export function SharePostTool() {
  const searchParams = useSearchParams();
  const [metaConnections, setMetaConnections] = useState<ClientMetaConnection[]>([]);
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [posts, setPosts] = useState<ClientPost[]>([]);
  const [sourceMode, setSourceMode] = useState<'page' | 'link'>('page');
  const [sourcePageId, setSourcePageId] = useState<string>('');
  const [selectedSourcePostId, setSelectedSourcePostId] = useState<string>('');
  const [postUrl, setPostUrl] = useState('');
  const [shareCaption, setShareCaption] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [delaySec, setDelaySec] = useState<'5' | '10' | '30'>('5');
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const qUrl = searchParams.get('url');
    if (qUrl) {
      setSourceMode('link');
      setPostUrl(qUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    Promise.all([fetch('/api/pages'), fetch('/api/posts')])
      .then(async ([pRes, postRes]) => {
        if (pRes.ok) {
          const pd = await pRes.json();
          const list: ClientPage[] = pd.pages ?? [];
          setPages(list);
          setMetaConnections(pd.metaConnections ?? []);
          if (list.length > 0) {
            setSourcePageId(list[0]!.id);
            setSelectedPageIds(list.filter((p) => p.status === 'connected').map((p) => p.id));
          }
        }
        if (postRes.ok) {
          const postData = await postRes.json();
          setPosts(postData.posts ?? []);
        }
      })
      .catch(() => undefined);
  }, []);

  const sourcePostsForPage = useMemo(() => {
    if (!sourcePageId) return posts;
    return posts.filter((p) => p.targets.some((t) => t.page_id === sourcePageId));
  }, [posts, sourcePageId]);

  const filteredTargetPages = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    return pages.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || (p.category ?? '').toLowerCase().includes(q)
    );
  }, [pages, targetSearch]);

  const resolvedShareUrl = useMemo(() => {
    if (sourceMode === 'link') return postUrl.trim();
    const chosen = sourcePostsForPage.find((p) => p.id === selectedSourcePostId);
    if (!chosen) return '';
    const target = chosen.targets.find((t) => t.external_post_id) ?? chosen.targets[0];
    if (target?.external_post_id) return `https://www.facebook.com/${target.external_post_id}`;
    return chosen.link_url ?? '';
  }, [sourceMode, postUrl, sourcePostsForPage, selectedSourcePostId]);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPageIds.length === 0) {
      setNotice({ type: 'error', text: 'សូមជ្រើសរើសយ៉ាងតិច ១ Target Page!' });
      return;
    }

    const chosenPost =
      sourceMode === 'page'
        ? sourcePostsForPage.find((p) => p.id === selectedSourcePostId)
        : undefined;

    if (sourceMode === 'link' && !postUrl.trim()) {
      setNotice({ type: 'error', text: 'សូមបញ្ចូលតំណ Facebook Post URL ជាមុនសិន!' });
      return;
    }
    if (sourceMode === 'page' && !chosenPost) {
      setNotice({ type: 'error', text: 'សូមជ្រើសរើស Post ពី Page ប្រភព ឬប្ដូរទៅ "ពី Link"!' });
      return;
    }

    setSharing(true);
    setNotice(null);
    try {
      const captionToPost =
        shareCaption.trim() || chosenPost?.caption || '';

      const pubRes = await fetch('/api/posts/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postType: 'text',
          caption: captionToPost,
          linkUrl: resolvedShareUrl || null,
          targetPageIds: selectedPageIds,
          delaySeconds: Number(delaySec),
        }),
      });
      const pub = await pubRes.json();
      if (!pubRes.ok) throw new Error(pub.error ?? 'Share failed');

      const firstErr = pub.outcomes?.find(
        (o: { status: string; errorMessage?: string }) => o.status === 'failed'
      )?.errorMessage;
      setNotice({
        type: pub.failedCount > 0 ? 'error' : 'success',
        text:
          pub.publishedCount > 0
            ? `បានចែករំលែក Post ជោគជ័យទៅកាន់ ${pub.publishedCount} Page (Delay ${delaySec}s)!`
            : firstErr ?? `ការចែករំលែកបរាជ័យ (${pub.failedCount} Page)`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Share failed' });
    } finally {
      setSharing(false);
    }
  };

  const primaryAccount = metaConnections[0] ?? null;
  const allTargetsSelected = pages.length > 0 && selectedPageIds.length === pages.length;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3.5">
        <span className="cp-icon-pink flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
          <Share2 className="h-5 w-5" />
        </span>
        <div>
          <h1 className="cp-heading text-2xl">ចែករំលែក Post</h1>
          <p className="text-xs text-[var(--cp-text-muted)]">
            ចែករំលែក Post ពី Page ផ្ទាល់ ឬពី Link ទៅកាន់ Page ច្រើនដោយមានចន្លោះពេលការពារ Spam
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 2-Column Layout matching video 00:24-00:28 & 01:10 */}
      <form onSubmit={handleShare} className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-4 lg:col-span-6">
          {/* Account Card */}
          <div className="cp-card rounded-2xl p-5">
            <h2 className="cp-heading text-sm">គណនី Facebook</h2>
            <div className="mt-3">
              {primaryAccount || pages.length > 0 ? (
                <div className="cp-surface-subtle flex items-center justify-between rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="cp-icon-facebook flex h-9 w-9 items-center justify-center rounded-xl">
                      <FacebookMark className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[var(--cp-text)]">
                        {primaryAccount?.fb_user_name ?? 'Facebook Account'}
                      </div>
                      <div className="text-[11px] text-[var(--cp-text-muted)]">
                        Facebook Account · Connected
                      </div>
                    </div>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
              ) : (
                <div className="cp-surface-subtle flex items-center justify-between rounded-xl px-3.5 py-3 text-xs text-[var(--cp-text-muted)]">
                  <span>មិនទាន់មានគណនី Facebook ភ្ជាប់ទេ</span>
                  <Link href="/accounts/connect" className="font-semibold text-[var(--cp-primary)] hover:underline">
                    ភ្ជាប់ឥឡូវនេះ
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* យក Post ពីណា? (ពី Page ផ្ទាល់ vs ពី Link) */}
          <div className="cp-card space-y-4 rounded-2xl p-5">
            <h2 className="cp-heading text-sm">យក Post ពីណា?</h2>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSourceMode('page')}
                style={
                  sourceMode === 'page'
                    ? {
                        borderColor: '#7C3AED',
                        backgroundColor: 'var(--cp-primary-soft)',
                        color: 'var(--cp-text)',
                      }
                    : {
                        borderColor: 'var(--cp-border)',
                        backgroundColor: 'var(--cp-surface-muted)',
                        color: 'var(--cp-text-secondary)',
                      }
                }
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>ពី Page ផ្ទាល់</span>
              </button>

              <button
                type="button"
                onClick={() => setSourceMode('link')}
                style={
                  sourceMode === 'link'
                    ? {
                        borderColor: '#7C3AED',
                        backgroundColor: 'var(--cp-primary-soft)',
                        color: 'var(--cp-text)',
                      }
                    : {
                        borderColor: 'var(--cp-border)',
                        backgroundColor: 'var(--cp-surface-muted)',
                        color: 'var(--cp-text-secondary)',
                      }
                }
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>ពី Link</span>
              </button>
            </div>

            {sourceMode === 'page' ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                    Page ប្រភព
                  </label>
                  <select
                    value={sourcePageId}
                    onChange={(e) => {
                      setSourcePageId(e.target.value);
                      setSelectedSourcePostId('');
                    }}
                    className="cp-input text-xs"
                  >
                    {pages.length === 0 ? (
                      <option value="">មិនទាន់មាន Page</option>
                    ) : (
                      pages.map((pg) => (
                        <option key={pg.id} value={pg.id}>
                          {pg.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                    ជ្រើសរើស Post ({sourcePostsForPage.length})
                  </label>
                  {sourcePostsForPage.length === 0 ? (
                    <div className="cp-surface-subtle rounded-xl border-dashed p-4 text-center text-xs text-[var(--cp-text-muted)]">
                      មិនទាន់មាន Post លើ Page នេះទេ — អ្នកអាចជ្រើស{' '}
                      <button
                        type="button"
                        onClick={() => setSourceMode('link')}
                        className="cursor-pointer font-semibold text-[var(--cp-primary)] hover:underline"
                      >
                        ពី Link
                      </button>{' '}
                      ដើម្បីបិទភ្ជាប់តំណ Post ណាមួយ។
                    </div>
                  ) : (
                    <select
                      value={selectedSourcePostId}
                      onChange={(e) => setSelectedSourcePostId(e.target.value)}
                      className="cp-input text-xs"
                    >
                      <option value="">-- ជ្រើស Post ដើម្បីចែករំលែក --</option>
                      {sourcePostsForPage.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.caption.slice(0, 65) || p.post_type.toUpperCase()} ({p.status})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                  តំណ Facebook Post URL
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                  <input
                    required={sourceMode === 'link'}
                    type="url"
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="https://www.facebook.com/..."
                    className="cp-input pl-10 text-xs"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                Caption បន្ថែម (មិនចាំបាច់)
              </label>
              <textarea
                rows={3}
                value={shareCaption}
                onChange={(e) => setShareCaption(e.target.value)}
                placeholder="សរសេរ Caption បន្ថែមពេលចែករំលែក..."
                className="cp-input text-xs"
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: ជ្រើស Page + Bottom Action Bar */}
        <div className="cp-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="cp-icon-facebook flex h-8 w-8 items-center justify-center rounded-xl">
                <FacebookMark className="h-4 w-4" />
              </span>
              <h2 className="cp-heading text-sm">ជ្រើស Page ({selectedPageIds.length})</h2>
            </div>

            <div className="relative mt-3.5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cp-text-muted)]" />
              <input
                value={targetSearch}
                onChange={(e) => setTargetSearch(e.target.value)}
                placeholder="ស្វែងរក Page..."
                className="cp-input h-10 pl-10 text-xs"
              />
            </div>

            <div className="mt-3.5 max-h-80 space-y-2 overflow-y-auto pr-1">
              {pages.length === 0 ? (
                <div className="cp-surface-subtle rounded-xl border-dashed p-8 text-center text-xs text-[var(--cp-text-muted)]">
                  មិនទាន់មាន Page ភ្ជាប់ទេ —{' '}
                  <Link
                    href="/accounts/connect"
                    className="font-semibold text-[var(--cp-primary)] hover:underline"
                  >
                    ភ្ជាប់គណនី Facebook ឥឡូវនេះ
                  </Link>
                </div>
              ) : (
                filteredTargetPages.map((pg) => {
                  const checked = selectedPageIds.includes(pg.id);
                  return (
                    <label
                      key={pg.id}
                      style={
                        checked
                          ? {
                              borderColor: '#7C3AED',
                              backgroundColor: 'var(--cp-primary-soft)',
                            }
                          : undefined
                      }
                      className="cp-surface-subtle flex min-h-[54px] cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs transition"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedPageIds((prev) =>
                              prev.includes(pg.id)
                                ? prev.filter((id) => id !== pg.id)
                                : [...prev, pg.id]
                            )
                          }
                          className="h-4 w-4 shrink-0 accent-indigo-500"
                        />
                        <span className="cp-icon-facebook flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          {pg.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--cp-text)]">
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
                      />
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Bottom Sticky Action Bar matching video 00:27 */}
          <div
            className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4"
            style={{ borderTop: '1px solid var(--cp-border)' }}
          >
            <div className="flex items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--cp-text)]">
                <input
                  type="checkbox"
                  checked={allTargetsSelected}
                  onChange={(e) =>
                    setSelectedPageIds(e.target.checked ? pages.map((p) => p.id) : [])
                  }
                  className="h-4 w-4 rounded accent-indigo-500"
                />
                <span>ជ្រើសទាំងអស់</span>
              </label>
              <span className="cp-badge-indigo rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                {selectedPageIds.length} បានជ្រើស
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={delaySec}
                onChange={(e) => setDelaySec(e.target.value as '5' | '10' | '30')}
                className="cp-input h-10 w-28 py-1.5 text-xs font-semibold"
              >
                <option value="5">5 វិនាទី</option>
                <option value="10">10 វិនាទី</option>
                <option value="30">30 វិនាទី</option>
              </select>

              <button
                type="submit"
                disabled={sharing || selectedPageIds.length === 0}
                className="cp-btn-primary h-10 px-5 text-xs"
              >
                {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>{sharing ? 'កំពុងចែករំលែក...' : 'ចែករំលែក'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
