'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  DollarSign,
  Gift,
  Share2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ClientAuthMe } from '@/frontend/lib/types';

function deriveReferralCode(userId: string): string {
  const clean = userId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean.slice(0, 6) || 'SP2026';
}

export function ReferralsView() {
  const [me, setMe] = useState<ClientAuthMe | null>(null);
  const [origin, setOrigin] = useState('https://studiopost.app');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ClientAuthMe | null) => {
        if (d) setMe(d);
      })
      .catch(() => undefined);
  }, []);

  const code = me?.user?.id ? deriveReferralCode(me.user.id) : '------';
  const refLink = `${origin}/register?ref=${code}`;
  const planLabel = me?.user?.plan_status === 'active' ? 'Pro' : 'Starter';

  const copyValue = (kind: 'code' | 'link', val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5">
        <span className="cp-icon-emerald flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
          <Gift className="h-5 w-5" />
        </span>
        <div>
          <h1 className="cp-heading text-2xl">ណែនាំមិត្តភក្តិ · Referral Program</h1>
          <p className="text-xs text-[var(--cp-text-muted)]">
            ចែករំលែក Studio Post ជាមួយមិត្តភក្តិ និងទទួលបានប្រាក់កម្រៃជើងសារ 5% រាល់ការជាវគម្រោង
          </p>
        </div>
      </div>

      {/* 4 Glossy Stat Cards matching video 00:48 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'អ្នកបានណែនាំ', value: '0', icon: Users, cls: 'cp-icon-purple' },
          { label: 'កំពុងប្រើប្រាស់', value: '0', icon: UserCheck, cls: 'cp-icon-blue' },
          { label: 'ប្រាក់ចំណូលសរុប', value: '$0.00', icon: DollarSign, cls: 'cp-icon-emerald' },
          { label: 'គម្រោងបច្ចុប្បន្ន', value: planLabel, icon: Crown, cls: 'cp-icon-amber' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="cp-card flex items-center gap-3.5 rounded-2xl p-5">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${stat.cls}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs text-[var(--cp-text-muted)]">{stat.label}</div>
                <div className="mt-0.5 text-xl font-bold text-[var(--cp-text)]">{stat.value}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Middle 2-Column Section matching video 00:46 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Share Code & Link */}
        <div className="cp-card space-y-4 rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="cp-icon-purple flex h-9 w-9 items-center justify-center rounded-xl">
                <Share2 className="h-4 w-4" />
              </span>
              <h2 className="cp-heading text-base">ចែករំលែកមិត្តភក្តិ</h2>
            </div>
            <span className="cp-badge-emerald rounded-full px-2.5 py-0.5 text-xs font-bold">
              +5%
            </span>
          </div>

          <div className="cp-surface-subtle flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div>
              <div className="text-[11px] text-[var(--cp-text-muted)]">កូដណែនាំរបស់អ្នក</div>
              <div className="mt-0.5 font-mono text-2xl font-extrabold tracking-widest text-[var(--cp-text)]">
                {code}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyValue('code', code)}
              className="cp-btn-primary min-h-[40px] px-4 py-2 text-xs"
            >
              {copied === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied === 'code' ? 'បានចម្លង!' : 'ចម្លងកូដ'}</span>
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              តំណភ្ជាប់ណែនាំ · Referral Link
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input readOnly value={refLink} className="cp-input font-mono text-xs" />
              <button
                type="button"
                onClick={() => copyValue('link', refLink)}
                className="cp-btn-secondary min-h-[42px] shrink-0 px-4 text-xs"
              >
                {copied === 'link' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied === 'link' ? 'បានចម្លង!' : 'ចម្លងតំណ'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: របៀបដំណើរការ */}
        <div className="cp-card space-y-3 rounded-2xl p-6 lg:col-span-5">
          <h2 className="cp-heading text-base">របៀបដំណើរការ</h2>
          <div className="space-y-2.5">
            {[
              {
                step: '1',
                title: 'ចែករំលែកតំណណែនាំ',
                desc: 'ផ្ញើតំណ ឬកូដណែនាំរបស់អ្នកទៅកាន់មិត្តភក្តិ ឬម្ចាស់ហាងអនឡាញ។',
              },
              {
                step: '2',
                title: 'ទទួល 5% · អប្បបរមា $10.00',
                desc: 'ទទួលប្រាក់កម្រៃជើងសាររាល់ពេលមិត្តភក្តិចុះឈ្មោះ និងជាវគម្រោង Studio Post។',
              },
              {
                step: '3',
                title: 'ប្តូរគម្រោង ឬដកប្រាក់តាម ABA/KHQR',
                desc: 'ប្រើប្រាក់ចំណូលដើម្បីបន្តគម្រោង ឬដកចូលគណនី ABA របស់អ្នកបានយ៉ាងងាយ។',
              },
            ].map((item) => (
              <div key={item.step} className="cp-surface-subtle flex items-start gap-3 rounded-xl p-3.5">
                <span className="cp-icon-purple flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold">
                  {item.step}
                </span>
                <div>
                  <div className="text-xs font-bold text-[var(--cp-text)]">{item.title}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--cp-text-muted)]">
                    {item.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom History Table matching video 00:46 */}
      <div className="cp-card rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="cp-heading text-base">ប្រវត្តិការណែនាំ</h2>
          <span className="cp-badge-neutral rounded-full px-2.5 py-0.5 text-xs font-semibold">
            0 ការណែនាំ
          </span>
        </div>

        <div className="cp-surface-subtle mt-4 rounded-2xl border-dashed p-10 text-center">
          <Gift className="mx-auto h-8 w-8 text-[var(--cp-text-muted)]" />
          <div className="mt-3 text-sm font-semibold text-[var(--cp-text)]">
            មិនទាន់មានការណែនាំទេ
          </div>
          <p className="mt-1 text-xs text-[var(--cp-text-muted)]">
            ចែករំលែកតំណណែនាំខាងលើ ដើម្បីចាប់ផ្ដើមទទួលបានប្រាក់ចំណូល 5%!
          </p>
        </div>
      </div>
    </div>
  );
}
