import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy — Studio Post',
  description: 'How Studio Post collects, encrypts, uses, and deletes Facebook Page management data.',
};

export default function PrivacyPolicyPage() {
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
          Privacy Policy · គោលការណ៍ឯកជនភាព
        </h1>
        <p className="mt-2 text-sm text-[#94A3B8]">Last updated: December 2026</p>

        <div className="mt-6 space-y-6 text-sm leading-7 text-[#475569] dark:text-slate-300">
          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              1. Minimal Data Collection
            </h2>
            <p className="mt-1">
              Studio Post is an independent SaaS tool built on the official Meta Graph API. We collect
              only the minimum data required to manage and publish to your Facebook Pages:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Basic profile name, email address, and Facebook User ID via official Facebook Login (OAuth 2.0).</li>
              <li>Managed Facebook Page metadata (Page ID, Page name, category) and OAuth access tokens.</li>
              <li>Drafts, scheduled posts, media files you intentionally upload, and auto-reply rules you configure.</li>
              <li>Incoming Page comment text and a one-way cryptographic hash (<code>author_hash</code>) of commenter IDs for privacy—we never store raw commenter personal profiles.</li>
            </ul>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              2. Zero Facebook Password Policy
            </h2>
            <p className="mt-1">
              We <strong>never</strong> ask for, process, or store your Facebook password. All
              authentication occurs exclusively through official Meta OAuth 2.0 dialogs.
            </p>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              3. Encryption &amp; Isolation
            </h2>
            <p className="mt-1">
              All Meta User and Page Access Tokens are encrypted at rest using{' '}
              <strong>AES-256-GCM</strong> with a 32-byte server-only encryption key and unique
              random initialization vectors. Database access enforces strict PostgreSQL Row-Level
              Security (RLS) so each account can access only its own records.
            </p>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              4. Data Retention &amp; Deletion
            </h2>
            <p className="mt-1">
              Disconnecting a Facebook Page immediately wipes its stored encrypted token. You may
              also request complete account and Meta data deletion at any time via Facebook App
              Settings or our{' '}
              <Link
                href="/data-deletion"
                className="font-semibold text-[#2563EB] hover:underline dark:text-blue-400"
              >
                Data Deletion page
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </div>
  );
}
