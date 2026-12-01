import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service — Studio Post',
  description: 'Terms of Service for using Studio Post Facebook Page Management SaaS.',
};

export default function TermsOfServicePage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <Link
        href="/"
        className="text-sm font-semibold text-[var(--cp-primary)] hover:underline"
      >
        ← ត្រឡប់ទៅផ្ទាំងគ្រប់គ្រង · Back to Dashboard
      </Link>

      <article className="cp-card mt-6 rounded-2xl p-8">
        <h1 className="cp-heading text-3xl text-[#0F172A] dark:text-slate-100">
          Terms of Service · លក្ខខណ្ឌប្រើប្រាស់
        </h1>
        <p className="mt-2 text-sm text-[#94A3B8]">Last updated: December 2026</p>

        <div className="mt-6 space-y-6 text-sm leading-7 text-[#475569] dark:text-slate-300">
          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              1. Platform Independence &amp; Meta Compliance
            </h2>
            <p className="mt-1">
              Studio Post is an independent software platform and is not affiliated with, endorsed by,
              or sponsored by Meta Platforms, Inc. By connecting your Facebook Pages, you agree to
              comply with Meta Platform Terms, Facebook Community Standards, and applicable laws.
            </p>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              2. Acceptable Use &amp; Anti-Spam
            </h2>
            <p className="mt-1">
              You may only connect Facebook Pages you are authorized to manage. You agree not to use
              multi-page publishing or auto-reply automation to distribute spam, abusive content,
              misleading schemes, or content infringing third-party intellectual property.
            </p>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              3. Trial &amp; Subscription
            </h2>
            <p className="mt-1">
              New workspaces receive a 14-day free trial. Continued usage after the trial period
              requires an active subscription plan. You may disconnect your Pages or cancel at any
              time without penalty.
            </p>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              4. Security &amp; Availability
            </h2>
            <p className="mt-1">
              While we employ AES-256-GCM encryption, Row-Level Security, and rate-limit retries,
              publishing availability depends in part on Meta Graph API uptime and your granted Page
              permissions.
            </p>
          </section>
        </div>
      </article>
    </div>
  );
}
