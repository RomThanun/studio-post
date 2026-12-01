'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, CreditCard, Crown, Sparkles, X } from 'lucide-react';

type DurationKey = '1m' | '3m' | '6m' | '12m';

const DURATIONS: Array<{ key: DurationKey; label: string; badge?: string; discount: number; months: number }> = [
  { key: '1m', label: '1 ខែ', discount: 0, months: 1 },
  { key: '3m', label: '3 ខែ', badge: '-10%', discount: 0.1, months: 3 },
  { key: '6m', label: '6 ខែ', badge: '-15%', discount: 0.15, months: 6 },
  { key: '12m', label: '12 ខែ', badge: '-20%', discount: 0.2, months: 12 },
];

interface PlanTier {
  id: string;
  name: string;
  subtitle: string;
  priceMonthly: number;
  pagesLimit: string;
  rulesLimit: string;
  popular?: boolean;
  iconClass: string;
  features: string[];
}

const PLANS: PlanTier[] = [
  {
    id: 'starter',
    name: 'Starter',
    subtitle: 'សម្រាប់អ្នកចាប់ផ្ដើមគ្រប់គ្រង Page',
    priceMonthly: 2,
    pagesLimit: '5',
    rulesLimit: '1',
    iconClass: 'cp-icon-blue',
    features: [
      'Post Text, Photo & Video',
      'Power Editor (PE / Video PE)',
      'Schedule Posts (Asia/Phnom_Penh)',
      'Cross-Page Sharing',
      'Clean Video: Blur/Crop + Add Text/Logo',
    ],
  },
  {
    id: 'growth',
    name: 'Growth',
    subtitle: 'សម្រាប់ហាង និងអាជីវកម្មកំពុងរីកចម្រើន',
    priceMonthly: 3,
    pagesLimit: '20',
    rulesLimit: '3',
    iconClass: 'cp-icon-emerald',
    features: [
      'Everything in Starter',
      'First Comment Automation',
      'Bulk Delete Posts',
      'Telegram Mini App Alerts',
      'Clean fixed text/logo overlays',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    subtitle: 'ពេញនិយមបំផុតសម្រាប់ Page ច្រើន និង Live',
    priceMonthly: 5,
    pagesLimit: '60',
    rulesLimit: '5',
    popular: true,
    iconClass: 'cp-icon-purple',
    features: [
      'Everything in Growth',
      'Share Link to Multi-Pages',
      'Video & Photo Stories',
      'Watermark-free Clean Video exports',
      '10 Live Streams per day (2 hrs max)',
    ],
  },
  {
    id: 'studio',
    name: 'Studio',
    subtitle: 'សម្រាប់ក្រុម Video និង Live ប្រចាំថ្ងៃ',
    priceMonthly: 10,
    pagesLimit: '120',
    rulesLimit: '10',
    iconClass: 'cp-icon-amber',
    features: [
      'Everything in Pro',
      '20 Live Streams per day',
      '2 simultaneous Live Streams',
      '4 Pages per Live Stream',
      '720p HD Live (4 hrs max duration)',
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    subtitle: 'សម្រាប់ក្រុមហ៊ុន Marketing & Page ច្រើន',
    priceMonthly: 20,
    pagesLimit: '250',
    rulesLimit: '20',
    iconClass: 'cp-icon-pink',
    features: [
      'Everything in Studio',
      '30 Live Streams per day',
      '3 simultaneous Live Streams',
      '6 Pages per Live Stream',
      '1080p Full HD Live (6 hrs max)',
    ],
  },
  {
    id: 'scale',
    name: 'Scale',
    subtitle: 'សម្រាប់អាជីវកម្មធំ និងប្រព័ន្ធស្វ័យប្រវត្តិពេញលេញ',
    priceMonthly: 50,
    pagesLimit: 'មិនកំណត់',
    rulesLimit: 'មិនកំណត់',
    iconClass: 'cp-icon-red',
    features: [
      'Everything in Agency',
      '100 Live Streams per day',
      '5 simultaneous Live Streams',
      '10 Pages per Live Stream',
      '1080p Full HD Live + Highest limits',
    ],
  },
];

export function PricingView() {
  const [duration, setDuration] = useState<DurationKey>('1m');
  const [selectedPlan, setSelectedPlan] = useState<PlanTier | null>(null);

  const activeDuration = DURATIONS.find((d) => d.key === duration) ?? DURATIONS[0]!;

  const calcMonthly = (base: number) => {
    const val = base * (1 - activeDuration.discount);
    return Number.isInteger(val) ? `$${val}` : `$${val.toFixed(2)}`;
  };

  const calcTotal = (base: number) => {
    const total = base * activeDuration.months * (1 - activeDuration.discount);
    return `$${total.toFixed(2)}`;
  };

  return (
    <div className="space-y-6">
      {/* Header Row matching video 00:40 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="cp-icon-purple flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
            <CreditCard className="h-5 w-5" />
          </span>
          <div>
            <h1 className="cp-heading text-2xl">គម្រោង និងតម្លៃ</h1>
            <p className="text-xs text-[var(--cp-text-muted)]">
              ជ្រើសរើសគម្រោងដែលសមស្របសម្រាប់អាជីវកម្មរបស់អ្នក — បង់តាម ABA Pay ឬ KHQR បានភ្លាមៗ
            </p>
          </div>
        </div>

        {/* Billing Duration Selector matching video 00:42 */}
        <div className="cp-segmented flex-wrap">
          {DURATIONS.map((d) => (
            <button
              key={d.key}
              type="button"
              data-active={duration === d.key}
              onClick={() => setDuration(d.key)}
              className="cp-segmented-item text-xs"
            >
              <span>{d.label}</span>
              {d.badge && (
                <span className="cp-badge-emerald rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                  {d.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* 6-Card Grid (3 per row) matching video 00:40-00:44 */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            style={
              plan.popular
                ? {
                    borderColor: '#7C3AED',
                    boxShadow: '0 0 0 1px rgba(124, 58, 237, 0.35), 0 12px 32px rgba(99, 102, 241, 0.16)',
                  }
                : undefined
            }
            className="cp-card relative flex flex-col justify-between rounded-2xl p-6"
          >
            {plan.popular && (
              <span className="cp-btn-primary absolute -top-3 right-5 rounded-full px-3 py-0.5 text-[10.5px]">
                <Sparkles className="h-3 w-3" /> Popular
              </span>
            )}

            <div>
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${plan.iconClass}`}
                >
                  <Crown className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="cp-heading text-lg">{plan.name}</h2>
                  <p className="text-[11px] text-[var(--cp-text-muted)]">{plan.subtitle}</p>
                </div>
              </div>

              <div className="mt-5 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold tracking-tight text-[var(--cp-text)]">
                  {calcMonthly(plan.priceMonthly)}
                </span>
                <span className="text-xs text-[var(--cp-text-muted)]">/ខែ</span>
                {activeDuration.months > 1 && (
                  <span className="ml-auto text-[11px] font-semibold text-[var(--cp-emerald-text)]">
                    សរុប {calcTotal(plan.priceMonthly)} / {activeDuration.label}
                  </span>
                )}
              </div>

              {/* 2-Box Limits Strip matching video 00:40 */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="cp-surface-subtle rounded-xl p-3">
                  <div className="text-base font-bold text-[var(--cp-text)]">{plan.pagesLimit}</div>
                  <div className="text-[11px] text-[var(--cp-text-muted)]">ទំព័រ Facebook</div>
                </div>
                <div className="cp-surface-subtle rounded-xl p-3">
                  <div className="text-base font-bold text-[var(--cp-text)]">{plan.rulesLimit}</div>
                  <div className="text-[11px] text-[var(--cp-text-muted)]">Auto Reply Rules</div>
                </div>
              </div>

              <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)]">
                អត្ថប្រយោជន៍
              </div>
              <ul className="mt-2.5 space-y-2 text-xs text-[var(--cp-text-secondary)]">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--cp-emerald-text)]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setSelectedPlan(plan)}
              className={`${
                plan.popular ? 'cp-btn-primary' : 'cp-btn-secondary'
              } mt-6 min-h-[42px] w-full px-4 py-2 text-xs`}
            >
              ជ្រើស {plan.name}
            </button>
          </div>
        ))}
      </div>

      {/* Plan Upgrade Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="cp-card cp-animate-in w-full max-w-md rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="cp-heading text-base">
                ជ្រើសគម្រោង {selectedPlan.name} ({activeDuration.label})
              </h2>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="cp-header-control h-8 w-8 px-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="cp-surface-subtle mt-4 space-y-2 rounded-xl p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--cp-text-muted)]">គម្រោង</span>
                <span className="font-bold text-[var(--cp-text)]">{selectedPlan.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--cp-text-muted)]">រយៈពេល</span>
                <span className="font-semibold text-[var(--cp-text)]">{activeDuration.label}</span>
              </div>
              <div className="flex justify-between border-t pt-2" style={{ borderColor: 'var(--cp-border)' }}>
                <span className="font-semibold text-[var(--cp-text)]">តម្លៃសរុប</span>
                <span className="text-base font-extrabold text-[var(--cp-primary)]">
                  {calcTotal(selectedPlan.priceMonthly)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[var(--cp-text-muted)]">
              <span>ទទួលការទូទាត់តាម</span>
              <span className="rounded bg-[#005C8A] px-2 py-0.5 text-[10px] font-bold text-white">
                ABA
              </span>
              <span className="rounded bg-[#D71920] px-2 py-0.5 text-[10px] font-bold text-white">
                KHQR
              </span>
            </div>

            <p className="mt-3 text-center text-xs text-[var(--cp-text-secondary)]">
              មុខងារទាំងអស់ត្រូវបានបើកដំណើរការពេញលេញសម្រាប់គណនីរបស់អ្នករួចហើយ។ សូមទាក់ទងក្រុមការងារតាម Telegram ប្រសិនបើត្រូវការបង្កើនដែនកំណត់ពិសេស!
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="cp-btn-secondary min-h-[40px] px-4 py-2 text-xs"
              >
                បិទ
              </button>
              <Link
                href="/contact"
                onClick={() => setSelectedPlan(null)}
                className="cp-btn-primary min-h-[40px] px-4 py-2 text-xs"
              >
                ទាក់ទងក្រុមការងារ
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
