'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ClientAuthMe, ClientMetaConnection, ClientPage } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

function FacebookMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

export function AccountsManager() {
  const [me, setMe] = useState<ClientAuthMe | null>(null);
  const [metaConnections, setMetaConnections] = useState<ClientMetaConnection[]>([]);
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [metaConfigured, setMetaConfigured] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<
    | { kind: 'account'; label: string; connectionId?: string }
    | { kind: 'page'; page: ClientPage }
    | null
  >(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, pagesRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/pages')]);
      if (meRes.ok) {
        setMe((await meRes.json()) as ClientAuthMe);
      }
      if (pagesRes.ok) {
        const pd = await pagesRes.json();
        setPages(pd.pages ?? []);
        setMetaConnections(pd.metaConnections ?? []);
        setMetaConfigured(Boolean(pd.metaConfigured));
      }
    } catch {
      setNotice({ type: 'error', text: 'មិនអាចទាញទិន្នន័យគណនី Facebook បានទេ។' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('connected') === '1') {
      setNotice({
        type: 'success',
        text: `ភ្ជាប់គណនី Facebook បានជោគជ័យ (${params.get('synced') ?? 0} ទំព័រ)!`,
      });
    } else if (params.get('oauth_error') === 'meta_not_configured') {
      setNotice({
        type: 'info',
        text: 'Meta App មិនទាន់បានកំណត់នៅឡើយទេ — សូមបញ្ចូល META_APP_ID និង META_APP_SECRET ក្នុង .env.local ដើម្បីភ្ជាប់គណនី Facebook ផ្ទាល់។',
      });
    } else if (params.get('oauth_error')) {
      setNotice({
        type: 'error',
        text: `ការភ្ជាប់ Facebook មានបញ្ហា: ${params.get('oauth_error')}`,
      });
    }
    void loadAll();
  }, [loadAll]);

  const handleConnectFacebook = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!metaConfigured) {
      e.preventDefault();
      setNotice({
        type: 'info',
        text: 'Meta App មិនទាន់បានកំណត់នៅឡើយទេ — សូមបញ្ចូល META_APP_ID, META_APP_SECRET និង META_OAUTH_REDIRECT_URI ក្នុង .env.local ដើម្បីភ្ជាប់ Facebook ផ្ទាល់។',
      });
    }
  };

  const handleRefresh = async (pageId?: string) => {
    if (!metaConfigured) {
      setNotice({
        type: 'info',
        text: 'Meta App មិនទាន់បានកំណត់នៅឡើយទេ — សូមបញ្ចូល META_APP_ID និង META_APP_SECRET ក្នុង .env.local ជាមុនសិន។',
      });
      return;
    }

    setBusyId(pageId ?? 'all');
    setNotice(null);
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
        throw new Error(data.error ?? 'មិនអាចធ្វើបច្ចុប្បន្នភាព Page បានទេ។');
      }
      setPages(data.pages ?? []);
      setMetaConnections(data.metaConnections ?? []);
      setNotice({
        type: 'success',
        text: `បានធ្វើបច្ចុប្បន្នភាព និងសមកាលកម្ម ${data.synced ?? data.pages?.length ?? 0} Facebook Page ដោយជោគជ័យ!`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Refresh failed' });
    } finally {
      setBusyId(null);
    }
  };

  const executeConfirmDisconnect = async () => {
    if (!confirmTarget) return;
    if (confirmTarget.kind === 'page') {
      const pg = confirmTarget.page;
      setBusyId(pg.id);
      setConfirmTarget(null);
      try {
        const res = await fetch(`/api/pages/${pg.id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Disconnect failed');
        setNotice({
          type: 'success',
          text: `បានផ្ដាច់ Page "${pg.name}" និងលុប Token ដោយសុវត្ថិភាព។`,
        });
        await loadAll();
      } catch (err) {
        setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Error' });
      } finally {
        setBusyId(null);
      }
    } else {
      setBusyId('all');
      const connectionId = confirmTarget.connectionId;
      setConfirmTarget(null);
      try {
        const url = connectionId
          ? `/api/accounts?connectionId=${encodeURIComponent(connectionId)}`
          : '/api/accounts';
        const res = await fetch(url, { method: 'DELETE' });
        if (!res.ok) throw new Error('Disconnect account failed');
        setNotice({
          type: 'success',
          text: 'បានផ្ដាច់គណនី Facebook និងលុប Token ទាំងអស់ចេញពីមូលដ្ឋានទិន្នន័យរួចរាល់។',
        });
        await loadAll();
      } catch (err) {
        setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Error' });
      } finally {
        setBusyId(null);
      }
    }
  };

  const q = search.trim().toLowerCase();
  const filteredPages = pages.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.category ?? '').toLowerCase().includes(q) ||
      p.page_id.includes(q)
  );
  const connectedCount = pages.filter((p) => p.status === 'connected').length;
  const primaryConn = metaConnections[0] ?? null;
  const hasConnectedAccount = metaConnections.length > 0 || pages.length > 0;
  const accountLabel = primaryConn?.fb_user_name || me?.user.name || 'Facebook Account';

  return (
    <div className="space-y-5">
      {/* Top Header Row matching video */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="cp-icon-facebook flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
            <FacebookMark className="h-5 w-5" />
          </span>
          <div>
            <h1 className="cp-heading text-2xl">គណនី Facebook</h1>
            <p className="text-xs text-[var(--cp-text-muted)]">
              ភ្ជាប់ និងគ្រប់គ្រងគណនី Facebook និង Page ទាំងអស់តាមរយៈ Meta OAuth 2.0 ផ្លូវការ
            </p>
          </div>
        </div>

        <a
          href="/api/auth/facebook/start"
          onClick={handleConnectFacebook}
          className="cp-btn-facebook min-h-[42px] px-5 py-2 text-sm"
        >
          <FacebookMark className="h-4 w-4" />
          <span>ភ្ជាប់គណនី Facebook</span>
        </a>
      </div>

      {/* Slim Status Bar matching video */}
      <div className="cp-card flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
        <div className="flex items-center gap-2.5 text-[var(--cp-text-secondary)]">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              hasConnectedAccount ? 'bg-emerald-500' : 'bg-indigo-500'
            }`}
          />
          <span>
            {hasConnectedAccount
              ? `ភ្ជាប់ Facebook បានជោគជ័យ! (${connectedCount}/${pages.length} Pages សកម្ម)`
              : 'សូមភ្ជាប់គណនី Facebook ដើម្បីចាប់ផ្ដើមផុស កំណត់ម៉ោង និងឆ្លើយ Comment ដោយស្វ័យប្រវត្តិ...'}
          </span>
        </div>
        <Link
          href="/contact"
          className="shrink-0 font-semibold text-[var(--cp-primary)] hover:underline"
        >
          ជំនួយ?
        </Link>
      </div>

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

      {/* Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="cp-card cp-animate-in w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center gap-3">
              <span className="cp-icon-red flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="cp-heading text-base">បញ្ជាក់ការផ្ដាច់ · Confirm Disconnect</h2>
                <p className="text-xs text-[var(--cp-text-muted)]">
                  Token ទាំងអស់នឹងត្រូវលុបចេញភ្លាមៗដោយសុវត្ថិភាព
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-[var(--cp-text-secondary)]">
              {confirmTarget.kind === 'page'
                ? `តើអ្នកពិតជាចង់ផ្ដាច់ Page "${confirmTarget.page.name}" មែនទេ? អ្នកអាចភ្ជាប់ឡើងវិញបានគ្រប់ពេល។`
                : `តើអ្នកពិតជាចង់ផ្ដាច់គណនី "${confirmTarget.label}" និងលុប Token Page ទាំងអស់មែនទេ?`}
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="cp-btn-secondary min-h-[42px] px-4 py-2 text-xs"
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={executeConfirmDisconnect}
                className="cp-btn-soft-rose min-h-[42px] px-4 py-2 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                បញ្ជាក់ការផ្ដាច់
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section Title + Inline Search matching video */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="cp-heading text-base">គណនី Facebook</h2>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cp-text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ស្វែងរកគណនី Facebook ឬ Page..."
            className="cp-input h-10 pl-10 text-xs"
          />
        </div>
      </div>

      {/* Main Content: Empty State OR Connected Account Card + Managed Pages */}
      {loading ? (
        <div className="cp-card flex items-center justify-center gap-2 rounded-2xl p-14 text-sm text-[var(--cp-text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--cp-primary)]" />
          កំពុងផ្ទុកគណនី Facebook...
        </div>
      ) : !hasConnectedAccount ? (
        <div className="cp-card flex min-h-[300px] flex-col items-center justify-center rounded-2xl p-10 text-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--cp-surface-subtle)',
              border: '1px solid var(--cp-border)',
            }}
          >
            <Users className="h-8 w-8 text-indigo-400" />
          </div>
          <h3 className="cp-heading mt-4 text-lg">អ្នកមិនទាន់ភ្ជាប់គណនីទេ</h3>
          <Link
            href="/contact"
            className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--cp-text-muted)] transition hover:text-[var(--cp-text)]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Help · របៀបភ្ជាប់គណនី</span>
          </Link>

          <a
            href="/api/auth/facebook/start"
            onClick={handleConnectFacebook}
            className="cp-btn-primary mt-5 min-h-[44px] px-6 py-2.5 text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>ភ្ជាប់ Facebook</span>
          </a>

          {!metaConfigured && (
            <p className="mt-4 max-w-md text-[11px] text-[var(--cp-text-muted)]">
              ចំណាំ: សូមកំណត់ <code>META_APP_ID</code> និង <code>META_APP_SECRET</code> ក្នុង{' '}
              <code>.env.local</code> ដើម្បីបើកការភ្ជាប់ Facebook ផ្ទាល់។
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Sleek Account Card matching video 00:12 */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="cp-card rounded-2xl p-5">
              <div className="flex items-center gap-3.5">
                <div className="relative">
                  <div className="cp-icon-purple flex h-12 w-12 items-center justify-center rounded-2xl text-base font-bold">
                    {accountLabel.slice(0, 1).toUpperCase()}
                  </div>
                  <span className="cp-icon-facebook absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-[var(--cp-surface)]">
                    <FacebookMark className="h-2.5 w-2.5" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-bold text-[var(--cp-text)]">
                      {accountLabel}
                    </h3>
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                  </div>
                  <p className="text-xs text-[var(--cp-text-muted)]">
                    គណនី Facebook · {connectedCount}/{pages.length} Pages
                  </p>
                </div>
              </div>

              <div
                className="mt-4 flex items-center justify-between gap-2 pt-3.5"
                style={{ borderTop: '1px solid var(--cp-border)' }}
              >
                <button
                  type="button"
                  disabled={busyId === 'all'}
                  onClick={() => handleRefresh()}
                  className="cp-btn-secondary min-h-[38px] flex-1 px-3 py-1.5 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busyId === 'all' ? 'animate-spin' : ''}`} />
                  <span>ធ្វើបច្ចុប្បន្នភាព</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === 'all'}
                  onClick={() =>
                    setConfirmTarget({
                      kind: 'account',
                      label: accountLabel,
                      connectionId: primaryConn?.id,
                    })
                  }
                  className="cp-btn-soft-rose min-h-[38px] w-10 px-0"
                  aria-label="Disconnect Facebook Account"
                  title="ផ្ដាច់គណនី Facebook"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Managed Pages Grid */}
          <div className="cp-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 pb-4">
              <div>
                <h3 className="cp-heading text-sm">
                  Facebook Pages ដែលបានភ្ជាប់ ({filteredPages.length})
                </h3>
                <p className="text-xs text-[var(--cp-text-muted)]">
                  Token របស់ Page នីមួយៗត្រូវបានអ៊ិនគ្រីបដោយសុវត្ថិភាពខ្ពស់
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {filteredPages.length === 0 ? (
                <div className="cp-surface-subtle col-span-full rounded-xl p-6 text-center text-xs text-[var(--cp-text-muted)]">
                  មិនមាន Page ត្រូវនឹងការស្វែងរកទេ។
                </div>
              ) : (
                filteredPages.map((pg) => {
                  const isConnected = pg.status === 'connected';
                  const isBusy = busyId === pg.id;
                  return (
                    <div
                      key={pg.id}
                      style={
                        !isConnected
                          ? {
                              borderColor: 'var(--cp-rose-border)',
                              backgroundColor: 'var(--cp-rose-soft)',
                            }
                          : undefined
                      }
                      className="cp-surface-subtle flex flex-col justify-between rounded-2xl p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="cp-icon-facebook flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold">
                            {pg.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[var(--cp-text)]">
                              {pg.name}
                            </div>
                            <div className="truncate text-[11px] text-[var(--cp-text-muted)]">
                              {pg.category ?? 'Facebook Page'} · ID: {pg.page_id}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${
                              isConnected ? 'cp-badge-emerald' : 'cp-badge-rose'
                            }`}
                          >
                            {isConnected ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {isConnected ? 'បានភ្ជាប់' : 'ផុតកំណត់'}
                          </span>
                          <span className="text-[11px] text-[var(--cp-text-muted)]">
                            {formatPhnomPenhDateTime(pg.connected_at)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2">
                        {!isConnected ? (
                          <a
                            href="/api/auth/facebook/start"
                            onClick={handleConnectFacebook}
                            className="cp-btn-primary min-h-[40px] w-full px-3 py-2 text-xs"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>ភ្ជាប់ឡើងវិញ</span>
                          </a>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRefresh(pg.id)}
                              className="cp-btn-secondary min-h-[38px] flex-1 px-3 py-1.5 text-xs"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                              <span>ធ្វើបច្ចុប្បន្នភាព</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmTarget({ kind: 'page', page: pg })}
                              className="cp-btn-soft-rose min-h-[38px] w-10 px-0"
                              aria-label={`Disconnect ${pg.name}`}
                              title="ផ្ដាច់ Page"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
