import Link from 'next/link';
import type { Metadata } from 'next';
import { DataDeletionLookup } from '@/frontend/components/DataDeletionLookup';

export const metadata: Metadata = {
  title: 'Data Deletion Instructions — Studio Post',
  description: 'How to delete your Facebook OAuth tokens and data from Studio Post.',
};

export default function DataDeletionPage() {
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
          User Data Deletion · ការលុបទិន្នន័យអ្នកប្រើប្រាស់
        </h1>
        <p className="mt-2 text-sm text-[#94A3B8]">
          Compliant with Meta Platform Data Deletion Callback requirements.
        </p>

        <div className="mt-6 space-y-5 text-sm leading-7 text-[#475569] dark:text-slate-300">
          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              Option 1: Automated Deletion via Facebook Settings
            </h2>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5">
              <li>
                Open your Facebook Account <strong>Settings &amp; Privacy → Settings</strong>.
              </li>
              <li>
                Go to <strong>Apps and Websites</strong> (or <strong>Business Integrations</strong>)
                and locate <strong>Studio Post</strong>.
              </li>
              <li>
                Click <strong>Remove</strong> and request data deletion. Facebook immediately sends
                a cryptographically signed request to our callback endpoint (
                <code>POST /api/meta/data-deletion</code>).
              </li>
              <li>
                Studio Post verifies the HMAC-SHA256 signature, permanently deletes your encrypted
                Meta User &amp; Page tokens, connected Pages, posts, media records, and Telegram
                links, and issues a confirmation code below.
              </li>
            </ol>
          </section>

          <section>
            <h2 className="cp-heading text-lg text-[#0F172A] dark:text-slate-100">
              Option 2: Disconnect Individual Pages Anytime
            </h2>
            <p className="mt-1">
              Inside the <strong>Pages Manager</strong>, click <strong>Disconnect</strong> on any
              Facebook Page to immediately erase its encrypted Page Access Token from our database.
            </p>
          </section>
        </div>

        <DataDeletionLookup />
      </article>
    </div>
  );
}
