'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Loader2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import type { ClientPage, ClientPost } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        ready?: () => void;
        expand?: () => void;
        colorScheme?: 'light' | 'dark';
      };
    };
  }
}

export function TelegramMiniApp() {
  const [authStatus, setAuthStatus] = useState<'checking' | 'verified' | 'browser_preview'>(
    'checking'
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [posts, setPosts] = useState<ClientPost[]>([]);
  const [quickCaption, setQuickCaption] = useState('');
  const [selectedPageId, setSelectedPageId] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadWorkspace = async () => {
    try {
      const [pRes, postRes] = await Promise.all([fetch('/api/pages'), fetch('/api/posts')]);
      if (pRes.ok) {
        const pData = await pRes.json();
        const list: ClientPage[] = pData.pages ?? [];
        setPages(list);
        const firstConn = list.find((p) => p.status === 'connected');
        if (firstConn) setSelectedPageId(firstConn.id);
      }
      if (postRes.ok) {
        const postData = await postRes.json();
        setPosts(postData.posts ?? []);
      }
    } catch {
      setToast('Unable to load workspace data.');
    }
  };

  useEffect(() => {
    const runAuth = async () => {
      const tg = window.Telegram?.WebApp;
      if (tg) {
        tg.ready?.();
        tg.expand?.();
      }

      if (tg?.initData) {
        const res = await fetch('/api/tg/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initData: tg.initData }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setAuthError(data.error ?? 'Telegram WebApp initData validation failed.');
          setAuthStatus('browser_preview');
          return;
        }
        setAuthStatus('verified');
      } else {
        setAuthStatus('browser_preview');
      }

      await loadWorkspace();
    };

    void runAuth();
  }, []);

  const handleQuickPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCaption.trim() || !selectedPageId) return;
    setPublishing(true);
    setToast(null);
    try {
      const createRes = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postType: 'text',
          caption: quickCaption,
          targetPageIds: [selectedPageId],
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created.error ?? 'Failed to create post');

      const pubRes = await fetch(`/api/posts/${created.post.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retryFailedOnly: false }),
      });
      const pub = await pubRes.json();
      if (!pubRes.ok) throw new Error(pub.error ?? 'Publish failed');

      setQuickCaption('');
      setToast(`Published! (${pub.publishedCount} succeeded, ${pub.failedCount} failed)`);
      await loadWorkspace();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Quick publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[var(--cp-canvas)] px-4 py-5 pb-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="cp-heading text-sm">Studio Post Mini App</div>
            <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--cp-emerald-text)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {authStatus === 'verified'
                ? 'Telegram initData HMAC Verified'
                : 'Companion Preview Mode'}
            </div>
          </div>
        </div>
        <Link href="/pages" className="cp-header-control px-3">
          <ArrowLeft className="h-3.5 w-3.5" />
          Web App
        </Link>
      </div>

      {authError && (
        <div className="cp-badge-rose mt-4 rounded-xl p-3 text-xs">{authError}</div>
      )}

      {toast && (
        <div className="cp-badge-emerald cp-animate-in mt-4 rounded-xl p-3 text-xs font-medium">
          {toast}
        </div>
      )}

      <form onSubmit={handleQuickPublish} className="cp-card mt-5 rounded-2xl p-4">
        <h2 className="cp-heading text-sm">Quick Post · ផ្សាយរហ័ស</h2>
        <select
          value={selectedPageId}
          onChange={(e) => setSelectedPageId(e.target.value)}
          className="cp-input mt-3 py-2 text-xs font-medium"
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.status})
            </option>
          ))}
        </select>

        <textarea
          rows={3}
          value={quickCaption}
          onChange={(e) => setQuickCaption(e.target.value)}
          placeholder="សរសេរ Post ខ្លីសម្រាប់ផ្សាយភ្លាមៗ..."
          className="cp-input mt-2.5"
        />

        <button
          type="submit"
          disabled={publishing || !selectedPageId}
          className="cp-btn-primary mt-3 w-full cursor-pointer py-2.5 text-sm"
        >
          {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {publishing ? 'Publishing…' : 'Publish Now'}
        </button>
      </form>

      <div className="cp-card mt-5 rounded-2xl p-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
          Connected Pages ({pages.length})
        </h3>
        <div className="mt-2.5 space-y-2">
          {pages.map((p) => (
            <div
              key={p.id}
              className="cp-surface-subtle flex items-center justify-between rounded-xl px-3 py-2 text-xs"
            >
              <span className="truncate font-semibold text-[var(--cp-text)]">{p.name}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                  p.status === 'connected' ? 'cp-badge-emerald' : 'cp-badge-rose'
                }`}
              >
                {p.status === 'connected' && <CheckCircle2 className="h-3 w-3" />}
                {p.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="cp-card mt-5 rounded-2xl p-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
          Recent Scheduled &amp; Published
        </h3>
        <div className="mt-2.5 space-y-2.5">
          {posts.slice(0, 5).map((post) => (
            <div key={post.id} className="cp-surface-subtle rounded-xl p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase text-[var(--cp-primary)]">
                  {post.status}
                </span>
                <span className="text-[var(--cp-text-muted)]">
                  {formatPhnomPenhDateTime(post.scheduled_at ?? post.created_at)}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--cp-text-secondary)]">
                {post.caption}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
