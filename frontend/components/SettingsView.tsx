'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import type { ClientAuditLog, ClientAuthMe } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

type SettingsTab = 'profile' | 'telegram' | 'history';

const META_OAUTH_SCOPES = [
  'pages_show_list',
  'pages_manage_posts',
  'pages_read_engagement',
  'publish_video',
  'pages_manage_metadata',
] as const;

export function SettingsView() {
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [me, setMe] = useState<ClientAuthMe | null>(null);
  const [logs, setLogs] = useState<ClientAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  // Telegram prefs
  const [savingTg, setSavingTg] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, logRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/audit-logs')]);
      if (meRes.ok) {
        const d = (await meRes.json()) as ClientAuthMe;
        setMe(d);
        setDisplayName(d.user.name ?? '');
      }
      if (logRes.ok) {
        const ld = await logRes.json();
        setLogs(ld.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSavingProfile(true);
    setNotice(null);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: displayName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to update profile.');
      setMe((prev) => (prev ? { ...prev, user: { ...prev.user, name: data.user.name } } : prev));
      setNotice({ type: 'success', text: 'បានរក្សាទុកការផ្លាស់ប្តូរព័ត៌មានផ្ទាល់ខ្លួនរួចរាល់!' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setNotice({
        type: 'error',
        text: 'ពាក្យសម្ងាត់ថ្មី និងការបញ្ជាក់ពាក្យសម្ងាត់មិនដូចគ្នាទេ · Passwords do not match.',
      });
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to change password.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ type: 'success', text: 'បានប្ដូរពាក្យសម្ងាត់ដោយជោគជ័យ!' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Change failed.' });
    } finally {
      setSavingPw(false);
    }
  };

  const toggleTelegramPref = async (
    field: 'notifyPublished' | 'notifyFailed' | 'notifyAutoreply',
    value: boolean
  ) => {
    setSavingTg(true);
    setNotice(null);
    try {
      const res = await fetch('/api/tg/prefs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to save preferences');
      setMe((prev) => (prev ? { ...prev, telegram: data.telegram } : prev));
      setNotice({ type: 'success', text: 'បានធ្វើបច្ចុប្បន្នភាពការជូនដំណឹង Telegram!' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSavingTg(false);
    }
  };

  const joinedLabel = me?.user.created_at
    ? new Date(me.user.created_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Member';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="cp-heading text-2xl">ការកំណត់</h1>
        <p className="text-xs text-[var(--cp-text-muted)]">
          គ្រប់គ្រងព័ត៌មានគណនី សុវត្ថិភាព Telegram និងប្រវត្តិសកម្មភាពរបស់អ្នក
        </p>
      </div>

      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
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

      {/* 2-Column Tabbed Layout matching video 00:53 & 01:04-01:08 */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Navigation Card */}
        <div className="cp-card rounded-2xl p-4 lg:col-span-4 xl:col-span-3">
          {/* User Identity Block */}
          <div
            className="flex items-center gap-3 pb-4"
            style={{ borderBottom: '1px solid var(--cp-border)' }}
          >
            {me?.user.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={me.user.avatar_url}
                alt={me.user.name}
                className="h-11 w-11 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="cp-icon-purple flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold">
                {(me?.user.name || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-[var(--cp-text)]">
                {me?.user.name ?? 'Loading...'}
              </div>
              <div className="truncate text-[11px] text-[var(--cp-text-muted)]">
                Member · Joined {joinedLabel}
              </div>
            </div>
          </div>

          {/* 3 Settings Tabs */}
          <div className="mt-3 space-y-1">
            {(
              [
                { id: 'profile', label: 'ព័ត៌មាន និងសុវត្ថិភាព', icon: User },
                { id: 'telegram', label: 'Telegram & Community', icon: Send },
                { id: 'history', label: 'ប្រវត្តិសកម្មភាព', icon: Activity },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--cp-primary-soft)',
                          borderColor: 'var(--cp-primary-soft-border)',
                          color: 'var(--cp-text)',
                        }
                      : { borderColor: 'transparent' }
                  }
                  className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                    active
                      ? 'font-bold'
                      : 'font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-control-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${
                        active ? 'text-[var(--cp-primary)]' : 'text-[var(--cp-text-muted)]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Tab Content */}
        <div className="space-y-5 lg:col-span-8 xl:col-span-9">
          {tab === 'profile' && (
            <>
              {/* Profile Details Card matching video 00:53 */}
              <form onSubmit={handleSaveProfile} className="cp-card rounded-2xl p-6">
                <div className="flex items-center gap-3">
                  <span className="cp-icon-purple flex h-9 w-9 items-center justify-center rounded-xl">
                    <User className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="cp-heading text-base">ព័ត៌មានផ្ទាល់ខ្លួន</h2>
                    <p className="text-xs text-[var(--cp-text-muted)]">
                      កែប្រែឈ្មោះបង្ហាញលើគណនី Studio Post របស់អ្នក
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      ឈ្មោះពេញ
                    </label>
                    <input
                      required
                      minLength={2}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="cp-input h-11"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      អ៊ីមែល
                    </label>
                    <input
                      readOnly
                      disabled
                      value={me?.user.email ?? '—'}
                      className="cp-input h-11"
                    />
                  </div>
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile || !displayName.trim()}
                    className="cp-btn-primary min-h-[42px] px-5 py-2 text-xs"
                  >
                    {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>រក្សាទុកការផ្លាស់ប្តូរ</span>
                  </button>
                </div>
              </form>

              {/* Change Password Card matching video 00:53 */}
              <form onSubmit={handleChangePassword} className="cp-card rounded-2xl p-6">
                <div className="flex items-center gap-3">
                  <span className="cp-icon-blue flex h-9 w-9 items-center justify-center rounded-xl">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="cp-heading text-base">ប្ដូរពាក្យសម្ងាត់</h2>
                    <p className="text-xs text-[var(--cp-text-muted)]">
                      ប្រើពាក្យសម្ងាត់ដែលរឹងមាំយ៉ាងតិច ៨ តួអក្សរ
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      ពាក្យសម្ងាត់បច្ចុប្បន្ន
                    </label>
                    <div className="relative">
                      <input
                        type={showCurrentPw ? 'text' : 'password'}
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="cp-input h-11 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[var(--cp-text-muted)]"
                        aria-label="Toggle current password"
                      >
                        {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      ពាក្យសម្ងាត់ថ្មី
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="យ៉ាងតិច ៨ តួអក្សរ"
                        className="cp-input h-11 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[var(--cp-text-muted)]"
                        aria-label="Toggle new password"
                      >
                        {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      បញ្ជាក់ពាក្យសម្ងាត់ថ្មី
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="បញ្ចូលម្ដងទៀត"
                        className="cp-input h-11 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[var(--cp-text-muted)]"
                        aria-label="Toggle confirm password"
                      >
                        {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPw}
                    className="cp-btn-primary min-h-[42px] px-5 py-2 text-xs"
                  >
                    {savingPw && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>ប្ដូរពាក្យសម្ងាត់</span>
                  </button>
                </div>
              </form>

              {/* Technical Security & Meta Scopes Card */}
              <div className="cp-card rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="cp-icon-emerald flex h-9 w-9 items-center justify-center rounded-xl">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="cp-heading text-base">សុវត្ថិភាព និង Meta OAuth Scopes</h2>
                      <p className="text-xs text-[var(--cp-text-muted)]">
                        {me?.runtimeMode.supabaseConfigured
                          ? 'Supabase PostgreSQL (RLS Active)'
                          : 'Preview Memory Store (Set Supabase in Vercel)'}{' '}
                        · {me?.runtimeMode.metaConfigured ? 'Meta OAuth Live' : 'Ready for Direct Token / OAuth'}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/accounts/connect"
                    className="cp-btn-secondary min-h-[36px] px-3.5 py-1.5 text-xs"
                  >
                    <span>មជ្ឈមណ្ឌលភ្ជាប់ Facebook</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <ul className="mt-4 grid grid-cols-1 gap-2 text-xs text-[var(--cp-text-secondary)] sm:grid-cols-2">
                  {[
                    'AES-256-GCM encryption for all Meta tokens',
                    'Official Meta OAuth 2.0 — zero FB passwords stored',
                    'Strict per-user Row-Level Security (RLS)',
                    'Constant-time HMAC verification on Webhooks',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--cp-emerald-text)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex flex-wrap gap-1.5 pt-4" style={{ borderTop: '1px solid var(--cp-border)' }}>
                  {META_OAUTH_SCOPES.map((scope) => (
                    <code
                      key={scope}
                      className="cp-badge-neutral rounded-lg px-2 py-0.5 text-[11px] font-medium"
                    >
                      {scope}
                    </code>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'telegram' && (
            <>
              {/* Telegram Connection Card matching video 01:07 */}
              <div className="cp-card space-y-5 rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="cp-icon-blue flex h-10 w-10 items-center justify-center rounded-xl">
                      <Send className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
                        COMMUNITY · TELEGRAM
                      </div>
                      <h2 className="cp-heading text-base">ភ្ជាប់ Telegram</h2>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      me?.telegram.linked ? 'cp-badge-emerald' : 'cp-badge-neutral'
                    }`}
                  >
                    {me?.telegram.linked ? 'បានភ្ជាប់' : 'មិនទាន់ភ្ជាប់'}
                  </span>
                </div>

                {/* 3-Step Horizontal Flow matching video 01:07 */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { num: '1', label: 'បើក Bot Telegram' },
                    { num: '2', label: 'ផ្ញើកូដ ឬបើក Mini App' },
                    { num: '3', label: 'ភ្ជាប់ជាមួយ Studio Post' },
                  ].map((s) => (
                    <div
                      key={s.num}
                      className="cp-surface-subtle flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-xs font-semibold text-[var(--cp-text)]"
                    >
                      <span className="cp-icon-blue flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold">
                        {s.num}
                      </span>
                      <span>{s.label}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Link href="/tg" className="cp-btn-primary min-h-[42px] px-5 py-2 text-xs">
                    <Send className="h-3.5 w-3.5" />
                    <span>ភ្ជាប់ Telegram</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void loadAll()}
                    className="cp-btn-secondary min-h-[42px] px-4 py-2 text-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>Refresh Status</span>
                  </button>
                </div>

                {me?.telegram.linked && (
                  <div className="space-y-2.5 pt-2">
                    {(
                      [
                        {
                          key: 'notifyPublished',
                          state: Boolean(me.telegram.notify_published),
                          label: 'Post Published · ផ្សាយជោគជ័យ',
                        },
                        {
                          key: 'notifyFailed',
                          state: Boolean(me.telegram.notify_failed),
                          label: 'Post Failed / Expired · មានបញ្ហាផ្សាយ',
                        },
                        {
                          key: 'notifyAutoreply',
                          state: Boolean(me.telegram.notify_autoreply),
                          label: 'Auto-Reply Triggered · បានឆ្លើយ Comment',
                        },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.key}
                        className="cp-surface-subtle flex min-h-[46px] items-center justify-between rounded-xl px-4 py-2 text-xs"
                      >
                        <span className="font-semibold text-[var(--cp-text)]">{item.label}</span>
                        <button
                          type="button"
                          role="switch"
                          disabled={savingTg}
                          aria-checked={item.state}
                          onClick={() => void toggleTelegramPref(item.key, !item.state)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            item.state ? 'bg-[var(--cp-primary)]' : 'bg-slate-400/50 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                              item.state ? 'translate-x-5.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Referral Banner matching video 01:07 */}
              <div className="cp-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
                <div className="flex items-center gap-3">
                  <span className="cp-icon-emerald flex h-10 w-10 items-center justify-center rounded-xl">
                    <Gift className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[var(--cp-text)]">Referral</div>
                    <div className="text-xs text-[var(--cp-text-muted)]">
                      Invite friends and earn 5% referral credit.
                    </div>
                  </div>
                </div>
                <Link href="/referrals" className="cp-btn-secondary min-h-[38px] px-4 py-1.5 text-xs">
                  Open <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Stay Connected Community Card matching video 01:07 */}
              <div className="cp-card rounded-2xl p-6">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
                  STAY CONNECTED
                </div>
                <h3 className="cp-heading mt-0.5 text-base">Studio Post Community</h3>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { title: 'Telegram Support', handle: '@StudioPostSupport', cls: 'cp-icon-blue' },
                    { title: 'Telegram Group', handle: '@StudioPostGroup', cls: 'cp-icon-purple' },
                    { title: 'Facebook Page', handle: 'studiopostkh', cls: 'cp-icon-facebook' },
                  ].map((ch) => (
                    <Link
                      key={ch.title}
                      href="/contact"
                      className="cp-surface-subtle flex items-center justify-between rounded-xl p-3.5 transition hover:border-[var(--cp-primary)]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-lg ${ch.cls}`}
                        >
                          <Users className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-bold text-[var(--cp-text)]">{ch.title}</div>
                          <div className="text-[11px] text-[var(--cp-text-muted)]">{ch.handle}</div>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[var(--cp-text-muted)]" />
                    </Link>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'history' && (
            <div className="cp-card rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="cp-heading text-base">ប្រវត្តិសកម្មភាព</h2>
                  <p className="text-xs text-[var(--cp-text-muted)]">
                    កំណត់ត្រាសុវត្ថិភាព និងប្រតិបត្តិការថ្មីៗលើគណនីរបស់អ្នក
                  </p>
                </div>
                <Link href="/activity" className="text-xs font-semibold text-[var(--cp-primary)] hover:underline">
                  មើលពេញ →
                </Link>
              </div>

              <div className="mt-4 space-y-2.5">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--cp-text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                  </div>
                ) : logs.length === 0 ? (
                  <div className="cp-surface-subtle rounded-2xl border-dashed p-12 text-center text-xs text-[var(--cp-text-muted)]">
                    មិនទាន់មានទិន្នន័យសកម្មភាពទេ
                  </div>
                ) : (
                  logs.slice(0, 15).map((item) => (
                    <div
                      key={item.id}
                      className="cp-surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--cp-text)]">{item.action}</div>
                        {item.object_ref && (
                          <div className="text-[11px] text-[var(--cp-text-muted)]">
                            Ref: {item.object_ref}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--cp-text-muted)]">
                        {formatPhnomPenhDateTime(item.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
