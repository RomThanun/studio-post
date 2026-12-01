'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { ClientPage, PageStatus } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

const STATUS_META: Record<PageStatus, { label: string; dotClass: string; badgeClass: string }> = {
  connected: {
    label: 'Connected · បានភ្ជាប់',
    dotClass: 'bg-emerald-500',
    badgeClass: 'cp-badge-emerald',
  },
  permission_issue: {
    label: 'Needs Permission · ត្រូវការសិទ្ធិ',
    dotClass: 'bg-amber-500',
    badgeClass: 'cp-badge-amber',
  },
  expired: {
    label: 'Expired · ផុតកំណត់',
    dotClass: 'bg-rose-500',
    badgeClass: 'cp-badge-rose',
  },
  disconnected: {
    label: 'Disconnected · បានផ្ដាច់',
    dotClass: 'bg-slate-400',
    badgeClass: 'cp-badge-neutral',
  },
};

export function PagesManager() {
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [metaConfigured, setMetaConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(
    null
  );

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/pages');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to load pages');
      setPages(data.pages ?? []);
      setMetaConfigured(Boolean(data.metaConfigured));
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load pages.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('connected') === '1') {
      setNotice({
        type: 'success',
        text: `ភ្ជាប់ Facebook Page បានជោគជ័យ (${params.get('synced') ?? 0} ទំព័រ) · Connected successfully!`,
      });
    } else if (params.get('oauth_error') === 'meta_not_configured') {
      setNotice({
        type: 'info',
        text: 'Facebook Login is running in preview mode. Configure Meta App settings in your server environment when ready to go live.',
      });
    } else if (params.get('oauth_error')) {
      setNotice({ type: 'error', text: `Connection interrupted: ${params.get('oauth_error')}` });
    }
    void loadPages();
  }, [loadPages]);

  const handleReconnect = async (pageId?: string) => {
    if (!metaConfigured) {
      setNotice({
        type: 'info',
        text: 'Meta App មិនទាន់បានកំណត់នៅឡើយទេ — សូមបញ្ចូល META_APP_ID និង META_APP_SECRET ក្នុង .env.local ជាមុនសិន។',
      });
      return;
    }

    setBusyId(pageId ?? 'all');
    try {
      const res = await fetch('/api/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.redirectUrl) {
          window.location.href = data.redirectUrl;
          return;
        }
        throw new Error(data.error ?? 'Reconnect failed');
      }
      setPages(data.pages ?? []);
      setNotice({
        type: 'success',
        text: 'បានធ្វើបច្ចុប្បន្នភាពទំព័រទាំងអស់រួចរាល់ · All pages synced from Facebook!',
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async (page: ClientPage) => {
    if (
      !window.confirm(
        `ផ្ដាច់ទំព័រ "${page.name}" មែនទេ? Disconnect this Page? You can reconnect it anytime.`
      )
    ) {
      return;
    }
    setBusyId(page.id);
    try {
      const res = await fetch(`/api/pages/${page.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to disconnect page');
      setNotice({
        type: 'success',
        text: `បានផ្ដាច់ "${page.name}" រួចរាល់ · Page disconnected safely.`,
      });
      await loadPages();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Disconnect failed' });
    } finally {
      setBusyId(null);
    }
  };

  const connectedCount = pages.filter((p) => p.status === 'connected').length;
  const issueCount = pages.filter((p) => p.status !== 'connected').length;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="cp-card rounded-2xl p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="cp-heading text-2xl">Pages Manager · គ្រប់គ្រងទំព័រ Facebook</h1>
              <span className="cp-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" />
                សុវត្ថិភាពខ្ពស់ · Secure
              </span>
            </div>
            <p className="text-sm text-[var(--cp-text-secondary)]">
              ភ្ជាប់ និងគ្រប់គ្រង Facebook Page ទាំងអស់របស់អ្នកនៅកន្លែងតែមួយ · Connect and manage all
              your Facebook Pages in one place.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => handleReconnect()}
              disabled={busyId === 'all'}
              className="cp-btn-secondary min-h-[44px] cursor-pointer px-4 py-2.5 text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${busyId === 'all' ? 'animate-spin' : ''}`} />
              Refresh All
            </button>
            <a
              href="/api/auth/facebook/start"
              className="cp-btn-primary min-h-[44px] px-4 py-2.5 text-sm"
            >
              <ExternalLink className="h-4 w-4" />
              Connect Facebook · ភ្ជាប់ Facebook
            </a>
          </div>
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'cp-badge-emerald'
              : notice.type === 'error'
                ? 'cp-badge-rose'
                : 'cp-badge-blue'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-lg p-1 opacity-75 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 3 Colorful Icon Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="cp-card flex items-center gap-4 rounded-2xl p-5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--cp-primary-soft)',
              color: 'var(--cp-primary)',
            }}
          >
            <Layers className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-[var(--cp-text-muted)]">
              Total Pages · ទំព័រសរុប
            </div>
            <div className="mt-0.5 text-2xl font-semibold tracking-tight text-[var(--cp-text)]">
              {pages.length}
            </div>
          </div>
        </div>

        <div className="cp-card flex items-center gap-4 rounded-2xl p-5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--cp-emerald-soft)',
              color: 'var(--cp-emerald-text)',
            }}
          >
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-[var(--cp-text-muted)]">
              Active · កំពុងដំណើរការ
            </div>
            <div className="mt-0.5 text-2xl font-semibold tracking-tight text-[var(--cp-emerald-text)]">
              {connectedCount}
            </div>
          </div>
        </div>

        <div className="cp-card flex items-center gap-4 rounded-2xl p-5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: issueCount > 0 ? 'var(--cp-amber-soft)' : 'var(--cp-emerald-soft)',
              color: issueCount > 0 ? 'var(--cp-amber-text)' : 'var(--cp-emerald-text)',
            }}
          >
            {issueCount > 0 ? (
              <AlertTriangle className="h-6 w-6" />
            ) : (
              <ShieldCheck className="h-6 w-6" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--cp-text-muted)]">
              Connection Status · ស្ថានភាពភ្ជាប់
            </div>
            <div
              className="mt-0.5 truncate text-base font-semibold"
              style={{
                color: issueCount > 0 ? 'var(--cp-amber-text)' : 'var(--cp-emerald-text)',
              }}
            >
              {issueCount > 0
                ? `${issueCount} ត្រូវការភ្ជាប់ឡើងវិញ · Needs Fix`
                : 'ល្អប្រសើរ · All Healthy'}
            </div>
          </div>
        </div>
      </div>

      {/* Connected & Expired Page Cards */}
      {loading ? (
        <div className="cp-card flex items-center justify-center gap-2 rounded-2xl p-12 text-sm text-[var(--cp-text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--cp-primary)]" />
          Loading your Facebook Pages…
        </div>
      ) : pages.length === 0 ? (
        <div className="cp-card rounded-2xl border-dashed p-12 text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--cp-primary-soft)',
              color: 'var(--cp-primary)',
            }}
          >
            <Layers className="h-6 w-6" />
          </div>
          <h2 className="cp-heading mt-4 text-base">
            មិនទាន់មាន Facebook Page ភ្ជាប់ទេ · No Pages Connected Yet
          </h2>
          <p className="mt-1 text-xs text-[var(--cp-text-secondary)]">
            Click below to connect your Facebook Pages safely with Facebook Login.
          </p>
          <a
            href="/api/auth/facebook/start"
            className="cp-btn-primary mt-5 min-h-[44px] px-5 py-2.5 text-sm"
          >
            <ExternalLink className="h-4 w-4" />
            Connect with Facebook
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {pages.map((page) => {
            const meta = STATUS_META[page.status] ?? STATUS_META.disconnected;
            const isBusy = busyId === page.id;
            const isConnected = page.status === 'connected';
            const needsReconnect = !isConnected;

            return (
              <div
                key={page.id}
                style={
                  needsReconnect
                    ? {
                        borderColor:
                          page.status === 'expired'
                            ? 'var(--cp-rose-border)'
                            : 'var(--cp-amber-border)',
                        backgroundColor:
                          page.status === 'expired'
                            ? 'var(--cp-rose-soft)'
                            : 'var(--cp-amber-soft)',
                      }
                    : undefined
                }
                className="cp-card flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-base font-bold"
                        style={
                          needsReconnect
                            ? {
                                backgroundColor: 'var(--cp-surface)',
                                color:
                                  page.status === 'expired'
                                    ? 'var(--cp-rose-text)'
                                    : 'var(--cp-amber-text)',
                                border: '1px solid var(--cp-border)',
                              }
                            : {
                                backgroundColor: 'var(--cp-primary-soft)',
                                color: 'var(--cp-primary-soft-text)',
                                border: '1px solid var(--cp-primary-soft-border)',
                              }
                        }
                      >
                        {page.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-[var(--cp-text)]">
                          {page.name}
                        </h3>
                        <p className="truncate text-xs text-[var(--cp-text-muted)]">
                          {page.category ?? 'Facebook Page'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>

                  {needsReconnect ? (
                    <p
                      className="mt-3 text-xs font-medium leading-relaxed"
                      style={{
                        color:
                          page.status === 'expired'
                            ? 'var(--cp-rose-text)'
                            : 'var(--cp-amber-text)',
                      }}
                    >
                      ការភ្ជាប់ផុតកំណត់ — សូមចុចភ្ជាប់ឡើងវិញដើម្បីបន្តផុស · Connection needs
                      reconnecting before posting.
                    </p>
                  ) : (
                    <div className="mt-3 text-xs text-[var(--cp-text-muted)]">
                      Synced {formatPhnomPenhDateTime(page.connected_at)}
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div
                  className="mt-5 flex items-center gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--cp-border)' }}
                >
                  {needsReconnect ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReconnect(page.id)}
                      className="cp-btn-primary min-h-[44px] w-full cursor-pointer px-4 py-2.5 text-sm"
                    >
                      <RefreshCw className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} />
                      Reconnect Page (ភ្ជាប់ឡើងវិញ)
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReconnect(page.id)}
                        className="cp-btn-secondary min-h-[44px] flex-1 cursor-pointer px-3 py-2 text-xs"
                        title="Refresh page status"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDisconnect(page)}
                        className="cp-btn-soft-rose min-h-[44px] cursor-pointer px-3.5 py-2 text-xs"
                        title="Disconnect Page"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Disconnect
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
