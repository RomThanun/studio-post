'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Check,
  ChevronRight,
  Copy,
  Headphones,
  Mail,
  MessageSquareReply,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';

function FacebookMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

export function ContactView() {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const copyEmail = () => {
    void navigator.clipboard?.writeText('support@studiopost.app');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5">
        <span className="cp-icon-purple flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
          <Headphones className="h-5 w-5" />
        </span>
        <div>
          <h1 className="cp-heading text-2xl">ទំនាក់ទំនង</h1>
          <p className="text-xs text-[var(--cp-text-muted)]">
            ក្រុមការងារ Studio Post ត្រៀមជួយអ្នក ៧ ថ្ងៃក្នុងមួយសប្តាហ៍ (8:00 AM – 8:00 PM ICT)
          </p>
        </div>
      </div>

      {/* Top 2-Column Support Grid matching video 00:54-01:02 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Send Email Support Card */}
        <div className="cp-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-6">
          <div>
            <div className="flex items-center gap-3">
              <span className="cp-icon-purple flex h-10 w-10 items-center justify-center rounded-xl">
                <Mail className="h-5 w-5" />
              </span>
              <div>
                <h2 className="cp-heading text-base">ផ្ញើអ៊ីមែលមកក្រុមជំនួយ</h2>
                <p className="text-xs text-[var(--cp-text-muted)]">
                  ទទួលការឆ្លើយតបរហ័សក្នុងរយៈពេល ២-៤ ម៉ោង
                </p>
              </div>
            </div>

            <div className="cp-surface-subtle mt-5 flex items-center justify-between gap-3 rounded-xl px-4 py-3.5">
              <div>
                <div className="text-[11px] text-[var(--cp-text-muted)]">អ៊ីមែលក្រុមជំនួយ</div>
                <div className="mt-0.5 text-sm font-bold text-[var(--cp-text)]">
                  support@studiopost.app
                </div>
              </div>
              <button
                type="button"
                onClick={copyEmail}
                className="cp-header-control h-9 px-3 text-xs"
              >
                {copiedEmail ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedEmail ? 'បានចម្លង' : 'ចម្លង'}</span>
              </button>
            </div>
          </div>

          <a
            href="mailto:support@studiopost.app?subject=Studio%20Post%20Support%20Request"
            className="cp-btn-primary mt-5 min-h-[44px] w-full px-5 py-2.5 text-sm"
          >
            <Send className="h-4 w-4" />
            <span>ផ្ញើអ៊ីមែលឥឡូវនេះ</span>
          </a>
        </div>

        {/* Right: Quick Help Topics matching video 00:54 */}
        <div className="cp-card rounded-2xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="cp-heading text-base">មធ្យោបាយជំនួយរហ័ស</h2>
            <span className="cp-badge-emerald rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              សកម្ម
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              {
                href: '/accounts',
                title: 'ការភ្ជាប់ Facebook',
                sub: 'ភ្ជាប់ Page តាម OAuth',
                cls: 'cp-icon-facebook',
                fb: true,
              },
              {
                href: '/scheduled',
                title: 'ការកំណត់ម៉ោងផុស',
                sub: 'ម៉ោង Asia/Phnom_Penh',
                cls: 'cp-icon-blue',
                icon: CalendarClock,
              },
              {
                href: '/auto-reply',
                title: 'Auto Reply Comments',
                sub: 'ឆ្លើយខំមិនស្វ័យប្រវត្តិ',
                cls: 'cp-icon-emerald',
                icon: MessageSquareReply,
              },
              {
                href: '/privacy',
                title: 'គោលការណ៍ឯកជនភាព',
                sub: 'សុវត្ថិភាព និងទិន្នន័យ',
                cls: 'cp-icon-amber',
                icon: ShieldCheck,
              },
            ].map((topic) => {
              const Icon = topic.icon;
              return (
                <Link
                  key={topic.title}
                  href={topic.href}
                  className="cp-surface-subtle group flex items-center justify-between gap-2.5 rounded-xl p-3.5 transition hover:border-[var(--cp-primary)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${topic.cls}`}
                    >
                      {topic.fb ? (
                        <FacebookMark className="h-4 w-4" />
                      ) : (
                        Icon && <Icon className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[var(--cp-text)]">
                        {topic.title}
                      </div>
                      <div className="truncate text-[11px] text-[var(--cp-text-muted)]">
                        {topic.sub}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--cp-text-muted)] transition-transform group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom 4-Tile Community Channels Card matching video 00:54-00:56 */}
      <div className="cp-card rounded-2xl p-6">
        <h2 className="cp-heading text-base">បណ្តាញ Studio Post</h2>
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {[
            {
              title: 'Telegram',
              handle: '@StudioPostSupport',
              href: 'https://t.me/StudioPostSupport',
              cls: 'cp-icon-blue',
              icon: Send,
            },
            {
              title: 'Facebook Page',
              handle: 'studiopostkh',
              href: 'https://facebook.com/studiopostkh',
              cls: 'cp-icon-facebook',
              fb: true,
            },
            {
              title: 'Telegram Group',
              handle: '@StudioPostGroup',
              href: 'https://t.me/StudioPostGroup',
              cls: 'cp-icon-purple',
              icon: Users,
            },
            {
              title: 'Telegram Channel',
              handle: '@StudioPostKH',
              href: 'https://t.me/StudioPostKH',
              cls: 'cp-icon-emerald',
              icon: Send,
            },
          ].map((ch) => {
            const Icon = ch.icon;
            return (
              <a
                key={ch.title}
                href={ch.href}
                target="_blank"
                rel="noopener noreferrer"
                className="cp-surface-subtle group flex items-center justify-between rounded-xl p-4 transition hover:border-[var(--cp-primary)]"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ch.cls}`}
                  >
                    {ch.fb ? <FacebookMark className="h-4.5 w-4.5" /> : Icon && <Icon className="h-4.5 w-4.5" />}
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[var(--cp-text)]">{ch.title}</div>
                    <div className="text-xs text-[var(--cp-text-muted)]">{ch.handle}</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--cp-text-muted)] transition-transform group-hover:translate-x-0.5" />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
