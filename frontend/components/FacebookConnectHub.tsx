'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useLanguage } from '@/frontend/lib/i18n';
import type { ClientMetaConnection, ClientPage } from '@/frontend/lib/types';

interface AccountSetupStatus {
  metaAppConfigured: boolean;
  encryptionKeyReady: boolean;
  supabaseConfigured: boolean;
  graphVersion: string;
  requiredScopes: string[];
  connectedAccountsCount: number;
  connectedPagesCount: number;
  totalPagesCount: number;
  urls: {
    origin: string;
    oauthRedirectUri: string;
    privacyUrl: string;
    termsUrl: string;
    dataDeletionCallbackUrl: string;
    webhookCallbackUrl: string;
  };
}

function FacebookMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

function generateClientHexKey(): string {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function FacebookConnectHub() {
  const { locale } = useLanguage();
  const isKm = locale === 'km';

  const [status, setStatus] = useState<AccountSetupStatus | null>(null);
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [connections, setConnections] = useState<ClientMetaConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMethod, setActiveMethod] = useState<'oauth' | 'token'>('oauth');

  // Direct Meta Graph API Token form state
  const [accessToken, setAccessToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [connectingToken, setConnectingToken] = useState(false);

  // Copy & Key Generator helpers
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);

  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, pagesRes] = await Promise.all([
        fetch('/api/accounts/status'),
        fetch('/api/pages'),
      ]);

      if (statusRes.ok) {
        const st = (await statusRes.json()) as AccountSetupStatus;
        setStatus(st);
        // If Meta OAuth isn't configured yet, default focus smoothly to Direct Token tab so user can connect immediately
        if (!st.metaAppConfigured) {
          setActiveMethod('token');
        }
      }
      if (pagesRes.ok) {
        const pd = await pagesRes.json();
        setPages(pd.pages ?? []);
        setConnections(pd.metaConnections ?? []);
      }
    } catch {
      setNotice({
        type: 'error',
        text: isKm
          ? 'មិនអាចផ្ទុកស្ថានភាពប្រព័ន្ធបានទេ។ សូមព្យាយាមម្តងទៀត។'
          : 'Unable to load Facebook connection status. Please refresh.',
      });
    } finally {
      setLoading(false);
    }
  }, [isKm]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get('oauth_error');
    if (oauthError === 'meta_not_configured') {
      setActiveMethod('oauth');
      setNotice({
        type: 'info',
        text: isKm
          ? 'Meta OAuth App មិនទាន់បានកំណត់នៅឡើយទេ — អ្នកអាចកំណត់ Meta App តាមការណែនាំខាងក្រោម ឬភ្ជាប់ភ្លាមៗដោយប្រើ Meta Graph API Access Token!'
          : 'Meta OAuth App is not configured yet — follow the setup URLs below, or switch to Direct Access Token to connect immediately!',
      });
    } else if (oauthError === 'missing_encryption_key') {
      setNotice({
        type: 'error',
        text: isKm
          ? 'មិនទាន់បានកំណត់ TOKEN_ENCRYPTION_KEY ក្នុង Vercel Environment Variables ទេ។ សូមចុច "បង្កើត Key" ខាងក្រោម រួចបញ្ចូលទៅ Vercel។'
          : 'TOKEN_ENCRYPTION_KEY is missing in Vercel Environment Variables. Click "Generate Key" below and add it to Vercel.',
      });
    } else if (oauthError) {
      setNotice({
        type: 'error',
        text: isKm
          ? `ការភ្ជាប់ Facebook ត្រូវបានរំខាន: ${oauthError}`
          : `Facebook connection error: ${oauthError}`,
      });
    }
    void loadData();
  }, [loadData, isKm]);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setNotice({
        type: 'info',
        text: value,
      });
    }
  };

  const handleGenerateKey = () => {
    const key = generateClientHexKey();
    setGeneratedKey(key);
    void copyText('gen-key', key);
  };

  const handleDirectTokenConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = accessToken.trim();
    if (!trimmed) return;

    setConnectingToken(true);
    setNotice(null);
    try {
      const res = await fetch('/api/accounts/connect-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'មិនអាចផ្ទៀងផ្ទាត់ Access Token បានទេ។');
      }

      setAccessToken('');
      setPages(data.pages ?? []);
      setConnections(data.metaConnections ?? []);
      setNotice({
        type: 'success',
        text: isKm
          ? `ភ្ជាប់ "${data.accountName}" បានជោគជ័យ! បានសមកាលកម្ម ${data.syncedPages} Facebook Page រួចរាល់ — អ្នកអាចចាប់ផ្ដើមផុសឥឡូវនេះបានហើយ!`
          : `Connected "${data.accountName}" successfully! Synced ${data.syncedPages} Facebook Page(s) — ready to publish now!`,
      });
      await loadData();
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isKm
              ? 'មានបញ្ហាក្នុងការភ្ជាប់ Access Token។'
              : 'Failed to connect Access Token.',
      });
    } finally {
      setConnectingToken(false);
    }
  };

  const connectedPagesCount = pages.filter((p) => p.status === 'connected').length;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb / Hero Header */}
      <div className="cp-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <Link
              href="/accounts"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--cp-text-muted)] transition hover:text-[var(--cp-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isKm ? 'ត្រឡប់ទៅគណនី Facebook' : 'Back to Facebook Accounts'}</span>
            </Link>

            <div className="flex items-center gap-3.5">
              <span className="cp-icon-facebook flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                <FacebookMark className="h-6 w-6" />
              </span>
              <div>
                <h1 className="cp-heading text-xl sm:text-2xl">
                  {isKm
                    ? 'មជ្ឈមណ្ឌលភ្ជាប់គណនី Facebook'
                    : 'Connect Facebook Account Hub'}
                </h1>
                <p className="mt-0.5 text-xs text-[var(--cp-text-secondary)] sm:text-sm">
                  {isKm
                    ? 'ភ្ជាប់ Facebook Pages របស់អ្នកដោយសុវត្ថិភាព ១០០% តាមរយៈ Meta OAuth 2.0 ឬ Meta Graph API Access Token'
                    : 'Securely connect your Facebook Pages via Official Meta OAuth 2.0 or Meta Graph API Access Token'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                connectedPagesCount > 0 ? 'cp-badge-emerald' : 'cp-badge-neutral'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connectedPagesCount > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {connectedPagesCount > 0
                ? isKm
                  ? `បានភ្ជាប់ ${connectedPagesCount} Pages (${connections.length} គណនី)`
                  : `${connectedPagesCount} Active Pages (${connections.length} Accounts)`
                : isKm
                  ? 'មិនទាន់មាន Page ភ្ជាប់'
                  : 'No Pages Connected Yet'}
            </span>

            {connectedPagesCount > 0 && (
              <Link href="/composer" className="cp-btn-primary min-h-[38px] px-4 py-1.5 text-xs">
                <span>{isKm ? 'ទៅបង្កើត Post' : 'Create Post'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Live System Readiness Bar (3 status cards) */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {/* 1. Database Readiness */}
        <div className="cp-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="cp-icon-purple flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                <Database className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-[var(--cp-text)]">Supabase PostgreSQL</div>
                <div className="text-[11px] text-[var(--cp-text-muted)]">
                  {isKm ? 'មូលដ្ឋានទិន្នន័យអចិន្ត្រៃយ៍' : 'Persistent Cloud Database'}
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                loading
                  ? 'cp-badge-neutral'
                  : status?.supabaseConfigured
                    ? 'cp-badge-emerald'
                    : 'cp-badge-amber'
              }`}
            >
              {loading
                ? '...'
                : status?.supabaseConfigured
                  ? isKm
                    ? 'រួចរាល់'
                    : 'Ready'
                  : isKm
                    ? 'Preview Mode'
                    : 'Preview Mode'}
            </span>
          </div>
          {!loading && status && !status.supabaseConfigured && (
            <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--cp-text-muted)]">
              {isKm
                ? 'បន្ថែម NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY ក្នុង Vercel ដើម្បីរក្សាទុកទិន្នន័យជាអចិន្ត្រៃយ៍។'
                : 'Add NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in Vercel for permanent storage.'}
            </p>
          )}
        </div>

        {/* 2. AES-256 Encryption Key Readiness */}
        <div className="cp-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="cp-icon-emerald flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                <Lock className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-[var(--cp-text)]">AES-256-GCM Encryption</div>
                <div className="text-[11px] text-[var(--cp-text-muted)]">
                  {isKm ? 'ការពារ Token Facebook' : 'Encrypts Stored FB Tokens'}
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                loading
                  ? 'cp-badge-neutral'
                  : status?.encryptionKeyReady
                    ? 'cp-badge-emerald'
                    : 'cp-badge-rose'
              }`}
            >
              {loading
                ? '...'
                : status?.encryptionKeyReady
                  ? isKm
                    ? 'រួចរាល់'
                    : 'Ready'
                  : isKm
                    ? 'ត្រូវការ Key'
                    : 'Key Needed'}
            </span>
          </div>
          {!loading && status && !status.encryptionKeyReady && (
            <div className="mt-2.5 space-y-2">
              <p className="text-[11px] leading-relaxed text-[var(--cp-rose-text)]">
                {isKm
                  ? 'សូមបន្ថែម TOKEN_ENCRYPTION_KEY (64 hex) ក្នុង Vercel Settings → Environment Variables:'
                  : 'Add TOKEN_ENCRYPTION_KEY (64 hex chars) in Vercel Settings → Environment Variables:'}
              </p>
              <button
                type="button"
                onClick={handleGenerateKey}
                className="cp-btn-secondary min-h-[32px] w-full cursor-pointer px-3 py-1 text-[11px]"
              >
                <Wand2 className="h-3.5 w-3.5 text-indigo-400" />
                <span>{isKm ? 'បង្កើត Key សុវត្ថិភាព 64-Hex' : 'Generate Secure 64-Hex Key'}</span>
              </button>
              {generatedKey && (
                <div className="cp-surface-subtle flex items-center gap-1.5 rounded-lg px-2.5 py-1.5">
                  <code className="flex-1 truncate font-mono text-[10px] text-[var(--cp-text)]">
                    {generatedKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('gen-key', generatedKey)}
                    className="cp-header-control h-6 w-6 shrink-0 px-0"
                    title="Copy generated key"
                  >
                    {copiedId === 'gen-key' ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Meta OAuth App Readiness */}
        <div className="cp-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="cp-icon-facebook flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                <FacebookMark className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-[var(--cp-text)]">Meta Developer OAuth</div>
                <div className="text-[11px] text-[var(--cp-text-muted)]">
                  Graph API {status?.graphVersion ?? 'v22.0'}
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                loading
                  ? 'cp-badge-neutral'
                  : status?.metaAppConfigured
                    ? 'cp-badge-emerald'
                    : 'cp-badge-indigo'
              }`}
            >
              {loading
                ? '...'
                : status?.metaAppConfigured
                  ? isKm
                    ? 'បានកំណត់'
                    : 'Configured'
                  : isKm
                    ? 'អាចប្រើ Token ផ្ទាល់'
                    : 'Optional'}
            </span>
          </div>
          {!loading && status && !status.metaAppConfigured && (
            <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--cp-text-muted)]">
              {isKm
                ? 'អ្នកអាចភ្ជាប់ភ្លាមៗដោយ Access Token ខាងក្រោម ឬបន្ថែម META_APP_ID & META_APP_SECRET ក្នុង Vercel។'
                : 'Connect immediately using Direct Access Token below, or add META_APP_ID & META_APP_SECRET in Vercel.'}
            </p>
          )}
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          role="alert"
          className={`cp-animate-in flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'cp-badge-emerald'
              : notice.type === 'error'
                ? 'cp-badge-rose'
                : 'cp-badge-blue'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notice.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span className="leading-relaxed">{notice.text}</span>
          </div>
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

      {/* Method Selector Tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setActiveMethod('oauth')}
          style={
            activeMethod === 'oauth'
              ? {
                  borderColor: 'var(--cp-primary)',
                  backgroundColor: 'var(--cp-primary-soft)',
                }
              : undefined
          }
          className="cp-card flex cursor-pointer items-center gap-3.5 rounded-2xl p-4 text-left transition"
        >
          <span className="cp-icon-facebook flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <FacebookMark className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[var(--cp-text)]">
                {isKm ? 'វិធីទី ១ · Meta OAuth 2.0 ផ្លូវការ' : 'Method 1 · Official Meta OAuth 2.0'}
              </span>
              {status?.metaAppConfigured && (
                <span className="cp-badge-emerald rounded-full px-2 py-0.5 text-[10px] font-semibold">
                  1-Click
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
              {isKm
                ? 'ចុចភ្ជាប់ ១ ដងតាម Facebook Login ផ្លូវការ (ល្អបំផុតសម្រាប់ក្រុមការងារ)'
                : 'One-click official Facebook Login dialog (recommended for teams & SaaS)'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveMethod('token')}
          style={
            activeMethod === 'token'
              ? {
                  borderColor: 'var(--cp-primary)',
                  backgroundColor: 'var(--cp-primary-soft)',
                }
              : undefined
          }
          className="cp-card flex cursor-pointer items-center gap-3.5 rounded-2xl p-4 text-left transition"
        >
          <span className="cp-icon-purple flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <KeyRound className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[var(--cp-text)]">
                {isKm ? 'វិធីទី ២ · ភ្ជាប់ដោយ Graph API Token' : 'Method 2 · Direct Graph API Token'}
              </span>
              <span className="cp-badge-indigo rounded-full px-2 py-0.5 text-[10px] font-semibold">
                {isKm ? 'រហ័សបំផុត' : 'Instant'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
              {isKm
                ? 'បិទភ្ជាប់ User Token ឬ Page Token ពី Meta Graph API Explorer ដើម្បីភ្ជាប់ភ្លាមៗ'
                : 'Paste a User or Page Access Token from Meta Graph API Explorer to connect immediately'}
            </p>
          </div>
        </button>
      </div>

      {/* Main Active Connection Panel */}
      {activeMethod === 'oauth' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Official OAuth Action Card */}
          <div className="cp-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold cp-badge-blue">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Meta OAuth 2.0 · Graph {status?.graphVersion ?? 'v22.0'}</span>
              </div>

              <h2 className="cp-heading mt-4 text-lg">
                {isKm
                  ? 'ភ្ជាប់គណនី Facebook ដោយសុវត្ថិភាព'
                  : 'Connect with Official Facebook Login'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--cp-text-secondary)]">
                {isKm
                  ? 'ប្រព័ន្ធនឹងបើកទំព័រ Facebook ផ្លូវការ ដើម្បីឱ្យអ្នកជ្រើសរើស Facebook Pages ដែលចង់គ្រប់គ្រង។ យើងមិនសុំពាក្យសម្ងាត់ Facebook របស់អ្នកឡើយ។'
                  : 'You will be redirected to Facebook’s official OAuth screen to pick which Pages to manage. Studio Post never asks for your Facebook password.'}
              </p>

              <div className="mt-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
                  {isKm ? 'សិទ្ធិផ្លូវការដែលប្រើប្រាស់' : 'Official Permissions Requested'}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(
                    status?.requiredScopes ?? [
                      'pages_show_list',
                      'pages_manage_posts',
                      'pages_read_engagement',
                      'publish_video',
                      'pages_manage_metadata',
                    ]
                  ).map((scope) => (
                    <span
                      key={scope}
                      className="cp-badge-neutral rounded-lg px-2 py-0.5 font-mono text-[11px]"
                    >
                      {scope}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {status?.metaAppConfigured && status?.encryptionKeyReady ? (
                <a
                  href="/api/auth/facebook/start"
                  className="cp-btn-facebook min-h-[46px] w-full px-5 py-3 text-sm"
                >
                  <FacebookMark className="h-4 w-4" />
                  <span>
                    {isKm
                      ? 'បន្តជាមួយ Facebook (OAuth 2.0)'
                      : 'Continue with Facebook (OAuth 2.0)'}
                  </span>
                </a>
              ) : (
                <div className="space-y-2.5">
                  <div className="cp-badge-amber rounded-xl p-3 text-xs leading-relaxed">
                    {!status?.encryptionKeyReady
                      ? isKm
                        ? 'សូមកំណត់ TOKEN_ENCRYPTION_KEY ក្នុង Vercel ជាមុនសិន។'
                        : 'Set TOKEN_ENCRYPTION_KEY in Vercel Environment Variables first.'
                      : isKm
                        ? 'សូមបញ្ចូល META_APP_ID និង META_APP_SECRET ក្នុង Vercel Environment Variables តាមជំហានខាងស្ដាំ ឬចុចប៊ូតុងខាងក្រោមដើម្បីភ្ជាប់ដោយ Access Token ផ្ទាល់!'
                        : 'Add META_APP_ID and META_APP_SECRET in Vercel Environment Variables using the URLs on the right, or connect immediately with an Access Token!'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveMethod('token')}
                    className="cp-btn-primary min-h-[44px] w-full cursor-pointer px-4 py-2.5 text-sm"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {isKm
                        ? 'ភ្ជាប់ភ្លាមៗដោយ Access Token →'
                        : 'Connect Immediately with Access Token →'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Auto-Populated Meta Developer Setup URLs */}
          <div className="cp-card rounded-2xl p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="cp-heading text-base">
                  {isKm
                    ? 'ការកំណត់ Meta Developer App (ចម្លងប្រើបានភ្លាម)'
                    : 'Meta Developer App Setup (Copy-Ready URLs)'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
                  {isKm
                    ? 'បិទភ្ជាប់ URLs ទាំងនេះចូលក្នុង Meta for Developers → App Settings'
                    : 'Paste these exact live URLs into Meta for Developers → App Settings'}
                </p>
              </div>
              <a
                href="https://developers.facebook.com/apps/"
                target="_blank"
                rel="noreferrer"
                className="cp-header-control h-8 px-3 text-xs"
              >
                <span>Meta Developers</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="mt-4 space-y-2.5">
              {[
                {
                  id: 'oauth-uri',
                  label: 'Valid OAuth Redirect URI',
                  value:
                    status?.urls.oauthRedirectUri ??
                    'https://your-domain.vercel.app/api/auth/facebook/callback',
                },
                {
                  id: 'privacy-uri',
                  label: 'Privacy Policy URL',
                  value: status?.urls.privacyUrl ?? 'https://your-domain.vercel.app/privacy',
                },
                {
                  id: 'terms-uri',
                  label: 'Terms of Service URL',
                  value: status?.urls.termsUrl ?? 'https://your-domain.vercel.app/terms',
                },
                {
                  id: 'deletion-uri',
                  label: 'Data Deletion Callback URL',
                  value:
                    status?.urls.dataDeletionCallbackUrl ??
                    'https://your-domain.vercel.app/api/meta/data-deletion',
                },
                {
                  id: 'webhook-uri',
                  label: 'Auto-Reply Webhook Callback URL',
                  value:
                    status?.urls.webhookCallbackUrl ??
                    'https://your-domain.vercel.app/api/webhooks/meta',
                },
              ].map((row) => (
                <div
                  key={row.id}
                  className="cp-surface-subtle flex flex-col gap-1.5 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--cp-text-secondary)]">
                      {row.label}
                    </div>
                    <code className="block truncate font-mono text-xs text-[var(--cp-text)]">
                      {row.value}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(row.id, row.value)}
                    className="cp-header-control h-8 shrink-0 self-end px-2.5 text-xs sm:self-center"
                  >
                    {copiedId === row.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span className="text-emerald-500">{isKm ? 'បានចម្លង' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{isKm ? 'ចម្លង' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>

            <div className="cp-surface-subtle mt-4 rounded-xl p-3.5">
              <div className="text-xs font-bold text-[var(--cp-text)]">
                {isKm
                  ? 'Vercel Environment Variables ដែលត្រូវបន្ថែម:'
                  : 'Required Vercel Environment Variables:'}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
                {[
                  'META_APP_ID',
                  'META_APP_SECRET',
                  'META_OAUTH_REDIRECT_URI',
                  'TOKEN_ENCRYPTION_KEY',
                ].map((envVar) => (
                  <span key={envVar} className="cp-badge-indigo rounded-md px-2 py-0.5">
                    {envVar}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Method 2: Direct Meta Graph API Access Token Connect */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Direct Token Form */}
          <form
            onSubmit={handleDirectTokenConnect}
            className="cp-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7"
          >
            <div>
              <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold cp-badge-indigo">
                <KeyRound className="h-3.5 w-3.5" />
                <span>{isKm ? 'ភ្ជាប់ផ្ទាល់ · Direct Meta Graph API' : 'Direct Meta Graph API'}</span>
              </div>

              <h2 className="cp-heading mt-4 text-lg">
                {isKm
                  ? 'ភ្ជាប់ Facebook Pages ដោយប្រើ Access Token'
                  : 'Connect Facebook Pages via Access Token'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--cp-text-secondary)]">
                {isKm
                  ? 'បិទភ្ជាប់ User Access Token (ទាញយក Page ទាំងអស់ស្វ័យប្រវត្តិ) ឬ Page Access Token ពី Meta Graph API Explorer ។ Token នឹងត្រូវផ្ទៀងផ្ទាត់ផ្ទាល់ជាមួយ Meta និងអ៊ិនគ្រីបដោយ AES-256-GCM ។'
                  : 'Paste a Meta User Access Token (auto-syncs all managed Pages) or a single Page Access Token from Meta Graph API Explorer. Verified live with Meta and encrypted with AES-256-GCM.'}
              </p>

              <div className="mt-5">
                <label
                  htmlFor="meta-access-token"
                  className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]"
                >
                  {isKm ? 'Meta Graph API Access Token (User ឬ Page Token)' : 'Meta Graph API Access Token (User or Page Token)'}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                  <input
                    id="meta-access-token"
                    type={showToken ? 'text' : 'password'}
                    required
                    minLength={20}
                    autoComplete="off"
                    spellCheck={false}
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    placeholder="EAA..."
                    className="cp-input h-12 pl-11 pr-11 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--cp-text-muted)] transition hover:bg-[var(--cp-control-hover)]"
                    aria-label={showToken ? 'Hide token' : 'Show token'}
                  >
                    {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--cp-text-muted)]">
                  {isKm
                    ? 'Token ត្រូវផ្ដើមដោយ EAA... និងមិនត្រូវមានចន្លោះទទេឡើយ។ យើងមិនរក្សាទុក Token ជាអក្សរធម្មតាទេ។'
                    : 'Tokens typically start with EAA... with no spaces. Never stored in plaintext.'}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={connectingToken || accessToken.trim().length < 20}
                className="cp-btn-facebook min-h-[46px] flex-1 cursor-pointer px-5 py-3 text-sm"
              >
                {connectingToken ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isKm ? 'កំពុងផ្ទៀងផ្ទាត់ជាមួយ Meta...' : 'Verifying with Meta...'}</span>
                  </>
                ) : (
                  <>
                    <FacebookMark className="h-4 w-4" />
                    <span>
                      {isKm
                        ? 'ផ្ទៀងផ្ទាត់ និងភ្ជាប់ Facebook Pages'
                        : 'Verify & Connect Facebook Pages'}
                    </span>
                  </>
                )}
              </button>

              {accessToken && (
                <button
                  type="button"
                  onClick={() => setAccessToken('')}
                  className="cp-btn-secondary min-h-[46px] cursor-pointer px-4 py-2 text-xs"
                >
                  {isKm ? 'សម្អាត' : 'Clear'}
                </button>
              )}
            </div>
          </form>

          {/* Right: 3-Step Visual Guide to Get Graph API Token */}
          <div className="cp-card rounded-2xl p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="cp-heading text-base">
                {isKm ? 'របៀបយក Token ក្នុង ៣០ វិនាទី' : 'Get a Token in 30 Seconds'}
              </h3>
              <a
                href="https://developers.facebook.com/tools/explorer/"
                target="_blank"
                rel="noreferrer"
                className="cp-btn-secondary h-8 px-3 text-xs"
              >
                <span>Graph Explorer</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <ol className="mt-4 space-y-3 text-xs text-[var(--cp-text-secondary)]">
              <li className="cp-surface-subtle flex gap-3 rounded-xl p-3">
                <span className="cp-icon-purple flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold">
                  1
                </span>
                <div>
                  <div className="font-semibold text-[var(--cp-text)]">
                    {isKm ? 'បើក Meta Graph API Explorer' : 'Open Meta Graph API Explorer'}
                  </div>
                  <p className="mt-0.5 leading-relaxed text-[var(--cp-text-muted)]">
                    {isKm
                      ? 'ជ្រើសរើស Meta App របស់អ្នក ហើយជ្រើស User Token ឬ Page Access Token ។'
                      : 'Select your Meta App, then choose User Token (all Pages) or a specific Page Access Token.'}
                  </p>
                </div>
              </li>

              <li className="cp-surface-subtle flex gap-3 rounded-xl p-3">
                <span className="cp-icon-blue flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold">
                  2
                </span>
                <div>
                  <div className="font-semibold text-[var(--cp-text)]">
                    {isKm ? 'បន្ថែមសិទ្ធិ Page Permissions' : 'Add Page Permissions'}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'publish_video'].map(
                      (p) => (
                        <span
                          key={p}
                          className="cp-badge-neutral rounded px-1.5 py-0.5 font-mono text-[10px]"
                        >
                          {p}
                        </span>
                      )
                    )}
                  </div>
                </div>
              </li>

              <li className="cp-surface-subtle flex gap-3 rounded-xl p-3">
                <span className="cp-icon-emerald flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold">
                  3
                </span>
                <div>
                  <div className="font-semibold text-[var(--cp-text)]">
                    {isKm ? 'ចុច Generate Access Token & បិទភ្ជាប់' : 'Generate & Paste Here'}
                  </div>
                  <p className="mt-0.5 leading-relaxed text-[var(--cp-text-muted)]">
                    {isKm
                      ? 'ចម្លង Token មកបិទភ្ជាប់ប្រអប់ខាងឆ្វេង រួចចុច "ផ្ទៀងផ្ទាត់ និងភ្ជាប់" ជាការស្រេច!'
                      : 'Copy the generated token into the left box and click Verify & Connect!'}
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Currently Connected Pages Summary */}
      {pages.length > 0 && (
        <div className="cp-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="cp-icon-emerald flex h-9 w-9 items-center justify-center rounded-xl">
                <Layers className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="cp-heading text-base">
                  {isKm
                    ? `Facebook Pages ដែលបានភ្ជាប់ (${pages.length})`
                    : `Connected Facebook Pages (${pages.length})`}
                </h2>
                <p className="text-xs text-[var(--cp-text-muted)]">
                  {isKm
                    ? 'Page ទាំងនេះរួចរាល់សម្រាប់ផុស កំណត់ម៉ោង និង Auto-Reply'
                    : 'These Pages are ready for publishing, scheduling, and auto-reply'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadData()}
                className="cp-btn-secondary min-h-[38px] cursor-pointer px-3 py-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{isKm ? 'ផ្ទុកឡើងវិញ' : 'Reload'}</span>
              </button>
              <Link href="/accounts" className="cp-btn-primary min-h-[38px] px-4 py-1.5 text-xs">
                <span>{isKm ? 'គ្រប់គ្រងគណនីទាំងអស់' : 'Manage All Accounts'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pages.map((pg) => (
              <div
                key={pg.id}
                className="cp-surface-subtle flex items-center justify-between gap-3 rounded-xl p-3.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="cp-icon-facebook flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold">
                    {pg.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[var(--cp-text)]">
                      {pg.name}
                    </div>
                    <div className="truncate text-[11px] text-[var(--cp-text-muted)]">
                      {pg.category ?? 'Facebook Page'} · ID {pg.page_id}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    pg.status === 'connected' ? 'cp-badge-emerald' : 'cp-badge-rose'
                  }`}
                >
                  {pg.status === 'connected'
                    ? isKm
                      ? 'សកម្ម'
                      : 'Active'
                    : isKm
                      ? 'ផុតកំណត់'
                      : 'Expired'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Security Guarantee Footer Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            iconClass: 'cp-icon-emerald',
            title: isKm ? 'មិនសុំពាក្យសម្ងាត់ Facebook ឡើយ' : 'Zero Facebook Password Storage',
            desc: isKm
              ? 'Studio Post ប្រើតែ Meta OAuth & Graph API ផ្លូវការប៉ុណ្ណោះ។'
              : 'Studio Post strictly uses official Meta OAuth & Graph API tokens only.',
          },
          {
            icon: Lock,
            iconClass: 'cp-icon-purple',
            title: isKm ? 'អ៊ិនគ្រីប AES-256-GCM គ្រប់ Token' : 'AES-256-GCM Token Encryption',
            desc: isKm
              ? 'Token ទាំងអស់ត្រូវបានអ៊ិនគ្រីបដោយ IV ផ្សេងគ្នា និង AAD មុនរក្សាទុក។'
              : 'Every token is encrypted with random IVs and row-bound AAD at rest.',
          },
          {
            icon: RefreshCw,
            iconClass: 'cp-icon-blue',
            title: isKm ? 'ផ្ដាច់ និងលុប Token បានគ្រប់ពេល' : '1-Click Disconnect Anytime',
            desc: isKm
              ? 'អ្នកអាចផ្ដាច់គណនី ឬ Page ណាមួយ និងលុប Token ចេញភ្លាមៗ។'
              : 'Revoke and wipe any Page or account token from the database in one click.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="cp-card flex items-start gap-3 rounded-2xl p-4">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-[var(--cp-text)]">{item.title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--cp-text-muted)]">
                  {item.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
